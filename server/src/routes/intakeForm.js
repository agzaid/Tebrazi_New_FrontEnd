const express = require('express');
const crypto = require('crypto');
const prisma = require('../lib/prisma');
const logger = require('../lib/logger');
const { authCheck } = require('../middleware/auth');
const { sendPatientMessage, buildIntakeFormUrl } = require('../services/messagingService');

const router = express.Router();

// 1. POST /api/intake-form/send (AUTHENTICATED — physician only)
router.post('/send', authCheck, async (req, res) => {
  try {
    const physicianUserId = req.user.id;
    const { patientUserId } = req.body;

    if (!patientUserId) {
      return res.status(400).json({ error: 'patientUserId is required' });
    }

    // Validates physician has a PhysicianProfile
    const physicianProfile = await prisma.physicianProfile.findFirst({
      where: { userId: physicianUserId }
    });

    if (!physicianProfile) {
      return res.status(403).json({ error: 'User is not a physician' });
    }

    const physicianUser = await prisma.user.findUnique({
      where: { id: physicianUserId }
    });

    // Validates patientUserId exists
    const patientUser = await prisma.user.findUnique({
      where: { id: patientUserId }
    });

    if (!patientUser) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    const token = crypto.randomBytes(32).toString('hex');

    // Creates IntakeFormRequest
    const request = await prisma.intakeFormRequest.create({
      data: {
        physicianUserId,
        patientUserId,
        status: 'PENDING',
        token,
        sentAt: new Date()
      }
    });

    // Send via SMS/WhatsApp + in-app notification
    const physicianName = physicianUser?.displayName || 'Physician';
    const intakeUrl = buildIntakeFormUrl(request.token);
    const smsMessage = `Dr. ${physicianName} has requested you to fill your medical information.\nOpen: ${intakeUrl}`;

    await sendPatientMessage({
      phone: patientUser.phone,
      userId: patientUserId,
      message: smsMessage,
      notification: {
        type: 'INTAKE_FORM_REQUEST',
        title: 'Fill Your Medical Info',
        message: `Dr. ${physicianName} has requested you to complete your medical information.`,
        data: { token: request.token },
      },
    });

    return res.status(201).json(request);
  } catch (error) {
    logger.error('Error sending intake form:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// 2. GET /api/intake-form/:token/info (PUBLIC — no auth)
router.get('/:token/info', async (req, res) => {
  try {
    const { token } = req.params;

    const request = await prisma.intakeFormRequest.findUnique({
      where: { token }
    });

    if (!request) {
      return res.status(404).json({ error: 'Intake form request not found' });
    }

    if (request.status === 'COMPLETED') {
      return res.json({ status: 'COMPLETED', completedAt: request.completedAt });
    }

    if (request.status === 'EXPIRED') {
      return res.json({ status: 'EXPIRED' });
    }

    // PENDING status
    const physician = await prisma.user.findUnique({ where: { id: request.physicianUserId } });
    const patient = await prisma.user.findUnique({ where: { id: request.patientUserId } });

    return res.json({
      status: 'PENDING',
      physicianName: physician?.displayName || 'Unknown Physician',
      patientName: patient?.displayName || 'Unknown Patient',
      sentAt: request.sentAt
    });
  } catch (error) {
    logger.error('Error getting intake form info:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// 3. POST /api/intake-form/:token/submit (PUBLIC — no auth)
router.post('/:token/submit', async (req, res) => {
  try {
    const { token } = req.params;
    const request = await prisma.intakeFormRequest.findUnique({
      where: { token }
    });

    if (!request) {
      return res.status(404).json({ error: 'Intake form request not found' });
    }

    if (request.status !== 'PENDING') {
      return res.status(400).json({ error: 'Intake form is not pending' });
    }

    const {
      dateOfBirth,
      gender,
      bloodType,
      nationality,
      emergencyContact,
      emergencyPhone,
      allergies,
      conditions,
      medications
    } = req.body;

    // Find or create PatientProfile
    let patientProfile = await prisma.patientProfile.findUnique({
      where: { userId: request.patientUserId }
    });

    if (!patientProfile) {
      patientProfile = await prisma.patientProfile.create({
        data: { userId: request.patientUserId }
      });
    }

    const updateData = {};
    if (dateOfBirth !== undefined && dateOfBirth !== null) updateData.dateOfBirth = new Date(dateOfBirth);
    if (gender !== undefined && gender !== null) updateData.gender = gender;
    if (bloodType !== undefined && bloodType !== null) updateData.bloodType = bloodType;
    if (nationality !== undefined && nationality !== null) updateData.nationality = nationality;
    if (emergencyContact !== undefined && emergencyContact !== null) updateData.emergencyContact = emergencyContact;
    if (emergencyPhone !== undefined && emergencyPhone !== null) updateData.emergencyPhone = emergencyPhone;

    if (Object.keys(updateData).length > 0) {
      await prisma.patientProfile.update({
        where: { id: patientProfile.id },
        data: updateData
      });
    }

    // Insert allergies
    if (Array.isArray(allergies) && allergies.length > 0) {
      const allergyData = allergies.map(a => ({
        patientProfileId: patientProfile.id,
        allergen: a.allergen,
        severity: a.severity,
        reaction: a.reaction
      }));
      await prisma.allergy.createMany({ data: allergyData });
    }

    // Insert conditions
    if (Array.isArray(conditions) && conditions.length > 0) {
      const conditionData = conditions.map(c => ({
        patientProfileId: patientProfile.id,
        condition: c.condition,
        diagnosedDate: c.diagnosedDate ? new Date(c.diagnosedDate) : undefined,
        isActive: true
      }));
      await prisma.chronicCondition.createMany({ data: conditionData });
    }

    // Insert medications
    if (Array.isArray(medications) && medications.length > 0) {
      const medicationData = medications.map(m => ({
        patientProfileId: patientProfile.id,
        drugName: m.drugName,
        dosage: m.dosage,
        frequency: m.frequency,
        isActive: true
      }));
      await prisma.currentMedication.createMany({ data: medicationData });
    }

    // Update request status
    await prisma.intakeFormRequest.update({
      where: { id: request.id },
      data: {
        status: 'COMPLETED',
        completedAt: new Date()
      }
    });

    const patient = await prisma.user.findUnique({
      where: { id: request.patientUserId }
    });
    const patientName = patient?.displayName || 'A patient';

    // Send notification to physician (in-app only — they're always logged in)
    const { createNotification } = require('../services/notificationService');
    await createNotification({
      userId: request.physicianUserId,
      type: 'INTAKE_FORM_COMPLETED',
      title: 'Intake Form Completed',
      message: `${patientName} has filled their medical information.`,
      data: { patientUserId: request.patientUserId }
    });

    return res.json({ success: true });
  } catch (error) {
    logger.error('Error submitting intake form:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
