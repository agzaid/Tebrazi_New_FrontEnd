import api from './api';

// ============================================================================
// Prescriptions & Drug Interactions — /api/prescriptions
// ============================================================================

/**
 * Lists prescriptions for the current user.
 * Physicians: their prescriptions. Patients: prescriptions sent to them.
 * @param {Object} [params]
 * @param {string} [params.visitId] - Filter by visit
 * @returns {Promise<Array>} Prescriptions
 */
const getPrescriptions = async (params = {}) => {
  const response = await api.get('/prescriptions', { params });
  return response.data;
};

/**
 * Gets a single prescription by ID.
 * @param {string} id - Prescription ID
 * @returns {Promise<Object>} Prescription details with patient info
 */
const getPrescription = async (id) => {
  const response = await api.get(`/prescriptions/${id}`);
  return response.data;
};

/**
 * Gets lightweight prescription status counts for the physician dashboard.
 * @returns {Promise<Object>} { signed, sent, total }
 */
const getSummary = async () => {
  const response = await api.get('/prescriptions/summary');
  return response.data;
};

/**
 * Creates a new prescription for a visit (physician only).
 * @param {Object} data
 * @param {string} data.visitId - Required
 * @param {Array<Object>} data.medications - Required, min 1 item
 *   Each: { drugName, dosage?, frequency?, duration?, instructions? }
 * @param {string} [data.notes]
 * @returns {Promise<Object>} Created prescription
 */
const createPrescription = async (data) => {
  const response = await api.post('/prescriptions', data);
  return response.data;
};

/**
 * Updates a prescription's medications or notes (before sending).
 * @param {string} id - Prescription ID
 * @param {Object} data
 * @param {Array<Object>} [data.medications]
 * @param {string} [data.notes]
 * @returns {Promise<Object>} Updated prescription
 */
const updatePrescription = async (id, data) => {
  const response = await api.put(`/prescriptions/${id}`, data);
  return response.data;
};

/**
 * Signs a prescription (physician only).
 * @param {string} id - Prescription ID
 * @returns {Promise<Object>} Signed prescription
 */
const signPrescription = async (id) => {
  const response = await api.put(`/prescriptions/${id}/sign`);
  return response.data;
};

/**
 * Sends a prescription to the patient (physician only).
 * @param {string} id - Prescription ID
 * @returns {Promise<Object>} Sent prescription
 */
const sendPrescription = async (id) => {
  const response = await api.put(`/prescriptions/${id}/send`);
  return response.data;
};

/**
 * Marks a prescription as dispensed with optional inventory deduction.
 * @param {string} id - Prescription ID
 * @param {Object} [data]
 * @param {Array<Object>} [data.inventoryItems] - [{ itemId, quantity }]
 * @returns {Promise<Object>} Dispensed prescription with inventory results
 */
const dispensePrescription = async (id, data = {}) => {
  const response = await api.put(`/prescriptions/${id}/dispense`, data);
  return response.data;
};

/**
 * Gets the prescription as branded HTML for print/PDF.
 * @param {string} id - Prescription ID
 * @returns {Promise<string>} HTML content
 */
const getPrescriptionPDF = async (id) => {
  const response = await api.get(`/prescriptions/${id}/pdf`);
  return response.data;
};

// ── Drug Interactions ───────────────────────────────────────────────────────

/**
 * Checks for drug interactions between medications (AI-powered).
 * @param {Object} data
 * @param {Array<string>} data.medications - Drug names to check
 * @param {string} [data.subprofileId]
 * @param {string} [data.visitId]
 * @returns {Promise<Object>} { interactions, drugsChecked, message }
 */
const checkInteractions = async (data) => {
  const response = await api.post('/prescriptions/check-interactions', data);
  return response.data;
};

/**
 * Gets the physician's drug interaction alert history.
 * @param {number} [limit=20]
 * @returns {Promise<Array>} Interaction alert history
 */
const getInteractionHistory = async (limit = 20) => {
  const response = await api.get('/prescriptions/interaction-history', { params: { limit } });
  return response.data;
};

// ── Refill Requests ─────────────────────────────────────────────────────────

/**
 * Patient requests a prescription refill.
 * @param {string} id - Prescription ID
 * @param {string} [notes]
 * @returns {Promise<Object>} { refillStatus, refillRequestedAt }
 */
const requestRefill = async (id, notes) => {
  const response = await api.post(`/prescriptions/${id}/refill-request`, { notes });
  return response.data;
};

/**
 * Physician approves or denies a refill request.
 * @param {string} id - Prescription ID
 * @param {Object} data
 * @param {string} data.action - 'APPROVED' or 'DENIED'
 * @param {string} [data.notes]
 * @returns {Promise<Object>} { refillStatus, refillNotes }
 */
const respondToRefill = async (id, data) => {
  const response = await api.put(`/prescriptions/${id}/refill-respond`, data);
  return response.data;
};

// ── Patient Medication Control ──────────────────────────────────────────────

/**
 * Patient marks a specific medication as stopped (no longer taking).
 * @param {string} id - Prescription ID
 * @param {number} medicationIndex - Index of the medication in the array
 * @returns {Promise<Object>} { message, medications }
 */
const stopMedication = async (id, medicationIndex) => {
  const response = await api.put(`/prescriptions/${id}/stop-medication`, { medicationIndex });
  return response.data;
};

/**
 * Patient resumes a previously stopped medication.
 * @param {string} id - Prescription ID
 * @param {number} medicationIndex - Index of the medication in the array
 * @returns {Promise<Object>} { message, medications }
 */
const resumeMedication = async (id, medicationIndex) => {
  const response = await api.put(`/prescriptions/${id}/resume-medication`, { medicationIndex });
  return response.data;
};

export default {
  getPrescriptions,
  getPrescription,
  getSummary,
  createPrescription,
  updatePrescription,
  signPrescription,
  sendPrescription,
  dispensePrescription,
  getPrescriptionPDF,
  checkInteractions,
  getInteractionHistory,
  requestRefill,
  respondToRefill,
  stopMedication,
  resumeMedication,
};
