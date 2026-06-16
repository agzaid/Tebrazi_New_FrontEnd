import { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react';

const AuthContext = createContext(null);

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
    return ctx;
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(() => {
        try { return JSON.parse(localStorage.getItem('user')); }
        catch { return null; }
    });
    const [token, setToken] = useState(() => localStorage.getItem('token'));

    const login = useCallback((userData, authToken) => {
        localStorage.setItem('user', JSON.stringify(userData));
        localStorage.setItem('token', authToken);
        setUser(userData);
        setToken(authToken);
    }, []);

    const logout = useCallback(() => {
        localStorage.removeItem('user');
        localStorage.removeItem('token');
        localStorage.removeItem('activeClinicId');
        setUser(null);
        setToken(null);
    }, []);

    const updateUser = useCallback((updates) => {
        setUser(prev => {
            const updated = { ...prev, ...updates };
            localStorage.setItem('user', JSON.stringify(updated));
            return updated;
        });
    }, []);

    // Sync across tabs
    useEffect(() => {
        const handler = (e) => {
            if (e.key === 'user') {
                try { setUser(e.newValue ? JSON.parse(e.newValue) : null); }
                catch { setUser(null); }
            }
            if (e.key === 'token') setToken(e.newValue);
        };
        window.addEventListener('storage', handler);
        return () => window.removeEventListener('storage', handler);
    }, []);

    const contextValue = useMemo(() => ({
        user, token, login, logout, updateUser,
        isAuthenticated: !!user && !!token,
        isPhysician: user?.userType === 'PHYSICIAN',
        isPatient: user?.userType === 'PATIENT',
        isAdmin: user?.role === 'ADMIN',
        userId: user?.id
    }), [user, token, login, logout, updateUser]);

    return (
        <AuthContext.Provider value={contextValue}>
            {children}
        </AuthContext.Provider>
    );
}
