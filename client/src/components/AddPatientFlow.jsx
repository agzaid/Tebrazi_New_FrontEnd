import React, { useState, useRef } from 'react';
import { Phone, UserPlus, Check, AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import api, { fileUrl } from '../services/api';

/**
 * AddPatientFlow — Simplified flow:
 * 1. Enter phone number
 * 2. If account found → show name + "Add to My Patients" → instant
 * 3. If not found → show create form
 */
const AddPatientFlow = ({ onClose, onPatientAdded, initialValue }) => {
    const [step, setStep] = useState('phone'); // 'phone' | 'found' | 'create' | 'success'
    const [phone, setPhone] = useState(initialValue || '');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [foundPatient, setFoundPatient] = useState(null);
    const [successMessage, setSuccessMessage] = useState('');
    const phoneRef = useRef(null);
    const autoLookedUp = useRef(false);

    // Create form state
    const [createForm, setCreateForm] = useState({
        name: '', dateOfBirth: '', gender: '', address: '', whatsappNumber: '',
    });
    const [creating, setCreating] = useState(false);

    // Core lookup logic (reusable)
    const doPhoneLookup = async (searchValue) => {
        if (!searchValue.trim()) return;
        setError('');
        setLoading(true);

        try {
            const res = await api.post('/connections/add-by-phone', { phone: searchValue.trim() });
            const data = res.data;

            if (!data.found) {
                setCreateForm(f => ({ ...f, whatsappNumber: searchValue.trim() }));
                setStep('create');
            } else if (data.alreadyConnected) {
                setFoundPatient(data.patient);
                setSuccessMessage(data.message);
                setStep('success');
            } else {
                setFoundPatient(data.patient);
                setSuccessMessage(data.message);
                setStep('success');
                onPatientAdded?.();
            }
        } catch (err) {
            setError(err?.response?.data?.error || 'Something went wrong');
        } finally {
            setLoading(false);
        }
    };

    // Auto-lookup on mount if initialValue provided
    React.useEffect(() => {
        if (initialValue && initialValue.trim() && !autoLookedUp.current) {
            autoLookedUp.current = true;
            doPhoneLookup(initialValue);
        }
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // Step 1: Search by phone (form submit)
    const handlePhoneLookup = async (e) => {
        e.preventDefault();
        doPhoneLookup(phone);
    };

    // Step 3: Create new patient
    const handleCreatePatient = async (e) => {
        e.preventDefault();
        if (!createForm.name.trim()) {
            setError('Patient name is required');
            return;
        }
        setError('');
        setCreating(true);

        try {
            const res = await api.post('/connections/create-patient', {
                name: createForm.name.trim(),
                phone: phone.trim(),
                dateOfBirth: createForm.dateOfBirth || undefined,
                gender: createForm.gender || undefined,
                address: createForm.address.trim() || undefined,
                whatsappNumber: createForm.whatsappNumber.trim() || undefined,
            });
            setFoundPatient(res.data.patient);
            setSuccessMessage(res.data.message || `${createForm.name} added to your patient list`);
            setStep('success');
            onPatientAdded?.();
        } catch (err) {
            setError(err?.response?.data?.error || 'Failed to create patient');
        } finally {
            setCreating(false);
        }
    };

    const S = {
        overlay: {
            position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 9999, padding: '1rem',
        },
        modal: {
            width: '100%', maxWidth: '440px',
            backgroundColor: 'var(--bg-surface)',
            borderRadius: '16px', border: '1px solid var(--border)',
            boxShadow: '0 25px 60px rgba(0,0,0,0.5)',
            overflow: 'hidden',
        },
        header: {
            padding: '20px 24px', borderBottom: '1px solid var(--border)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        },
        title: { fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 },
        body: { padding: '24px' },
        label: {
            display: 'block', fontSize: '0.8rem', fontWeight: 600,
            color: 'var(--text-muted)', marginBottom: 6,
        },
        input: {
            width: '100%', padding: '12px 14px', borderRadius: 8,
            border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
            color: 'var(--text-primary)', fontSize: '1rem', outline: 'none',
            boxSizing: 'border-box', transition: 'border-color 150ms',
        },
        btn: {
            width: '100%', padding: '13px', borderRadius: 10, border: 'none',
            fontSize: '0.95rem', fontWeight: 700, cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            transition: 'all 200ms',
        },
        error: {
            backgroundColor: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)',
            color: '#fca5a5', padding: '10px 14px', borderRadius: 8,
            fontSize: '0.85rem', marginBottom: 16,
        },
    };

    return (
        <div style={S.overlay} onClick={onClose}>
            <div style={S.modal} onClick={e => e.stopPropagation()}>
                {/* Header */}
                <div style={S.header}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {(step === 'create') && (
                            <button
                                onClick={() => { setStep('phone'); setError(''); }}
                                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}
                            >
                                <ArrowLeft size={18} />
                            </button>
                        )}
                        <h2 style={S.title}>
                            {step === 'phone' && 'Add Patient'}
                            {step === 'create' && 'New Patient'}
                            {step === 'success' && 'Patient Added'}
                        </h2>
                    </div>
                    <button
                        onClick={onClose}
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.2rem', padding: 4 }}
                    >
                        ✕
                    </button>
                </div>

                <div style={S.body}>
                    {error && <div style={S.error}>{error}</div>}

                    {/* ── Step 1: Phone Input ── */}
                    {step === 'phone' && (
                        <form onSubmit={handlePhoneLookup}>
                            <label style={S.label}>Patient Phone Number</label>
                            <div style={{ position: 'relative', marginBottom: 20 }}>
                                <Phone size={18} color="var(--text-muted)" style={{
                                    position: 'absolute', left: 14, top: '50%',
                                    transform: 'translateY(-50%)', pointerEvents: 'none',
                                }} />
                                <input
                                    ref={phoneRef}
                                    type="tel"
                                    value={phone}
                                    onChange={e => setPhone(e.target.value)}
                                    placeholder="+20 1XX XXX XXXX"
                                    autoFocus
                                    style={{ ...S.input, paddingLeft: 44 }}
                                    onFocus={e => e.target.style.borderColor = '#E0AA3E'}
                                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={loading || !phone.trim()}
                                style={{
                                    ...S.btn,
                                    backgroundColor: '#E0AA3E', color: '#000',
                                    opacity: loading || !phone.trim() ? 0.6 : 1,
                                }}
                            >
                                {loading ? (
                                    <><Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /> Looking up...</>
                                ) : (
                                    <><UserPlus size={18} /> Find Patient</>
                                )}
                            </button>
                            <p style={{
                                fontSize: '0.78rem', color: 'var(--text-muted)',
                                textAlign: 'center', marginTop: 14, marginBottom: 0,
                            }}>
                                If the patient has a Tebrazi account, they'll be added instantly.
                                <br />Otherwise, you can create a new record.
                            </p>
                        </form>
                    )}

                    {/* ── Step 2: Create Form (no account found) ── */}
                    {step === 'create' && (
                        <form onSubmit={handleCreatePatient}>

                            {/* Name */}
                            <div style={{ marginBottom: 14 }}>
                                <label style={S.label}>Full Name *</label>
                                <input
                                    type="text"
                                    value={createForm.name}
                                    onChange={e => setCreateForm(f => ({ ...f, name: e.target.value }))}
                                    placeholder="Patient full name"
                                    autoFocus
                                    style={S.input}
                                    onFocus={e => e.target.style.borderColor = '#E0AA3E'}
                                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                                />
                            </div>

                            {/* Phone (pre-filled, readonly) */}
                            <div style={{ marginBottom: 14 }}>
                                <label style={S.label}>Phone</label>
                                <input
                                    type="text"
                                    value={phone}
                                    readOnly
                                    style={{ ...S.input, opacity: 0.6, cursor: 'not-allowed' }}
                                />
                            </div>

                            {/* DOB + Gender row */}
                            <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
                                <div style={{ flex: 1 }}>
                                    <label style={S.label}>Date of Birth</label>
                                    <input
                                        type="date"
                                        value={createForm.dateOfBirth}
                                        onChange={e => setCreateForm(f => ({ ...f, dateOfBirth: e.target.value }))}
                                        style={S.input}
                                    />
                                </div>
                                <div style={{ flex: 1 }}>
                                    <label style={S.label}>Gender</label>
                                    <select
                                        value={createForm.gender}
                                        onChange={e => setCreateForm(f => ({ ...f, gender: e.target.value }))}
                                        style={S.input}
                                    >
                                        <option value="">—</option>
                                        <option value="MALE">Male</option>
                                        <option value="FEMALE">Female</option>
                                    </select>
                                </div>
                            </div>

                            {/* WhatsApp Number */}
                            <div style={{ marginBottom: 14 }}>
                                <label style={S.label}>WhatsApp Number</label>
                                <input
                                    type="text"
                                    value={createForm.whatsappNumber}
                                    onChange={e => setCreateForm(f => ({ ...f, whatsappNumber: e.target.value }))}
                                    placeholder="e.g. +201012345678"
                                    style={S.input}
                                    onFocus={e => e.target.style.borderColor = '#E0AA3E'}
                                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                                />
                            </div>

                            {/* Address */}
                            <div style={{ marginBottom: 20 }}>
                                <label style={S.label}>Address</label>
                                <input
                                    type="text"
                                    value={createForm.address}
                                    onChange={e => setCreateForm(f => ({ ...f, address: e.target.value }))}
                                    placeholder="Street, City, Governorate"
                                    style={S.input}
                                    onFocus={e => e.target.style.borderColor = '#E0AA3E'}
                                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={creating || !createForm.name.trim()}
                                style={{
                                    ...S.btn,
                                    backgroundColor: '#22c55e', color: '#000',
                                    opacity: creating || !createForm.name.trim() ? 0.6 : 1,
                                }}
                            >
                                {creating ? (
                                    <><Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /> Creating...</>
                                ) : (
                                    <><UserPlus size={18} /> Create & Add Patient</>
                                )}
                            </button>
                        </form>
                    )}

                    {/* ── Step 3: Success ── */}
                    {step === 'success' && (
                        <div style={{ textAlign: 'center', padding: '12px 0' }}>
                            <div style={{
                                width: 64, height: 64, borderRadius: '50%',
                                background: 'rgba(34,197,94,0.12)', border: '2px solid rgba(34,197,94,0.3)',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                margin: '0 auto 16px auto',
                            }}>
                                <Check size={32} color="#22c55e" />
                            </div>
                            {foundPatient && (
                                <div
                                    onClick={() => { onClose(); window.location.href = `/patients/${foundPatient.id}`; }}
                                    style={{
                                        fontSize: '1.15rem', fontWeight: 700,
                                        color: '#E0AA3E', marginBottom: 6,
                                        cursor: 'pointer', textDecoration: 'underline',
                                        textDecorationColor: 'rgba(224,170,62,0.3)',
                                        textUnderlineOffset: '3px',
                                        transition: 'color 150ms',
                                    }}
                                    onMouseEnter={e => e.currentTarget.style.color = '#f0c060'}
                                    onMouseLeave={e => e.currentTarget.style.color = '#E0AA3E'}
                                    title="View patient file"
                                >
                                    {foundPatient.displayName}
                                </div>
                            )}
                            <div style={{
                                fontSize: '0.9rem', color: '#22c55e',
                                fontWeight: 600, marginBottom: 20,
                            }}>
                                {successMessage}
                            </div>
                            <div style={{ display: 'flex', gap: 10 }}>
                                <button
                                    onClick={onClose}
                                    style={{
                                        ...S.btn, flex: 1,
                                        backgroundColor: 'var(--bg-input)',
                                        color: 'var(--text-primary)',
                                        border: '1px solid var(--border)',
                                    }}
                                >
                                    Done
                                </button>
                                {foundPatient && (
                                    <button
                                        onClick={() => { onClose(); window.location.href = `/patients/${foundPatient.id}`; }}
                                        style={{
                                            ...S.btn, flex: 1,
                                            backgroundColor: '#E0AA3E',
                                            color: '#000',
                                        }}
                                    >
                                        View Patient →
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <style>{`
                @keyframes spin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }
            `}</style>
        </div>
    );
};

export default AddPatientFlow;
