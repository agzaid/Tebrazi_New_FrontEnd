import api from './api';

// ============================================================================
// Appointment Booking — /api/appointments
// ============================================================================

// ── Time Slots (Physician availability) ─────────────────────────────────────

/**
 * Lists physician's time slots for a clinic.
 * @param {Object} [params]
 * @param {string} [params.clinicId]
 * @returns {Promise<Array>} Time slots
 */
const getSlots = async (params = {}) => {
  const response = await api.get('/appointments/slots', { params });
  return response.data;
};

/**
 * Creates time slots for a clinic (physician only).
 * @param {Object} data
 * @param {string} data.clinicId - Required
 * @param {Array<Object>} data.slots - Required
 *   Each: { dayOfWeek, startTime, endTime, slotDuration? }
 * @returns {Promise<Object>} { count, message }
 */
const createSlots = async (data) => {
  const response = await api.post('/appointments/slots', data);
  return response.data;
};

/**
 * Removes a time slot (soft-delete).
 * @param {string} id - Slot ID
 * @returns {Promise<Object>} Success message
 */
const deleteSlot = async (id) => {
  const response = await api.delete(`/appointments/slots/${id}`);
  return response.data;
};

/**
 * Generates multiple slots from a time range.
 * @param {Object} data
 * @param {string} data.clinicId - Required
 * @param {number} data.dayOfWeek - 0=Sun, 6=Sat
 * @param {string} data.startTime - e.g. '09:00'
 * @param {string} data.endTime - e.g. '17:00'
 * @param {number} [data.slotDuration=30] - Minutes per slot
 * @returns {Promise<Object>} { count, message }
 */
const createBulkSlots = async (data) => {
  const response = await api.post('/appointments/slots/bulk', data);
  return response.data;
};

// ── Available Slots (Patient view) ──────────────────────────────────────────

/**
 * Returns available time slots for a physician on a given date.
 * @param {Object} params
 * @param {string} params.physicianUserId - Required
 * @param {string} params.date - Required, YYYY-MM-DD
 * @param {string} [params.clinicId]
 * @returns {Promise<Array>} Available slots with isBooked flag
 */
const getAvailableSlots = async (params) => {
  const response = await api.get('/appointments/available', { params });
  return response.data;
};

// ── Appointments CRUD ───────────────────────────────────────────────────────

/**
 * Lists appointments for the current user.
 * @param {Object} [params]
 * @param {string} [params.status] - 'PENDING', 'CONFIRMED', 'COMPLETED', etc.
 * @param {string} [params.date] - YYYY-MM-DD
 * @param {string} [params.clinicId]
 * @returns {Promise<Array>} Appointments
 */
const getAppointments = async (params = {}) => {
  const response = await api.get('/appointments', { params });
  return response.data;
};

/**
 * Books a new appointment (patient).
 * @param {Object} data
 * @param {string} data.clinicId - Required
 * @param {string} data.physicianUserId - Required
 * @param {string} data.appointmentDate - Required, YYYY-MM-DD
 * @param {string} data.startTime - Required, HH:mm
 * @param {string} data.endTime - Required, HH:mm
 * @param {string} [data.reason]
 * @param {string} [data.appointmentType] - 'IN_PERSON', 'TELEMEDICINE'
 * @returns {Promise<Object>} Booked appointment
 */
const bookAppointment = async (data) => {
  const response = await api.post('/appointments', data);
  return response.data;
};

/**
 * Gets today's schedule for the physician.
 * @returns {Promise<Array>} Today's appointments with patient info
 */
const getTodaySchedule = async () => {
  const response = await api.get('/appointments/today');
  return response.data;
};

/**
 * Creates a walk-in appointment (physician or clinic staff).
 * @param {Object} data
 * @param {string} data.clinicId - Required
 * @param {string} data.patientUserId - Required
 * @param {string} [data.reason]
 * @param {string} [data.appointmentDate]
 * @param {string} [data.startTime]
 * @param {string} [data.endTime]
 * @returns {Promise<Object>} Created walk-in appointment
 */
const createWalkIn = async (data) => {
  const response = await api.post('/appointments/walk-in', data);
  return response.data;
};

/**
 * Creates recurring appointments.
 * @param {Object} data
 * @param {string} data.clinicId - Required
 * @param {string} data.physicianUserId - Required
 * @param {string} data.startDate - Required
 * @param {string} data.startTime - Required
 * @param {string} data.endTime - Required
 * @param {string} data.rule - 'WEEKLY', 'BIWEEKLY', or 'MONTHLY'
 * @param {string} [data.reason]
 * @param {number} [data.count=4] - Max 12
 * @returns {Promise<Object>} { count, groupId, appointments }
 */
const createRecurring = async (data) => {
  const response = await api.post('/appointments/recurring', data);
  return response.data;
};

// ── Appointment Status Changes ──────────────────────────────────────────────

/**
 * Confirms an appointment (physician or clinic staff).
 * @param {string} id - Appointment ID
 * @returns {Promise<Object>} Confirmed appointment
 */
const confirmAppointment = async (id) => {
  const response = await api.put(`/appointments/${id}/confirm`);
  return response.data;
};

/**
 * Cancels an appointment (physician, patient, or clinic staff).
 * @param {string} id - Appointment ID
 * @param {string} [reason]
 * @returns {Promise<Object>} Cancelled appointment
 */
const cancelAppointment = async (id, reason) => {
  const response = await api.put(`/appointments/${id}/cancel`, { reason });
  return response.data;
};

/**
 * Marks an appointment as completed (physician or clinic staff).
 * @param {string} id - Appointment ID
 * @returns {Promise<Object>} Completed appointment
 */
const completeAppointment = async (id) => {
  const response = await api.put(`/appointments/${id}/complete`);
  return response.data;
};

/**
 * Marks an appointment as no-show (physician or clinic staff).
 * @param {string} id - Appointment ID
 * @returns {Promise<Object>} No-show appointment
 */
const markNoShow = async (id) => {
  const response = await api.put(`/appointments/${id}/no-show`);
  return response.data;
};

/**
 * Deletes an appointment permanently.
 * @param {string} id - Appointment ID
 * @returns {Promise<Object>} Success message
 */
const deleteAppointment = async (id) => {
  const response = await api.delete(`/appointments/${id}`);
  return response.data;
};

// ── Check-In & Intake ───────────────────────────────────────────────────────

/**
 * Checks in a patient (marks as arrived). Allowed for clinic staff or physician.
 * @param {string} id - Appointment ID
 * @param {Object} [data]
 * @param {string} [data.room] - Room number
 * @returns {Promise<Object>} Checked-in appointment
 */
const checkInPatient = async (id, data = {}) => {
  const response = await api.put(`/appointments/${id}/check-in`, data);
  return response.data;
};

export default {
  getSlots,
  createSlots,
  deleteSlot,
  createBulkSlots,
  getAvailableSlots,
  getAppointments,
  bookAppointment,
  getTodaySchedule,
  createWalkIn,
  createRecurring,
  confirmAppointment,
  cancelAppointment,
  completeAppointment,
  markNoShow,
  deleteAppointment,
  checkInPatient,
};
