import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
    Heart, Droplets, AlertTriangle, Pill, Calendar,
    Plus, X, User, Phone, Shield, Edit3, Check,
    Activity, Download, Share2, FolderOpen, Stethoscope, FileText,
    AlertCircle, CheckCircle
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none',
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
    border: '1px solid var(--border)', color: 'var(--text-primary)'
};

const PatientProfilePage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState({});
    const [error, setError] = useState('');
    const [showEmergencyCard, setShowEmergencyCard] = useState(false);
    const [dashData, setDashData] = useState(null);

    // Health data add modals
    const [addingAllergy, setAddingAllergy] = useState(false);
    const [addingCondition, setAddingCondition] = useState(false);
    const [addingMedication, setAddingMedication] = useState(false);
    const [newItem, setNewItem] = useState({});

    // M3.2: Reconciled medications
    const [reconciledMeds, setReconciledMeds] = useState(null);
    const [interactionResult, setInteractionResult] = useState(null);
    const [checkingInteractions, setCheckingInteractions] = useState(false);

    const fetchProfile = useCallback(async () => {
        try {
            const res = await api.get('/patients/profile');
            setProfile(res.data);
            setForm({
                dateOfBirth: res.data.dateOfBirth ? res.data.dateOfBirth.slice(0, 10) : '',
                gender: res.data.gender || '',
                nationality: res.data.nationality || '',
                bloodType: res.data.bloodType || '',
                emergencyContact: res.data.emergencyContact || '',
                emergencyPhone: res.data.emergencyPhone || ''
            });
        } catch {
            setError('Failed to load profile');
        } finally {
            setLoading(false);
        }
    }, []);

    // Fetch dashboard stats for hero section
    useEffect(() => {
        api.get('/patients/dashboard').then(r => setDashData(r.data)).catch(() => {});
    }, []);

    // M3.2: Fetch reconciled medications
    const fetchReconciledMeds = useCallback(async () => {
        try {
            const res = await api.get('/patients/medications/reconciled');
            setReconciledMeds(res.data);
        } catch {}
    }, []);

    // `GET /patients/profile` is what lazily creates the patient_profiles row; the reconciled
    // medications read 400s with "Patient profile not found" until it exists. Sequence them so a
    // first-ever visit does not silently drop the medications panel.
    useEffect(() => {
        let alive = true;
        (async () => {
            await fetchProfile();
            if (alive) await fetchReconciledMeds();
        })();
        return () => { alive = false; };
    }, [fetchProfile, fetchReconciledMeds]);

    const handleSaveProfile = async () => {
        try {
            await api.put('/patients/profile', form);
            setEditing(false);
            fetchProfile();
        } catch {
            setError('Failed to save profile');
        }
    };

    const handleAddAllergy = async () => {
        try {
            await api.post('/patients/allergies', newItem);
            setAddingAllergy(false);
            setNewItem({});
            fetchProfile();
        } catch { setError('Failed to add allergy'); }
    };

    const handleDeleteAllergy = async (id) => {
        try {
            await api.delete(`/patients/allergies/${id}`);
            fetchProfile();
        } catch { setError('Failed to remove allergy'); }
    };

    const handleAddCondition = async () => {
        try {
            await api.post('/patients/conditions', newItem);
            setAddingCondition(false);
            setNewItem({});
            fetchProfile();
        } catch { setError('Failed to add condition'); }
    };

    const handleDeleteCondition = async (id) => {
        try {
            await api.delete(`/patients/conditions/${id}`);
            fetchProfile();
        } catch { setError('Failed to remove condition'); }
    };

    const handleAddMedication = async () => {
        try {
            await api.post('/patients/medications', newItem);
            setAddingMedication(false);
            setNewItem({});
            fetchProfile();
            fetchReconciledMeds();
        } catch { setError('Failed to add medication'); }
    };

    const handleDeleteMedication = async (id) => {
        try {
            await api.delete(`/patients/medications/${id}`);
            fetchProfile();
            fetchReconciledMeds();
        } catch { setError('Failed to remove medication'); }
    };

    // M3.2: Interaction checker
    const handleCheckInteractions = async () => {
        const allDrugs = (reconciledMeds?.medications || []).map(m => m.drugName).filter(Boolean);
        if (allDrugs.length < 2) { setError('Need at least 2 medications to check interactions'); return; }
        setCheckingInteractions(true);
        try {
            const res = await api.post('/prescriptions/check-interactions', { medications: allDrugs });
            setInteractionResult(res.data);
        } catch { setError('Failed to check interactions'); }
        finally { setCheckingInteractions(false); }
    };

    const handlePrintEmergencyCard = () => {
        const cardEl = document.getElementById('emergency-card-print');
        if (!cardEl) return;
        const w = window.open('', '_blank', 'width=500,height=700');
        w.document.write(`<html><head><title>Emergency Card — ${profile?.user?.displayName}</title>
            <style>body{font-family:system-ui,sans-serif;padding:24px;color:#111}
            .card{border:2px solid #ef4444;border-radius:12px;padding:24px;max-width:400px}
            h2{color:#ef4444;margin:0 0 12px}h3{margin:12px 0 4px;font-size:0.9rem;color:#666}
            .item{padding:4px 0;font-size:0.9rem}.badge{display:inline-block;padding:2px 10px;border-radius:12px;background:#fef2f2;color:#ef4444;font-weight:700;font-size:1.1rem}
            </style></head><body>${cardEl.innerHTML}</body></html>`);
        w.document.close();
        w.print();
    };

    if (loading) return <LoadingSpinner message="Loading profile..." />;

    const allergiesCount = profile?.allergies?.length || 0;
    const conditionsCount = profile?.conditions?.length || 0;
    const medsCount = profile?.medications?.length || 0;
    const doctorsCount = dashData?.stats?.totalDoctors || 0;

    return (
        <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
            {/* Header */}
            <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px 0' }}>
                {t('patient.title', 'My Health Profile')}
            </h1>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: '0 0 2rem 0' }}>
                {t('patient.subtitle', 'Manage your personal health information')}
            </p>

            {error && (
                <div style={{
                    padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                    color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem'
                }}>{error}<button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button></div>
            )}

            {/* ── PB1: Health Summary Hero ──────────────────── */}
            <div style={{ ...sectionStyle, background: 'linear-gradient(135deg, var(--bg-surface) 0%, rgba(224,170,62,0.05) 100%)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Activity size={20} color="#E0AA3E" />
                        Health Overview
                    </h2>
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <button onClick={() => setShowEmergencyCard(!showEmergencyCard)} style={{
                            display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 14px',
                            borderRadius: '8px', border: '1px solid rgba(239,68,68,0.3)',
                            backgroundColor: 'rgba(239,68,68,0.08)', color: '#ef4444',
                            fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer'
                        }}><Shield size={14} /> Emergency Card</button>
                    </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px' }}>
                    {[
                        { label: 'Allergies', value: allergiesCount, icon: AlertTriangle, color: '#ef4444' },
                        { label: 'Conditions', value: conditionsCount, icon: Heart, color: '#f59e0b' },
                        { label: 'Medications', value: medsCount, icon: Pill, color: '#22c55e' },
                        { label: 'My Doctors', value: doctorsCount, icon: Stethoscope, color: '#E0AA3E' },
                    ].map((s, i) => (
                        <div key={i} style={{
                            padding: '14px', borderRadius: '10px', backgroundColor: 'var(--bg-page)',
                            border: '1px solid var(--border)', textAlign: 'center'
                        }}>
                            <s.icon size={20} style={{ color: s.color, marginBottom: '6px' }} />
                            <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--text-primary)' }}>{s.value}</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{s.label}</div>
                        </div>
                    ))}
                </div>
                {profile?.bloodType && (
                    <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 14px', borderRadius: '8px', backgroundColor: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.15)' }}>
                        <Droplets size={18} color="#ef4444" />
                        <span style={{ fontSize: '0.85rem', color: 'var(--text-primary)' }}>Blood Type: <strong style={{ color: '#ef4444' }}>{profile.bloodType}</strong></span>
                        {profile.gender && <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginLeft: '12px' }}>Gender: <strong>{profile.gender}</strong></span>}
                        {profile.dateOfBirth && <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginLeft: '12px' }}>Age: <strong>{Math.floor((Date.now() - new Date(profile.dateOfBirth)) / 31557600000)}</strong></span>}
                    </div>
                )}
            </div>

            {/* ── PB5: Emergency Medical Card (collapsible) ─── */}
            {showEmergencyCard && (
                <div style={{ ...sectionStyle, borderColor: 'rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.03)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                        <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '600', color: '#ef4444', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Shield size={20} /> Emergency Medical Card
                        </h2>
                        <button onClick={handlePrintEmergencyCard} style={{
                            display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 14px',
                            borderRadius: '8px', border: 'none', backgroundColor: '#ef4444', color: '#fff',
                            fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer'
                        }}><Download size={14} /> Print / Save</button>
                    </div>
                    <div id="emergency-card-print" className="card">
                        <h2>🚨 Emergency Medical Information</h2>
                        <p><strong>{profile?.user?.displayName}</strong></p>
                        <p>Blood Type: <span className="badge">{profile?.bloodType || 'Unknown'}</span></p>
                        {profile?.emergencyContact && <p>Emergency Contact: <strong>{profile.emergencyContact}</strong> — {profile.emergencyPhone}</p>}
                        <h3>⚠️ Allergies</h3>
                        {(profile?.allergies || []).length > 0
                            ? profile.allergies.map(a => <div key={a.id} className="item">• {a.allergen} {a.severity ? `(${a.severity})` : ''}</div>)
                            : <div className="item">No known allergies</div>}
                        <h3>💊 Current Medications</h3>
                        {(profile?.medications || []).length > 0
                            ? profile.medications.map(m => <div key={m.id} className="item">• {m.drugName} {m.dosage || ''} {m.frequency || ''}</div>)
                            : <div className="item">No current medications</div>}
                        <h3>❤️ Chronic Conditions</h3>
                        {(profile?.conditions || []).length > 0
                            ? profile.conditions.map(c => <div key={c.id} className="item">• {c.condition}</div>)
                            : <div className="item">No chronic conditions</div>}
                    </div>
                </div>
            )}

            {/* ── Personal Details ──────────────────────────── */}
            <div style={sectionStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <User size={20} color="#E0AA3E" />
                        {t('patient.personalInfo', 'Personal Information')}
                    </h2>
                    <button onClick={() => editing ? handleSaveProfile() : setEditing(true)} style={{
                        display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px',
                        borderRadius: '8px', border: editing ? 'none' : '1px solid var(--border)',
                        backgroundColor: editing ? '#E0AA3E' : 'transparent',
                        color: editing ? '#000' : 'var(--text-muted)',
                        fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer'
                    }}>
                        {editing ? <><Check size={15} /> Save</> : <><Edit3 size={15} /> Edit</>}
                    </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                    {[
                        { key: 'dateOfBirth', label: 'Date of Birth', type: 'date' },
                        { key: 'gender', label: 'Gender', type: 'select', options: ['', 'MALE', 'FEMALE'] },
                        { key: 'nationality', label: 'Nationality', type: 'text' },
                        { key: 'bloodType', label: 'Blood Type', type: 'select', options: ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] },
                        { key: 'emergencyContact', label: 'Emergency Contact', type: 'text' },
                        { key: 'emergencyPhone', label: 'Emergency Phone', type: 'tel' },
                    ].map(field => (
                        <div key={field.key}>
                            <label style={labelStyle}>{field.label}</label>
                            {editing ? (
                                field.type === 'select' ? (
                                    <select value={form[field.key]} onChange={(e) => setForm(p => ({ ...p, [field.key]: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                        {field.options.map(o => <option key={o} value={o}>{o || '—'}</option>)}
                                    </select>
                                ) : (
                                    <input type={field.type} value={form[field.key]} onChange={(e) => setForm(p => ({ ...p, [field.key]: e.target.value }))} style={inputStyle}
                                        onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                        onBlur={(e) => e.target.style.borderColor = 'var(--border)'} />
                                )
                            ) : (
                                <div style={{ padding: '10px 0', fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                                    {profile?.[field.key] ? (field.key === 'dateOfBirth' ? new Date(profile[field.key]).toLocaleDateString() : profile[field.key]) : '—'}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>

            {/* ── Allergies ──────────────────────────────────── */}
            <div style={sectionStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <AlertTriangle size={20} color="#ef4444" />
                        {t('patient.allergies', 'Allergies')}
                    </h2>
                    <button onClick={() => { setAddingAllergy(true); setNewItem({}); }} style={{
                        display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 14px',
                        borderRadius: '8px', border: 'none', backgroundColor: 'rgba(224,170,62,0.12)',
                        color: '#E0AA3E', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer'
                    }}><Plus size={14} /> Add</button>
                </div>

                {addingAllergy && (
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', alignItems: 'end' }}>
                        <div style={{ flex: 2 }}><label style={labelStyle}>Allergen</label>
                            <input value={newItem.allergen || ''} onChange={(e) => setNewItem(p => ({ ...p, allergen: e.target.value }))} style={inputStyle} placeholder="e.g. Penicillin" /></div>
                        <div style={{ flex: 1 }}><label style={labelStyle}>Severity</label>
                            <select value={newItem.severity || ''} onChange={(e) => setNewItem(p => ({ ...p, severity: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                <option value="">—</option><option value="MILD">Mild</option><option value="MODERATE">Moderate</option><option value="SEVERE">Severe</option>
                            </select></div>
                        <button onClick={handleAddAllergy} style={{ padding: '10px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer' }}>Add</button>
                        <button onClick={() => setAddingAllergy(false)} style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={16} /></button>
                    </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {(profile?.allergies || []).length === 0 && <span style={{ color: 'var(--text-dim)', fontSize: '0.85rem' }}>No allergies recorded</span>}
                    {(profile?.allergies || []).map(a => (
                        <span key={a.id} style={{ ...chipStyle, borderColor: a.severity === 'SEVERE' ? '#ef4444' : 'var(--border)' }}>
                            <AlertTriangle size={13} color={a.severity === 'SEVERE' ? '#ef4444' : 'var(--text-muted)'} />
                            {a.allergen}{a.severity ? ` (${a.severity})` : ''}
                            <button onClick={() => handleDeleteAllergy(a.id)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 0 }}><X size={13} /></button>
                        </span>
                    ))}
                </div>
            </div>

            {/* ── Chronic Conditions ─────────────────────────── */}
            <div style={sectionStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Heart size={20} color="#f59e0b" />
                        {t('patient.conditions', 'Chronic Conditions')}
                    </h2>
                    <button onClick={() => { setAddingCondition(true); setNewItem({}); }} style={{
                        display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 14px',
                        borderRadius: '8px', border: 'none', backgroundColor: 'rgba(224,170,62,0.12)',
                        color: '#E0AA3E', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer'
                    }}><Plus size={14} /> Add</button>
                </div>

                {addingCondition && (
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', alignItems: 'end' }}>
                        <div style={{ flex: 2 }}><label style={labelStyle}>Condition</label>
                            <input value={newItem.condition || ''} onChange={(e) => setNewItem(p => ({ ...p, condition: e.target.value }))} style={inputStyle} placeholder="e.g. Diabetes Type 2" /></div>
                        <div style={{ flex: 1 }}><label style={labelStyle}>Diagnosed</label>
                            <input type="date" value={newItem.diagnosedDate || ''} onChange={(e) => setNewItem(p => ({ ...p, diagnosedDate: e.target.value }))} style={inputStyle} /></div>
                        <button onClick={handleAddCondition} style={{ padding: '10px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer' }}>Add</button>
                        <button onClick={() => setAddingCondition(false)} style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={16} /></button>
                    </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {(profile?.conditions || []).length === 0 && <span style={{ color: 'var(--text-dim)', fontSize: '0.85rem' }}>No conditions recorded</span>}
                    {(profile?.conditions || []).map(c => (
                        <span key={c.id} style={chipStyle}>
                            <Heart size={13} color="#f59e0b" />
                            {c.condition}{c.diagnosedDate ? ` (${new Date(c.diagnosedDate).getFullYear()})` : ''}
                            <button onClick={() => handleDeleteCondition(c.id)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 0 }}><X size={13} /></button>
                        </span>
                    ))}
                </div>
            </div>

            {/* ── Current Medications — M3.2 Reconciled View ───────────── */}
            <div style={sectionStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Pill size={20} color="#22c55e" />
                        {t('patient.medications', 'Current Medications')}
                        {reconciledMeds?.summary && (
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                                ({reconciledMeds.summary.total} total · {reconciledMeds.summary.prescribed} Rx · {reconciledMeds.summary.selfReported} OTC)
                            </span>
                        )}
                    </h2>
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <button onClick={handleCheckInteractions} disabled={checkingInteractions} style={{
                            display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 14px',
                            borderRadius: '8px', border: '1px solid rgba(139,92,246,0.3)',
                            backgroundColor: 'rgba(139,92,246,0.08)',
                            color: '#8b5cf6', fontSize: '0.78rem', fontWeight: '600', cursor: checkingInteractions ? 'wait' : 'pointer'
                        }}><Shield size={13} /> {checkingInteractions ? 'Checking...' : 'Check Interactions'}</button>
                        <button onClick={() => { setAddingMedication(true); setNewItem({}); }} style={{
                            display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 14px',
                            borderRadius: '8px', border: 'none', backgroundColor: 'rgba(224,170,62,0.12)',
                            color: '#E0AA3E', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer'
                        }}><Plus size={14} /> Add OTC / Supplement</button>
                    </div>
                </div>

                {/* Interaction Results */}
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
                            <button onClick={() => setInteractionResult(null)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}><X size={14} /></button>
                        </div>
                        {interactionResult.interactions?.map((ix, i) => (
                            <div key={i} style={{
                                display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px',
                                borderRadius: '6px', backgroundColor: 'rgba(239,68,68,0.04)',
                                marginTop: '6px', fontSize: '0.82rem'
                            }}>
                                <span style={{
                                    padding: '2px 8px', borderRadius: 6, fontSize: '0.65rem', fontWeight: 700,
                                    backgroundColor: ix.severity === 'HIGH' ? '#ef4444' : ix.severity === 'MODERATE' ? '#f59e0b' : '#3b82f6',
                                    color: '#fff'
                                }}>{ix.severity}</span>
                                <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{ix.drug1} × {ix.drug2}</span>
                                <span style={{ color: 'var(--text-muted)' }}>— {ix.description}</span>
                            </div>
                        ))}
                    </div>
                )}

                {/* Add Self-Reported Medication Form */}
                {addingMedication && (
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', alignItems: 'end', flexWrap: 'wrap' }}>
                        <div style={{ flex: 2, minWidth: '180px' }}><label style={labelStyle}>Drug Name</label>
                            <input value={newItem.drugName || ''} onChange={(e) => setNewItem(p => ({ ...p, drugName: e.target.value }))} style={inputStyle} placeholder="e.g. Vitamin D, Ibuprofen" /></div>
                        <div style={{ flex: 1, minWidth: '100px' }}><label style={labelStyle}>Dosage</label>
                            <input value={newItem.dosage || ''} onChange={(e) => setNewItem(p => ({ ...p, dosage: e.target.value }))} style={inputStyle} placeholder="e.g. 500mg" /></div>
                        <div style={{ flex: 1, minWidth: '100px' }}><label style={labelStyle}>Frequency</label>
                            <input value={newItem.frequency || ''} onChange={(e) => setNewItem(p => ({ ...p, frequency: e.target.value }))} style={inputStyle} placeholder="e.g. Twice daily" /></div>
                        <button onClick={handleAddMedication} style={{ padding: '10px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer' }}>Add</button>
                        <button onClick={() => setAddingMedication(false)} style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={16} /></button>
                    </div>
                )}

                {/* Reconciled Medication List */}
                {(reconciledMeds?.medications || []).length === 0 && <span style={{ color: 'var(--text-dim)', fontSize: '0.85rem' }}>No medications recorded</span>}
                {(reconciledMeds?.medications || []).map(m => {
                    const isPrescribed = m.source === 'PRESCRIBED';
                    return (
                        <div key={m.id} style={{
                            display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 12px',
                            borderRadius: '8px', backgroundColor: 'var(--bg-page)',
                            border: m.isDuplicate ? '1px solid rgba(245,158,11,0.3)' : '1px solid var(--border-subtle, var(--border))',
                            marginBottom: '8px'
                        }}>
                            <Pill size={16} color={isPrescribed ? '#22c55e' : '#3b82f6'} />
                            <div style={{ flex: 1 }}>
                                <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    {m.drugName}
                                    <span style={{
                                        fontSize: '0.6rem', padding: '1px 8px', borderRadius: 6, fontWeight: 700,
                                        backgroundColor: isPrescribed ? 'rgba(34,197,94,0.12)' : 'rgba(59,130,246,0.12)',
                                        color: isPrescribed ? '#22c55e' : '#3b82f6'
                                    }}>
                                        {isPrescribed ? 'Prescribed' : 'Self-reported'}
                                    </span>
                                    {m.isDuplicate && (
                                        <span style={{ fontSize: '0.6rem', padding: '1px 8px', borderRadius: 6, fontWeight: 700, backgroundColor: 'rgba(245,158,11,0.12)', color: '#f59e0b' }}>Duplicate</span>
                                    )}
                                </div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                    {[m.dosage, m.frequency].filter(Boolean).join(' · ') || '—'}
                                    {isPrescribed && m.prescribedBy && <span> · by {m.prescribedBy}</span>}
                                    {m.duration && <span> · {m.duration}</span>}
                                </div>
                            </div>
                            {m.canDelete && (
                                <button onClick={() => handleDeleteMedication(m.id)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '4px' }}><X size={15} /></button>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* ── PB6: Health Documents Quick Access ──────── */}
            <div style={sectionStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FolderOpen size={20} color="#3b82f6" />
                        Health Documents
                    </h2>
                    <button onClick={() => navigate('/health-vault')} style={{
                        display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 14px',
                        borderRadius: '8px', border: 'none', backgroundColor: 'rgba(224,170,62,0.12)',
                        color: '#E0AA3E', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer'
                    }}>
                        <FolderOpen size={14} /> Open Health Vault
                    </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                    {[
                        { label: 'Lab Results', icon: '🧪', desc: 'Blood work, urinalysis', path: '/health-vault' },
                        { label: 'Imaging', icon: '📷', desc: 'X-rays, MRI, CT scans', path: '/health-vault' },
                        { label: 'Reports', icon: '📄', desc: 'Medical reports', path: '/health-vault' },
                        { label: 'Prescriptions', icon: '💊', desc: 'Past prescriptions', path: '/prescriptions' },
                    ].map((item, i) => (
                        <div key={i} onClick={() => navigate(item.path)} style={{
                            padding: '14px', borderRadius: '10px', backgroundColor: 'var(--bg-page)',
                            border: '1px solid var(--border)', cursor: 'pointer',
                            transition: 'border-color 0.15s ease'
                        }}
                        onMouseEnter={e => e.currentTarget.style.borderColor = '#E0AA3E'}
                        onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}>
                            <div style={{ fontSize: '1.5rem', marginBottom: '6px' }}>{item.icon}</div>
                            <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)' }}>{item.label}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>{item.desc}</div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default PatientProfilePage;
