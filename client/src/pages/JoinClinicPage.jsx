/**
 * JoinClinicPage
 * 
 * Staff members enter a 4-digit PIN to join a clinic instantly.
 * Also handles QR code links: /join-clinic?clinic=<id>
 */

import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Building2, CheckCircle2, AlertCircle, ArrowRight, Key } from 'lucide-react';
import api from '../services/api';

const JoinClinicPage = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const clinicIdFromQR = searchParams.get('clinic');
    const pinFromQR = searchParams.get('pin');

    const [pin, setPin] = useState(['', '', '', '']);
    const [joining, setJoining] = useState(false);
    const [autoJoining, setAutoJoining] = useState(false);
    const [result, setResult] = useState(null); // { success, message, clinicName, role }
    const [error, setError] = useState('');
    const inputRefs = useRef([]);

    const isLoggedIn = !!localStorage.getItem('token');

    // Auto-join from QR scan (PIN embedded in URL)
    useEffect(() => {
        if (pinFromQR && /^\d{4}$/.test(pinFromQR) && isLoggedIn && !autoJoining && !result) {
            setAutoJoining(true);
            setPin(pinFromQR.split(''));
            handleJoin(pinFromQR);
        }
    }, [pinFromQR, isLoggedIn]);

    // Auto-focus first input on mount (only for manual entry)
    useEffect(() => {
        if (!pinFromQR && inputRefs.current[0]) inputRefs.current[0].focus();
    }, []);

    const handleDigitChange = (index, value) => {
        if (!/^\d?$/.test(value)) return; // only digits
        const newPin = [...pin];
        newPin[index] = value;
        setPin(newPin);
        setError('');

        // Auto-advance to next input
        if (value && index < 3) {
            inputRefs.current[index + 1]?.focus();
        }

        // Auto-submit when all 4 digits entered
        if (value && index === 3 && newPin.every(d => d)) {
            handleJoin(newPin.join(''));
        }
    };

    const handleKeyDown = (index, e) => {
        if (e.key === 'Backspace' && !pin[index] && index > 0) {
            inputRefs.current[index - 1]?.focus();
        }
    };

    const handlePaste = (e) => {
        const pasted = e.clipboardData.getData('text').trim();
        if (/^\d{4}$/.test(pasted)) {
            e.preventDefault();
            const digits = pasted.split('');
            setPin(digits);
            inputRefs.current[3]?.focus();
            handleJoin(pasted);
        }
    };

    const handleJoin = async (pinCode) => {
        if (!pinCode || pinCode.length !== 4) return;
        setJoining(true);
        setError('');
        try {
            const res = await api.post('/clinics/join-by-pin', { pin: pinCode });
            setResult({
                success: true,
                message: res.data.message,
                clinicName: res.data.clinicName,
                role: res.data.role,
                alreadyMember: res.data.alreadyMember
            });
            // Redirect to dashboard after success
            setTimeout(() => navigate('/'), 3000);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to join clinic');
            setPin(['', '', '', '']);
            setTimeout(() => inputRefs.current[0]?.focus(), 100);
        } finally {
            setJoining(false);
        }
    };

    if (!isLoggedIn) {
        return (
            <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-page)', padding: '2rem' }}>
                <div style={{ width: '100%', maxWidth: '420px', backgroundColor: 'var(--bg-surface)', borderRadius: '16px', border: '1px solid var(--border)', padding: '2.5rem 2rem', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)' }}>
                    <AlertCircle size={48} color="#f59e0b" style={{ marginBottom: '1rem' }} />
                    <h2 style={{ margin: '0 0 0.5rem', color: 'var(--text-primary)', fontSize: '1.2rem' }}>Login Required</h2>
                    <p style={{ color: 'var(--text-dim)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>Please log in or create an account to join a clinic.</p>
                    <button onClick={() => navigate('/login?redirect=/join-clinic' + (clinicIdFromQR ? `?clinic=${clinicIdFromQR}` : ''))} style={{
                        padding: '12px 24px', borderRadius: '10px', border: 'none',
                        background: 'linear-gradient(135deg, #E0AA3E, #F5C451)',
                        color: '#000', fontWeight: '700', fontSize: '0.95rem', cursor: 'pointer'
                    }}>
                        Go to Login <ArrowRight size={16} style={{ verticalAlign: 'middle', marginLeft: 4 }} />
                    </button>
                </div>
            </div>
        );
    }

    // Success state
    if (result?.success) {
        return (
            <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-page)', padding: '2rem' }}>
                <div style={{ width: '100%', maxWidth: '420px', backgroundColor: 'var(--bg-surface)', borderRadius: '16px', border: '1px solid var(--border)', padding: '2.5rem 2rem', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)' }}>
                    <CheckCircle2 size={56} color="#22c55e" style={{ marginBottom: '1rem' }} />
                    <h2 style={{ margin: '0 0 0.5rem', color: 'var(--text-primary)', fontSize: '1.3rem', fontWeight: '700' }}>
                        {result.alreadyMember ? 'Already a Member' : 'Welcome to the Team!'}
                    </h2>
                    <p style={{ margin: '0 0 0.5rem', fontSize: '0.95rem', color: '#22c55e', fontWeight: 600 }}>
                        {result.clinicName}
                    </p>
                    {result.role && (
                        <p style={{ margin: '0 0 1rem', fontSize: '0.82rem', color: 'var(--text-dim)' }}>
                            Role: <strong style={{ color: 'var(--text-primary)' }}>{result.role}</strong>
                        </p>
                    )}
                    <p style={{ margin: '0 0 1.5rem', fontSize: '0.78rem', color: 'var(--text-dim)' }}>
                        Switch to Clinic mode in your sidebar to access your dashboard. Redirecting...
                    </p>
                    <div style={{ width: '32px', height: '32px', border: '3px solid #22c55e30', borderTopColor: '#22c55e', borderRadius: '50%', margin: '0 auto', animation: 'spin 0.8s linear infinite' }} />
                    <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
                </div>
            </div>
        );
    }

    return (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-page)', padding: '2rem' }}>
            <div style={{ width: '100%', maxWidth: '420px', backgroundColor: 'var(--bg-surface)', borderRadius: '16px', border: '1px solid var(--border)', overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)' }}>
                {/* Header */}
                <div style={{ padding: '2rem', textAlign: 'center', borderBottom: '1px solid var(--border)' }}>
                    <div style={{
                        width: '64px', height: '64px', margin: '0 auto 1rem',
                        background: 'linear-gradient(135deg, #E0AA3E, #F5C451)',
                        borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                        <Building2 size={28} color="#000" />
                    </div>
                    <h1 style={{ margin: '0 0 4px', fontSize: '1.4rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                        {autoJoining ? 'Connecting...' : 'Join a Clinic'}
                    </h1>
                    <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-dim)' }}>
                        {autoJoining ? 'Joining clinic via QR code' : 'Enter the 4-digit PIN from your physician'}
                    </p>
                </div>

                {/* PIN Entry */}
                <div style={{ padding: '2rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', marginBottom: '20px' }}>
                        {pin.map((digit, i) => (
                            <input
                                key={i}
                                ref={el => inputRefs.current[i] = el}
                                type="text"
                                inputMode="numeric"
                                maxLength={1}
                                value={digit}
                                onChange={e => handleDigitChange(i, e.target.value)}
                                onKeyDown={e => handleKeyDown(i, e)}
                                onPaste={i === 0 ? handlePaste : undefined}
                                disabled={joining}
                                style={{
                                    width: '60px', height: '72px', textAlign: 'center',
                                    fontSize: '2rem', fontWeight: '800', fontFamily: 'monospace',
                                    borderRadius: '14px',
                                    border: `2px solid ${error ? 'rgba(239,68,68,0.5)' : digit ? 'rgba(224,170,62,0.4)' : 'var(--border)'}`,
                                    backgroundColor: digit ? 'rgba(224,170,62,0.06)' : 'var(--bg-page)',
                                    color: '#E0AA3E',
                                    outline: 'none',
                                    transition: 'all 200ms ease',
                                    caretColor: '#E0AA3E'
                                }}
                                onFocus={e => e.target.style.borderColor = '#E0AA3E'}
                                onBlur={e => { if (!digit) e.target.style.borderColor = 'var(--border)'; }}
                            />
                        ))}
                    </div>

                    {/* Error */}
                    {error && (
                        <div style={{
                            padding: '10px 14px', borderRadius: '8px',
                            backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)',
                            color: '#ef4444', fontSize: '0.82rem', marginBottom: '16px', textAlign: 'center'
                        }}>
                            {error}
                        </div>
                    )}

                    {/* Join button */}
                    <button
                        onClick={() => handleJoin(pin.join(''))}
                        disabled={joining || pin.some(d => !d)}
                        style={{
                            width: '100%', padding: '14px', borderRadius: '12px', border: 'none',
                            background: pin.every(d => d) ? 'linear-gradient(135deg, #E0AA3E, #F5C451)' : 'var(--border)',
                            color: pin.every(d => d) ? '#000' : 'var(--text-dim)',
                            fontWeight: '700', fontSize: '1rem',
                            cursor: pin.every(d => d) && !joining ? 'pointer' : 'default',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                            transition: 'all 200ms ease',
                            opacity: joining ? 0.7 : 1
                        }}
                    >
                        {joining ? (
                            <>
                                <div style={{ width: '16px', height: '16px', border: '2px solid rgba(0,0,0,0.3)', borderTopColor: '#000', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                                Joining...
                            </>
                        ) : (
                            <><Key size={18} /> Join Clinic</>
                        )}
                    </button>

                    <p style={{ textAlign: 'center', marginTop: '16px', fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                        Ask your physician to generate a staff PIN from their clinic settings.
                    </p>
                </div>
            </div>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
    );
};

export default JoinClinicPage;
