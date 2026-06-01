import React, { useState, useEffect } from 'react';
import {
    Heart, User, Stethoscope, Check, ChevronRight, ChevronLeft,
    Pill, AlertTriangle, Activity, Search, X, Plus, Sparkles
} from 'lucide-react';
import api from '../services/api';

const STEPS = [
    { id: 'welcome', title: 'Welcome', icon: Sparkles },
    { id: 'health', title: 'Health Profile', icon: Heart },
    { id: 'doctor', title: 'Connect Doctor', icon: Stethoscope },
    { id: 'done', title: 'All Set!', icon: Check },
];

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box'
};

const PatientOnboardingWizard = () => {
    const [visible, setVisible] = useState(false);
    const [step, setStep] = useState(0);
    const [userName, setUserName] = useState('');

    // Step 2: Health quickfill
    const [allergies, setAllergies] = useState([]);
    const [conditions, setConditions] = useState([]);
    const [medications, setMedications] = useState([]);
    const [allergyInput, setAllergyInput] = useState('');
    const [conditionInput, setConditionInput] = useState('');
    const [medInput, setMedInput] = useState('');

    // Step 3: Doctor search
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [searching, setSearching] = useState(false);
    const [connectedDocs, setConnectedDocs] = useState([]);

    // Check if onboarding needed
    useEffect(() => {
        try {
            const user = JSON.parse(localStorage.getItem('user') || '{}');
            if (user.userType === 'PATIENT' && localStorage.getItem('tebrazi_onboarded') !== 'true') {
                setUserName(user.displayName || user.name || 'Patient');
                setVisible(true);
            }
        } catch { }
    }, []);

    // Load existing health data
    useEffect(() => {
        if (!visible) return;
        api.get('/patients/family').then(r => {
            const self = (r.data || []).find(m => m.relation === 'SELF');
            if (self) {
                setAllergies((self.allergies || []).map(a => a.allergyName));
                setConditions((self.conditions || []).map(c => c.conditionName));
                setMedications((self.medications || []).filter(m => m.isActive !== false).map(m => m.drugName));
            }
        }).catch(() => { });
    }, [visible]);

    const handleSearchDoctor = async () => {
        if (!searchQuery.trim()) return;
        setSearching(true);
        try {
            const res = await api.get(`/connections/search-physicians?q=${encodeURIComponent(searchQuery)}`);
            setSearchResults(res.data || []);
        } catch { setSearchResults([]); }
        finally { setSearching(false); }
    };

    const handleConnect = async (docId) => {
        try {
            await api.post('/connections', { physicianUserId: docId });
            setConnectedDocs(prev => [...prev, docId]);
        } catch { }
    };

    const handleFinish = () => {
        localStorage.setItem('tebrazi_onboarded', 'true');
        setVisible(false);
    };

    const handleSkip = () => {
        localStorage.setItem('tebrazi_onboarded', 'true');
        setVisible(false);
    };

    if (!visible) return null;

    const currentStep = STEPS[step];

    return (
        <div style={{
            position: 'fixed', inset: 0, zIndex: 9999,
            backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '20px'
        }}>
            <div style={{
                width: '100%', maxWidth: '520px',
                backgroundColor: 'var(--bg-surface)', borderRadius: '16px',
                border: '1px solid var(--border)',
                boxShadow: '0 24px 60px rgba(0,0,0,0.4)',
                overflow: 'hidden'
            }}>
                {/* Progress Bar */}
                <div style={{ height: '3px', backgroundColor: 'var(--border)' }}>
                    <div style={{
                        height: '100%', width: `${((step + 1) / STEPS.length) * 100}%`,
                        backgroundColor: '#E0AA3E', transition: 'width 0.4s ease',
                        borderRadius: '0 3px 3px 0'
                    }} />
                </div>

                {/* Step Indicators */}
                <div style={{
                    display: 'flex', justifyContent: 'center', gap: '8px',
                    padding: '16px 24px 0'
                }}>
                    {STEPS.map((s, i) => (
                        <div key={s.id} style={{
                            display: 'flex', alignItems: 'center', gap: '4px',
                            opacity: i <= step ? 1 : 0.3, fontSize: '0.72rem',
                            fontWeight: i === step ? '700' : '500',
                            color: i === step ? '#E0AA3E' : 'var(--text-muted)'
                        }}>
                            <s.icon size={12} />
                            {s.title}
                        </div>
                    ))}
                </div>

                {/* Content */}
                <div style={{ padding: '24px 28px 20px' }}>

                    {/* ─── STEP 1: Welcome ─── */}
                    {step === 0 && (
                        <div style={{ textAlign: 'center' }}>
                            <div style={{
                                width: '72px', height: '72px', borderRadius: '50%', margin: '0 auto 16px',
                                background: 'linear-gradient(135deg, rgba(224,170,62,0.2), rgba(224,170,62,0.05))',
                                display: 'flex', alignItems: 'center', justifyContent: 'center'
                            }}>
                                <Sparkles size={32} color="#E0AA3E" />
                            </div>
                            <h2 style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 8px' }}>
                                Welcome to Tebrazi, {userName.split(' ')[0]}!
                            </h2>
                            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', margin: '0 0 20px', lineHeight: '1.5' }}>
                                Let's set up your health profile in a few quick steps.
                                This helps your doctors provide better, more personalized care.
                            </p>
                            <div style={{
                                display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px',
                                padding: '16px', borderRadius: '12px',
                                backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border)'
                            }}>
                                {[
                                    { icon: Heart, label: 'Track Health', color: '#ef4444' },
                                    { icon: Stethoscope, label: 'Connect Doctors', color: '#3b82f6' },
                                    { icon: Activity, label: 'Stay Informed', color: '#22c55e' },
                                ].map((f, i) => (
                                    <div key={i} style={{ textAlign: 'center' }}>
                                        <f.icon size={20} color={f.color} style={{ marginBottom: '4px' }} />
                                        <div style={{ fontSize: '0.72rem', fontWeight: '600', color: 'var(--text-muted)' }}>{f.label}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* ─── STEP 2: Health Profile ─── */}
                    {step === 1 && (
                        <div>
                            <h2 style={{ fontSize: '1.2rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px' }}>
                                Quick Health Profile
                            </h2>
                            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '0 0 16px' }}>
                                Add your basic health info. You can always update this later.
                            </p>

                            {/* Allergies */}
                            <div style={{ marginBottom: '14px' }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '4px' }}>
                                    <AlertTriangle size={12} color="#f59e0b" /> Allergies
                                </label>
                                <div style={{ display: 'flex', gap: '6px' }}>
                                    <input value={allergyInput} onChange={e => setAllergyInput(e.target.value)}
                                        onKeyDown={e => { if (e.key === 'Enter' && allergyInput.trim()) { setAllergies(p => [...p, allergyInput.trim()]); setAllergyInput(''); } }}
                                        style={inputStyle} placeholder="e.g. Penicillin" />
                                    <button onClick={() => { if (allergyInput.trim()) { setAllergies(p => [...p, allergyInput.trim()]); setAllergyInput(''); } }}
                                        style={{ padding: '8px 12px', borderRadius: '8px', border: 'none', backgroundColor: 'rgba(245,158,11,0.1)', color: '#f59e0b', cursor: 'pointer' }}>
                                        <Plus size={16} />
                                    </button>
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                                    {allergies.map((a, i) => (
                                        <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 8px', borderRadius: '6px', backgroundColor: 'rgba(245,158,11,0.1)', color: '#f59e0b', fontSize: '0.75rem', fontWeight: '600' }}>
                                            {a}
                                            <X size={10} style={{ cursor: 'pointer' }} onClick={() => setAllergies(p => p.filter((_, j) => j !== i))} />
                                        </span>
                                    ))}
                                </div>
                            </div>

                            {/* Conditions */}
                            <div style={{ marginBottom: '14px' }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '4px' }}>
                                    <Activity size={12} color="#3b82f6" /> Conditions
                                </label>
                                <div style={{ display: 'flex', gap: '6px' }}>
                                    <input value={conditionInput} onChange={e => setConditionInput(e.target.value)}
                                        onKeyDown={e => { if (e.key === 'Enter' && conditionInput.trim()) { setConditions(p => [...p, conditionInput.trim()]); setConditionInput(''); } }}
                                        style={inputStyle} placeholder="e.g. Asthma, Diabetes" />
                                    <button onClick={() => { if (conditionInput.trim()) { setConditions(p => [...p, conditionInput.trim()]); setConditionInput(''); } }}
                                        style={{ padding: '8px 12px', borderRadius: '8px', border: 'none', backgroundColor: 'rgba(59,130,246,0.1)', color: '#3b82f6', cursor: 'pointer' }}>
                                        <Plus size={16} />
                                    </button>
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                                    {conditions.map((c, i) => (
                                        <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 8px', borderRadius: '6px', backgroundColor: 'rgba(59,130,246,0.1)', color: '#3b82f6', fontSize: '0.75rem', fontWeight: '600' }}>
                                            {c}
                                            <X size={10} style={{ cursor: 'pointer' }} onClick={() => setConditions(p => p.filter((_, j) => j !== i))} />
                                        </span>
                                    ))}
                                </div>
                            </div>

                            {/* Medications */}
                            <div>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '4px' }}>
                                    <Pill size={12} color="#22c55e" /> Current Medications
                                </label>
                                <div style={{ display: 'flex', gap: '6px' }}>
                                    <input value={medInput} onChange={e => setMedInput(e.target.value)}
                                        onKeyDown={e => { if (e.key === 'Enter' && medInput.trim()) { setMedications(p => [...p, medInput.trim()]); setMedInput(''); } }}
                                        style={inputStyle} placeholder="e.g. Metformin" />
                                    <button onClick={() => { if (medInput.trim()) { setMedications(p => [...p, medInput.trim()]); setMedInput(''); } }}
                                        style={{ padding: '8px 12px', borderRadius: '8px', border: 'none', backgroundColor: 'rgba(34,197,94,0.1)', color: '#22c55e', cursor: 'pointer' }}>
                                        <Plus size={16} />
                                    </button>
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                                    {medications.map((m, i) => (
                                        <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 8px', borderRadius: '6px', backgroundColor: 'rgba(34,197,94,0.1)', color: '#22c55e', fontSize: '0.75rem', fontWeight: '600' }}>
                                            {m}
                                            <X size={10} style={{ cursor: 'pointer' }} onClick={() => setMedications(p => p.filter((_, j) => j !== i))} />
                                        </span>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ─── STEP 3: Connect Doctor ─── */}
                    {step === 2 && (
                        <div>
                            <h2 style={{ fontSize: '1.2rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px' }}>
                                Connect with a Doctor
                            </h2>
                            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '0 0 12px' }}>
                                Search for your doctor to share health records and book appointments.
                            </p>
                            <div style={{ display: 'flex', gap: '6px', marginBottom: '12px' }}>
                                <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                                    onKeyDown={e => { if (e.key === 'Enter') handleSearchDoctor(); }}
                                    style={inputStyle} placeholder="Search by name or specialty..." />
                                <button onClick={handleSearchDoctor}
                                    style={{ padding: '8px 14px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer' }}>
                                    <Search size={16} />
                                </button>
                            </div>
                            {searching && <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem', padding: '12px' }}>Searching...</div>}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '200px', overflowY: 'auto' }}>
                                {searchResults.map(doc => (
                                    <div key={doc.id} style={{
                                        display: 'flex', alignItems: 'center', gap: '10px',
                                        padding: '10px 12px', borderRadius: '8px',
                                        backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border)'
                                    }}>
                                        <div style={{
                                            width: '36px', height: '36px', borderRadius: '10px',
                                            background: 'linear-gradient(135deg, rgba(59,130,246,0.15), rgba(59,130,246,0.05))',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                        }}>
                                            <Stethoscope size={16} color="#3b82f6" />
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                                Dr. {doc.user?.displayName || doc.displayName}
                                            </div>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                                {doc.specialty || 'General Practice'}
                                            </div>
                                        </div>
                                        <button
                                            disabled={connectedDocs.includes(doc.userId || doc.id)}
                                            onClick={() => handleConnect(doc.userId || doc.id)}
                                            style={{
                                                padding: '5px 12px', borderRadius: '6px', border: 'none', fontSize: '0.75rem', fontWeight: '600',
                                                backgroundColor: connectedDocs.includes(doc.userId || doc.id) ? 'rgba(34,197,94,0.1)' : 'rgba(224,170,62,0.1)',
                                                color: connectedDocs.includes(doc.userId || doc.id) ? '#22c55e' : '#E0AA3E',
                                                cursor: connectedDocs.includes(doc.userId || doc.id) ? 'default' : 'pointer'
                                            }}
                                        >
                                            {connectedDocs.includes(doc.userId || doc.id) ? '✓ Sent' : 'Connect'}
                                        </button>
                                    </div>
                                ))}
                                {searchResults.length === 0 && searchQuery && !searching && (
                                    <div style={{ textAlign: 'center', padding: '16px', color: 'var(--text-dim)', fontSize: '0.82rem' }}>
                                        No doctors found. Try a different name or specialty.
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ─── STEP 4: Done ─── */}
                    {step === 3 && (
                        <div style={{ textAlign: 'center' }}>
                            <div style={{
                                width: '72px', height: '72px', borderRadius: '50%', margin: '0 auto 16px',
                                background: 'linear-gradient(135deg, rgba(34,197,94,0.2), rgba(34,197,94,0.05))',
                                display: 'flex', alignItems: 'center', justifyContent: 'center'
                            }}>
                                <Check size={32} color="#22c55e" />
                            </div>
                            <h2 style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 8px' }}>
                                You're All Set!
                            </h2>
                            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', margin: '0 0 20px', lineHeight: '1.5' }}>
                                Your Tebrazi health profile is ready. You can always update your info
                                from the Settings page.
                            </p>
                            <div style={{
                                padding: '14px', borderRadius: '10px',
                                backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border)',
                                fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: '1.6'
                            }}>
                                <strong style={{ color: 'var(--text-primary)' }}>Quick Tips:</strong><br />
                                📋 View your <strong>Dashboard</strong> for health summaries<br />
                                💬 Ask questions via <strong>Health Assistant</strong><br />
                                📅 Book appointments from <strong>Appointments</strong>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '16px 28px', borderTop: '1px solid var(--border)'
                }}>
                    <button onClick={handleSkip} style={{
                        background: 'none', border: 'none', color: 'var(--text-dim)',
                        fontSize: '0.82rem', cursor: 'pointer'
                    }}>
                        Skip for now
                    </button>
                    <div style={{ display: 'flex', gap: '8px' }}>
                        {step > 0 && step < 3 && (
                            <button onClick={() => setStep(s => s - 1)} style={{
                                display: 'flex', alignItems: 'center', gap: '4px',
                                padding: '8px 16px', borderRadius: '8px',
                                border: '1px solid var(--border)', background: 'none',
                                color: 'var(--text-primary)', fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer'
                            }}>
                                <ChevronLeft size={14} /> Back
                            </button>
                        )}
                        <button onClick={step === 3 ? handleFinish : () => setStep(s => s + 1)} style={{
                            display: 'flex', alignItems: 'center', gap: '6px',
                            padding: '8px 20px', borderRadius: '8px', border: 'none',
                            backgroundColor: '#E0AA3E', color: '#000',
                            fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer'
                        }}>
                            {step === 3 ? 'Get Started' : 'Continue'}
                            {step < 3 && <ChevronRight size={14} />}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PatientOnboardingWizard;
