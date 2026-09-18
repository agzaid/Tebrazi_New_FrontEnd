// Tebrazi — Database Seed Script
// Seeds: Organizations, Users (Physician + Patient + Receptionist), 
//        Physician Profiles, Clinics, Clinic Staff, Patient Profiles, 
//        Family Subprofiles, Health Data, Connections, Sample Visit

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function main() {
    console.log('');
    console.log('🌱 TEBRAZI — Database Seeding');
    console.log('═'.repeat(50));

    // ──────────────────────────────────────────────────
    // 1. Organizations (Clinics map to orgs)
    // ──────────────────────────────────────────────────
    console.log('\n🏥 Creating organizations...');

    const orgTebrazi = await prisma.organization.upsert({
        where: { slug: 'tebrazi' },
        update: {},
        create: {
            name: 'Tebrazi',
            slug: 'tebrazi',
            settings: { theme: 'dark', language: 'en' },
        },
    });
    console.log('✅ Created organization: Tebrazi');

    const orgClinicCairo = await prisma.organization.upsert({
        where: { slug: 'cairo-heart-clinic' },
        update: {},
        create: {
            name: 'Cairo Heart Clinic',
            slug: 'cairo-heart-clinic',
            settings: { theme: 'dark', language: 'ar' },
        },
    });
    console.log('✅ Created organization: Cairo Heart Clinic');

    const orgClinicGulf = await prisma.organization.upsert({
        where: { slug: 'gulf-family-clinic' },
        update: {},
        create: {
            name: 'Gulf Family Clinic',
            slug: 'gulf-family-clinic',
            settings: { theme: 'dark', language: 'en' },
        },
    });
    console.log('✅ Created organization: Gulf Family Clinic');

    // ──────────────────────────────────────────────────
    // 2. Users
    // ──────────────────────────────────────────────────
    console.log('\n👥 Creating users...');
    const passwordHash = await bcrypt.hash('Admin123!', 10);

    // Platform admin
    const adminUser = await prisma.user.upsert({
        where: { email: 'admin@tebrazi.com' },
        update: {},
        create: {
            email: 'admin@tebrazi.com',
            passwordHash,
            displayName: 'Tebrazi Admin',
            role: 'ADMIN',
            userType: 'PHYSICIAN',
            currentOrganizationId: orgTebrazi.id,
        },
    });
    console.log('✅ Created admin: admin@tebrazi.com');

    // Physician — Dr. Ahmed
    const drAhmed = await prisma.user.upsert({
        where: { email: 'dr.ahmed@tebrazi.com' },
        update: {},
        create: {
            email: 'dr.ahmed@tebrazi.com',
            passwordHash,
            displayName: 'Dr. Ahmed Hassan',
            phone: '+201001234567',
            role: 'USER',
            userType: 'PHYSICIAN',
            currentOrganizationId: orgClinicCairo.id,
        },
    });
    console.log('✅ Created physician: dr.ahmed@tebrazi.com');

    // Physician — Dr. Fatima
    const drFatima = await prisma.user.upsert({
        where: { email: 'dr.fatima@tebrazi.com' },
        update: {},
        create: {
            email: 'dr.fatima@tebrazi.com',
            passwordHash,
            displayName: 'Dr. Fatima Al-Rashid',
            phone: '+971501234567',
            role: 'USER',
            userType: 'PHYSICIAN',
            currentOrganizationId: orgClinicGulf.id,
        },
    });
    console.log('✅ Created physician: dr.fatima@tebrazi.com');

    // Receptionist — Nour
    const receptionistNour = await prisma.user.upsert({
        where: { email: 'nour@tebrazi.com' },
        update: {},
        create: {
            email: 'nour@tebrazi.com',
            passwordHash,
            displayName: 'Nour Ibrahim',
            phone: '+201009876543',
            role: 'USER',
            userType: 'RECEPTIONIST',
            currentOrganizationId: orgClinicCairo.id,
        },
    });
    console.log('✅ Created receptionist: nour@tebrazi.com');

    // Patient — Sarah
    const patientSarah = await prisma.user.upsert({
        where: { email: 'sarah@tebrazi.com' },
        update: {},
        create: {
            email: 'sarah@tebrazi.com',
            passwordHash,
            displayName: 'Sarah Mohamed',
            phone: '+201112345678',
            role: 'USER',
            userType: 'PATIENT',
            currentOrganizationId: orgTebrazi.id,
        },
    });
    console.log('✅ Created patient: sarah@tebrazi.com');

    // Patient — Khalid
    const patientKhalid = await prisma.user.upsert({
        where: { email: 'khalid@tebrazi.com' },
        update: {},
        create: {
            email: 'khalid@tebrazi.com',
            passwordHash,
            displayName: 'Khalid Al-Mansour',
            phone: '+966551234567',
            role: 'USER',
            userType: 'PATIENT',
            currentOrganizationId: orgTebrazi.id,
        },
    });
    console.log('✅ Created patient: khalid@tebrazi.com');

    // MicroMind team user
    const melsaied = await prisma.user.upsert({
        where: { email: 'melsaied@aimicromind.com' },
        update: {},
        create: {
            email: 'melsaied@aimicromind.com',
            passwordHash,
            displayName: 'M. El-Saied',
            role: 'ADMIN',
            userType: 'PHYSICIAN',
            currentOrganizationId: orgTebrazi.id,
        },
    });
    console.log('✅ Created user: melsaied@aimicromind.com');

    // ──────────────────────────────────────────────────
    // 3. Organization Memberships
    // ──────────────────────────────────────────────────
    console.log('\n🔗 Creating organization memberships...');

    const memberships = [
        { orgId: orgTebrazi.id, userId: adminUser.id, role: 'OWNER' },
        { orgId: orgTebrazi.id, userId: melsaied.id, role: 'OWNER' },
        { orgId: orgTebrazi.id, userId: patientSarah.id, role: 'MEMBER' },
        { orgId: orgTebrazi.id, userId: patientKhalid.id, role: 'MEMBER' },
        { orgId: orgClinicCairo.id, userId: drAhmed.id, role: 'OWNER' },
        { orgId: orgClinicCairo.id, userId: receptionistNour.id, role: 'MEMBER' },
        { orgId: orgClinicGulf.id, userId: drFatima.id, role: 'OWNER' },
    ];

    for (const m of memberships) {
        await prisma.organizationMember.upsert({
            where: { organizationId_userId: { organizationId: m.orgId, userId: m.userId } },
            update: {},
            create: { organizationId: m.orgId, userId: m.userId, role: m.role },
        });
    }
    console.log(`✅ Created ${memberships.length} memberships`);

    // ──────────────────────────────────────────────────
    // 4. Subscriptions
    // ──────────────────────────────────────────────────
    console.log('\n💳 Creating subscriptions...');

    const now = new Date();
    const oneYearLater = new Date(now);
    oneYearLater.setFullYear(oneYearLater.getFullYear() + 1);

    for (const org of [orgTebrazi, orgClinicCairo, orgClinicGulf]) {
        const plan = org.id === orgTebrazi.id ? 'ENTERPRISE' : 'PRO';
        await prisma.subscription.upsert({
            where: { organizationId: org.id },
            update: {},
            create: {
                organizationId: org.id,
                plan,
                status: 'ACTIVE',
                currentPeriodStart: now,
                currentPeriodEnd: oneYearLater,
            },
        });
    }
    console.log('✅ Created subscriptions for all organizations');

    // ──────────────────────────────────────────────────
    // 5. Physician Profiles
    // ──────────────────────────────────────────────────
    console.log('\n🩺 Creating physician profiles...');

    const profileAhmed = await prisma.physicianProfile.upsert({
        where: { userId: drAhmed.id },
        update: {},
        create: {
            userId: drAhmed.id,
            licenseNumber: 'EG-MED-2015-4521',
            specialty: 'Cardiology',
            qualifications: 'MD, FACC — Cairo University',
            bio: 'Board-certified cardiologist with 12 years of experience in interventional cardiology. Special interest in preventive cardiac care and heart failure management.',
            yearsOfExperience: 12,
            verified: true,
            verifiedAt: now,
        },
    });
    console.log('✅ Created physician profile: Dr. Ahmed Hassan (Cardiology)');

    const profileFatima = await prisma.physicianProfile.upsert({
        where: { userId: drFatima.id },
        update: {},
        create: {
            userId: drFatima.id,
            licenseNumber: 'UAE-DHA-2018-7812',
            specialty: 'Family Medicine',
            qualifications: 'MBBS, MRCGP — King Saud University',
            bio: 'Family medicine physician passionate about holistic patient care. Experienced in managing chronic diseases, preventive medicine, and pediatric health.',
            yearsOfExperience: 8,
            verified: true,
            verifiedAt: now,
        },
    });
    console.log('✅ Created physician profile: Dr. Fatima Al-Rashid (Family Medicine)');

    // ──────────────────────────────────────────────────
    // 6. Clinics
    // ──────────────────────────────────────────────────
    console.log('\n🏥 Creating clinics...');

    const clinicCairo = await prisma.clinic.create({
        data: {
            organizationId: orgClinicCairo.id,
            physicianId: profileAhmed.id,
            name: 'Cairo Heart Clinic',
            address: '45 Tahrir Street, Downtown',
            city: 'Cairo',
            country: 'Egypt',
            phone: '+20227654321',
            email: 'info@cairoheartclinic.com',
            specialty: 'Cardiology',
            workingHours: {
                sun: { from: '09:00', to: '17:00' },
                mon: { from: '09:00', to: '17:00' },
                tue: { from: '09:00', to: '17:00' },
                wed: { from: '09:00', to: '14:00' },
                thu: { from: '09:00', to: '17:00' },
                fri: null,
                sat: null,
            },
        },
    });
    console.log('✅ Created clinic: Cairo Heart Clinic');

    const clinicGulf = await prisma.clinic.create({
        data: {
            organizationId: orgClinicGulf.id,
            physicianId: profileFatima.id,
            name: 'Gulf Family Clinic',
            address: 'Al Wasl Road, Jumeirah',
            city: 'Dubai',
            country: 'UAE',
            phone: '+97143216789',
            email: 'info@gulffamilyclinic.com',
            specialty: 'Family Medicine',
            workingHours: {
                sun: { from: '08:00', to: '20:00' },
                mon: { from: '08:00', to: '20:00' },
                tue: { from: '08:00', to: '20:00' },
                wed: { from: '08:00', to: '20:00' },
                thu: { from: '08:00', to: '16:00' },
                fri: null,
                sat: { from: '10:00', to: '14:00' },
            },
        },
    });
    console.log('✅ Created clinic: Gulf Family Clinic');

    // ──────────────────────────────────────────────────
    // 7. Clinic Staff
    // ──────────────────────────────────────────────────
    console.log('\n👩‍💼 Assigning clinic staff...');

    await prisma.clinicStaff.upsert({
        where: { clinicId_userId: { clinicId: clinicCairo.id, userId: receptionistNour.id } },
        update: {},
        create: {
            clinicId: clinicCairo.id,
            userId: receptionistNour.id,
            role: 'RECEPTIONIST',
            permissions: {
                canCreatePatients: true,
                canViewNotes: false,
                canEditNotes: false,
                canViewPrescriptions: false,
                canManageAppointments: true,
            },
        },
    });
    console.log('✅ Assigned Nour as receptionist at Cairo Heart Clinic');

    // ──────────────────────────────────────────────────
    // 8. Patient Profiles
    // ──────────────────────────────────────────────────
    console.log('\n🧑‍⚕️ Creating patient profiles...');

    const profileSarah = await prisma.patientProfile.upsert({
        where: { userId: patientSarah.id },
        update: {},
        create: {
            userId: patientSarah.id,
            dateOfBirth: new Date('1990-03-15'),
            gender: 'FEMALE',
            nationality: 'Egyptian',
            bloodType: 'A+',
            emergencyContact: 'Ahmed Mohamed',
            emergencyPhone: '+201001112222',
        },
    });
    console.log('✅ Created patient profile: Sarah Mohamed');

    const profileKhalid = await prisma.patientProfile.upsert({
        where: { userId: patientKhalid.id },
        update: {},
        create: {
            userId: patientKhalid.id,
            dateOfBirth: new Date('1985-07-22'),
            gender: 'MALE',
            nationality: 'Saudi',
            bloodType: 'O+',
            emergencyContact: 'Fatima Al-Mansour',
            emergencyPhone: '+966559876543',
        },
    });
    console.log('✅ Created patient profile: Khalid Al-Mansour');

    // ──────────────────────────────────────────────────
    // 9. Family Subprofiles
    // ──────────────────────────────────────────────────
    console.log('\n👨‍👩‍👧‍👦 Creating family subprofiles...');

    // Sarah's self subprofile
    const sarahSelf = await prisma.familySubprofile.create({
        data: {
            patientProfileId: profileSarah.id,
            name: 'Sarah Mohamed',
            dateOfBirth: new Date('1990-03-15'),
            gender: 'FEMALE',
            relation: 'SELF',
            bloodType: 'A+',
        },
    });
    console.log('✅ Created subprofile: Sarah (Self)');

    // Sarah's daughter
    const sarahDaughter = await prisma.familySubprofile.create({
        data: {
            patientProfileId: profileSarah.id,
            name: 'Layla Mohamed',
            dateOfBirth: new Date('2020-11-05'),
            gender: 'FEMALE',
            relation: 'CHILD',
            bloodType: 'A+',
        },
    });
    console.log('✅ Created subprofile: Layla (Sarah\'s daughter)');

    // Khalid's self subprofile
    const khalidSelf = await prisma.familySubprofile.create({
        data: {
            patientProfileId: profileKhalid.id,
            name: 'Khalid Al-Mansour',
            dateOfBirth: new Date('1985-07-22'),
            gender: 'MALE',
            relation: 'SELF',
            bloodType: 'O+',
        },
    });
    console.log('✅ Created subprofile: Khalid (Self)');

    // Khalid's father
    const khalidFather = await prisma.familySubprofile.create({
        data: {
            patientProfileId: profileKhalid.id,
            name: 'Abdullah Al-Mansour',
            dateOfBirth: new Date('1955-02-10'),
            gender: 'MALE',
            relation: 'PARENT',
            bloodType: 'O-',
        },
    });
    console.log('✅ Created subprofile: Abdullah (Khalid\'s father)');

    // ──────────────────────────────────────────────────
    // 10. Health Data (Allergies, Conditions, Medications)
    // ──────────────────────────────────────────────────
    console.log('\n💊 Creating health data...');

    // Sarah's allergies
    await prisma.allergy.create({
        data: { subprofileId: sarahSelf.id, allergen: 'Penicillin', severity: 'SEVERE', reaction: 'Anaphylaxis' },
    });
    await prisma.allergy.create({
        data: { subprofileId: sarahSelf.id, allergen: 'Shellfish', severity: 'MODERATE', reaction: 'Hives' },
    });

    // Khalid's father — conditions
    await prisma.chronicCondition.create({
        data: { subprofileId: khalidFather.id, condition: 'Type 2 Diabetes', diagnosedDate: new Date('2010-06-15'), isActive: true },
    });
    await prisma.chronicCondition.create({
        data: { subprofileId: khalidFather.id, condition: 'Hypertension', diagnosedDate: new Date('2008-01-20'), isActive: true },
    });

    // Khalid's father — medications
    await prisma.currentMedication.create({
        data: {
            subprofileId: khalidFather.id,
            drugName: 'Metformin',
            dosage: '500mg',
            frequency: 'Twice daily',
            prescribedBy: 'Dr. Ahmed Hassan',
            startDate: new Date('2010-07-01'),
            isActive: true,
        },
    });
    await prisma.currentMedication.create({
        data: {
            subprofileId: khalidFather.id,
            drugName: 'Lisinopril',
            dosage: '10mg',
            frequency: 'Once daily',
            prescribedBy: 'Dr. Ahmed Hassan',
            startDate: new Date('2008-02-01'),
            isActive: true,
        },
    });

    // Sarah — medications
    await prisma.currentMedication.create({
        data: {
            subprofileId: sarahSelf.id,
            drugName: 'Vitamin D3',
            dosage: '2000 IU',
            frequency: 'Once daily',
            prescribedBy: 'Dr. Fatima Al-Rashid',
            startDate: new Date('2025-01-15'),
            isActive: true,
        },
    });

    console.log('✅ Created allergies, conditions, and medications');

    // ──────────────────────────────────────────────────
    // 11. Doctor-Patient Connections
    // ──────────────────────────────────────────────────
    console.log('\n🔗 Creating doctor-patient connections...');

    await prisma.doctorPatientConnection.create({
        data: {
            physicianUserId: drAhmed.id,
            patientUserId: patientSarah.id,
            subprofileId: sarahSelf.id,
            status: 'ACCEPTED',
            initiatedBy: patientSarah.id,
            connectedAt: now,
        },
    });
    console.log('✅ Connected: Dr. Ahmed ↔ Sarah');

    await prisma.doctorPatientConnection.create({
        data: {
            physicianUserId: drAhmed.id,
            patientUserId: patientKhalid.id,
            subprofileId: khalidFather.id,
            status: 'ACCEPTED',
            initiatedBy: patientKhalid.id,
            connectedAt: now,
        },
    });
    console.log('✅ Connected: Dr. Ahmed ↔ Khalid (for father Abdullah)');

    await prisma.doctorPatientConnection.create({
        data: {
            physicianUserId: drFatima.id,
            patientUserId: patientSarah.id,
            subprofileId: sarahDaughter.id,
            status: 'ACCEPTED',
            initiatedBy: patientSarah.id,
            connectedAt: now,
        },
    });
    console.log('✅ Connected: Dr. Fatima ↔ Sarah (for daughter Layla)');

    await prisma.doctorPatientConnection.create({
        data: {
            physicianUserId: drFatima.id,
            patientUserId: patientKhalid.id,
            subprofileId: khalidSelf.id,
            status: 'PENDING',
            initiatedBy: drFatima.id,
        },
    });
    console.log('✅ Pending: Dr. Fatima → Khalid (connection request)');

    // ──────────────────────────────────────────────────
    // 12. Sample Visit
    // ──────────────────────────────────────────────────
    console.log('\n📝 Creating sample visit...');

    const sampleVisit = await prisma.visit.create({
        data: {
            organizationId: orgClinicCairo.id,
            clinicId: clinicCairo.id,
            physicianId: profileAhmed.id,
            patientUserId: patientKhalid.id,
            subprofileId: khalidFather.id,
            status: 'COMPLETED',
            chiefComplaint: 'Routine follow-up for diabetes and hypertension management',
            diagnosis: ['Type 2 Diabetes Mellitus — controlled', 'Essential Hypertension — stable'],
            subjective: 'Patient reports good compliance with medications. No chest pain, shortness of breath, or palpitations. Blood sugar readings at home have been between 110-140 mg/dL fasting. Reports occasional mild headaches in the morning.',
            objective: 'BP: 130/82 mmHg. HR: 72 bpm regular. Weight: 78 kg (stable). Fasting blood glucose: 128 mg/dL. HbA1c: 6.8% (improved from 7.2%). Cardiac exam: normal S1 S2, no murmurs. Pedal pulses present bilaterally. No peripheral edema.',
            assessment: '1. Type 2 Diabetes Mellitus — well controlled on current regimen. HbA1c improved.\n2. Essential Hypertension — adequately controlled.\n3. Mild morning headaches — likely tension-type, monitor.',
            plan: '1. Continue Metformin 500mg twice daily.\n2. Continue Lisinopril 10mg once daily.\n3. Order: Lipid panel, Renal function tests, HbA1c in 3 months.\n4. Advise: Increase walking to 30 minutes daily. Reduce salt intake.\n5. Follow-up in 3 months or sooner if any concerns.',
            followUpDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 3 months from now
            followUpNotes: 'Follow-up for diabetes and hypertension review. Repeat HbA1c and lipid panel.',
            visitDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
            completedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        },
    });

    // Create prescription for the visit
    await prisma.prescription.create({
        data: {
            visitId: sampleVisit.id,
            physicianId: profileAhmed.id,
            subprofileId: khalidFather.id,
            status: 'SENT',
            medications: [
                { drugName: 'Metformin', dosage: '500mg', frequency: 'Twice daily', duration: '3 months', instructions: 'Take with meals' },
                { drugName: 'Lisinopril', dosage: '10mg', frequency: 'Once daily', duration: '3 months', instructions: 'Take in the morning' },
            ],
            signedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
            sentToPatientAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        },
    });

    // Create investigation requests
    await prisma.investigation.create({
        data: {
            visitId: sampleVisit.id,
            subprofileId: khalidFather.id,
            type: 'BLOOD_WORK',
            name: 'Lipid Panel',
            instructions: 'Fasting 12 hours before test',
            status: 'REQUESTED',
        },
    });
    await prisma.investigation.create({
        data: {
            visitId: sampleVisit.id,
            subprofileId: khalidFather.id,
            type: 'BLOOD_WORK',
            name: 'Renal Function Tests (BUN, Creatinine)',
            instructions: 'No special preparation needed',
            status: 'REQUESTED',
        },
    });

    console.log('✅ Created sample visit with SOAP note, prescription, and investigation requests');

    // ──────────────────────────────────────────────────
    // 13. Sample Drug Interaction Alert
    // ──────────────────────────────────────────────────
    console.log('\n⚠️ Creating sample drug interaction...');

    await prisma.drugInteraction.create({
        data: {
            subprofileId: khalidFather.id,
            drug1: 'Metformin',
            drug2: 'Lisinopril',
            severity: 'LOW',
            description: 'Lisinopril may increase the blood-sugar-lowering effect of Metformin. This combination is commonly prescribed but requires monitoring of blood glucose levels, particularly when initiating or changing doses.',
            recommendation: 'Monitor blood glucose levels regularly. No dosage adjustment typically required. Report symptoms of hypoglycemia (shakiness, sweating, confusion).',
        },
    });
    console.log('✅ Created sample drug interaction alert');

    // ──────────────────────────────────────────────────
    // 14. Sample Screening Recommendation
    // ──────────────────────────────────────────────────
    console.log('\n🩺 Creating screening recommendations...');

    await prisma.screeningRecommendation.create({
        data: {
            subprofileId: khalidFather.id,
            screeningType: 'DIABETIC_EYE_EXAM',
            reason: 'Patient has Type 2 Diabetes diagnosed over 10 years ago. Annual diabetic retinopathy screening is recommended per ADA guidelines to detect early signs of eye damage.',
            priority: 'RECOMMENDED',
            dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // Due in 1 month
        },
    });
    await prisma.screeningRecommendation.create({
        data: {
            subprofileId: khalidFather.id,
            screeningType: 'COLONOSCOPY',
            reason: 'Patient is 70+ years old. Routine colorectal cancer screening is recommended for patients aged 45-75.',
            priority: 'ROUTINE',
            dueDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000), // Due in 6 months
        },
    });
    await prisma.screeningRecommendation.create({
        data: {
            subprofileId: sarahSelf.id,
            screeningType: 'CHOLESTEROL',
            reason: 'Patient is 35 years old. Routine lipid panel screening is recommended every 5 years for adults starting at age 20, per USPSTF guidelines.',
            priority: 'ROUTINE',
            dueDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        },
    });
    console.log('✅ Created screening recommendations');

    // ──────────────────────────────────────────────────
    // SUMMARY
    // ──────────────────────────────────────────────────
    console.log('\n' + '═'.repeat(50));
    console.log('🎉 SEEDING COMPLETE!');
    console.log('═'.repeat(50));
    console.log('');
    console.log('📊 Summary:');
    console.log('   Organizations:     3');
    console.log('   Users:             7 (2 physicians, 1 receptionist, 2 patients, 1 admin, 1 team)');
    console.log('   Physician Profiles: 2');
    console.log('   Clinics:           2');
    console.log('   Clinic Staff:      1');
    console.log('   Patient Profiles:  2');
    console.log('   Family Subprofiles: 4');
    console.log('   Allergies:         2');
    console.log('   Chronic Conditions: 2');
    console.log('   Medications:       3');
    console.log('   Connections:       4 (3 accepted, 1 pending)');
    console.log('   Visits:            1 (with SOAP note)');
    console.log('   Prescriptions:     1');
    console.log('   Investigations:    2');
    console.log('   Drug Interactions: 1');
    console.log('   Screenings:        3');
    console.log('');
    console.log('🔐 All users password: Admin123!');
    console.log('');
    console.log('👥 Login accounts:');
    console.log('   admin@tebrazi.com         (Admin / Physician)');
    console.log('   dr.ahmed@tebrazi.com      (Physician — Cardiology)');
    console.log('   dr.fatima@tebrazi.com     (Physician — Family Medicine)');
    console.log('   nour@tebrazi.com          (Receptionist)');
    console.log('   sarah@tebrazi.com         (Patient)');
    console.log('   khalid@tebrazi.com        (Patient)');
    console.log('   melsaied@aimicromind.com  (Admin / Physician)');
    console.log('');
}

main()
    .catch((e) => {
        console.error('❌ Seeding failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
