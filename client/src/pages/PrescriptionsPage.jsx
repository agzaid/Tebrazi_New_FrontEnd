import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Pill, Send, Clock, CheckCircle, Package,
    AlertTriangle, ChevronRight, ChevronDown, Calendar, User,
    Stethoscope, Plus, X, FileDown, Search, ArrowUpDown,
    RefreshCw, Users, Filter, Shield, ClipboardList, UserPlus, Bell, BellRing,
    Ban, Play, Globe
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';

const STATUS_CONFIG = {
    SIGNED: { label: 'Signed', color: '#3b82f6', icon: Clock },
    SENT: { label: 'Sent', color: '#22c55e', icon: Send },
    DISPENSED: { label: 'Dispensed', color: '#a855f7', icon: Package },
    EXTERNAL: { label: 'Self-Logged', color: '#f59e0b', icon: Globe }
};

const SEVERITY_COLORS = {
    HIGH: '#ef4444', MODERATE: '#f59e0b', LOW: '#3b82f6'
};

const PrescriptionsPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [prescriptions, setPrescriptions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');


    const userType = JSON.parse(localStorage.getItem('user') || '{}').userType;
    const isPhysician = userType === 'PHYSICIAN';

    // A2: Search + Status Filter
    const [searchQuery, setSearchQuery] = useState('');
    const [statusTab, setStatusTab] = useState('all');
    // A3: Expandable rows
    const [expandedRx, setExpandedRx] = useState(null);
    // A4: Batch selection
    const [selected, setSelected] = useState(new Set());
    // A5: Sort
    const [sortBy, setSortBy] = useState('newest');
    // P2: Doctor filter
    const [doctorFilter, setDoctorFilter] = useState(null);
    // P3: Family member filter
    const [memberFilter, setMemberFilter] = useState(null);
    // P11: Refill loading
    const [refillLoading, setRefillLoading] = useState(null);
    // Drug interaction checker
    const [interactions, setInteractions] = useState(null);
    const [checkingInteractions, setCheckingInteractions] = useState(false);
    // Reconciled medications
    const [reconciledMeds, setReconciledMeds] = useState(null);
    const [showReconciled, setShowReconciled] = useState(false);
    const [addingSelfMed, setAddingSelfMed] = useState(false);
    const [selfMedForm, setSelfMedForm] = useState({ drugName: '', dosage: '', frequency: '', prescribedBy: '' });
    // Pill reminder
    const [settingReminder, setSettingReminder] = useState(null); // med id
    const [firstDoseTime, setFirstDoseTime] = useState('08:00');
    const [reminderSuccess, setReminderSuccess] = useState(null);
    // Medication reminders status tracking
    const [medReminders, setMedReminders] = useState({}); // { drugName: { count, reminders[] } }
    const [reminderActionLoading, setReminderActionLoading] = useState(null);
    // Medication stop/resume loading
    const [medActionLoading, setMedActionLoading] = useState(null);

    const fetchPrescriptions = useCallback(async () => {
        try {
            const res = await api.get('/prescriptions');
            setPrescriptions(res.data);
        } catch { setError('Failed to load prescriptions'); }
        finally { setLoading(false); }
    }, []);

    useEffect(() => { fetchPrescriptions(); }, [fetchPrescriptions]);

    // Fetch active medication reminders to show status badges
    const fetchMedReminders = useCallback(async () => {
        if (isPhysician) return;
        try {
            const res = await api.get('/reminders', { params: { type: 'MEDICATION', status: 'ACTIVE' } });
            const byDrug = {};
            (res.data || []).forEach(r => {
                let drugName = r.title?.replace(/^💊\s*/, '').replace(/\s*\(Dose \d+\/\d+\)$/, '') || '';
                // Also try extracting from notes JSON
                if (r.notes) {
                    try {
                        const parsed = JSON.parse(r.notes);
                        if (parsed.drugName) drugName = parsed.drugName;
                    } catch {}
                }
                if (!byDrug[drugName]) byDrug[drugName] = { count: 0, reminders: [] };
                byDrug[drugName].count++;
                byDrug[drugName].reminders.push(r);
            });
            setMedReminders(byDrug);
        } catch { /* non-critical */ }
    }, [isPhysician]);

    useEffect(() => { fetchMedReminders(); }, [fetchMedReminders]);

    // Pause all reminders for a specific drug
    const handlePauseReminders = async (drugName) => {
        const drugReminders = medReminders[drugName]?.reminders || [];
        if (!drugReminders.length) return;
        setReminderActionLoading(drugName);
        try {
            for (const r of drugReminders) {
                await api.put(`/reminders/${r.id}/dismiss`);
            }
            fetchMedReminders();
        } catch { setError('Failed to pause reminders'); }
        finally { setReminderActionLoading(null); }
    };

    // Resume reminders for a drug by re-creating schedule
    const handleResumeReminders = async (med) => {
        if (!med.frequency) return;
        setReminderActionLoading(med.drugName);
        try {
            await api.post('/reminders/medication-schedule', {
                drugName: med.drugName,
                dosage: med.dosage || '',
                frequency: med.frequency,
                firstDoseTime: '08:00',
                medicationId: med.id
            });
            fetchMedReminders();
        } catch { setError('Failed to resume reminders'); }
        finally { setReminderActionLoading(null); }
    };

    // Fetch external visit medications for patients
    const [externalVisits, setExternalVisits] = useState([]);
    useEffect(() => {
        if (!isPhysician) {
            api.get('/patients/external-visits')
                .then(res => setExternalVisits(res.data || []))
                .catch(() => {});
        }
    }, [isPhysician]);

    // Normalize external visit meds to look like prescription cards
    const externalRxCards = externalVisits
        .filter(ev => ev.medications && ev.medications.length > 0)
        .map(ev => ({
            id: `ext-${ev.id}`,
            _source: 'EXTERNAL_VISIT',
            status: 'EXTERNAL',
            medications: (ev.medications || []).map(m => ({
                drugName: m.drugName || '', dosage: m.dosage || '',
                frequency: m.frequency || '', duration: m.duration || '',
                instructions: ''
            })),
            notes: ev.notes || null,
            createdAt: ev.createdAt,
            visit: {
                chiefComplaint: ev.chiefComplaint,
                visitDate: ev.visitDate,
                clinic: { name: ev.clinicName || '' }
            },
            physician: {
                specialty: ev.specialty || '',
                user: { displayName: ev.doctorName }
            },
            subprofile: ev.subprofile || null,
            refillStatus: null, refillRequestedAt: null, signedAt: null, sentToPatientAt: null
        }));

    // Merge clinical + external prescriptions
    const allPrescriptions = [...prescriptions, ...(!isPhysician ? externalRxCards : [])];

    // Fetch reconciled medications for patient
    const fetchReconciled = useCallback(async () => {
        try {
            const res = await api.get('/patients/medications/reconciled');
            setReconciledMeds(res.data);
        } catch { /* non-critical */ }
    }, []);

    useEffect(() => { if (!isPhysician) fetchReconciled(); }, [isPhysician, fetchReconciled]);

    // Add self-reported medication
    const handleAddSelfMed = async () => {
        if (!selfMedForm.drugName.trim()) return;
        try {
            await api.post('/patients/medications', selfMedForm);
            const hadFrequency = !!selfMedForm.frequency.trim();
            setSelfMedForm({ drugName: '', dosage: '', frequency: '', prescribedBy: '' });
            setAddingSelfMed(false);
            fetchReconciled();
            if (hadFrequency) fetchMedReminders(); // Refresh badges — server auto-created reminders
        } catch (err) { setError(err.response?.data?.error || 'Failed to add medication'); }
    };

    const handleRemoveSelfMed = async (id) => {
        try {
            await api.delete(`/patients/medications/${id}`);
            fetchReconciled();
        } catch { setError('Failed to remove medication'); }
    };

    // Pill reminder — auto-schedule doses
    const handleSetReminder = async (med) => {
        if (!med.frequency) { setError('This medication has no frequency set — add a frequency first'); return; }
        try {
            const res = await api.post('/reminders/medication-schedule', {
                drugName: med.drugName,
                dosage: med.dosage || '',
                frequency: med.frequency,
                firstDoseTime,
                medicationId: med.id
            });
            setSettingReminder(null);
            setReminderSuccess(res.data.schedule);
            setTimeout(() => setReminderSuccess(null), 6000);
            fetchMedReminders(); // Refresh reminder status badges
        } catch (err) { setError(err.response?.data?.error || 'Failed to set reminder'); }
    };

    const handleSend = async (id, e) => {
        e.stopPropagation();
        try {
            await api.put(`/prescriptions/${id}/send`);
            fetchPrescriptions();
        } catch (err) { setError(err.response?.data?.error || 'Failed to send'); }
    };

    const handleDownloadPDF = async (id, e) => {
        e.stopPropagation();
        try {
            const res = await api.get(`/prescriptions/${id}/pdf`, { responseType: 'text' });
            const w = window.open('', '_blank');
            w.document.write(res.data);
            w.document.close();
        } catch { setError('Failed to generate PDF'); }
    };

    const handleDispense = async (id, e) => {
        e.stopPropagation();
        try {
            await api.put(`/prescriptions/${id}/dispense`);
            fetchPrescriptions();
        } catch (err) { setError(err.response?.data?.error || 'Failed to dispense'); }
    };

    // P11: Refill request from standalone page
    const handleRefillRequest = async (id, e) => {
        e.stopPropagation();
        setRefillLoading(id);
        try {
            await api.post(`/prescriptions/${id}/refill-request`, {});
            fetchPrescriptions();
        } catch (err) { setError(err.response?.data?.error || 'Failed to request refill'); }
        finally { setRefillLoading(null); }
    };

    // Drug interaction checker — backend auto-discovers all active medications
    const handleCheckInteractions = async () => {
        setCheckingInteractions(true);
        try {
            // Send empty medications — backend pulls all active drugs from
            // prescriptions + family health profile automatically
            const res = await api.post('/prescriptions/check-interactions', {});
            setInteractions(res.data);
        } catch { setError('Failed to check interactions'); }
        finally { setCheckingInteractions(false); }
    };

    // Stop/Resume medication handlers for patients
    const handleStopMedication = async (rxId, medIndex, e) => {
        e.stopPropagation();
        setMedActionLoading(`${rxId}-${medIndex}`);
        try {
            await api.put(`/prescriptions/${rxId}/stop-medication`, { medicationIndex: medIndex });
            fetchPrescriptions();
        } catch (err) { setError(err.response?.data?.error || 'Failed to stop medication'); }
        finally { setMedActionLoading(null); }
    };

    const handleResumeMedication = async (rxId, medIndex, e) => {
        e.stopPropagation();
        setMedActionLoading(`${rxId}-${medIndex}`);
        try {
            await api.put(`/prescriptions/${rxId}/resume-medication`, { medicationIndex: medIndex });
            fetchPrescriptions();
        } catch (err) { setError(err.response?.data?.error || 'Failed to resume medication'); }
        finally { setMedActionLoading(null); }
    };

    // A4: Batch send
    const handleBatchSend = async () => {
        for (const id of selected) {
            const rx = prescriptions.find(p => p.id === id);
            if (rx?.status === 'SIGNED') {
                try { await api.put(`/prescriptions/${id}/send`); } catch {}
            }
        }
        setSelected(new Set());
        fetchPrescriptions();
    };
    const toggleSelect = (id, e) => {
        e.stopPropagation();
        setSelected(prev => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });
    };

    // A1: Stats
    const stats = {
        total: allPrescriptions.length,
        pendingSend: allPrescriptions.filter(p => p.status === 'SIGNED').length,
        sent: allPrescriptions.filter(p => p.status === 'SENT').length,
        dispensed: allPrescriptions.filter(p => p.status === 'DISPENSED').length,
        external: externalRxCards.length,
    };

    // A2+A5+P2+P3: Filtered & sorted list
    const filteredRx = allPrescriptions
        .filter(rx => {
            const matchTab = statusTab === 'all' || rx.status === statusTab.toUpperCase();
            const q = searchQuery.toLowerCase();
            const meds = Array.isArray(rx.medications) ? rx.medications : [];
            const drugMatch = meds.some(m => (m.drugName || m || '').toString().toLowerCase().includes(q));
            const matchSearch = !q || drugMatch || (rx.patientName || '').toLowerCase().includes(q) || (rx.visit?.chiefComplaint || '').toLowerCase().includes(q) || (rx.physician?.user?.displayName || '').toLowerCase().includes(q);
            // P2: Doctor filter
            if (doctorFilter && rx.physician?.user?.displayName !== doctorFilter) return false;
            // P3: Member filter
            if (memberFilter && rx.subprofile?.id !== memberFilter) return false;
            return matchTab && matchSearch;
        })
        .sort((a, b) => {
            if (sortBy === 'oldest') return new Date(a.createdAt) - new Date(b.createdAt);
            if (sortBy === 'patient') return (a.patientName || '').localeCompare(b.patientName || '');
            return new Date(b.createdAt) - new Date(a.createdAt);
        });

    // P2: Unique doctors for filter
    const uniqueDoctors = [...new Set(allPrescriptions.map(rx => rx.physician?.user?.displayName).filter(Boolean))];
    // P3: Unique family members
    const uniqueMembers = [...new Map(allPrescriptions.filter(rx => rx.subprofile).map(rx => [rx.subprofile.id || rx.subprofile.name, rx.subprofile]).filter(([k]) => k)).values()];

    if (loading) return <LoadingSpinner message="Loading prescriptions..." />;

    return (
        <div style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px 0' }}>
                        {t('prescriptions.title', 'Prescriptions')}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        {isPhysician
                            ? t('prescriptions.physSubtitle', 'Manage and send prescriptions')
                            : t('prescriptions.patSubtitle', 'Prescriptions from your doctors and self-logged visits')}
                    </p>
                </div>
                {prescriptions.length > 0 && (
                    <button onClick={handleCheckInteractions} disabled={checkingInteractions} style={{
                        display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 18px',
                        borderRadius: '10px', border: '1px solid rgba(139,92,246,0.3)',
                        backgroundColor: interactions ? 'rgba(139,92,246,0.08)' : 'transparent',
                        color: '#a855f7', fontSize: '0.82rem', fontWeight: '600',
                        cursor: checkingInteractions ? 'not-allowed' : 'pointer',
                        opacity: checkingInteractions ? 0.7 : 1
                    }}>
                        <Shield size={15} /> {checkingInteractions ? 'Checking...' : 'Check Drug Interactions'}
                    </button>
                )}
            </div>

            {/* Drug Interaction Results Panel */}
            {interactions && (
                <div style={{ marginBottom: '16px', borderRadius: '12px', border: '1px solid var(--border)', overflow: 'hidden' }}>
                    <div style={{
                        padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        backgroundColor: interactions.interactions?.length > 0 ? 'rgba(239,68,68,0.04)' : 'rgba(34,197,94,0.04)'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {interactions.interactions?.length > 0
                                ? <AlertTriangle size={16} color="#ef4444" />
                                : <CheckCircle size={16} color="#22c55e" />}
                            <span style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                {interactions.message || `${interactions.interactions?.length || 0} interaction(s) found`}
                            </span>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                                ({interactions.drugsChecked?.length || 0} drugs checked)
                            </span>
                        </div>
                        <button onClick={() => setInteractions(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', padding: '2px' }}><X size={14} /></button>
                    </div>
                    {interactions.interactions?.length > 0 && (
                        <div style={{ padding: '12px 18px', display: 'grid', gap: '8px' }}>
                            {interactions.interactions.map((ix, i) => (
                                <div key={i} style={{
                                    padding: '10px 14px', borderRadius: '8px',
                                    backgroundColor: `${SEVERITY_COLORS[ix.severity]}06`,
                                    border: `1px solid ${SEVERITY_COLORS[ix.severity]}25`,
                                    display: 'flex', alignItems: 'start', gap: '10px', fontSize: '0.84rem'
                                }}>
                                    <AlertTriangle size={14} color={SEVERITY_COLORS[ix.severity]} style={{ flexShrink: 0, marginTop: '2px' }} />
                                    <div style={{ flex: 1 }}>
                                        <div>
                                            <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{ix.drug1} + {ix.drug2}</span>
                                            <span style={{ marginLeft: '8px', fontSize: '0.65rem', padding: '2px 7px', borderRadius: '8px', backgroundColor: `${SEVERITY_COLORS[ix.severity]}15`, color: SEVERITY_COLORS[ix.severity], fontWeight: 700 }}>{ix.severity}</span>
                                        </div>
                                        <div style={{ color: 'var(--text-muted)', marginTop: '3px', fontSize: '0.8rem' }}>{ix.description}</div>
                                        {ix.recommendation && <div style={{ color: '#a855f7', marginTop: '2px', fontSize: '0.76rem', fontStyle: 'italic' }}>💡 {ix.recommendation}</div>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* A1: Stats Bar — physician only */}
            {isPhysician && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '20px' }}>
                    {[
                        { label: 'Total', value: stats.total, color: '#E0AA3E' },
                        { label: 'Pending Send', value: stats.pendingSend, color: '#3b82f6' },
                        { label: 'Sent', value: stats.sent, color: '#22c55e' },
                        { label: 'Dispensed', value: stats.dispensed, color: '#a855f7' },
                    ].map(s => (
                        <div key={s.label} style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: `1px solid ${s.color}20`, padding: '14px 18px' }}>
                            <div style={{ fontSize: '1.6rem', fontWeight: '800', color: s.color, lineHeight: 1 }}>{s.value}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, marginTop: 4, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{s.label}</div>
                        </div>
                    ))}
                </div>
            )}

            {/* A2: Search + Status Tabs + A5: Sort */}
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 6 }}>
                    {(isPhysician ? ['all', 'signed', 'sent', 'dispensed'] : ['all', 'signed', 'sent', 'dispensed', 'external']).map(tab => (
                        <button key={tab} onClick={() => setStatusTab(tab)} style={{ padding: '5px 14px', borderRadius: 20, border: statusTab === tab ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer', backgroundColor: statusTab === tab ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)', color: statusTab === tab ? '#E0AA3E' : 'var(--text-muted)', textTransform: 'capitalize' }}>{tab === 'external' ? `Self-Logged (${stats.external})` : tab}</button>
                    ))}
                </div>
                {isPhysician && (
                    <select value={sortBy} onChange={e => setSortBy(e.target.value)} style={{ marginLeft: 8, padding: '5px 10px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.76rem', outline: 'none' }}>
                        <option value="newest">Newest</option>
                        <option value="oldest">Oldest</option>
                        <option value="patient">Patient A-Z</option>
                    </select>
                )}
                <div style={{ marginLeft: 'auto', position: 'relative' }}>
                    <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search drug, patient, complaint..." style={{ padding: '6px 12px 6px 30px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none', width: 220 }} />
                    <Search size={13} color="var(--text-dim)" style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)' }} />
                    {searchQuery && <button onClick={() => setSearchQuery('')} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', fontSize: '1rem', lineHeight: 1 }}>×</button>}
                </div>
            </div>

            {/* A4: Batch Action Bar */}
            {isPhysician && selected.size > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', borderRadius: 10, backgroundColor: 'rgba(224,170,62,0.06)', border: '1px solid rgba(224,170,62,0.2)', marginBottom: 12 }}>
                    <span style={{ fontSize: '0.82rem', color: '#E0AA3E', fontWeight: 600 }}>{selected.size} selected</span>
                    <button onClick={handleBatchSend} style={{ padding: '5px 14px', borderRadius: 8, border: 'none', backgroundColor: '#22c55e', color: '#fff', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer' }}>Send Selected</button>
                    <button onClick={() => setSelected(new Set())} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', marginLeft: 'auto' }}><X size={14} /></button>
                </div>
            )}

            {error && (
                <div style={{
                    padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                    color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem'
                }}>{error}<button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button></div>
            )}


            {/* P2: Doctor filter + P3: Family member filter */}
            {(!isPhysician && (uniqueDoctors.length > 1 || uniqueMembers.length > 0)) && (
                <div style={{ display: 'flex', gap: '6px', marginBottom: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {uniqueDoctors.length > 1 && (
                        <>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 600, marginRight: 2 }}>Doctor:</span>
                            <button onClick={() => setDoctorFilter(null)} style={{ padding: '4px 12px', borderRadius: 12, border: doctorFilter === null ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', backgroundColor: doctorFilter === null ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)', color: doctorFilter === null ? '#E0AA3E' : 'var(--text-muted)' }}>All</button>
                            {uniqueDoctors.map(doc => (
                                <button key={doc} onClick={() => setDoctorFilter(doctorFilter === doc ? null : doc)} style={{ padding: '4px 12px', borderRadius: 12, border: doctorFilter === doc ? '1px solid rgba(59,130,246,0.3)' : '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', backgroundColor: doctorFilter === doc ? 'rgba(59,130,246,0.1)' : 'var(--bg-surface)', color: doctorFilter === doc ? '#3b82f6' : 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}><Stethoscope size={11} /> Dr. {doc}</button>
                            ))}
                        </>
                    )}
                    {uniqueMembers.length > 0 && (
                        <>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 600, marginLeft: uniqueDoctors.length > 1 ? 8 : 0, marginRight: 2 }}>Member:</span>
                            <button onClick={() => setMemberFilter(null)} style={{ padding: '4px 12px', borderRadius: 12, border: !memberFilter ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', backgroundColor: !memberFilter ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)', color: !memberFilter ? '#E0AA3E' : 'var(--text-muted)' }}>All</button>
                            {uniqueMembers.map(m => (
                                <button key={m.id || m.name} onClick={() => setMemberFilter(memberFilter === (m.id || m.name) ? null : (m.id || m.name))} style={{ padding: '4px 12px', borderRadius: 12, border: memberFilter === (m.id || m.name) ? '1px solid rgba(168,85,247,0.3)' : '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', backgroundColor: memberFilter === (m.id || m.name) ? 'rgba(168,85,247,0.1)' : 'var(--bg-surface)', color: memberFilter === (m.id || m.name) ? '#a855f7' : 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}><Users size={11} /> {m.name}</button>
                            ))}
                        </>
                    )}
                </div>
            )}

            {/* Active filters summary */}
            {(doctorFilter || memberFilter) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    <Filter size={13} />
                    <span>Showing {filteredRx.length} of {allPrescriptions.length} prescriptions</span>
                    <button onClick={() => { setDoctorFilter(null); setMemberFilter(null); setSearchQuery(''); setStatusTab('all'); }} style={{ padding: '3px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.72rem', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}><X size={11} /> Clear all</button>
                </div>
            )}

            {/* B1: Patient medication summary */}
            {!isPhysician && prescriptions.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, marginBottom: 16 }}>
                    {[
                        { label: 'Active Meds', value: allPrescriptions.filter(p => p.status === 'SENT').reduce((a, p) => a + (Array.isArray(p.medications) ? p.medications.filter(m => !m.stoppedAt).length : 0), 0), color: '#22c55e' },
                        { label: 'Prescriptions', value: allPrescriptions.length, color: '#E0AA3E' },
                        { label: 'Last Issued', value: allPrescriptions.length ? new Date(allPrescriptions[0].createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—', color: '#3b82f6' },
                    ].map(s => (
                        <div key={s.label} style={{ backgroundColor: 'var(--bg-surface)', borderRadius: 12, border: `1px solid ${s.color}20`, padding: '14px 18px' }}>
                            <div style={{ fontSize: '1.4rem', fontWeight: '800', color: s.color, lineHeight: 1 }}>{s.value}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, marginTop: 4, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{s.label}</div>
                        </div>
                    ))}
                </div>
            )}

            {/* Reconciled Medications Panel — patient only */}
            {!isPhysician && reconciledMeds && (
                <div style={{ marginBottom: '16px', borderRadius: '12px', border: '1px solid var(--border)', overflow: 'hidden', backgroundColor: 'var(--bg-surface)' }}>
                    <div onClick={() => setShowReconciled(!showReconciled)} style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
                        onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.02)'}
                        onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <ClipboardList size={18} color="#22c55e" />
                            <span style={{ fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)' }}>My Medications</span>
                            <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: 10, backgroundColor: 'rgba(34,197,94,0.1)', color: '#22c55e' }}>{reconciledMeds.summary?.total || 0}</span>
                            {reconciledMeds.summary?.selfReported > 0 && (
                                <span style={{ fontSize: '0.68rem', padding: '2px 7px', borderRadius: 8, backgroundColor: 'rgba(59,130,246,0.08)', color: '#3b82f6', fontWeight: 600 }}>{reconciledMeds.summary.selfReported} self-reported</span>
                            )}
                            {reconciledMeds.summary?.duplicates > 0 && (
                                <span style={{ fontSize: '0.68rem', padding: '2px 7px', borderRadius: 8, backgroundColor: 'rgba(245,158,11,0.08)', color: '#f59e0b', fontWeight: 600 }}>{reconciledMeds.summary.duplicates} duplicates</span>
                            )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <button onClick={e => { e.stopPropagation(); setAddingSelfMed(!addingSelfMed); setShowReconciled(true); }} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '5px 12px', borderRadius: 8, border: '1px solid rgba(59,130,246,0.3)', background: 'transparent', color: '#3b82f6', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}><UserPlus size={12} /> Add Medication</button>
                            {showReconciled ? <ChevronDown size={14} color="var(--text-dim)" /> : <ChevronRight size={14} color="var(--text-dim)" />}
                        </div>
                    </div>

                    {showReconciled && (
                        <div style={{ borderTop: '1px solid var(--border)', padding: '14px 18px' }}>
                            {/* Add self-reported medication form */}
                            {addingSelfMed && (
                                <div style={{ display: 'flex', gap: 8, marginBottom: 14, alignItems: 'end', flexWrap: 'wrap', padding: '12px', borderRadius: 10, backgroundColor: 'rgba(59,130,246,0.04)', border: '1px solid rgba(59,130,246,0.15)' }}>
                                    <div style={{ flex: '1 1 160px' }}>
                                        <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-dim)', marginBottom: 3 }}>Drug Name *</label>
                                        <input value={selfMedForm.drugName} onChange={e => setSelfMedForm(p => ({ ...p, drugName: e.target.value }))} onKeyDown={e => e.key === 'Enter' && handleAddSelfMed()} placeholder="e.g. Metformin" autoFocus style={{ width: '100%', padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', boxSizing: 'border-box' }} />
                                    </div>
                                    <div style={{ flex: '0 1 120px' }}>
                                        <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-dim)', marginBottom: 3 }}>Dosage</label>
                                        <input value={selfMedForm.dosage} onChange={e => setSelfMedForm(p => ({ ...p, dosage: e.target.value }))} placeholder="e.g. 500mg" style={{ width: '100%', padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', boxSizing: 'border-box' }} />
                                    </div>
                                    <div style={{ flex: '0 1 120px' }}>
                                        <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-dim)', marginBottom: 3 }}>Frequency</label>
                                        <input value={selfMedForm.frequency} onChange={e => setSelfMedForm(p => ({ ...p, frequency: e.target.value }))} placeholder="e.g. Twice daily" style={{ width: '100%', padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', boxSizing: 'border-box' }} />
                                    </div>
                                    <div style={{ flex: '0 1 140px' }}>
                                        <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-dim)', marginBottom: 3 }}>Prescribed By</label>
                                        <input value={selfMedForm.prescribedBy} onChange={e => setSelfMedForm(p => ({ ...p, prescribedBy: e.target.value }))} placeholder="e.g. Dr. Omar" style={{ width: '100%', padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', boxSizing: 'border-box' }} />
                                    </div>
                                    <button onClick={handleAddSelfMed} style={{ padding: '7px 14px', borderRadius: 8, border: 'none', backgroundColor: '#3b82f6', color: '#fff', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>Add</button>
                                    <button onClick={() => setAddingSelfMed(false)} style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-dim)', fontSize: '0.78rem', cursor: 'pointer' }}><X size={13} /></button>
                                </div>
                            )}

                            {/* Medication list */}
                            {(reconciledMeds.medications || []).length === 0 ? (
                                <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-dim)', fontSize: '0.85rem' }}>No medications recorded. Add your medications using the button above.</div>
                            ) : (
                                <div style={{ display: 'grid', gap: '6px' }}>
                                    {reconciledMeds.medications.map(med => (
                                        <div key={med.id}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 12px', borderRadius: '8px', backgroundColor: med.isDuplicate ? 'rgba(245,158,11,0.04)' : 'rgba(0,0,0,0.02)', border: med.isDuplicate ? '1px solid rgba(245,158,11,0.15)' : '1px solid transparent' }}>
                                                <Pill size={14} color={med.source === 'SELF_REPORTED' ? '#3b82f6' : '#22c55e'} />
                                                <div style={{ flex: 1, minWidth: 0 }}>
                                                    <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                                                        {med.drugName}
                                                        {med.dosage && <span style={{ fontSize: '0.7rem', fontWeight: 500, padding: '1px 6px', borderRadius: 4, backgroundColor: 'rgba(224,170,62,0.08)', color: '#E0AA3E' }}>{med.dosage}</span>}
                                                        {med.isDuplicate && <span style={{ fontSize: '0.6rem', fontWeight: 700, padding: '1px 5px', borderRadius: 4, backgroundColor: 'rgba(245,158,11,0.1)', color: '#f59e0b' }}>DUPLICATE</span>}
                                                    </div>
                                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', gap: 8, marginTop: 2 }}>
                                                        {med.frequency && <span>{med.frequency}</span>}
                                                        {med.prescribedBy && <span>by {med.prescribedBy}</span>}
                                                        {med.forMember !== 'Self' && <span>for {med.forMember}</span>}
                                                    </div>
                                                </div>
                                                <span style={{ fontSize: '0.65rem', fontWeight: 700, padding: '2px 8px', borderRadius: 8, backgroundColor: med.source === 'SELF_REPORTED' ? 'rgba(59,130,246,0.08)' : 'rgba(34,197,94,0.08)', color: med.source === 'SELF_REPORTED' ? '#3b82f6' : '#22c55e', whiteSpace: 'nowrap' }}>{med.source === 'SELF_REPORTED' ? 'Self-reported' : 'Prescribed'}</span>
                                                {/* Reminder status badge */}
                                                {medReminders[med.drugName]?.count > 0 && (
                                                    <span style={{ fontSize: '0.6rem', fontWeight: 700, padding: '2px 7px', borderRadius: 8, backgroundColor: 'rgba(34,197,94,0.08)', color: '#22c55e', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 3 }}>
                                                        <span style={{ width: 5, height: 5, borderRadius: '50%', backgroundColor: '#22c55e', display: 'inline-block', animation: 'pulse 2s infinite' }} />
                                                        {medReminders[med.drugName].count} reminder{medReminders[med.drugName].count > 1 ? 's' : ''}
                                                    </span>
                                                )}
                                                {/* Pill reminder / pause-resume */}
                                                {med.frequency && (
                                                    medReminders[med.drugName]?.count > 0 ? (
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                                                            <button onClick={() => { setSettingReminder(settingReminder === med.id ? null : med.id); setFirstDoseTime('08:00'); }} title="Edit reminder times" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 3, color: '#22c55e', opacity: 0.8, transition: 'color 150ms' }}><BellRing size={14} /></button>
                                                            <button onClick={() => handlePauseReminders(med.drugName)} disabled={reminderActionLoading === med.drugName} title="Pause reminders" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 3, color: 'var(--text-dim)', opacity: 0.5, transition: 'opacity 150ms' }}><Ban size={12} /></button>
                                                        </div>
                                                    ) : (
                                                        <button onClick={() => { setSettingReminder(settingReminder === med.id ? null : med.id); setFirstDoseTime('08:00'); }} title="Set pill reminder" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 3, color: settingReminder === med.id ? '#E0AA3E' : 'var(--text-dim)', opacity: settingReminder === med.id ? 1 : 0.6, transition: 'color 150ms' }}>{settingReminder === med.id ? <BellRing size={14} /> : <Bell size={14} />}</button>
                                                    )
                                                )}
                                                {/* Resume button for meds with no active reminders but with frequency */}
                                                {med.frequency && !medReminders[med.drugName]?.count && med.source === 'PRESCRIBED' && (
                                                    <button onClick={() => handleResumeReminders(med)} disabled={reminderActionLoading === med.drugName} title="Set up auto-reminders" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 3, color: '#E0AA3E', opacity: 0.6, transition: 'opacity 150ms', fontSize: '0.6rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 2 }}><Play size={10} /> Auto</button>
                                                )}
                                                {med.canDelete && (
                                                    <button onClick={() => handleRemoveSelfMed(med.id)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 2, opacity: 0.5 }} title="Remove"><X size={13} /></button>
                                                )}
                                            </div>
                                            {/* Inline time picker for first dose */}
                                            {settingReminder === med.id && (
                                                <div style={{ margin: '4px 0 6px 34px', padding: '10px 14px', borderRadius: 8, backgroundColor: 'rgba(224,170,62,0.04)', border: '1px solid rgba(224,170,62,0.15)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                                                    <Bell size={14} color="#E0AA3E" />
                                                    <span style={{ fontSize: '0.78rem', color: 'var(--text-primary)', fontWeight: 600 }}>First dose time:</span>
                                                    <input type="time" value={firstDoseTime} onChange={e => setFirstDoseTime(e.target.value)} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.84rem', outline: 'none' }} />
                                                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>"{med.frequency}" → other doses auto-calculated</span>
                                                    <button onClick={() => handleSetReminder(med)} style={{ padding: '5px 14px', borderRadius: 7, border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}><BellRing size={12} /> Set Reminder</button>
                                                    <button onClick={() => setSettingReminder(null)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 2 }}><X size={13} /></button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Reminder success toast */}
                            {reminderSuccess && (
                                <div style={{ marginTop: 12, padding: '12px 16px', borderRadius: 10, backgroundColor: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.2)', display: 'flex', alignItems: 'center', gap: 10 }}>
                                    <BellRing size={16} color="#22c55e" />
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#22c55e' }}>✓ Pill reminders set for {reminderSuccess.drugName}</div>
                                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 2 }}>
                                            {reminderSuccess.dosesPerDay} dose{reminderSuccess.dosesPerDay > 1 ? 's' : ''} daily, every {reminderSuccess.intervalHours}h — at {reminderSuccess.doseTimes.map(t => new Date(t).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })).join(', ')}
                                        </div>
                                    </div>
                                    <button onClick={() => setReminderSuccess(null)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}><X size={13} /></button>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* Empty State */}
            {filteredRx.length === 0 && (
                <div style={{ textAlign: 'center', padding: '4rem 2rem', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
                    <Pill size={48} color="var(--text-dim)" style={{ marginBottom: '16px' }} />
                    <h3 style={{ color: 'var(--text-primary)', margin: '0 0 8px 0' }}>{searchQuery ? 'No prescriptions match your search' : 'No prescriptions yet'}</h3>
                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>{searchQuery ? 'Try a different drug name or patient' : isPhysician ? 'Create prescriptions from visit documentation' : 'Prescriptions from your doctors will appear here'}</p>
                </div>
            )}

            {/* Prescription Cards */}
            <div style={{ display: 'grid', gap: '10px' }}>
                {filteredRx.map(rx => {
                    const st = STATUS_CONFIG[rx.status] || STATUS_CONFIG.SIGNED;
                    const meds = Array.isArray(rx.medications) ? rx.medications : [];
                    const isExpanded = expandedRx === rx.id;
                    const isSelected = selected.has(rx.id);
                    return (
                        <div key={rx.id} style={{ borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: `1px solid ${isSelected ? 'rgba(224,170,62,0.4)' : 'var(--border)'}`, overflow: 'hidden', transition: 'border-color 150ms ease' }}>
                            {/* Card Row */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '14px 16px', cursor: 'pointer' }}
                                onClick={() => setExpandedRx(isExpanded ? null : rx.id)}
                                onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.02)'}
                                onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>

                                {/* A4: Physician checkbox */}
                                {isPhysician && (
                                    <input type="checkbox" checked={isSelected} onChange={() => {}} onClick={e => toggleSelect(rx.id, e)}
                                        style={{ width: 16, height: 16, cursor: 'pointer', flexShrink: 0, accentColor: '#E0AA3E' }} />
                                )}

                                {/* Icon with C3 med count badge */}
                                <div style={{ position: 'relative', flexShrink: 0 }}>
                                    <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: `linear-gradient(135deg, ${st.color}18, ${st.color}08)`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <Pill size={20} color={st.color} />
                                    </div>
                                    {meds.length > 0 && (
                                        <span style={{ position: 'absolute', top: -5, right: -5, width: 17, height: 17, borderRadius: '50%', backgroundColor: st.color, color: '#fff', fontSize: '0.6rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{meds.length}</span>
                                    )}
                                </div>

                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: '0.92rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                        {meds.length} medication{meds.length !== 1 ? 's' : ''}
                                        {rx.visit?.chiefComplaint && <span style={{ fontWeight: '400', color: 'var(--text-muted)' }}> · {rx.visit.chiefComplaint}</span>}
                                    </div>
                                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', gap: '10px', marginTop: '2px', flexWrap: 'wrap' }}>
                                        {isPhysician && rx.patientName && <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><User size={11} />{rx.patientName}</span>}
                                        {!isPhysician && rx.physician && <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Stethoscope size={11} />{(rx.physician.user?.displayName || '').match(/^dr\.?\s/i) ? rx.physician.user?.displayName : `Dr. ${rx.physician.user?.displayName}`}</span>}
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Calendar size={11} />{new Date(rx.createdAt).toLocaleDateString()}</span>
                                    </div>
                                    {/* Drug pills preview */}
                                    <div style={{ display: 'flex', gap: '5px', marginTop: '5px', flexWrap: 'wrap' }}>
                                        {meds.slice(0, 3).map((m, i) => (
                                            <span key={i} style={{
                                                fontSize: '0.68rem', padding: '2px 8px', borderRadius: '10px',
                                                backgroundColor: m.stoppedAt ? 'rgba(239,68,68,0.08)' : 'rgba(224,170,62,0.08)',
                                                color: m.stoppedAt ? '#ef4444' : '#E0AA3E', fontWeight: '500',
                                                textDecoration: m.stoppedAt ? 'line-through' : 'none'
                                            }}>{m.drugName || m}</span>
                                        ))}
                                        {meds.length > 3 && <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>+{meds.length - 3} more</span>}
                                    </div>
                                </div>

                                {/* Actions + Status */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }} onClick={e => e.stopPropagation()}>
                                    {isPhysician && rx.status === 'SIGNED' && (
                                        <button onClick={e => { e.stopPropagation(); handleSend(rx.id, e); }} style={{ padding: '5px 12px', borderRadius: '6px', border: 'none', backgroundColor: '#22c55e', color: '#fff', fontSize: '0.73rem', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}><Send size={11} /> Send</button>
                                    )}
                                    {isPhysician && rx.status === 'SENT' && (
                                        <button onClick={e => handleDispense(rx.id, e)} style={{ padding: '5px 12px', borderRadius: '6px', border: 'none', backgroundColor: '#a855f7', color: '#fff', fontSize: '0.73rem', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}><Package size={11} /> Dispense</button>
                                    )}
                                    {rx._source !== 'EXTERNAL_VISIT' && (rx.status === 'SENT' || rx.status === 'CONFIRMED' || rx.status === 'DISPENSED') && (
                                        <button onClick={e => handleDownloadPDF(rx.id, e)} style={{ padding: '5px 12px', borderRadius: '6px', border: '1px solid var(--border)', backgroundColor: 'transparent', color: 'var(--text-primary)', fontSize: '0.73rem', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}><FileDown size={11} /> PDF</button>
                                    )}
                                    {rx._source !== 'EXTERNAL_VISIT' && (
                                        <span style={{ fontSize: '0.68rem', fontWeight: '600', padding: '3px 9px', borderRadius: '12px', backgroundColor: `${st.color}15`, color: st.color }}>{st.label}</span>
                                    )}
                                    {rx._source === 'EXTERNAL_VISIT' && (
                                        <span style={{ fontSize: '0.68rem', fontWeight: '600', padding: '3px 9px', borderRadius: '12px', backgroundColor: 'rgba(245,158,11,0.12)', color: '#f59e0b' }}>Self-Logged</span>
                                    )}
                                    {isExpanded ? <ChevronDown size={14} color="var(--text-dim)" /> : <ChevronRight size={14} color="var(--text-dim)" />}
                                </div>
                            </div>

                            {/* A3: Expanded medication table */}
                            {isExpanded && meds.length > 0 && (
                                <div style={{ borderTop: '1px solid var(--border)', padding: '14px 16px', backgroundColor: 'rgba(0,0,0,0.02)' }}>
                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                                        <thead>
                                            <tr style={{ color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.65rem' }}>
                                                {['Drug', 'Dosage', 'Frequency', 'Duration', 'Route', ...(!isPhysician ? [''] : [])].map(h => (
                                                    <th key={h || 'action'} style={{ textAlign: h ? 'left' : 'right', padding: '4px 8px', fontWeight: 700 }}>{h}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {meds.map((m, i) => {
                                                const remKey = `rx-${rx.id}-${i}`;
                                                const isSettingRem = settingReminder === remKey;
                                                return (
                                                    <React.Fragment key={i}>
                                                        <tr style={{ borderTop: '1px solid var(--border)', opacity: m.stoppedAt ? 0.5 : 1 }}>
                                                            <td style={{ padding: '7px 8px', fontWeight: 600, color: 'var(--text-primary)', textDecoration: m.stoppedAt ? 'line-through' : 'none' }}>
                                                                {m.drugName || m}
                                                                {m.stoppedAt && (
                                                                    <span style={{ marginLeft: 6, fontSize: '0.6rem', fontWeight: 700, padding: '1px 6px', borderRadius: 4, backgroundColor: 'rgba(239,68,68,0.1)', color: '#ef4444', textDecoration: 'none', display: 'inline-block' }}>Stopped</span>
                                                                )}
                                                            </td>
                                                            <td style={{ padding: '7px 8px', color: 'var(--text-muted)' }}>{m.dosage || '—'}</td>
                                                            <td style={{ padding: '7px 8px', color: 'var(--text-muted)' }}>{m.frequency || '—'}</td>
                                                            <td style={{ padding: '7px 8px', color: 'var(--text-muted)' }}>{m.duration || '—'}</td>
                                                            <td style={{ padding: '7px 8px', color: 'var(--text-muted)' }}>{m.route || '—'}</td>
                                                            {!isPhysician && (
                                                                <td style={{ padding: '7px 4px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                                                        {/* Pill reminder bell */}
                                                                        {m.frequency && !m.stoppedAt && (
                                                                            <button
                                                                                onClick={e => { e.stopPropagation(); setSettingReminder(isSettingRem ? null : remKey); setFirstDoseTime('08:00'); }}
                                                                                title="Set pill reminder"
                                                                                style={{
                                                                                    display: 'inline-flex', alignItems: 'center', gap: 3,
                                                                                    padding: '3px 8px', borderRadius: 5,
                                                                                    border: isSettingRem ? '1px solid rgba(224,170,62,0.4)' : '1px solid rgba(224,170,62,0.2)',
                                                                                    backgroundColor: isSettingRem ? 'rgba(224,170,62,0.1)' : 'rgba(224,170,62,0.04)',
                                                                                    color: '#E0AA3E',
                                                                                    fontSize: '0.65rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap'
                                                                                }}
                                                                            >
                                                                                {isSettingRem ? <BellRing size={9} /> : <Bell size={9} />} Remind
                                                                            </button>
                                                                        )}
                                                                        {/* Stop/Resume — only for non-external prescriptions */}
                                                                        {rx._source !== 'EXTERNAL_VISIT' && (
                                                                        m.stoppedAt ? (
                                                                            <button
                                                                                onClick={e => handleResumeMedication(rx.id, i, e)}
                                                                                disabled={medActionLoading === `${rx.id}-${i}`}
                                                                                style={{
                                                                                    display: 'inline-flex', alignItems: 'center', gap: 3,
                                                                                    padding: '3px 8px', borderRadius: 5, border: '1px solid rgba(34,197,94,0.3)',
                                                                                    backgroundColor: 'rgba(34,197,94,0.06)', color: '#22c55e',
                                                                                    fontSize: '0.65rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap'
                                                                                }}
                                                                            >
                                                                                <Play size={9} /> Resume
                                                                            </button>
                                                                        ) : (
                                                                            <button
                                                                                onClick={e => handleStopMedication(rx.id, i, e)}
                                                                                disabled={medActionLoading === `${rx.id}-${i}`}
                                                                                style={{
                                                                                    display: 'inline-flex', alignItems: 'center', gap: 3,
                                                                                    padding: '3px 8px', borderRadius: 5, border: '1px solid rgba(239,68,68,0.2)',
                                                                                    backgroundColor: 'rgba(239,68,68,0.04)', color: '#ef4444',
                                                                                    fontSize: '0.65rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap'
                                                                                }}
                                                                            >
                                                                                <Ban size={9} /> Stop Taking
                                                                            </button>
                                                                        )
                                                                        )}
                                                                    </div>
                                                                </td>
                                                            )}
                                                        </tr>
                                                        {/* Inline reminder time picker */}
                                                        {isSettingRem && (
                                                            <tr>
                                                                <td colSpan={!isPhysician ? 6 : 5} style={{ padding: '0 8px 8px 8px' }}>
                                                                    <div style={{
                                                                        padding: '10px 14px', borderRadius: 8,
                                                                        backgroundColor: 'rgba(224,170,62,0.04)', border: '1px solid rgba(224,170,62,0.15)',
                                                                        display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap'
                                                                    }}>
                                                                        <Bell size={14} color="#E0AA3E" />
                                                                        <span style={{ fontSize: '0.78rem', color: 'var(--text-primary)', fontWeight: 600 }}>First dose at:</span>
                                                                        <input type="time" value={firstDoseTime} onChange={e => setFirstDoseTime(e.target.value)}
                                                                            style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.84rem', outline: 'none' }} />
                                                                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                                                            "{m.frequency}" → other doses auto-calculated
                                                                        </span>
                                                                        <button onClick={() => handleSetReminder({ ...m, id: remKey })} style={{
                                                                            padding: '5px 14px', borderRadius: 7, border: 'none', backgroundColor: '#E0AA3E', color: '#000',
                                                                            fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4
                                                                        }}><BellRing size={12} /> Set Reminder</button>
                                                                        <button onClick={() => setSettingReminder(null)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 2 }}><X size={13} /></button>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        )}
                                                    </React.Fragment>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                    {rx._source !== 'EXTERNAL_VISIT' && (
                                        <button onClick={() => navigate(`/visits/${rx.visitId}`)} style={{ marginTop: 10, padding: '5px 14px', borderRadius: 7, border: '1px solid var(--border)', background: 'none', color: '#E0AA3E', fontSize: '0.74rem', cursor: 'pointer', fontWeight: 600 }}>Open Visit →</button>
                                    )}
                                    {/* P11: Refill request for patients */}
                                    {!isPhysician && rx._source !== 'EXTERNAL_VISIT' && ['SENT', 'DISPENSED', 'CONFIRMED'].includes(rx.status) && rx.refillStatus !== 'PENDING' && (
                                        <button onClick={e => handleRefillRequest(rx.id, e)} disabled={refillLoading === rx.id} style={{ marginTop: 10, marginLeft: 8, padding: '5px 14px', borderRadius: 7, border: '1px solid rgba(168,85,247,0.25)', backgroundColor: 'rgba(168,85,247,0.06)', color: '#a855f7', fontSize: '0.74rem', cursor: 'pointer', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5 }}><RefreshCw size={12} /> {refillLoading === rx.id ? 'Requesting...' : 'Request Refill'}</button>
                                    )}
                                    {rx.refillStatus && (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 10, marginLeft: 8, fontSize: '0.68rem', fontWeight: 700, padding: '3px 10px', borderRadius: 8, backgroundColor: rx.refillStatus === 'PENDING' ? 'rgba(245,158,11,0.1)' : rx.refillStatus === 'APPROVED' ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)', color: rx.refillStatus === 'PENDING' ? '#f59e0b' : rx.refillStatus === 'APPROVED' ? '#22c55e' : '#ef4444' }}><RefreshCw size={10} /> Refill {rx.refillStatus.toLowerCase()}</span>
                                    )}

                                    {/* Reminder success toast */}
                                    {reminderSuccess && (
                                        <div style={{ marginTop: 12, padding: '12px 16px', borderRadius: 10, backgroundColor: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.2)', display: 'flex', alignItems: 'center', gap: 10 }}>
                                            <BellRing size={16} color="#22c55e" />
                                            <div style={{ flex: 1 }}>
                                                <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#22c55e' }}>✓ Pill reminders set for {reminderSuccess.drugName}</div>
                                                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 2 }}>
                                                    {reminderSuccess.dosesPerDay} dose{reminderSuccess.dosesPerDay > 1 ? 's' : ''} daily, every {reminderSuccess.intervalHours}h — at {reminderSuccess.doseTimes.map(t => new Date(t).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })).join(', ')}
                                                </div>
                                            </div>
                                            <button onClick={() => setReminderSuccess(null)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}><X size={13} /></button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default PrescriptionsPage;
