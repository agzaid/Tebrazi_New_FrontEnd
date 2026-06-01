import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';

// API base URL — change this for production
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000, // 30s timeout for mobile networks
});

// Request interceptor — attach JWT token + clinic context
api.interceptors.request.use(
  async (config) => {
    try {
      const token = await SecureStore.getItemAsync('token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }

      const activeClinicId = await SecureStore.getItemAsync('activeClinicId');
      if (activeClinicId) {
        config.headers['X-Clinic-Id'] = activeClinicId;
      }
    } catch (e) {
      // SecureStore may fail on some devices — continue without token
      console.warn('[API] SecureStore read failed:', e.message);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — handle 401 (unauthorized)
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response && error.response.status === 401) {
      try {
        await SecureStore.deleteItemAsync('token');
        await SecureStore.deleteItemAsync('user');
      } catch (e) {
        // Ignore cleanup errors
      }
      router.replace('/login');
    }
    return Promise.reject(error);
  }
);

export default api;
