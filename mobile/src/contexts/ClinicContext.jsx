import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import api from '../services/api';

const ClinicContext = createContext(null);

export function useClinic() {
  const context = useContext(ClinicContext);
  if (!context) throw new Error('useClinic must be used within ClinicProvider');
  return context;
}

export function ClinicProvider({ children }) {
  const [clinics, setClinics] = useState([]);
  const [activeClinicId, setActiveClinicId] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchClinics = useCallback(async () => {
    try {
      const userStr = await SecureStore.getItemAsync('user');
      if (!userStr) { setLoading(false); return; }

      const user = JSON.parse(userStr);
      if (user.userType !== 'PHYSICIAN') { setLoading(false); return; }

      const res = await api.get('/clinics/mine');
      setClinics(res.data);

      if (res.data.length > 0) {
        const saved = await SecureStore.getItemAsync('activeClinicId');
        const isValid = res.data.some(c => c.id === saved);
        if (!saved || !isValid) {
          const firstId = res.data[0].id;
          setActiveClinicId(firstId);
          await SecureStore.setItemAsync('activeClinicId', firstId);
        } else {
          setActiveClinicId(saved);
        }
      }
    } catch (e) {
      // Silently fail
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchClinics(); }, [fetchClinics]);

  const switchClinic = async (clinicId) => {
    setActiveClinicId(clinicId);
    await SecureStore.setItemAsync('activeClinicId', clinicId);
  };

  const activeClinic = clinics.find(c => c.id === activeClinicId) || null;

  return (
    <ClinicContext.Provider value={{
      clinics,
      activeClinicId,
      activeClinic,
      switchClinic,
      refreshClinics: fetchClinics,
      loading,
    }}>
      {children}
    </ClinicContext.Provider>
  );
}

export default ClinicContext;
