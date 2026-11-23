import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Pill, Send, Clock, CheckCircle, Package, AlertTriangle, ChevronRight, ChevronDown,
    Calendar, Stethoscope, X, FileDown, Search, RefreshCw, Users, Filter, Shield,
    ClipboardList, UserPlus, Bell, BellRing, Ban, Play, Globe,
} from 'lucide-react';
import patientApi from '../patientApi';
import toast from '../../utils/toast';
import LoadingSpinner from '../../components/LoadingSpinner';

const STATUS_CONFIG = {
    SIGNED: { label: 'Signed', color: '#3b82f6', icon: Clock },
    SENT: { label: 'Sent', color: '#22c55e', icon: Send },
    CONFIRMED: { label: 'Confirmed', color: '#22c55e', icon: CheckCircle },
    DISPENSED: { label: 'Dispensed', color: '#a855f7', icon: Package },
    EXTERNAL: { label: 'Self-Logged', color: '#f59e0b', icon: Globe },
};

const SEVERITY_COLORS = { HIGH: '#ef4444', MODERATE: '#f59e0b', LOW: '#3b82f6' };

const smallInput = {
    width: '100%', padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)',
    backgroundColor: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.82rem',
    outline: 'none', boxSizing: 'border-box',
};

/** Strips the "💊 Nexium (Dose 1/2)" decoration a medication reminder title carries. */
const drugNameFromReminder = (reminder) =>
    reminder.drugName
    || (reminder.title || '').replace(/^💊\s*/, '').replace(/\s*\(Dose \d+\/\d+\)$/, '').trim();

/** Self-logged doctor names already carry the title; don't double it up. */
const withTitle = (name) => (/^dr\.?\s/i.test(name || '') ? name : `Dr. ${name}`);

/**
 * PrescriptionsPage — everything the patient takes.
 *
 * Prescriptions written by doctors, medications the patient reports themselves,
 * pill reminders and the drug-interaction check, all on `/api/patient/*`.
 */
const PrescriptionsPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();

    const [prescriptions, setPrescriptions] = useState([]);
    const [externalVisits, setExternalVisits] = useState([]);
    const [reconciled, setReconciled] = useState(null);
    const [medReminders, setMedReminders] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [searchQuery, setSearchQuery] = useState('');
    const [statusTab, setStatusTab] = useState('all');
    const [expandedRx, setExpandedRx] = useState(null);
    const [doctorFilter, setDoctorFilter] = useState(null);
    const [memberFilter, setMemberFilter] = useState(null);

    const [interactions, setInteractions] = useState(null);
    const [checkingInteractions, setCheckingInteractions] = useState(false);

    const [showReconciled, setShowReconciled] = useState(false);
    const [addingSelfMed, setAddingSelfMed] = useState(false);
    const [selfMedForm, setSelfMedForm] = useState({ drugName: '', dosage: '', frequency: '', prescribedBy: '' });

    const [settingReminder, setSettingReminder] = useState(null);
    const [firstDoseTime, setFirstDoseTime] = useState('08:00');
    const [reminderBusy, setReminderBusy] = useState(null);
    const [refillLoading, setRefillLoading] = useState(null);
    const [medActionLoading, setMedActionLoading] = useState(null);
    const [downloadingPdf, setDownloadingPdf] = useState(null);

    const fetchPrescriptions = useCallback(async () => {
        try {
            const res = await patientApi.get('/prescriptions');
            setPrescriptions(res.data || []);
            setError('');
        } catch (err) {
            setError(err.response?.data?.error || t('rx.loadFailed', 'Failed to load prescriptions'));
        } finally {
            setLoading(false);
        }
    }, [t]);

    const fetchReconciled = useCallback(async () => {
        try {
            const res = await patientApi.get('/medications/reconciled');
            setReconciled(res.data);
        } catch { /* non-critical panel */ }
    }, []);

    const fetchMedReminders = useCallback(async () => {
        try {
            const res = await patientApi.get('/reminders', { params: { type: 'MEDICATION', status: 'ACTIVE' } });
            const byDrug = {};
            (res.data || []).forEach(r => {
                const drug = drugNameFromReminder(r);
                if (!drug) return;
                if (!byDrug[drug]) byDrug[drug] = { count: 0, reminders: [] };
                byDrug[drug].count += 1;
                byDrug[drug].reminders.push(r);
            });
            setMedReminders(byDrug);
        } catch { /* non-critical badges */ }
    }, []);

    useEffect(() => { fetchPrescriptions(); }, [fetchPrescriptions]);
    useEffect(() => { fetchReconciled(); }, [fetchReconciled]);
    useEffect(() => { fetchMedReminders(); }, [fetchMedReminders]);
    useEffect(() => {
        patientApi.get('/external-visits')
            .then(res => setExternalVisits(res.data || []))
            .catch(() => setExternalVisits([]));
    }, []);

    // ── Reminders ────────────────────────────────────────────────────────────
    const handleSetReminder = async (med) => {
        if (!med.frequency) {
            setError(t('rx.noFrequency', 'This medication has no frequency set — add one first'));
            return;
        }
        setReminderBusy(med.drugName);
        try {
            await patientApi.post('/reminders/medication-schedule', {
                drugName: med.drugName,
                dosage: med.dosage || '',
                frequency: med.frequency,
                firstDoseTime,
            });
            setSettingReminder(null);
            toast.success(t('rx.reminderSet', `Pill reminders set for ${med.drugName}`));
            fetchMedReminders();
        } catch (err) {
            setError(err.response?.data?.error || t('rx.reminderFailed', 'Failed to set reminder'));
        } finally {
            setReminderBusy(null);
        }
    };

    const handlePauseReminders = async (drugName) => {
        const list = medReminders[drugName]?.reminders || [];
        if (!list.length) return;
        setReminderBusy(drugName);
        try {
            for (const r of list) {
                await patientApi.put(`/reminders/${r.id}/dismiss`);
            }
            toast.success(t('rx.remindersPaused', `Reminders paused for ${drugName}`));
            fetchMedReminders();
        } catch (err) {
            setError(err.response?.data?.error || t('rx.pauseFailed', 'Failed to pause reminders'));
        } finally {
            setReminderBusy(null);
        }
    };

    // ── Self-reported medications ────────────────────────────────────────────
    const handleAddSelfMed = async () => {
        if (!selfMedForm.drugName.trim()) return;
        try {
            await patientApi.post('/medications', {
                drugName: selfMedForm.drugName.trim(),
                dosage: selfMedForm.dosage.trim() || null,
                frequency: selfMedForm.frequency.trim() || null,
                prescribedBy: selfMedForm.prescribedBy.trim() || null,
            });
            const hadFrequency = !!selfMedForm.frequency.trim();
            setSelfMedForm({ drugName: '', dosage: '', frequency: '', prescribedBy: '' });
            setAddingSelfMed(false);
            toast.success(t('rx.medAdded', 'Medication added'));
            fetchReconciled();
            if (hadFrequency) fetchMedReminders();
        } catch (err) {
            setError(err.response?.data?.error || t('rx.medAddFailed', 'Failed to add medication'));
        }
    };

    const handleRemoveSelfMed = async (id) => {
        try {
            await patientApi.delete(`/medications/${id}`);
            toast.success(t('rx.medRemoved', 'Medication removed'));
            fetchReconciled();
        } catch (err) {
            setError(err.response?.data?.error || t('rx.medRemoveFailed', 'Failed to remove medication'));
        }
    };

    // ── Prescription actions ─────────────────────────────────────────────────
    const handleDownloadPDF = async (id, e) => {
        e.stopPropagation();
        setDownloadingPdf(id);
        try {
            const res = await patientApi.get(`/prescriptions/${id}/pdf`, { responseType: 'text' });
            const win = window.open('', '_blank');
            if (win) {
                win.document.write(res.data);
                win.document.close();
            } else {
                const blob = new Blob([res.data], { type: 'text/html' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `prescription-${id}.html`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
        } catch (err) {
            setError(err.response?.data?.error || t('rx.pdfFailed', 'Failed to open the prescription'));
        } finally {
            setDownloadingPdf(null);
        }
    };

    const handleRefillRequest = async (id, e) => {
        e.stopPropagation();
        setRefillLoading(id);
        try {
            await patientApi.post(`/prescriptions/${id}/refill-request`, {});
            toast.success(t('rx.refillRequested', 'Refill requested'));
            fetchPrescriptions();
        } catch (err) {
            setError(err.response?.data?.error || t('rx.refillFailed', 'Failed to request refill'));
        } finally {
            setRefillLoading(null);
        }
    };

    const handleToggleMedication = async (rxId, medIndex, stopped, e) => {
        e.stopPropagation();
        setMedActionLoading(`${rxId}-${medIndex}`);
        try {
            const path = stopped ? 'resume-medication' : 'stop-medication';
            await patientApi.put(`/prescriptions/${rxId}/${path}`, { medicationIndex: medIndex });
            fetchPrescriptions();
            fetchReconciled();
        } catch (err) {
            setError(err.response?.data?.error || t('rx.medToggleFailed', 'Failed to update medication'));
        } finally {
            setMedActionLoading(null);
        }
    };

    const handleCheckInteractions = async () => {
        setCheckingInteractions(true);
        try {
            // Empty body — the server pulls every active drug from prescriptions
            // and the health profile itself.
            const res = await patientApi.post('/drug-interactions', {});
            setInteractions(res.data);
        } catch (err) {
            setError(err.response?.data?.error || t('rx.interactionsFailed', 'Failed to check interactions'));
        } finally {
            setCheckingInteractions(false);
        }
    };

    // ── Derived ──────────────────────────────────────────────────────────────
    const externalRxCards = externalVisits
        .filter(ev => ev.medications?.length > 0)
        .map(ev => ({
            id: `ext-${ev.id}`,
            _source: 'EXTERNAL_VISIT',
            status: 'EXTERNAL',
            medications: ev.medications.map(m => ({
                drugName: m.drugName || '', dosage: m.dosage || '',
                frequency: m.frequency || '', duration: m.duration || '', route: m.route || '',
            })),
            createdAt: ev.createdAt || ev.visitDate,
            visit: { chiefComplaint: ev.chiefComplaint },
            physician: { user: { displayName: ev.doctorName } },
            subprofile: ev.subprofile || null,
            refillStatus: null,
        }));

    const allPrescriptions = [...prescriptions, ...externalRxCards];
    const q = searchQuery.toLowerCase().trim();

    // The member filter spans BOTH lists, so it is keyed by NAME: a prescription carries
    // `subprofile.name`, while a reconciled medication only ever carries `forMember` (the
    // reconciled payload has no subprofile id). Name is the one key both sides actually have.
    const SELF = '__self__';

    const filteredRx = allPrescriptions
        .filter(rx => {
            if (statusTab !== 'all' && rx.status !== statusTab.toUpperCase()) return false;
            if (doctorFilter && rx.physician?.user?.displayName !== doctorFilter) return false;
            if (memberFilter === SELF && rx.subprofile) return false;
            if (memberFilter && memberFilter !== SELF && rx.subprofile?.name !== memberFilter) return false;
            if (!q) return true;
            const meds = Array.isArray(rx.medications) ? rx.medications : [];
            return meds.some(m => (m.drugName || '').toLowerCase().includes(q))
                || (rx.visit?.chiefComplaint || '').toLowerCase().includes(q)
                || (rx.physician?.user?.displayName || '').toLowerCase().includes(q);
        })
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    // Self-reported medications are the ONLY place a dependant with no prescription shows up —
    // adding a drug for a family member creates a current_medications row, never a prescription.
    // Building the chips from prescriptions alone left those dependants with no chip at all.
    const allReconciled = reconciled?.medications || [];
    const filteredReconciled = allReconciled.filter(med => {
        if (!memberFilter) return true;
        const member = med.forMember && med.forMember !== 'Self' ? med.forMember : null;
        return memberFilter === SELF ? !member : member === memberFilter;
    });

    const uniqueDoctors = [...new Set(allPrescriptions.map(rx => rx.physician?.user?.displayName).filter(Boolean))];
    const uniqueMembers = [...new Set([
        ...allPrescriptions.map(rx => rx.subprofile?.name),
        ...allReconciled.map(med => med.forMember),
    ].filter(name => name && name !== 'Self'))];

    const activeMedCount = allPrescriptions
        .filter(p => ['SENT', 'CONFIRMED', 'DISPENSED'].includes(p.status))
        .reduce((a, p) => a + (Array.isArray(p.medications) ? p.medications.filter(m => !m.stoppedAt).length : 0), 0);

    if (loading) return <LoadingSpinner message={t('rx.loading', 'Loading prescriptions...')} />;

    return (
        <div style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', gap: 12, flexWrap: 'wrap' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 4px 0' }}>
                        {t('rx.title', 'Prescriptions')}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        {t('rx.subtitle', 'Prescriptions from your doctors and self-logged visits')}
                    </p>
                </div>
                <button onClick={handleCheckInteractions} disabled={checkingInteractions} style={{
                    display: 'flex', alignItems: 'center', gap: 6, padding: '8px 18px', borderRadius: 10,
                    border: '1px solid rgba(139,92,246,0.3)',
                    backgroundColor: interactions ? 'rgba(139,92,246,0.08)' : 'transparent',
                    color: '#a855f7', fontSize: '0.82rem', fontWeight: 600,
                    cursor: checkingInteractions ? 'wait' : 'pointer', opacity: checkingInteractions ? 0.7 : 1,
                }}>
                    <Shield size={15} /> {checkingInteractions ? t('rx.checking', 'Checking...') : t('rx.checkInteractions', 'Check Drug Interactions')}
                </button>
            </div>

            {error && (
                <div style={{
                    padding: '12px 16px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: 8,
                    color: '#fca5a5', marginBottom: 16, fontSize: '0.9rem',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
                }}>
                    <span>{error}</span>
                    <button onClick={() => setError('')} style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer', fontSize: '1.1rem' }}>×</button>
                </div>
            )}

            {/* Interaction results */}
            {interactions && (
                <div style={{ marginBottom: 16, borderRadius: 12, border: '1px solid var(--border)', overflow: 'hidden' }}>
                    <div style={{
                        padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap',
                        backgroundColor: interactions.interactions?.length > 0 ? 'rgba(239,68,68,0.04)' : 'rgba(34,197,94,0.04)',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            {interactions.interactions?.length > 0
                                ? <AlertTriangle size={16} color="#ef4444" />
                                : <CheckCircle size={16} color="#22c55e" />}
                            <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-main)' }}>
                                {interactions.message || `${interactions.interactions?.length || 0} interaction(s) found`}
                            </span>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                ({interactions.drugsChecked?.length || 0} {t('rx.drugsChecked', 'drugs checked')})
                            </span>
                        </div>
                        <button onClick={() => setInteractions(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 2 }}><X size={14} /></button>
                    </div>
                    {interactions.interactions?.length > 0 && (
                        <div style={{ padding: '12px 18px', display: 'grid', gap: 8 }}>
                            {interactions.interactions.map((ix, i) => {
                                const color = SEVERITY_COLORS[ix.severity] || SEVERITY_COLORS.LOW;
                                return (
                                    <div key={i} style={{
                                        padding: '10px 14px', borderRadius: 8,
                                        backgroundColor: `${color}0f`, border: `1px solid ${color}40`,
                                        display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: '0.84rem',
                                    }}>
                                        <AlertTriangle size={14} color={color} style={{ flexShrink: 0, marginTop: 2 }} />
                                        <div style={{ flex: 1 }}>
                                            <div>
                                                <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{ix.drug1} + {ix.drug2}</span>
                                                <span style={{ marginLeft: 8, fontSize: '0.65rem', padding: '2px 7px', borderRadius: 8, backgroundColor: `${color}26`, color, fontWeight: 700 }}>{ix.severity}</span>
                                            </div>
                                            <div style={{ color: 'var(--text-muted)', marginTop: 3, fontSize: '0.8rem' }}>{ix.description}</div>
                                            {ix.recommendation && (
                                                <div style={{ color: '#a855f7', marginTop: 2, fontSize: '0.76rem', fontStyle: 'italic' }}>💡 {ix.recommendation}</div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* Summary */}
            {allPrescriptions.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 16 }}>
                    {[
                        { label: t('rx.activeMeds', 'Active Meds'), value: activeMedCount, color: '#22c55e' },
                        { label: t('rx.prescriptionsLabel', 'Prescriptions'), value: allPrescriptions.length, color: 'var(--primary, #E0AA3E)' },
                        { label: t('rx.lastIssued', 'Last Issued'), value: filteredRx[0] ? new Date(filteredRx[0].createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—', color: '#3b82f6' },
                    ].map(s => (
                        <div key={s.label} style={{ backgroundColor: 'var(--bg-surface)', borderRadius: 12, border: '1px solid var(--border)', padding: '14px 18px' }}>
                            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, marginTop: 4, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{s.label}</div>
                        </div>
                    ))}
                </div>
            )}

            {/* My medications (reconciled) */}
            {reconciled && (
                <div style={{ marginBottom: 16, borderRadius: 12, border: '1px solid var(--border)', overflow: 'hidden', backgroundColor: 'var(--bg-surface)' }}>
                    <div onClick={() => setShowReconciled(s => !s)} style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', gap: 10, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <ClipboardList size={18} color="#22c55e" />
                            <span style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-main)' }}>{t('rx.myMedications', 'My Medications')}</span>
                            <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: 10, backgroundColor: 'rgba(34,197,94,0.1)', color: '#22c55e' }}>
                                {memberFilter ? `${filteredReconciled.length}/${allReconciled.length}` : (reconciled.summary?.total || 0)}
                            </span>
                            {reconciled.summary?.selfReported > 0 && (
                                <span style={{ fontSize: '0.68rem', padding: '2px 7px', borderRadius: 8, backgroundColor: 'rgba(59,130,246,0.08)', color: '#3b82f6', fontWeight: 600 }}>
                                    {reconciled.summary.selfReported} {t('rx.selfReported', 'self-reported')}
                                </span>
                            )}
                            {reconciled.summary?.duplicates > 0 && (
                                <span style={{ fontSize: '0.68rem', padding: '2px 7px', borderRadius: 8, backgroundColor: 'rgba(245,158,11,0.08)', color: '#f59e0b', fontWeight: 600 }}>
                                    {reconciled.summary.duplicates} {t('rx.duplicates', 'duplicates')}
                                </span>
                            )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <button onClick={e => { e.stopPropagation(); setAddingSelfMed(s => !s); setShowReconciled(true); }} style={{
                                display: 'flex', alignItems: 'center', gap: 4, padding: '5px 12px', borderRadius: 8,
                                border: '1px solid rgba(59,130,246,0.3)', background: 'transparent', color: '#3b82f6',
                                fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer',
                            }}><UserPlus size={12} /> {t('rx.addMedication', 'Add Medication')}</button>
                            {showReconciled ? <ChevronDown size={14} color="var(--text-muted)" /> : <ChevronRight size={14} color="var(--text-muted)" />}
                        </div>
                    </div>

                    {showReconciled && (
                        <div style={{ borderTop: '1px solid var(--border)', padding: '14px 18px' }}>
                            {addingSelfMed && (
                                <div style={{
                                    display: 'flex', gap: 8, marginBottom: 14, alignItems: 'flex-end', flexWrap: 'wrap',
                                    padding: 12, borderRadius: 10, backgroundColor: 'rgba(59,130,246,0.04)', border: '1px solid rgba(59,130,246,0.15)',
                                }}>
                                    {[
                                        { key: 'drugName', label: t('rx.drugName', 'Drug Name *'), placeholder: 'e.g. Metformin', flex: '1 1 160px', autoFocus: true },
                                        { key: 'dosage', label: t('rx.dosage', 'Dosage'), placeholder: 'e.g. 500mg', flex: '0 1 120px' },
                                        { key: 'frequency', label: t('rx.frequency', 'Frequency'), placeholder: 'e.g. Twice daily', flex: '0 1 130px' },
                                        { key: 'prescribedBy', label: t('rx.prescribedBy', 'Prescribed By'), placeholder: 'e.g. Dr. Omar', flex: '0 1 140px' },
                                    ].map(f => (
                                        <div key={f.key} style={{ flex: f.flex }}>
                                            <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 3 }}>{f.label}</label>
                                            <input
                                                value={selfMedForm[f.key]}
                                                onChange={e => setSelfMedForm(p => ({ ...p, [f.key]: e.target.value }))}
                                                onKeyDown={e => e.key === 'Enter' && handleAddSelfMed()}
                                                placeholder={f.placeholder}
                                                autoFocus={f.autoFocus}
                                                style={smallInput}
                                            />
                                        </div>
                                    ))}
                                    <button onClick={handleAddSelfMed} disabled={!selfMedForm.drugName.trim()} style={{
                                        padding: '7px 14px', borderRadius: 8, border: 'none', backgroundColor: '#3b82f6',
                                        color: '#fff', fontSize: '0.78rem', fontWeight: 600,
                                        cursor: selfMedForm.drugName.trim() ? 'pointer' : 'not-allowed',
                                        opacity: selfMedForm.drugName.trim() ? 1 : 0.6, whiteSpace: 'nowrap',
                                    }}>{t('common.add', 'Add')}</button>
                                    <button onClick={() => setAddingSelfMed(false)} style={{
                                        padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)',
                                        background: 'transparent', color: 'var(--text-muted)', fontSize: '0.78rem', cursor: 'pointer',
                                    }}><X size={13} /></button>
                                </div>
                            )}

                            {filteredReconciled.length === 0 ? (
                                <div style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                                    {allReconciled.length === 0
                                        ? t('rx.noMeds', 'No medications recorded. Add yours with the button above.')
                                        : t('rx.noMedsForMember', 'No medications recorded for this family member.')}
                                </div>
                            ) : (
                                <div style={{ display: 'grid', gap: 6 }}>
                                    {filteredReconciled.map(med => {
                                        const reminderInfo = medReminders[med.drugName];
                                        const isSetting = settingReminder === med.id;
                                        return (
                                            <div key={med.id}>
                                                <div style={{
                                                    display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderRadius: 8,
                                                    backgroundColor: med.isDuplicate ? 'rgba(245,158,11,0.04)' : 'rgba(255,255,255,0.02)',
                                                    border: med.isDuplicate ? '1px solid rgba(245,158,11,0.15)' : '1px solid transparent',
                                                    flexWrap: 'wrap',
                                                }}>
                                                    <Pill size={14} color={med.source === 'SELF_REPORTED' ? '#3b82f6' : '#22c55e'} />
                                                    <div style={{ flex: 1, minWidth: 140 }}>
                                                        <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                                            {med.drugName}
                                                            {med.dosage && <span style={{ fontSize: '0.7rem', fontWeight: 500, padding: '1px 6px', borderRadius: 4, backgroundColor: 'rgba(224,170,62,0.08)', color: 'var(--primary, #E0AA3E)' }}>{med.dosage}</span>}
                                                            {med.isDuplicate && <span style={{ fontSize: '0.6rem', fontWeight: 700, padding: '1px 5px', borderRadius: 4, backgroundColor: 'rgba(245,158,11,0.1)', color: '#f59e0b' }}>DUPLICATE</span>}
                                                        </div>
                                                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', gap: 8, marginTop: 2, flexWrap: 'wrap' }}>
                                                            {med.frequency && <span>{med.frequency}</span>}
                                                            {med.prescribedBy && <span>by {med.prescribedBy}</span>}
                                                            {med.forMember && med.forMember !== 'Self' && <span>for {med.forMember}</span>}
                                                        </div>
                                                    </div>

                                                    <span style={{
                                                        fontSize: '0.65rem', fontWeight: 700, padding: '2px 8px', borderRadius: 8, whiteSpace: 'nowrap',
                                                        backgroundColor: med.source === 'SELF_REPORTED' ? 'rgba(59,130,246,0.08)' : 'rgba(34,197,94,0.08)',
                                                        color: med.source === 'SELF_REPORTED' ? '#3b82f6' : '#22c55e',
                                                    }}>{med.source === 'SELF_REPORTED' ? t('rx.selfReportedBadge', 'Self-reported') : t('rx.prescribed', 'Prescribed')}</span>

                                                    {reminderInfo?.count > 0 && (
                                                        <span style={{
                                                            fontSize: '0.6rem', fontWeight: 700, padding: '2px 7px', borderRadius: 8,
                                                            backgroundColor: 'rgba(34,197,94,0.08)', color: '#22c55e', whiteSpace: 'nowrap',
                                                        }}>{reminderInfo.count} {t('rx.reminders', 'reminders')}</span>
                                                    )}

                                                    {med.frequency && (
                                                        reminderInfo?.count > 0 ? (
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                                                                <button onClick={() => { setSettingReminder(isSetting ? null : med.id); setFirstDoseTime('08:00'); }}
                                                                    title={t('rx.editReminder', 'Edit reminder times')}
                                                                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 3, color: '#22c55e' }}><BellRing size={14} /></button>
                                                                <button onClick={() => handlePauseReminders(med.drugName)} disabled={reminderBusy === med.drugName}
                                                                    title={t('rx.pauseReminders', 'Pause reminders')}
                                                                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 3, color: 'var(--text-muted)' }}><Ban size={12} /></button>
                                                            </div>
                                                        ) : (
                                                            <button onClick={() => { setSettingReminder(isSetting ? null : med.id); setFirstDoseTime('08:00'); }}
                                                                title={t('rx.setReminder', 'Set pill reminder')}
                                                                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 3, color: isSetting ? 'var(--primary, #E0AA3E)' : 'var(--text-muted)' }}>
                                                                {isSetting ? <BellRing size={14} /> : <Bell size={14} />}
                                                            </button>
                                                        )
                                                    )}

                                                    {med.canDelete && (
                                                        <button onClick={() => handleRemoveSelfMed(med.id)} title={t('common.remove', 'Remove')}
                                                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2 }}><X size={13} /></button>
                                                    )}
                                                </div>

                                                {isSetting && (
                                                    <div style={{
                                                        margin: '4px 0 6px 34px', padding: '10px 14px', borderRadius: 8,
                                                        backgroundColor: 'rgba(224,170,62,0.04)', border: '1px solid rgba(224,170,62,0.15)',
                                                        display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
                                                    }}>
                                                        <Bell size={14} color="var(--primary, #E0AA3E)" />
                                                        <span style={{ fontSize: '0.78rem', color: 'var(--text-main)', fontWeight: 600 }}>{t('rx.firstDose', 'First dose time:')}</span>
                                                        <input type="time" value={firstDoseTime} onChange={e => setFirstDoseTime(e.target.value)}
                                                            style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.84rem', outline: 'none' }} />
                                                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                                            "{med.frequency}" → {t('rx.autoDoses', 'other doses auto-calculated')}
                                                        </span>
                                                        <button onClick={() => handleSetReminder(med)} disabled={reminderBusy === med.drugName} style={{
                                                            padding: '5px 14px', borderRadius: 7, border: 'none', backgroundColor: 'var(--primary, #E0AA3E)',
                                                            color: '#000', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer',
                                                            display: 'flex', alignItems: 'center', gap: 4,
                                                        }}><BellRing size={12} /> {t('rx.setReminderBtn', 'Set Reminder')}</button>
                                                        <button onClick={() => setSettingReminder(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2 }}><X size={13} /></button>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* Tabs + search */}
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {['all', 'signed', 'sent', 'dispensed', 'external'].map(tab => (
                        <button key={tab} onClick={() => setStatusTab(tab)} style={{
                            padding: '5px 14px', borderRadius: 20, fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer',
                            border: `1px solid ${statusTab === tab ? 'rgba(224,170,62,0.3)' : 'var(--border)'}`,
                            backgroundColor: statusTab === tab ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)',
                            color: statusTab === tab ? 'var(--primary, #E0AA3E)' : 'var(--text-muted)',
                            textTransform: 'capitalize',
                        }}>{tab === 'external' ? `${t('rx.selfLogged', 'Self-Logged')} (${externalRxCards.length})` : tab}</button>
                    ))}
                </div>
                <div style={{ marginLeft: 'auto', position: 'relative' }}>
                    <input
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        placeholder={t('rx.searchPlaceholder', 'Search drug, doctor, complaint...')}
                        style={{
                            padding: '6px 12px 6px 30px', borderRadius: 8, border: '1px solid var(--border)',
                            backgroundColor: 'var(--bg-input)', color: 'var(--text-main)',
                            fontSize: '0.8rem', outline: 'none', width: 240, boxSizing: 'border-box',
                        }}
                    />
                    <Search size={13} color="var(--text-muted)" style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)' }} />
                </div>
            </div>

            {/* Doctor / member filters */}
            {(uniqueDoctors.length > 1 || uniqueMembers.length > 0) && (
                <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                    {uniqueDoctors.length > 1 && (
                        <>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>{t('rx.doctor', 'Doctor')}:</span>
                            <button onClick={() => setDoctorFilter(null)} style={{
                                padding: '4px 12px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                border: `1px solid ${doctorFilter === null ? 'rgba(224,170,62,0.3)' : 'var(--border)'}`,
                                backgroundColor: doctorFilter === null ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)',
                                color: doctorFilter === null ? 'var(--primary, #E0AA3E)' : 'var(--text-muted)',
                            }}>{t('common.all', 'All')}</button>
                            {uniqueDoctors.map(doc => (
                                <button key={doc} onClick={() => setDoctorFilter(doctorFilter === doc ? null : doc)} style={{
                                    padding: '4px 12px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                    border: `1px solid ${doctorFilter === doc ? 'rgba(59,130,246,0.3)' : 'var(--border)'}`,
                                    backgroundColor: doctorFilter === doc ? 'rgba(59,130,246,0.1)' : 'var(--bg-surface)',
                                    color: doctorFilter === doc ? '#3b82f6' : 'var(--text-muted)',
                                    display: 'flex', alignItems: 'center', gap: 4,
                                }}><Stethoscope size={11} /> {withTitle(doc)}</button>
                            ))}
                        </>
                    )}
                    {uniqueMembers.length > 0 && (
                        <>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, marginLeft: uniqueDoctors.length > 1 ? 8 : 0 }}>{t('rx.member', 'Member')}:</span>
                            <button onClick={() => setMemberFilter(null)} style={{
                                padding: '4px 12px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                border: `1px solid ${!memberFilter ? 'rgba(224,170,62,0.3)' : 'var(--border)'}`,
                                backgroundColor: !memberFilter ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)',
                                color: !memberFilter ? 'var(--primary, #E0AA3E)' : 'var(--text-muted)',
                            }}>{t('common.all', 'All')}</button>
                            <button onClick={() => setMemberFilter(memberFilter === SELF ? null : SELF)} style={{
                                padding: '4px 12px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                border: `1px solid ${memberFilter === SELF ? 'rgba(6,182,212,0.3)' : 'var(--border)'}`,
                                backgroundColor: memberFilter === SELF ? 'rgba(6,182,212,0.1)' : 'var(--bg-surface)',
                                color: memberFilter === SELF ? '#06b6d4' : 'var(--text-muted)',
                            }}>{t('rx.self', 'Self')}</button>
                            {uniqueMembers.map(name => (
                                <button key={name} onClick={() => setMemberFilter(memberFilter === name ? null : name)} style={{
                                    padding: '4px 12px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                    border: `1px solid ${memberFilter === name ? 'rgba(168,85,247,0.3)' : 'var(--border)'}`,
                                    backgroundColor: memberFilter === name ? 'rgba(168,85,247,0.1)' : 'var(--bg-surface)',
                                    color: memberFilter === name ? '#a855f7' : 'var(--text-muted)',
                                    display: 'flex', alignItems: 'center', gap: 4,
                                }}><Users size={11} /> {name}</button>
                            ))}
                        </>
                    )}
                </div>
            )}

            {(doctorFilter || memberFilter) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    <Filter size={13} />
                    <span>{t('rx.showing', 'Showing')} {filteredRx.length} / {allPrescriptions.length}</span>
                    <button onClick={() => { setDoctorFilter(null); setMemberFilter(null); setSearchQuery(''); setStatusTab('all'); }} style={{
                        padding: '3px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'none',
                        color: 'var(--text-muted)', fontSize: '0.72rem', cursor: 'pointer', fontWeight: 600,
                        display: 'flex', alignItems: 'center', gap: 4,
                    }}><X size={11} /> {t('common.clearAll', 'Clear all')}</button>
                </div>
            )}

            {/* Empty */}
            {filteredRx.length === 0 && (
                <div style={{ textAlign: 'center', padding: '4rem 2rem', backgroundColor: 'var(--bg-surface)', borderRadius: 12, border: '1px solid var(--border)' }}>
                    <Pill size={48} color="var(--text-muted)" style={{ marginBottom: 16 }} />
                    <h3 style={{ color: 'var(--text-main)', margin: '0 0 8px 0' }}>
                        {q ? t('rx.noMatch', 'No prescriptions match your search') : t('rx.empty', 'No prescriptions yet')}
                    </h3>
                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>
                        {q ? t('rx.noMatchHint', 'Try a different drug or doctor name') : t('rx.emptyHint', 'Prescriptions from your doctors will appear here')}
                    </p>
                </div>
            )}

            {/* Prescription cards */}
            <div style={{ display: 'grid', gap: '10px' }}>
                {filteredRx.map(rx => {
                    const st = STATUS_CONFIG[rx.status] || STATUS_CONFIG.SIGNED;
                    const meds = Array.isArray(rx.medications) ? rx.medications : [];
                    const isExpanded = expandedRx === rx.id;
                    const isExternal = rx._source === 'EXTERNAL_VISIT';
                    return (
                        <div key={rx.id} style={{ borderRadius: 10, backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', overflow: 'hidden' }}>
                            <div
                                onClick={() => setExpandedRx(isExpanded ? null : rx.id)}
                                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', cursor: 'pointer', flexWrap: 'wrap' }}
                            >
                                <div style={{ position: 'relative', flexShrink: 0 }}>
                                    <div style={{ width: 42, height: 42, borderRadius: 10, background: `${st.color}1f`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <Pill size={20} color={st.color} />
                                    </div>
                                    {meds.length > 0 && (
                                        <span style={{
                                            position: 'absolute', top: -5, right: -5, width: 17, height: 17, borderRadius: '50%',
                                            backgroundColor: st.color, color: '#fff', fontSize: '0.6rem', fontWeight: 800,
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        }}>{meds.length}</span>
                                    )}
                                </div>

                                <div style={{ flex: 1, minWidth: 160 }}>
                                    <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-main)' }}>
                                        {meds.length} {t('rx.medicationCount', 'medication(s)')}
                                        {rx.visit?.chiefComplaint && <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}> · {rx.visit.chiefComplaint}</span>}
                                    </div>
                                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', gap: 10, marginTop: 2, flexWrap: 'wrap' }}>
                                        {rx.physician?.user?.displayName && (
                                            <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                                                <Stethoscope size={11} />
                                                {withTitle(rx.physician.user.displayName)}
                                            </span>
                                        )}
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Calendar size={11} />{new Date(rx.createdAt).toLocaleDateString()}</span>
                                    </div>
                                    <div style={{ display: 'flex', gap: 5, marginTop: 5, flexWrap: 'wrap' }}>
                                        {meds.slice(0, 3).map((m, i) => (
                                            <span key={i} style={{
                                                fontSize: '0.68rem', padding: '2px 8px', borderRadius: 10,
                                                backgroundColor: m.stoppedAt ? 'rgba(239,68,68,0.08)' : 'rgba(224,170,62,0.08)',
                                                color: m.stoppedAt ? '#ef4444' : 'var(--primary, #E0AA3E)', fontWeight: 500,
                                                textDecoration: m.stoppedAt ? 'line-through' : 'none',
                                            }}>{m.drugName}</span>
                                        ))}
                                        {meds.length > 3 && <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>+{meds.length - 3}</span>}
                                    </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, flexWrap: 'wrap' }} onClick={e => e.stopPropagation()}>
                                    {!isExternal && ['SENT', 'CONFIRMED', 'DISPENSED'].includes(rx.status) && (
                                        <button onClick={e => handleDownloadPDF(rx.id, e)} disabled={downloadingPdf === rx.id} style={{
                                            padding: '5px 12px', borderRadius: 6, border: '1px solid var(--border)',
                                            backgroundColor: 'transparent', color: 'var(--text-main)',
                                            fontSize: '0.73rem', fontWeight: 600, cursor: downloadingPdf === rx.id ? 'wait' : 'pointer',
                                            display: 'flex', alignItems: 'center', gap: 4,
                                        }}><FileDown size={11} /> {downloadingPdf === rx.id ? t('common.opening', 'Opening...') : 'PDF'}</button>
                                    )}
                                    <span style={{ fontSize: '0.68rem', fontWeight: 600, padding: '3px 9px', borderRadius: 12, backgroundColor: `${st.color}26`, color: st.color }}>
                                        {st.label}
                                    </span>
                                    {isExpanded ? <ChevronDown size={14} color="var(--text-muted)" /> : <ChevronRight size={14} color="var(--text-muted)" />}
                                </div>
                            </div>

                            {isExpanded && meds.length > 0 && (
                                <div style={{ borderTop: '1px solid var(--border)', padding: '14px 16px', backgroundColor: 'rgba(0,0,0,0.12)' }}>
                                    <div style={{ overflowX: 'auto' }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                                            <thead>
                                                <tr style={{ color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.65rem' }}>
                                                    {[t('rx.drug', 'Drug'), t('rx.dosage', 'Dosage'), t('rx.frequency', 'Frequency'), t('rx.duration', 'Duration'), t('rx.route', 'Route'), ''].map((h, i) => (
                                                        <th key={i} style={{ textAlign: h ? 'left' : 'right', padding: '4px 8px', fontWeight: 700 }}>{h}</th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {meds.map((m, i) => (
                                                    <tr key={i} style={{ borderTop: '1px solid var(--border)', opacity: m.stoppedAt ? 0.55 : 1 }}>
                                                        <td style={{ padding: '7px 8px', fontWeight: 600, color: 'var(--text-main)', textDecoration: m.stoppedAt ? 'line-through' : 'none' }}>
                                                            {m.drugName}
                                                            {m.stoppedAt && (
                                                                <span style={{ marginLeft: 6, fontSize: '0.6rem', fontWeight: 700, padding: '1px 6px', borderRadius: 4, backgroundColor: 'rgba(239,68,68,0.1)', color: '#ef4444', textDecoration: 'none', display: 'inline-block' }}>
                                                                    {t('rx.stopped', 'Stopped')}
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td style={{ padding: '7px 8px', color: 'var(--text-muted)' }}>{m.dosage || '—'}</td>
                                                        <td style={{ padding: '7px 8px', color: 'var(--text-muted)' }}>{m.frequency || '—'}</td>
                                                        <td style={{ padding: '7px 8px', color: 'var(--text-muted)' }}>{m.duration || '—'}</td>
                                                        <td style={{ padding: '7px 8px', color: 'var(--text-muted)' }}>{m.route || '—'}</td>
                                                        <td style={{ padding: '7px 4px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                            {!isExternal && (
                                                                <button
                                                                    onClick={e => handleToggleMedication(rx.id, i, !!m.stoppedAt, e)}
                                                                    disabled={medActionLoading === `${rx.id}-${i}`}
                                                                    style={{
                                                                        display: 'inline-flex', alignItems: 'center', gap: 3,
                                                                        padding: '3px 8px', borderRadius: 5,
                                                                        border: `1px solid ${m.stoppedAt ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.2)'}`,
                                                                        backgroundColor: m.stoppedAt ? 'rgba(34,197,94,0.06)' : 'rgba(239,68,68,0.04)',
                                                                        color: m.stoppedAt ? '#22c55e' : '#ef4444',
                                                                        fontSize: '0.65rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
                                                                    }}
                                                                >
                                                                    {m.stoppedAt ? <><Play size={9} /> {t('rx.resume', 'Resume')}</> : <><Ban size={9} /> {t('rx.stopTaking', 'Stop Taking')}</>}
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                                        {!isExternal && rx.visitId && (
                                            <button onClick={() => navigate(`/visits/${rx.visitId}`)} style={{
                                                padding: '5px 14px', borderRadius: 7, border: '1px solid var(--border)',
                                                background: 'none', color: 'var(--primary, #E0AA3E)', fontSize: '0.74rem',
                                                cursor: 'pointer', fontWeight: 600,
                                            }}>{t('rx.openVisit', 'Open Visit')} →</button>
                                        )}
                                        {!isExternal && ['SENT', 'CONFIRMED', 'DISPENSED'].includes(rx.status) && rx.refillStatus !== 'PENDING' && (
                                            <button onClick={e => handleRefillRequest(rx.id, e)} disabled={refillLoading === rx.id} style={{
                                                padding: '5px 14px', borderRadius: 7, border: '1px solid rgba(168,85,247,0.25)',
                                                backgroundColor: 'rgba(168,85,247,0.06)', color: '#a855f7', fontSize: '0.74rem',
                                                cursor: refillLoading === rx.id ? 'wait' : 'pointer', fontWeight: 600,
                                                display: 'inline-flex', alignItems: 'center', gap: 5,
                                            }}><RefreshCw size={12} /> {refillLoading === rx.id ? t('rx.requesting', 'Requesting...') : t('rx.requestRefill', 'Request Refill')}</button>
                                        )}
                                        {rx.refillStatus && (
                                            <span style={{
                                                display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.68rem', fontWeight: 700,
                                                padding: '3px 10px', borderRadius: 8,
                                                backgroundColor: rx.refillStatus === 'PENDING' ? 'rgba(245,158,11,0.1)' : rx.refillStatus === 'APPROVED' ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
                                                color: rx.refillStatus === 'PENDING' ? '#f59e0b' : rx.refillStatus === 'APPROVED' ? '#22c55e' : '#ef4444',
                                            }}><RefreshCw size={10} /> {t('rx.refill', 'Refill')} {rx.refillStatus.toLowerCase()}</span>
                                        )}
                                    </div>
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
