import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Bell, Plus, X, Check, Clock, Pill, Calendar,
    AlarmClock, Trash2, ChevronDown, User, AlertCircle,
    Heart, Users, Stethoscope, Zap, Search, ExternalLink, BellRing, ArrowRight
} from 'lucide-react';
import api from '../services/api';
import { useNavigate } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner';
import ConfirmModal from '../components/ConfirmModal';
import { useUserContext } from '../contexts/UserContextProvider';

const TYPE_META = {
    FOLLOW_UP: { label: 'Follow-up', color: '#3b82f6', icon: Calendar },
    MEDICATION: { label: 'Medication', color: '#22c55e', icon: Pill },
    APPOINTMENT: { label: 'Appointment', color: '#E0AA3E', icon: Clock },
    CUSTOM: { label: 'Custom', color: '#a855f7', icon: Bell },
};

const STATUS_COLORS = {
    ACTIVE: { bg: 'rgba(34,197,94,0.1)', border: 'rgba(34,197,94,0.3)', text: '#22c55e' },
    SNOOZED: { bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.3)', text: '#f59e0b' },
    COMPLETED: { bg: 'rgba(100,116,139,0.08)', border: 'rgba(100,116,139,0.2)', text: '#64748b' },
    DISMISSED: { bg: 'rgba(100,116,139,0.05)', border: 'rgba(100,116,139,0.15)', text: '#94a3b8' },
};

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box'
};

const RemindersPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [userType] = useState(() => {
        try { return JSON.parse(localStorage.getItem('user'))?.userType || 'PATIENT'; } catch { return 'PATIENT'; }
    });
    const { isClinicMode } = useUserContext();
    const isPhysician = userType === 'PHYSICIAN' || isClinicMode;
    const snoozeRef = useRef(null);

    const [reminders, setReminders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [filterType, setFilterType] = useState('');
    const [filterStatus, setFilterStatus] = useState('');

    // Create form
    const [showCreate, setShowCreate] = useState(false);
    const [patients, setPatients] = useState([]);
    const [form, setForm] = useState({ title: '', description: '', type: 'CUSTOM', remindAt: '', recurrence: '', patientUserId: '' });

    // PI3: Quick medication templates
    const [myMeds, setMyMeds] = useState([]);
    const [showQuickMed, setShowQuickMed] = useState(false);

    // A1: Search
    const [searchQuery, setSearchQuery] = useState('');
    // A3: Group by patient toggle
    const [groupByPatient, setGroupByPatient] = useState(false);
    // A4: Bulk select
    const [selected, setSelected] = useState(new Set());
    // B1: Snooze picker
    const [snoozePicker, setSnoozePicker] = useState(null);
    // Delete confirmation
    const [deleteTarget, setDeleteTarget] = useState(null);

    const fetchAll = useCallback(async () => {
        try {
            let url = '/reminders';
            const params = [];
            if (filterType) params.push(`type=${filterType}`);
            if (filterStatus) params.push(`status=${filterStatus}`);
            if (params.length) url += `?${params.join('&')}`;
            const res = await api.get(url);
            setReminders(res.data);
        } catch { setError('Failed to load'); }
        finally { setLoading(false); }
    }, [filterType, filterStatus]);

    useEffect(() => { fetchAll(); }, [fetchAll]);

    // PI3: Load patient's reconciled medications (self-reported + prescribed)
    useEffect(() => {
        if (!isPhysician) {
            api.get('/patients/medications/reconciled').then(r => {
                setMyMeds((r.data?.medications || []).filter(m => m.drugName));
            }).catch(() => {});
        }
    }, [isPhysician]);

    // P3: Click-outside dismiss for snooze picker
    useEffect(() => {
        if (!snoozePicker) return;
        const handler = (e) => {
            if (snoozeRef.current && !snoozeRef.current.contains(e.target)) {
                setSnoozePicker(null);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [snoozePicker]);

    useEffect(() => {
        if (isPhysician && showCreate && patients.length === 0) {
            api.get('/connections').then(r => {
                setPatients((r.data || []).filter(c => c.status === 'ACCEPTED'));
            }).catch(() => { });
        }
    }, [showCreate, isPhysician, patients.length]);

    const handleCreate = async () => {
        if (!form.title || !form.remindAt) { setError('Title and reminder time required'); return; }
        try {
            await api.post('/reminders', form);
            setShowCreate(false);
            setForm({ title: '', description: '', type: 'CUSTOM', remindAt: '', recurrence: '', patientUserId: '' });
            fetchAll();
        } catch (err) { setError(err.response?.data?.error || 'Failed'); }
    };

    const handleComplete = async (id) => {
        try { await api.put(`/reminders/${id}/complete`); fetchAll(); }
        catch { setError('Failed'); }
    };

    const handleSnooze = async (id, hours = 24) => {
        try { await api.put(`/reminders/${id}/snooze`, { hours }); fetchAll(); }
        catch { setError('Failed'); }
    };

    const handleDismiss = async (id) => {
        try { await api.put(`/reminders/${id}/dismiss`); fetchAll(); }
        catch { setError('Failed'); }
    };

    const handleDelete = (id) => {
        setDeleteTarget(id);
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        const id = deleteTarget;
        setDeleteTarget(null);
        try { await api.delete(`/reminders/${id}`); fetchAll(); }
        catch { setError('Failed to delete reminder'); }
    };

    const formatDateTime = (dt) => {
        const d = new Date(dt);
        const now = new Date();
        const diff = d - now;
        const absDiff = Math.abs(diff);

        if (absDiff < 60 * 60 * 1000) {
            const mins = Math.floor(absDiff / 60000);
            return diff > 0 ? `in ${mins}m` : `${mins}m ago`;
        }
        if (absDiff < 24 * 60 * 60 * 1000) {
            const hrs = Math.floor(absDiff / 3600000);
            return diff > 0 ? `in ${hrs}h` : `${hrs}h ago`;
        }
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    };

    // Stats
    const activeCount = reminders.filter(r => r.status === 'ACTIVE').length;
    const overdueCount = reminders.filter(r => r.isOverdue).length;
    const snoozedCount = reminders.filter(r => r.status === 'SNOOZED').length;
    const completedToday = reminders.filter(r => {
        if (r.status !== 'COMPLETED' || !r.completedAt) return false;
        const today = new Date();
        const comp = new Date(r.completedAt);
        return comp.toDateString() === today.toDateString();
    }).length;

    // A1+A2: Smart filtered & sorted list
    const smartList = reminders
        .filter(r => {
            if (!searchQuery) return true;
            const q = searchQuery.toLowerCase();
            return (r.title || '').toLowerCase().includes(q) ||
                   (r.description || '').toLowerCase().includes(q) ||
                   (r.forName || '').toLowerCase().includes(q);
        })
        .sort((a, b) => {
            const pri = { ACTIVE: 0, SNOOZED: 1, COMPLETED: 2, DISMISSED: 3 };
            const pa = a.isOverdue ? -1 : (pri[a.status] ?? 4);
            const pb = b.isOverdue ? -1 : (pri[b.status] ?? 4);
            if (pa !== pb) return pa - pb;
            return new Date(a.remindAt) - new Date(b.remindAt);
        });

    // A4: Bulk complete
    const toggleSelect = (id) => {
        setSelected(prev => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });
    };
    const handleBulkComplete = async () => {
        for (const id of selected) {
            try { await api.put(`/reminders/${id}/complete`); } catch {}
        }
        setSelected(new Set());
        fetchAll();
    };

    if (loading) return <LoadingSpinner message="Loading reminders..." />;

    // PI3: Quick med reminder creator — uses smart schedule endpoint
    const createMedReminder = async (med) => {
        if (!med.frequency) {
            // No frequency — fall back to simple daily reminder
            const now = new Date();
            now.setHours(8, 0, 0, 0);
            if (now < new Date()) now.setDate(now.getDate() + 1);
            try {
                await api.post('/reminders', {
                    title: `💊 ${med.drugName}`,
                    description: `${med.dosage || ''} — Take daily`.trim(),
                    type: 'MEDICATION',
                    remindAt: now.toISOString(),
                    recurrence: 'DAILY'
                });
                fetchAll();
                setShowQuickMed(false);
            } catch (err) { setError(err.response?.data?.error || 'Failed to create'); }
            return;
        }
        // Use smart schedule endpoint
        try {
            await api.post('/reminders/medication-schedule', {
                drugName: med.drugName,
                dosage: med.dosage || '',
                frequency: med.frequency,
                firstDoseTime: '08:00',
                medicationId: med.id
            });
            fetchAll();
            setShowQuickMed(false);
        } catch (err) { setError(err.response?.data?.error || 'Failed to create'); }
    };

    // P5: Compute next dose countdown for medication reminders
    const getNextDoseText = (r) => {
        if (r.type !== 'MEDICATION' || r.status !== 'ACTIVE') return null;
        const remindTime = new Date(r.remindAt);
        const now = new Date();
        const diff = remindTime - now;
        if (diff < 0) return null; // overdue, handled elsewhere
        if (diff < 60 * 60 * 1000) {
            return `Next dose in ${Math.ceil(diff / 60000)}m`;
        }
        if (diff < 24 * 60 * 60 * 1000) {
            const hrs = Math.floor(diff / 3600000);
            const mins = Math.ceil((diff % 3600000) / 60000);
            return `Next dose in ${hrs}h ${mins}m`;
        }
        return null;
    };

    // P2: Parse schedule info from medication reminder notes
    const getScheduleInfo = (r) => {
        if (r.type !== 'MEDICATION' || !r.notes) return null;
        try {
            const data = JSON.parse(r.notes);
            if (data.totalDoses && data.totalDoses > 1) {
                return { doseNumber: data.doseNumber, totalDoses: data.totalDoses, intervalHours: data.intervalHours };
            }
        } catch { /* not a schedule reminder */ }
        return null;
    };

    return (
        <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px' }}>
                        {t('reminders.title', 'Reminders')}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        {isPhysician
                            ? t('reminders.physSubtitle', 'Manage patient follow-ups and reminders')
                            : t('reminders.patSubtitle', 'Your medication and appointment reminders')}
                    </p>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                    {/* PI3: Quick Medication Reminder Button (patients only) */}
                    {!isPhysician && myMeds.length > 0 && (
                        <button onClick={() => setShowQuickMed(!showQuickMed)} style={{
                            display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px',
                            borderRadius: '8px', border: '1px solid rgba(34,197,94,0.3)',
                            background: 'none', color: '#22c55e',
                            fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer'
                        }}><Pill size={16} /> Quick Med Reminder</button>
                    )}
                    <button onClick={() => setShowCreate(!showCreate)} style={{
                        display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px',
                        borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000',
                        fontSize: '0.9rem', fontWeight: '600', cursor: 'pointer'
                    }}><Plus size={18} /> New Reminder</button>
                </div>
            </div>

            {error && (
                <div style={{ padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px', color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem' }}>
                    {error}<button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button>
                </div>
            )}

            {/* PI3: Quick Medication Reminder Panel */}
            {showQuickMed && myMeds.length > 0 && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid rgba(34,197,94,0.3)', padding: '16px', marginBottom: '16px' }}>
                    <h3 style={{ margin: '0 0 10px', fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Pill size={16} color="#22c55e" /> Set Medication Reminder
                    </h3>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '0 0 12px' }}>
                        Tap a medication to auto-schedule dose reminders (first dose at 8:00 AM)
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {myMeds.map((m, i) => (
                            <button key={i} onClick={() => createMedReminder(m)} style={{
                                display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px',
                                borderRadius: '8px', border: '1px solid var(--border)',
                                backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)',
                                fontSize: '0.82rem', fontWeight: '500', cursor: 'pointer'
                            }}>
                                <Pill size={13} color={m.source === 'SELF_REPORTED' ? '#3b82f6' : '#22c55e'} />
                                {m.drugName}
                                {m.dosage && <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>{m.dosage}</span>}
                                {m.frequency && <span style={{ fontSize: '0.65rem', padding: '1px 5px', borderRadius: 4, backgroundColor: 'rgba(224,170,62,0.08)', color: '#E0AA3E' }}>{m.frequency}</span>}
                                <span style={{ fontSize: '0.6rem', padding: '1px 5px', borderRadius: 4, backgroundColor: m.source === 'SELF_REPORTED' ? 'rgba(59,130,246,0.08)' : 'rgba(34,197,94,0.08)', color: m.source === 'SELF_REPORTED' ? '#3b82f6' : '#22c55e' }}>{m.source === 'SELF_REPORTED' ? 'Self' : 'Rx'}</span>
                            </button>
                        ))}
                    </div>
                    {/* P4: Link to Prescriptions for more detailed pill reminder setup */}
                    <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button onClick={() => navigate('/prescriptions')} style={{ background: 'none', border: 'none', color: '#3b82f6', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <BellRing size={12} /> Set up custom pill schedules in My Medications <ArrowRight size={12} />
                        </button>
                    </div>
                </div>
            )}

            {/* Stats Row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px', marginBottom: '20px' }}>
                {[
                    { label: 'Active', value: activeCount, color: '#22c55e', icon: Bell },
                    { label: 'Overdue', value: overdueCount, color: '#ef4444', icon: AlertCircle },
                    { label: 'Snoozed', value: snoozedCount, color: '#f59e0b', icon: AlarmClock },
                    { label: 'Done Today', value: completedToday, color: '#64748b', icon: Check },
                ].map((s, i) => (
                    <div key={i} style={{ padding: '14px', backgroundColor: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                            <s.icon size={14} color={s.color} />
                            <span style={{ fontSize: '0.7rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{s.label}</span>
                        </div>
                        <div style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-primary)' }}>{s.value}</div>
                    </div>
                ))}
            </div>

            {/* Filter Bar */}
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '16px' }}>
                {[{ v: '', l: 'All Types' }, ...Object.entries(TYPE_META).map(([v, m]) => ({ v, l: m.label }))].map(f => (
                    <button key={f.v} onClick={() => setFilterType(f.v)} style={{
                        padding: '4px 10px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: '600',
                        border: filterType === f.v ? '2px solid #E0AA3E' : '1px solid var(--border)',
                        backgroundColor: filterType === f.v ? 'rgba(224,170,62,0.1)' : 'transparent',
                        color: filterType === f.v ? '#E0AA3E' : 'var(--text-muted)', cursor: 'pointer'
                    }}>{f.l}</button>
                ))}
                <span style={{ borderLeft: '1px solid var(--border)', margin: '0 4px' }} />
                {[{ v: '', l: 'All' }, { v: 'ACTIVE', l: 'Active' }, { v: 'SNOOZED', l: 'Snoozed' }, { v: 'COMPLETED', l: 'Done' }].map(f => (
                    <button key={f.v} onClick={() => setFilterStatus(f.v)} style={{
                        padding: '4px 10px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: '600',
                        border: filterStatus === f.v ? '2px solid #E0AA3E' : '1px solid var(--border)',
                        backgroundColor: filterStatus === f.v ? 'rgba(224,170,62,0.1)' : 'transparent',
                        color: filterStatus === f.v ? '#E0AA3E' : 'var(--text-muted)', cursor: 'pointer'
                    }}>{f.l}</button>
                ))}
            </div>

            {/* A1: Search + A3: Group Toggle */}
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14 }}>
                <div style={{ position: 'relative', flex: 1 }}>
                    <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search reminders..." style={{ width: '100%', padding: '7px 12px 7px 32px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', boxSizing: 'border-box' }} />
                    <Search size={13} color="var(--text-dim)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                    {searchQuery && <button onClick={() => setSearchQuery('')} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', fontSize: '1rem' }}>×</button>}
                </div>
                {isPhysician && (
                    <button onClick={() => setGroupByPatient(!groupByPatient)} style={{ padding: '6px 14px', borderRadius: 8, border: groupByPatient ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)', backgroundColor: groupByPatient ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)', color: groupByPatient ? '#E0AA3E' : 'var(--text-muted)', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Users size={13} /> By Patient
                    </button>
                )}
            </div>

            {/* A4: Bulk Action Bar */}
            {selected.size > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', borderRadius: 10, backgroundColor: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.2)', marginBottom: 12 }}>
                    <span style={{ fontSize: '0.82rem', color: '#22c55e', fontWeight: 600 }}>{selected.size} selected</span>
                    <button onClick={handleBulkComplete} style={{ padding: '5px 14px', borderRadius: 8, border: 'none', backgroundColor: '#22c55e', color: '#fff', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}><Check size={12} /> Mark All Done</button>
                    <button onClick={() => setSelected(new Set())} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', marginLeft: 'auto' }}><X size={14} /></button>
                </div>
            )}

            {/* Create Form */}
            {showCreate && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '20px', marginBottom: '16px' }}>
                    <h3 style={{ margin: '0 0 12px', fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)' }}>New Reminder</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Title *</label>
                            <input value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} style={inputStyle} placeholder="Take medication, Follow up with patient..." />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Remind At *</label>
                            <input type="datetime-local" value={form.remindAt} onChange={e => setForm(p => ({ ...p, remindAt: e.target.value }))} style={inputStyle} />
                        </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Type</label>
                            <select value={form.type} onChange={e => setForm(p => ({ ...p, type: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                {Object.entries(TYPE_META).map(([v, m]) => <option key={v} value={v}>{m.label}</option>)}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Recurrence</label>
                            <select value={form.recurrence} onChange={e => setForm(p => ({ ...p, recurrence: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                <option value="">One-time</option>
                                <option value="DAILY">Daily</option>
                                <option value="WEEKLY">Weekly</option>
                                <option value="MONTHLY">Monthly</option>
                            </select>
                        </div>
                        {isPhysician && (
                            <div>
                                <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>For Patient</label>
                                <select value={form.patientUserId} onChange={e => setForm(p => ({ ...p, patientUserId: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                    <option value="">Myself</option>
                                    {patients.map(c => <option key={c.patientUser?.id} value={c.patientUser?.id}>{c.patientUser?.displayName}</option>)}
                                </select>
                            </div>
                        )}
                    </div>
                    <div style={{ marginBottom: '10px' }}>
                        <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Description</label>
                        <input value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} style={inputStyle} placeholder="Optional details..." />
                    </div>
                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                        <button onClick={() => setShowCreate(false)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                        <button onClick={handleCreate} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}><Check size={16} /> Create</button>
                    </div>
                </div>
            )}

            {/* Reminders List */}
            {smartList.length === 0 && (
                <div style={{ textAlign: 'center', padding: '4rem 2rem', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
                    <Bell size={48} color="var(--text-dim)" style={{ marginBottom: '16px' }} />
                    <h3 style={{ color: 'var(--text-primary)', margin: '0 0 8px' }}>{searchQuery ? 'No matching reminders' : 'No reminders'}</h3>
                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>{searchQuery ? 'Try a different search term' : 'Create a reminder to stay on track'}</p>
                </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {(() => {
                    let lastPatient = null;
                    return smartList.map(r => {
                        const meta = TYPE_META[r.type] || TYPE_META.CUSTOM;
                        const sc = STATUS_COLORS[r.status] || STATUS_COLORS.ACTIVE;
                        const isDone = r.status === 'COMPLETED' || r.status === 'DISMISSED';
                        const TypeIcon = meta.icon;
                        const isActive = r.status === 'ACTIVE';
                        const now = new Date();
                        const remindTime = new Date(r.remindAt);
                        const diffMs = remindTime - now;
                        const dueWithin1h = diffMs > 0 && diffMs < 3600000;
                        const dueToday = diffMs > 0 && diffMs < 86400000;

                        // B3: Urgency stripe color
                        const stripeColor = r.isOverdue ? '#ef4444' : dueWithin1h ? '#f59e0b' : dueToday ? '#3b82f6' : meta.color;

                        // A3: Group header
                        const patientKey = r.forName || 'Myself';
                        let groupHeader = null;
                        if (isPhysician && groupByPatient && patientKey !== lastPatient) {
                            lastPatient = patientKey;
                            groupHeader = (
                                <div key={`group-${patientKey}`} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0 4px', marginTop: 8 }}>
                                    <User size={13} color="#E0AA3E" />
                                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#E0AA3E' }}>{patientKey}</span>
                                    <div style={{ flex: 1, height: 1, backgroundColor: 'var(--border)' }} />
                                </div>
                            );
                        }

                        const card = (
                            <div key={r.id} style={{
                                display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px',
                                backgroundColor: 'var(--bg-surface)', borderRadius: '10px',
                                border: `1px solid ${r.isOverdue ? 'rgba(239,68,68,0.3)' : selected.has(r.id) ? 'rgba(34,197,94,0.4)' : 'var(--border)'}`,
                                opacity: isDone ? 0.6 : 1,
                                borderLeft: `3px solid ${stripeColor}`
                            }}>
                                {/* A4: Checkbox for active reminders */}
                                {isActive && (
                                    <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggleSelect(r.id)}
                                        style={{ width: 15, height: 15, cursor: 'pointer', flexShrink: 0, accentColor: '#22c55e' }} />
                                )}

                                {/* Icon */}
                                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: `linear-gradient(135deg, ${meta.color}18, ${meta.color}06)`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                    <TypeIcon size={18} color={meta.color} />
                                </div>

                                {/* Content — C2: patient name primary for physician */}
                                <div style={{ flex: 1 }}>
                                    {isPhysician && r.forName && !r.isMine ? (
                                        <>
                                            <div style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                                {r.forName}
                                                <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.82rem' }}> · {r.title}</span>
                                                {r.recurrence && <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginLeft: '6px', fontWeight: '400' }}>🔄 {r.recurrence}</span>}
                                            </div>
                                        </>
                                    ) : (
                                        <div style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--text-primary)', textDecoration: isDone ? 'line-through' : 'none' }}>
                                            {r.title}
                                            {r.recurrence && <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginLeft: '6px', fontWeight: '400' }}>🔄 {r.recurrence}</span>}
                                        </div>
                                    )}
                                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                        <Clock size={11} style={{ verticalAlign: 'middle', marginRight: '3px' }} />
                                        {formatDateTime(r.remindAt)}
                                        {r.isOverdue && <span style={{ color: '#ef4444', fontWeight: '600', marginLeft: '6px' }}>⚠ Overdue</span>}
                                        {dueWithin1h && !r.isOverdue && <span style={{ color: '#f59e0b', fontWeight: '600', marginLeft: '6px' }}>⏰ Due soon</span>}
                                        {r.description && <span style={{ margin: '0 6px', color: 'var(--text-dim)' }}>·</span>}
                                        {r.description}
                                        {r.isAutoGenerated && (
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', margin: '0 6px', padding: '1px 7px', borderRadius: '6px', backgroundColor: 'rgba(224,170,62,0.08)', color: '#E0AA3E', fontSize: '0.68rem', fontWeight: '600' }}>
                                                <Stethoscope size={10} /> From Visit
                                            </span>
                                        )}
                                        {r.createdByName && !r.isMine && (
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', margin: '0 6px', padding: '1px 7px', borderRadius: '6px', backgroundColor: 'rgba(59,130,246,0.08)', color: '#3b82f6', fontSize: '0.68rem', fontWeight: '600' }}>
                                                <Stethoscope size={10} /> Dr. {r.createdByName}
                                            </span>
                                        )}
                                        {!r.isMine && isPhysician && !groupByPatient && (
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', margin: '0 6px', color: 'var(--text-dim)', fontSize: '0.7rem' }}>
                                                <Users size={10} /> {r.forName}
                                            </span>
                                        )}
                                    </div>
                                    {/* P2: Schedule info for medication reminders */}
                                    {(() => {
                                        const sched = getScheduleInfo(r);
                                        const nextDose = getNextDoseText(r);
                                        if (!sched && !nextDose) return null;
                                        return (
                                            <div style={{ display: 'flex', gap: 6, marginTop: 3 }}>
                                                {sched && (
                                                    <span style={{ fontSize: '0.66rem', fontWeight: 600, padding: '1px 6px', borderRadius: 4, backgroundColor: 'rgba(34,197,94,0.08)', color: '#22c55e' }}>Dose {sched.doseNumber}/{sched.totalDoses} · every {sched.intervalHours}h</span>
                                                )}
                                                {nextDose && (
                                                    <span style={{ fontSize: '0.66rem', fontWeight: 600, padding: '1px 6px', borderRadius: 4, backgroundColor: 'rgba(59,130,246,0.08)', color: '#3b82f6', display: 'inline-flex', alignItems: 'center', gap: 3 }}><BellRing size={9} /> {nextDose}</span>
                                                )}
                                            </div>
                                        );
                                    })()}
                                </div>

                                {/* Status badge */}
                                <span style={{ padding: '2px 8px', borderRadius: '10px', fontSize: '0.65rem', fontWeight: '700', backgroundColor: sc.bg, border: `1px solid ${sc.border}`, color: sc.text }}>{r.status}</span>

                                {/* Actions */}
                                {r.isAutoGenerated ? (
                                    <button onClick={() => navigate(`/appointments`)} title="Book follow-up" style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid rgba(59,130,246,0.3)', background: 'none', color: '#3b82f6', fontSize: '0.72rem', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
                                        <Calendar size={12} /> Book
                                    </button>
                                ) : isActive && (
                                    <div style={{ display: 'flex', gap: '2px', position: 'relative' }}>
                                        <button onClick={() => handleComplete(r.id)} title="Mark Done" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#22c55e', padding: '4px' }}><Check size={16} /></button>
                                        {/* B1: Snooze with duration picker */}
                                        <button onClick={() => setSnoozePicker(snoozePicker === r.id ? null : r.id)} title="Snooze" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#f59e0b', padding: '4px' }}><AlarmClock size={16} /></button>
                                        {snoozePicker === r.id && (
                                            <div ref={snoozeRef} style={{ position: 'absolute', top: 28, right: 0, zIndex: 50, backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 10, padding: 6, display: 'flex', flexDirection: 'column', gap: 2, minWidth: 100, boxShadow: '0 4px 12px rgba(0,0,0,0.3)' }}>
                                                {[{ h: 1, l: '1 hour' }, { h: 4, l: '4 hours' }, { h: 24, l: '1 day' }, { h: 72, l: '3 days' }, { h: 168, l: '1 week' }].map(opt => (
                                                    <button key={opt.h} onClick={() => { handleSnooze(r.id, opt.h); setSnoozePicker(null); }} style={{ padding: '5px 10px', borderRadius: 6, border: 'none', background: 'none', color: 'var(--text-primary)', fontSize: '0.76rem', cursor: 'pointer', textAlign: 'left', fontWeight: 500 }}
                                                        onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(245,158,11,0.1)'}
                                                        onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>{opt.l}</button>
                                                ))}
                                            </div>
                                        )}
                                        <button onClick={() => handleDismiss(r.id)} title="Dismiss" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', padding: '4px' }}><X size={14} /></button>
                                    </div>
                                )}

                                {!r.isAutoGenerated && <button onClick={() => handleDelete(r.id)} title="Delete" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', padding: '4px' }}><Trash2 size={14} /></button>}
                            </div>
                        );

                        return groupHeader ? [groupHeader, card] : card;
                    });
                })()}
            </div>
            <ConfirmModal
                isOpen={!!deleteTarget}
                title="Delete Reminder?"
                message="This reminder will be permanently removed. This action cannot be undone."
                confirmLabel="Delete"
                onConfirm={confirmDelete}
                onCancel={() => setDeleteTarget(null)}
            />
        </div>
    );
};

export default RemindersPage;

