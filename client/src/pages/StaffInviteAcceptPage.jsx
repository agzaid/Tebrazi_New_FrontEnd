/**
 * StaffInviteAcceptPage
 *
 * Handles staff invitation links: /staff-invite/:token
 * - If user is already logged in: shows one-click "Join Clinic" button
 * - If not logged in: prompts to login/register first, then redirects back
 */

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Building2, UserCheck, Clock, AlertCircle, CheckCircle2, ArrowRight, Stethoscope } from 'lucide-react';
import api from '../services/api';

const ROLE_LABELS = {
    ASSISTANT:    { label: 'Clinical Assistant', color: '#3b82f6' },
    RECEPTIONIST: { label: 'Receptionist',       color: '#8b5cf6' },
    NURSE:        { label: 'Nurse',               color: '#ec4899' },
    ADMIN:        { label: 'Admin',               color: '#f59e0b' },
};

const StaffInviteAcceptPage = () => {
    const { token } = useParams();
    const navigate = useNavigate();

    const [invite, setInvite] = useState(null);
    const [status, setStatus] = useState('loading'); // loading | valid | expired | error | success
    const [accepting, setAccepting] = useState(false);
    const [error, setError] = useState('');

    const isLoggedIn = !!localStorage.getItem('token');

    useEffect(() => {
        const preview = async () => {
            try {
                const res = await api.get(`/clinics/invite/${token}`);
                setInvite(res.data);
                setStatus('valid');
            } catch (err) {
                const code = err.response?.status;
                if (code === 410 || code === 404) setStatus('expired');
                else setStatus('error');
            }
        };
        preview();
    }, [token]);

    const handleAccept = async () => {
        if (!isLoggedIn) {
            // Save token so we can redirect back after login OR signup
            localStorage.setItem('pending_staff_invite', token);
            navigate(`/login?redirect=/staff-invite/${token}`);
            return;
        }

        setAccepting(true);
        setError('');
        try {
            const res = await api.post(`/clinics/invite/${token}/accept`);
            setStatus('success');
            // Refresh contexts so sidebar picks up new clinic
            setTimeout(() => navigate('/'), 2500);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to accept invitation');
            setAccepting(false);
        }
    };

    const roleInfo = invite ? (ROLE_LABELS[invite.role] || { label: invite.role, color: '#6b7280' }) : null;

    const renderCard = (content) => (
        <div style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'var(--bg-page)',
            padding: '2rem'
        }}>
            <div style={{
                width: '100%',
                maxWidth: '460px',
                backgroundColor: 'var(--bg-surface)',
                borderRadius: '16px',
                border: '1px solid var(--border)',
                overflow: 'hidden',
                boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)'
            }}>
                {/* Header */}
                <div style={{ padding: '2rem', textAlign: 'center', borderBottom: '1px solid var(--border)' }}>
                    <div style={{
                        width: '64px', height: '64px', margin: '0 auto 1rem',
                        background: 'linear-gradient(135deg, #E0AA3E, #F5C451)',
                        borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                        <Building2 size={28} color="#000" />
                    </div>
                    <h1 style={{ margin: '0 0 4px', fontSize: '1.5rem', fontWeight: '700', color: 'var(--text-primary)' }}>Tebrazi</h1>
                    <p style={{ margin: 0, fontSize: '12px', fontWeight: '600', color: '#E0AA3E', textTransform: 'uppercase', letterSpacing: '1px' }}>
                        
                    </p>
                </div>
                {content}
            </div>
        </div>
    );

    // Loading
    if (status === 'loading') return renderCard(
        <div style={{ padding: '3rem', textAlign: 'center' }}>
            <div style={{ width: '32px', height: '32px', border: '3px solid var(--border)', borderTopColor: '#3b82f6', borderRadius: '50%', margin: '0 auto 1rem', animation: 'spin 0.8s linear infinite' }} />
            <p style={{ color: 'var(--text-dim)', margin: 0 }}>Loading invitation...</p>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
    );

    // Expired / Error
    if (status === 'expired' || status === 'error') return renderCard(
        <div style={{ padding: '2.5rem 2rem', textAlign: 'center' }}>
            <AlertCircle size={48} color="#ef4444" style={{ marginBottom: '1rem' }} />
            <h2 style={{ margin: '0 0 0.75rem', fontSize: '1.2rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                {status === 'expired' ? 'Invitation Expired or Used' : 'Invalid Invitation'}
            </h2>
            <p style={{ margin: '0 0 1.5rem', fontSize: '0.85rem', color: 'var(--text-dim)', lineHeight: 1.6 }}>
                {status === 'expired'
                    ? 'This invitation link has expired or has already been used. Please ask your physician to send a new invitation.'
                    : 'This invitation link is invalid. Please check the link or contact support.'}
            </p>
            <Link to="/login" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '12px 24px', borderRadius: '8px', backgroundColor: '#3b82f6', color: '#fff', textDecoration: 'none', fontWeight: '600', fontSize: '0.9rem' }}>
                Go to Login <ArrowRight size={16} />
            </Link>
        </div>
    );

    // Accepted successfully
    if (status === 'success') return renderCard(
        <div style={{ padding: '2.5rem 2rem', textAlign: 'center' }}>
            <CheckCircle2 size={52} color="#22c55e" style={{ marginBottom: '1rem' }} />
            <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.3rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                Welcome to the team!
            </h2>
            <p style={{ margin: '0 0 0.5rem', fontSize: '0.9rem', color: '#22c55e', fontWeight: 600 }}>
                You've joined {invite?.clinicName}
            </p>
            <p style={{ margin: '0 0 1.5rem', fontSize: '0.82rem', color: 'var(--text-dim)' }}>
                Switch to Clinic mode in your sidebar to access your dashboard. Redirecting...
            </p>
            <div style={{ width: '32px', height: '32px', border: '3px solid #22c55e30', borderTopColor: '#22c55e', borderRadius: '50%', margin: '0 auto', animation: 'spin 0.8s linear infinite' }} />
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
    );

    // Valid — show join card
    const expiresIn = invite ? Math.ceil((new Date(invite.expiresAt) - new Date()) / (1000 * 60 * 60 * 24)) : 0;

    return renderCard(
        <>
            {/* Invite Banner */}
            <div style={{ padding: '1.25rem 2rem', background: `${roleInfo?.color}08`, borderBottom: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: `${roleInfo?.color}20`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Stethoscope size={18} color={roleInfo?.color} />
                    </div>
                    <div>
                        <div style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                            {invite?.physicianName} is inviting you
                        </div>
                        <div style={{ fontSize: '0.72rem', color: roleInfo?.color, fontWeight: 600, marginTop: '1px' }}>
                            {roleInfo?.label} at {invite?.clinicName}
                        </div>
                    </div>
                </div>
            </div>

            <div style={{ padding: '2rem' }}>
                {/* Clinic details */}
                <div style={{ background: 'var(--bg-primary)', borderRadius: '10px', padding: '14px 16px', marginBottom: '20px', border: '1px solid var(--border)' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                        {[
                            { label: 'Clinic', value: invite?.clinicName },
                            { label: 'Specialty', value: invite?.specialty || 'General' },
                            { label: 'Your Role', value: roleInfo?.label },
                            { label: 'Expires in', value: `${expiresIn} day${expiresIn !== 1 ? 's' : ''}` },
                        ].map(({ label, value }) => (
                            <div key={label}>
                                <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700, marginBottom: '2px' }}>{label}</div>
                                <div style={{ fontSize: '0.82rem', color: 'var(--text-primary)', fontWeight: 600 }}>{value}</div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Email context */}
                <p style={{ fontSize: '0.78rem', color: 'var(--text-dim)', marginBottom: '20px', textAlign: 'center' }}>
                    This invitation was sent to <strong style={{ color: 'var(--text-primary)' }}>{invite?.email}</strong>.
                    {!isLoggedIn && ' Please log in with this email to accept.'}
                </p>

                {error && (
                    <div style={{ background: '#ef444415', border: '1px solid #ef444430', borderRadius: '8px', padding: '10px 14px', color: '#ef4444', fontSize: '0.8rem', marginBottom: '16px' }}>
                        {error}
                    </div>
                )}

                {/* CTA */}
                <button
                    onClick={handleAccept}
                    disabled={accepting}
                    style={{
                        width: '100%', padding: '14px', borderRadius: '10px', border: 'none',
                        background: accepting ? `${roleInfo?.color}80` : roleInfo?.color,
                        color: '#fff', fontWeight: '700', fontSize: '1rem',
                        cursor: accepting ? 'wait' : 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                        transition: 'opacity 150ms'
                    }}
                >
                    {accepting ? (
                        <><div style={{ width: '16px', height: '16px', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} /> Joining...</>
                    ) : (
                        <><UserCheck size={18} /> {isLoggedIn ? 'Accept & Join Clinic' : 'Log in to Accept'}</>
                    )}
                </button>

                <div style={{ textAlign: 'center', marginTop: '14px' }}>
                    <Link to="/login" style={{ fontSize: '0.78rem', color: 'var(--text-dim)', textDecoration: 'none' }}>
                        Already have an account? <span style={{ color: '#3b82f6', fontWeight: 600 }}>Sign in</span>
                    </Link>
                </div>
            </div>

            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </>
    );
};

export default StaffInviteAcceptPage;
