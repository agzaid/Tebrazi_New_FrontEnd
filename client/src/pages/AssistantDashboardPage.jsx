/**
 * AssistantDashboardPage
 * 
 * Shown when a PATIENT user switches to their clinic/assistant context.
 * Features:
 * - Today's patient queue with real-time check-in status
 * - One-click patient check-in with optional room assignment
 * - Inline pre-visit intake note writer
 * - Quick stats: Total / Arrived / Pending / Completed
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Users, Clock, CheckCircle2, XCircle, AlertCircle, Building2,
    UserCheck, ChevronRight, FileText, RefreshCw, DoorOpen, Search,
    Plus, X as XIcon, Ban, Calendar, MessageSquare, Bell, ClipboardList,
    UserPlus, ArrowUpRight, Stethoscope
} from 'lucide-react';
import api from '../services/api';
import toast from '../utils/toast';
import { useUserContext } from '../contexts/UserContextProvider';
import LoadingSpinner from '../components/LoadingSpinner';

const STATUS_CONFIG = {
    PENDING:   { label: 'Pending',    color: '#f59e0b', bg: '#f59e0b15' },
    CONFIRMED: { label: 'Arrived',    color: '#22c55e', bg: '#22c55e15' },
    COMPLETED: { label: 'Completed',  color: '#6366f1', bg: '#6366f115' },
    NO_SHOW:   { label: 'No Show',    color: '#ef4444', bg: '#ef444415' },
    CANCELLED: { label: 'Cancelled',  color: '#6b7280', bg: '#6b728015' },
};

const AssistantDashboardPage = () => {
    const navigate = useNavigate();
    const { activeContext, activeClinicId, permissions } = useUserContext();

    const [queue, setQueue] = useState([]);
    const [summary, setSummary] = useState({ total: 0, arrived: 0, pending: 0, completed: 0, noShow: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [checkingIn, setCheckingIn] = useState(null);        // appointmentId being checked in
    const [roomInput, setRoomInput] = useState('');
    const [showRoomFor, setShowRoomFor] = useState(null);      // appointmentId showing room input
    const [intakeFor, setIntakeFor] = useState(null);          // appointmentId showing intake note
    const [intakeNote, setIntakeNote] = useState('');
    const [savingNote, setSavingNote] = useState(false);
    const [lastRefresh, setLastRefresh] = useState(new Date());
    const [queueSearch, setQueueSearch] = useState('');

    // Walk-in form state (Gap 4)
    const [showWalkIn, setShowWalkIn] = useState(false);
    const [walkInSearch, setWalkInSearch] = useState('');
    const [walkInPatients, setWalkInPatients] = useState([]);
    const [walkInSelected, setWalkInSelected] = useState(null);
    const [walkInReason, setWalkInReason] = useState('');
    const [walkInLoading, setWalkInLoading] = useState(false);

    // Patient registration state (P0)
    const [showRegister, setShowRegister] = useState(false);
    const [regMode, setRegMode] = useState('search'); // 'search' | 'create' | 'offline'
    const [regForm, setRegForm] = useState({ name: '', phone: '', dateOfBirth: '', gender: '', allergiesText: '', chronicText: '', notes: '' });
    const [registering, setRegistering] = useState(false);
    // Tebrazi patient search (for connecting existing users)
    const [tebraziSearch, setTebraziSearch] = useState('');
    const [tebraziResults, setTebraziResults] = useState([]);
    const [tebraziSearching, setTebraziSearching] = useState(false);
    const [connecting, setConnecting] = useState(null);

    // Waiting room count (P2)
    const [waitingCount, setWaitingCount] = useState(0);

    const fetchQueue = useCallback(async () => {
        if (!activeClinicId) return;
        try {
            const res = await api.get(`/appointments/queue?clinicId=${activeClinicId}`);
            setQueue(res.data.queue || []);
            setSummary(res.data.summary || {});
            setLastRefresh(new Date());
            setError(null);
        } catch (err) {
            setError('Failed to load queue');
        } finally {
            setLoading(false);
        }
    }, [activeClinicId]);

    useEffect(() => { fetchQueue(); }, [fetchQueue]);

    // Fetch waiting room count (P2)
    useEffect(() => {
        if (!activeClinicId) return;
        api.get(`/waiting-room/${activeClinicId}`).then(r => setWaitingCount(r.data?.stats?.waiting || 0)).catch(() => {});
    }, [activeClinicId, queue]);

    // Auto-refresh every 60s
    useEffect(() => {
        const interval = setInterval(fetchQueue, 60_000);
        return () => clearInterval(interval);
    }, [fetchQueue]);

    const handleCheckIn = async (apptId, room = null) => {
        setCheckingIn(apptId);
        try {
            await api.put(`/appointments/${apptId}/check-in`, { room });
            setShowRoomFor(null);
            setRoomInput('');
            await fetchQueue();
        } catch (err) {
            toast.error(err.response?.data?.error || 'Check-in failed');
        } finally {
            setCheckingIn(null);
        }
    };

    const handleSaveIntakeNote = async (apptId) => {
        if (!intakeNote.trim()) return;
        setSavingNote(true);
        try {
            await api.post(`/appointments/${apptId}/intake-note`, { note: intakeNote });
            setIntakeFor(null);
            setIntakeNote('');
            toast.success('Intake note saved and physician notified ✓');
        } catch (err) {
            toast.error(err.response?.data?.error || 'Failed to save note');
        } finally {
            setSavingNote(false);
        }
    };

    const timeLabel = (dateStr) => {
        if (!dateStr) return '';
        const d = new Date(dateStr);
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    // Gap 6: Confirm / Cancel / No-Show handlers
    const handleConfirm = async (apptId) => {
        try {
            await api.put(`/appointments/${apptId}/confirm`);
            toast.success('Appointment confirmed');
            await fetchQueue();
        } catch (err) { toast.error(err.response?.data?.error || 'Failed to confirm'); }
    };
    const handleCancel = async (apptId) => {
        try {
            await api.put(`/appointments/${apptId}/cancel`, { reason: 'Cancelled by staff' });
            toast.success('Appointment cancelled');
            await fetchQueue();
        } catch (err) { toast.error(err.response?.data?.error || 'Failed to cancel'); }
    };
    const handleNoShow = async (apptId) => {
        try {
            await api.put(`/appointments/${apptId}/no-show`);
            toast.success('Marked as no-show');
            await fetchQueue();
        } catch (err) { toast.error(err.response?.data?.error || 'Failed'); }
    };

    // Gap 4: Walk-in patient search (searches physician's connected patients via clinic context)
    useEffect(() => {
        if (walkInSearch.length < 2) { setWalkInPatients([]); return; }
        const timer = setTimeout(async () => {
            try {
                const res = await api.get(`/connections?search=${encodeURIComponent(walkInSearch)}&status=ACCEPTED`);
                const raw = res.data?.connections || res.data || [];
                // Normalize: connection objects have patientUser nested; flatten for walk-in form
                const normalized = raw.map(c => ({
                    id: c.patientUserId || c.patientUser?.id || c.id,
                    patientUserId: c.patientUserId || c.patientUser?.id,
                    displayName: c.patientUser?.displayName || c.displayName || c.patientName,
                    patientName: c.patientUser?.displayName || c.patientName,
                })).filter(p => p.displayName);
                setWalkInPatients(normalized.slice(0, 5));
            } catch { setWalkInPatients([]); }
        }, 300);
        return () => clearTimeout(timer);
    }, [walkInSearch]);

    const handleWalkIn = async () => {
        if (!walkInSelected || !activeClinicId) return;
        setWalkInLoading(true);
        try {
            await api.post('/appointments/walk-in', {
                clinicId: activeClinicId,
                patientUserId: walkInSelected.patientUserId || walkInSelected.id,
                reason: walkInReason || 'Walk-in'
            });
            toast.success(`${walkInSelected.displayName || walkInSelected.patientName || 'Patient'} added to queue`);
            setShowWalkIn(false); setWalkInSearch(''); setWalkInSelected(null); setWalkInReason('');
            setWalkInPatients([]);
            await fetchQueue();
        } catch (err) {
            toast.error(err.response?.data?.error || 'Failed to add walk-in');
        } finally { setWalkInLoading(false); }
    };

    // P0: Register new offline patient (clinic patient)
    const handleRegister = async () => {
        if (!regForm.name.trim()) return toast.error('Patient name is required');
        setRegistering(true);
        try {
            const payload = {
                ...regForm, clinicId: activeClinicId,
                allergies: regForm.allergiesText ? regForm.allergiesText.split(',').map(s => s.trim()).filter(Boolean) : [],
                chronicConditions: regForm.chronicText ? regForm.chronicText.split(',').map(s => s.trim()).filter(Boolean) : [],
            };
            delete payload.allergiesText; delete payload.chronicText;
            const res = await api.post('/connections/clinic-patients', payload);
            const patientName = res.data.patient?.name || regForm.name;
            toast.success(`${patientName} registered — adding to queue...`);
            setShowRegister(false);
            setRegForm({ name: '', phone: '', dateOfBirth: '', gender: '', allergiesText: '', chronicText: '', notes: '' });
            // Auto-add to waiting room (offline patients go directly to queue)
            try {
                await api.post(`/waiting-room/${activeClinicId}/add`, {
                    patientName,
                    source: 'WALK_IN',
                    reason: regForm.notes || 'Walk-in'
                });
                toast.success(`${patientName} added to waiting room ✓`);
                await fetchQueue();
            } catch (e) { console.warn('Auto-add to queue failed:', e); }
        } catch (err) { toast.error(err.response?.data?.error || 'Failed to register patient'); }
        finally { setRegistering(false); }
    };

    // P0: Search for existing Tebrazi patients
    useEffect(() => {
        if (tebraziSearch.length < 2) { setTebraziResults([]); return; }
        setTebraziSearching(true);
        const timer = setTimeout(async () => {
            try {
                const res = await api.get(`/connections/search?q=${encodeURIComponent(tebraziSearch)}`);
                setTebraziResults(res.data || []);
            } catch { setTebraziResults([]); }
            finally { setTebraziSearching(false); }
        }, 300);
        return () => clearTimeout(timer);
    }, [tebraziSearch]);

    // P0: Connect existing Tebrazi patient to physician
    const handleConnectPatient = async (patient) => {
        setConnecting(patient.id);
        try {
            await api.post('/connections/request', { targetEmail: patient.email, clinicId: activeClinicId });
            toast.success(`Connection request sent to ${patient.displayName}`);
            setTebraziSearch(''); setTebraziResults([]);
        } catch (err) {
            const msg = err.response?.data?.error || 'Failed to connect';
            if (msg.includes('Already connected')) toast.success(`${patient.displayName} is already connected`);
            else toast.error(msg);
        } finally { setConnecting(null); }
    };

    // P0: Create new Tebrazi patient account (with auto-connect)
    const handleCreateTebraziPatient = async () => {
        if (!regForm.name.trim()) return toast.error('Patient name is required');
        if (!regForm.phone && !regForm.email) return toast.error('Phone or email is required');
        setRegistering(true);
        try {
            const res = await api.post('/connections/create-patient', {
                name: regForm.name, phone: regForm.phone, email: regForm.email,
                dateOfBirth: regForm.dateOfBirth || undefined,
                gender: regForm.gender || undefined,
                clinicId: activeClinicId
            });
            const newPatient = res.data.patient;
            toast.success(`${newPatient?.displayName || 'Patient'} created & connected`);
            setShowRegister(false);
            setRegForm({ name: '', phone: '', dateOfBirth: '', gender: '', allergiesText: '', chronicText: '', notes: '' });
            // Auto-open walk-in form with the new patient pre-selected
            if (newPatient?.id) {
                setShowWalkIn(true);
                setWalkInSelected({
                    id: newPatient.id,
                    patientUserId: newPatient.id,
                    displayName: newPatient.displayName || regForm.name,
                });
                setWalkInReason('');
            }
        } catch (err) { toast.error(err.response?.data?.error || 'Failed to create patient'); }
        finally { setRegistering(false); }
    };

    // P1: Next patient in queue
    const nextPatient = queue.find(a => !a.checkedIn && (a.status === 'CONFIRMED' || a.status === 'PENDING'));

    if (loading) return (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
            <LoadingSpinner />
        </div>
    );

    return (
        <div style={{ padding: '24px', maxWidth: '900px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                        <Building2 size={20} color="#3b82f6" />
                        <h1 style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
                            {activeContext?.label || 'Clinic Dashboard'}
                        </h1>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                        Last updated: {lastRefresh.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {activeContext?.physicianName && ` · Assisting ${activeContext.physicianName}`}
                    </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                    <button
                        onClick={() => setShowWalkIn(!showWalkIn)}
                        style={{
                            background: showWalkIn ? 'rgba(34,197,94,0.1)' : '#22c55e', border: showWalkIn ? '1px solid #22c55e' : 'none',
                            borderRadius: '8px', padding: '8px 14px', cursor: 'pointer',
                            color: showWalkIn ? '#22c55e' : '#fff', display: 'flex', alignItems: 'center', gap: '6px',
                            fontSize: '0.78rem', fontWeight: 700
                        }}
                    >
                        {showWalkIn ? <XIcon size={14} /> : <Plus size={14} />}
                        {showWalkIn ? 'Cancel' : 'Walk-In'}
                    </button>
                    <button
                        onClick={fetchQueue}
                        style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: '8px', padding: '8px 12px', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}
                    >
                        <RefreshCw size={14} /> Refresh
                    </button>
                </div>
            </div>

            {/* P1: Next Patient Card */}
            {nextPatient && (
                <div style={{
                    background: 'linear-gradient(135deg, rgba(34,197,94,0.08), rgba(34,197,94,0.02))',
                    border: '1px solid rgba(34,197,94,0.25)', borderRadius: '12px',
                    padding: '14px 18px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '14px'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
                        <Clock size={14} color="#22c55e" />
                        <span style={{ fontSize: '0.72rem', color: '#22c55e', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Next Patient</span>
                        <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginLeft: 4 }}>
                            {nextPatient.patientUser?.displayName || 'Patient'}
                        </span>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            · {nextPatient.startTime} {nextPatient.reason ? `· ${nextPatient.reason}` : ''}
                        </span>
                    </div>
                    <button onClick={() => {
                        setShowRoomFor(nextPatient.id);
                        const el = document.getElementById(`queue-${nextPatient.id}`);
                        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }} style={{
                        padding: '6px 14px', borderRadius: 8, border: 'none', background: '#22c55e',
                        color: '#fff', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: 4
                    }}>
                        <ArrowUpRight size={13} /> Check In
                    </button>
                </div>
            )}

            {/* Walk-In Form (Gap 4) */}
            {showWalkIn && (
                <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px', marginBottom: '20px' }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Plus size={14} color="#22c55e" /> Add Walk-In Patient
                    </div>
                    {!walkInSelected ? (
                        <>
                            <input
                                type="text" placeholder="Search patient name..."
                                value={walkInSearch} onChange={e => setWalkInSearch(e.target.value)}
                                autoFocus
                                style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', boxSizing: 'border-box' }}
                            />
                            {walkInPatients.length > 0 && (
                                <div style={{ marginTop: 6, border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
                                    {walkInPatients.map((p, i) => (
                                        <button key={p.id || i} onClick={() => { setWalkInSelected(p); setWalkInSearch(''); setWalkInPatients([]); }}
                                            style={{ width: '100%', padding: '10px 12px', border: 'none', borderBottom: i < walkInPatients.length - 1 ? '1px solid var(--border)' : 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left', color: 'var(--text-primary)', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 8 }}
                                            onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(34,197,94,0.05)'}
                                            onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
                                        >
                                            <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#22c55e20', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#22c55e', fontWeight: 700, fontSize: '0.75rem' }}>
                                                {(p.displayName || p.patientName || '?').charAt(0)}
                                            </div>
                                            {p.displayName || p.patientName || 'Unknown'}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </>
                    ) : (
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, padding: '8px 12px', background: 'rgba(34,197,94,0.06)', borderRadius: 8, border: '1px solid rgba(34,197,94,0.15)' }}>
                                <CheckCircle2 size={14} color="#22c55e" />
                                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', flex: 1 }}>{walkInSelected.displayName || walkInSelected.patientName}</span>
                                <button onClick={() => setWalkInSelected(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', padding: 2 }}><XIcon size={14} /></button>
                            </div>
                            <input
                                type="text" placeholder="Reason (optional)"
                                value={walkInReason} onChange={e => setWalkInReason(e.target.value)}
                                style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none', boxSizing: 'border-box', marginBottom: 10 }}
                            />
                            <button onClick={handleWalkIn} disabled={walkInLoading}
                                style={{ padding: '8px 18px', borderRadius: 8, border: 'none', background: '#22c55e', color: '#fff', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
                            >
                                {walkInLoading ? 'Adding...' : 'Add to Queue'}
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* Stats Row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '12px', marginBottom: '28px' }}>
                {[
                    { label: 'Total', value: summary.total, color: '#6366f1', icon: Users },
                    { label: 'Arrived', value: summary.arrived, color: '#22c55e', icon: CheckCircle2 },
                    { label: 'Pending', value: summary.pending, color: '#f59e0b', icon: Clock },
                    { label: 'Completed', value: summary.completed, color: '#3b82f6', icon: UserCheck },
                    { label: 'No Show', value: summary.noShow, color: '#ef4444', icon: XCircle },
                ].map(stat => (
                    <div key={stat.label} style={{
                        background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: '12px',
                        padding: '14px', textAlign: 'center'
                    }}>
                        <stat.icon size={18} color={stat.color} style={{ marginBottom: '6px' }} />
                        <div style={{ fontSize: '1.5rem', fontWeight: '800', color: stat.color, lineHeight: 1 }}>{stat.value}</div>
                        <div style={{ fontSize: '0.62rem', color: 'var(--text-dim)', marginTop: '3px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{stat.label}</div>
                    </div>
                ))}
            </div>

            {/* Queue */}
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: '14px', overflow: 'hidden' }}>
                <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Clock size={16} color="var(--text-dim)" />
                    <span style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-primary)' }}>Today's Queue</span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginLeft: 'auto' }}>
                        {new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}
                    </span>
                </div>

                {/* g12: Queue search */}
                {queue.length > 3 && (
                    <div style={{ padding: '0 18px 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Search size={14} color="var(--text-dim)" />
                        <input
                            type="text"
                            placeholder="Search patient name..."
                            value={queueSearch}
                            onChange={e => setQueueSearch(e.target.value)}
                            style={{ flex: 1, padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.78rem', outline: 'none' }}
                        />
                    </div>
                )}

                {error && (
                    <div style={{ padding: '20px', textAlign: 'center', color: '#ef4444', fontSize: '0.82rem' }}>
                        <AlertCircle size={18} style={{ marginRight: '6px' }} /> {error}
                    </div>
                )}

                {!error && queue.length === 0 && (
                    <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.85rem' }}>
                        No appointments scheduled for today
                    </div>
                )}

                {queue
                    .filter(appt => !queueSearch || (appt.patientUser?.displayName || '').toLowerCase().includes(queueSearch.toLowerCase()))
                    .map((appt, idx) => {
                    const status = STATUS_CONFIG[appt.status] || STATUS_CONFIG.PENDING;
                    const isCheckedIn = appt.checkedIn;
                    const isShowingRoom = showRoomFor === appt.id;
                    const isShowingNote = intakeFor === appt.id;
                    const isBeingCheckedIn = checkingIn === appt.id;

                    return (
                        <div key={appt.id} id={`queue-${appt.id}`} style={{
                            padding: '16px 18px',
                            borderBottom: idx < queue.length - 1 ? '1px solid var(--border)' : 'none',
                            backgroundColor: isCheckedIn ? '#22c55e06' : 'transparent',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                                {/* Time */}
                                <div style={{ minWidth: '52px', textAlign: 'center' }}>
                                    <div style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--text-primary)' }}>{appt.startTime}</div>
                                    <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)' }}>{appt.endTime}</div>
                                </div>

                                {/* Avatar */}
                                <div style={{
                                    width: '36px', height: '36px', borderRadius: '50%',
                                    background: `linear-gradient(135deg, ${status.color}40, ${status.color}60)`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    color: status.color, fontWeight: '700', fontSize: '0.85rem', flexShrink: 0
                                }}>
                                    {(appt.patientUser?.displayName || '?').charAt(0)}
                                </div>

                                {/* Patient info */}
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <button
                                            onClick={() => navigate(`/patients/${appt.patientUserId}`)}
                                            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontSize: '0.88rem', fontWeight: '600', color: 'var(--text-primary)' }}
                                            onMouseEnter={e => e.currentTarget.style.color = '#3b82f6'}
                                            onMouseLeave={e => e.currentTarget.style.color = 'var(--text-primary)'}
                                        >
                                            {appt.patientUser?.displayName || 'Unknown'}
                                        </button>
                                        {appt.room && (
                                            <span style={{ fontSize: '0.62rem', backgroundColor: '#3b82f620', color: '#3b82f6', padding: '1px 6px', borderRadius: '4px', fontWeight: 600 }}>
                                                Room {appt.room}
                                            </span>
                                        )}
                                        {isCheckedIn && appt.checkedInAt && (
                                            <span style={{ fontSize: '0.6rem', color: '#22c55e' }}>
                                                ✓ Arrived {timeLabel(appt.checkedInAt)}
                                            </span>
                                        )}
                                    </div>
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: '2px' }}>
                                        {appt.reason || 'General visit'}
                                        {appt.patientUser?.phone && ` · ${appt.patientUser.phone}`}
                                    </div>
                                </div>

                                {/* Status badge */}
                                <div style={{ padding: '3px 10px', borderRadius: '20px', backgroundColor: status.bg, color: status.color, fontSize: '0.65rem', fontWeight: '700', letterSpacing: '0.04em', flexShrink: 0 }}>
                                    {status.label}
                                </div>

                                {/* Visit flow status */}
                                {appt.visitStatus === 'IN_PROGRESS' && (
                                    <div style={{ padding: '3px 8px', borderRadius: 20, fontSize: '0.62rem', fontWeight: 700, background: '#6366f115', color: '#6366f1', display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                                        <Stethoscope size={10} /> With Doctor
                                    </div>
                                )}
                                {appt.visitStatus === 'COMPLETED' && (
                                    <div style={{ padding: '3px 8px', borderRadius: 20, fontSize: '0.62rem', fontWeight: 700, background: '#22c55e15', color: '#22c55e', display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                                        <CheckCircle2 size={10} /> Visit Done
                                    </div>
                                )}

                                {/* Actions */}
                                {appt.status !== 'COMPLETED' && appt.status !== 'CANCELLED' && appt.status !== 'NO_SHOW' && (
                                    <div style={{ display: 'flex', gap: '4px', flexShrink: 0, flexWrap: 'wrap' }}>
                                        {/* Intake Note */}
                                        <button
                                            onClick={() => { setIntakeFor(isShowingNote ? null : appt.id); setShowRoomFor(null); }}
                                            title="Write intake note"
                                            style={{
                                                padding: '5px 8px', borderRadius: '6px', border: '1px solid var(--border)',
                                                background: isShowingNote ? '#f59e0b20' : 'transparent', cursor: 'pointer',
                                                color: isShowingNote ? '#f59e0b' : 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '3px', fontSize: '0.68rem'
                                            }}>
                                            <FileText size={12} />
                                        </button>

                                        {/* Confirm (for PENDING only) */}
                                        {appt.status === 'PENDING' && (
                                            <button onClick={() => handleConfirm(appt.id)} title="Confirm"
                                                style={{ padding: '5px 8px', borderRadius: '6px', border: 'none', background: '#22c55e18', cursor: 'pointer', color: '#22c55e', display: 'flex', alignItems: 'center', gap: '3px', fontSize: '0.68rem', fontWeight: 600 }}>
                                                <CheckCircle2 size={12} /> Confirm
                                            </button>
                                        )}

                                        {/* Check-In */}
                                        {!isCheckedIn && appt.status !== 'PENDING' && (
                                            <button
                                                onClick={() => setShowRoomFor(isShowingRoom ? null : appt.id)}
                                                disabled={isBeingCheckedIn}
                                                style={{
                                                    padding: '5px 10px', borderRadius: '6px', border: 'none',
                                                    background: isBeingCheckedIn ? '#22c55e40' : '#22c55e',
                                                    color: '#fff', cursor: isBeingCheckedIn ? 'wait' : 'pointer',
                                                    fontSize: '0.68rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '3px'
                                                }}>
                                                <UserCheck size={12} />
                                                {isBeingCheckedIn ? '...' : 'Check In'}
                                            </button>
                                        )}

                                        {/* Cancel */}
                                        <button onClick={() => handleCancel(appt.id)} title="Cancel"
                                            style={{ padding: '5px 8px', borderRadius: '6px', border: '1px solid rgba(239,68,68,0.2)', background: 'transparent', cursor: 'pointer', color: '#ef4444', display: 'flex', alignItems: 'center', fontSize: '0.68rem' }}>
                                            <Ban size={12} />
                                        </button>

                                        {/* No-Show — patient was expected but never arrived */}
                                        {!isCheckedIn && (appt.status === 'CONFIRMED' || appt.status === 'PENDING') && (
                                            <button onClick={() => handleNoShow(appt.id)} title="Mark No-Show"
                                                style={{ padding: '5px 8px', borderRadius: '6px', border: '1px solid rgba(239,68,68,0.2)', background: 'rgba(239,68,68,0.05)', cursor: 'pointer', color: '#ef4444', display: 'flex', alignItems: 'center', gap: '3px', fontSize: '0.68rem' }}>
                                                <XCircle size={12} /> No Show
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Room input row */}
                            {isShowingRoom && !isCheckedIn && (
                                <div style={{ marginTop: '10px', marginLeft: '68px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                                    <DoorOpen size={14} color="var(--text-dim)" />
                                    <input
                                        type="text"
                                        placeholder="Room number (optional)"
                                        value={roomInput}
                                        onChange={e => setRoomInput(e.target.value)}
                                        style={{ flex: 1, padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.78rem', outline: 'none' }}
                                    />
                                    <button
                                        onClick={() => handleCheckIn(appt.id, roomInput || null)}
                                        style={{ padding: '6px 14px', borderRadius: '8px', background: '#22c55e', color: '#fff', border: 'none', cursor: 'pointer', fontSize: '0.75rem', fontWeight: '700' }}
                                    >
                                        Confirm
                                    </button>
                                    <button onClick={() => { setShowRoomFor(null); setRoomInput(''); }} style={{ padding: '6px', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-dim)' }}>
                                        ✕
                                    </button>
                                </div>
                            )}

                            {/* Intake note row */}
                            {isShowingNote && (
                                <div style={{ marginTop: '10px', marginLeft: '68px' }}>
                                    <textarea
                                        placeholder="Write pre-visit intake note for the physician (symptoms, vitals, chief complaint...)"
                                        value={intakeNote}
                                        onChange={e => setIntakeNote(e.target.value)}
                                        rows={3}
                                        style={{
                                            width: '100%', padding: '10px', borderRadius: '8px',
                                            border: '1px solid var(--border)', background: 'var(--bg-primary)',
                                            color: 'var(--text-primary)', fontSize: '0.8rem', resize: 'vertical',
                                            outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit'
                                        }}
                                    />
                                    <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                                        <button
                                            onClick={() => handleSaveIntakeNote(appt.id)}
                                            disabled={savingNote || !intakeNote.trim()}
                                            style={{ padding: '6px 14px', borderRadius: '8px', background: '#f59e0b', color: '#000', border: 'none', cursor: 'pointer', fontSize: '0.75rem', fontWeight: '700' }}
                                        >
                                            {savingNote ? 'Saving...' : 'Save & Notify Physician'}
                                        </button>
                                        <button onClick={() => { setIntakeFor(null); setIntakeNote(''); }} style={{ padding: '6px 10px', background: 'transparent', border: '1px solid var(--border)', borderRadius: '8px', cursor: 'pointer', color: 'var(--text-dim)', fontSize: '0.75rem' }}>
                                            Cancel
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Post-visit follow-up action strip */}
                            {appt.visitStatus === 'COMPLETED' && appt.visitFollowUp && (
                                <div style={{ marginTop: 8, marginLeft: 68, padding: '8px 12px', borderRadius: 8, background: 'rgba(139,92,246,0.06)', border: '1px solid rgba(139,92,246,0.15)', display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.75rem', flexWrap: 'wrap' }}>
                                    <Calendar size={13} color="#8b5cf6" />
                                    <span style={{ color: 'var(--text-muted)' }}>
                                        Follow-up: <strong style={{ color: 'var(--text-primary)' }}>{new Date(appt.visitFollowUp).toLocaleDateString()}</strong>
                                        {appt.visitFollowUpNotes && <span> — {appt.visitFollowUpNotes}</span>}
                                    </span>
                                    <button onClick={() => navigate('/appointments')} style={{ marginLeft: 'auto', padding: '4px 10px', borderRadius: 6, border: 'none', background: '#8b5cf6', color: '#fff', fontSize: '0.7rem', fontWeight: 600, cursor: 'pointer' }}>
                                        Book Follow-up
                                    </button>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* P0: Add Patient — 3 modes */}
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px', marginTop: '20px' }}>
                {!showRegister ? (
                    <button onClick={() => { setShowRegister(true); setRegMode('search'); }} style={{
                        width: '100%', padding: '14px', borderRadius: '10px', cursor: 'pointer',
                        border: '2px dashed rgba(224,170,62,0.3)', background: 'rgba(224,170,62,0.04)',
                        color: '#E0AA3E', fontSize: '0.88rem', fontWeight: 600,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                    }}>
                        <UserPlus size={18} /> Add New Patient
                    </button>
                ) : (
                    <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                                <UserPlus size={18} color="#E0AA3E" /> Add Patient
                            </div>
                            <button onClick={() => { setShowRegister(false); setTebraziSearch(''); setTebraziResults([]); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', padding: 4 }}>
                                <XIcon size={16} />
                            </button>
                        </div>

                        {/* Mode Tabs */}
                        <div style={{ display: 'flex', gap: '4px', marginBottom: '14px', background: 'var(--bg-page)', borderRadius: '8px', padding: '3px' }}>
                            {[
                                { key: 'search', label: '🔍 Find Existing' },
                                { key: 'create', label: '✨ Create Tebrazi Account' },
                                { key: 'offline', label: '📋 Offline File' },
                            ].map(tab => (
                                <button key={tab.key} onClick={() => setRegMode(tab.key)} style={{
                                    flex: 1, padding: '8px 10px', borderRadius: '6px', border: 'none',
                                    fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                    background: regMode === tab.key ? '#E0AA3E' : 'transparent',
                                    color: regMode === tab.key ? '#000' : 'var(--text-muted)',
                                    transition: 'all 0.15s'
                                }}>{tab.label}</button>
                            ))}
                        </div>

                        {/* Search Mode: Find existing Tebrazi user */}
                        {regMode === 'search' && (
                            <div>
                                <div style={{ position: 'relative', marginBottom: '10px' }}>
                                    <Search size={15} color="var(--text-dim)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                                    <input type="text" value={tebraziSearch} onChange={e => setTebraziSearch(e.target.value)} autoFocus
                                        placeholder="Search patients by name, email, or phone..."
                                        style={{ width: '100%', padding: '10px 12px 10px 36px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', boxSizing: 'border-box' }} />
                                </div>
                                {tebraziSearching && <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', padding: '8px 0' }}>Searching...</div>}
                                {tebraziResults.map(p => (
                                    <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px', borderRadius: 8, background: 'var(--bg-page)', marginBottom: 4 }}>
                                        <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'rgba(224,170,62,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.78rem', fontWeight: 700, color: '#E0AA3E', flexShrink: 0 }}>
                                            {p.displayName?.charAt(0) || '?'}
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>{p.displayName}</div>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{p.email} {p.phone ? `· ${p.phone}` : ''}</div>
                                        </div>
                                        {p.connectionStatus === 'ACCEPTED' ? (
                                            <span style={{ padding: '4px 10px', borderRadius: 6, fontSize: '0.72rem', fontWeight: 600, background: 'rgba(34,197,94,0.1)', color: '#22c55e' }}>✓ Connected</span>
                                        ) : p.connectionStatus === 'PENDING' ? (
                                            <span style={{ padding: '4px 10px', borderRadius: 6, fontSize: '0.72rem', fontWeight: 600, background: 'rgba(245,158,11,0.1)', color: '#f59e0b' }}>Pending</span>
                                        ) : (
                                            <button onClick={() => handleConnectPatient(p)} disabled={connecting === p.id} style={{
                                                padding: '6px 14px', borderRadius: 6, border: 'none', background: '#E0AA3E', color: '#000',
                                                fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', opacity: connecting === p.id ? 0.5 : 1
                                            }}>{connecting === p.id ? '...' : 'Connect'}</button>
                                        )}
                                    </div>
                                ))}
                                {tebraziSearch.length >= 2 && tebraziResults.length === 0 && !tebraziSearching && (
                                    <div style={{ textAlign: 'center', padding: '16px', color: 'var(--text-dim)', fontSize: '0.82rem' }}>
                                        No patients found — try <button onClick={() => setRegMode('create')} style={{ background: 'none', border: 'none', color: '#E0AA3E', cursor: 'pointer', fontWeight: 600, textDecoration: 'underline', fontSize: '0.82rem' }}>creating a new account</button>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Create Mode: New Tebrazi account */}
                        {regMode === 'create' && (
                            <div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
                                    Creates a Tebrazi account and auto-connects to the physician. Patient can log in later.
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                                    <input type="text" placeholder="Full Name *" value={regForm.name} onChange={e => setRegForm(p => ({...p, name: e.target.value}))} autoFocus
                                        style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', gridColumn: '1 / -1' }} />
                                    <input type="text" placeholder="Phone *" value={regForm.phone} onChange={e => setRegForm(p => ({...p, phone: e.target.value}))}
                                        style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }} />
                                    <input type="email" placeholder="Email" value={regForm.email || ''} onChange={e => setRegForm(p => ({...p, email: e.target.value}))}
                                        style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }} />
                                    <input type="date" value={regForm.dateOfBirth} onChange={e => setRegForm(p => ({...p, dateOfBirth: e.target.value}))}
                                        style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }} />
                                    <select value={regForm.gender} onChange={e => setRegForm(p => ({...p, gender: e.target.value}))}
                                        style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: regForm.gender ? 'var(--text-primary)' : 'var(--text-dim)', fontSize: '0.82rem', outline: 'none' }}>
                                        <option value="">Gender</option><option value="MALE">Male</option><option value="FEMALE">Female</option>
                                    </select>
                                </div>
                                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                                    <button onClick={() => setShowRegister(false)} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontWeight: 600, cursor: 'pointer', fontSize: '0.78rem' }}>Cancel</button>
                                    <button onClick={handleCreateTebraziPatient} disabled={registering || !regForm.name.trim() || (!regForm.phone && !regForm.email)}
                                        style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: (regForm.name.trim() && (regForm.phone || regForm.email)) ? '#E0AA3E' : 'var(--border)', color: (regForm.name.trim() && (regForm.phone || regForm.email)) ? '#000' : 'var(--text-dim)', fontWeight: 700, cursor: (regForm.name.trim() && (regForm.phone || regForm.email)) ? 'pointer' : 'default', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                                        <UserPlus size={13} /> {registering ? 'Creating...' : 'Create & Connect'}
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Offline Mode: Clinic patient file (no Tebrazi account) */}
                        {regMode === 'offline' && (
                            <div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
                                    Creates a local clinic file. No Tebrazi account needed — can be linked later.
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                                    <input type="text" placeholder="Full Name *" value={regForm.name} onChange={e => setRegForm(p => ({...p, name: e.target.value}))} autoFocus
                                        style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', gridColumn: '1 / -1' }} />
                                    <input type="text" placeholder="Phone" value={regForm.phone} onChange={e => setRegForm(p => ({...p, phone: e.target.value}))}
                                        style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }} />
                                    <input type="date" value={regForm.dateOfBirth} onChange={e => setRegForm(p => ({...p, dateOfBirth: e.target.value}))}
                                        style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }} />
                                    <select value={regForm.gender} onChange={e => setRegForm(p => ({...p, gender: e.target.value}))}
                                        style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: regForm.gender ? 'var(--text-primary)' : 'var(--text-dim)', fontSize: '0.82rem', outline: 'none' }}>
                                        <option value="">Gender</option><option value="MALE">Male</option><option value="FEMALE">Female</option>
                                    </select>
                                    <input type="text" placeholder="Allergies (comma-separated)" value={regForm.allergiesText} onChange={e => setRegForm(p => ({...p, allergiesText: e.target.value}))}
                                        style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }} />
                                    <input type="text" placeholder="Chronic conditions" value={regForm.chronicText} onChange={e => setRegForm(p => ({...p, chronicText: e.target.value}))}
                                        style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }} />
                                    <input type="text" placeholder="Notes" value={regForm.notes} onChange={e => setRegForm(p => ({...p, notes: e.target.value}))}
                                        style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', gridColumn: '1 / -1' }} />
                                </div>
                                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                                    <button onClick={() => setShowRegister(false)} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontWeight: 600, cursor: 'pointer', fontSize: '0.78rem' }}>Cancel</button>
                                    <button onClick={handleRegister} disabled={registering || !regForm.name.trim()}
                                        style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: regForm.name.trim() ? '#22c55e' : 'var(--border)', color: regForm.name.trim() ? '#fff' : 'var(--text-dim)', fontWeight: 700, cursor: regForm.name.trim() ? 'pointer' : 'default', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                                        <UserPlus size={13} /> {registering ? 'Registering...' : 'Create Offline File'}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* P1: Quick Actions */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px', marginTop: '20px' }}>
                {[
                    { icon: Calendar, label: 'Appointments', color: '#E0AA3E', path: '/appointments' },
                    { icon: MessageSquare, label: 'Messages', color: '#3b82f6', path: '/messages' },
                    { icon: Bell, label: 'Reminders', color: '#f59e0b', path: '/reminders' },
                    { icon: ClipboardList, label: waitingCount > 0 ? `Waiting (${waitingCount})` : 'Waiting Room', color: waitingCount > 0 ? '#ef4444' : '#6366f1', path: '/waiting-room' },
                ].map(qa => (
                    <button key={qa.label} onClick={() => navigate(qa.path)} style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px',
                        padding: '14px 10px', borderRadius: '10px', cursor: 'pointer',
                        background: 'var(--bg-surface)', border: '1px solid var(--border)',
                        color: 'var(--text-primary)', transition: 'all 0.15s'
                    }}>
                        <div style={{ width: 36, height: 36, borderRadius: 10, background: `${qa.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <qa.icon size={17} color={qa.color} />
                        </div>
                        <span style={{ fontSize: '0.75rem', fontWeight: 500 }}>{qa.label}</span>
                    </button>
                ))}
            </div>
        </div>
    );
};

export default AssistantDashboardPage;
