import api from './api';

// ============================================================================
// Health Vault & Timeline — /api/health-vault
// ============================================================================

/**
 * Lists patient's health documents.
 * @param {Object} [params]
 * @param {string} [params.category] - 'LAB_RESULT', 'IMAGING', 'REPORT', 'OTHER'
 * @param {string} [params.subprofileId]
 * @returns {Promise<Array>} Health documents
 */
const getDocuments = async (params = {}) => {
  const response = await api.get('/health-vault', { params });
  return response.data;
};

/**
 * Gets a single health document by ID.
 * @param {string} id - Document ID
 * @returns {Promise<Object>} Document details
 */
const getDocument = async (id) => {
  const response = await api.get(`/health-vault/${id}`);
  return response.data;
};

/**
 * Creates a health document (metadata-only, no file upload).
 * @param {Object} data
 * @param {string} data.title - Required
 * @param {string} data.category - Required
 * @param {string} [data.description]
 * @param {string} [data.fileUrl]
 * @param {string} [data.fileType]
 * @param {number} [data.fileSize]
 * @param {string} [data.subprofileId]
 * @param {string} [data.source]
 * @returns {Promise<Object>} Created document
 */
const createDocument = async (data) => {
  const response = await api.post('/health-vault', data);
  return response.data;
};

/**
 * Uploads a health document with file attachment.
 * @param {Object} fileData - { uri, type, name } for the file
 * @param {Object} metadata
 * @param {string} metadata.title - Required
 * @param {string} metadata.category - Required
 * @param {string} [metadata.description]
 * @param {string} [metadata.subprofileId]
 * @returns {Promise<Object>} Created document
 */
const uploadDocument = async (fileData, metadata) => {
  const formData = new FormData();
  formData.append('file', {
    uri: fileData.uri,
    type: fileData.type || 'application/pdf',
    name: fileData.name || 'document.pdf',
  });
  formData.append('title', metadata.title);
  formData.append('category', metadata.category);
  if (metadata.description) formData.append('description', metadata.description);
  if (metadata.subprofileId) formData.append('subprofileId', metadata.subprofileId);

  const response = await api.post('/health-vault/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
};

/**
 * Updates a health document's metadata.
 * @param {string} id - Document ID
 * @param {Object} data
 * @param {string} [data.title]
 * @param {string} [data.category]
 * @param {string} [data.description]
 * @returns {Promise<Object>} Updated document
 */
const updateDocument = async (id, data) => {
  const response = await api.put(`/health-vault/${id}`, data);
  return response.data;
};

/**
 * Deletes a health document (and its file on server).
 * @param {string} id - Document ID
 * @returns {Promise<Object>} Success message
 */
const deleteDocument = async (id) => {
  const response = await api.delete(`/health-vault/${id}`);
  return response.data;
};

/**
 * Downloads a document file (authenticated).
 * @param {string} id - Document ID
 * @returns {Promise<Object>} File response
 */
const downloadDocument = async (id) => {
  const response = await api.get(`/health-vault/${id}/download`, {
    responseType: 'blob',
  });
  return response.data;
};

// ── Timeline ────────────────────────────────────────────────────────────────

/**
 * Gets the unified health timeline (visits, prescriptions, documents, meds, labs).
 * @param {number} [limit=50]
 * @returns {Promise<Array>} Timeline events sorted by date
 */
const getTimeline = async (limit = 50) => {
  const response = await api.get('/health-vault/timeline', { params: { limit } });
  return response.data;
};

// ── Document Sharing ────────────────────────────────────────────────────────

/**
 * Gets documents shared with the current physician.
 * @param {Object} [params]
 * @param {string} [params.category]
 * @param {number} [params.limit=50]
 * @returns {Promise<Array>} Shared documents
 */
const getSharedWithMe = async (params = {}) => {
  const response = await api.get('/health-vault/shared-with-me', { params });
  return response.data;
};

/**
 * Gets documents the current patient has shared with physicians.
 * @returns {Promise<Array>} Shared document records
 */
const getSharedByMe = async () => {
  const response = await api.get('/health-vault/shared-by-me');
  return response.data;
};

/**
 * Shares a health document with a connected physician.
 * @param {string} documentId
 * @param {Object} data
 * @param {string} data.physicianUserId - Required
 * @param {string} [data.accessLevel='VIEW']
 * @param {string} [data.message]
 * @param {string} [data.expiresAt] - ISO date
 * @returns {Promise<Object>} Document share record
 */
const shareDocument = async (documentId, data) => {
  const response = await api.post(`/health-vault/${documentId}/share`, data);
  return response.data;
};

/**
 * Revokes a document share.
 * @param {string} documentId
 * @param {string} shareId
 * @returns {Promise<Object>} Success message
 */
const revokeShare = async (documentId, shareId) => {
  const response = await api.delete(`/health-vault/${documentId}/share/${shareId}`);
  return response.data;
};

/**
 * Marks a shared document as viewed (physician action).
 * @param {string} shareId
 * @returns {Promise<Object>} Success message
 */
const markShareViewed = async (shareId) => {
  const response = await api.patch(`/health-vault/shares/${shareId}/viewed`);
  return response.data;
};

// ── Health Data Export ───────────────────────────────────────────────────────

/**
 * Exports the patient's complete health record as JSON.
 * @returns {Promise<Object>} Full health data export
 */
const exportHealthData = async () => {
  const response = await api.get('/health-vault/export');
  return response.data;
};

export default {
  getDocuments,
  getDocument,
  createDocument,
  uploadDocument,
  updateDocument,
  deleteDocument,
  downloadDocument,
  getTimeline,
  getSharedWithMe,
  getSharedByMe,
  shareDocument,
  revokeShare,
  markShareViewed,
  exportHealthData,
};
