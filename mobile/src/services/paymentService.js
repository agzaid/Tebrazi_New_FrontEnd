import api from './api';

/**
 * Payment & Invoice Service
 *
 * Physicians create payments for consultations.
 * Patients view payment history and receipts.
 * Supports: Card, Cash, Bank Transfer, Mobile Wallet.
 *
 * Server routes: /api/payments
 */

/**
 * List payments for the current user.
 * Physician sees payments they created; Patient sees their payment history.
 * @param {Object} [params] - Query parameters
 * @param {string} [params.status] - Filter by status (e.g., 'COMPLETED')
 * @param {string} [params.clinicId] - Filter by clinic
 * @returns {Promise<Array>} List of enriched payment objects
 */
const getPayments = async (params = {}) => {
  const response = await api.get('/payments', { params });
  return response.data;
};

/**
 * Get deduplicated list of all patients the physician can create payments for.
 * Merges connected patients + clinic patient files.
 * @returns {Promise<Array>} List of { id, name, source, clinicPatientId?, linkedUserId? }
 */
const getPatientsList = async () => {
  const response = await api.get('/payments/patients-list');
  return response.data;
};

/**
 * Get default consultation fee templates/presets.
 * @returns {Promise<Array>} List of { label, amount, description }
 */
const getFeeTemplates = async () => {
  const response = await api.get('/payments/fee-templates');
  return response.data;
};

/**
 * Get revenue analytics: monthly revenue, per-clinic breakdown, method distribution.
 * @param {Object} [params] - Query parameters
 * @param {string} [params.period] - Period: '30d', '90d', '6m', '1y'
 * @param {string} [params.clinicId] - Filter by clinic
 * @returns {Promise<Object>} { monthly, byClinic, byMethod, totalPatients }
 */
const getRevenue = async (params = {}) => {
  const response = await api.get('/payments/revenue', { params });
  return response.data;
};

/**
 * Get revenue summary: total earned, this month, pending, refunded.
 * @returns {Promise<Object>} { total, thisMonth, pending, refunded, currency, totalTransactions, averageTransaction, topMethod }
 */
const getSummary = async () => {
  const response = await api.get('/payments/summary');
  return response.data;
};

/**
 * Create a payment record for a consultation.
 * @param {Object} data - Payment data
 * @param {string} data.clinicId - Clinic ID (required)
 * @param {string} [data.patientUserId] - Patient's user ID
 * @param {string} [data.clinicPatientId] - Clinic patient ID (for off-platform patients)
 * @param {number} data.amount - Payment amount (required)
 * @param {string} [data.currency='EGP'] - Currency code
 * @param {string} [data.method] - Payment method: 'CASH', 'CARD', 'BANK_TRANSFER', 'MOBILE_WALLET'
 * @param {string} [data.description] - Payment description
 * @param {string} [data.appointmentId] - Linked appointment ID
 * @param {string} [data.visitId] - Linked visit ID
 * @returns {Promise<Object>} Created payment with clinic and physician info
 */
const createPayment = async (data) => {
  const response = await api.post('/payments', data);
  return response.data;
};

/**
 * Mark a payment as completed and auto-create an invoice.
 * @param {string} paymentId - Payment ID
 * @param {Object} [data] - Additional data
 * @param {string} [data.method] - Payment method used
 * @param {string} [data.stripePaymentId] - Stripe payment ID (if applicable)
 * @returns {Promise<Object>} Updated payment with invoice
 */
const markAsPaid = async (paymentId, data = {}) => {
  const response = await api.put(`/payments/${paymentId}/pay`, data);
  return response.data;
};

/**
 * Refund a payment.
 * @param {string} paymentId - Payment ID
 * @param {string} [reason] - Refund reason
 * @returns {Promise<Object>} Updated payment with refund info
 */
const refundPayment = async (paymentId, reason = null) => {
  const response = await api.put(`/payments/${paymentId}/refund`, { reason });
  return response.data;
};

/**
 * Get the invoice for a payment.
 * @param {string} paymentId - Payment ID
 * @returns {Promise<Object>} Invoice with payment, clinic, physician, and patient details
 */
const getInvoice = async (paymentId) => {
  const response = await api.get(`/payments/${paymentId}/invoice`);
  return response.data;
};

/**
 * Get formatted receipt data for a payment.
 * @param {string} paymentId - Payment ID
 * @returns {Promise<Object>} Receipt with clinic, physician, and patient info
 */
const getReceipt = async (paymentId) => {
  const response = await api.get(`/payments/${paymentId}/receipt`);
  return response.data;
};

export default {
  getPayments,
  getPatientsList,
  getFeeTemplates,
  getRevenue,
  getSummary,
  createPayment,
  markAsPaid,
  refundPayment,
  getInvoice,
  getReceipt,
};
