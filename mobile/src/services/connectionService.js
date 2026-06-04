import api from './api';

// ============================================================================
// Doctor-Patient Connections — /api/connections
// ============================================================================

/**
 * Lists all connections for the current user.
 * @param {Object} [params]
 * @param {string} [params.status] - 'ACCEPTED', 'PENDING', 'REJECTED'
 * @param {string} [params.search] - Filter by name
 * @param {string} [params.clinicId] - Staff context
 * @returns {Promise<Array>} Connections
 */
const getConnections = async (params = {}) => {
  const response = await api.get('/connections', { params });
  return response.data;
};

/**
 * Sends a connection request to another user.
 * @param {Object} data
 * @param {string} data.targetEmail - Required
 * @param {string} [data.subprofileId]
 * @param {string} [data.clinicId]
 * @returns {Promise<Object>} Created connection
 */
const requestConnection = async (data) => {
  const response = await api.post('/connections/request', data);
  return response.data;
};

/**
 * Accepts a pending connection request.
 * @param {string} id - Connection ID
 * @returns {Promise<Object>} Accepted connection
 */
const acceptConnection = async (id) => {
  const response = await api.put(`/connections/${id}/accept`);
  return response.data;
};

/**
 * Rejects a pending connection request.
 * @param {string} id - Connection ID
 * @returns {Promise<Object>} Rejected connection
 */
const rejectConnection = async (id) => {
  const response = await api.put(`/connections/${id}/reject`);
  return response.data;
};

/**
 * Removes an existing connection (either party can disconnect).
 * @param {string} id - Connection ID
 * @returns {Promise<Object>} Success message
 */
const removeConnection = async (id) => {
  const response = await api.delete(`/connections/${id}`);
  return response.data;
};

/**
 * Searches for physicians or patients to connect with.
 * @param {string} query - Name, email, or phone (min 2 chars)
 * @param {string} [clinicId] - Staff context
 * @returns {Promise<Array>} Matching users with connection status
 */
const searchUsers = async (query, clinicId) => {
  const params = { q: query };
  if (clinicId) params.clinicId = clinicId;
  const response = await api.get('/connections/search', { params });
  return response.data;
};

// ── Physician-created Patients ──────────────────────────────────────────────

/**
 * Physician creates a patient account directly (auto-connects).
 * @param {Object} data
 * @param {string} data.name - Required
 * @param {string} [data.phone]
 * @param {string} [data.email]
 * @param {string} [data.dateOfBirth]
 * @param {string} [data.gender]
 * @returns {Promise<Object>} { success, patient, message }
 */
const createPatient = async (data) => {
  const response = await api.post('/connections/create-patient', data);
  return response.data;
};

// ── Clinic Patients (Walk-in, no Tebrazi account) ───────────────────────────

/**
 * Creates a local patient chart for walk-in patients (no app account needed).
 * @param {Object} data
 * @param {string} data.name - Required
 * @param {string} [data.phone]
 * @param {string} [data.email]
 * @param {string} [data.dateOfBirth]
 * @param {string} [data.gender]
 * @param {string} [data.bloodType]
 * @param {Array<string>} [data.allergies]
 * @param {Array<string>} [data.chronicConditions]
 * @param {string} [data.notes]
 * @param {string} [data.clinicId]
 * @returns {Promise<Object>} { success, patient, message }
 */
const createClinicPatient = async (data) => {
  const response = await api.post('/connections/clinic-patients', data);
  return response.data;
};

/**
 * Lists clinic patients for the physician or clinic staff.
 * @param {Object} [params]
 * @param {string} [params.clinicId]
 * @returns {Promise<Array>} Clinic patients
 */
const getClinicPatients = async (params = {}) => {
  const response = await api.get('/connections/clinic-patients', { params });
  return response.data;
};

/**
 * Links a ClinicPatient to a real Tebrazi user account.
 * @param {Object} data
 * @param {string} data.clinicPatientId - Required
 * @param {string} [data.patientEmail]
 * @param {string} [data.patientPhone]
 * @returns {Promise<Object>} { success, linkedUser, message }
 */
const linkAccount = async (data) => {
  const response = await api.post('/connections/link-account', data);
  return response.data;
};

// ── Invitations ─────────────────────────────────────────────────────────────

/**
 * Sends an email invitation to a patient to join Tebrazi.
 * @param {string} email
 * @returns {Promise<Object>} { success, message }
 */
const inviteByEmail = async (email) => {
  const response = await api.post('/connections/invite-email', { email });
  return response.data;
};

/**
 * Gets the physician's shareable invite link & QR data.
 * @returns {Promise<Object>} { inviteUrl, physicianName, token }
 */
const getInviteLink = async () => {
  const response = await api.get('/connections/invite-link');
  return response.data;
};

export default {
  getConnections,
  requestConnection,
  acceptConnection,
  rejectConnection,
  removeConnection,
  searchUsers,
  createPatient,
  createClinicPatient,
  getClinicPatients,
  linkAccount,
  inviteByEmail,
  getInviteLink,
};
