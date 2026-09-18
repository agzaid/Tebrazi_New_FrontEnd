/**
 * Authentication Routes
 * 
 * Concrete implementation of auth endpoints using Prisma + bcrypt + JWT.
 * Extends the SDK AuthController pattern with direct route handlers.
 */

const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { authCheck } = require('../middleware/auth');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const logger = require('../lib/logger');

// ── Profile picture upload config ──────────────────────
const PROFILE_PIC_DIR = path.join(__dirname, '../../uploads/profile-pictures');
if (!fs.existsSync(PROFILE_PIC_DIR)) {
    fs.mkdirSync(PROFILE_PIC_DIR, { recursive: true });
}

const profilePicStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, PROFILE_PIC_DIR),
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
        cb(null, `${req.user.id}-${Date.now()}${ext}`);
    }
});

const profilePicUpload = multer({
    storage: profilePicStorage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
    fileFilter: (req, file, cb) => {
        const allowed = /\.(jpg|jpeg|png|webp|gif)$/i;
        if (allowed.test(path.extname(file.originalname))) {
            cb(null, true);
        } else {
            cb(new Error('Only image files (jpg, png, webp, gif) are allowed'));
        }
    }
});

/**
 * POST /api/auth/login
 * 
 * Accepts { username, password } where username is an email OR phone number.
 * Auto-detects: if it starts with + or is all digits → phone lookup, else → email.
 * Returns { token, user } on success.
 */
router.post('/login', async (req, res) => {
    try {
        const { username, password, email: bodyEmail, loginAs } = req.body;
        const identifier = (bodyEmail || username || '').trim();

        if (!identifier || !password) {
            return res.status(400).json({
                error: 'Validation failed',
                message: 'Phone/email and password are required'
            });
        }

        // Auto-detect phone vs email
        const isPhone = /^\+?\d[\d\s\-]{6,}$/.test(identifier);
        const normalizedPhone = isPhone ? identifier.replace(/[\s\-]/g, '') : null;
        const normalizedEmail = isPhone ? null : identifier.toLowerCase();

        // Find user by phone or email
        let user;
        if (isPhone) {
            user = await prisma.user.findUnique({
                where: { phone: normalizedPhone },
                include: { memberships: { include: { organization: true } } }
            });
        }
        // If not found by phone (or wasn't a phone), try by email (case-insensitive)
        if (!user && normalizedEmail) {
            const emailWhere = { email: { equals: normalizedEmail, mode: 'insensitive' } };
            // If loginAs is specified, filter by userType to support dual accounts
            if (loginAs) {
                emailWhere.userType = loginAs;
            }
            user = await prisma.user.findFirst({
                where: emailWhere,
                include: { memberships: { include: { organization: true } } }
            });
        }

        if (!user) {
            return res.status(401).json({
                error: 'Unauthorized',
                message: 'Invalid credentials'
            });
        }

        // Role-aware login: check if user's role is allowed for this portal
        // Frontend should send loginContext ('admin' | 'student' | custom) to enable portal filtering
        const loginContext = req.body.loginContext || 'default';
        const rolePortalMap = {
            admin: ['admin', 'manager', 'user', 'viewer'],
            student: ['student'],
            default: null, // null = allow all roles (backwards compatible)
        };
        const allowedRoles = rolePortalMap[loginContext];

        if (allowedRoles && !allowedRoles.includes(user.role.toLowerCase())) {
            return res.status(401).json({
                error: 'WrongPortal',
                message: `This is a ${user.role} account.`,
                redirectRole: user.role.toLowerCase(),
            });
        }

        // Check if user is active
        if (!user.active) {
            return res.status(401).json({
                error: 'Unauthorized',
                message: 'Account is deactivated'
            });
        }

        // Verify password
        const validPassword = await bcrypt.compare(password, user.passwordHash);
        if (!validPassword) {
            return res.status(401).json({
                error: 'Unauthorized',
                message: 'Invalid credentials'
            });
        }

        // Get primary organization
        const primaryOrg = user.memberships.length > 0
            ? user.memberships[0].organization
            : null;

        // Generate JWT token
        const token = jwt.sign(
            {
                id: user.id,
                email: user.email,
                role: user.role,
                userType: user.userType,
                displayName: user.displayName,
                organizationId: primaryOrg?.id || null
            },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
        );

        // Return success
        return res.json({
            token,
            user: {
                id: user.id,
                email: user.email,
                name: user.displayName,
                displayName: user.displayName,
                role: user.role,
                userType: user.userType,
                phone: user.phone,
                profilePictureUrl: user.profilePictureUrl || null,
                organizationId: primaryOrg?.id || null,
                organizationName: primaryOrg?.name || null
            }
        });

    } catch (error) {
        logger.error({ err: error }, '[Auth] Login error');
        return res.status(500).json({
            error: 'Internal Server Error',
            message: 'Login failed'
        });
    }
});

/**
 * POST /api/auth/logout
 */
router.post('/logout', (req, res) => {
    res.json({ message: 'Logout successful' });
});

/**
 * GET /api/auth/me
 * Returns current user from JWT token
 */
router.get('/me', async (req, res) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No token provided' });
        }

        const token = authHeader.substring(7);
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const user = await prisma.user.findUnique({
            where: { id: decoded.id },
            select: {
                id: true,
                email: true,
                displayName: true,
                phone: true,
                profilePictureUrl: true,
                role: true,
                userType: true,
                active: true,
                currentOrganizationId: true
            }
        });

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        return res.json({
            id: user.id,
            email: user.email,
            name: user.displayName,
            displayName: user.displayName,
            phone: user.phone,
            profilePictureUrl: user.profilePictureUrl || null,
            role: user.role,
            userType: user.userType,
            organizationId: user.currentOrganizationId
        });

    } catch (error) {
        logger.error({ err: error }, '[Auth] Me error');
        return res.status(401).json({ error: 'Invalid token' });
    }
});

// ============================================================================
// REGISTRATION & INVITATION ENDPOINTS
// ============================================================================

/**
 * POST /api/auth/register
 * 
 * Self-service signup. Creates user + organization + membership (OWNER) + subscription.
 * All users: email required, phone optional.
 * Physicians: additionally require organizationName, licenseNumber, specialty.
 * Returns { token, user } on success.
 */
router.post('/register', async (req, res) => {
    try {
        const { displayName, email, password, organizationName, plan: requestedPlan, companySize, phone, userType: requestedUserType, licenseNumber, specialty } = req.body;
        const { getPlan, isValidPlan, isSelfServicePlan } = require('../config/planConfig');

        // Validate userType
        const validUserTypes = ['PHYSICIAN', 'PATIENT', 'RECEPTIONIST', 'STAFF'];
        const userType = validUserTypes.includes(requestedUserType) ? requestedUserType : 'PATIENT';

        // Normalize phone (remove spaces/dashes)
        const normalizedPhone = phone ? phone.replace(/[\s\-]/g, '') : null;

        // All user types: name, email, password required; phone optional
        if (!displayName || !email || !password) {
            return res.status(400).json({
                error: 'Validation failed',
                message: 'Name, email, and password are required'
            });
        }

        // Physicians/Staff also require org name
        if (userType !== 'PATIENT' && !organizationName) {
            return res.status(400).json({
                error: 'Validation failed',
                message: 'Clinic name is required for physicians'
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                error: 'Validation failed',
                message: 'Password must be at least 8 characters'
            });
        }
        if (!/[A-Z]/.test(password)) {
            return res.status(400).json({
                error: 'Validation failed',
                message: 'Password must contain at least one uppercase letter'
            });
        }
        if (!/[0-9]/.test(password)) {
            return res.status(400).json({
                error: 'Validation failed',
                message: 'Password must contain at least one number'
            });
        }

        // Check if email already exists (if provided)
        if (email) {
            const existingByEmail = await prisma.user.findFirst({ where: { email, userType } });
            if (existingByEmail) {
                return res.status(409).json({
                    error: 'Conflict',
                    message: `A ${userType.toLowerCase()} account with this email already exists`
                });
            }
        }

        // Check if phone already exists (if provided)
        if (normalizedPhone) {
            const existingByPhone = await prisma.user.findUnique({ where: { phone: normalizedPhone } });
            if (existingByPhone) {
                return res.status(409).json({
                    error: 'Conflict',
                    message: 'An account with this phone number already exists'
                });
            }
        }

        // Generate slug from org name (auto-generate for patients without one)
        const orgName = organizationName || `${displayName}'s Health`;
        const baseSlug = orgName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');

        // Ensure slug uniqueness
        let slug = baseSlug;
        let slugSuffix = 0;
        while (await prisma.organization.findUnique({ where: { slug } })) {
            slugSuffix++;
            slug = `${baseSlug}-${slugSuffix}`;
        }

        // Hash password
        const passwordHash = await bcrypt.hash(password, 10);

        // Create everything in a transaction
        const result = await prisma.$transaction(async (tx) => {
            // 1. Create organization
            const organization = await tx.organization.create({
                data: {
                    name: orgName,
                    slug,
                    settings: {}
                }
            });

            // 2. Create user
            const user = await tx.user.create({
                data: {
                    email: email || null,
                    passwordHash,
                    displayName,
                    phone: normalizedPhone || null,
                    role: 'ADMIN',
                    userType,
                    currentOrganizationId: organization.id
                }
            });

            // 2b. If physician, auto-create PhysicianProfile
            if (userType === 'PHYSICIAN' && licenseNumber && specialty) {
                await tx.physicianProfile.create({
                    data: {
                        userId: user.id,
                        licenseNumber,
                        specialty
                    }
                });
            }

            // 3. Create membership (OWNER)
            await tx.organizationMember.create({
                data: {
                    organizationId: organization.id,
                    userId: user.id,
                    role: 'OWNER'
                }
            });

            // 4. Determine plan and create subscription
            const planKey = (requestedPlan || 'FREE').toUpperCase();
            const validPlan = isValidPlan(planKey) ? planKey : 'FREE';
            const selfService = isSelfServicePlan(validPlan);

            const now = new Date();
            const periodEnd = new Date(now);
            if (selfService) {
                periodEnd.setFullYear(periodEnd.getFullYear() + 100); // Self-service = no expiry
            } else {
                periodEnd.setDate(periodEnd.getDate() + 14); // Paid plans = 14-day trial
            }

            await tx.subscription.create({
                data: {
                    organizationId: organization.id,
                    plan: validPlan,
                    status: selfService ? 'ACTIVE' : 'TRIALING',
                    currentPeriodStart: now,
                    currentPeriodEnd: periodEnd
                }
            });

            return { user, organization, planKey: validPlan };
        });

        // Generate JWT
        const token = jwt.sign(
            {
                id: result.user.id,
                email: result.user.email,
                role: result.user.role,
                userType: result.user.userType,
                displayName: result.user.displayName,
                organizationId: result.organization.id
            },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
        );

        // Send owner notification email for paid plan requests
        if (!isSelfServicePlan(result.planKey)) {
            try {
                const { sendEmail } = require('../services/emailService');
                const { buildPlanRequestEmail } = require('../templates/planRequestEmail');
                const planInfo = getPlan(result.planKey);

                const emailContent = buildPlanRequestEmail({
                    requesterName: result.user.displayName,
                    requesterEmail: result.user.email,
                    organizationName: result.organization.name,
                    planName: planInfo.name,
                    planPrice: planInfo.price,
                    billingPeriod: planInfo.billingPeriod,
                    companySize: companySize || null,
                    phone: phone || null,
                    appName: process.env.APP_NAME || 'Tebrazi',
                    adminUrl: process.env.CLIENT_URL || 'http://localhost:5173'
                });

                const ownerEmail = process.env.OWNER_EMAIL;
                if (ownerEmail) {
                    const emailResult = await sendEmail({
                        to: ownerEmail,
                        subject: emailContent.subject,
                        html: emailContent.html,
                        text: emailContent.text
                    });

                    if (!emailResult.success) {
                        logger.error({ err: emailResult.error }, '[Auth] Failed to send plan request email');
                    } else {
                        logger.info({ ownerEmail, transport: emailResult.transport }, '[Auth] Plan request email sent');
                    }
                } else {
                    logger.info({ planKey: result.planKey }, '[Auth] OWNER_EMAIL not set — skipping plan request notification');
                }
            } catch (emailErr) {
                logger.error({ err: emailErr }, '[Auth] Plan request email error (non-blocking)');
            }
        }

        return res.status(201).json({
            token,
            user: {
                id: result.user.id,
                email: result.user.email,
                name: result.user.displayName,
                displayName: result.user.displayName,
                role: result.user.role,
                userType: result.user.userType,
                phone: result.user.phone,
                organizationId: result.organization.id,
                organizationName: result.organization.name
            },
            plan: result.planKey,
            planStatus: isSelfServicePlan(result.planKey) ? 'ACTIVE' : 'TRIALING'
        });

    } catch (error) {
        logger.error({ err: error }, '[Auth] Register error');
        return res.status(500).json({
            error: 'Internal Server Error',
            message: 'Registration failed'
        });
    }
});

/**
 * GET /api/auth/invite/:token
 * 
 * Validates an invitation token.
 * Returns { organizationName, role, email } if valid.
 * Returns 410 if expired, 404 if not found.
 */
router.get('/invite/:token', async (req, res) => {
    try {
        const { token } = req.params;

        const invitation = await prisma.invitation.findUnique({
            where: { token }
        });

        if (!invitation) {
            return res.status(404).json({
                error: 'Not Found',
                message: 'Invitation not found'
            });
        }

        // Check if already accepted
        if (invitation.acceptedAt) {
            return res.status(410).json({
                error: 'Gone',
                message: 'This invitation has already been accepted'
            });
        }

        // Check if expired
        if (new Date() > invitation.expiresAt) {
            return res.status(410).json({
                error: 'Gone',
                message: 'This invitation has expired'
            });
        }

        // Get organization name
        const organization = await prisma.organization.findUnique({
            where: { id: invitation.organizationId },
            select: { name: true }
        });

        return res.json({
            organizationName: organization?.name || 'Unknown Organization',
            role: invitation.role,
            email: invitation.email
        });

    } catch (error) {
        logger.error({ err: error }, '[Auth] Invite validation error');
        return res.status(500).json({
            error: 'Internal Server Error',
            message: 'Failed to validate invitation'
        });
    }
});

/**
 * POST /api/auth/accept-invite
 * 
 * Creates a user from an invitation and joins the organization.
 * Accepts { token, displayName, password }.
 * Returns { token: jwtToken, user } on success.
 */
router.post('/accept-invite', async (req, res) => {
    try {
        const { token: inviteToken, displayName, password } = req.body;

        if (!inviteToken || !displayName || !password) {
            return res.status(400).json({
                error: 'Validation failed',
                message: 'All fields are required: token, displayName, password'
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                error: 'Validation failed',
                message: 'Password must be at least 8 characters'
            });
        }
        if (!/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
            return res.status(400).json({
                error: 'Validation failed',
                message: 'Password must contain at least one uppercase letter and one number'
            });
        }

        // Find and validate invitation
        const invitation = await prisma.invitation.findUnique({
            where: { token: inviteToken }
        });

        if (!invitation) {
            return res.status(404).json({
                error: 'Not Found',
                message: 'Invitation not found'
            });
        }

        if (invitation.acceptedAt) {
            return res.status(410).json({
                error: 'Gone',
                message: 'This invitation has already been accepted'
            });
        }

        if (new Date() > invitation.expiresAt) {
            return res.status(410).json({
                error: 'Gone',
                message: 'This invitation has expired'
            });
        }

        // Check if email already exists
        const existingUser = await prisma.user.findUnique({
            where: { email: invitation.email }
        });

        if (existingUser) {
            return res.status(409).json({
                error: 'Conflict',
                message: 'An account with this email already exists. Please log in and accept the invitation from your dashboard.'
            });
        }

        // Hash password
        const passwordHash = await bcrypt.hash(password, 10);

        // Create user and join org in transaction
        const result = await prisma.$transaction(async (tx) => {
            // 1. Create user
            const user = await tx.user.create({
                data: {
                    email: invitation.email,
                    passwordHash,
                    displayName,
                    role: 'USER',
                    currentOrganizationId: invitation.organizationId
                }
            });

            // 2. Create membership with invitation's role
            await tx.organizationMember.create({
                data: {
                    organizationId: invitation.organizationId,
                    userId: user.id,
                    role: invitation.role
                }
            });

            // 3. Mark invitation as accepted
            await tx.invitation.update({
                where: { token: inviteToken },
                data: { acceptedAt: new Date() }
            });

            return user;
        });

        // Get organization name
        const organization = await prisma.organization.findUnique({
            where: { id: invitation.organizationId },
            select: { name: true }
        });

        // Generate JWT
        const jwtToken = jwt.sign(
            {
                id: result.id,
                email: result.email,
                role: result.role,
                userType: result.userType,
                displayName: result.displayName,
                organizationId: invitation.organizationId
            },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
        );

        return res.status(201).json({
            token: jwtToken,
            user: {
                id: result.id,
                email: result.email,
                name: result.displayName,
                displayName: result.displayName,
                role: result.role,
                userType: result.userType,
                organizationId: invitation.organizationId,
                organizationName: organization?.name || null
            }
        });

    } catch (error) {
        logger.error({ err: error }, '[Auth] Accept invite error');
        return res.status(500).json({
            error: 'Internal Server Error',
            message: 'Failed to accept invitation'
        });
    }
});
// ============================================================================
// PASSWORD RESET
// ============================================================================

/**
 * POST /api/auth/forgot-password
 * 
 * Initiates a password reset. Sends a reset email if the user exists.
 * ALWAYS returns success to prevent email enumeration attacks.
 * Rate-limited: only one active token per user (invalidates previous).
 * Accepts { email }.
 */
router.post('/forgot-password', async (req, res) => {
    try {
        const { email } = req.body;

        // Validate input
        if (!email || typeof email !== 'string') {
            return res.status(400).json({ error: 'Email is required' });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Validate email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(normalizedEmail)) {
            return res.status(400).json({ error: 'Please enter a valid email address' });
        }

        // Always respond with success (prevents email enumeration)
        const successResponse = {
            message: 'If an account with that email exists, a password reset link has been sent.'
        };

        // Look up user
        const user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
            select: { id: true, displayName: true, email: true, active: true }
        });

        if (!user || !user.active) {
            // User doesn't exist or is inactive — return success anyway
            logger.info({ email: normalizedEmail }, '[Auth] Password reset requested for unknown email');
            return res.json(successResponse);
        }

        // Invalidate any existing unused tokens for this user
        await prisma.passwordResetToken.updateMany({
            where: {
                userId: user.id,
                usedAt: null
            },
            data: { usedAt: new Date() }
        });

        // Generate secure token
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 1); // 1 hour expiry

        // Store token
        await prisma.passwordResetToken.create({
            data: {
                userId: user.id,
                token,
                expiresAt
            }
        });

        // Build reset link
        const baseUrl = process.env.CLIENT_URL || 'http://localhost:5173';
        const resetLink = `${baseUrl}/reset-password/${token}`;

        // Send email
        const { sendEmail } = require('../services/emailService');
        const { buildResetEmail } = require('../templates/resetEmail');

        const emailContent = buildResetEmail({
            resetLink,
            userName: user.displayName || user.email
        });

        const emailResult = await sendEmail({
            to: user.email,
            subject: emailContent.subject,
            html: emailContent.html,
            text: emailContent.text
        });

        if (!emailResult.success) {
            logger.error({ email: user.email, err: emailResult.error }, '[Auth] Failed to send reset email');
        } else {
            logger.info({ email: user.email, transport: emailResult.transport }, '[Auth] Password reset email sent');
        }

        return res.json(successResponse);

    } catch (error) {
        logger.error({ err: error }, '[Auth] Forgot password error');
        // Still return success to prevent information leakage
        return res.json({
            message: 'If an account with that email exists, a password reset link has been sent.'
        });
    }
});

/**
 * POST /api/auth/reset-password
 * 
 * Resets the user's password using a valid token.
 * Validates: token exists, not expired, not already used.
 * Enforces minimum password strength.
 * Accepts { token, password }.
 */
router.post('/reset-password', async (req, res) => {
    try {
        const { token, password } = req.body;

        // Validate input
        if (!token || typeof token !== 'string') {
            return res.status(400).json({ error: 'Reset token is required' });
        }
        if (!password || typeof password !== 'string') {
            return res.status(400).json({ error: 'New password is required' });
        }

        // Validate password strength
        if (password.length < 8) {
            return res.status(400).json({ error: 'Password must be at least 8 characters long' });
        }
        if (!/[A-Z]/.test(password)) {
            return res.status(400).json({ error: 'Password must contain at least one uppercase letter' });
        }
        if (!/[a-z]/.test(password)) {
            return res.status(400).json({ error: 'Password must contain at least one lowercase letter' });
        }
        if (!/[0-9]/.test(password)) {
            return res.status(400).json({ error: 'Password must contain at least one number' });
        }

        // Find token
        const resetToken = await prisma.passwordResetToken.findUnique({
            where: { token },
            include: {
                user: {
                    select: { id: true, email: true, active: true }
                }
            }
        });

        // Token not found
        if (!resetToken) {
            return res.status(404).json({ error: 'Invalid or expired reset link. Please request a new one.' });
        }

        // Token already used
        if (resetToken.usedAt) {
            return res.status(410).json({ error: 'This reset link has already been used. Please request a new one.' });
        }

        // Token expired
        if (new Date() > resetToken.expiresAt) {
            // Mark as used to clean up
            await prisma.passwordResetToken.update({
                where: { id: resetToken.id },
                data: { usedAt: new Date() }
            });
            return res.status(410).json({ error: 'This reset link has expired. Please request a new one.' });
        }

        // User is inactive
        if (!resetToken.user.active) {
            return res.status(403).json({ error: 'This account has been deactivated.' });
        }

        // Hash new password
        const passwordHash = await bcrypt.hash(password, 10);

        // Update password and mark token as used (transaction for atomicity)
        await prisma.$transaction([
            prisma.user.update({
                where: { id: resetToken.user.id },
                data: { passwordHash }
            }),
            prisma.passwordResetToken.update({
                where: { id: resetToken.id },
                data: { usedAt: new Date() }
            }),
            // Invalidate all other unused tokens for this user
            prisma.passwordResetToken.updateMany({
                where: {
                    userId: resetToken.user.id,
                    usedAt: null
                },
                data: { usedAt: new Date() }
            })
        ]);

        logger.info({ email: resetToken.user.email }, '[Auth] Password reset successful');

        return res.json({
            message: 'Your password has been reset successfully. You can now log in with your new password.'
        });

    } catch (error) {
        logger.error({ err: error }, '[Auth] Reset password error');
        return res.status(500).json({
            error: 'Internal Server Error',
            message: 'Failed to reset password'
        });
    }
});

/**
 * GET /api/auth/reset-password/:token
 * 
 * Validates a reset token (used by frontend to check before showing the form).
 * Returns { valid: true, email } if the token is valid.
 */
router.get('/reset-password/:token', async (req, res) => {
    try {
        const { token } = req.params;

        const resetToken = await prisma.passwordResetToken.findUnique({
            where: { token },
            include: {
                user: {
                    select: { email: true, active: true }
                }
            }
        });

        if (!resetToken) {
            return res.status(404).json({ valid: false, error: 'Invalid reset link' });
        }

        if (resetToken.usedAt) {
            return res.status(410).json({ valid: false, error: 'This reset link has already been used' });
        }

        if (new Date() > resetToken.expiresAt) {
            return res.status(410).json({ valid: false, error: 'This reset link has expired' });
        }

        if (!resetToken.user.active) {
            return res.status(403).json({ valid: false, error: 'Account deactivated' });
        }

        // Mask email for privacy (show first 2 chars + domain)
        const email = resetToken.user.email;
        const [localPart, domain] = email.split('@');
        const maskedEmail = localPart.substring(0, 2) + '***@' + domain;

        return res.json({ valid: true, email: maskedEmail });

    } catch (error) {
        logger.error({ err: error }, '[Auth] Validate reset token error');
        return res.status(500).json({ valid: false, error: 'Failed to validate token' });
    }
});

// ============================================================================
// DATA EXPORT (M5)
// ============================================================================

/**
 * GET /api/auth/export-data
 * Returns all user data as a downloadable JSON file.
 */
router.get('/export-data', async (req, res) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) return res.status(401).json({ error: 'No token' });
        const decoded = jwt.verify(authHeader.substring(7), process.env.JWT_SECRET);
        const userId = decoded.id;

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, displayName: true, phone: true, role: true, userType: true, createdAt: true }
        });
        if (!user) return res.status(404).json({ error: 'User not found' });

        // Collect related data based on userType
        const data = { user, exportedAt: new Date().toISOString() };

        if (user.userType === 'PHYSICIAN') {
            const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
            data.physicianProfile = physician;
            if (physician) {
                data.visits = await prisma.visit.findMany({ where: { physicianId: physician.id }, take: 500 });
                data.prescriptions = await prisma.prescription.findMany({ where: { physicianId: physician.id }, take: 500 });
                data.clinics = await prisma.clinic.findMany({ where: { physicianId: physician.id } });
            }
        } else {
            const patient = await prisma.patientProfile.findUnique({ where: { userId } });
            data.patientProfile = patient;
            data.visits = await prisma.visit.findMany({ where: { patientUserId: userId }, take: 500 });
        }

        data.appointments = await prisma.appointment.findMany({ where: { OR: [{ physicianUserId: userId }, { patientUserId: userId }] }, take: 500 });
        data.connections = await prisma.doctorPatientConnection.findMany({ where: { OR: [{ physicianUserId: userId }, { patientUserId: userId }] } });
        data.notifications = await prisma.notification.findMany({ where: { userId }, take: 200, orderBy: { createdAt: 'desc' } });

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="tebrazi-data-export-${new Date().toISOString().split('T')[0]}.json"`);
        return res.json(data);
    } catch (error) {
        logger.error({ err: error }, '[Auth] Export data error');
        return res.status(500).json({ error: 'Failed to export data' });
    }
});

// ============================================================================
// OTP — PHONE VERIFICATION & ACCOUNT CLAIMING
// ============================================================================

/**
 * POST /api/auth/check-phone
 * Public — checks if a stub patient account exists for a given phone number.
 */
router.post('/check-phone', async (req, res) => {
    try {
        const { phone } = req.body;
        if (!phone) return res.status(400).json({ error: 'Phone number is required' });

        const normalizedPhone = phone.replace(/[\s\-]/g, '');

        const user = await prisma.user.findFirst({
            where: {
                phone: normalizedPhone,
                userType: 'PATIENT',
                active: true,
            },
            select: { id: true, displayName: true, email: true }
        });

        if (!user) {
            return res.json({ exists: false });
        }

        // Check if this is a stub account (placeholder email from physician-created)
        const isStub = user.email?.endsWith('@tebrazi.local') || false;

        return res.json({
            exists: true,
            stubAccount: isStub,
            displayName: user.displayName,
            // Don't expose real email for security
        });
    } catch (error) {
        logger.error({ err: error }, '[Auth] Check phone error');
        return res.status(500).json({ error: 'Failed to check phone' });
    }
});

/**
 * POST /api/auth/request-otp
 * Public — sends a 6-digit OTP to the phone number for account claiming.
 * Rate-limited: max 3 requests per phone per 10 minutes.
 */
router.post('/request-otp', async (req, res) => {
    try {
        const { phone } = req.body;
        if (!phone) return res.status(400).json({ error: 'Phone number is required' });

        const normalizedPhone = phone.replace(/[\s\-]/g, '');

        // Rate limit: max 3 OTPs per phone per 10 minutes
        const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000);
        const recentCount = await prisma.otpCode.count({
            where: {
                phone: normalizedPhone,
                createdAt: { gt: tenMinAgo }
            }
        });
        if (recentCount >= 3) {
            return res.status(429).json({ error: 'Too many OTP requests. Please wait 10 minutes.' });
        }

        // Generate and store OTP
        const { generateOTP, sendOTP, IS_MOCK } = require('../services/smsService');
        const code = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        await prisma.otpCode.create({
            data: {
                phone: normalizedPhone,
                code,
                purpose: 'CLAIM_ACCOUNT',
                expiresAt,
            }
        });

        // Send OTP via SMS
        const result = await sendOTP(normalizedPhone, code);

        const response = {
            success: true,
            message: 'OTP sent to your phone',
            expiresInSeconds: 300,
        };

        // In mock mode, include the code for dev testing
        if (IS_MOCK) {
            response.mockCode = code;
            response.note = 'MOCK MODE — code shown for development only';
        }

        return res.json(response);
    } catch (error) {
        logger.error({ err: error }, '[Auth] Request OTP error');
        return res.status(500).json({ error: 'Failed to send OTP' });
    }
});

/**
 * POST /api/auth/claim-account
 * Public — verifies OTP and upgrades a stub account with real credentials.
 * Body: { phone, otpCode, email, password, displayName? }
 */
router.post('/claim-account', async (req, res) => {
    try {
        const { phone, otpCode, email, password, displayName } = req.body;
        if (!phone || !otpCode || !email || !password) {
            return res.status(400).json({ error: 'Phone, OTP code, email, and password are required' });
        }

        const normalizedPhone = phone.replace(/[\s\-]/g, '');

        // Find the latest valid OTP for this phone
        const otp = await prisma.otpCode.findFirst({
            where: {
                phone: normalizedPhone,
                purpose: 'CLAIM_ACCOUNT',
                verified: false,
                expiresAt: { gt: new Date() },
            },
            orderBy: { createdAt: 'desc' }
        });

        if (!otp) {
            return res.status(400).json({ error: 'No valid OTP found. Please request a new code.' });
        }

        // Check max attempts
        if (otp.attempts >= 5) {
            return res.status(400).json({ error: 'Too many attempts. Please request a new code.' });
        }

        // Increment attempts
        await prisma.otpCode.update({
            where: { id: otp.id },
            data: { attempts: { increment: 1 } }
        });

        // Verify code
        if (otp.code !== otpCode) {
            const remaining = 4 - otp.attempts;
            return res.status(400).json({
                error: `Invalid code. ${remaining} attempt${remaining !== 1 ? 's' : ''} remaining.`
            });
        }

        // Mark OTP as verified
        await prisma.otpCode.update({
            where: { id: otp.id },
            data: { verified: true }
        });

        // Find the stub patient account
        const stubUser = await prisma.user.findFirst({
            where: {
                phone: normalizedPhone,
                userType: 'PATIENT',
                active: true,
            }
        });

        if (!stubUser) {
            return res.status(404).json({ error: 'No account found for this phone number' });
        }

        // Check email isn't already taken by another account
        const emailTaken = await prisma.user.findFirst({
            where: {
                email: email.toLowerCase().trim(),
                userType: 'PATIENT',
                id: { not: stubUser.id }
            }
        });
        if (emailTaken) {
            return res.status(409).json({ error: 'This email is already registered' });
        }

        // Upgrade the stub account with real credentials
        const bcrypt = require('bcrypt');
        const passwordHash = await bcrypt.hash(password, 10);

        const updatedUser = await prisma.user.update({
            where: { id: stubUser.id },
            data: {
                email: email.toLowerCase().trim(),
                passwordHash,
                displayName: displayName || stubUser.displayName,
            }
        });

        // Generate JWT token (auto-login)
        const token = jwt.sign(
            { id: updatedUser.id, email: updatedUser.email, userType: updatedUser.userType },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        // Create session
        await prisma.session.create({
            data: {
                userId: updatedUser.id,
                token,
                expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            }
        }).catch(() => {}); // Non-critical

        logger.info({ userId: updatedUser.id, phone: normalizedPhone }, '[Auth] Account claimed successfully');

        return res.json({
            success: true,
            message: 'Account claimed successfully! Welcome to Tebrazi.',
            token,
            user: {
                id: updatedUser.id,
                displayName: updatedUser.displayName,
                email: updatedUser.email,
                phone: updatedUser.phone,
                userType: updatedUser.userType,
                role: updatedUser.role,
            }
        });
    } catch (error) {
        logger.error({ err: error }, '[Auth] Claim account error');
        return res.status(500).json({ error: 'Failed to claim account' });
    }
});

// ============================================================================
// ACCOUNT DELETION (M6)
// ============================================================================

/**
 * DELETE /api/auth/delete-account
 * SOFT-deletes the authenticated user's account.
 * Requires { confirmation: "DELETE MY ACCOUNT" } in body.
 *
 * IMPORTANT — Clinical data safety:
 *   - The User row is NOT hard-deleted (just active=false + PII anonymized).
 *   - All Visit, Prescription, and clinical records reference the User by ID and
 *     remain intact, so physicians retain their documentation.
 *   - DoctorPatientConnections are preserved (the row stays, the physician can
 *     still see historical records for "Deleted User").
 */
router.delete('/delete-account', async (req, res) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) return res.status(401).json({ error: 'No token' });
        const decoded = jwt.verify(authHeader.substring(7), process.env.JWT_SECRET);
        const userId = decoded.id;

        const { confirmation } = req.body;
        if (confirmation !== 'DELETE MY ACCOUNT') {
            return res.status(400).json({ error: 'Please type "DELETE MY ACCOUNT" to confirm' });
        }

        // Soft-delete: anonymize PII, deactivate, but preserve the row
        await prisma.user.update({
            where: { id: userId },
            data: {
                active: false,
                displayName: 'Deleted User',
                email: `deleted_${userId}@tebrazi.local`,
                phone: null,
                profilePictureUrl: null,
            }
        });

        // Invalidate all active sessions
        await prisma.session.deleteMany({ where: { userId } }).catch(() => {});

        logger.info({ userId }, '[Auth] Account soft-deleted — clinical records preserved');
        return res.json({ message: 'Account deleted successfully' });
    } catch (error) {
        logger.error({ err: error }, '[Auth] Delete account error');
        return res.status(500).json({ error: 'Failed to delete account' });
    }
});

// ============================================================================
// SESSION MANAGEMENT — Active Sessions & Revocation
// ============================================================================

/**
 * GET /api/auth/sessions
 * List all active sessions for the current user.
 */
router.get('/sessions', authCheck, async (req, res) => {
    try {
        const sessions = await prisma.session.findMany({
            where: { userId: req.user.id, expiresAt: { gt: new Date() } },
            select: {
                id: true, deviceInfo: true, ipAddress: true,
                createdAt: true, expiresAt: true
            },
            orderBy: { createdAt: 'desc' }
        });

        // Mark current session
        const currentToken = req.headers.authorization?.substring(7);
        const currentSession = currentToken
            ? await prisma.session.findFirst({ where: { token: currentToken, userId: req.user.id }, select: { id: true } })
            : null;

        return res.json(sessions.map(s => ({
            ...s,
            isCurrent: s.id === currentSession?.id,
        })));
    } catch (error) {
        logger.error({ err: error }, '[Auth] Sessions list error');
        return res.status(500).json({ error: 'Failed to list sessions' });
    }
});

/**
 * DELETE /api/auth/sessions/:id
 * Revoke a specific session (logout that device).
 */
router.delete('/sessions/:id', authCheck, async (req, res) => {
    try {
        const session = await prisma.session.findFirst({
            where: { id: req.params.id, userId: req.user.id }
        });
        if (!session) return res.status(404).json({ error: 'Session not found' });

        await prisma.session.delete({ where: { id: session.id } });
        return res.json({ success: true, message: 'Session revoked' });
    } catch (error) {
        logger.error({ err: error }, '[Auth] Revoke session error');
        return res.status(500).json({ error: 'Failed to revoke session' });
    }
});

/**
 * DELETE /api/auth/sessions
 * Revoke all sessions except the current one.
 */
router.delete('/sessions', authCheck, async (req, res) => {
    try {
        const currentToken = req.headers.authorization?.substring(7);
        await prisma.session.deleteMany({
            where: {
                userId: req.user.id,
                token: { not: currentToken }
            }
        });
        return res.json({ success: true, message: 'All other sessions revoked' });
    } catch (error) {
        logger.error({ err: error }, '[Auth] Revoke all sessions error');
        return res.status(500).json({ error: 'Failed to revoke sessions' });
    }
});

// ============================================================================
// GDPR DATA EXPORT — Right to Data Portability
// ============================================================================

/**
 * GET /api/auth/export-my-data
 * Generates a full export of all user data for GDPR compliance.
 * Returns JSON containing: profile, visits, prescriptions, messages, 
 * health vault metadata, family profiles, reminders, and notifications.
 */

router.get('/export-my-data', authCheck, async (req, res) => {
    try {
        const userId = req.user.id;

        // Gather all user data in parallel
        const [
            user,
            visits,
            prescriptions,
            messages,
            documents,
            familyProfiles,
            reminders,
            notifications,
            appointments,
        ] = await Promise.all([
            // User profile
            prisma.user.findUnique({
                where: { id: userId },
                select: {
                    id: true, email: true, phone: true, displayName: true,
                    userType: true, role: true, language: true, timezone: true,
                    createdAt: true, updatedAt: true, lastLoginAt: true,
                }
            }),
            // Visits (as patient)
            prisma.visit.findMany({
                where: { patientUserId: userId, deletedAt: null },
                select: {
                    id: true, visitDate: true, status: true,
                    chiefComplaint: true, subjective: true, objective: true,
                    assessment: true, plan: true, diagnosis: true,
                    followUpDate: true, followUpNotes: true,
                    createdAt: true,
                    clinic: { select: { name: true } },
                    physician: { select: { user: { select: { displayName: true } }, specialty: true } },
                },
                orderBy: { visitDate: 'desc' }
            }),
            // Prescriptions (via visits)
            prisma.prescription.findMany({
                where: { visit: { patientUserId: userId }, deletedAt: null },
                select: {
                    id: true, medications: true, notes: true, status: true,
                    signedAt: true, sentToPatientAt: true, createdAt: true,
                    physician: { select: { user: { select: { displayName: true } } } },
                },
                orderBy: { createdAt: 'desc' }
            }),
            // Messages
            prisma.message.findMany({
                where: { OR: [{ senderUserId: userId }, { receiverUserId: userId }] },
                select: {
                    id: true, content: true, channel: true, isRead: true,
                    senderUserId: true, receiverUserId: true, createdAt: true,
                    attachmentName: true, attachmentType: true,
                },
                orderBy: { createdAt: 'desc' },
                take: 1000
            }),
            // Health vault document metadata (not the actual files)
            prisma.document.findMany({
                where: { uploadedById: userId },
                select: {
                    id: true, title: true, category: true, description: true,
                    fileType: true, fileSize: true, createdAt: true,
                },
                orderBy: { createdAt: 'desc' }
            }),
            // Family subprofiles
            prisma.familySubprofile.findMany({
                where: { patientProfile: { userId } },
                select: {
                    id: true, name: true, relation: true, dateOfBirth: true,
                    gender: true, bloodType: true, createdAt: true,
                }
            }),
            // Reminders
            prisma.reminder.findMany({
                where: { userId },
                select: {
                    id: true, title: true, description: true, type: true,
                    status: true, remindAt: true, recurrence: true, createdAt: true,
                },
                orderBy: { createdAt: 'desc' }
            }),
            // Notifications (last 200)
            prisma.notification.findMany({
                where: { userId },
                select: {
                    id: true, type: true, title: true, message: true,
                    isRead: true, createdAt: true,
                },
                orderBy: { createdAt: 'desc' },
                take: 200
            }),
            // Appointments
            prisma.appointment.findMany({
                where: { patientUserId: userId, deletedAt: null },
                select: {
                    id: true, appointmentDate: true, startTime: true, endTime: true,
                    status: true, reason: true, appointmentType: true, createdAt: true,
                    clinic: { select: { name: true } },
                },
                orderBy: { appointmentDate: 'desc' }
            }),
        ]);

        const exportData = {
            exportedAt: new Date().toISOString(),
            exportVersion: '1.0',
            platform: 'Tebrazi',
            user,
            visits: visits.map(v => ({
                ...v,
                clinicName: v.clinic?.name,
                physicianName: v.physician?.user?.displayName,
                specialty: v.physician?.specialty,
                clinic: undefined, physician: undefined,
            })),
            prescriptions: prescriptions.map(p => ({
                ...p,
                physicianName: p.physician?.user?.displayName,
                physician: undefined,
            })),
            messages,
            healthVaultDocuments: documents,
            familyProfiles,
            reminders,
            notifications,
            appointments: appointments.map(a => ({
                ...a,
                clinicName: a.clinic?.name,
                clinic: undefined,
            })),
            _metadata: {
                totalVisits: visits.length,
                totalPrescriptions: prescriptions.length,
                totalMessages: messages.length,
                totalDocuments: documents.length,
                totalFamilyProfiles: familyProfiles.length,
            }
        };

        // Set download filename
        const filename = `tebrazi-data-export-${userId.slice(0, 8)}-${new Date().toISOString().split('T')[0]}.json`;
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Type', 'application/json');
        return res.json(exportData);

    } catch (error) {
        logger.error({ err: error }, '[Auth] GDPR export error');
        return res.status(500).json({ error: 'Failed to export data' });
    }
});

module.exports = router;

// ============================================================================
// PROFILE PICTURE UPLOAD
// ============================================================================

// Auth middleware for multer routes (inline since authCheck isn't exported)
const ppAuth = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) return res.status(401).json({ error: 'No token' });
        req.user = jwt.verify(authHeader.substring(7), process.env.JWT_SECRET);
        next();
    } catch { return res.status(401).json({ error: 'Invalid token' }); }
};

/**
 * POST /api/auth/profile-picture
 * Uploads a profile picture for the authenticated user.
 * Accepts multipart form with field 'profilePicture'.
 * Returns { profilePictureUrl }.
 */
router.post('/profile-picture', ppAuth, (req, res) => {
    profilePicUpload.single('profilePicture')(req, res, async (err) => {
        if (err) {
            const message = err instanceof multer.MulterError
                ? (err.code === 'LIMIT_FILE_SIZE' ? 'Image must be under 5MB' : err.message)
                : err.message;
            return res.status(400).json({ error: message });
        }

        if (!req.file) return res.status(400).json({ error: 'No image provided' });

        try {
            const userId = req.user.id;
            const profilePictureUrl = `/uploads/profile-pictures/${req.file.filename}`;

            // Delete old profile picture file if exists
            const oldUser = await prisma.user.findUnique({ where: { id: userId }, select: { profilePictureUrl: true } });
            if (oldUser?.profilePictureUrl && oldUser.profilePictureUrl.startsWith('/uploads/profile-pictures/')) {
                const oldPath = path.join(__dirname, '../..', oldUser.profilePictureUrl);
                if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
            }

            // Update user record
            await prisma.user.update({
                where: { id: userId },
                data: { profilePictureUrl }
            });

            return res.json({ profilePictureUrl });
        } catch (error) {
            logger.error({ err: error }, '[Auth] Profile picture upload error');
            return res.status(500).json({ error: 'Failed to save profile picture' });
        }
    });
});

/**
 * DELETE /api/auth/profile-picture
 * Removes the authenticated user's profile picture.
 */
router.delete('/profile-picture', ppAuth, async (req, res) => {
    try {
        const userId = req.user.id;
        const user = await prisma.user.findUnique({ where: { id: userId }, select: { profilePictureUrl: true } });

        if (user?.profilePictureUrl && user.profilePictureUrl.startsWith('/uploads/profile-pictures/')) {
            const filePath = path.join(__dirname, '../..', user.profilePictureUrl);
            if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        }

        await prisma.user.update({ where: { id: userId }, data: { profilePictureUrl: null } });
        return res.json({ message: 'Profile picture removed' });
    } catch (error) {
        logger.error({ err: error }, '[Auth] Profile picture delete error');
        return res.status(500).json({ error: 'Failed to remove profile picture' });
    }
});
