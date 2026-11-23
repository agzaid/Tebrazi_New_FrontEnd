import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
    Heart, Droplets, AlertTriangle, Pill,
    Plus, X, User, Shield, Edit3, Check,
    Activity, Download, FolderOpen, Stethoscope,
    AlertCircle, CheckCircle, Trash2
} from 'lucide-react';
import patientApi from '../patientApi';
import LoadingSpinner from '../../components/LoadingSpinner';
import HealthCardsSection from '../../components/HealthCardsSection';

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none',
    boxSizing: 'border-box', transition: 'border-color 150ms ease'
};

const labelStyle = {
    display: 'block', marginBottom: '4px', fontSize: '0.78rem',
    fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase',
    letterSpacing: '0.5px'
};

const sectionStyle = {
    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
    border: '1px solid var(--border)', padding: '24px', marginBottom: '20px'
};

const chipStyle = {
    display: 'inline-flex', alignItems: 'center', gap: '6px',
    padding: '6px 12px', borderRadius: '20px', fontSize: '0.8rem',
    fontWeight: '500', backgroundColor: 'var(--bg-page)',
    border: '1px solid var(--border)', color: 'var(--text-main)'
};

/**
 * HealthProfilePage — "My Health Profile".
 *
 * Endpoints: GET/PUT /profile, GET /dashboard, GET /medications/reconciled,
 * POST+DELETE /allergies, /conditions, /medications (incl. DELETE /medications clear-all),
 * POST /drug-interactions.
 */
const HealthProfilePage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState({});
    const [error, setError] = useState('');
    const [loadError, setLoadError] = useState('');
    const [showEmergencyCard, setShowEmergencyCard] = useState(false);
    const [doctorsCount, setDoctorsCount] = useState(0);

    // Add-entry inline forms
    const [addingAllergy, setAddingAllergy] = useState(false);
    const [addingCondition, setAddingCondition] = useState(false);
    const [addingMedication, setAddingMedication] = useState(false);
    const [newAllergy, setNewAllergy] = useState({});
    const [newCondition, setNewCondition] = useState({});
    const [newMedication, setNewMedication] = useState({});

    // Reconciled medications + interaction checker
    const [reconciledMeds, setReconciledMeds] = useState(null);
    const [interactionResult, setInteractionResult] = useState(null);
    const [checkingInteractions, setCheckingInteractions] = useState(false);

    const buildFormFromProfile = (p) => ({
        dateOfBirth: p?.dateOfBirth ? String(p.dateOfBirth).slice(0, 10) : '',
        gender: p?.gender || '',
        nationality: p?.nationality || '',
        bloodType: p?.bloodType || '',
        emergencyContact: p?.emergencyContact || '',
        emergencyPhone: p?.emergencyPhone || ''
    });

    const fetchProfile = useCallback(async () => {
        setLoading(true);
        try {
            const res = await patientApi.get('/profile');
            setProfile(res.data);
            setForm(buildFormFromProfile(res.data));
            setLoadError('');
        } catch {
            setLoadError(t('patient.profile.loadFailed', 'Failed to load profile'));
        } finally {
            setLoading(false);
        }
    }, [t]);

    const fetchReconciledMeds = useCallback(async () => {
        try {
            const res = await patientApi.get('/medications/reconciled');
            setReconciledMeds(res.data);
        } catch {
            setError(t('patient.profile.medsLoadFailed', 'Failed to load medications'));
        }
    }, [t]);

    // `GET /profile` is the only patient endpoint that materialises the patient_profiles row;
    // every other read — `/medications/reconciled` included — answers 400 "Patient profile not
    // found" until it exists. Racing them meant a first-ever visit always lost the race and
    // rendered "Failed to load medications" over an empty medications section.
    useEffect(() => {
        let alive = true;
        (async () => {
            await fetchProfile();
            if (alive) await fetchReconciledMeds();
        })();
        return () => { alive = false; };
    }, [fetchProfile, fetchReconciledMeds]);

    // Doctor count for the Health Overview tile.
    useEffect(() => {
        patientApi.get('/dashboard')
            .then(r => setDoctorsCount(r.data?.stats?.totalDoctors || 0))
            .catch(() => { /* tile stays at 0 */ });
    }, []);

    const handleSaveProfile = async () => {
        setSaving(true);
        try {
            await patientApi.put('/profile', { ...form, gender: form.gender || null });
            setEditing(false);
            setError('');
            await fetchProfile();
        } catch {
            setError(t('patient.profile.saveFailed', 'Failed to save profile'));
        } finally {
            setSaving(false);
        }
    };

    const handleAddAllergy = async () => {
        if (!newAllergy.allergen?.trim()) { setError(t('patient.profile.allergenRequired', 'Allergen is required')); return; }
        try {
            await patientApi.post('/allergies', newAllergy);
            setAddingAllergy(false);
            setNewAllergy({});
            setError('');
            await fetchProfile();
        } catch { setError(t('patient.profile.addAllergyFailed', 'Failed to add allergy')); }
    };

    const handleDeleteAllergy = async (id) => {
        if (!window.confirm(t('patient.profile.confirmRemoveAllergy', 'Remove this allergy from your profile?'))) return;
        try {
            await patientApi.delete(`/allergies/${id}`);
            await fetchProfile();
        } catch { setError(t('patient.profile.removeAllergyFailed', 'Failed to remove allergy')); }
    };

    const handleAddCondition = async () => {
        if (!newCondition.condition?.trim()) { setError(t('patient.profile.conditionRequired', 'Condition is required')); return; }
        try {
            await patientApi.post('/conditions', newCondition);
            setAddingCondition(false);
            setNewCondition({});
            setError('');
            await fetchProfile();
        } catch { setError(t('patient.profile.addConditionFailed', 'Failed to add condition')); }
    };

    const handleDeleteCondition = async (id) => {
        if (!window.confirm(t('patient.profile.confirmRemoveCondition', 'Remove this condition from your profile?'))) return;
        try {
            await patientApi.delete(`/conditions/${id}`);
            await fetchProfile();
        } catch { setError(t('patient.profile.removeConditionFailed', 'Failed to remove condition')); }
    };

    const handleAddMedication = async () => {
        if (!newMedication.drugName?.trim()) { setError(t('patient.profile.drugNameRequired', 'Drug name is required')); return; }
        try {
            await patientApi.post('/medications', newMedication);
            setAddingMedication(false);
            setNewMedication({});
            setError('');
            await Promise.all([fetchProfile(), fetchReconciledMeds()]);
        } catch { setError(t('patient.profile.addMedFailed', 'Failed to add medication')); }
    };

    const handleDeleteMedication = async (id) => {
        if (!window.confirm(t('patient.profile.confirmRemoveMed', 'Remove this medication from your profile?'))) return;
        try {
            await patientApi.delete(`/medications/${id}`);
            await Promise.all([fetchProfile(), fetchReconciledMeds()]);
        } catch { setError(t('patient.profile.removeMedFailed', 'Failed to remove medication')); }
    };

    const handleClearAllMedications = async () => {
        const clearable = (reconciledMeds?.medications || []).filter(m => m.canDelete).length;
        if (clearable === 0) return;
        if (!window.confirm(`Remove all ${clearable} self-reported medications from your profile? This cannot be undone.`)) return;
        try {
            await patientApi.delete('/medications');
            await Promise.all([fetchProfile(), fetchReconciledMeds()]);
        } catch { setError(t('patient.profile.clearMedsFailed', 'Failed to clear medications')); }
    };

    const handleCheckInteractions = async () => {
        const allDrugs = (reconciledMeds?.medications || []).map(m => m.drugName).filter(Boolean);
        if (allDrugs.length < 2) {
            setError(t('patient.profile.needTwoMeds', 'Need at least 2 medications to check interactions'));
            return;
        }
        setCheckingInteractions(true);
        try {
            const res = await patientApi.post('/drug-interactions', { medications: allDrugs });
            setInteractionResult(res.data);
            setError('');
        } catch {
            setError(t('patient.profile.interactionFailed', 'Failed to check interactions'));
        } finally {
            setCheckingInteractions(false);
        }
    };

    const handlePrintEmergencyCard = () => {
        const cardEl = document.getElementById('emergency-card-print');
        if (!cardEl) return;
        const content = `<html><head><title>Emergency Card — ${profile?.user?.displayName || ''}</title>
            <style>body{font-family:system-ui,sans-serif;padding:24px;color:#111}
            .card{border:2px solid #ef4444;border-radius:12px;padding:24px;max-width:400px}
            h2{color:#ef4444;margin:0 0 12px}h3{margin:12px 0 4px;font-size:0.9rem;color:#666}
            .item{padding:4px 0;font-size:0.9rem}.badge{display:inline-block;padding:2px 10px;border-radius:12px;background:#fef2f2;color:#ef4444;font-weight:700;font-size:1.1rem}
            </style></head><body>${cardEl.innerHTML}</body></html>`;
        const blob = new Blob([content], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    if (loading) return <LoadingSpinner message={t('patient.profile.loading', 'Loading profile...')} />;

    if (loadError && !profile) {
        return (
            <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
                <div style={{ ...sectionStyle, textAlign: 'center', padding: '48px 24px' }}>
                    <AlertCircle size={36} style={{ color: '#ef4444' }} />
                    <p style={{ color: 'var(--text-muted)', marginTop: 12 }}>{loadError}</p>
                    <button
                        onClick={() => { fetchProfile(); fetchReconciledMeds(); }}
                        style={{
                            marginTop: 16, padding: '9px 24px', borderRadius: 8,
                            background: 'var(--primary, #E0AA3E)', color: '#000', border: 'none',
                            fontWeight: 600, cursor: 'pointer', fontSize: '0.88rem'
                        }}
                    >{t('common.tryAgain', 'Try Again')}</button>
                </div>
            </div>
        );
    }

    const allergies = profile?.allergies || [];
    const conditions = profile?.conditions || [];
    const medications = profile?.medications || [];
    const reconciled = reconciledMeds?.medications || [];
    const age = profile?.dateOfBirth && !isNaN(new Date(profile.dateOfBirth))
        ? Math.floor((Date.now() - new Date(profile.dateOfBirth)) / 31557600000)
        : null;

    return (
        <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
            {/* Header */}
            <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-main)', margin: '0 0 4px 0' }}>
                {t('patient.title', 'My Health Profile')}
            </h1>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: '0 0 2rem 0' }}>
                {t('patient.subtitle', 'Manage your personal health information')}
            </p>

            {(error || loadError) && (
                <div style={{
                    padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                    color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem'
                }}>
                    {error || loadError}
                    <button onClick={() => { setError(''); setLoadError(''); }} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button>
                </div>
            )}

            {/* ── Health Overview ──────────────────────────── */}
            <div style={{ ...sectionStyle, background: 'linear-gradient(135deg, var(--bg-surface) 0%, rgba(224,170,62,0.05) 100%)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '600', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Activity size={20} color="#E0AA3E" />
                        {t('patient.profile.overview', 'Health Overview')}
                    </h2>
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <button onClick={() => setShowEmergencyCard(v => !v)} style={{
                            display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 14px',
                            borderRadius: '8px', border: '1px solid rgba(239,68,68,0.3)',
                            backgroundColor: 'rgba(239,68,68,0.08)', color: '#ef4444',
                            fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer'
                        }}><Shield size={14} /> {t('patient.profile.emergencyCard', 'Emergency Card')}</button>
                    </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px' }}>
                    {[
                        { label: t('patient.allergies', 'Allergies'), value: allergies.length, icon: AlertTriangle, color: '#ef4444' },
                        { label: t('patient.profile.conditionsShort', 'Conditions'), value: conditions.length, icon: Heart, color: '#f59e0b' },
                        { label: t('patient.profile.medicationsShort', 'Medications'), value: medications.length, icon: Pill, color: '#22c55e' },
                        { label: t('patient.profile.myDoctors', 'My Doctors'), value: doctorsCount, icon: Stethoscope, color: '#E0AA3E' },
                    ].map((tile) => (
                        <div key={tile.label} style={{
                            padding: '14px', borderRadius: '10px', backgroundColor: 'var(--bg-page)',
                            border: '1px solid var(--border)', textAlign: 'center'
                        }}>
                            <tile.icon size={20} style={{ color: tile.color, marginBottom: '6px' }} />
                            <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--text-main)' }}>{tile.value}</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{tile.label}</div>
                        </div>
                    ))}
                </div>
                {(profile?.bloodType || profile?.dateOfBirth || profile?.gender) && (
                    <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 14px', borderRadius: '8px', backgroundColor: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.15)', flexWrap: 'wrap' }}>
                        <Droplets size={18} color="#ef4444" />
                        <span style={{ fontSize: '0.85rem', color: 'var(--text-main)' }}>
                            {t('patient.profile.bloodType', 'Blood Type')}: <strong style={{ color: '#ef4444' }}>{profile.bloodType || '—'}</strong>
                        </span>
                        {profile.gender && (
                            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                                {t('patient.profile.gender', 'Gender')}: <strong>{profile.gender}</strong>
                            </span>
                        )}
                        {age !== null && (
                            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                                {t('patient.profile.age', 'Age')}: <strong>{age}</strong>
                            </span>
                        )}
                    </div>
                )}
            </div>

            {/* ── Emergency Medical Card (collapsible) ─── */}
            {showEmergencyCard && (
                <div style={{ ...sectionStyle, borderColor: 'rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.03)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                        <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '600', color: '#ef4444', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Shield size={20} /> {t('patient.profile.emergencyCardTitle', 'Emergency Medical Card')}
                        </h2>
                        <button onClick={handlePrintEmergencyCard} style={{
                            display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 14px',
                            borderRadius: '8px', border: 'none', backgroundColor: '#ef4444', color: '#fff',
                            fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer'
                        }}><Download size={14} /> {t('patient.profile.printSave', 'Print / Save')}</button>
                    </div>
                    <div id="emergency-card-print" className="card">
                        <h2>🚨 Emergency Medical Information</h2>
                        <p><strong>{profile?.user?.displayName}</strong></p>
                        <p>Blood Type: <span className="badge">{profile?.bloodType || 'Unknown'}</span></p>
                        {profile?.emergencyContact && <p>Emergency Contact: <strong>{profile.emergencyContact}</strong> — {profile.emergencyPhone}</p>}
                        <h3>⚠️ Allergies</h3>
                        {allergies.length > 0
                            ? allergies.map(a => <div key={a.id} className="item">• {a.allergen} {a.severity ? `(${a.severity})` : ''}</div>)
                            : <div className="item">No known allergies</div>}
                        <h3>💊 Current Medications</h3>
                        {medications.length > 0
                            ? medications.map(m => <div key={m.id} className="item">• {m.drugName} {m.dosage || ''} {m.frequency || ''}</div>)
                            : <div className="item">No current medications</div>}
                        <h3>❤️ Chronic Conditions</h3>
                        {conditions.length > 0
                            ? conditions.map(c => <div key={c.id} className="item">• {c.condition}</div>)
                            : <div className="item">No chronic conditions</div>}
                    </div>
                </div>
            )}

            {/* ── Personal Information ──────────────────────── */}
            <div style={sectionStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '600', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <User size={20} color="#E0AA3E" />
                        {t('patient.personalInfo', 'Personal Information')}
                    </h2>
                    <div>
                        <button
                            onClick={() => (editing ? handleSaveProfile() : setEditing(true))}
                            disabled={saving}
                            style={{
                                display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px',
                                borderRadius: '8px', border: editing ? 'none' : '1px solid var(--border)',
                                backgroundColor: editing ? '#E0AA3E' : 'transparent',
                                color: editing ? '#000' : 'var(--text-muted)',
                                fontSize: '0.85rem', fontWeight: '600', cursor: saving ? 'wait' : 'pointer'
                            }}
                        >
                            {editing
                                ? <><Check size={15} /> {saving ? t('common.saving', 'Saving...') : t('common.save', 'Save')}</>
                                : <><Edit3 size={15} /> {t('common.edit', 'Edit')}</>}
                        </button>
                        {editing && (
                            <button
                                onClick={() => { setEditing(false); setForm(buildFormFromProfile(profile)); }}
                                style={{ marginLeft: '8px', background: 'transparent', border: '1px solid var(--border)', color: 'var(--text-muted)', borderRadius: '8px', padding: '6px 16px', cursor: 'pointer' }}
                            >{t('common.cancel', 'Cancel')}</button>
                        )}
                    </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                    {[
                        { key: 'dateOfBirth', label: t('patient.profile.dob', 'Date of Birth'), type: 'date' },
                        { key: 'gender', label: t('patient.profile.gender', 'Gender'), type: 'select', options: ['', 'MALE', 'FEMALE', 'OTHER'] },
                        { key: 'nationality', label: t('patient.profile.nationality', 'Nationality'), type: 'text' },
                        { key: 'bloodType', label: t('patient.profile.bloodType', 'Blood Type'), type: 'select', options: ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] },
                        { key: 'emergencyContact', label: t('patient.profile.emergencyContact', 'Emergency Contact'), type: 'text' },
                        { key: 'emergencyPhone', label: t('patient.profile.emergencyPhone', 'Emergency Phone'), type: 'tel' },
                    ].map(field => (
                        <div key={field.key}>
                            <label style={labelStyle}>{field.label}</label>
                            {editing ? (
                                field.type === 'select' ? (
                                    <select
                                        value={form[field.key] || ''}
                                        onChange={(e) => setForm(p => ({ ...p, [field.key]: e.target.value }))}
                                        style={{ ...inputStyle, appearance: 'auto' }}
                                    >
                                        {field.options.map(o => <option key={o} value={o}>{o || '—'}</option>)}
                                    </select>
                                ) : (
                                    <input
                                        type={field.type}
                                        value={form[field.key] || ''}
                                        onChange={(e) => setForm(p => ({ ...p, [field.key]: e.target.value }))}
                                        style={inputStyle}
                                        onFocus={(e) => { e.target.style.borderColor = '#E0AA3E'; }}
                                        onBlur={(e) => { e.target.style.borderColor = 'var(--border)'; }}
                                    />
                                )
                            ) : (
                                <div style={{ padding: '10px 0', fontSize: '0.9rem', color: 'var(--text-main)' }}>
                                    {profile?.[field.key]
                                        ? (field.key === 'dateOfBirth' ? new Date(profile[field.key]).toLocaleDateString() : profile[field.key])
                                        : '—'}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>

            {/* ── Allergies ──────────────────────────────────── */}
            <div style={sectionStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '600', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <AlertTriangle size={20} color="#ef4444" />
                        {t('patient.allergies', 'Allergies')}
                    </h2>
                    <button onClick={() => { setAddingAllergy(true); setNewAllergy({}); }} style={{
                        display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 14px',
                        borderRadius: '8px', border: 'none', backgroundColor: 'rgba(224,170,62,0.12)',
                        color: '#E0AA3E', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer'
                    }}><Plus size={14} /> {t('common.add', 'Add')}</button>
                </div>

                {addingAllergy && (
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', alignItems: 'end', flexWrap: 'wrap' }}>
                        <div style={{ flex: 2, minWidth: '160px' }}>
                            <label style={labelStyle}>{t('patient.profile.allergen', 'Allergen')}</label>
                            <input value={newAllergy.allergen || ''} onChange={(e) => setNewAllergy(p => ({ ...p, allergen: e.target.value }))} style={inputStyle} placeholder="e.g. Penicillin" />
                        </div>
                        <div style={{ flex: 1, minWidth: '120px' }}>
                            <label style={labelStyle}>{t('patient.profile.reaction', 'Reaction')}</label>
                            <input value={newAllergy.reaction || ''} onChange={(e) => setNewAllergy(p => ({ ...p, reaction: e.target.value }))} style={inputStyle} placeholder="e.g. Hives, Rash" />
                        </div>
                        <div style={{ flex: 1, minWidth: '120px' }}>
                            <label style={labelStyle}>{t('patient.profile.severity', 'Severity')}</label>
                            <select value={newAllergy.severity || ''} onChange={(e) => setNewAllergy(p => ({ ...p, severity: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                <option value="">—</option>
                                <option value="MILD">Mild</option>
                                <option value="MODERATE">Moderate</option>
                                <option value="SEVERE">Severe</option>
                            </select>
                        </div>
                        <button onClick={handleAddAllergy} style={{ padding: '10px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer' }}>{t('common.add', 'Add')}</button>
                        <button onClick={() => setAddingAllergy(false)} style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={16} /></button>
                    </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {allergies.length === 0 && <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{t('patient.profile.noAllergies', 'No allergies recorded')}</span>}
                    {allergies.map(a => (
                        <span key={a.id} style={{ ...chipStyle, borderColor: a.severity === 'SEVERE' ? '#ef4444' : 'var(--border)' }}>
                            <AlertTriangle size={13} color={a.severity === 'SEVERE' ? '#ef4444' : 'var(--text-muted)'} />
                            {a.allergen}{a.severity ? ` (${a.severity})` : ''}
                            <button onClick={() => handleDeleteAllergy(a.id)} title={t('common.remove', 'Remove')} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}><X size={13} /></button>
                        </span>
                    ))}
                </div>
            </div>

            {/* ── Chronic Conditions ─────────────────────────── */}
            <div style={sectionStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '600', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Heart size={20} color="#f59e0b" />
                        {t('patient.conditions', 'Chronic Conditions')}
                    </h2>
                    <button onClick={() => { setAddingCondition(true); setNewCondition({}); }} style={{
                        display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 14px',
                        borderRadius: '8px', border: 'none', backgroundColor: 'rgba(224,170,62,0.12)',
                        color: '#E0AA3E', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer'
                    }}><Plus size={14} /> {t('common.add', 'Add')}</button>
                </div>

                {addingCondition && (
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', alignItems: 'end', flexWrap: 'wrap' }}>
                        <div style={{ flex: 2, minWidth: '160px' }}>
                            <label style={labelStyle}>{t('patient.profile.condition', 'Condition')}</label>
                            <input value={newCondition.condition || ''} onChange={(e) => setNewCondition(p => ({ ...p, condition: e.target.value }))} style={inputStyle} placeholder="e.g. Diabetes Type 2" />
                        </div>
                        <div style={{ flex: 1, minWidth: '140px' }}>
                            <label style={labelStyle}>{t('patient.profile.diagnosed', 'Diagnosed')}</label>
                            <input type="date" value={newCondition.diagnosedDate || ''} onChange={(e) => setNewCondition(p => ({ ...p, diagnosedDate: e.target.value }))} style={inputStyle} />
                        </div>
                        <div style={{ flex: 2, minWidth: '160px' }}>
                            <label style={labelStyle}>{t('patient.profile.notes', 'Notes')}</label>
                            <textarea value={newCondition.notes || ''} onChange={(e) => setNewCondition(p => ({ ...p, notes: e.target.value }))} style={{ ...inputStyle, resize: 'vertical' }} placeholder="Notes" />
                        </div>
                        <button onClick={handleAddCondition} style={{ padding: '10px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer' }}>{t('common.add', 'Add')}</button>
                        <button onClick={() => setAddingCondition(false)} style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={16} /></button>
                    </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {conditions.length === 0 && <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{t('patient.profile.noConditions', 'No conditions recorded')}</span>}
                    {conditions.map(c => (
                        <span key={c.id} style={chipStyle}>
                            <Heart size={13} color="#f59e0b" />
                            {c.condition}{c.diagnosedDate ? ` (${new Date(c.diagnosedDate).getFullYear()})` : ''}
                            <button onClick={() => handleDeleteCondition(c.id)} title={t('common.remove', 'Remove')} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}><X size={13} /></button>
                        </span>
                    ))}
                </div>
            </div>

            {/* ── Current Medications (reconciled) ───────────── */}
            <div style={sectionStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '600', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Pill size={20} color="#22c55e" />
                        {t('patient.medications', 'Current Medications')}
                        {reconciledMeds?.summary && (
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                                ({reconciledMeds.summary.total} total · {reconciledMeds.summary.prescribed} Rx · {reconciledMeds.summary.selfReported} OTC)
                            </span>
                        )}
                    </h2>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button onClick={handleCheckInteractions} disabled={checkingInteractions} style={{
                            display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 14px',
                            borderRadius: '8px', border: '1px solid rgba(139,92,246,0.3)',
                            backgroundColor: 'rgba(139,92,246,0.08)',
                            color: '#8b5cf6', fontSize: '0.78rem', fontWeight: '600', cursor: checkingInteractions ? 'wait' : 'pointer'
                        }}>
                            <Shield size={13} /> {checkingInteractions ? t('patient.profile.checking', 'Checking...') : t('patient.profile.checkInteractions', 'Check Interactions')}
                        </button>
                        <button onClick={() => { setAddingMedication(true); setNewMedication({}); }} style={{
                            display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 14px',
                            borderRadius: '8px', border: 'none', backgroundColor: 'rgba(224,170,62,0.12)',
                            color: '#E0AA3E', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer'
                        }}><Plus size={14} /> {t('patient.profile.addMedication', 'Add Medication')}</button>
                        {reconciled.some(m => m.canDelete) && (
                            <button onClick={handleClearAllMedications} style={{
                                display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 14px',
                                borderRadius: '8px', border: '1px solid rgba(239,68,68,0.3)',
                                backgroundColor: 'rgba(239,68,68,0.06)',
                                color: '#ef4444', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer'
                            }}><Trash2 size={13} /> {t('patient.profile.clearAll', 'Clear All')}</button>
                        )}
                    </div>
                </div>

                {/* Interaction results */}
                {interactionResult && (
                    <div style={{
                        padding: '12px 16px', borderRadius: '8px', marginBottom: '12px',
                        backgroundColor: interactionResult.interactions?.length > 0 ? 'rgba(239,68,68,0.06)' : 'rgba(34,197,94,0.06)',
                        border: `1px solid ${interactionResult.interactions?.length > 0 ? 'rgba(239,68,68,0.2)' : 'rgba(34,197,94,0.2)'}`
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: interactionResult.interactions?.length ? '8px' : 0 }}>
                            {interactionResult.interactions?.length > 0
                                ? <AlertCircle size={16} color="#ef4444" />
                                : <CheckCircle size={16} color="#22c55e" />}
                            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: interactionResult.interactions?.length > 0 ? '#ef4444' : '#22c55e' }}>
                                {interactionResult.message}
                            </span>
                            <button onClick={() => setInteractionResult(null)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={14} /></button>
                        </div>
                        {(interactionResult.interactions || []).map((ix, i) => (
                            <div key={i} style={{
                                display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px',
                                borderRadius: '6px', backgroundColor: 'rgba(239,68,68,0.04)',
                                marginTop: '6px', fontSize: '0.82rem', flexWrap: 'wrap'
                            }}>
                                <span style={{
                                    padding: '2px 8px', borderRadius: 6, fontSize: '0.65rem', fontWeight: 700,
                                    backgroundColor: ix.severity === 'HIGH' ? '#ef4444' : ix.severity === 'MODERATE' ? '#f59e0b' : '#3b82f6',
                                    color: '#fff'
                                }}>{ix.severity}</span>
                                <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>{ix.drug1} × {ix.drug2}</span>
                                <span style={{ color: 'var(--text-muted)' }}>— {ix.description}</span>
                            </div>
                        ))}
                    </div>
                )}

                {/* Add self-reported medication */}
                {addingMedication && (
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', alignItems: 'end', flexWrap: 'wrap' }}>
                        <div style={{ flex: 2, minWidth: '180px' }}>
                            <label style={labelStyle}>{t('patient.profile.drugName', 'Drug Name')}</label>
                            <input value={newMedication.drugName || ''} onChange={(e) => setNewMedication(p => ({ ...p, drugName: e.target.value }))} style={inputStyle} placeholder="e.g. Vitamin D, Ibuprofen" />
                        </div>
                        <div style={{ flex: 1, minWidth: '100px' }}>
                            <label style={labelStyle}>{t('patient.profile.dosage', 'Dosage')}</label>
                            <input value={newMedication.dosage || ''} onChange={(e) => setNewMedication(p => ({ ...p, dosage: e.target.value }))} style={inputStyle} placeholder="e.g. 500mg" />
                        </div>
                        <div style={{ flex: 1, minWidth: '100px' }}>
                            <label style={labelStyle}>{t('patient.profile.frequency', 'Frequency')}</label>
                            <input value={newMedication.frequency || ''} onChange={(e) => setNewMedication(p => ({ ...p, frequency: e.target.value }))} style={inputStyle} placeholder="e.g. Twice daily" />
                        </div>
                        <button onClick={handleAddMedication} style={{ padding: '10px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer' }}>{t('common.add', 'Add')}</button>
                        <button onClick={() => setAddingMedication(false)} style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={16} /></button>
                    </div>
                )}

                {/* Reconciled list */}
                {reconciled.length === 0 && (
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                        {t('patient.profile.noMedications', 'No medications recorded')}
                    </span>
                )}
                {reconciled.map(m => {
                    const isPrescribed = m.source === 'PRESCRIBED';
                    return (
                        <div key={m.id} style={{
                            display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 12px',
                            borderRadius: '8px', backgroundColor: 'var(--bg-page)',
                            border: m.isDuplicate ? '1px solid rgba(245,158,11,0.3)' : '1px solid var(--border)',
                            marginBottom: '8px'
                        }}>
                            <Pill size={16} color={isPrescribed ? '#22c55e' : '#3b82f6'} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                    {m.drugName}
                                    <span style={{
                                        fontSize: '0.6rem', padding: '1px 8px', borderRadius: 6, fontWeight: 700,
                                        backgroundColor: isPrescribed ? 'rgba(34,197,94,0.12)' : 'rgba(59,130,246,0.12)',
                                        color: isPrescribed ? '#22c55e' : '#3b82f6'
                                    }}>
                                        {isPrescribed ? t('patient.profile.prescribed', 'Prescribed') : t('patient.profile.selfReported', 'Self-reported')}
                                    </span>
                                    {m.isDuplicate && (
                                        <span style={{ fontSize: '0.6rem', padding: '1px 8px', borderRadius: 6, fontWeight: 700, backgroundColor: 'rgba(245,158,11,0.12)', color: '#f59e0b' }}>
                                            {t('patient.profile.duplicate', 'Duplicate')}
                                        </span>
                                    )}
                                </div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                    {[m.dosage, m.frequency].filter(Boolean).join(' · ') || '—'}
                                    {isPrescribed && m.prescribedBy && <span> · by {m.prescribedBy}</span>}
                                    {m.duration && <span> · {m.duration}</span>}
                                </div>
                            </div>
                            {m.canDelete && (
                                <button
                                    onClick={() => handleDeleteMedication(m.id)}
                                    title={t('patient.profile.removeMedication', 'Remove this medication')}
                                    style={{
                                        flexShrink: 0, width: '28px', height: '28px', borderRadius: '7px',
                                        border: '1px solid rgba(239,68,68,0.25)',
                                        backgroundColor: 'rgba(239,68,68,0.06)',
                                        color: '#ef4444', cursor: 'pointer',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        transition: 'all 150ms'
                                    }}
                                    onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(239,68,68,0.15)'; e.currentTarget.style.borderColor = 'rgba(239,68,68,0.5)'; }}
                                    onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'rgba(239,68,68,0.06)'; e.currentTarget.style.borderColor = 'rgba(239,68,68,0.25)'; }}
                                ><Trash2 size={13} /></button>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* ── My Health Cards ── */}
            <div style={sectionStyle}>
                <HealthCardsSection />
            </div>

            {/* ── Health Documents quick access ──────────── */}
            <div style={sectionStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '600', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FolderOpen size={20} color="#3b82f6" />
                        {t('patient.profile.healthDocuments', 'Health Documents')}
                    </h2>
                    <button onClick={() => navigate('/health-vault')} style={{
                        display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 14px',
                        borderRadius: '8px', border: 'none', backgroundColor: 'rgba(224,170,62,0.12)',
                        color: '#E0AA3E', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer'
                    }}>
                        <FolderOpen size={14} /> {t('patient.profile.openVault', 'Open Health Vault')}
                    </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                    {[
                        { label: t('patient.profile.labResults', 'Lab Results'), icon: '🧪', desc: 'Blood work, urinalysis', path: '/health-vault' },
                        { label: t('patient.profile.imaging', 'Imaging'), icon: '📷', desc: 'X-rays, MRI, CT scans', path: '/health-vault' },
                        { label: t('patient.profile.reports', 'Reports'), icon: '📄', desc: 'Medical reports', path: '/health-vault' },
                        { label: t('patient.profile.prescriptions', 'Prescriptions'), icon: '💊', desc: 'Past prescriptions', path: '/prescriptions' },
                    ].map((item) => (
                        <div
                            key={item.label}
                            onClick={() => navigate(item.path)}
                            style={{
                                padding: '14px', borderRadius: '10px', backgroundColor: 'var(--bg-page)',
                                border: '1px solid var(--border)', cursor: 'pointer',
                                transition: 'border-color 0.15s ease'
                            }}
                            onMouseEnter={e => { e.currentTarget.style.borderColor = '#E0AA3E'; }}
                            onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; }}
                        >
                            <div style={{ fontSize: '1.5rem', marginBottom: '6px' }}>{item.icon}</div>
                            <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-main)' }}>{item.label}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>{item.desc}</div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default HealthProfilePage;
