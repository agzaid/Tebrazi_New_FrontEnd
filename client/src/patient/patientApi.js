import axios from 'axios';

/**
 * Patient API instance
 *
 * Talks exclusively to the `/api/patient/*` surface of the .NET backend.
 *
 * Differences from `src/services/api.js` (the doctor/clinic instance):
 * - baseURL is suffixed with `/patient`
 * - NO `X-Clinic-Id` header — the patient area is clinic-free
 */
const API_ROOT = import.meta.env.VITE_API_URL || 'http://localhost:5008/api';

const patientApi = axios.create({
    baseURL: `${API_ROOT}/patient`,
    timeout: 30000,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Request interceptor — attach JWT token
patientApi.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('token');
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// Response interceptor — handle 401 (unauthorized)
patientApi.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response && error.response.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.href = '/login';
        }
        return Promise.reject(error);
    }
);

/**
 * Absolute URL for downloading a Health Vault document.
 * Used for <a href> / window.open — those bypass axios, so the full URL is needed.
 */
export const vaultDownloadUrl = (id) => `${API_ROOT}/patient/vault/${id}/download`;

export default patientApi;
