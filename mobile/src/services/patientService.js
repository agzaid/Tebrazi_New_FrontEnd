import api from './api';

// ============================================================================
// Patient Profile & Family — /api/patients
// ============================================================================

/**
 * Gets the current patient's profile (auto-creates if missing).
 * @returns {Promise<Object>} Patient profile with allergies, conditions, medications, subprofiles
 */
const getProfile = async () => {
  const response = await api.get('/patients/profile');
  return response.data;
};

/**
 * Updates the current patient's profile fields.
 * @param {Object} profileData
 * @param {string} [profileData.dateOfBirth]
 * @param {string} [profileData.gender]
 * @param {string} [profileData.nationality]
 * @param {string} [profileData.bloodType]
 * @param {string} [profileData.emergencyContact]
 * @param {string} [profileData.emergencyPhone]
 * @returns {Promise<Object>} Updated patient profile
 */
const updateProfile = async (profileData) => {
  const response = await api.put('/patients/profile', profileData);
  return response.data;
};

// ── Family Subprofiles ──────────────────────────────────────────────────────

/**
 * Lists all family subprofiles for the current patient.
 * @returns {Promise<Array>} Family subprofiles
 */
const getFamily = async () => {
  const response = await api.get('/patients/family');
  return response.data;
};

/**
 * Creates a new family subprofile.
 * @param {Object} data
 * @param {string} data.name - Required
 * @param {string} data.relation - Required (SELF, SPOUSE, CHILD, PARENT, SIBLING, OTHER)
 * @param {string} [data.dateOfBirth]
 * @param {string} [data.gender]
 * @param {string} [data.bloodType]
 * @returns {Promise<Object>} Created subprofile
 */
const createFamilyMember = async (data) => {
  const response = await api.post('/patients/family', data);
  return response.data;
};

/**
 * Updates a family subprofile.
 * @param {string} id - Subprofile ID
 * @param {Object} data - Fields to update
 * @returns {Promise<Object>} Updated subprofile
 */
const updateFamilyMember = async (id, data) => {
  const response = await api.put(`/patients/family/${id}`, data);
  return response.data;
};

/**
 * Soft-deletes a family subprofile (sets isActive = false).
 * @param {string} id - Subprofile ID
 * @returns {Promise<Object>} Success message
 */
const deleteFamilyMember = async (id) => {
  const response = await api.delete(`/patients/family/${id}`);
  return response.data;
};

// ── Health Data (Allergies, Conditions, Medications) ────────────────────────

/**
 * Adds an allergy to the patient or a family member.
 * @param {Object} data
 * @param {string} data.allergen - Required
 * @param {string} [data.severity]
 * @param {string} [data.reaction]
 * @param {string} [data.subprofileId] - Target a family member
 * @returns {Promise<Object>} Created allergy
 */
const addAllergy = async (data) => {
  const response = await api.post('/patients/allergies', data);
  return response.data;
};

/**
 * Removes an allergy.
 * @param {string} id - Allergy ID
 * @returns {Promise<Object>} Success message
 */
const deleteAllergy = async (id) => {
  const response = await api.delete(`/patients/allergies/${id}`);
  return response.data;
};

/**
 * Adds a chronic condition to the patient or a family member.
 * @param {Object} data
 * @param {string} data.condition - Required
 * @param {string} [data.diagnosedDate]
 * @param {string} [data.notes]
 * @param {string} [data.subprofileId]
 * @returns {Promise<Object>} Created condition
 */
const addCondition = async (data) => {
  const response = await api.post('/patients/conditions', data);
  return response.data;
};

/**
 * Removes a chronic condition (soft-delete).
 * @param {string} id - Condition ID
 * @returns {Promise<Object>} Success message
 */
const deleteCondition = async (id) => {
  const response = await api.delete(`/patients/conditions/${id}`);
  return response.data;
};

/**
 * Adds a self-reported medication.
 * @param {Object} data
 * @param {string} data.drugName - Required
 * @param {string} [data.dosage]
 * @param {string} [data.frequency]
 * @param {string} [data.prescribedBy]
 * @param {string} [data.startDate]
 * @param {string} [data.endDate]
 * @param {string} [data.subprofileId]
 * @returns {Promise<Object>} Created medication
 */
const addMedication = async (data) => {
  const response = await api.post('/patients/medications', data);
  return response.data;
};

/**
 * Removes a self-reported medication (soft-delete).
 * @param {string} id - Medication ID
 * @returns {Promise<Object>} Success message
 */
const deleteMedication = async (id) => {
  const response = await api.delete(`/patients/medications/${id}`);
  return response.data;
};

/**
 * Gets reconciled medications (self-reported + prescribed) across all sources.
 * @returns {Promise<Object>} { medications: Array, summary: Object }
 */
const getReconciledMedications = async () => {
  const response = await api.get('/patients/medications/reconciled');
  return response.data;
};

// ── Dashboard & Summary ─────────────────────────────────────────────────────

/**
 * Gets aggregated patient dashboard data in a single call.
 * @returns {Promise<Object>} Dashboard data (profile, doctors, medications, appointments, etc.)
 */
const getDashboard = async () => {
  const response = await api.get('/patients/dashboard');
  return response.data;
};

/**
 * Generates a structured health summary text from the patient's records.
 * @returns {Promise<Object>} { summary: string, generatedAt: string, stats: Object }
 */
const getHealthSummary = async () => {
  const response = await api.get('/patients/health-summary');
  return response.data;
};

/**
 * Returns comprehensive JSON export of all patient health data.
 * @returns {Promise<Object>} Full health export
 */
const getHealthExport = async () => {
  const response = await api.get('/patients/health-export');
  return response.data;
};

export default {
  getProfile,
  updateProfile,
  getFamily,
  createFamilyMember,
  updateFamilyMember,
  deleteFamilyMember,
  addAllergy,
  deleteAllergy,
  addCondition,
  deleteCondition,
  addMedication,
  deleteMedication,
  getReconciledMedications,
  getDashboard,
  getHealthSummary,
  getHealthExport,
};
