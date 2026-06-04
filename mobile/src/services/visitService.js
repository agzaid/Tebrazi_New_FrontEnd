import api from './api';

// ============================================================================
// Clinical Visits & SOAP Notes — /api/visits
// ============================================================================

/**
 * Lists visits for the current user.
 * Physicians: their visits (filterable). Patients: completed visits only.
 * @param {Object} [params]
 * @param {string} [params.clinicId]
 * @param {string} [params.status] - e.g. 'IN_PROGRESS', 'COMPLETED'
 * @param {number} [params.limit]
 * @returns {Promise<Array>} Visits
 */
const getVisits = async (params = {}) => {
  const response = await api.get('/visits', { params });
  return response.data;
};

/**
 * Creates a new visit (physician only).
 * @param {Object} data
 * @param {string} data.clinicId - Required
 * @param {string} [data.patientUserId] - App patient
 * @param {string} [data.clinicPatientId] - Walk-in patient
 * @param {string} [data.subprofileId]
 * @param {string} [data.chiefComplaint]
 * @param {string} [data.rawNotes]
 * @param {string} [data.appointmentId]
 * @returns {Promise<Object>} Created visit
 */
const createVisit = async (data) => {
  const response = await api.post('/visits', data);
  return response.data;
};

/**
 * Gets a single visit by ID.
 * @param {string} id - Visit ID
 * @returns {Promise<Object>} Visit details
 */
const getVisit = async (id) => {
  const response = await api.get(`/visits/${id}`);
  return response.data;
};

/**
 * Updates a visit (physician only — SOAP notes, raw notes, metadata).
 * @param {string} id - Visit ID
 * @param {Object} data - Fields to update
 * @param {string} [data.rawNotes]
 * @param {string} [data.rawTranscript]
 * @param {string} [data.chiefComplaint]
 * @param {string} [data.diagnosis]
 * @param {Array}  [data.diagnosisCodes]
 * @param {string} [data.subjective]
 * @param {string} [data.objective]
 * @param {string} [data.assessment]
 * @param {string} [data.plan]
 * @param {string} [data.followUpDate]
 * @param {string} [data.followUpNotes]
 * @returns {Promise<Object>} Updated visit
 */
const updateVisit = async (id, data) => {
  const response = await api.put(`/visits/${id}`, data);
  return response.data;
};

/**
 * Marks a visit as completed (makes it visible to the patient).
 * @param {string} id - Visit ID
 * @param {Object} [data]
 * @param {Array<string>} [data.sharedSections] - SOAP sections to share (null = all)
 * @returns {Promise<Object>} Completed visit
 */
const completeVisit = async (id, data = {}) => {
  const response = await api.put(`/visits/${id}/complete`, data);
  return response.data;
};

/**
 * Patient adds feedback/questions to a completed visit.
 * @param {string} id - Visit ID
 * @param {string} feedback - Feedback text
 * @returns {Promise<Object>} { patientFeedback, patientFeedbackAt }
 */
const addPatientFeedback = async (id, feedback) => {
  const response = await api.put(`/visits/${id}/patient-feedback`, { feedback });
  return response.data;
};

/**
 * Generates structured SOAP notes from raw notes using AI.
 * @param {string} id - Visit ID
 * @param {Object} [options]
 * @param {boolean} [options.enhance] - Use premium AI model
 * @returns {Promise<Object>} Generated SOAP sections + AI metadata
 */
const generateSOAP = async (id, options = {}) => {
  const response = await api.post(`/visits/${id}/generate-soap`, options);
  return response.data;
};

/**
 * Transcribes audio to text via Whisper API.
 * @param {string} id - Visit ID
 * @param {Object} audioFile - { uri, type, name } for FormData
 * @param {string} [language='en']
 * @returns {Promise<Object>} { transcript, duration, language, fullTranscript }
 */
const transcribeAudio = async (id, audioFile, language = 'en') => {
  const formData = new FormData();
  formData.append('audio', {
    uri: audioFile.uri,
    type: audioFile.type || 'audio/m4a',
    name: audioFile.name || 'recording.m4a',
  });
  formData.append('language', language);

  const response = await api.post(`/visits/${id}/transcribe`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
};

/**
 * Suggests ICD-10 diagnosis codes from SOAP notes (AI-powered).
 * @param {string} id - Visit ID
 * @returns {Promise<Object>} { suggestedCodes: Array, aiProvider }
 */
const suggestCodes = async (id) => {
  const response = await api.post(`/visits/${id}/suggest-codes`);
  return response.data;
};

// ── Investigations ──────────────────────────────────────────────────────────

/**
 * Creates an investigation request attached to a visit.
 * @param {string} visitId
 * @param {Object} data
 * @param {string} data.type - e.g. 'LAB', 'IMAGING'
 * @param {string} data.name - Investigation name
 * @param {string} [data.instructions]
 * @param {string} [data.subprofileId]
 * @returns {Promise<Object>} Created investigation
 */
const createInvestigation = async (visitId, data) => {
  const response = await api.post(`/visits/${visitId}/investigations`, data);
  return response.data;
};

/**
 * Updates an investigation's status or result notes.
 * @param {string} visitId
 * @param {string} investigationId
 * @param {Object} data
 * @param {string} [data.status]
 * @param {string} [data.resultNotes]
 * @returns {Promise<Object>} Updated investigation
 */
const updateInvestigation = async (visitId, investigationId, data) => {
  const response = await api.put(`/visits/${visitId}/investigations/${investigationId}`, data);
  return response.data;
};

/**
 * Deletes an investigation from a visit.
 * @param {string} visitId
 * @param {string} investigationId
 * @returns {Promise<Object>} Success result
 */
const deleteInvestigation = async (visitId, investigationId) => {
  const response = await api.delete(`/visits/${visitId}/investigations/${investigationId}`);
  return response.data;
};

// ── Follow-ups ──────────────────────────────────────────────────────────────

/**
 * Gets follow-ups due (today, overdue, or in the next 7 days) for the physician.
 * @returns {Promise<Array>} Follow-up visit summaries
 */
const getFollowUpsDue = async () => {
  const response = await api.get('/visits/follow-ups-due');
  return response.data;
};

/**
 * Deletes a visit permanently (physician only).
 * @param {string} id - Visit ID
 * @returns {Promise<Object>} Success message
 */
const deleteVisit = async (id) => {
  const response = await api.delete(`/visits/${id}`);
  return response.data;
};

export default {
  getVisits,
  createVisit,
  getVisit,
  updateVisit,
  completeVisit,
  addPatientFeedback,
  generateSOAP,
  transcribeAudio,
  suggestCodes,
  createInvestigation,
  updateInvestigation,
  deleteInvestigation,
  getFollowUpsDue,
  deleteVisit,
};
