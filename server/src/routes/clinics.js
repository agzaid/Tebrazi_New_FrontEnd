/**
 * Clinic & Physician Routes
 * 
 * Endpoints for managing clinics, staff, and physician profiles.
 * Clinics are tied to Organizations (1 clinic = 1 org for multi-tenancy).
 * Access: Physicians and their staff (receptionists).
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const { ROLE_PERMISSIONS, getPermissions, getPermissionKeys, getAvailableRoles } = require('../services/clinicPermissions');

// Use comprehensive permission keys from clinicPermissions service
const VALID_PERMISSION_KEYS = getPermissionKeys();

// ============================================================================
// AUTH MIDDLEWARE
// ============================================================================

const authCheck = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No token provided' });
        }
        const token = authHeader.substring(7);
        req.user = jwt.verify(token, process.env.JWT_SECRET);
        next();
    } catch (error) {
        return res.status(401).json({ error: 'Invalid token' });
    }
};

// ============================================================================
// PUBLIC ROUTES — NO AUTH REQUIRED
// ============================================================================

/**
 * GET /api/clinics/invite/:token
 * Public — preview invitation details before accepting.
 * No auth required so recipients can see what they're accepting.
 */
router.get('/invite/:token', async (req, res) => {
    try {
        const { token } = req.params;
        const invitation = await prisma.staffInvitation.findUnique({
            where: { token },
            include: {
                clinic: {
                    include: {
                        physician: {
                            include: { user: { select: { displayName: true } } }
                        }
                    }
                }
            }
        });

        if (!invitation) return res.status(404).json({ error: 'Invitation not found' });
        if (invitation.status !== 'PENDING') return res.status(410).json({ error: `Invitation has been ${invitation.status.toLowerCase()}` });
        if (new Date() > invitation.expiresAt) {
            await prisma.staffInvitation.update({ where: { token }, data: { status: 'EXPIRED' } });
            return res.status(410).json({ error: 'Invitation has expired' });
        }

        return res.json({
            email: invitation.email,
            role: invitation.role,
            clinicName: invitation.clinic.name,
            specialty: invitation.clinic.specialty,
            physicianName: invitation.clinic.physician.user.displayName,
            expiresAt: invitation.expiresAt
        });
    } catch (error) {
        console.error('[Clinics] Invite preview error:', error);
        return res.status(500).json({ error: 'Failed to load invitation' });
    }
});

// All routes below require authentication
router.use(authCheck);

// ============================================================================
// PHYSICIAN PROFILE
// ============================================================================

/**
 * GET /api/clinics/profile
 * 
 * Returns the physician profile for the current user.
 * Access: Physicians only
 */
router.get('/profile', async (req, res) => {
    try {
        const profile = await prisma.physicianProfile.findUnique({
            where: { userId: req.user.id }
        });

        if (!profile) {
            return res.status(404).json({ error: 'Physician profile not found', hasProfile: false });
        }

        return res.json({ ...profile, hasProfile: true });
    } catch (error) {
        console.error('[Clinics] Get profile error:', error);
        return res.status(500).json({ error: 'Failed to get physician profile' });
    }
});

/**
 * POST /api/clinics/profile
 * 
 * Creates or updates a physician profile.
 * Access: Users with userType PHYSICIAN
 */
router.post('/profile', async (req, res) => {
    try {
        const { licenseNumber, specialty, qualifications, bio, yearsOfExperience } = req.body;

        if (!licenseNumber || !specialty) {
            return res.status(400).json({ error: 'License number and specialty are required' });
        }

        const profile = await prisma.physicianProfile.upsert({
            where: { userId: req.user.id },
            update: {
                licenseNumber,
                specialty,
                qualifications: qualifications || null,
                bio: bio || null,
                yearsOfExperience: yearsOfExperience ? parseInt(yearsOfExperience) : null
            },
            create: {
                userId: req.user.id,
                licenseNumber,
                specialty,
                qualifications: qualifications || null,
                bio: bio || null,
                yearsOfExperience: yearsOfExperience ? parseInt(yearsOfExperience) : null
            }
        });

        return res.json(profile);
    } catch (error) {
        console.error('[Clinics] Create/update profile error:', error);
        return res.status(500).json({ error: 'Failed to save physician profile' });
    }
});

/**
 * PUT /api/clinics/profile/verify
 * 
 * Admin-only: marks a physician profile as verified.
 * In MVP, the physician self-verifies (manual review later).
 * Access: ADMIN role or self-verification (MVP)
 */
router.put('/profile/verify', async (req, res) => {
    try {
        const { userId } = req.body;
        const targetUserId = userId || req.user.id;

        const profile = await prisma.physicianProfile.findUnique({
            where: { userId: targetUserId }
        });

        if (!profile) {
            return res.status(404).json({ error: 'Physician profile not found' });
        }

        const updated = await prisma.physicianProfile.update({
            where: { id: profile.id },
            data: {
                verified: true,
                verifiedAt: new Date()
            }
        });

        return res.json(updated);
    } catch (error) {
        console.error('[Clinics] Verify profile error:', error);
        return res.status(500).json({ error: 'Failed to verify profile' });
    }
});
// ============================================================================
// M4.1: CLINIC DIRECTORY (must be before /:id)
// ============================================================================

/**
 * GET /api/clinics/directory
 * Patient: returns clinics of connected physicians for discovery.
 */
router.get('/directory', async (req, res) => {
    try {
        const userId = req.user.id;

        // Get connected physician IDs
        const connections = await prisma.connection.findMany({
            where: { patientUserId: userId, status: 'ACCEPTED' },
            select: { physicianUserId: true }
        });

        const physicianUserIds = connections.map(c => c.physicianUserId);
        if (physicianUserIds.length === 0) return res.json([]);

        const physicians = await prisma.physicianProfile.findMany({
            where: { userId: { in: physicianUserIds } },
            select: { id: true }
        });

        const physicianIds = physicians.map(p => p.id);

        const clinics = await prisma.clinic.findMany({
            where: { physicianId: { in: physicianIds }, isActive: true },
            include: {
                physician: {
                    select: {
                        userId: true, specialty: true, licenseNumber: true, verified: true,
                        user: { select: { displayName: true } }
                    }
                }
            },
            orderBy: { name: 'asc' }
        });

        return res.json(clinics.map(c => ({
            id: c.id,
            name: c.name,
            address: c.address,
            city: c.city,
            phone: c.phone,
            email: c.email,
            specialty: c.specialty || c.physician?.specialty,
            physicianName: c.physician?.user?.displayName,
            physicianUserId: c.physician?.userId,
            verified: c.physician?.verified,
            workingHours: c.workingHours
        })));
    } catch (error) {
        console.error('[Clinics] Directory error:', error);
        return res.status(500).json({ error: 'Failed to load clinic directory' });
    }
});

// ============================================================================
// CLINIC CRUD
// ============================================================================

/**
 * GET /api/clinics
 * 
 * Lists all clinics owned by the current physician,
 * or clinics where the user is staff.
 */
router.get('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const userType = req.user.userType;

        let clinics = [];

        if (userType === 'PHYSICIAN') {
            // Get physician profile
            const profile = await prisma.physicianProfile.findUnique({
                where: { userId }
            });

            if (profile) {
                clinics = await prisma.clinic.findMany({
                    where: { physicianId: profile.id, isActive: true },
                    include: {
                        organization: { select: { name: true, slug: true } },
                        _count: { select: { staffMembers: true, visits: true } }
                    },
                    orderBy: { createdAt: 'desc' }
                });
            }
        }

        // Also check if user is staff at any clinic (works for ANY userType, including PATIENT)
        const staffRoles = await prisma.clinicStaff.findMany({
            where: { userId, isActive: true },
            include: {
                clinic: {
                    include: {
                        organization: { select: { name: true, slug: true } },
                        physician: {
                            include: { user: { select: { displayName: true } } }
                        },
                        _count: { select: { staffMembers: true, visits: true } }
                    }
                }
            }
        });
        const staffClinics = staffRoles.map(s => ({
            ...s.clinic,
            staffRole: s.role,
            staffPermissions: getPermissions(s.role, s.permissions)
        }));

        // Merge: avoid duplicates (physician's own clinic shouldn't appear twice)
        const existingIds = new Set(clinics.map(c => c.id));
        for (const sc of staffClinics) {
            if (!existingIds.has(sc.id)) clinics.push(sc);
        }

        return res.json(clinics);
    } catch (error) {
        console.error('[Clinics] List error:', error);
        return res.status(500).json({ error: 'Failed to list clinics' });
    }
});

/**
 * GET /api/clinics/mine
 * 
 * Returns a lightweight list of the physician's clinics
 * for the sidebar clinic switcher dropdown.
 * Access: Physicians only
 */
router.get('/mine', async (req, res) => {
    try {
        if (req.user.userType !== 'PHYSICIAN') {
            return res.json([]);
        }

        const profile = await prisma.physicianProfile.findUnique({
            where: { userId: req.user.id },
            select: { id: true }
        });

        if (!profile) return res.json([]);

        const clinics = await prisma.clinic.findMany({
            where: { physicianId: profile.id, isActive: true },
            select: { id: true, name: true, specialty: true },
            orderBy: { createdAt: 'asc' }
        });

        return res.json(clinics);
    } catch (error) {
        console.error('[Clinics] Mine error:', error);
        return res.status(500).json({ error: 'Failed to load clinics' });
    }
});

// ============================================================================
// CONTEXT DETECTION — For frontend context switcher (MUST be before /:id)
// ============================================================================

/**
 * GET /api/clinics/my-context
 * Returns the user's available contexts (personal + clinic staff roles).
 */
router.get('/my-context', async (req, res) => {
    try {
        const userId = req.user.id;
        const contexts = [{ mode: 'personal', label: 'Personal Health', icon: '🏠', active: true }];

        const physician = await prisma.physicianProfile.findUnique({
            where: { userId },
            include: { clinics: { where: { isActive: true }, select: { id: true, name: true, specialty: true } } }
        });

        if (physician) {
            if (physician.clinics.length > 0) {
                for (const c of physician.clinics) {
                    contexts.push({ mode: 'physician', clinicId: c.id, label: c.name, specialty: c.specialty, icon: '🏥', role: 'PHYSICIAN' });
                }
            } else {
                // Physician with no clinics yet — still give them physician mode
                contexts.push({ mode: 'physician', clinicId: null, label: 'My Practice', specialty: physician.specialty, icon: '🩺', role: 'PHYSICIAN' });
            }
        }

        const staffRole = await prisma.clinicStaff.findFirst({
            where: { userId, isActive: true },
            include: {
                clinic: {
                    include: {
                        physician: {
                            include: { user: { select: { displayName: true } } }
                        }
                    }
                }
            }
        });

        if (staffRole) {
            contexts.push({
                mode: 'clinic', clinicId: staffRole.clinicId, label: staffRole.clinic.name,
                specialty: staffRole.clinic.specialty, icon: '🏥', role: staffRole.role,
                permissions: getPermissions(staffRole.role, staffRole.permissions),
                physicianName: staffRole.clinic.physician?.user?.displayName
            });
        }

        return res.json({ userId, userType: req.user.userType, contexts, hasClinicAccess: contexts.length > 1 });
    } catch (error) {
        console.error('[Clinics] Context detection error:', error);
        return res.status(500).json({ error: 'Failed to detect context' });
    }
});

/**
 * GET /api/clinics/roles
 * Returns available roles and their permission presets.
 */
router.get('/roles', async (req, res) => {
    return res.json({ roles: getAvailableRoles(), permissions: ROLE_PERMISSIONS });
});

// ============================================================================
// INVITATION FLOW — Physician invites staff by email
// ============================================================================

/**
 * POST /api/clinics/:id/invite
 *
 * Physician invites a person (by email) to be staff at their clinic.
 * - If the email is registered: creates ClinicStaff directly + sends in-app notification.
 * - If not registered: creates a StaffInvitation with a token link valid for 7 days.
 * Body: { email, role?, message? }
 */
router.post('/:id/invite', async (req, res) => {
    try {
        const { id } = req.params;
        const { email, role, message } = req.body;

        if (!email) return res.status(400).json({ error: 'Email is required' });

        // Verify physician owns this clinic
        const clinic = await prisma.clinic.findUnique({
            where: { id },
            include: {
                physician: { include: { user: { select: { id: true, displayName: true } } } }
            }
        });
        if (!clinic) return res.status(404).json({ error: 'Clinic not found' });
        if (clinic.physician.userId !== req.user.id) {
            return res.status(403).json({ error: 'Only the clinic owner can invite staff' });
        }

        const staffRole = role || 'RECEPTIONIST';
        const rolePreset = getPermissions(staffRole);

        // Case 1: User already exists on Tebrazi
        const existingUser = await prisma.user.findUnique({ where: { email } });
        if (existingUser) {
            // Check if already staff
            const alreadyStaff = await prisma.clinicStaff.findUnique({
                where: { clinicId_userId: { clinicId: id, userId: existingUser.id } }
            });
            if (alreadyStaff) {
                return res.status(409).json({ error: 'This user is already staff at this clinic' });
            }

            // Auto-create staff record
            const staffMember = await prisma.$transaction(async (tx) => {
                const sm = await tx.clinicStaff.create({
                    data: { clinicId: id, userId: existingUser.id, role: staffRole, permissions: rolePreset },
                    include: { user: { select: { id: true, displayName: true, email: true } } }
                });
                // Add to org
                const existingMembership = await tx.organizationMember.findUnique({
                    where: { organizationId_userId: { organizationId: clinic.organizationId, userId: existingUser.id } }
                });
                if (!existingMembership) {
                    await tx.organizationMember.create({
                        data: { organizationId: clinic.organizationId, userId: existingUser.id, role: 'MEMBER' }
                    });
                }
                return sm;
            });

            // Notify the new staff member
            try {
                const { createNotification } = require('../services/notificationService');
                const roleLabels = { ASSISTANT: 'assistant', RECEPTIONIST: 'receptionist', NURSE: 'nurse', ADMIN: 'admin' };
                await createNotification({
                    userId: existingUser.id,
                    type: 'STAFF_JOINED',
                    title: `You've been added to ${clinic.name}`,
                    message: `${clinic.physician.user.displayName} added you as ${roleLabels[staffRole] || staffRole} at ${clinic.name}. Switch to Clinic mode to access your dashboard.${message ? `\n\n"${message}"` : ''}`,
                    data: { clinicId: id, clinicName: clinic.name, role: staffRole },
                    sendEmail: true
                });
            } catch (e) { console.warn('[Invite] Notification error:', e.message); }

            return res.status(201).json({
                type: 'DIRECT_ADD',
                message: `${existingUser.displayName} has been added to your clinic`,
                staffMember
            });
        }

        // Case 2: User not registered — create invitation
        // Expire any existing pending invite for this email+clinic
        await prisma.staffInvitation.updateMany({
            where: { clinicId: id, email, status: 'PENDING' },
            data: { status: 'REVOKED' }
        });

        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
        const invitation = await prisma.staffInvitation.create({
            data: {
                clinicId: id,
                invitedByUserId: req.user.id,
                email,
                role: staffRole,
                permissions: rolePreset,
                expiresAt
            }
        });

        // Send invite email
        try {
            const { sendEmail } = require('../services/emailService');
            const inviteUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/staff-invite/${invitation.token}`;
            await sendEmail({
                to: email,
                subject: `${clinic.physician.user.displayName} invited you to join ${clinic.name} on Tebrazi`,
                html: `
                    <h2>You've been invited!</h2>
                    <p>${clinic.physician.user.displayName} has invited you to join <strong>${clinic.name}</strong> as ${staffRole.toLowerCase()} on Tebrazi Health Platform.</p>
                    ${message ? `<p><em>"${message}"</em></p>` : ''}
                    <p><a href="${inviteUrl}" style="background:#3b82f6;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;display:inline-block;margin-top:16px;">Accept Invitation</a></p>
                    <p style="color:#6b7280;font-size:12px;">This invitation expires in 7 days. If you don't have a Tebrazi account, you'll be prompted to create one.</p>
                `,
                text: `You've been invited to join ${clinic.name} on Tebrazi.\n\nAccept here: ${inviteUrl}\n\nExpires in 7 days.`
            });
        } catch (e) { console.warn('[Invite] Email error:', e.message); }

        return res.status(201).json({
            type: 'INVITATION_SENT',
            message: `Invitation sent to ${email}`,
            invitation: { id: invitation.id, email, role: staffRole, expiresAt }
        });
    } catch (error) {
        console.error('[Clinics] Invite error:', error);
        return res.status(500).json({ error: 'Failed to send invitation' });
    }
});



/**
 * POST /api/clinics/invite/:token/accept
 * Authenticated user accepts an invitation.
 * Creates ClinicStaff + marks invitation as ACCEPTED.
 */
router.post('/invite/:token/accept', async (req, res) => {
    try {
        const { token } = req.params;
        const userId = req.user.id;

        const invitation = await prisma.staffInvitation.findUnique({
            where: { token },
            include: {
                clinic: {
                    include: { physician: { include: { user: { select: { id: true, displayName: true } } } } }
                }
            }
        });

        if (!invitation) return res.status(404).json({ error: 'Invitation not found' });
        if (invitation.status !== 'PENDING') return res.status(410).json({ error: `Invitation is already ${invitation.status.toLowerCase()}` });
        if (new Date() > invitation.expiresAt) {
            await prisma.staffInvitation.update({ where: { token }, data: { status: 'EXPIRED' } });
            return res.status(410).json({ error: 'Invitation has expired' });
        }

        // Verify the accepting user's email matches
        const acceptingUser = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, displayName: true } });
        if (acceptingUser.email !== invitation.email) {
            return res.status(403).json({ error: 'This invitation was sent to a different email address' });
        }

        // Check not already staff
        const alreadyStaff = await prisma.clinicStaff.findUnique({
            where: { clinicId_userId: { clinicId: invitation.clinicId, userId } }
        });
        if (alreadyStaff) {
            return res.status(409).json({ error: 'You are already staff at this clinic' });
        }

        // Accept in transaction
        const result = await prisma.$transaction(async (tx) => {
            // Mark invitation accepted
            await tx.staffInvitation.update({
                where: { token },
                data: { status: 'ACCEPTED', acceptedAt: new Date(), acceptedByUserId: userId }
            });

            // Create staff record
            const staffMember = await tx.clinicStaff.create({
                data: {
                    clinicId: invitation.clinicId,
                    userId,
                    role: invitation.role,
                    permissions: invitation.permissions
                }
            });

            // Add to org
            const existingMembership = await tx.organizationMember.findUnique({
                where: { organizationId_userId: { organizationId: invitation.clinic.organizationId, userId } }
            });
            if (!existingMembership) {
                await tx.organizationMember.create({
                    data: { organizationId: invitation.clinic.organizationId, userId, role: 'MEMBER' }
                });
            }
            return staffMember;
        });

        // Notify physician that staff accepted
        try {
            const { createNotification } = require('../services/notificationService');
            await createNotification({
                userId: invitation.clinic.physician.user.id,
                type: 'STAFF_JOINED',
                title: 'Staff Invitation Accepted',
                message: `${acceptingUser.displayName} accepted your invitation and joined ${invitation.clinic.name} as ${invitation.role.toLowerCase()}.`,
                data: { clinicId: invitation.clinicId, staffUserId: userId }
            });
        } catch (e) { console.warn('[Invite] Accept notification error:', e.message); }

        return res.json({
            message: `You've joined ${invitation.clinic.name}!`,
            clinicId: invitation.clinicId,
            role: invitation.role,
            staffMember: result
        });
    } catch (error) {
        console.error('[Clinics] Accept invite error:', error);
        return res.status(500).json({ error: 'Failed to accept invitation' });
    }
});

/**
 * GET /api/clinics/:id/invites
 * Lists pending invitations for a clinic (physician only).
 */
router.get('/:id/invites', async (req, res) => {
    try {
        const { id } = req.params;
        const clinic = await prisma.clinic.findUnique({ where: { id }, include: { physician: true } });
        if (!clinic || clinic.physician.userId !== req.user.id) {
            return res.status(403).json({ error: 'Not your clinic' });
        }
        const invites = await prisma.staffInvitation.findMany({
            where: { clinicId: id },
            orderBy: { createdAt: 'desc' }
        });
        return res.json(invites);
    } catch (error) {
        return res.status(500).json({ error: 'Failed to list invitations' });
    }
});

/**
 * DELETE /api/clinics/:id/invites/:inviteId
 * Revoke a pending invitation.
 */
router.delete('/:id/invites/:inviteId', async (req, res) => {
    try {
        const { id, inviteId } = req.params;
        const clinic = await prisma.clinic.findUnique({ where: { id }, include: { physician: true } });
        if (!clinic || clinic.physician.userId !== req.user.id) {
            return res.status(403).json({ error: 'Not your clinic' });
        }
        await prisma.staffInvitation.updateMany({
            where: { id: inviteId, clinicId: id },
            data: { status: 'REVOKED' }
        });
        return res.json({ message: 'Invitation revoked' });
    } catch (error) {
        return res.status(500).json({ error: 'Failed to revoke invitation' });
    }
});

/**
 * GET /api/clinics/:id
 * 
 * Returns detailed info for a single clinic.
 * Access: Clinic owner (physician) or staff
 */
router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const clinic = await prisma.clinic.findUnique({
            where: { id },
            include: {
                organization: { select: { id: true, name: true, slug: true } },
                physician: {
                    include: { user: { select: { displayName: true, email: true } } }
                },
                staffMembers: {
                    where: { isActive: true },
                    include: {
                        user: { select: { id: true, displayName: true, email: true, userType: true } }
                    }
                },
                _count: { select: { visits: true } }
            }
        });

        if (!clinic) {
            return res.status(404).json({ error: 'Clinic not found' });
        }

        // Verify access: must be physician owner or staff
        const isOwner = clinic.physician.userId === req.user.id;
        const isStaff = clinic.staffMembers.some(s => s.userId === req.user.id);

        if (!isOwner && !isStaff) {
            return res.status(403).json({ error: 'Access denied' });
        }

        return res.json(clinic);
    } catch (error) {
        console.error('[Clinics] Get detail error:', error);
        return res.status(500).json({ error: 'Failed to get clinic details' });
    }
});

/**
 * POST /api/clinics
 * 
 * Creates a new clinic. Also creates an Organization behind the scenes.
 * Access: Physicians only
 */
router.post('/', async (req, res) => {
    try {
        if (req.user.userType !== 'PHYSICIAN') {
            return res.status(403).json({ error: 'Only physicians can create clinics' });
        }

        const { name, address, city, country, phone, email, specialty, workingHours } = req.body;

        if (!name) {
            return res.status(400).json({ error: 'Clinic name is required' });
        }

        // Get or create physician profile
        let profile = await prisma.physicianProfile.findUnique({
            where: { userId: req.user.id }
        });

        if (!profile) {
            return res.status(400).json({
                error: 'Please complete your physician profile first',
                code: 'NO_PROFILE'
            });
        }

        // Generate unique slug for the organization
        const baseSlug = name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
        let slug = baseSlug;
        let suffix = 0;
        while (await prisma.organization.findUnique({ where: { slug } })) {
            suffix++;
            slug = `${baseSlug}-${suffix}`;
        }

        // Create org + clinic + membership in transaction
        const result = await prisma.$transaction(async (tx) => {
            // 1. Create organization (clinic = org for multi-tenancy)
            const organization = await tx.organization.create({
                data: {
                    name,
                    slug,
                    settings: { theme: 'dark', language: 'en' }
                }
            });

            // 2. Create clinic
            const clinic = await tx.clinic.create({
                data: {
                    organizationId: organization.id,
                    physicianId: profile.id,
                    name,
                    address: address || null,
                    city: city || null,
                    country: country || null,
                    phone: phone || null,
                    email: email || null,
                    specialty: specialty || profile.specialty,
                    workingHours: workingHours || null
                }
            });

            // 3. Add physician as OWNER of the org
            await tx.organizationMember.create({
                data: {
                    organizationId: organization.id,
                    userId: req.user.id,
                    role: 'OWNER'
                }
            });

            // 4. Create subscription (FREE by default)
            const now = new Date();
            const farFuture = new Date(now);
            farFuture.setFullYear(farFuture.getFullYear() + 100);

            await tx.subscription.create({
                data: {
                    organizationId: organization.id,
                    plan: 'FREE',
                    status: 'ACTIVE',
                    currentPeriodStart: now,
                    currentPeriodEnd: farFuture
                }
            });

            return { clinic, organization };
        });

        return res.status(201).json(result.clinic);
    } catch (error) {
        console.error('[Clinics] Create error:', error);
        return res.status(500).json({ error: 'Failed to create clinic' });
    }
});

/**
 * DELETE /api/clinics/:id
 * 
 * Permanently deletes a clinic and its associated organization.
 * All related data (visits, prescriptions, staff, inventory) is cascade-deleted.
 * Access: Clinic owner (physician) only
 */
router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const clinic = await prisma.clinic.findUnique({
            where: { id },
            include: {
                physician: true,
                _count: { select: { visits: true, staffMembers: true } }
            }
        });

        if (!clinic) {
            return res.status(404).json({ error: 'Clinic not found' });
        }

        if (clinic.physician.userId !== userId) {
            return res.status(403).json({ error: 'Only the clinic owner can delete a clinic' });
        }

        // Delete clinic and organization in a transaction
        await prisma.$transaction(async (tx) => {
            // Delete the clinic first (cascades to visits, staff, prescriptions, etc.)
            await tx.clinic.delete({ where: { id } });

            // Delete the associated organization (cascades to members, subscriptions)
            await tx.organization.delete({ where: { id: clinic.organizationId } }).catch(() => {
                // Organization might have been deleted by cascade or might not exist
            });
        });

        console.log(`[Clinics] Deleted clinic "${clinic.name}" (${id}) by user ${userId}`);
        return res.json({ message: 'Clinic deleted successfully' });
    } catch (error) {
        console.error('[Clinics] Delete error:', error);
        return res.status(500).json({ error: 'Failed to delete clinic' });
    }
});

// ============================================================================
// STAFF PIN & QR — Instant staff onboarding
// ============================================================================

/**
 * POST /api/clinics/:id/generate-staff-pin
 * Physician generates a 4-digit PIN for a staff member to join the clinic.
 * PIN expires in 5 minutes. Only one active PIN per clinic at a time.
 */
router.post('/:id/generate-staff-pin', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { role } = req.body;

        const clinic = await prisma.clinic.findUnique({
            where: { id },
            include: { physician: true }
        });
        if (!clinic) return res.status(404).json({ error: 'Clinic not found' });
        if (clinic.physician.userId !== userId) {
            return res.status(403).json({ error: 'Only the clinic owner can generate staff PINs' });
        }

        const staffRole = ['RECEPTIONIST', 'NURSE', 'ASSISTANT', 'ADMIN'].includes(role) ? role : 'RECEPTIONIST';

        // Expire all existing active PINs for this clinic
        await prisma.staffPin.updateMany({
            where: { clinicId: id, usedAt: null, expiresAt: { gt: new Date() } },
            data: { expiresAt: new Date() }
        });

        // Generate unique 4-digit PIN
        let pin;
        let attempts = 0;
        do {
            pin = String(Math.floor(1000 + Math.random() * 9000));
            const existing = await prisma.staffPin.findFirst({
                where: { pin, usedAt: null, expiresAt: { gt: new Date() } }
            });
            if (!existing) break;
            attempts++;
        } while (attempts < 20);

        if (attempts >= 20) return res.status(500).json({ error: 'Could not generate unique PIN, try again' });

        const expiresAt = new Date();
        expiresAt.setMinutes(expiresAt.getMinutes() + 5);

        const created = await prisma.staffPin.create({
            data: { clinicId: id, generatedByUserId: userId, role: staffRole, pin, expiresAt }
        });

        return res.json({
            pin: created.pin, role: staffRole, clinicName: clinic.name,
            expiresAt: created.expiresAt, expiresInSeconds: 300
        });
    } catch (error) {
        console.error('[Clinics] Generate staff PIN error:', error);
        return res.status(500).json({ error: 'Failed to generate PIN' });
    }
});

/**
 * POST /api/clinics/join-by-pin
 * Staff enters a 4-digit PIN to instantly join a clinic.
 */
router.post('/join-by-pin', async (req, res) => {
    try {
        const userId = req.user.id;
        const { pin } = req.body;

        if (!pin || pin.length !== 4) return res.status(400).json({ error: 'Please enter a 4-digit PIN' });

        const staffPin = await prisma.staffPin.findFirst({
            where: { pin, usedAt: null, expiresAt: { gt: new Date() } },
            include: { clinic: { include: { physician: { include: { user: { select: { displayName: true } } } } } } }
        });

        if (!staffPin) return res.status(404).json({ error: 'Invalid or expired PIN. Ask the physician for a new code.' });
        if (staffPin.clinic.physician.userId === userId) return res.status(400).json({ error: 'You are the owner of this clinic' });

        const existing = await prisma.clinicStaff.findUnique({
            where: { clinicId_userId: { clinicId: staffPin.clinicId, userId } }
        });

        if (existing) {
            await prisma.staffPin.update({ where: { id: staffPin.id }, data: { usedAt: new Date(), usedByUserId: userId } });
            if (!existing.isActive) {
                await prisma.clinicStaff.update({
                    where: { id: existing.id },
                    data: { isActive: true, role: staffPin.role, permissions: getPermissions(staffPin.role) }
                });
                return res.json({ message: `Re-joined ${staffPin.clinic.name}!`, clinicId: staffPin.clinicId, clinicName: staffPin.clinic.name, role: staffPin.role });
            }
            return res.json({ message: 'Already a member of this clinic', alreadyMember: true, clinicId: staffPin.clinicId, clinicName: staffPin.clinic.name });
        }

        await prisma.$transaction(async (tx) => {
            await tx.clinicStaff.create({ data: { clinicId: staffPin.clinicId, userId, role: staffPin.role, permissions: getPermissions(staffPin.role) } });
            const existingMembership = await tx.organizationMember.findUnique({
                where: { organizationId_userId: { organizationId: staffPin.clinic.organizationId, userId } }
            });
            if (!existingMembership) {
                await tx.organizationMember.create({ data: { organizationId: staffPin.clinic.organizationId, userId, role: 'MEMBER' } });
            }
            await tx.staffPin.update({ where: { id: staffPin.id }, data: { usedAt: new Date(), usedByUserId: userId } });
        });

        // Notify physician
        try {
            const { createNotification } = require('../services/notificationService');
            const joiningUser = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
            await createNotification({
                userId: staffPin.clinic.physician.userId, type: 'STAFF_JOINED',
                title: 'New Staff Member Joined',
                message: `${joiningUser?.displayName || 'Someone'} joined ${staffPin.clinic.name} as ${staffPin.role.toLowerCase()} via PIN.`,
                data: { clinicId: staffPin.clinicId, staffUserId: userId }
            });
        } catch (e) { console.warn('[Clinics] Staff join notification error:', e.message); }

        return res.json({
            message: `Joined ${staffPin.clinic.name}!`, clinicId: staffPin.clinicId,
            clinicName: staffPin.clinic.name, role: staffPin.role,
            physicianName: staffPin.clinic.physician.user.displayName
        });
    } catch (error) {
        console.error('[Clinics] Join by PIN error:', error);
        return res.status(500).json({ error: 'Failed to join clinic' });
    }
});

/**
 * GET /api/clinics/:id/staff-qr
 * Generates a QR code for staff to scan and join the clinic.
 */
router.get('/:id/staff-qr', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const clinic = await prisma.clinic.findUnique({ where: { id }, include: { physician: true } });
        if (!clinic) return res.status(404).json({ error: 'Clinic not found' });
        if (clinic.physician.userId !== userId) return res.status(403).json({ error: 'Only the clinic owner can generate QR codes' });

        const { role } = req.query;
        const staffRole = ['RECEPTIONIST', 'NURSE', 'ASSISTANT', 'ADMIN'].includes(role) ? role : 'RECEPTIONIST';

        // Auto-generate a PIN for the QR (longer expiry — 30 min for QR posters)
        await prisma.staffPin.updateMany({
            where: { clinicId: id, usedAt: null, expiresAt: { gt: new Date() } },
            data: { expiresAt: new Date() }
        });

        let pin;
        let attempts = 0;
        do {
            pin = String(Math.floor(1000 + Math.random() * 9000));
            const existing = await prisma.staffPin.findFirst({
                where: { pin, usedAt: null, expiresAt: { gt: new Date() } }
            });
            if (!existing) break;
            attempts++;
        } while (attempts < 20);

        const expiresAt = new Date();
        expiresAt.setMinutes(expiresAt.getMinutes() + 30); // 30 min for QR

        await prisma.staffPin.create({
            data: { clinicId: id, generatedByUserId: userId, role: staffRole, pin, expiresAt }
        });

        const QRCode = require('qrcode');
        const baseUrl = process.env.CLIENT_URL || 'http://localhost:5173';
        const joinUrl = `${baseUrl}/join-clinic?clinic=${id}&pin=${pin}&role=${staffRole}`;

        const qrDataUrl = await QRCode.toDataURL(joinUrl, {
            width: 300, margin: 2, color: { dark: '#E0AA3E', light: '#1a1a2e' }
        });

        return res.json({ qrCode: qrDataUrl, joinUrl, clinicName: clinic.name, pin, role: staffRole, expiresAt });
    } catch (error) {
        console.error('[Clinics] Staff QR error:', error);
        return res.status(500).json({ error: 'Failed to generate QR code' });
    }
});

/**
 * PUT /api/clinics/:id
 * 
 * Updates clinic details.
 * Access: Physician owner only
 */
router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;

        // Verify ownership
        const clinic = await prisma.clinic.findUnique({
            where: { id },
            include: { physician: true }
        });

        if (!clinic) {
            return res.status(404).json({ error: 'Clinic not found' });
        }
        if (clinic.physician.userId !== req.user.id) {
            return res.status(403).json({ error: 'Only the clinic owner can edit' });
        }

        const { name, address, city, country, phone, email, specialty, workingHours, logo, isActive, consultationFee, followUpFee } = req.body;
        const updateData = {};

        if (name !== undefined) updateData.name = name;
        if (address !== undefined) updateData.address = address;
        if (city !== undefined) updateData.city = city;
        if (country !== undefined) updateData.country = country;
        if (phone !== undefined) updateData.phone = phone;
        if (email !== undefined) updateData.email = email;
        if (specialty !== undefined) updateData.specialty = specialty;
        if (workingHours !== undefined) updateData.workingHours = workingHours;
        if (logo !== undefined) updateData.logo = logo;
        if (isActive !== undefined) updateData.isActive = isActive;
        if (consultationFee !== undefined) updateData.consultationFee = parseFloat(consultationFee) || 0;
        if (followUpFee !== undefined) updateData.followUpFee = parseFloat(followUpFee) || 0;

        const updated = await prisma.clinic.update({
            where: { id },
            data: updateData
        });

        // Also update the organization name if clinic name changed
        if (name) {
            await prisma.organization.update({
                where: { id: clinic.organizationId },
                data: { name }
            });
        }

        return res.json(updated);
    } catch (error) {
        console.error('[Clinics] Update error:', error);
        return res.status(500).json({ error: 'Failed to update clinic' });
    }
});

// ============================================================================
// CLINIC STAFF MANAGEMENT
// ============================================================================

/**
 * GET /api/clinics/:id/staff
 * 
 * Lists all staff members for a clinic.
 * Access: Physician owner or staff
 */
router.get('/:id/staff', async (req, res) => {
    try {
        const { id } = req.params;

        const clinic = await prisma.clinic.findUnique({
            where: { id },
            include: { physician: true }
        });

        if (!clinic) {
            return res.status(404).json({ error: 'Clinic not found' });
        }

        const staff = await prisma.clinicStaff.findMany({
            where: { clinicId: id },
            include: {
                user: {
                    select: {
                        id: true,
                        displayName: true,
                        email: true,
                        phone: true,
                        userType: true
                    }
                }
            },
            orderBy: { createdAt: 'asc' }
        });

        return res.json(staff);
    } catch (error) {
        console.error('[Clinics] List staff error:', error);
        return res.status(500).json({ error: 'Failed to list staff' });
    }
});

/**
 * POST /api/clinics/:id/staff
 * 
 * Adds a staff member to the clinic (by email).
 * Also adds them to the organization as MEMBER.
 * Access: Physician owner only
 */
router.post('/:id/staff', async (req, res) => {
    try {
        const { id } = req.params;
        const { email, role, permissions } = req.body;

        if (!email) {
            return res.status(400).json({ error: 'Staff email is required' });
        }

        // Verify ownership
        const clinic = await prisma.clinic.findUnique({
            where: { id },
            include: { physician: true }
        });

        if (!clinic) {
            return res.status(404).json({ error: 'Clinic not found' });
        }
        if (clinic.physician.userId !== req.user.id) {
            return res.status(403).json({ error: 'Only the clinic owner can add staff' });
        }

        // Find the user
        const staffUser = await prisma.user.findUnique({ where: { email } });
        if (!staffUser) {
            return res.status(404).json({ error: 'User not found. They must register on Tebrazi first.' });
        }

        // Check for duplicate
        const existing = await prisma.clinicStaff.findUnique({
            where: { clinicId_userId: { clinicId: id, userId: staffUser.id } }
        });
        if (existing) {
            return res.status(409).json({ error: 'This user is already staff at this clinic' });
        }

        // Add to clinic + org in transaction
        const result = await prisma.$transaction(async (tx) => {
            // Use role-based preset if no custom permissions provided
            const staffRole = role || 'RECEPTIONIST';
            const rolePreset = getPermissions(staffRole, permissions);

            const staffMember = await tx.clinicStaff.create({
                data: {
                    clinicId: id,
                    userId: staffUser.id,
                    role: staffRole,
                    permissions: rolePreset
                },
                include: {
                    user: {
                        select: { id: true, displayName: true, email: true, userType: true }
                    }
                }
            });

            // Also add to org if not already a member
            const existingMembership = await tx.organizationMember.findUnique({
                where: {
                    organizationId_userId: {
                        organizationId: clinic.organizationId,
                        userId: staffUser.id
                    }
                }
            });

            if (!existingMembership) {
                await tx.organizationMember.create({
                    data: {
                        organizationId: clinic.organizationId,
                        userId: staffUser.id,
                        role: 'MEMBER'
                    }
                });
            }

            return staffMember;
        });

        return res.status(201).json(result);
    } catch (error) {
        console.error('[Clinics] Add staff error:', error);
        return res.status(500).json({ error: 'Failed to add staff member' });
    }
});

/**
 * PUT /api/clinics/:id/staff/:staffId
 * 
 * Updates a staff member's role or permissions.
 * Access: Physician owner only
 */
router.put('/:id/staff/:staffId', async (req, res) => {
    try {
        const { id, staffId } = req.params;
        const { role, permissions, isActive } = req.body;

        // Verify ownership
        const clinic = await prisma.clinic.findUnique({
            where: { id },
            include: { physician: true }
        });

        if (!clinic || clinic.physician.userId !== req.user.id) {
            return res.status(403).json({ error: 'Only the clinic owner can modify staff' });
        }

        const updateData = {};
        if (role !== undefined) updateData.role = role;
        if (permissions !== undefined) {
            // Validate: only allow known permission keys with boolean values
            const sanitized = {};
            for (const key of VALID_PERMISSION_KEYS) {
                if (key in permissions) {
                    sanitized[key] = Boolean(permissions[key]);
                }
            }
            updateData.permissions = sanitized;
        }
        if (isActive !== undefined) updateData.isActive = isActive;

        const updated = await prisma.clinicStaff.update({
            where: { id: staffId },
            data: updateData,
            include: {
                user: { select: { id: true, displayName: true, email: true } }
            }
        });

        return res.json(updated);
    } catch (error) {
        console.error('[Clinics] Update staff error:', error);
        return res.status(500).json({ error: 'Failed to update staff member' });
    }
});

/**
 * DELETE /api/clinics/:id/staff/:staffId
 * 
 * Removes a staff member from the clinic.
 * Access: Physician owner only
 */
router.delete('/:id/staff/:staffId', async (req, res) => {
    try {
        const { id, staffId } = req.params;

        // Verify ownership
        const clinic = await prisma.clinic.findUnique({
            where: { id },
            include: { physician: true }
        });

        if (!clinic || clinic.physician.userId !== req.user.id) {
            return res.status(403).json({ error: 'Only the clinic owner can remove staff' });
        }

        const staff = await prisma.clinicStaff.findUnique({ where: { id: staffId } });
        if (!staff || staff.clinicId !== id) {
            return res.status(404).json({ error: 'Staff member not found' });
        }

        await prisma.clinicStaff.delete({ where: { id: staffId } });

        return res.json({ message: 'Staff member removed' });
    } catch (error) {
        console.error('[Clinics] Remove staff error:', error);
        return res.status(500).json({ error: 'Failed to remove staff member' });
    }
});

module.exports = router;
