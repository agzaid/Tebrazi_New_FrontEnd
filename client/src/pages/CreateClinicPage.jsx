import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Building2, MapPin, Phone, Mail, Clock,
    ArrowRight, ArrowLeft, Stethoscope, Check
} from 'lucide-react';
import api from '../services/api';

const inputStyle = {
    width: '100%',
    padding: '12px 14px',
    borderRadius: '8px',
    border: '1px solid var(--border)',
    backgroundColor: 'var(--bg-input)',
    color: 'var(--text-primary)',
    fontSize: '0.95rem',
    outline: 'none',
    boxSizing: 'border-box',
    transition: 'border-color 150ms ease'
};

const labelStyle = {
    display: 'block',
    marginBottom: '0.5rem',
    fontSize: '0.875rem',
    fontWeight: '600',
    color: 'var(--text-muted)'
};

const CreateClinicPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const [form, setForm] = useState({
        name: '',
        specialty: '',
        address: '',
        city: '',
        country: 'Egypt',
        phone: '',
        email: '',
        workingHours: ''
    });

    const handleChange = (field) => (e) => {
        setForm(prev => ({ ...prev, [field]: e.target.value }));
        setError('');
    };

    const handleSubmit = async () => {
        if (!form.name) {
            setError('Clinic name is required');
            return;
        }

        setLoading(true);
        setError('');

        try {
            const response = await api.post('/clinics', form);
            navigate(`/clinics/${response.data.id}`);
        } catch (err) {
            const msg = err.response?.data?.error || 'Failed to create clinic';
            setError(msg);

            // If no physician profile, redirect to profile setup
            if (err.response?.data?.code === 'NO_PROFILE') {
                setError('Please complete your physician profile first. Redirecting...');
                setTimeout(() => navigate('/settings'), 2000);
            }
        } finally {
            setLoading(false);
        }
    };

    const countries = [
        'Egypt', 'Saudi Arabia', 'UAE', 'Kuwait', 'Qatar', 'Bahrain', 'Oman',
        'Jordan', 'Lebanon', 'Iraq', 'Morocco', 'Tunisia', 'Algeria', 'Libya',
        'Sudan', 'Palestine', 'Syria', 'Yemen'
    ];

    const [specialties, setSpecialties] = useState([]);

    useEffect(() => {
        api.get('/templates/specialties')
            .then(res => setSpecialties(res.data))
            .catch(() => setSpecialties([]));
    }, []);

    return (
        <div style={{ padding: '2rem', maxWidth: '640px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ marginBottom: '2rem' }}>
                <button
                    onClick={() => navigate('/clinics')}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: 0,
                        marginBottom: '12px',
                        fontSize: '0.85rem'
                    }}
                >
                    <ArrowLeft size={16} />
                    {t('clinics.backToList', 'Back to Clinics')}
                </button>

                <h1 style={{
                    fontSize: '1.75rem',
                    fontWeight: '700',
                    color: 'var(--text-primary)',
                    margin: '0 0 4px 0'
                }}>
                    {t('clinics.createTitle', 'Create New Clinic')}
                </h1>
                <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                    {t('clinics.createSubtitle', 'Set up your clinic to start receiving patients')}
                </p>
            </div>

            {/* Step Indicator */}
            <div style={{
                display: 'flex',
                gap: '8px',
                marginBottom: '2rem'
            }}>
                {[1, 2].map(s => (
                    <div key={s} style={{
                        flex: 1,
                        height: '4px',
                        borderRadius: '2px',
                        backgroundColor: s <= step ? '#E0AA3E' : 'var(--border)',
                        transition: 'background-color 300ms ease'
                    }} />
                ))}
            </div>

            {/* Step 1: Basic Info */}
            {step === 1 && (
                <div style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderRadius: '12px',
                    border: '1px solid var(--border)',
                    padding: '2rem'
                }}>
                    <h2 style={{
                        fontSize: '1.15rem',
                        fontWeight: '600',
                        color: 'var(--text-primary)',
                        margin: '0 0 1.5rem 0',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                    }}>
                        <Building2 size={20} color="#E0AA3E" />
                        {t('clinics.basicInfo', 'Clinic Information')}
                    </h2>

                    {/* Name */}
                    <div style={{ marginBottom: '1rem' }}>
                        <label style={labelStyle}>
                            {t('clinics.clinicName', 'Clinic Name')} *
                        </label>
                        <input
                            type="text"
                            value={form.name}
                            onChange={handleChange('name')}
                            placeholder="e.g. Cairo Heart Clinic"
                            style={inputStyle}
                            onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                            onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                        />
                    </div>

                    {/* Specialty */}
                    <div style={{ marginBottom: '1rem' }}>
                        <label style={labelStyle}>
                            {t('clinics.specialty', 'Specialty')}
                        </label>
                        <select
                            value={form.specialty}
                            onChange={handleChange('specialty')}
                            style={{ ...inputStyle, appearance: 'auto' }}
                        >
                            <option value="">Select specialty</option>
                            {specialties.map(s => (
                                <option key={s.code} value={s.name}>{s.name}</option>
                            ))}
                        </select>
                    </div>

                    {/* Phone & Email */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '1rem' }}>
                        <div>
                            <label style={labelStyle}>
                                {t('clinics.phone', 'Phone')}
                            </label>
                            <input
                                type="tel"
                                value={form.phone}
                                onChange={handleChange('phone')}
                                placeholder="+20 xxx xxx xxxx"
                                style={inputStyle}
                                onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                            />
                        </div>
                        <div>
                            <label style={labelStyle}>
                                {t('clinics.email', 'Email')}
                            </label>
                            <input
                                type="email"
                                value={form.email}
                                onChange={handleChange('email')}
                                placeholder="clinic@example.com"
                                style={inputStyle}
                                onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                            />
                        </div>
                    </div>

                    <button
                        onClick={() => {
                            if (!form.name) {
                                setError('Clinic name is required');
                                return;
                            }
                            setStep(2);
                        }}
                        style={{
                            width: '100%',
                            padding: '12px',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: '#E0AA3E',
                            color: '#000',
                            fontSize: '0.95rem',
                            fontWeight: '600',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '8px',
                            marginTop: '0.5rem'
                        }}
                    >
                        {t('common.next', 'Next')}
                        <ArrowRight size={18} />
                    </button>
                </div>
            )}

            {/* Step 2: Location */}
            {step === 2 && (
                <div style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderRadius: '12px',
                    border: '1px solid var(--border)',
                    padding: '2rem'
                }}>
                    <h2 style={{
                        fontSize: '1.15rem',
                        fontWeight: '600',
                        color: 'var(--text-primary)',
                        margin: '0 0 1.5rem 0',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                    }}>
                        <MapPin size={20} color="#E0AA3E" />
                        {t('clinics.location', 'Location & Hours')}
                    </h2>

                    {/* Address */}
                    <div style={{ marginBottom: '1rem' }}>
                        <label style={labelStyle}>
                            {t('clinics.address', 'Address')}
                        </label>
                        <input
                            type="text"
                            value={form.address}
                            onChange={handleChange('address')}
                            placeholder="Street address"
                            style={inputStyle}
                            onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                            onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                        />
                    </div>

                    {/* City & Country */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '1rem' }}>
                        <div>
                            <label style={labelStyle}>
                                {t('clinics.city', 'City')}
                            </label>
                            <input
                                type="text"
                                value={form.city}
                                onChange={handleChange('city')}
                                placeholder="Cairo"
                                style={inputStyle}
                                onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                            />
                        </div>
                        <div>
                            <label style={labelStyle}>
                                {t('clinics.country', 'Country')}
                            </label>
                            <select
                                value={form.country}
                                onChange={handleChange('country')}
                                style={{ ...inputStyle, appearance: 'auto' }}
                            >
                                {countries.map(c => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Working Hours */}
                    <div style={{ marginBottom: '1.5rem' }}>
                        <label style={labelStyle}>
                            {t('clinics.workingHours', 'Working Hours')}
                        </label>
                        <input
                            type="text"
                            value={form.workingHours}
                            onChange={handleChange('workingHours')}
                            placeholder="e.g. Sun–Thu 10:00–18:00"
                            style={inputStyle}
                            onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                            onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                        />
                    </div>

                    {/* Error */}
                    {error && (
                        <div style={{
                            padding: '12px 16px',
                            backgroundColor: 'rgba(220, 38, 38, 0.1)',
                            border: '1px solid rgba(220, 38, 38, 0.3)',
                            borderRadius: '8px',
                            color: '#fca5a5',
                            marginBottom: '1rem',
                            fontSize: '0.9rem'
                        }}>
                            {error}
                        </div>
                    )}

                    {/* Actions */}
                    <div style={{ display: 'flex', gap: '12px' }}>
                        <button
                            onClick={() => setStep(1)}
                            style={{
                                flex: 1,
                                padding: '12px',
                                borderRadius: '8px',
                                border: '1px solid var(--border)',
                                backgroundColor: 'transparent',
                                color: 'var(--text-primary)',
                                fontSize: '0.95rem',
                                fontWeight: '600',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '8px'
                            }}
                        >
                            <ArrowLeft size={18} />
                            {t('common.back', 'Back')}
                        </button>
                        <button
                            onClick={handleSubmit}
                            disabled={loading}
                            style={{
                                flex: 2,
                                padding: '12px',
                                borderRadius: '8px',
                                border: 'none',
                                backgroundColor: loading ? '#ccaa44' : '#E0AA3E',
                                color: '#000',
                                fontSize: '0.95rem',
                                fontWeight: '600',
                                cursor: loading ? 'not-allowed' : 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '8px',
                                opacity: loading ? 0.7 : 1
                            }}
                        >
                            {loading ? 'Creating...' : (
                                <>
                                    <Check size={18} />
                                    {t('clinics.createBtn', 'Create Clinic')}
                                </>
                            )}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CreateClinicPage;
