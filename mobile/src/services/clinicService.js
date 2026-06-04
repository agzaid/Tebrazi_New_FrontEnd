import api from './api';

/**
 * Clinic & Physician Service
 *
 * Endpoints for managing clinics, physician profiles, staff,
 * invitations, and context detection.
 *
 * Server routes: /api/clinics
 */

// ============================================================================
// PHYSICIAN PROFILE
// ============================================================================

/**
 * Get the current user's physician profile.
 * @returns {Promise<Object>} Physician profile with hasProfile flag
 */
const getPhysicianProfile = async () => {
  const response = await api.get('/clinics/profile');
  return response.data;
};

/**
 * Create or update a physician profile.
 * @param {Object} data - Profile data
 * @param {string} data.licenseNumber - Medical license number
 * @param {string} data.specialty - Medical specialty
 * @param {string} [data.qualifications] - Qualifications
 * @param {string} [data.bio] - Bio text
 * @param {number} [data.yearsOfExperience] - Years of experience
 * @returns {Promise<Object>} Created/updated physician profile
 */
const savePhysicianProfile = async (data) => {
  const response = await api.post('/clinics/profile', data);
  return response.data;
};

/**
 * Verify a physician profile (admin or self-verification in MVP).
 * @param {string} [userId] - User ID to verify (defaults to current user)
 * @returns {Promise<Object>} Updated physician profile
 */
const verifyPhysicianProfile = async (userId = null) => {
  const response = await api.put('/clinics/profile/verify', { userId });
  return response.data;
};

// ============================================================================
// CLINIC CRUD
// ============================================================================

/**
 * List all clinics the current user owns or is staff at.
 * @returns {Promise<Array>} List of clinics
 */
const getClinics = async () => {
  const response = await api.get('/clinics');
  return response.data;
};

/**
 * Get lightweight list of physician's own clinics (for switcher dropdown).
 * @returns {Promise<Array>} List of { id, name, specialty }
 */
const getMyClinics = async () => {
  const response = await api.get('/clinics/mine');
  return response.data;
};

/**
 * Get detailed info for a single clinic.
 * @param {string} clinicId - Clinic ID
 * @returns {Promise<Object>} Clinic with org, physician, staff, and visit count
 */
const getClinic = async (clinicId) => {
  const response = await api.get(`/clinics/${clinicId}`);
  return response.data;
};

/**
 * Create a new clinic. Also creates an Organization behind the scenes.
 * @param {Object} data - Clinic data
 * @param {string} data.name - Clinic name (required)
 * @param {string} [data.address] - Street address
 * @param {string} [data.city] - City
 * @param {string} [data.country] - Country
 * @param {string} [data.phone] - Phone number
 * @param {string} [data.email] - Email
 * @param {string} [data.specialty] - Specialty
 * @param {Object} [data.workingHours] - Working hours configuration
 * @returns {Promise<Object>} Created clinic
 */
const createClinic = async (data) => {
  const response = await api.post('/clinics', data);
  return response.data;
};

// ============================================================================
// CONTEXT DETECTION
// ============================================================================

/**
 * Get the user's available contexts (personal + clinic staff roles).
 * Used for the context switcher.
 * @returns {Promise<Object>} { userId, userType, contexts, hasClinicAccess }
 */
const getMyContext = async () => {
  const response = await api.get('/clinics/my-context');
  return response.data;
};

/**
 * Get available roles and their permission presets.
 * @returns {Promise<Object>} { roles, permissions }
 */
const getRoles = async () => {
  const response = await api.get('/clinics/roles');
  return response.data;
};

// ============================================================================
// CLINIC DIRECTORY (Patient view)
// ============================================================================

/**
 * Get clinic directory for connected physicians (patient-facing).
 * @returns {Promise<Array>} List of clinic info objects
 */
const getDirectory = async () => {
  const response = await api.get('/clinics/directory');
  return response.data;
};

// ============================================================================
// INVITATION FLOW
// ============================================================================

/**
 * Preview an invitation by token (public, no auth required on server).
 * @param {string} token - Invitation token
 * @returns {Promise<Object>} Invitation preview { email, role, clinicName, specialty, physicianName, expiresAt }
 */
const getInvitePreview = async (token) => {
  const response = await api.get(`/clinics/invite/${token}`);
  return response.data;
};

/**
 * Invite a person (by email) to be staff at a clinic.
 * @param {string} clinicId - Clinic ID
 * @param {Object} data - Invitation data
 * @param {string} data.email - Invitee's email (required)
 * @param {string} [data.role='RECEPTIONIST'] - Staff role
 * @param {string} [data.message] - Personal message
 * @returns {Promise<Object>} Result with type DIRECT_ADD or INVITATION_SENT
 */
const inviteStaff = async (clinicId, data) => {
  const response = await api.post(`/clinics/${clinicId}/invite`, data);
  return response.data;
};

/**
 * Accept a staff invitation.
 * @param {string} token - Invitation token
 * @returns {Promise<Object>} { message, clinicId, role, staffMember }
 */
const acceptInvitation = async (token) => {
  const response = await api.post(`/clinics/invite/${token}/accept`);
  return response.data;
};

/**
 * List pending invitations for a clinic (physician only).
 * @param {string} clinicId - Clinic ID
 * @returns {Promise<Array>} List of invitations
 */
const getInvitations = async (clinicId) => {
  const response = await api.get(`/clinics/${clinicId}/invites`);
  return response.data;
};

/**
 * Revoke a pending invitation.
 * @param {string} clinicId - Clinic ID
 * @param {string} inviteId - Invitation ID
 * @returns {Promise<Object>} { message: 'Invitation revoked' }
 */
const revokeInvitation = async (clinicId, inviteId) => {
  const response = await api.delete(`/clinics/${clinicId}/invites/${inviteId}`);
  return response.data;
};

export default {
  // Physician profile
  getPhysicianProfile,
  savePhysicianProfile,
  verifyPhysicianProfile,
  // Clinic CRUD
  getClinics,
  getMyClinics,
  getClinic,
  createClinic,
  // Context
  getMyContext,
  getRoles,
  // Directory
  getDirectory,
  // Invitations
  getInvitePreview,
  inviteStaff,
  acceptInvitation,
  getInvitations,
  revokeInvitation,
};
