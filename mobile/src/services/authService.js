import api from './api';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';

const login = async (username, password, twoFactorToken = null) => {
  const response = await api.post('/auth/login', { username, password, twoFactorToken });

  if (response.data.requires2FA) {
    return response.data;
  }

  if (response.data.token) {
    await SecureStore.setItemAsync('token', response.data.token);
    await SecureStore.setItemAsync('user', JSON.stringify(response.data.user));
  }
  return response.data;
};

const logout = async () => {
  try {
    await SecureStore.deleteItemAsync('token');
    await SecureStore.deleteItemAsync('user');
    await SecureStore.deleteItemAsync('activeClinicId');
    await SecureStore.deleteItemAsync('medera_active_context');
  } catch (e) {
    console.warn('[Auth] Logout cleanup error:', e.message);
  }
  router.replace('/login');
};

const getCurrentUser = async () => {
  try {
    const userStr = await SecureStore.getItemAsync('user');
    if (userStr) return JSON.parse(userStr);
  } catch (e) {
    console.warn('[Auth] Failed to get user:', e.message);
  }
  return null;
};

const updateCurrentUser = async (updatedUser) => {
  await SecureStore.setItemAsync('user', JSON.stringify(updatedUser));
};

const updateProfile = async (profileData) => {
  const response = await api.put('/auth/profile', profileData);
  if (response.data.user) {
    await updateCurrentUser(response.data.user);
  }
  return response.data;
};

const uploadProfilePicture = async (imageUri) => {
  const formData = new FormData();
  formData.append('profilePicture', {
    uri: imageUri,
    type: 'image/jpeg',
    name: 'profile.jpg',
  });

  const response = await api.post('/auth/profile-picture', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

  const currentUser = await getCurrentUser();
  if (currentUser && response.data.profilePictureUrl) {
    currentUser.profilePictureUrl = response.data.profilePictureUrl;
    await updateCurrentUser(currentUser);
  }
  return response.data;
};

const changePassword = async (currentPassword, newPassword) => {
  const response = await api.put('/auth/change-password', { currentPassword, newPassword });
  return response.data;
};

const enable2FA = async () => {
  const response = await api.post('/auth/enable-2fa');
  return response.data;
};

const verify2FA = async (token) => {
  const response = await api.post('/auth/verify-2fa', { token });
  const currentUser = await getCurrentUser();
  if (currentUser) {
    currentUser.twoFactorEnabled = true;
    await updateCurrentUser(currentUser);
  }
  return response.data;
};

const disable2FA = async (password) => {
  const response = await api.post('/auth/disable-2fa', { password });
  const currentUser = await getCurrentUser();
  if (currentUser) {
    currentUser.twoFactorEnabled = false;
    await updateCurrentUser(currentUser);
  }
  return response.data;
};

export default {
  login,
  logout,
  getCurrentUser,
  updateCurrentUser,
  updateProfile,
  uploadProfilePicture,
  changePassword,
  enable2FA,
  verify2FA,
  disable2FA,
};
