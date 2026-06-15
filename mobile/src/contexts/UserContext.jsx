import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from '../utils/storage';
import api from '../services/api';

const UserContextCtx = createContext(null);

const PERSONAL_CONTEXT = {
  mode: 'personal',
  label: 'Personal Health',
  icon: '🏠',
};

export function UserContextProvider({ children }) {
  const [contexts, setContexts] = useState([PERSONAL_CONTEXT]);
  const [activeContext, setActiveContext] = useState(PERSONAL_CONTEXT);
  const [loading, setLoading] = useState(true);
  const [hasClinicAccess, setHasClinicAccess] = useState(false);

  // Load saved context on mount
  useEffect(() => {
    loadSavedContext();
  }, []);

  const loadSavedContext = async () => {
    try {
      const saved = await AsyncStorage.getItem('tebrazi_active_context');
      if (saved) {
        setActiveContext(JSON.parse(saved));
      }
    } catch (e) {
      // Use default
    }
    fetchContexts();
  };

  const fetchContexts = useCallback(async () => {
    try {
      const token = await SecureStore.getItemAsync('token');
      if (!token) { setLoading(false); return; }

      const res = await api.get('/clinics/my-context');
      const data = res.data;
      setContexts(data.contexts || [PERSONAL_CONTEXT]);
      setHasClinicAccess(data.hasClinicAccess || false);

      // Validate saved context
      const saved = await AsyncStorage.getItem('tebrazi_active_context');
      if (saved) {
        const savedCtx = JSON.parse(saved);
        const stillValid = data.contexts?.some(
          c => c.mode === savedCtx.mode && c.clinicId === savedCtx.clinicId
        );
        if (!stillValid) {
          const physicianCtx = data.contexts?.find(c => c.mode === 'physician');
          const fallback = physicianCtx || PERSONAL_CONTEXT;
          setActiveContext(fallback);
          await AsyncStorage.setItem('tebrazi_active_context', JSON.stringify(fallback));
        }
      } else {
        const physicianCtx = data.contexts?.find(c => c.mode === 'physician');
        if (physicianCtx) {
          setActiveContext(physicianCtx);
          await AsyncStorage.setItem('tebrazi_active_context', JSON.stringify(physicianCtx));
        }
      }
    } catch (err) {
      console.warn('[UserContext] Could not fetch contexts:', err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const switchContext = useCallback(async (ctx) => {
    setActiveContext(ctx);
    await AsyncStorage.setItem('tebrazi_active_context', JSON.stringify(ctx));
    if (ctx.clinicId) {
      await SecureStore.setItemAsync('activeClinicId', ctx.clinicId);
      api.defaults.headers.common['X-Clinic-Id'] = ctx.clinicId;
    } else {
      await SecureStore.deleteItemAsync('activeClinicId');
      delete api.defaults.headers.common['X-Clinic-Id'];
    }
  }, []);

  const resetContext = useCallback(async () => {
    setActiveContext(PERSONAL_CONTEXT);
    setContexts([PERSONAL_CONTEXT]);
    setHasClinicAccess(false);
    await AsyncStorage.removeItem('tebrazi_active_context');
    await SecureStore.deleteItemAsync('activeClinicId');
    delete api.defaults.headers.common['X-Clinic-Id'];
  }, []);

  // Apply saved clinic header on load
  useEffect(() => {
    if (activeContext?.clinicId) {
      api.defaults.headers.common['X-Clinic-Id'] = activeContext.clinicId;
    }
  }, [activeContext]);

  const value = {
    contexts,
    activeContext,
    loading,
    hasClinicAccess,
    isPersonalMode: activeContext.mode === 'personal',
    isPhysicianMode: activeContext.mode === 'physician',
    isClinicMode: activeContext.mode === 'clinic',
    isStaffMode: activeContext.mode === 'clinic' || activeContext.mode === 'physician',
    permissions: activeContext.permissions || {},
    activeClinicId: activeContext.clinicId || null,
    staffRole: activeContext.role || null,
    switchContext,
    resetContext,
    refreshContexts: fetchContexts,
  };

  return (
    <UserContextCtx.Provider value={value}>
      {children}
    </UserContextCtx.Provider>
  );
}

export function useUserContext() {
  const ctx = useContext(UserContextCtx);
  if (!ctx) throw new Error('useUserContext must be used within UserContextProvider');
  return ctx;
}

export default UserContextProvider;
