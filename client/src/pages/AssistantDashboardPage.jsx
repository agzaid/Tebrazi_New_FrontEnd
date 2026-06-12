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
    UserPlus, ArrowUpRight, Stethoscope, CreditCard, Printer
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

    // Pending payments (Phase 1: Cash)
    const [pendingPayments, setPendingPayments] = useState([]);
    const [collectingPayment, setCollectingPayment] = useState(null);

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

    // Fetch pending payments for this clinic
    const fetchPendingPayments = useCallback(() => {
        if (!activeClinicId) return;
        api.get(`/payments?status=PENDING&clinicId=${activeClinicId}`)
            .then(r => setPendingPayments(r.data || []))
            .catch(() => {});
    }, [activeClinicId]);

    useEffect(() => { fetchPendingPayments(); }, [fetchPendingPayments, queue]);

    const handleCollectCash = async (paymentId) => {
        setCollectingPayment(paymentId);
        try {
            await api.put(`/payments/${paymentId}/pay`, { method: 'CASH' });
            toast.success('Cash collected — receipt ready');
            setPendingPayments(prev => prev.filter(p => p.id !== paymentId));
        } catch (err) {
            toast.error(err.response?.data?.error || 'Failed to collect payment');
        } finally { setCollectingPayment(null); }
    };

    const handlePrintReceipt = async (paymentId) => {
        try {
            const res = await api.get(`/payments/${paymentId}/receipt`);
            const r = res.data;
            const w = window.open('', '_blank', 'width=420,height=600');
            w.document.write(`<html><head><title>Receipt</title><style>body{font-family:sans-serif;width:80mm;margin:0 auto;padding:10mm 5mm;color:#1a1a1a}.hdr{text-align:center;border-bottom:2px solid #E0AA3E;padding-bottom:12px;margin-bottom:12px}.hdr h1{color:#E0AA3E;margin:0;font-size:1.4rem}.hdr p{color:#888;font-size:0.7rem;margin:2px 0 0}.info{font-size:0.78rem;margin-bottom:12px}.info div{margin:2px 0}.line{border-top:1px dashed #ddd;border-bottom:1px dashed #ddd;padding:10px 0;margin-bottom:12px;display:flex;justify-content:space-between;font-size:0.82rem}.total{text-align:center;font-size:1.2rem;font-weight:800;color:#E0AA3E;margin-bottom:8px}.footer{text-align:center;font-size:0.68rem;color:#aaa;border-top:1px dashed #ddd;padding-top:8px}@media print{body{margin:0;padding:5mm}}</style></head><body>`);
            w.document.write(`<div class="hdr"><h1>TEBRAZI</h1><p>E-Receipt / إيصال إلكتروني</p></div>`);
            w.document.write(`<div class="info"><div><b>Receipt #:</b> ${r.receiptNumber}</div><div><b>Date:</b> ${new Date(r.date).toLocaleDateString('en-US',{dateStyle:'long'})}</div>`);
            w.document.write(`<div style="margin-top:6px"><b>Clinic:</b> ${r.clinic?.name||''}</div>`);
            if (r.clinic?.address) w.document.write(`<div><b>Address:</b> ${r.clinic.address}</div>`);
            if (r.clinic?.phone) w.document.write(`<div><b>Phone:</b> ${r.clinic.phone}</div>`);
            w.document.write(`<div><b>Dr.</b> ${r.physician?.name||''} (${r.physician?.specialty||''})</div>`);
            w.document.write(`<div style="margin-top:6px"><b>Patient:</b> ${r.patient?.name||''}</div></div>`);
            w.document.write(`<div class="line"><span>${r.description}</span><span style="font-weight:700">${r.currency} ${parseFloat(r.amount).toFixed(2)}</span></div>`);
            w.document.write(`<div class="total">Total: ${r.currency} ${parseFloat(r.amount).toFixed(2)}</div>`);
            w.document.write(`<div style="font-size:0.75rem;text-align:center;color:#888;margin-bottom:8px">Payment Method: 💵 Cash</div>`);
            w.document.write(`<div class="footer">Thank you for your visit · شكراً لزيارتكم</div>`);
            w.document.write(`</body></html>`);
            w.document.close();
            setTimeout(() => { w.print(); }, 300);
        } catch { toast.error('Receipt not available'); }
    };

    const handleCheckIn = async (apptId, room = null) => {
        setCheckingIn(apptId);
        try {
            const res = await api.put(`/appointments/${apptId}/check-in`, { room });
            setShowRoomFor(null);
            setRoomInput('');
            await fetchQueue();
            // Payment auto-created at check-in — refresh pending payments
            fetchPendingPayments();
            if (res.data?.payment) {
                toast.success(`Checked in — EGP ${res.data.payment.amount} pending collection`);
            }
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

    // Walk-in patient search: connected patients + offline clinic patients
    useEffect(() => {
        if (walkInSearch.length < 2) { setWalkInPatients([]); return; }
        const timer = setTimeout(async () => {
            try {
                // Fetch connected Tebrazi patients
                const connRes = await api.get(`/connections?search=${encodeURIComponent(walkInSearch)}&status=ACCEPTED`);
                const raw = connRes.data?.connections || connRes.data || [];
                const connected = raw.map(c => ({
                    id: c.patientUserId || c.patientUser?.id || c.id,
                    patientUserId: c.patientUserId || c.patientUser?.id,
                    displayName: c.patientUser?.displayName || c.displayName || c.patientName,
                    patientName: c.patientUser?.displayName || c.patientName,
                    isOffline: false,
                })).filter(p => p.displayName);

                // Also fetch offline clinic patients
                let offline = [];
                if (activeClinicId) {
                    try {
                        const cpRes = await api.get(`/connections/clinic-patients?search=${encodeURIComponent(walkInSearch)}`);
                        offline = (cpRes.data || []).map(cp => ({
                            id: cp.id,
                            patientUserId: cp.linkedUserId || null,
                            displayName: cp.name,
                            patientName: cp.name,
                            isOffline: !cp.linkedUserId,
                            clinicPatientId: cp.id,
                        })).filter(cp => cp.displayName);
                    } catch {}
                }

                // Merge and deduplicate (prefer connected over offline)
                const connectedIds = new Set(connected.map(c => c.patientUserId).filter(Boolean));
                const uniqueOffline = offline.filter(o => !o.patientUserId || !connectedIds.has(o.patientUserId));
                setWalkInPatients([...connected, ...uniqueOffline].slice(0, 8));
            } catch { setWalkInPatients([]); }
        }, 300);
        return () => clearTimeout(timer);
    }, [walkInSearch, activeClinicId]);

    const handleWalkIn = async () => {
        if (!walkInSelected || !activeClinicId) return;
        setWalkInLoading(true);
        try {
            const patientName = walkInSelected.displayName || walkInSelected.patientName || 'Patient';
            if (walkInSelected.isOffline || !walkInSelected.patientUserId) {
                // Offline patient → add directly to waiting room
                await api.post(`/waiting-room/${activeClinicId}/add`, {
                    patientName,
                    source: 'WALK_IN',
                    reason: walkInReason || 'Walk-in'
                });
            } else {
                // Tebrazi patient → create walk-in appointment + auto-add to queue
                await api.post('/appointments/walk-in', {
                    clinicId: activeClinicId,
                    patientUserId: walkInSelected.patientUserId || walkInSelected.id,
                    reason: walkInReason || 'Walk-in'
                });
            }
            toast.success(`${patientName} added to queue`);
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
                        onClick={() => setShowRegister(!showRegister)}
                        style={{
                            background: showRegister ? 'rgba(59,130,246,0.1)' : '#3b82f6', border: showRegister ? '1px solid #3b82f6' : 'none',
                            borderRadius: '8px', padding: '8px 14px', cursor: 'pointer',
                            color: showRegister ? '#3b82f6' : '#fff', display: 'flex', alignItems: 'center', gap: '6px',
                            fontSize: '0.78rem', fontWeight: 700
                        }}
                    >
                        {showRegister ? <XIcon size={14} /> : <UserPlus size={14} />}
                        {showRegister ? 'Cancel' : 'Add Patient'}
                    </button>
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
                                            <div style={{ width: 28, height: 28, borderRadius: '50%', background: p.isOffline ? '#f59e0b20' : '#22c55e20', display: 'flex', alignItems: 'center', justifyContent: 'center', color: p.isOffline ? '#f59e0b' : '#22c55e', fontWeight: 700, fontSize: '0.75rem' }}>
                                                {(p.displayName || p.patientName || '?').charAt(0)}
                                            </div>
                                            <span>{p.displayName || p.patientName || 'Unknown'}</span>
                                            {p.isOffline && <span style={{ fontSize: '0.65rem', padding: '2px 6px', borderRadius: 4, background: 'rgba(245,158,11,0.1)', color: '#f59e0b', fontWeight: 600 }}>Offline</span>}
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

            {/* Stats Row — simplified funnel */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '28px' }}>
                {[
                    { label: 'Waiting', value: (summary.pending || 0) + (summary.arrived || 0) - (summary.completed || 0), color: '#f59e0b', icon: Clock },
                    { label: 'Checked In', value: summary.arrived || 0, color: '#22c55e', icon: CheckCircle2 },
                    { label: 'Done', value: summary.completed || 0, color: '#3b82f6', icon: UserCheck },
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

            {/* ===== Pending Payments (Phase 1: Cash) ===== */}
            {pendingPayments.length > 0 && (
                <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: '14px', overflow: 'hidden', marginTop: '20px' }}>
                    <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <CreditCard size={16} color="#f59e0b" />
                        <span style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-primary)' }}>Pending Payments</span>
                        <span style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: 10, background: '#f59e0b15', color: '#f59e0b', fontWeight: 700, marginLeft: 4 }}>{pendingPayments.length}</span>
                    </div>
                    {pendingPayments.map((p, idx) => (
                        <div key={p.id} style={{
                            padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '14px',
                            borderBottom: idx < pendingPayments.length - 1 ? '1px solid var(--border)' : 'none'
                        }}>
                            <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#f59e0b15', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f59e0b', fontWeight: 700, fontSize: '0.82rem', flexShrink: 0 }}>
                                {(p.patientName || '?').charAt(0)}
                            </div>
                            <div style={{ flex: 1 }}>
                                <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                    {p.patientName || 'Patient'}
                                </div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                    {p.description} · {p.clinic?.name}
                                </div>
                            </div>
                            <div style={{ fontSize: '1rem', fontWeight: 800, color: '#E0AA3E', marginRight: 8 }}>
                                EGP {parseFloat(p.amount).toLocaleString()}
                            </div>
                            <button onClick={() => handleCollectCash(p.id)} disabled={collectingPayment === p.id}
                                style={{
                                    padding: '6px 14px', borderRadius: 8, border: 'none',
                                    background: '#22c55e', color: '#fff', fontWeight: 700,
                                    fontSize: '0.75rem', cursor: 'pointer', display: 'flex',
                                    alignItems: 'center', gap: 4, whiteSpace: 'nowrap'
                                }}>
                                💵 {collectingPayment === p.id ? '...' : 'Collect Cash'}
                            </button>
                        </div>
                    ))}
                </div>
            )}


        </div>
    );
};

export default AssistantDashboardPage;
