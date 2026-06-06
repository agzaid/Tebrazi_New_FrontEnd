import axios from 'axios';

/**
 * Axios API Instance
 * 
 * Pre-configured with:
 * - Base URL from environment variable
 * - JWT token injection via request interceptor
 * - 401 auto-logout via response interceptor
 */
const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
    headers: {
        'Content-Type': 'application/json',
    },
});

// Request interceptor - Attach JWT token + Active Clinic
api.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('token');
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }

        // Attach active clinic context for scoped queries
        const activeClinicId = localStorage.getItem('activeClinicId');
        if (activeClinicId) {
            config.headers['X-Clinic-Id'] = activeClinicId;
        }

        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// Response interceptor - Handle 401 (unauthorized)
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response && error.response.status === 401) {
            // Don't redirect on login/signup 401s — let the form handle the error
            const url = error.config?.url || '';
            if (!url.includes('/auth/login') && !url.includes('/auth/signup') && !url.includes('/auth/register')) {
                // Token expired or invalid - clear storage and redirect to login
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                window.location.href = '/login';
            }
        }
        return Promise.reject(error);
    }
);

/**
 * Rewrite /uploads/... paths to /api/files/... so they go through the Netlify proxy.
 * Use this for any URL that starts with /uploads/ (profile pics, health vault, etc.)
 */
export const fileUrl = (url) => {
    if (!url) return url;
    if (url.startsWith('/uploads/')) return url.replace('/uploads/', '/api/files/');
    return url;
};

export default api;
