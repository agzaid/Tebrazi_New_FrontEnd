import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowRight, ArrowLeft, CheckCircle } from 'lucide-react';
import { forgotPassword } from '../services/organizationService';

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

const ForgotPasswordPage = () => {
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        // Client-side email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!email.trim()) {
            setError('Please enter your email address');
            return;
        }
        if (!emailRegex.test(email.trim())) {
            setError('Please enter a valid email address');
            return;
        }

        setLoading(true);
        try {
            await forgotPassword(email.trim().toLowerCase());
            setSubmitted(true);
        } catch (err) {
            // The backend always returns success, so this would be a network error
            setError('Unable to connect to the server. Please try again.');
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
                        background: 'rgba(224, 170, 62, 0.1)',
                        border: '2px solid rgba(224, 170, 62, 0.2)',
                        marginBottom: '1rem'
                    }}>
                        <Mail size={24} color="#E0AA3E" />
                    </div>
                    <h1 style={{
                        margin: '0 0 0.5rem',
                        fontSize: '1.5rem',
                        fontWeight: '700',
                        color: '#F2F3EC'
                    }}>
                        {submitted ? 'Check Your Email' : 'Forgot Password?'}
                    </h1>
                    <p style={{
                        margin: 0,
                        fontSize: '0.9rem',
                        color: 'rgba(255,255,255,0.5)',
                        lineHeight: '1.5'
                    }}>
                        {submitted
                            ? 'If an account with that email exists, we\'ve sent a password reset link.'
                            : 'Enter your email and we\'ll send you a link to reset your password.'
                        }
                    </p>
                </div>

                {submitted ? (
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
                            <p style={{
                                margin: 0,
                                fontSize: '0.85rem',
                                color: 'rgba(255,255,255,0.7)',
                                lineHeight: '1.5'
                            }}>
                                The link will expire in <strong style={{ color: '#E0AA3E' }}>1 hour</strong>.
                                Check your spam folder if you don't see it.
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
                                cursor: 'pointer',
                                transition: 'opacity 150ms'
                            }}
                        >
                            <ArrowLeft size={16} />
                            Back to Login
                        </Link>
                    </div>
                ) : (
                    /* Form State */
                    <form onSubmit={handleSubmit}>
                        {/* Error */}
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

                        {/* Email */}
                        <div style={{ marginBottom: '1.5rem' }}>
                            <label style={labelStyle}>Email Address</label>
                            <div style={{ position: 'relative' }}>
                                <Mail size={18} color="var(--text-muted)" style={iconStyle} />
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="Enter your email"
                                    style={inputStyle}
                                    required
                                    autoFocus
                                    autoComplete="email"
                                />
                            </div>
                        </div>

                        {/* Submit */}
                        <button
                            type="submit"
                            disabled={loading}
                            style={{
                                width: '100%',
                                padding: '12px',
                                borderRadius: '10px',
                                border: 'none',
                                background: loading
                                    ? 'rgba(224, 170, 62, 0.3)'
                                    : 'linear-gradient(135deg, #E0AA3E 0%, #F4C34B 100%)',
                                color: '#0A0A0A',
                                fontSize: '0.95rem',
                                fontWeight: '600',
                                cursor: loading ? 'not-allowed' : 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '8px',
                                transition: 'opacity 150ms',
                                marginBottom: '1rem'
                            }}
                        >
                            {loading ? 'Sending...' : 'Send Reset Link'}
                            {!loading && <ArrowRight size={16} />}
                        </button>

                        {/* Back to login */}
                        <div style={{ textAlign: 'center' }}>
                            <Link
                                to="/login"
                                style={{
                                    color: '#E0AA3E',
                                    fontSize: '0.85rem',
                                    textDecoration: 'none',
                                    fontWeight: '500'
                                }}
                            >
                                ← Back to Login
                            </Link>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
};

export default ForgotPasswordPage;
