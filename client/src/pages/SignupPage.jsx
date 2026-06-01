import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { register } from '../services/organizationService';
import { useUserContext } from '../contexts/UserContextProvider';
import { User, Lock, Mail, Building2, ArrowRight, Crown, Sparkles, Check, Phone, Users, Stethoscope, Heart, Shield } from 'lucide-react';

// ─── Plan display config (mirrors server planConfig.js) ─────────────────────
const PLAN_DISPLAY = {
    FREE: {
        name: 'Free',
        price: '$0',
        badge: null,
        color: '#888888',
        features: ['Up to 3 team members', '1 GB storage', '1 AI Co-Pilot']
    },
    STARTER: {
        name: 'Starter',
        price: 'Free',
        badge: null,
        color: '#4CAF50',
        features: ['Up to 5 team members', '5 GB storage', '2 AI Co-Pilots']
    },
    PRO: {
        name: 'Professional',
        price: '$29.99/mo',
        badge: 'Most Popular',
        color: '#E0AA3E',
        features: ['Up to 25 team members', '50 GB storage', '10 AI Co-Pilots', 'Custom integrations']
    },
    ENTERPRISE: {
        name: 'Enterprise',
        price: '$99.99/mo',
        badge: 'Full Power',
        color: '#9C27B0',
        features: ['Unlimited everything', 'Dedicated account manager', 'SLA & on-boarding support']
    }
};

// ─── Styles ──────────────────────────────────────────────────────────────────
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

const SignupPage = () => {
    const [searchParams] = useSearchParams();
    const planParam = (searchParams.get('plan') || 'FREE').toUpperCase();
    const selectedPlan = PLAN_DISPLAY[planParam] ? planParam : 'FREE';
    const planInfo = PLAN_DISPLAY[selectedPlan];
    const isPaidPlan = selectedPlan === 'PRO' || selectedPlan === 'ENTERPRISE';

    const [form, setForm] = useState({
        displayName: '',
        email: '',
        password: '',
        confirmPassword: '',
        organizationName: '',
        companySize: '',
        phone: '',
        userType: 'PHYSICIAN',
        licenseNumber: '',
        specialty: ''
    });
    const [specialties, setSpecialties] = useState([]);
    const [error, setError] = useState('');
    const { switchContext } = useUserContext();

    useEffect(() => {
        fetch('/api/templates/specialties')
            .then(r => r.json())
            .then(data => setSpecialties(data))
            .catch(() => setSpecialties([]));
    }, []);
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const handleChange = (field) => (e) => {
        setForm(prev => ({ ...prev, [field]: e.target.value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        // Validation
        if (form.password !== form.confirmPassword) {
            setError('Passwords do not match.');
            return;
        }
        if (form.password.length < 8) {
            setError('Password must be at least 8 characters.');
            return;
        }
        if (!/[A-Z]/.test(form.password)) {
            setError('Password must contain at least one uppercase letter.');
            return;
        }
        if (!/[0-9]/.test(form.password)) {
            setError('Password must contain at least one number.');
            return;
        }



        // Physician-specific validation
        if (form.userType === 'PHYSICIAN') {
            if (!form.licenseNumber) {
                setError('Medical license number is required for physicians.');
                return;
            }
            if (!form.specialty) {
                setError('Please select your specialty.');
                return;
            }
        }

        setLoading(true);
        try {
            // Auto-generate org name for patients — they don't need to name their workspace
            const orgName = form.userType === 'PATIENT'
                ? `${form.displayName}'s Health`
                : form.organizationName;

            const payload = {
                displayName: form.displayName,
                email: form.email || undefined,
                password: form.password,
                organizationName: orgName || undefined,
                plan: selectedPlan,
                userType: form.userType,
                phone: form.phone || undefined,
                licenseNumber: form.userType === 'PHYSICIAN' ? form.licenseNumber : undefined,
                specialty: form.userType === 'PHYSICIAN' ? form.specialty : undefined
            };

            // Include optional fields for paid plans
            if (isPaidPlan) {
                if (form.companySize) payload.companySize = form.companySize;
            }

            const response = await register(payload);

            if (response.data.token) {
                localStorage.setItem('token', response.data.token);
                localStorage.setItem('user', JSON.stringify(response.data.user));

                // Physicians land on their clinical dashboard by default
                if (form.userType === 'PHYSICIAN') {
                    switchContext({ mode: 'physician', label: 'My Practice' });
                }

                // Check for pending staff invite (set when unauthenticated user clicked invite link)
                const pendingInvite = localStorage.getItem('pending_staff_invite');
                if (pendingInvite) {
                    localStorage.removeItem('pending_staff_invite');
                    navigate(`/staff-invite/${pendingInvite}`);
                    return;
                }

                navigate('/');
            }
        } catch (err) {
            const msg = err.response?.data?.message || 'Registration failed. Please try again.';
            setError(msg);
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
                    <h1 style={{
                        margin: '0 0 0.5rem 0',
                        fontSize: '1.75rem',
                        fontWeight: '700',
                        color: 'var(--text-primary)'
                    }}>
                        Tebrazi
                    </h1>

                </div>

                {/* Plan Summary Card (shown when plan !== FREE) */}
                {selectedPlan !== 'FREE' && (
                    <div style={{
                        margin: '1.5rem 2rem 0',
                        padding: '16px 20px',
                        borderRadius: '10px',
                        border: `1px solid ${planInfo.color}33`,
                        background: `linear-gradient(135deg, ${planInfo.color}08 0%, transparent 100%)`,
                        position: 'relative',
                        overflow: 'hidden'
                    }}>
                        {/* Badge */}
                        {planInfo.badge && (
                            <span style={{
                                position: 'absolute',
                                top: '12px',
                                right: '12px',
                                fontSize: '10px',
                                fontWeight: '700',
                                color: planInfo.color,
                                textTransform: 'uppercase',
                                letterSpacing: '0.5px',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                backgroundColor: `${planInfo.color}15`,
                                border: `1px solid ${planInfo.color}30`
                            }}>
                                {planInfo.badge}
                            </span>
                        )}

                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                            <Crown size={18} color={planInfo.color} />
                            <span style={{
                                fontSize: '1rem',
                                fontWeight: '700',
                                color: 'var(--text-primary)'
                            }}>
                                {planInfo.name} Plan
                            </span>
                            <span style={{
                                fontSize: '0.85rem',
                                fontWeight: '600',
                                color: planInfo.color,
                                marginLeft: 'auto'
                            }}>
                                {planInfo.price}
                            </span>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px' }}>
                            {planInfo.features.map((feat, i) => (
                                <span key={i} style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontSize: '12px',
                                    color: 'var(--text-muted)'
                                }}>
                                    <Check size={12} color={planInfo.color} />
                                    {feat}
                                </span>
                            ))}
                        </div>

                        {isPaidPlan && (
                            <div style={{
                                marginTop: '10px',
                                padding: '8px 12px',
                                borderRadius: '6px',
                                backgroundColor: 'rgba(224, 170, 62, 0.06)',
                                border: '1px solid rgba(224, 170, 62, 0.12)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px'
                            }}>
                                <Sparkles size={13} color="#E0AA3E" />
                                <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                                    Your account will be created with a 14-day trial. Our team will contact you to finalize your subscription.
                                </span>
                            </div>
                        )}
                    </div>
                )}

                {/* Form */}
                <div style={{ padding: '2rem' }}>
                    <h2 style={{
                        margin: '0 0 1.5rem 0',
                        fontSize: '1.25rem',
                        fontWeight: '600',
                        color: 'var(--text-primary)'
                    }}>
                        {isPaidPlan ? 'Request Access' : 'Create Your Account'}
                    </h2>

                    <form onSubmit={handleSubmit}>
                        {/* Role Selector */}
                        <div style={{ marginBottom: '1.25rem' }}>
                            <label style={labelStyle}>I am a</label>
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr 1fr',
                                gap: '10px'
                            }}>
                                <button
                                    type="button"
                                    onClick={() => setForm(prev => ({ ...prev, userType: 'PHYSICIAN' }))}
                                    style={{
                                        padding: '14px 12px',
                                        borderRadius: '10px',
                                        border: form.userType === 'PHYSICIAN'
                                            ? '2px solid #E0AA3E'
                                            : '1px solid var(--border)',
                                        backgroundColor: form.userType === 'PHYSICIAN'
                                            ? 'rgba(224, 170, 62, 0.08)'
                                            : 'var(--bg-input)',
                                        color: form.userType === 'PHYSICIAN'
                                            ? '#E0AA3E'
                                            : 'var(--text-muted)',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        gap: '6px',
                                        transition: 'all 150ms ease'
                                    }}
                                >
                                    <Stethoscope size={22} />
                                    <span style={{ fontSize: '0.85rem', fontWeight: '600' }}>Physician</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setForm(prev => ({ ...prev, userType: 'PATIENT' }))}
                                    style={{
                                        padding: '14px 12px',
                                        borderRadius: '10px',
                                        border: form.userType === 'PATIENT'
                                            ? '2px solid #E0AA3E'
                                            : '1px solid var(--border)',
                                        backgroundColor: form.userType === 'PATIENT'
                                            ? 'rgba(224, 170, 62, 0.08)'
                                            : 'var(--bg-input)',
                                        color: form.userType === 'PATIENT'
                                            ? '#E0AA3E'
                                            : 'var(--text-muted)',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        gap: '6px',
                                        transition: 'all 150ms ease'
                                    }}
                                >
                                    <Heart size={22} />
                                    <span style={{ fontSize: '0.85rem', fontWeight: '600' }}>Patient</span>
                                </button>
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

                        {/* Email */}
                        <div style={{ marginBottom: '1rem' }}>
                            <label style={labelStyle}>Email Address</label>
                            <div style={{ position: 'relative' }}>
                                <Mail size={18} color="var(--text-muted)" style={iconStyle} />
                                <input
                                    type="email"
                                    value={form.email}
                                    onChange={handleChange('email')}
                                    placeholder="Enter your email"
                                    autoComplete="email"
                                    style={inputStyle}
                                    onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                    onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                                    required
                                />
                            </div>
                        </div>

                        {/* Organization / Clinic Name — only shown for physicians */}
                        {form.userType === 'PHYSICIAN' && (
                        <div style={{ marginBottom: '1rem' }}>
                            <label style={labelStyle}>Clinic Name</label>
                            <div style={{ position: 'relative' }}>
                                <Building2 size={18} color="var(--text-muted)" style={iconStyle} />
                                <input
                                    type="text"
                                    value={form.organizationName}
                                    onChange={handleChange('organizationName')}
                                    placeholder="Your clinic or practice name"
                                    autoComplete="organization"
                                    style={inputStyle}
                                    onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                    onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                                    required
                                />
                            </div>
                        </div>
                        )}

                        {/* Phone Number */}
                        <div style={{ marginBottom: '1rem' }}>
                            <label style={labelStyle}>
                                Phone Number
                                <span style={{ fontWeight: '400', color: 'var(--text-dim)' }}> (optional)</span>
                            </label>
                            <div style={{ position: 'relative' }}>
                                <Phone size={18} color="var(--text-muted)" style={iconStyle} />
                                <input
                                    type="tel"
                                    value={form.phone}
                                    onChange={handleChange('phone')}
                                    placeholder="e.g. +20 10X XXX XXXX"
                                    autoComplete="tel"
                                    style={inputStyle}
                                    onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                    onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                                />
                            </div>
                        </div>

                        {/* Physician-Only Fields */}
                        {form.userType === 'PHYSICIAN' && (
                            <>
                                {/* Medical License Number */}
                                <div style={{ marginBottom: '1rem' }}>
                                    <label style={labelStyle}>Medical License Number *</label>
                                    <div style={{ position: 'relative' }}>
                                        <Shield size={18} color="var(--text-muted)" style={iconStyle} />
                                        <input
                                            type="text"
                                            value={form.licenseNumber}
                                            onChange={handleChange('licenseNumber')}
                                            placeholder="e.g. EMA-12345"
                                            style={inputStyle}
                                            onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                            onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                                            required
                                        />
                                    </div>
                                </div>

                                {/* Specialty */}
                                <div style={{ marginBottom: '1rem' }}>
                                    <label style={labelStyle}>Specialty *</label>
                                    <div style={{ position: 'relative' }}>
                                        <Stethoscope size={18} color="var(--text-muted)" style={iconStyle} />
                                        <select
                                            value={form.specialty}
                                            onChange={handleChange('specialty')}
                                            style={{ ...inputStyle, paddingLeft: '44px', appearance: 'auto' }}
                                            required
                                        >
                                            <option value="">Select your specialty</option>
                                            {specialties.map(s => (
                                                <option key={s.code} value={s.name}>{s.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </>
                        )}

                        {/* Paid plan extra fields */}
                        {isPaidPlan && (
                            <>
                                {/* Company Size */}
                                <div style={{ marginBottom: '1rem' }}>
                                    <label style={labelStyle}>Company Size <span style={{ fontWeight: '400', color: 'var(--text-dim)' }}>(optional)</span></label>
                                    <div style={{ position: 'relative' }}>
                                        <Users size={18} color="var(--text-muted)" style={iconStyle} />
                                        <select
                                            value={form.companySize}
                                            onChange={handleChange('companySize')}
                                            style={{
                                                ...inputStyle,
                                                paddingRight: '14px',
                                                appearance: 'auto'
                                            }}
                                        >
                                            <option value="">Select company size</option>
                                            <option value="1-10">1–10 employees</option>
                                            <option value="11-50">11–50 employees</option>
                                            <option value="51-200">51–200 employees</option>
                                            <option value="201-500">201–500 employees</option>
                                            <option value="500+">500+ employees</option>
                                        </select>
                                    </div>
                                </div>
                            </>
                        )}

                        {/* Password */}
                        <div style={{ marginBottom: '1rem' }}>
                            <label style={labelStyle}>Password</label>
                            <div style={{ position: 'relative' }}>
                                <Lock size={18} color="var(--text-muted)" style={iconStyle} />
                                <input
                                    type="password"
                                    value={form.password}
                                    onChange={handleChange('password')}
                                    placeholder="Min 8 chars, 1 uppercase, 1 number"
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
                                    <div style={{
                                        width: '16px',
                                        height: '16px',
                                        border: '2px solid rgba(0, 0, 0, 0.3)',
                                        borderTopColor: '#000000',
                                        borderRadius: '50%',
                                        animation: 'spin 1s linear infinite'
                                    }} />
                                    {isPaidPlan ? 'Submitting request...' : 'Creating account...'}
                                </>
                            ) : (
                                <>
                                    {isPaidPlan ? 'Request Access' : 'Create Account'}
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
            </div>

            <style>{`
                @keyframes spin {
                    to { transform: rotate(360deg); }
                }
            `}</style>
        </div>
    );
};

export default SignupPage;
