import api from './api';

/**
 * AI Service
 *
 * RAG-powered health assistant, smart reply for physicians,
 * legacy MicroMind proxy, and clinical reference (Ask Razi).
 *
 * Server routes: /api/v1/ai + /api/clinical-reference
 */

// ============================================================================
// HEALTH ASSISTANT (Patient-facing RAG chat)
// ============================================================================

/**
 * Send a question to the RAG health assistant.
 * Loads patient's full health context, maintains conversation history.
 * @param {Object} data - Chat data
 * @param {string} data.question - The health question (required)
 * @param {string} [data.sessionId] - Session ID for conversation continuity
 * @returns {Promise<Object>} { text, source, provider, action?, sessionId }
 */
const healthChat = async (data) => {
  const response = await api.post('/v1/ai/health-chat', data);
  return response.data;
};

// ============================================================================
// SMART REPLY (Physician-facing message suggestions)
// ============================================================================

/**
 * Generate 3 contextual reply suggestions for a physician-patient conversation.
 * @param {string} otherUserId - The patient's user ID
 * @returns {Promise<Object>} { suggestions: string[] }
 */
const suggestReply = async (otherUserId) => {
  const response = await api.post('/v1/ai/suggest-reply', { otherUserId });
  return response.data;
};

// ============================================================================
// LEGACY MICROMIND PROXY
// ============================================================================

/**
 * Send a chat message to the MicroMind AI proxy.
 * @param {Object} data - Chat data
 * @param {string} data.question - The question to ask
 * @param {string} [data.chatId] - Chat session ID
 * @param {string} [chatflowId='micromind'] - Chatflow ID to target
 * @returns {Promise<Object>} AI response data
 */
const chat = async (data, chatflowId = 'micromind') => {
  const response = await api.post(`/v1/ai/chat/${chatflowId}`, data);
  return response.data;
};

/**
 * List available chatflows.
 * @returns {Promise<Array>} Array of { id, name }
 */
const getChatflows = async () => {
  const response = await api.get('/v1/ai/chatflows');
  return response.data;
};

/**
 * List chat sessions.
 * @returns {Promise<Array>} Array of session objects
 */
const getSessions = async () => {
  const response = await api.get('/v1/ai/sessions');
  return response.data;
};

// ============================================================================
// CLINICAL REFERENCE — Ask Razi (Physician-facing evidence search)
// ============================================================================

/**
 * Ask a clinical question and get an evidence-based, cited answer.
 * Gathers evidence from PubMed, OpenFDA, RxNorm, ClinicalTrials.gov, and more.
 * @param {Object} data - Query data
 * @param {string} data.question - Clinical question (min 5 chars, required)
 * @param {Array} [data.context] - Conversation history [{ q, a }, ...]
 * @returns {Promise<Object>} { answer, sources, evidence, totalSources, aiProvider, aiModel, cached }
 */
const askClinicalReference = async (data) => {
  const response = await api.post('/clinical-reference/ask', data);
  return response.data;
};

/**
 * Get the status of all connected medical data sources.
 * @returns {Promise<Object>} { sources: Array<{ name, provider, description, icon, status }> }
 */
const getClinicalReferenceSources = async () => {
  const response = await api.get('/clinical-reference/sources');
  return response.data;
};

export default {
  // Health assistant
  healthChat,
  // Smart reply
  suggestReply,
  // Legacy proxy
  chat,
  getChatflows,
  getSessions,
  // Clinical reference
  askClinicalReference,
  getClinicalReferenceSources,
};
