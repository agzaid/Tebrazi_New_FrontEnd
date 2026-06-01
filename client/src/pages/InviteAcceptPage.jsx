import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { validateInvite, acceptInvite } from '../services/organizationService';
import { User, Lock, Mail, Shield, ArrowRight, AlertCircle, CheckCircle2 } from 'lucide-react';

const inputStyle = {
    width: '100%',
    padding: '12px 14px 12px 44px',
    borderRadius: '8px',
    border: '1px solid var(--border)',
    backgroundColor: 'var(--bg-input)',
    color: 'var(--text-primary)',
    fontSize: '0.95rem',
    outline: 'none',
    boxSizing: 'border-box',
    transition: 'border-color 150ms cubic-bezier(0.4, 0, 0.2, 1)'
};

const labelStyle = {
    display: 'block',
    marginBottom: '0.5rem',
    fontSize: '0.875rem',
    fontWeight: '600',
    color: 'var(--text-muted)'
};

const iconStyle = {
    position: 'absolute',
    left: '14px',
    top: '50%',
    transform: 'translateY(-50%)',
    pointerEvents: 'none'
};

const roleLabels = {
    OWNER: 'Owner',
    ADMIN: 'Admin',
    MEMBER: 'Member',
    VIEWER: 'Viewer'
};

const InviteAcceptPage = () => {
    const { token } = useParams();
    const navigate = useNavigate();

    const [invite, setInvite] = useState(null); // { organizationName, role, email }
    const [status, setStatus] = useState('loading'); // loading | valid | expired | error
    const [form, setForm] = useState({ displayName: '', password: '', confirmPassword: '' });
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // Validate token on load
    useEffect(() => {
        const validateToken = async () => {
            try {
                const response = await validateInvite(token);
                setInvite(response.data);
                setStatus('valid');
            } catch (err) {
                const code = err.response?.status;
                if (code === 410 || code === 404) {
                    setStatus('expired');
                } else {
                    setStatus('error');
                }
            }
        };
        validateToken();
    }, [token]);

    const handleChange = (field) => (e) => {
        setForm(prev => ({ ...prev, [field]: e.target.value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (form.password !== form.confirmPassword) {
            setError('Passwords do not match.');
            return;
        }
        if (form.password.length < 6) {
            setError('Password must be at least 6 characters.');
            return;
        }

        setSubmitting(true);
        try {
            const response = await acceptInvite({
                token,
                displayName: form.displayName,
                password: form.password
            });

            if (response.data.token) {
                localStorage.setItem('token', response.data.token);
                localStorage.setItem('user', JSON.stringify(response.data.user));
                navigate('/');
            }
        } catch (err) {
            const msg = err.response?.data?.message || 'Failed to accept invitation. Please try again.';
            setError(msg);
        } finally {
            setSubmitting(false);
        }
    };

    // --- Render States ---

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
                maxWidth: '440px',
                backgroundColor: 'var(--bg-surface)',
                borderRadius: '12px',
                border: '1px solid var(--border)',
                overflow: 'hidden',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
            }}>
                {/* Header */}
                <div style={{
                    padding: '2.5rem 2rem 2rem 2rem',
                    textAlign: 'center',
                    borderBottom: '1px solid var(--border)'
                }}>
                    <div style={{
                        width: '64px',
                        height: '64px',
                        margin: '0 auto 1.5rem auto',
                        background: 'linear-gradient(135deg, #E0AA3E 0%, #F5C451 100%)',
                        borderRadius: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '28px',
                        fontWeight: '700',
                        color: '#000000',
                        letterSpacing: '1px'
                    }}>
                        ★
                    </div>
                    <h1 style={{
                        margin: '0 0 0.5rem 0',
                        fontSize: '1.75rem',
                        fontWeight: '700',
                        color: 'var(--text-primary)'
                    }}>
                        Tebrazi
                    </h1>

                </div>
                {content}
            </div>
        </div>
    );

    // Loading state
    if (status === 'loading') {
        return renderCard(
            <div style={{ padding: '3rem 2rem', textAlign: 'center' }}>
                <div style={{
                    width: '32px',
                    height: '32px',
                    border: '3px solid var(--border)',
                    borderTopColor: '#E0AA3E',
                    borderRadius: '50%',
                    margin: '0 auto 1rem',
                    animation: 'spin 1s linear infinite'
                }} />
                <p style={{ color: 'var(--text-muted)', margin: 0 }}>Validating invitation...</p>
                <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            </div>
        );
    }

    // Expired / Invalid
    if (status === 'expired' || status === 'error') {
        return renderCard(
            <div style={{ padding: '2.5rem 2rem', textAlign: 'center' }}>
                <AlertCircle size={48} color="#EF4444" style={{ marginBottom: '1rem' }} />
                <h2 style={{
                    margin: '0 0 0.75rem 0',
                    fontSize: '1.25rem',
                    fontWeight: '600',
                    color: 'var(--text-primary)'
                }}>
                    {status === 'expired' ? 'Invitation Expired' : 'Invalid Invitation'}
                </h2>
                <p style={{
                    margin: '0 0 1.5rem 0',
                    fontSize: '0.9rem',
                    color: 'var(--text-muted)',
                    lineHeight: '1.5'
                }}>
                    {status === 'expired'
                        ? 'This invitation link has expired. Please ask the organization admin to send a new invitation.'
                        : 'This invitation link is not valid. Please check the link or contact the organization admin.'}
                </p>
                <Link
                    to="/login"
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '12px 24px',
                        borderRadius: '8px',
                        backgroundColor: '#E0AA3E',
                        color: '#000000',
                        textDecoration: 'none',
                        fontWeight: '600',
                        fontSize: '0.95rem',
                        transition: 'background-color 150ms'
                    }}
                    onMouseEnter={(e) => e.target.style.backgroundColor = '#F5C451'}
                    onMouseLeave={(e) => e.target.style.backgroundColor = '#E0AA3E'}
                >
                    Go to Login
                    <ArrowRight size={18} />
                </Link>
            </div>
        );
    }

    // Valid invitation — show registration form
    return renderCard(
        <>
            {/* Invitation Info Banner */}
            <div style={{
                padding: '1rem 2rem',
                backgroundColor: 'rgba(224, 170, 62, 0.08)',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                gap: '12px'
            }}>
                <CheckCircle2 size={20} color="#E0AA3E" style={{ flexShrink: 0 }} />
                <div>
                    <div style={{
                        fontSize: '0.9rem',
                        fontWeight: '600',
                        color: 'var(--text-primary)',
                        marginBottom: '2px'
                    }}>
                        You&apos;re invited to join <span style={{ color: '#E0AA3E' }}>{invite?.organizationName}</span>
                    </div>
                    <div style={{
                        fontSize: '0.8rem',
                        color: 'var(--text-muted)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                    }}>
                        <Shield size={12} />
                        Role: {roleLabels[invite?.role] || invite?.role}
                    </div>
                </div>
            </div>

            {/* Registration Form */}
            <div style={{ padding: '2rem' }}>
                <h2 style={{
                    margin: '0 0 0.25rem 0',
                    fontSize: '1.25rem',
                    fontWeight: '600',
                    color: 'var(--text-primary)'
                }}>
                    Complete Registration
                </h2>
                <p style={{
                    margin: '0 0 1.5rem 0',
                    fontSize: '0.85rem',
                    color: 'var(--text-muted)'
                }}>
                    Create your account to join the team
                </p>

                <form onSubmit={handleSubmit}>
                    {/* Email (read-only from invitation) */}
                    <div style={{ marginBottom: '1rem' }}>
                        <label style={labelStyle}>Email Address</label>
                        <div style={{ position: 'relative' }}>
                            <Mail size={18} color="var(--text-muted)" style={iconStyle} />
                            <input
                                type="email"
                                value={invite?.email || ''}
                                disabled
                                style={{
                                    ...inputStyle,
                                    opacity: 0.6,
                                    cursor: 'not-allowed'
                                }}
                            />
                        </div>
                    </div>

                    {/* Full Name */}
                    <div style={{ marginBottom: '1rem' }}>
                        <label style={labelStyle}>Full Name</label>
                        <div style={{ position: 'relative' }}>
                            <User size={18} color="var(--text-muted)" style={iconStyle} />
                            <input
                                type="text"
                                value={form.displayName}
                                onChange={handleChange('displayName')}
                                placeholder="Enter your full name"
                                autoComplete="name"
                                style={inputStyle}
                                onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                                required
                            />
                        </div>
                    </div>

                    {/* Password */}
                    <div style={{ marginBottom: '1rem' }}>
                        <label style={labelStyle}>Password</label>
                        <div style={{ position: 'relative' }}>
                            <Lock size={18} color="var(--text-muted)" style={iconStyle} />
                            <input
                                type="password"
                                value={form.password}
                                onChange={handleChange('password')}
                                placeholder="Create a password (6+ characters)"
                                autoComplete="new-password"
                                style={inputStyle}
                                onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                                required
                            />
                        </div>
                    </div>

                    {/* Confirm Password */}
                    <div style={{ marginBottom: '1.25rem' }}>
                        <label style={labelStyle}>Confirm Password</label>
                        <div style={{ position: 'relative' }}>
                            <Lock size={18} color="var(--text-muted)" style={iconStyle} />
                            <input
                                type="password"
                                value={form.confirmPassword}
                                onChange={handleChange('confirmPassword')}
                                placeholder="Confirm your password"
                                autoComplete="new-password"
                                style={inputStyle}
                                onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                                required
                            />
                        </div>
                    </div>

                    {/* Error */}
                    {error && (
                        <div style={{
                            backgroundColor: 'rgba(220, 38, 38, 0.1)',
                            border: '1px solid rgba(220, 38, 38, 0.3)',
                            color: '#fca5a5',
                            padding: '12px 14px',
                            borderRadius: '8px',
                            marginBottom: '1.25rem',
                            fontSize: '0.9rem',
                            fontWeight: '500'
                        }}>
                            {error}
                        </div>
                    )}

                    {/* Submit */}
                    <button
                        type="submit"
                        disabled={submitting}
                        style={{
                            width: '100%',
                            padding: '14px 24px',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: submitting ? '#ccaa44' : '#E0AA3E',
                            color: '#000000',
                            fontSize: '1rem',
                            fontWeight: '600',
                            cursor: submitting ? 'not-allowed' : 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '8px',
                            transition: 'background-color 150ms cubic-bezier(0.4, 0, 0.2, 1)',
                            opacity: submitting ? 0.7 : 1
                        }}
                        onMouseEnter={(e) => {
                            if (!submitting) e.target.style.backgroundColor = '#F5C451';
                        }}
                        onMouseLeave={(e) => {
                            if (!submitting) e.target.style.backgroundColor = '#E0AA3E';
                        }}
                    >
                        {submitting ? (
                            <>
                                <div style={{
                                    width: '16px',
                                    height: '16px',
                                    border: '2px solid rgba(0, 0, 0, 0.3)',
                                    borderTopColor: '#000000',
                                    borderRadius: '50%',
                                    animation: 'spin 1s linear infinite'
                                }} />
                                Joining team...
                            </>
                        ) : (
                            <>
                                Join Team
                                <ArrowRight size={20} />
                            </>
                        )}
                    </button>
                </form>
            </div>

            {/* Footer */}
            <div style={{
                padding: '1.5rem 2rem',
                textAlign: 'center',
                fontSize: '0.875rem',
                color: 'var(--text-muted)',
                borderTop: '1px solid var(--border)'
            }}>
                Already have an account?{' '}
                <Link
                    to="/login"
                    style={{
                        color: '#E0AA3E',
                        textDecoration: 'none',
                        fontWeight: '600'
                    }}
                    onMouseEnter={(e) => e.target.style.color = '#F5C451'}
                    onMouseLeave={(e) => e.target.style.color = '#E0AA3E'}
                >
                    Sign in
                </Link>
            </div>

            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </>
    );
};

export default InviteAcceptPage;
