/**
 * UserContextProvider
 * 
 * Manages the user's active "context" (personal health vs. clinic/assistant mode).
 * Fetches available contexts from /api/clinics/my-context on login.
 * Stores active context in localStorage for persistence.
 * 
 * Usage:
 *   const { activeContext, contexts, switchContext, isClinicMode, isPersonalMode, permissions } = useUserContext();
 */

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import api from '../services/api';

const UserContextCtx = createContext(null);

// Default personal context (always available)
const PERSONAL_CONTEXT = {
    mode: 'personal',
    label: 'Personal Health',
    icon: '🏠',
};

export const UserContextProvider = ({ children }) => {
    const [contexts, setContexts] = useState([PERSONAL_CONTEXT]);
    const [activeContext, setActiveContext] = useState(() => {
        try {
            const saved = localStorage.getItem('tebrazi_active_context');
            return saved ? JSON.parse(saved) : PERSONAL_CONTEXT;
        } catch {
            return PERSONAL_CONTEXT;
        }
    });
    const [loading, setLoading] = useState(false);
    const [hasClinicAccess, setHasClinicAccess] = useState(false);

    // Fetch available contexts from server
    const fetchContexts = useCallback(async () => {
        const token = localStorage.getItem('token');
        if (!token) return;

        setLoading(true);
        try {
            const res = await api.get('/clinics/my-context');
            const data = res.data;
            setContexts(data.contexts || [PERSONAL_CONTEXT]);
            setHasClinicAccess(data.hasClinicAccess || false);

            // Validate saved context is still valid
            const saved = localStorage.getItem('tebrazi_active_context');
            if (saved) {
                try {
                    const savedCtx = JSON.parse(saved);
                    const stillValid = data.contexts?.some(
                        c => c.mode === savedCtx.mode && c.clinicId === savedCtx.clinicId
                    );
                    if (!stillValid) {
                        // Fall back to first physician context or personal
                        const physicianCtx = data.contexts?.find(c => c.mode === 'physician');
                        const fallback = physicianCtx || PERSONAL_CONTEXT;
                        setActiveContext(fallback);
                        localStorage.setItem('tebrazi_active_context', JSON.stringify(fallback));
                    }
                } catch {
                    setActiveContext(PERSONAL_CONTEXT);
                }
            } else {
                // No saved context — auto-select physician mode for physicians
                const physicianCtx = data.contexts?.find(c => c.mode === 'physician');
                if (physicianCtx) {
                    setActiveContext(physicianCtx);
                    localStorage.setItem('tebrazi_active_context', JSON.stringify(physicianCtx));
                }
            }
        } catch (err) {
            console.warn('[UserContext] Could not fetch contexts:', err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    // Fetch on mount / when token changes
    useEffect(() => {
        fetchContexts();
    }, [fetchContexts]);

    // Switch context
    const switchContext = useCallback((ctx) => {
        setActiveContext(ctx);
        localStorage.setItem('tebrazi_active_context', JSON.stringify(ctx));
        // Set X-Clinic-Id header for all future API calls
        if (ctx.clinicId) {
            api.defaults.headers.common['X-Clinic-Id'] = ctx.clinicId;
        } else {
            delete api.defaults.headers.common['X-Clinic-Id'];
        }
    }, []);

    // Reset to personal (e.g., on logout)
    const resetContext = useCallback(() => {
        setActiveContext(PERSONAL_CONTEXT);
        setContexts([PERSONAL_CONTEXT]);
        setHasClinicAccess(false);
        localStorage.removeItem('tebrazi_active_context');
        delete api.defaults.headers.common['X-Clinic-Id'];
    }, []);

    // Apply saved clinic ID header on load
    useEffect(() => {
        if (activeContext?.clinicId) {
            api.defaults.headers.common['X-Clinic-Id'] = activeContext.clinicId;
        }
    }, [activeContext]);

    const value = useMemo(() => ({
        // State
        contexts,
        activeContext,
        loading,
        hasClinicAccess,

        // Computed
        isPersonalMode: activeContext.mode === 'personal',
        isPhysicianMode: activeContext.mode === 'physician',
        isClinicMode: activeContext.mode === 'clinic',  // assistant/staff in clinic
        isStaffMode: activeContext.mode === 'clinic' || activeContext.mode === 'physician',
        permissions: activeContext.permissions || {},
        activeClinicId: activeContext.clinicId || null,
        staffRole: activeContext.role || null,

        // Actions
        switchContext,
        resetContext,
        refreshContexts: fetchContexts,
    }), [contexts, activeContext, loading, hasClinicAccess, switchContext, resetContext, fetchContexts]);

    return (
        <UserContextCtx.Provider value={value}>
            {children}
        </UserContextCtx.Provider>
    );
};

export const useUserContext = () => {
    const ctx = useContext(UserContextCtx);
    if (!ctx) throw new Error('useUserContext must be used within UserContextProvider');
    return ctx;
};

export default UserContextProvider;
