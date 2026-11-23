import React, { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import authService from '../services/authService';
import { User, Lock, ArrowRight, Phone, Stethoscope, Heart } from 'lucide-react';

const LoginScreen = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [loginAs, setLoginAs] = useState('PHYSICIAN');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const redirectTo = searchParams.get('redirect') || null;

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            await authService.login(username, password, null, loginAs);
            const user = authService.getCurrentUser();

            // Check for pending staff invite (set by StaffInviteAcceptPage)
            const pendingInvite = localStorage.getItem('pending_staff_invite');
            if (pendingInvite) {
                localStorage.removeItem('pending_staff_invite');
                navigate(`/staff-invite/${pendingInvite}`);
                return;
            }

            // Check for ?redirect query param (e.g. from staff invite flow)
            if (redirectTo) {
                navigate(redirectTo);
                return;
            }

            // Let the home page handle role-based routing
            navigate('/');
        } catch (err) {
            console.error('[LOGIN ERROR]', err?.response?.status, err?.response?.data, err?.message);
            const status = err?.response?.status;
            const serverMsg = err?.response?.data?.message;
            const errorCode = err?.response?.data?.error;

            if (!err?.response) {
                setError('Unable to connect to server. Please check your internet connection.');
            } else if (errorCode === 'WrongPortal') {
                setError(serverMsg || 'Please use the correct login portal for your account type.');
            } else if (status === 401) {
                setError('Invalid email/phone or password. Please try again.');
            } else if (status === 400) {
                setError(serverMsg || 'Please fill in all required fields.');
            } else if (status === 429) {
                setError('Too many login attempts. Please try again in 15 minutes.');
            } else {
                setError(serverMsg || 'Something went wrong. Please try again.');
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'var(--bg-page)',
            padding: '2rem'
        }}>
            {/* Login Card */}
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
                    {/* Logo */}
                    <img
                        src="/tebrazi-logo.png"
                        alt="Tebrazi"
                        style={{
                            width: '72px',
                            height: '72px',
                            margin: '0 auto 1.5rem auto',
                            borderRadius: '14px',
                            display: 'block'
                        }}
                    />

                    {/* App Title */}
                    <h1 style={{
                        margin: '0 0 0.5rem 0',
                        fontSize: '1.75rem',
                        fontWeight: '700',
                        color: 'var(--text-primary)'
                    }}>
                        Tebrazi
                    </h1>

                </div>

                {/* Form Section */}
                <div style={{
                    padding: '2rem'
                }}>
                    <h2 style={{
                        margin: '0 0 1.25rem 0',
                        fontSize: '1.25rem',
                        fontWeight: '600',
                        color: 'var(--text-primary)'
                    }}>
                        Welcome Back
                    </h2>

                    {/* Login As Toggle */}
                    <div style={{
                        display: 'flex',
                        gap: '8px',
                        marginBottom: '1.5rem',
                        padding: '4px',
                        borderRadius: '10px',
                        backgroundColor: 'var(--bg-input)',
                        border: '1px solid var(--border)'
                    }}>
                        {[{ key: 'PHYSICIAN', label: 'Doctor', Icon: Stethoscope, color: '#E0AA3E' },
                          { key: 'PATIENT', label: 'Personal Account', Icon: Heart, color: '#22c55e' }].map(({ key, label, Icon, color }) => (
                            <button
                                key={key}
                                type="button"
                                onClick={() => setLoginAs(key)}
                                style={{
                                    flex: 1,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '6px',
                                    padding: '10px 12px',
                                    borderRadius: '8px',
                                    border: 'none',
                                    cursor: 'pointer',
                                    fontSize: '0.85rem',
                                    fontWeight: loginAs === key ? '700' : '500',
                                    color: loginAs === key ? color : 'var(--text-muted)',
                                    backgroundColor: loginAs === key ? `${color}15` : 'transparent',
                                    boxShadow: loginAs === key ? `0 0 0 1px ${color}40` : 'none',
                                    transition: 'all 200ms ease'
                                }}
                            >
                                <Icon size={16} />
                                {label}
                            </button>
                        ))}
                    </div>

                    <form onSubmit={handleLogin}>
                        {/* Username Field */}
                        <div style={{ marginBottom: '1.25rem' }}>
                            <label style={{
                                display: 'block',
                                marginBottom: '0.5rem',
                                fontSize: '0.875rem',
                                fontWeight: '600',
                                color: 'var(--text-muted)'
                            }}>
                                Phone or Email
                            </label>
                            <div style={{ position: 'relative' }}>
                                <Phone
                                    size={18}
                                    color="var(--text-muted)"
                                    style={{
                                        position: 'absolute',
                                        left: '14px',
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        pointerEvents: 'none'
                                    }}
                                />
                                <input
                                    type="text"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    placeholder="Phone number or email"
                                    autoComplete="username"
                                    style={{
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
                                    }}
                                    onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                    onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                                    required
                                />
                            </div>
                        </div>

                        {/* Password Field */}
                        <div style={{ marginBottom: '1.25rem' }}>
                            <label style={{
                                display: 'block',
                                marginBottom: '0.5rem',
                                fontSize: '0.875rem',
                                fontWeight: '600',
                                color: 'var(--text-muted)'
                            }}>
                                Password
                            </label>
                            <div style={{ position: 'relative' }}>
                                <Lock
                                    size={18}
                                    color="var(--text-muted)"
                                    style={{
                                        position: 'absolute',
                                        left: '14px',
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        pointerEvents: 'none'
                                    }}
                                />
                                <input
                                    type="password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="Enter your password"
                                    autoComplete="current-password"
                                    style={{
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
                                    }}
                                    onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                    onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                                    required
                                />
                            </div>
                        </div>

                        {/* Forgot Password Link */}
                        <div style={{
                            display: 'flex',
                            justifyContent: 'flex-end',
                            marginBottom: '1.5rem'
                        }}>
                            <Link
                                to="/forgot-password"
                                style={{
                                    color: '#E0AA3E',
                                    fontSize: '0.85rem',
                                    textDecoration: 'none',
                                    fontWeight: '500',
                                    transition: 'color 150ms'
                                }}
                                onMouseEnter={(e) => e.target.style.color = '#F5C451'}
                                onMouseLeave={(e) => e.target.style.color = '#E0AA3E'}
                            >
                                Forgot password?
                            </Link>
                        </div>

                        {/* Error Message */}
                        {error && (
                            <div style={{
                                backgroundColor: 'rgba(220, 38, 38, 0.1)',
                                border: '1px solid rgba(220, 38, 38, 0.3)',
                                color: '#fca5a5',
                                padding: '12px 14px',
                                borderRadius: '8px',
                                marginBottom: '1.5rem',
                                fontSize: '0.9rem',
                                fontWeight: '500'
                            }}>
                                {error}
                            </div>
                        )}

                        {/* Login Button */}
                        <button
                            type="submit"
                            disabled={loading}
                            style={{
                                width: '100%',
                                padding: '14px 24px',
                                borderRadius: '8px',
                                border: 'none',
                                backgroundColor: loading ? '#ccaa44' : '#E0AA3E',
                                color: '#000000',
                                fontSize: '1rem',
                                fontWeight: '600',
                                cursor: loading ? 'not-allowed' : 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '8px',
                                transition: 'background-color 150ms cubic-bezier(0.4, 0, 0.2, 1)',
                                opacity: loading ? 0.7 : 1
                            }}
                            onMouseEnter={(e) => {
                                if (!loading) e.target.style.backgroundColor = '#F5C451';
                            }}
                            onMouseLeave={(e) => {
                                if (!loading) e.target.style.backgroundColor = '#E0AA3E';
                            }}
                        >
                            {loading ? (
                                <>
                                    <div className="spinner" style={{
                                        width: '16px',
                                        height: '16px',
                                        border: '2px solid rgba(0, 0, 0, 0.3)',
                                        borderTopColor: '#000000',
                                        borderRadius: '50%'
                                    }}></div>
                                    Logging in...
                                </>
                            ) : (
                                <>
                                    Log In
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
                    borderTop: '1px solid var(--border)'
                }}>
                    <p style={{
                        margin: '0 0 0.75rem 0',
                        fontSize: '0.875rem',
                        color: 'var(--text-muted)'
                    }}>
                        Don&apos;t have an account?{' '}
                        <Link
                            to="/signup"
                            style={{
                                color: '#E0AA3E',
                                textDecoration: 'none',
                                fontWeight: '600'
                            }}
                            onMouseEnter={(e) => e.target.style.color = '#F5C451'}
                            onMouseLeave={(e) => e.target.style.color = '#E0AA3E'}
                        >
                            Sign up
                        </Link>
                    </p>
                    <p style={{
                        margin: 0,
                        fontSize: '0.75rem',
                        color: 'var(--text-muted)',
                        opacity: 0.6
                    }}>
                        Version 1.0.0
                    </p>
                </div>
            </div>
        </div>
    );
};

export default LoginScreen;
