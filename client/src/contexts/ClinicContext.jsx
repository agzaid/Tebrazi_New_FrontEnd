import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import api from '../services/api';

const ClinicContext = createContext(null);

export const useClinic = () => {
    const context = useContext(ClinicContext);
    if (!context) {
        throw new Error('useClinic must be used within a ClinicProvider');
    }
    return context;
};

export const ClinicProvider = ({ children }) => {
    const [clinics, setClinics] = useState([]);
    const [activeClinicId, setActiveClinicId] = useState(() => {
        return localStorage.getItem('activeClinicId') || null;
    });
    const [loading, setLoading] = useState(true);

    const fetchClinics = useCallback(async () => {
        try {
            const userStr = localStorage.getItem('user');
            if (!userStr) { setLoading(false); return; }

            const user = JSON.parse(userStr);
            if (user.userType !== 'PHYSICIAN') { setLoading(false); return; }

            const res = await api.get('/clinics/mine');
            setClinics(res.data);

            // Auto-select first clinic if none selected or saved one is stale
            if (res.data.length > 0) {
                const saved = localStorage.getItem('activeClinicId');
                const isValid = res.data.some(c => c.id === saved);
                if (!saved || !isValid) {
                    setActiveClinicId(res.data[0].id);
                    localStorage.setItem('activeClinicId', res.data[0].id);
                }
            }
        } catch (err) {
            console.error('[ClinicContext] Failed to load clinics:', err);
            // Only show toast if user is logged in (avoid noise on public pages)
            if (localStorage.getItem('token')) {
                try {
                    const toast = (await import('../utils/toast')).default;
                    toast.error('Failed to load clinic data. Please refresh.');
                } catch {} // toast module might not be available
            }
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchClinics(); }, [fetchClinics]);

    const switchClinic = useCallback((clinicId) => {
        setActiveClinicId(clinicId);
        localStorage.setItem('activeClinicId', clinicId);
    }, []);

    const activeClinic = clinics.find(c => c.id === activeClinicId) || null;

    const contextValue = useMemo(() => ({
        clinics,
        activeClinicId,
        activeClinic,
        switchClinic,
        refreshClinics: fetchClinics,
        loading
    }), [clinics, activeClinicId, activeClinic, switchClinic, fetchClinics, loading]);

    return (
        <ClinicContext.Provider value={contextValue}>
            {children}
        </ClinicContext.Provider>
    );
};

export default ClinicContext;
