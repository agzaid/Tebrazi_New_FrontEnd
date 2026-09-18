import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Lock, Eye, EyeOff, ArrowRight, CheckCircle, AlertTriangle, Shield } from 'lucide-react';
import { validateResetToken, resetPassword } from '../services/organizationService';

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

const ResetPasswordPage = () => {
    const { token } = useParams();
    const navigate = useNavigate();

    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);

    // Token validation state
    const [validating, setValidating] = useState(true);
    const [tokenValid, setTokenValid] = useState(false);
    const [tokenError, setTokenError] = useState('');
    const [maskedEmail, setMaskedEmail] = useState('');

    // Password strength indicators
    const checks = {
        length: password.length >= 8,
        uppercase: /[A-Z]/.test(password),
        lowercase: /[a-z]/.test(password),
        number: /[0-9]/.test(password)
    };
    const allValid = Object.values(checks).every(Boolean);

    // Validate token on mount
    useEffect(() => {
        const validate = async () => {
            if (!token) {
                setTokenError('No reset token provided');
                setValidating(false);
                return;
            }
            try {
                const result = await validateResetToken(token);
                if (result.valid) {
                    setTokenValid(true);
                    setMaskedEmail(result.email || '');
                } else {
                    setTokenError(result.error || 'Invalid reset link');
                }
            } catch (err) {
                const msg = err.response?.data?.error || 'Invalid or expired reset link';
                setTokenError(msg);
            } finally {
                setValidating(false);
            }
        };
        validate();
    }, [token]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        // Validate all password requirements
        if (!allValid) {
            setError('Please meet all password requirements');
            return;
        }

        // Confirm match
        if (password !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }

        setLoading(true);
        try {
            await resetPassword(token, password);
            setSuccess(true);
            // Auto-redirect after 3 seconds
            setTimeout(() => navigate('/login', { state: { passwordReset: true } }), 3000);
        } catch (err) {
            const msg = err.response?.data?.error || 'Failed to reset password. Please try again.';
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    // ── Loading state ──
    if (validating) {
        return (
            <div style={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'linear-gradient(135deg, #0A0A0A 0%, #141414 50%, #0D0D0D 100%)',
                fontFamily: "'Inter', 'Segoe UI', Arial, sans-serif"
            }}>
                <div style={{ textAlign: 'center', color: 'rgba(255,255,255,0.5)' }}>
                    <div style={{
                        width: '32px',
                        height: '32px',
                        border: '3px solid rgba(224, 170, 62, 0.2)',
                        borderTopColor: '#E0AA3E',
                        borderRadius: '50%',
                        animation: 'spin 0.8s linear infinite',
                        margin: '0 auto 1rem'
                    }} />
                    <p>Validating reset link...</p>
                    <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
                </div>
            </div>
        );
    }

    // ── Invalid token state ──
    if (!tokenValid) {
        return (
            <div style={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'linear-gradient(135deg, #0A0A0A 0%, #141414 50%, #0D0D0D 100%)',
                fontFamily: "'Inter', 'Segoe UI', Arial, sans-serif",
                padding: '2rem'
            }}>
                <div style={{
                    width: '100%',
                    maxWidth: '440px',
                    backgroundColor: 'rgba(20, 20, 20, 0.95)',
                    border: '1px solid rgba(224, 170, 62, 0.15)',
                    borderRadius: '16px',
                    padding: '40px',
                    textAlign: 'center',
                    boxShadow: '0 32px 64px rgba(0, 0, 0, 0.5)'
                }}>
                    <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '56px',
                        height: '56px',
                        borderRadius: '50%',
                        background: 'rgba(220, 38, 38, 0.1)',
                        border: '2px solid rgba(220, 38, 38, 0.2)',
                        marginBottom: '1rem'
                    }}>
                        <AlertTriangle size={24} color="#ef4444" />
                    </div>
                    <h1 style={{ margin: '0 0 0.5rem', fontSize: '1.5rem', fontWeight: '700', color: '#F2F3EC' }}>
                        Invalid Reset Link
                    </h1>
                    <p style={{ margin: '0 0 1.5rem', fontSize: '0.9rem', color: 'rgba(255,255,255,0.5)', lineHeight: '1.5' }}>
                        {tokenError}
                    </p>
                    <Link
                        to="/forgot-password"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '12px 24px',
                            borderRadius: '10px',
                            background: 'linear-gradient(135deg, #E0AA3E 0%, #F4C34B 100%)',
                            color: '#0A0A0A',
                            fontSize: '0.95rem',
                            fontWeight: '600',
                            textDecoration: 'none'
                        }}
                    >
                        Request New Link <ArrowRight size={16} />
                    </Link>
                    <div style={{ marginTop: '1rem' }}>
                        <Link to="/login" style={{ color: '#E0AA3E', fontSize: '0.85rem', textDecoration: 'none' }}>
                            ← Back to Login
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    // ── Main form / success ──
    return (
        <div style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'linear-gradient(135deg, #0A0A0A 0%, #141414 50%, #0D0D0D 100%)',
            fontFamily: "'Inter', 'Segoe UI', Arial, sans-serif",
            padding: '2rem'
        }}>
            <div style={{
                width: '100%',
                maxWidth: '440px',
                backgroundColor: 'rgba(20, 20, 20, 0.95)',
                border: '1px solid rgba(224, 170, 62, 0.15)',
                borderRadius: '16px',
                padding: '40px',
                boxShadow: '0 32px 64px rgba(0, 0, 0, 0.5)'
            }}>
                {/* Header */}
                <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
                    <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '56px',
                        height: '56px',
                        borderRadius: '50%',
                        background: success ? 'rgba(34, 197, 94, 0.1)' : 'rgba(224, 170, 62, 0.1)',
                        border: `2px solid ${success ? 'rgba(34, 197, 94, 0.2)' : 'rgba(224, 170, 62, 0.2)'}`,
                        marginBottom: '1rem'
                    }}>
                        {success
                            ? <CheckCircle size={24} color="#22c55e" />
                            : <Shield size={24} color="#E0AA3E" />
                        }
                    </div>
                    <h1 style={{ margin: '0 0 0.5rem', fontSize: '1.5rem', fontWeight: '700', color: '#F2F3EC' }}>
                        {success ? 'Password Reset!' : 'Set New Password'}
                    </h1>
                    <p style={{ margin: 0, fontSize: '0.9rem', color: 'rgba(255,255,255,0.5)', lineHeight: '1.5' }}>
                        {success
                            ? 'Your password has been updated. Redirecting to login...'
                            : maskedEmail
                                ? `Resetting password for ${maskedEmail}`
                                : 'Enter your new password below.'
                        }
                    </p>
                </div>

                {success ? (
                    /* Success State */
                    <div>
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '12px',
                            padding: '16px',
                            backgroundColor: 'rgba(34, 197, 94, 0.08)',
                            border: '1px solid rgba(34, 197, 94, 0.2)',
                            borderRadius: '10px',
                            marginBottom: '1.5rem'
                        }}>
                            <CheckCircle size={20} color="#22c55e" style={{ flexShrink: 0 }} />
                            <p style={{ margin: 0, fontSize: '0.85rem', color: 'rgba(255,255,255,0.7)', lineHeight: '1.5' }}>
                                You can now log in with your new password.
                            </p>
                        </div>
                        <Link
                            to="/login"
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '8px',
                                width: '100%',
                                padding: '12px',
                                borderRadius: '10px',
                                background: 'linear-gradient(135deg, #E0AA3E 0%, #F4C34B 100%)',
                                color: '#0A0A0A',
                                fontSize: '0.95rem',
                                fontWeight: '600',
                                textDecoration: 'none',
                                boxSizing: 'border-box'
                            }}
                        >
                            Go to Login <ArrowRight size={16} />
                        </Link>
                    </div>
                ) : (
                    /* Form */
                    <form onSubmit={handleSubmit}>
                        {error && (
                            <div style={{
                                backgroundColor: 'rgba(220, 38, 38, 0.1)',
                                border: '1px solid rgba(220, 38, 38, 0.3)',
                                color: '#fca5a5',
                                padding: '12px 16px',
                                borderRadius: '8px',
                                fontSize: '0.85rem',
                                marginBottom: '1rem'
                            }}>
                                {error}
                            </div>
                        )}

                        {/* New Password */}
                        <div style={{ marginBottom: '1rem' }}>
                            <label style={labelStyle}>New Password</label>
                            <div style={{ position: 'relative' }}>
                                <Lock size={18} color="var(--text-muted)" style={iconStyle} />
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="Enter new password"
                                    style={{ ...inputStyle, paddingRight: '44px' }}
                                    required
                                    autoFocus
                                    autoComplete="new-password"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    style={{
                                        position: 'absolute',
                                        right: '12px',
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        background: 'none',
                                        border: 'none',
                                        cursor: 'pointer',
                                        padding: '4px',
                                        display: 'flex'
                                    }}
                                >
                                    {showPassword
                                        ? <EyeOff size={16} color="var(--text-muted)" />
                                        : <Eye size={16} color="var(--text-muted)" />
                                    }
                                </button>
                            </div>
                        </div>

                        {/* Password Requirements */}
                        {password.length > 0 && (
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr 1fr',
                                gap: '6px',
                                marginBottom: '1rem',
                                padding: '12px 16px',
                                backgroundColor: 'rgba(224, 170, 62, 0.04)',
                                border: '1px solid rgba(224, 170, 62, 0.08)',
                                borderRadius: '8px'
                            }}>
                                {[
                                    { key: 'length', label: '8+ characters' },
                                    { key: 'uppercase', label: 'Uppercase' },
                                    { key: 'lowercase', label: 'Lowercase' },
                                    { key: 'number', label: 'Number' }
                                ].map(({ key, label }) => (
                                    <div key={key} style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        fontSize: '0.75rem',
                                        color: checks[key] ? '#22c55e' : 'rgba(255,255,255,0.4)'
                                    }}>
                                        <span style={{ fontSize: '0.7rem' }}>{checks[key] ? '✓' : '○'}</span>
                                        {label}
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Confirm Password */}
                        <div style={{ marginBottom: '1.5rem' }}>
                            <label style={labelStyle}>Confirm Password</label>
                            <div style={{ position: 'relative' }}>
                                <Lock size={18} color="var(--text-muted)" style={iconStyle} />
                                <input
                                    type={showConfirm ? 'text' : 'password'}
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="Confirm new password"
                                    style={{
                                        ...inputStyle,
                                        paddingRight: '44px',
                                        borderColor: confirmPassword && confirmPassword !== password
                                            ? 'rgba(220, 38, 38, 0.5)'
                                            : confirmPassword && confirmPassword === password
                                                ? 'rgba(34, 197, 94, 0.5)'
                                                : undefined
                                    }}
                                    required
                                    autoComplete="new-password"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowConfirm(!showConfirm)}
                                    style={{
                                        position: 'absolute',
                                        right: '12px',
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        background: 'none',
                                        border: 'none',
                                        cursor: 'pointer',
                                        padding: '4px',
                                        display: 'flex'
                                    }}
                                >
                                    {showConfirm
                                        ? <EyeOff size={16} color="var(--text-muted)" />
                                        : <Eye size={16} color="var(--text-muted)" />
                                    }
                                </button>
                            </div>
                            {confirmPassword && confirmPassword !== password && (
                                <p style={{ margin: '6px 0 0', fontSize: '0.75rem', color: '#ef4444' }}>
                                    Passwords do not match
                                </p>
                            )}
                        </div>

                        {/* Submit */}
                        <button
                            type="submit"
                            disabled={loading || !allValid || password !== confirmPassword}
                            style={{
                                width: '100%',
                                padding: '12px',
                                borderRadius: '10px',
                                border: 'none',
                                background: (loading || !allValid || password !== confirmPassword)
                                    ? 'rgba(224, 170, 62, 0.3)'
                                    : 'linear-gradient(135deg, #E0AA3E 0%, #F4C34B 100%)',
                                color: '#0A0A0A',
                                fontSize: '0.95rem',
                                fontWeight: '600',
                                cursor: (loading || !allValid || password !== confirmPassword) ? 'not-allowed' : 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '8px',
                                transition: 'opacity 150ms',
                                marginBottom: '1rem'
                            }}
                        >
                            {loading ? 'Resetting...' : 'Reset Password'}
                            {!loading && <ArrowRight size={16} />}
                        </button>

                        <div style={{ textAlign: 'center' }}>
                            <Link to="/login" style={{ color: '#E0AA3E', fontSize: '0.85rem', textDecoration: 'none' }}>
                                ← Back to Login
                            </Link>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
};

export default ResetPasswordPage;
