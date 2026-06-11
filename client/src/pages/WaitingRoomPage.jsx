import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Clock, Users, Building2, ChevronRight, Plus, RefreshCw, Phone,
    CheckCircle2, CircleDot, Circle, UserPlus, Calendar, ArrowUp, ArrowDown,
    XCircle, UserX, Stethoscope, Timer, Hash
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import toast from '../utils/toast';
import { useUserContext } from '../contexts/UserContextProvider';

const WaitingRoomPage = () => {
    const navigate = useNavigate();
    const [user] = useState(() => {
        try { return JSON.parse(localStorage.getItem('user')); } catch { return null; }
    });
    const { isClinicMode, activeClinicId } = useUserContext();
    const isPhysician = user?.userType === 'PHYSICIAN' || isClinicMode;

    // ── Physician State ──
    const [clinics, setClinics] = useState([]);
    const [selectedClinic, setSelectedClinic] = useState('');
    const [queue, setQueue] = useState([]);
    const [stats, setStats] = useState({ total: 0, waiting: 0, beingSeen: 0, completed: 0 });
    const [clinicName, setClinicName] = useState('');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [showAddModal, setShowAddModal] = useState(false);
    const [addForm, setAddForm] = useState({ patientName: '', reason: '' });
    const [adding, setAdding] = useState(false);

    // ── Patient State ──
    const [myPosition, setMyPosition] = useState(null);

    // ── Load clinics for physician / auto-select for clinic staff ──
    useEffect(() => {
        if (!isPhysician) return;
        // Clinic staff: use activeClinicId directly
        if (isClinicMode && activeClinicId) {
            setSelectedClinic(activeClinicId);
            return;
        }
        // Physician: fetch all their clinics
        api.get('/clinics').then(r => {
            const c = r.data || [];
            setClinics(c);
            if (c.length > 0) setSelectedClinic(c[0].id);
        }).catch(() => {});
    }, [isPhysician, isClinicMode, activeClinicId]);

    // ── Fetch queue (physician) or position (patient) ──
    const fetchData = useCallback(async () => {
        try {
            if (isPhysician && selectedClinic) {
                const r = await api.get(`/waiting-room/${selectedClinic}`);
                setQueue(r.data.queue || []);
                setStats(r.data.stats || {});
                setClinicName(r.data.clinicName || 'Clinic');
            } else if (!isPhysician) {
                const r = await api.get('/waiting-room/my-position/check');
                setMyPosition(r.data);
            }
        } catch {} finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [isPhysician, selectedClinic]);

    useEffect(() => { fetchData(); }, [fetchData]);

    // Auto-refresh every 30 seconds
    useEffect(() => {
        const interval = setInterval(() => fetchData(), 30000);
        return () => clearInterval(interval);
    }, [fetchData]);

    const handleRefresh = () => { setRefreshing(true); fetchData(); };

    // ── Physician Actions ──
    const handleAutoPopulate = async () => {
        try {
            const r = await api.post(`/waiting-room/${selectedClinic}/auto-populate`);
            toast.success(`Added ${r.data.added} patients from today's appointments`);
            fetchData();
        } catch (err) { toast.error(err.response?.data?.error || 'Failed'); }
    };

    const handleCallNext = async () => {
        try {
            const r = await api.post(`/waiting-room/${selectedClinic}/call-next`);
            if (r.data.called) toast.success(`Calling ${r.data.called.patientName}`);
            else toast.info(r.data.message);
            fetchData();
        } catch (err) { toast.error(err.response?.data?.error || 'Failed'); }
    };

    const handleStatusChange = async (id, status) => {
        try {
            await api.patch(`/waiting-room/${id}/status`, { status });
            fetchData();
        } catch (err) { toast.error(err.response?.data?.error || 'Failed'); }
    };

    const handleAddWalkIn = async () => {
        if (!addForm.patientName.trim()) return;
        setAdding(true);
        try {
            await api.post(`/waiting-room/${selectedClinic}/add`, {
                patientName: addForm.patientName.trim(),
                reason: addForm.reason.trim() || null,
                source: 'WALK_IN'
            });
            toast.success('Patient added to queue');
            setAddForm({ patientName: '', reason: '' });
            setShowAddModal(false);
            fetchData();
        } catch (err) { toast.error(err.response?.data?.error || 'Failed'); }
        finally { setAdding(false); }
    };

    if (loading) return <LoadingSpinner message="Loading waiting room..." />;

    // ═══════════════════════════════════════════════════════════════════
    // PATIENT VIEW
    // ═══════════════════════════════════════════════════════════════════
    if (!isPhysician) {
        if (!myPosition) {
            return (
                <div style={S.container}>
                    <div style={{ textAlign: 'center', padding: '80px 20px' }}>
                        <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'rgba(224,170,62,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
                            <Clock size={32} color="#E0AA3E" style={{ opacity: 0.6 }} />
                        </div>
                        <h2 style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>No Active Queue</h2>
                        <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', maxWidth: 400, margin: '0 auto 24px', lineHeight: 1.6 }}>
                            You're not currently in any clinic waiting room. Your doctor will add you to the queue when you check in for your appointment.
                        </p>
                        <button onClick={() => navigate('/appointments')} style={S.primaryBtn}>
                            <Calendar size={16} /> View My Appointments
                        </button>
                    </div>
                </div>
            );
        }

        return (
            <div style={S.container}>
                <div style={{ maxWidth: 520, margin: '0 auto' }}>
                    {/* Header */}
                    <div style={{ textAlign: 'center', marginBottom: 28 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 6 }}>
                            <Building2 size={18} color="#E0AA3E" />
                            <h1 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>Your Waiting Room</h1>
                        </div>
                        <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                            Dr. {myPosition.physicianName} — {myPosition.clinicName}
                        </p>
                    </div>

                    {/* Queue Number Card */}
                    <div style={{
                        background: myPosition.status === 'BEING_SEEN'
                            ? 'linear-gradient(135deg, rgba(34,197,94,0.10), rgba(34,197,94,0.03))'
                            : 'linear-gradient(135deg, rgba(224,170,62,0.10), rgba(224,170,62,0.03))',
                        border: `1px solid ${myPosition.status === 'BEING_SEEN' ? 'rgba(34,197,94,0.3)' : 'rgba(224,170,62,0.25)'}`,
                        borderRadius: 20, padding: '36px 24px', textAlign: 'center', marginBottom: 20
                    }}>
                        <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                            Your Queue Number
                        </div>
                        <div style={{
                            width: 100, height: 100, borderRadius: 20, margin: '0 auto 16px',
                            background: myPosition.status === 'BEING_SEEN' ? 'rgba(34,197,94,0.12)' : 'rgba(224,170,62,0.10)',
                            border: `3px solid ${myPosition.status === 'BEING_SEEN' ? 'rgba(34,197,94,0.4)' : 'rgba(224,170,62,0.3)'}`,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: '2.8rem', fontWeight: 800,
                            color: myPosition.status === 'BEING_SEEN' ? '#22c55e' : '#E0AA3E'
                        }}>
                            {myPosition.queueNumber}
                        </div>

                        {myPosition.status === 'BEING_SEEN' ? (
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '10px 20px', borderRadius: 12, background: 'rgba(34,197,94,0.10)', color: '#22c55e', fontSize: '1rem', fontWeight: 700 }}>
                                <Stethoscope size={18} /> It's Your Turn!
                            </div>
                        ) : (
                            <>
                                <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
                                    {myPosition.patientsAhead === 0 ? "You're next!" : `${myPosition.patientsAhead} patient${myPosition.patientsAhead > 1 ? 's' : ''} before you`}
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                                    <Timer size={15} /> Estimated wait: ~{myPosition.estimatedWaitMinutes} min
                                </div>
                            </>
                        )}
                    </div>

                    {/* Visit Reason */}
                    {myPosition.reason && (
                        <div style={{ ...S.card, padding: '14px 18px', marginBottom: 16 }}>
                            <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>Reason</div>
                            <div style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>{myPosition.reason}</div>
                        </div>
                    )}

                    {/* Refresh */}
                    <div style={{ textAlign: 'center', marginTop: 16 }}>
                        <button onClick={handleRefresh} style={{ ...S.ghostBtn, fontSize: '0.82rem' }}>
                            <RefreshCw size={14} style={{ animation: refreshing ? 'spin 1s linear infinite' : 'none' }} /> Refresh Position
                        </button>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginTop: 6 }}>Auto-refreshes every 30 seconds</div>
                    </div>
                </div>
            </div>
        );
    }

    // ═══════════════════════════════════════════════════════════════════
    // PHYSICIAN VIEW
    // ═══════════════════════════════════════════════════════════════════
    const pct = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
    const hasWaiting = queue.some(q => q.status === 'WAITING');

    return (
        <div style={S.container}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                        <Building2 size={22} color="#E0AA3E" />
                        <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>Waiting Room</h1>
                    </div>
                    <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', margin: 0 }}>{clinicName}</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {clinics.length > 1 && (
                        <select value={selectedClinic} onChange={e => { setSelectedClinic(e.target.value); setLoading(true); }} style={S.select}>
                            {clinics.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                    )}
                    <button onClick={handleRefresh} style={S.ghostBtn} title="Refresh">
                        <RefreshCw size={15} style={{ animation: refreshing ? 'spin 1s linear infinite' : 'none' }} />
                    </button>
                </div>
            </div>

            {/* Stats Bar */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
                <StatCard label="Total" value={stats.total} color="#E0AA3E" />
                <StatCard label="Waiting" value={stats.waiting} color="#f59e0b" />
                <StatCard label="Being Seen" value={stats.beingSeen} color="#3b82f6" />
                <StatCard label="Completed" value={stats.completed} color="#22c55e" />
            </div>

            {/* Progress Bar */}
            {stats.total > 0 && (
                <div style={{ marginBottom: 20 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                        <span>{stats.completed} of {stats.total} seen</span>
                        <span style={{ fontWeight: 600, color: pct === 100 ? '#22c55e' : 'var(--text-muted)' }}>{pct}%</span>
                    </div>
                    <div style={{ height: 6, borderRadius: 3, background: 'var(--border)' }}>
                        <div style={{ height: '100%', borderRadius: 3, background: 'linear-gradient(90deg, #22c55e, #16a34a)', width: `${pct}%`, transition: 'width 0.6s ease' }} />
                    </div>
                </div>
            )}

            {/* Action Bar */}
            <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
                <button onClick={handleAutoPopulate} style={{ ...S.actionBtn, borderColor: 'rgba(59,130,246,0.3)', background: 'rgba(59,130,246,0.06)', color: '#3b82f6' }}>
                    <Calendar size={15} /> Auto-populate from Appointments
                </button>
                <button onClick={() => setShowAddModal(true)} style={{ ...S.actionBtn, borderColor: 'rgba(224,170,62,0.3)', background: 'rgba(224,170,62,0.06)', color: '#E0AA3E' }}>
                    <UserPlus size={15} /> Add Walk-in
                </button>
                {hasWaiting && (
                    <button onClick={handleCallNext} style={{ ...S.actionBtn, borderColor: 'rgba(34,197,94,0.3)', background: '#22c55e', color: '#fff', fontWeight: 700 }}>
                        <Phone size={15} /> Call Next Patient
                    </button>
                )}
            </div>

            {/* Queue List */}
            {queue.length === 0 ? (
                <div style={{ ...S.card, textAlign: 'center', padding: '48px 20px' }}>
                    <Clock size={36} color="var(--text-dim)" style={{ opacity: 0.3, marginBottom: 12 }} />
                    <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>Queue is empty</h3>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        Auto-populate from today's appointments or add walk-in patients.
                    </p>
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {queue.map(entry => {
                        const statusConfig = {
                            WAITING: { icon: Circle, color: '#f59e0b', bg: 'rgba(245,158,11,0.08)', label: 'Waiting' },
                            BEING_SEEN: { icon: CircleDot, color: '#3b82f6', bg: 'rgba(59,130,246,0.08)', label: 'Being Seen' },
                            COMPLETED: { icon: CheckCircle2, color: '#22c55e', bg: 'rgba(34,197,94,0.08)', label: 'Completed' },
                            NO_SHOW: { icon: UserX, color: '#ef4444', bg: 'rgba(239,68,68,0.08)', label: 'No Show' },
                            CANCELLED: { icon: XCircle, color: '#6b7280', bg: 'rgba(107,114,128,0.08)', label: 'Cancelled' },
                        };
                        const sc = statusConfig[entry.status] || statusConfig.WAITING;
                        const StatusIcon = sc.icon;

                        return (
                            <div key={entry.id} style={{
                                ...S.card, padding: '12px 16px',
                                borderLeft: `4px solid ${sc.color}`,
                                opacity: entry.status === 'COMPLETED' || entry.status === 'NO_SHOW' || entry.status === 'CANCELLED' ? 0.6 : 1
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                    {/* Queue Number */}
                                    <div style={{
                                        width: 38, height: 38, borderRadius: 10, flexShrink: 0,
                                        background: `${sc.color}15`, border: `1px solid ${sc.color}30`,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        fontSize: '1rem', fontWeight: 800, color: sc.color
                                    }}>
                                        {entry.queueNumber}
                                    </div>

                                    {/* Patient Info */}
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                            {entry.patientName}
                                            {entry.subprofileName && (
                                                <span style={{
                                                    fontSize: '0.7rem', fontWeight: 600,
                                                    padding: '2px 8px', borderRadius: 6,
                                                    backgroundColor: 'rgba(168,85,247,0.1)',
                                                    border: '1px solid rgba(168,85,247,0.25)',
                                                    color: '#a855f7'
                                                }}>→ for {entry.subprofileName}</span>
                                            )}
                                        </div>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', gap: 10 }}>
                                            {entry.reason && <span>{entry.reason}</span>}
                                            <span style={{ color: sc.color === '#f59e0b' ? '#E0AA3E' : sc.color, fontWeight: 600 }}>
                                                {entry.source === 'APPOINTMENT' ? '📅 Appointment' : '🚶 Walk-in'}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Status Badge */}
                                    <div style={{
                                        display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px',
                                        borderRadius: 8, background: sc.bg, color: sc.color,
                                        fontSize: '0.72rem', fontWeight: 700, flexShrink: 0
                                    }}>
                                        <StatusIcon size={12} /> {sc.label}
                                    </div>

                                    {/* Actions */}
                                    {entry.status === 'WAITING' && (
                                        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                                            <button onClick={() => handleStatusChange(entry.id, 'BEING_SEEN')} title="Call patient" style={S.iconBtn}>
                                                <Phone size={14} color="#3b82f6" />
                                            </button>
                                            <button onClick={() => handleStatusChange(entry.id, 'NO_SHOW')} title="No show" style={S.iconBtn}>
                                                <UserX size={14} color="#ef4444" />
                                            </button>
                                        </div>
                                    )}
                                    {entry.status === 'BEING_SEEN' && (
                                        <button onClick={() => handleStatusChange(entry.id, 'COMPLETED')} title="Mark complete" style={S.iconBtn}>
                                            <CheckCircle2 size={14} color="#22c55e" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Add Walk-in Modal */}
            {showAddModal && (
                <div style={S.overlay} onClick={() => setShowAddModal(false)}>
                    <div style={S.modal} onClick={e => e.stopPropagation()}>
                        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                            <UserPlus size={18} color="#E0AA3E" /> Add Walk-in Patient
                        </h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
                            <input
                                value={addForm.patientName}
                                onChange={e => setAddForm(p => ({ ...p, patientName: e.target.value }))}
                                placeholder="Patient name *"
                                style={S.input}
                                autoFocus
                            />
                            <input
                                value={addForm.reason}
                                onChange={e => setAddForm(p => ({ ...p, reason: e.target.value }))}
                                placeholder="Reason / complaint (optional)"
                                style={S.input}
                            />
                        </div>
                        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                            <button onClick={() => setShowAddModal(false)} style={S.ghostBtn}>Cancel</button>
                            <button onClick={handleAddWalkIn} disabled={!addForm.patientName.trim() || adding} style={{
                                ...S.primaryBtn, opacity: addForm.patientName.trim() ? 1 : 0.5
                            }}>
                                {adding ? 'Adding...' : 'Add to Queue'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

// ── Sub-components ──
const StatCard = ({ label, value, color }) => (
    <div style={{
        padding: '14px 16px', borderRadius: 12, textAlign: 'center',
        background: 'var(--bg-surface)', border: '1px solid var(--border)'
    }}>
        <div style={{ fontSize: '1.5rem', fontWeight: 700, color }}>{value}</div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{label}</div>
    </div>
);

// ── Styles ──
const S = {
    container: { padding: 24, maxWidth: 900, margin: '0 auto' },
    card: { background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 12 },
    select: { padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: '0.85rem', cursor: 'pointer' },
    actionBtn: { display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px', borderRadius: 10, border: '1px solid', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' },
    ghostBtn: { display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' },
    primaryBtn: { display: 'flex', alignItems: 'center', gap: 6, padding: '10px 22px', borderRadius: 10, border: 'none', background: '#E0AA3E', color: '#000', fontSize: '0.88rem', fontWeight: 700, cursor: 'pointer' },
    iconBtn: { width: 32, height: 32, borderRadius: 8, border: '1px solid var(--border)', background: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' },
    overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
    modal: { background: 'var(--bg-surface)', borderRadius: 16, padding: 24, width: '90%', maxWidth: 440, border: '1px solid var(--border)' },
    input: { width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-page)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' },
};

export default WaitingRoomPage;
