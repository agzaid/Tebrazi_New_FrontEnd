import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Pill, Send, Clock, CheckCircle, Package, AlertTriangle, ChevronRight, ChevronDown,
    Calendar, Stethoscope, X, FileDown, Search, RefreshCw, Users, Filter, Shield,
    ClipboardList, UserPlus, Ban, Play, Globe, Bell, BellRing, AlarmClock,
} from 'lucide-react';
import patientApi from '../patientApi';
import toast from '../../utils/toast';
import LoadingSpinner from '../../components/LoadingSpinner';
import ConfirmModal from '../../components/ConfirmModal';
import MedicationAttachmentTile from '../components/MedicationAttachmentTile';
import {
    ATTACHMENT_ACCEPT, attachmentKey, useMedicationAttachments, useObjectUrl,
} from '../medicationAttachments';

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

/** A drug is in the Pill Organiser per person: two family members can take the same drug. */
const reminderKey = (drugName, subprofileId) => `${subprofileId || ''}|${drugName}`;

const emptySelfMedForm = {
    drugName: '', dosage: '', frequency: '', prescribedBy: '', subprofileId: '',
    // Staged, not uploaded: the drug name the file is filed under is only final on Add.
    attachmentFile: null,
};

/**
 * PrescriptionsPage — everything the patient takes.
 *
 * Prescriptions written by doctors, medications the patient reports themselves,
 * pill reminders and the drug-interaction check, all on `/api/patient/*`.
 */
const PrescriptionsPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();

    const [reconciled, setReconciled] = useState(null);
    const [medReminders, setMedReminders] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [family, setFamily] = useState([]);
    const [memberFilter, setMemberFilter] = useState(null);

    const [interactions, setInteractions] = useState(null);
    const [checkingInteractions, setCheckingInteractions] = useState(false);

    const [showReconciled, setShowReconciled] = useState(true);
    const [addingSelfMed, setAddingSelfMed] = useState(false);
    const [selfMedForm, setSelfMedForm] = useState(emptySelfMedForm);
    const [selfMedBusy, setSelfMedBusy] = useState(false);
    const [attachmentTarget, setAttachmentTarget] = useState(null); // { drugName, subprofileId }
    const rowAttachmentInput = useRef(null);
    const newAttachmentInput = useRef(null);

    const attachments = useMedicationAttachments();
    const stagedAttachmentUrl = useObjectUrl(selfMedForm.attachmentFile);

    const [settingReminder, setSettingReminder] = useState(null);
    const [firstDoseTime, setFirstDoseTime] = useState('08:00');
    const [reminderFrequency, setReminderFrequency] = useState('');
    const [reminderBusy, setReminderBusy] = useState(null);

    const fetchReconciled = useCallback(async () => {
        try {
            const res = await patientApi.get('/medications/reconciled');
            setReconciled(res.data);
            setError('');
        } catch (err) {
            setError(err.response?.data?.error || t('rx.loadFailed', 'Failed to load your medications'));
        } finally {
            setLoading(false);
        }
    }, [t]);

    // Which medications are switched on for the Pill Organiser = which have active dose reminders.
    const fetchMedReminders = useCallback(async () => {
        try {
            const res = await patientApi.get('/reminders', { params: { type: 'MEDICATION', status: 'ACTIVE' } });
            const byDrug = {};
            (res.data || []).forEach(r => {
                const drug = drugNameFromReminder(r);
                if (!drug) return;
                const key = reminderKey(drug, r.subprofileId);
                if (!byDrug[key]) byDrug[key] = { count: 0, reminders: [] };
                byDrug[key].count += 1;
                byDrug[key].reminders.push(r);
            });
            setMedReminders(byDrug);
        } catch { /* the bell just shows as off */ }
    }, []);

    useEffect(() => { fetchReconciled(); }, [fetchReconciled]);
    useEffect(() => { fetchMedReminders(); }, [fetchMedReminders]);
    useEffect(() => {
        patientApi.get('/family')
            .then(res => setFamily((res.data || []).filter(m => m.relation !== 'SELF')))
            .catch(() => setFamily([]));
    }, []);

    // ── Self-reported medications ────────────────────────────────────────────
    const handleAddSelfMed = async () => {
        const drugName = selfMedForm.drugName.trim();
        if (!drugName || selfMedBusy) return;

        const subprofileId = selfMedForm.subprofileId || null;
        const attachmentFile = selfMedForm.attachmentFile;
        setSelfMedBusy(true);
        try {
            await patientApi.post('/medications', {
                drugName,
                dosage: selfMedForm.dosage.trim() || null,
                frequency: selfMedForm.frequency.trim() || null,
                prescribedBy: selfMedForm.prescribedBy.trim() || null,
                subprofileId,
            });
            setSelfMedForm(emptySelfMedForm);
            setAddingSelfMed(false);
            await fetchReconciled();

            if (attachmentFile) {
                // The medication is already saved; a failed attachment must not claim it was not.
                try {
                    await attachments.upload(attachmentFile, drugName, subprofileId);
                    toast.success(t('rx.medAndAttachmentAdded', 'Medication and photo/file added'));
                } catch (err) {
                    setError(err.response?.data?.error
                        || t('rx.attachmentAddFailed', 'Medication added, but the photo/file could not be uploaded'));
                }
            } else {
                toast.success(t('rx.medAdded', 'Medication added'));
            }
        } catch (err) {
            setError(err.response?.data?.error || t('rx.medAddFailed', 'Failed to add medication'));
        } finally {
            setSelfMedBusy(false);
        }
    };

    // ── Photo / file attachments ─────────────────────────────────────────────
    const pickRowAttachment = (med) => {
        setAttachmentTarget({ drugName: med.drugName, subprofileId: memberIdOf(med) });
        rowAttachmentInput.current?.click();
    };

    const handleRowAttachmentPick = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file || !attachmentTarget) return;
        try {
            await attachments.upload(file, attachmentTarget.drugName, attachmentTarget.subprofileId);
            toast.success(t('rx.attachmentSaved', 'Photo/file saved'));
        } catch (err) {
            setError(err.response?.data?.error
                || t('rx.attachmentFailed', 'Could not upload the photo/file'));
        }
    };

    const handleNewAttachmentPick = (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) setSelfMedForm(prev => ({ ...prev, attachmentFile: file }));
    };

    const handleRemoveAttachment = async (attachment) => {
        try {
            await attachments.remove(attachment);
            toast.success(t('rx.attachmentRemoved', 'Photo/file removed'));
        } catch (err) {
            setError(err.response?.data?.error
                || t('rx.attachmentRemoveFailed', 'Could not remove the photo/file'));
        }
    };

    const [deleteTarget, setDeleteTarget] = useState(null);

    const confirmRemoveMed = async () => {
        const med = deleteTarget;
        setDeleteTarget(null);
        if (!med) return;
        try {
            await patientApi.delete(`/medications/${med.id}`);
            // A removed medication must not keep nagging from the Pill Organiser.
            const reminders = medReminders[reminderKey(med.drugName, memberIdOf(med))]?.reminders || [];
            await Promise.all(reminders.map(r => patientApi.put(`/reminders/${r.id}/dismiss`)));
            toast.success(t('rx.medRemoved', 'Medication removed'));
            fetchReconciled();
            fetchMedReminders();
        } catch (err) {
            setError(err.response?.data?.error || t('rx.medRemoveFailed', 'Failed to remove medication'));
        }
    };

    // ── Pill Organiser switch ────────────────────────────────────────────────
    /** A reconciled medication carries only the member's NAME; reminders are keyed by id. */
    const memberIdOf = (med) => (med.forMember && med.forMember !== 'Self'
        ? family.find(m => m.name === med.forMember)?.id || null
        : null);

    const openReminderPanel = (med, isSetting) => {
        setSettingReminder(isSetting ? null : med.id);
        setFirstDoseTime('08:00');
        setReminderFrequency(med.frequency || '');
    };

    // Switching the bell on schedules the doses; they appear in the Pill Organiser.
    const handleSetReminder = async (med) => {
        const frequency = reminderFrequency.trim();
        if (!frequency) {
            setError(t('rx.noFrequency', 'Enter how often you take it — e.g. twice daily'));
            return;
        }
        if (!firstDoseTime) {
            setError(t('rx.noFirstDose', 'Pick the time of the first dose'));
            return;
        }
        setReminderBusy(med.drugName);
        try {
            await patientApi.post('/reminders/medication-schedule', {
                drugName: med.drugName,
                dosage: med.dosage || '',
                frequency,
                firstDoseTime,
                subprofileId: memberIdOf(med),
                // Dose times are the patient's wall clock; the server stores UTC instants.
                utcOffsetMinutes: new Date().getTimezoneOffset(),
            });
            setSettingReminder(null);
            setError('');
            toast.success(t('rx.addedToOrganizer', `${med.drugName} added to your Pill Organiser`));
            fetchMedReminders();
        } catch (err) {
            setError(err.response?.data?.error || t('rx.reminderFailed', 'Failed to set reminder'));
        } finally {
            setReminderBusy(null);
        }
    };

    // Switching it off takes the medication out of the Pill Organiser again.
    const handleRemoveFromOrganizer = async (med) => {
        const list = medReminders[reminderKey(med.drugName, memberIdOf(med))]?.reminders || [];
        if (!list.length) return;
        setReminderBusy(med.drugName);
        try {
            await Promise.all(list.map(r => patientApi.put(`/reminders/${r.id}/dismiss`)));
            toast.success(t('rx.removedFromOrganizer', `${med.drugName} removed from your Pill Organiser`));
            fetchMedReminders();
        } catch (err) {
            setError(err.response?.data?.error || t('rx.pauseFailed', 'Failed to remove from the Pill Organiser'));
        } finally {
            setReminderBusy(null);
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
    // The member filter is keyed by NAME: a reconciled medication only ever carries `forMember`.
    const SELF = '__self__';

    const allReconciled = reconciled?.medications || [];
    const filteredReconciled = allReconciled.filter(med => {
        if (!memberFilter) return true;
        const member = med.forMember && med.forMember !== 'Self' ? med.forMember : null;
        return memberFilter === SELF ? !member : member === memberFilter;
    });

    const uniqueMembers = [...new Set([
        ...family.map(m => m.name),
        ...allReconciled.map(med => med.forMember),
    ].filter(name => name && name !== 'Self'))];

    if (loading) return <LoadingSpinner message={t('rx.loading', 'Loading prescriptions...')} />;

    return (
        <div style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto' }}>
            <input ref={rowAttachmentInput} type="file" accept={ATTACHMENT_ACCEPT}
                onChange={handleRowAttachmentPick} style={{ display: 'none' }} />
            <input ref={newAttachmentInput} type="file" accept={ATTACHMENT_ACCEPT}
                onChange={handleNewAttachmentPick} style={{ display: 'none' }} />
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', gap: 12, flexWrap: 'wrap' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 4px 0' }}>
                        {t('rx.title', 'Prescriptions')}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        {t('rx.subtitle', 'Your medications — switch the bell on to add one to your Pill Organiser')}
                    </p>
                </div>
                {/* <button onClick={handleCheckInteractions} disabled={checkingInteractions} style={{
                    display: 'flex', alignItems: 'center', gap: 6, padding: '8px 18px', borderRadius: 10,
                    border: '1px solid rgba(139,92,246,0.3)',
                    backgroundColor: interactions ? 'rgba(139,92,246,0.08)' : 'transparent',
                    color: '#a855f7', fontSize: '0.82rem', fontWeight: 600,
                    cursor: checkingInteractions ? 'wait' : 'pointer', opacity: checkingInteractions ? 0.7 : 1,
                }}>
                    <Shield size={15} /> {checkingInteractions ? t('rx.checking', 'Checking...') : t('rx.checkInteractions', 'Check Drug Interactions')}
                </button> */}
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

            {/* Member filter */}
            {uniqueMembers.length > 0 && (
                <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>{t('rx.member', 'Member')}:</span>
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
                                    {family.length > 0 && (
                                        <div style={{ flex: '0 1 160px' }}>
                                            <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 3 }}>{t('rx.forMember', 'For')}</label>
                                            <select
                                                value={selfMedForm.subprofileId}
                                                onChange={e => setSelfMedForm(p => ({ ...p, subprofileId: e.target.value }))}
                                                style={smallInput}
                                            >
                                                <option value="">{t('rx.self', 'Self')}</option>
                                                {family.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                                            </select>
                                        </div>
                                    )}
                                    <div style={{ flex: '0 0 auto' }}>
                                        <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 3 }}>
                                            {t('rx.photoOrFile', 'Photo or file')}
                                        </label>
                                        <MedicationAttachmentTile
                                            attachment={selfMedForm.attachmentFile
                                                ? { fileName: selfMedForm.attachmentFile.name, mimeType: selfMedForm.attachmentFile.type }
                                                : null}
                                            url={stagedAttachmentUrl}
                                            size={36}
                                            title={t('rx.attachPhotoOrFileHint', 'Attach a photo or a PDF/DOC/TXT file')}
                                            onPick={() => newAttachmentInput.current?.click()}
                                            onOpen={() => window.open(stagedAttachmentUrl, '_blank', 'noopener,noreferrer')}
                                            onRemove={() => setSelfMedForm(p => ({ ...p, attachmentFile: null }))}
                                        />
                                    </div>
                                    <button onClick={handleAddSelfMed} disabled={!selfMedForm.drugName.trim() || selfMedBusy} style={{
                                        padding: '7px 14px', borderRadius: 8, border: 'none', backgroundColor: '#3b82f6',
                                        color: '#fff', fontSize: '0.78rem', fontWeight: 600,
                                        cursor: selfMedForm.drugName.trim() && !selfMedBusy ? 'pointer' : 'not-allowed',
                                        opacity: selfMedForm.drugName.trim() && !selfMedBusy ? 1 : 0.6, whiteSpace: 'nowrap',
                                    }}>{selfMedBusy ? t('rx.adding', 'Adding...') : t('common.add', 'Add')}</button>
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
                                        const reminderInfo = medReminders[reminderKey(med.drugName, memberIdOf(med))];
                                        const inOrganizer = reminderInfo?.count > 0;
                                        const isSetting = settingReminder === med.id;
                                        const attachment = attachments.find(med.drugName, memberIdOf(med));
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

                                                    <MedicationAttachmentTile
                                                        attachment={attachment}
                                                        url={attachments.urlFor(attachment)}
                                                        size={36}
                                                        busy={attachments.busy === attachmentKey(med.drugName, memberIdOf(med))}
                                                        title={attachment
                                                            ? t('rx.openAttachment', 'Open the photo/file')
                                                            : t('rx.attachPhotoOrFile', 'Attach a photo or file')}
                                                        onPick={() => pickRowAttachment(med)}
                                                        onOpen={() => attachments.open(attachment)}
                                                        onRemove={attachment ? () => handleRemoveAttachment(attachment) : undefined}
                                                    />

                                                    {inOrganizer && (
                                                        <button onClick={() => navigate('/pill-organizer')} title={t('rx.openOrganizer', 'Open Pill Organiser')} style={{
                                                            display: 'flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 8,
                                                            border: 'none', cursor: 'pointer', fontSize: '0.65rem', fontWeight: 700, whiteSpace: 'nowrap',
                                                            backgroundColor: 'rgba(15,157,138,0.12)', color: '#0f9d8a',
                                                        }}><AlarmClock size={11} /> {t('rx.inOrganizer', 'In Pill Organiser')}</button>
                                                    )}

                                                    <button
                                                        disabled={reminderBusy === med.drugName}
                                                        onClick={() => (inOrganizer ? handleRemoveFromOrganizer(med) : openReminderPanel(med, isSetting))}
                                                        title={inOrganizer ? t('rx.removeFromOrganizer', 'Switch off — remove from Pill Organiser') : t('rx.setReminder', 'Switch on — add to Pill Organiser')}
                                                        style={{
                                                            background: 'none', border: 'none', cursor: 'pointer', padding: 3,
                                                            color: inOrganizer ? '#0f9d8a' : isSetting ? 'var(--primary, #E0AA3E)' : 'var(--text-muted)',
                                                        }}>
                                                        {inOrganizer || isSetting ? <BellRing size={15} /> : <Bell size={15} />}
                                                    </button>

                                                    {med.canDelete && (
                                                        <button onClick={() => setDeleteTarget(med)} title={t('common.remove', 'Remove')}
                                                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2 }}><X size={13} /></button>
                                                    )}
                                                </div>

                                                {isSetting && !inOrganizer && (
                                                    <div style={{
                                                        margin: '4px 0 6px 34px', padding: '10px 14px', borderRadius: 8,
                                                        backgroundColor: 'rgba(15,157,138,0.06)', border: '1px solid rgba(15,157,138,0.25)',
                                                        display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
                                                    }}>
                                                        <span style={{ fontSize: '0.78rem', color: 'var(--text-main)', fontWeight: 600 }}>{t('rx.firstDose', 'First dose time:')}</span>
                                                        <input type="time" className="po-time" value={firstDoseTime} onChange={e => setFirstDoseTime(e.target.value)}
                                                            style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.84rem', outline: 'none' }} />
                                                        <input value={reminderFrequency} onChange={e => setReminderFrequency(e.target.value)}
                                                            placeholder={t('rx.frequencyPlaceholder', 'e.g. twice daily')}
                                                            style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.84rem', outline: 'none', width: 140 }} />
                                                        <button onClick={() => handleSetReminder(med)} disabled={reminderBusy === med.drugName} style={{
                                                            padding: '5px 14px', borderRadius: 7, border: 'none', backgroundColor: '#0f9d8a',
                                                            color: '#fff', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer',
                                                            display: 'flex', alignItems: 'center', gap: 4,
                                                        }}><BellRing size={12} /> {t('rx.addToOrganizer', 'Add to Pill Organiser')}</button>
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

            <ConfirmModal
                isOpen={!!deleteTarget}
                title={t('rx.removeMedTitle', 'Remove medication?')}
                message={t('rx.removeMedMessage', { name: deleteTarget?.drugName || '', defaultValue: '{{name}} will be permanently removed from your medications. This action cannot be undone.' })}
                confirmLabel={t('rx.removeMedConfirm', 'Remove')}
                cancelLabel={t('common.cancel', 'Cancel')}
                onConfirm={confirmRemoveMed}
                onCancel={() => setDeleteTarget(null)}
            />
        </div>
    );
};

export default PrescriptionsPage;
