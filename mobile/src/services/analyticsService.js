import api from './api';

/**
 * Analytics Service
 *
 * Dashboard stats for physicians: visit counts, patient counts,
 * prescription counts, recent activity, and time-series data.
 *
 * All endpoints accept optional query params:
 *   from  — start of date range (YYYY-MM-DD, default: 6 months ago)
 *   to    — end of date range (YYYY-MM-DD, default: today)
 *   clinicId — filter to a specific clinic
 *
 * Server routes: /api/analytics
 */

/**
 * Get aggregate overview stats + trend deltas for the physician's practice.
 * @param {Object} [params] - Query parameters { from, to, clinicId }
 * @returns {Promise<Object>} Overview stats with delta percentages
 */
const getOverview = async (params = {}) => {
  const response = await api.get('/analytics/overview', { params });
  return response.data;
};

/**
 * Get visit counts bucketed by month for the selected date range.
 * @param {Object} [params] - Query parameters { from, to, clinicId }
 * @returns {Promise<Array>} Array of { month, visits }
 */
const getVisitsByMonth = async (params = {}) => {
  const response = await api.get('/analytics/visits-by-month', { params });
  return response.data;
};

/**
 * Get top 10 most common diagnoses (ICD codes or chief complaints).
 * @param {Object} [params] - Query parameters { from, to, clinicId }
 * @returns {Promise<Array>} Array of { diagnosis, count }
 */
const getTopDiagnoses = async (params = {}) => {
  const response = await api.get('/analytics/top-diagnoses', { params });
  return response.data;
};

/**
 * Get the 20 most recent visits with basic info.
 * @param {Object} [params] - Query parameters { from, to, clinicId }
 * @returns {Promise<Array>} Array of enriched visit objects
 */
const getRecentActivity = async (params = {}) => {
  const response = await api.get('/analytics/recent-activity', { params });
  return response.data;
};

/**
 * Get patient demographics: age distribution, gender, blood type.
 * @param {Object} [params] - Query parameters { from, to, clinicId }
 * @returns {Promise<Object>} { ageBuckets, genderDist, bloodTypes, total }
 */
const getDemographics = async (params = {}) => {
  const response = await api.get('/analytics/demographics', { params });
  return response.data;
};

/**
 * Get prescription analytics: top medications, monthly trend, status distribution.
 * @param {Object} [params] - Query parameters { from, to, clinicId }
 * @returns {Promise<Object>} { topMedications, byMonth, statusDist, total }
 */
const getPrescriptionStats = async (params = {}) => {
  const response = await api.get('/analytics/prescription-stats', { params });
  return response.data;
};

/**
 * Get appointment analytics: no-show rate, cancellation rate, peak hours/days.
 * @param {Object} [params] - Query parameters { from, to, clinicId }
 * @returns {Promise<Object>} Appointment analytics with rates and trends
 */
const getAppointmentStats = async (params = {}) => {
  const response = await api.get('/analytics/appointments', { params });
  return response.data;
};

/**
 * Get investigation analytics: type breakdown, status distribution, completion rate.
 * @param {Object} [params] - Query parameters { from, to, clinicId }
 * @returns {Promise<Object>} { total, completed, completionRate, byType, byStatus, byMonth }
 */
const getInvestigationStats = async (params = {}) => {
  const response = await api.get('/analytics/investigations', { params });
  return response.data;
};

/**
 * Get top ICD-coded conditions prevalence across the physician's visit history.
 * @param {Object} [params] - Query parameters { from, to, clinicId }
 * @returns {Promise<Array>} Array of { label, patientCount, visitCount }
 */
const getConditions = async (params = {}) => {
  const response = await api.get('/analytics/conditions', { params });
  return response.data;
};

/**
 * Get daily visit counts for the last 7 days (sparkline widget).
 * @returns {Promise<Array>} Array of { day, date, count }
 */
const getVisitsByDay = async () => {
  const response = await api.get('/analytics/visits-by-day');
  return response.data;
};

/**
 * Get the physician's scratchpad notes.
 * @returns {Promise<Object>} { notes }
 */
const getScratchpad = async () => {
  const response = await api.get('/analytics/scratchpad');
  return response.data;
};

/**
 * Update the physician's scratchpad notes.
 * @param {string} notes - New scratchpad content
 * @returns {Promise<Object>} Updated profile
 */
const updateScratchpad = async (notes) => {
  const response = await api.put('/analytics/scratchpad', { notes });
  return response.data;
};

export default {
  getOverview,
  getVisitsByMonth,
  getTopDiagnoses,
  getRecentActivity,
  getDemographics,
  getPrescriptionStats,
  getAppointmentStats,
  getInvestigationStats,
  getConditions,
  getVisitsByDay,
  getScratchpad,
  updateScratchpad,
};
