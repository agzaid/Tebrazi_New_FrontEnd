import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Video, VideoOff, Plus, X, Check, Phone,
    PhoneOff, Clock, User, Building2, FileText,
    Mic, MicOff, Camera, CameraOff, Monitor,
    Wifi, WifiOff, History, ExternalLink, ChevronDown
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import WaitingRoom from '../components/WaitingRoom';

const STATUS_COLORS = {
    SCHEDULED: { bg: 'rgba(59,130,246,0.1)', border: 'rgba(59,130,246,0.3)', text: '#3b82f6' },
    ACTIVE: { bg: 'rgba(34,197,94,0.1)', border: 'rgba(34,197,94,0.3)', text: '#22c55e' },
    COMPLETED: { bg: 'rgba(100,116,139,0.1)', border: 'rgba(100,116,139,0.3)', text: '#64748b' },
    CANCELLED: { bg: 'rgba(239,68,68,0.1)', border: 'rgba(239,68,68,0.3)', text: '#ef4444' },
};

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box'
};

const TelemedicinePage = () => {
    const { t } = useTranslation();
    const [userType] = useState(() => {
        try { return JSON.parse(localStorage.getItem('user'))?.userType || 'PATIENT'; } catch { return 'PATIENT'; }
    });
    const isPhysician = userType === 'PHYSICIAN';

    const [sessions, setSessions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Active video room
    const [activeSession, setActiveSession] = useState(null);
    const [inCallNotes, setInCallNotes] = useState('');
    const [micOn, setMicOn] = useState(true);
    const [camOn, setCamOn] = useState(true);
    const [callTimer, setCallTimer] = useState(0);

    // Create form
    const [showCreate, setShowCreate] = useState(false);
    const [clinics, setClinics] = useState([]);
    const [patients, setPatients] = useState([]);
    const [form, setForm] = useState({ clinicId: '', patientUserId: '', appointmentId: '' });

    // Session detail viewer (H1)
    const [showDetail, setShowDetail] = useState(null);
    const [detailData, setDetailData] = useState(null);

    // Connection quality + screen share (H1)
    const [connectionQuality, setConnectionQuality] = useState('good');
    const [screenShare, setScreenShare] = useState(false);
    const [appointments, setAppointments] = useState([]);

    // A3: Patient typeahead
    const [patientSearch, setPatientSearch] = useState('');
    const [patientDropOpen, setPatientDropOpen] = useState(false);

    // A4: Cancel modal
    const [cancelTarget, setCancelTarget] = useState(null);
    const [cancelReason, setCancelReason] = useState('');

    // A5: Post-call CTA
    const [postCallPatient, setPostCallPatient] = useState(null);

    // B1: Status filter
    const [statusTab, setStatusTab] = useState('all');
    // B3: Search
    const [sessionSearch, setSessionSearch] = useState('');

    // C2: Device check before join
    const [deviceCheckSession, setDeviceCheckSession] = useState(null);
    const [deviceMic, setDeviceMic] = useState(true);
    const [deviceCam, setDeviceCam] = useState(true);

    const navigate = useNavigate();

    const fetchSessions = useCallback(async () => {
        try {
            const res = await api.get('/telemedicine');
            setSessions(res.data);
        } catch { setError('Failed to load sessions'); }
        finally { setLoading(false); }
    }, []);

    useEffect(() => { fetchSessions(); }, [fetchSessions]);

    useEffect(() => {
        if (isPhysician && showCreate && clinics.length === 0) {
            api.get('/clinics').then(r => setClinics(r.data)).catch(() => { });
            api.get('/connections').then(r => {
                const accepted = (r.data || []).filter(c => c.status === 'ACCEPTED');
                setPatients(accepted);
            }).catch(() => { });
            api.get('/appointments?status=CONFIRMED').then(r => setAppointments(r.data || [])).catch(() => { });
        }
    }, [showCreate, isPhysician, clinics.length]);

    // Call timer
    useEffect(() => {
        let interval;
        if (activeSession?.status === 'ACTIVE') {
            interval = setInterval(() => setCallTimer(t => t + 1), 1000);
        }
        return () => clearInterval(interval);
    }, [activeSession?.status]);

    // Simulated connection quality (H1)
    useEffect(() => {
        if (!activeSession || activeSession.status !== 'ACTIVE') return;
        const interval = setInterval(() => {
            const r = Math.random();
            setConnectionQuality(r > 0.8 ? 'poor' : r > 0.5 ? 'fair' : 'good');
        }, 10000);
        return () => clearInterval(interval);
    }, [activeSession?.status]);

    const formatDuration = (seconds) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    const handleCreate = async () => {
        if (!form.clinicId || !form.patientUserId) { setError('Select clinic and patient'); return; }
        try {
            await api.post('/telemedicine', {
                clinicId: form.clinicId,
                patientUserId: form.patientUserId,
                appointmentId: form.appointmentId || null
            });
            setShowCreate(false);
            setForm({ clinicId: '', patientUserId: '', appointmentId: '' });
            fetchSessions();
        } catch (err) { setError(err.response?.data?.error || 'Failed to create'); }
    };

    const handleJoin = async (id) => {
        try {
            const res = await api.get(`/telemedicine/${id}`);
            setActiveSession(res.data);
            setInCallNotes(res.data.notes || '');
            setCallTimer(0);
        } catch { setError('Failed to join session'); }
    };

    const handleStart = async () => {
        if (!activeSession) return;
        try {
            await api.put(`/telemedicine/${activeSession.id}/start`);
            setActiveSession(prev => ({ ...prev, status: 'ACTIVE', startedAt: new Date().toISOString() }));
        } catch { setError('Failed to start'); }
    };

    const handleEnd = async () => {
        if (!activeSession) return;
        try {
            await api.put(`/telemedicine/${activeSession.id}/end`, { notes: inCallNotes });
            const patientName = activeSession.patientName;
            setActiveSession(null);
            setCallTimer(0);
            fetchSessions();
            // A5: Show post-call CTA
            setPostCallPatient(patientName);
        } catch { setError('Failed to end'); }
    };

    const handleSaveNotes = async () => {
        if (!activeSession) return;
        try {
            await api.put(`/telemedicine/${activeSession.id}/notes`, { notes: inCallNotes });
        } catch { setError('Failed to save notes'); }
    };

    // A4: Cancel via modal
    const handleCancelConfirm = async () => {
        if (!cancelTarget) return;
        try {
            await api.put(`/telemedicine/${cancelTarget.id}/cancel`);
            setCancelTarget(null);
            setCancelReason('');
            fetchSessions();
        } catch { setError('Failed to cancel'); }
    };

    // A2: Format scheduled call time from linked appointment
    const formatCallTime = (session) => {
        if (session.appointment?.appointmentDate && session.appointment?.startTime) {
            const d = new Date(session.appointment.appointmentDate);
            const today = new Date(); today.setHours(0,0,0,0);
            const isToday = d.toDateString() === today.toDateString();
            const label = isToday ? 'Today' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            return `${label}, ${session.appointment.startTime}`;
        }
        return new Date(session.createdAt).toLocaleDateString();
    };

    // A2: Is the session happening within 30 minutes?
    const isSoon = (session) => {
        if (!session.appointment?.appointmentDate || !session.appointment?.startTime) return false;
        const [h, m] = session.appointment.startTime.split(':').map(Number);
        const d = new Date(session.appointment.appointmentDate);
        d.setHours(h, m, 0, 0);
        const diff = (d - Date.now()) / 60000;
        return diff >= 0 && diff <= 30;
    };

    // B2: Countdown to next scheduled session
    const countdownToNext = () => {
        const upcoming = sessions
            .filter(s => s.status === 'SCHEDULED' && s.appointment?.appointmentDate && s.appointment?.startTime)
            .map(s => {
                const [h, m] = s.appointment.startTime.split(':').map(Number);
                const d = new Date(s.appointment.appointmentDate);
                d.setHours(h, m, 0, 0);
                return { session: s, time: d };
            })
            .filter(x => x.time > new Date())
            .sort((a, b) => a.time - b.time);
        if (!upcoming.length) return null;
        const diff = Math.round((upcoming[0].time - Date.now()) / 60000);
        return { name: upcoming[0].session.patientName, minutes: diff };
    };
    const nextSession = isPhysician ? countdownToNext() : null;

    // B1+B3: Filtered sessions
    const filteredSessions = sessions.filter(s => {
        const matchesTab = statusTab === 'all' || s.status === statusTab.toUpperCase();
        const q = sessionSearch.toLowerCase();
        const matchesSearch = !q || (s.patientName || '').toLowerCase().includes(q) || (s.clinic?.name || '').toLowerCase().includes(q);
        return matchesTab && matchesSearch;
    });

    const handleViewDetail = async (id) => {
        if (showDetail === id) { setShowDetail(null); setDetailData(null); return; }
        try {
            const res = await api.get(`/telemedicine/${id}/detail`);
            setDetailData(res.data);
            setShowDetail(id);
        } catch { setError('Failed to load session detail'); }
    };

    if (loading) return <LoadingSpinner message="Loading sessions..." />;

    // ============================================================================
    // ACTIVE VIDEO ROOM VIEW
    // ============================================================================
    if (activeSession) {
        return (
            <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: '#0a0a0a' }}>
                {/* Connection Quality Indicator (H1) */}
                <div style={{
                    position: 'absolute', top: '16px', left: '24px', zIndex: 20,
                    display: 'flex', alignItems: 'center', gap: '6px',
                    padding: '5px 12px', borderRadius: '8px',
                    backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)'
                }}>
                    <div style={{
                        width: '8px', height: '8px', borderRadius: '50%',
                        backgroundColor: connectionQuality === 'good' ? '#22c55e' : connectionQuality === 'fair' ? '#f59e0b' : '#ef4444'
                    }} />
                    <span style={{ fontSize: '0.72rem', fontWeight: '600', color: connectionQuality === 'good' ? '#22c55e' : connectionQuality === 'fair' ? '#f59e0b' : '#ef4444', textTransform: 'capitalize' }}>
                        {connectionQuality}
                    </span>
                </div>

                {/* Video Area */}
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                    {/* Main video placeholder */}
                    <div style={{
                        width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: 'radial-gradient(ellipse at center, #1a1a2e 0%, #0a0a0a 70%)'
                    }}>
                        <div style={{ textAlign: 'center' }}>
                            <div style={{
                                width: '80px', height: '80px', borderRadius: '50%',
                                background: 'linear-gradient(135deg, #3b82f6, #1d4ed8)',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                margin: '0 auto 16px', fontSize: '2rem', fontWeight: '800', color: '#fff'
                            }}>
                                {(activeSession.patientName || 'P').charAt(0)}
                            </div>
                            <div style={{ color: '#fff', fontSize: '1.2rem', fontWeight: '600' }}>
                                {isPhysician ? activeSession.patientName : `Dr. ${activeSession.physician?.user?.displayName}`}
                            </div>
                            <div style={{ color: '#888', fontSize: '0.85rem', marginTop: '4px' }}>
                                {activeSession.status === 'ACTIVE'
                                    ? <span style={{ color: '#22c55e' }}>● Connected — {formatDuration(callTimer)}</span>
                                    : <span style={{ color: '#f59e0b' }}>● Waiting to start</span>}
                            </div>
                            <div style={{ color: '#555', fontSize: '0.72rem', marginTop: '8px' }}>
                                Room: {activeSession.roomId?.substring(0, 8)}...
                            </div>
                            <p style={{ color: '#666', fontSize: '0.75rem', marginTop: '16px', maxWidth: '400px' }}>
                                Video provider integration (Daily.co/Twilio/Agora) will connect here. Room ID is ready for WebRTC handshake.
                            </p>
                        </div>
                    </div>

                    {/* Self-view pip */}
                    <div style={{
                        position: 'absolute', bottom: '100px', right: '24px',
                        width: '160px', height: '120px', borderRadius: '12px',
                        background: 'linear-gradient(135deg, #1e293b, #0f172a)',
                        border: '2px solid rgba(255,255,255,0.1)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                        {camOn ? <Camera size={24} color="#666" /> : <CameraOff size={24} color="#ef4444" />}
                    </div>
                </div>

                {/* In-Call SOAP Notes (physician only) */}
                {isPhysician && (
                    <div style={{
                        position: 'absolute', top: '16px', right: '24px', width: '320px',
                        backgroundColor: 'rgba(15,23,42,0.95)', borderRadius: '12px',
                        border: '1px solid rgba(255,255,255,0.08)', padding: '16px'
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                            <span style={{ fontSize: '0.82rem', fontWeight: '600', color: '#E0AA3E', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <FileText size={14} /> In-Call Notes
                            </span>
                            <button onClick={handleSaveNotes} style={{
                                padding: '3px 10px', borderRadius: '6px', border: 'none',
                                backgroundColor: 'rgba(34,197,94,0.15)', color: '#22c55e',
                                fontSize: '0.7rem', fontWeight: '600', cursor: 'pointer'
                            }}>Save</button>
                        </div>
                        <textarea value={inCallNotes} onChange={e => setInCallNotes(e.target.value)}
                            placeholder="Type SOAP notes during the consultation..."
                            style={{
                                width: '100%', height: '160px', padding: '10px', borderRadius: '8px',
                                border: '1px solid rgba(255,255,255,0.08)', backgroundColor: 'rgba(0,0,0,0.3)',
                                color: '#e2e8f0', fontSize: '0.82rem', outline: 'none', resize: 'vertical',
                                fontFamily: 'inherit', boxSizing: 'border-box'
                            }} />
                    </div>
                )}

                {/* Controls Bar */}
                <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '16px',
                    padding: '16px', backgroundColor: 'rgba(15,23,42,0.9)',
                    borderTop: '1px solid rgba(255,255,255,0.05)'
                }}>
                    <button onClick={() => setMicOn(!micOn)} style={{
                        width: '48px', height: '48px', borderRadius: '50%', border: 'none',
                        backgroundColor: micOn ? 'rgba(255,255,255,0.1)' : 'rgba(239,68,68,0.2)',
                        color: micOn ? '#fff' : '#ef4444', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>{micOn ? <Mic size={20} /> : <MicOff size={20} />}</button>

                    <button onClick={() => setCamOn(!camOn)} style={{
                        width: '48px', height: '48px', borderRadius: '50%', border: 'none',
                        backgroundColor: camOn ? 'rgba(255,255,255,0.1)' : 'rgba(239,68,68,0.2)',
                        color: camOn ? '#fff' : '#ef4444', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>{camOn ? <Camera size={20} /> : <CameraOff size={20} />}</button>

                    {/* Screen Share Toggle (H1) */}
                    <button onClick={() => setScreenShare(!screenShare)} style={{
                        width: '48px', height: '48px', borderRadius: '50%', border: 'none',
                        backgroundColor: screenShare ? 'rgba(59,130,246,0.3)' : 'rgba(255,255,255,0.1)',
                        color: screenShare ? '#3b82f6' : '#fff', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}><Monitor size={20} /></button>

                    {isPhysician && activeSession.status === 'SCHEDULED' && (
                        <button onClick={handleStart} style={{
                            padding: '12px 28px', borderRadius: '24px', border: 'none',
                            background: 'linear-gradient(135deg, #22c55e, #16a34a)',
                            color: '#fff', fontWeight: '700', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem'
                        }}><Phone size={18} /> Start Call</button>
                    )}

                    {activeSession.status === 'ACTIVE' && (
                        <span style={{ color: '#22c55e', fontWeight: '700', fontSize: '1.1rem', fontVariantNumeric: 'tabular-nums' }}>
                            {formatDuration(callTimer)}
                        </span>
                    )}

                    <button onClick={handleEnd} style={{
                        width: '48px', height: '48px', borderRadius: '50%', border: 'none',
                        background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                        color: '#fff', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}><PhoneOff size={20} /></button>

                    <button onClick={() => setActiveSession(null)} style={{
                        padding: '8px 16px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)',
                        background: 'none', color: '#aaa', fontSize: '0.8rem', cursor: 'pointer'
                    }}>Exit Room</button>
                </div>
            </div>
        );
    }

    // ============================================================================
    // SESSION LIST VIEW
    // ============================================================================
    return (
        <div style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px' }}>
                        {t('telemedicine.title', 'Telemedicine')}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        {t('telemedicine.subtitle', 'Video consultations with your ' + (isPhysician ? 'patients' : 'doctors'))}
                    </p>
                </div>
                {isPhysician && (
                    <button onClick={() => setShowCreate(!showCreate)} style={{
                        display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px',
                        borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000',
                        fontSize: '0.9rem', fontWeight: '600', cursor: 'pointer'
                    }}><Plus size={18} /> New Session</button>
                )}
            </div>

            {/* A1: Stats Bar — physician only */}
            {isPhysician && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '20px' }}>
                    {[
                        { label: 'Total', value: sessions.length, color: '#E0AA3E' },
                        { label: 'Active Now', value: sessions.filter(s => s.status === 'ACTIVE').length, color: '#22c55e' },
                        { label: 'Scheduled', value: sessions.filter(s => s.status === 'SCHEDULED').length, color: '#3b82f6' },
                        { label: 'Completed', value: sessions.filter(s => s.status === 'COMPLETED').length, color: '#64748b' },
                    ].map(stat => (
                        <div key={stat.label} style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: `1px solid ${stat.color}20`, padding: '14px 18px' }}>
                            <div style={{ fontSize: '1.6rem', fontWeight: '800', color: stat.color, lineHeight: 1 }}>{stat.value}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, marginTop: 4, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{stat.label}</div>
                        </div>
                    ))}
                </div>
            )}

            {error && (
                <div style={{ padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px', color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem' }}>
                    {error}<button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button>
                </div>
            )}

            {/* Create Form */}
            {isPhysician && showCreate && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '24px', marginBottom: '20px' }}>
                    <h3 style={{ margin: '0 0 16px', fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-primary)' }}>New Video Session</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Clinic *</label>
                            <select value={form.clinicId} onChange={e => setForm(p => ({ ...p, clinicId: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                <option value="">Select clinic</option>
                                {clinics.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Patient *</label>
                            {/* A3: Typeahead */}
                            <div style={{ position: 'relative' }}>
                                <input
                                    value={form.patientUserId
                                        ? (patients.find(p => p.patientUser?.id === form.patientUserId)?.patientUser?.displayName || patientSearch)
                                        : patientSearch}
                                    onChange={e => { setPatientSearch(e.target.value); setForm(p => ({ ...p, patientUserId: '' })); setPatientDropOpen(true); }}
                                    onFocus={() => setPatientDropOpen(true)}
                                    onBlur={() => setTimeout(() => setPatientDropOpen(false), 150)}
                                    placeholder="Search patient..."
                                    style={{ ...inputStyle }}
                                />
                                {form.patientUserId && <Check size={14} color="#22c55e" style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)' }} />}
                                {patientDropOpen && (
                                    <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50, backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8, maxHeight: 180, overflowY: 'auto', boxShadow: '0 4px 16px rgba(0,0,0,0.2)' }}>
                                        {patients.filter(p => !patientSearch || (p.patientUser?.displayName || '').toLowerCase().includes(patientSearch.toLowerCase())).map(p => (
                                            <div key={p.patientUser?.id} onMouseDown={() => { setForm(prev => ({ ...prev, patientUserId: p.patientUser?.id })); setPatientSearch(''); setPatientDropOpen(false); }} style={{ padding: '9px 12px', cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text-primary)' }}
                                                onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.08)'}
                                                onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
                                                {p.patientUser?.displayName}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                    {/* Link to Appointment (H1) */}
                    <div style={{ marginBottom: '12px' }}>
                        <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Link to Appointment (optional)</label>
                        <select value={form.appointmentId} onChange={e => setForm(p => ({ ...p, appointmentId: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                            <option value="">No linked appointment</option>
                            {appointments.filter(a => !form.patientUserId || a.patientUserId === form.patientUserId).map(a => (
                                <option key={a.id} value={a.id}>
                                    {new Date(a.appointmentDate).toLocaleDateString()} {a.startTime} — {a.patientUser?.displayName || a.reason || 'Appointment'}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                        <button onClick={() => setShowCreate(false)} style={{ padding: '10px 20px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                        <button onClick={handleCreate} style={{ padding: '10px 20px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}><Video size={16} /> Create</button>
                    </div>
                </div>
            )}

            {/* Waiting Room (H4) */}
            <WaitingRoom isPhysician={isPhysician} onAdmit={handleJoin} sessions={sessions} />

            {/* B2: Next session countdown */}
            {nextSession && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderRadius: 10, backgroundColor: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.2)', marginBottom: 12 }}>
                    <Clock size={15} color="#3b82f6" />
                    <span style={{ fontSize: '0.82rem', color: '#3b82f6', fontWeight: 600 }}>
                        Next session with <strong>{nextSession.name}</strong> in {nextSession.minutes} min
                    </span>
                </div>
            )}

            {/* B1: Status filter tabs + B3: Search */}
            {isPhysician && (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                        {['all', 'scheduled', 'active', 'completed', 'cancelled'].map(tab => (
                            <button key={tab} onClick={() => setStatusTab(tab)} style={{ padding: '5px 14px', borderRadius: 20, border: statusTab === tab ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer', backgroundColor: statusTab === tab ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)', color: statusTab === tab ? '#E0AA3E' : 'var(--text-muted)', textTransform: 'capitalize' }}>{tab}</button>
                        ))}
                    </div>
                    <div style={{ marginLeft: 'auto', position: 'relative' }}>
                        <input value={sessionSearch} onChange={e => setSessionSearch(e.target.value)} placeholder="Search patient or clinic..." style={{ padding: '6px 12px 6px 30px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none', width: 200 }} />
                        <Wifi size={13} color="var(--text-dim)" style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)' }} />
                        {sessionSearch && <button onClick={() => setSessionSearch('')} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', fontSize: '1rem', lineHeight: 1 }}>×</button>}
                    </div>
                </div>
            )}

            {/* Empty State */}
            {filteredSessions.length === 0 && (
                <div style={{ textAlign: 'center', padding: '4rem 2rem', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
                    <Video size={48} color="var(--text-dim)" style={{ marginBottom: '16px' }} />
                    <h3 style={{ color: 'var(--text-primary)', margin: '0 0 8px' }}>{sessionSearch ? 'No sessions match your search' : 'No sessions yet'}</h3>
                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>{sessionSearch ? 'Try a different patient or clinic name' : isPhysician ? 'Create a video consultation session' : 'Your doctor will schedule video consultations here'}</p>
                </div>
            )}

            {/* Session Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {filteredSessions.map(s => {
                    const sc = STATUS_COLORS[s.status] || STATUS_COLORS.SCHEDULED;
                    const duration = s.duration ? `${Math.floor(s.duration / 60)}m ${s.duration % 60}s` : null;
                    return (
                        <React.Fragment key={s.id}>
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: '14px', padding: '14px 16px',
                            backgroundColor: 'var(--bg-surface)', borderRadius: '10px',
                            border: '1px solid var(--border)', transition: 'border-color 150ms ease'
                        }}>
                            <div style={{
                                width: '42px', height: '42px', borderRadius: '12px',
                                background: `linear-gradient(135deg, ${sc.text}18, ${sc.text}06)`,
                                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                            }}>
                                <Video size={20} color={sc.text} />
                            </div>
                            <div style={{ flex: 1 }}>
                                <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                    {isPhysician
                                        ? <><User size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />{s.patientName || 'Patient'}</>
                                        : <>Dr. {s.physician?.user?.displayName}</>}
                                </div>
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                                    <Building2 size={12} style={{ verticalAlign: 'middle' }} />{s.clinic?.name}
                                    {/* A2: Scheduled call time + C1: Patient scheduled time */}
                                    <span style={{ color: isSoon(s) ? '#f59e0b' : (s.status === 'SCHEDULED' && !isPhysician ? '#3b82f6' : 'var(--text-muted)'), fontWeight: (isSoon(s) || (s.status === 'SCHEDULED' && !isPhysician)) ? 700 : 400 }}>
                                        · {formatCallTime(s)}
                                        {isSoon(s) && ' · Soon'}
                                    </span>
                                    {duration && <span>· {duration}</span>}
                                </div>
                            </div>
                            <span style={{
                                padding: '3px 10px', borderRadius: '12px', fontSize: '0.7rem', fontWeight: '700',
                                backgroundColor: sc.bg, border: `1px solid ${sc.border}`, color: sc.text
                            }}>{s.status}</span>

                            {/* C2: Patient joins via device check; physician joins directly */}
                            {(s.status === 'SCHEDULED' || s.status === 'ACTIVE') && (
                                <button
                                    onClick={() => isPhysician ? handleJoin(s.id) : setDeviceCheckSession(s)}
                                    style={{ padding: '6px 14px', borderRadius: '8px', border: 'none', background: 'linear-gradient(135deg, #22c55e, #16a34a)', color: '#fff', fontWeight: '600', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                                ><Phone size={14} /> Join</button>
                            )}
                            {/* C3: Patient sees summary; physician sees Detail */}
                            {s.status === 'COMPLETED' && (
                                <button onClick={() => handleViewDetail(s.id)} style={{ padding: '6px 14px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                    <History size={14} /> {isPhysician ? 'Detail' : 'Summary'}
                                </button>
                            )}
                            {/* T5: Cancel for physician or patient */}
                            {s.status === 'SCHEDULED' && (
                                <button onClick={() => setCancelTarget(s)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }} title="Cancel session"><X size={16} /></button>
                            )}
                        </div>

                        {/* Session Detail Panel (H1) */}
                        {showDetail === s.id && detailData && (
                            <div style={{
                                padding: '16px 20px', backgroundColor: 'var(--bg-surface)',
                                borderRadius: '0 0 10px 10px', borderTop: '1px solid var(--border)',
                                margin: '-8px 0 0', border: '1px solid var(--border)', borderTopColor: 'transparent'
                            }}>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px', marginBottom: '12px' }}>
                                    <div>
                                        <div style={{ fontSize: '0.7rem', fontWeight: '600', color: 'var(--text-dim)', marginBottom: '2px' }}>Duration</div>
                                        <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                            {detailData.duration ? `${Math.floor(detailData.duration / 60)}m ${detailData.duration % 60}s` : '—'}
                                        </div>
                                    </div>
                                    <div>
                                        <div style={{ fontSize: '0.7rem', fontWeight: '600', color: 'var(--text-dim)', marginBottom: '2px' }}>Patient</div>
                                        <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>{detailData.patientName}</div>
                                    </div>
                                    <div>
                                        <div style={{ fontSize: '0.7rem', fontWeight: '600', color: 'var(--text-dim)', marginBottom: '2px' }}>Date</div>
                                        <div style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>{new Date(detailData.createdAt).toLocaleDateString()}</div>
                                    </div>
                                </div>
                                {detailData.notes && (
                                    <div style={{ marginBottom: '10px' }}>
                                        <div style={{ fontSize: '0.72rem', fontWeight: '600', color: '#E0AA3E', marginBottom: '4px' }}>SOAP Notes</div>
                                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', whiteSpace: 'pre-wrap', padding: '8px 10px', borderRadius: '6px', backgroundColor: 'rgba(224,170,62,0.04)', border: '1px solid rgba(224,170,62,0.1)' }}>
                                            {detailData.notes}
                                        </div>
                                    </div>
                                )}
                                {detailData.summary && (
                                    <div style={{ marginBottom: '10px' }}>
                                        <div style={{ fontSize: '0.72rem', fontWeight: '600', color: '#3b82f6', marginBottom: '4px' }}>Summary</div>
                                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{detailData.summary}</div>
                                    </div>
                                )}
                                {detailData.linkedAppointment && (
                                    <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <ExternalLink size={12} /> Linked: {new Date(detailData.linkedAppointment.appointmentDate).toLocaleDateString()} {detailData.linkedAppointment.startTime}
                                        {detailData.linkedAppointment.reason && ` — ${detailData.linkedAppointment.reason}`}
                                    </div>
                                )}
                            </div>
                        )}
                    </React.Fragment>
                    );
                })}
            </div>

            {/* C2: Device Check Modal (patient only) */}
            {deviceCheckSession && (
                <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
                    <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: 20, padding: 32, width: 400, border: '1px solid var(--border)' }}>
                        <h3 style={{ margin: '0 0 4px', color: 'var(--text-primary)', fontSize: '1.1rem' }}>Ready to join?</h3>
                        <p style={{ margin: '0 0 20px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                            Session with Dr. {deviceCheckSession.physician?.user?.displayName} · {deviceCheckSession.clinic?.name}
                        </p>
                        <div style={{ display: 'flex', gap: 12, marginBottom: 24 }}>
                            <button onClick={() => setDeviceMic(!deviceMic)} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1px solid ${deviceMic ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`, backgroundColor: deviceMic ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)', color: deviceMic ? '#22c55e' : '#ef4444', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                                {deviceMic ? <Mic size={22} /> : <MicOff size={22} />}
                                {deviceMic ? 'Mic On' : 'Mic Off'}
                            </button>
                            <button onClick={() => setDeviceCam(!deviceCam)} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1px solid ${deviceCam ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`, backgroundColor: deviceCam ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)', color: deviceCam ? '#22c55e' : '#ef4444', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                                {deviceCam ? <Camera size={22} /> : <CameraOff size={22} />}
                                {deviceCam ? 'Camera On' : 'Camera Off'}
                            </button>
                        </div>
                        <div style={{ display: 'flex', gap: 10 }}>
                            <button onClick={() => setDeviceCheckSession(null)} style={{ flex: 1, padding: '10px', borderRadius: 10, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
                            <button onClick={() => { setDeviceCheckSession(null); setMicOn(deviceMic); setCamOn(deviceCam); handleJoin(deviceCheckSession.id); }} style={{ flex: 2, padding: '10px', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg, #22c55e, #16a34a)', color: '#fff', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                                <Phone size={15} /> Join Now
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* A4: Cancel Modal */}
            {cancelTarget && (
                <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
                    <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: 16, padding: 28, width: 400, border: '1px solid var(--border)' }}>
                        <h3 style={{ margin: '0 0 6px', color: 'var(--text-primary)', fontSize: '1.05rem' }}>Cancel Session</h3>
                        <p style={{ margin: '0 0 16px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>Session with <strong>{cancelTarget.patientName}</strong> will be cancelled.</p>
                        <input value={cancelReason} onChange={e => setCancelReason(e.target.value)} placeholder="Reason (optional)" style={{ ...inputStyle, marginBottom: 16 }} />
                        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                            <button onClick={() => { setCancelTarget(null); setCancelReason(''); }} style={{ padding: '9px 20px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: 600, cursor: 'pointer' }}>Keep Session</button>
                            <button onClick={handleCancelConfirm} style={{ padding: '9px 20px', borderRadius: 8, border: 'none', backgroundColor: '#ef4444', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Cancel Session</button>
                        </div>
                    </div>
                </div>
            )}

            {/* A5: Post-call Start Documentation overlay */}
            {postCallPatient && (
                <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
                    <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: 20, padding: 36, width: 420, border: '1px solid var(--border)', textAlign: 'center' }}>
                        <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'linear-gradient(135deg,rgba(34,197,94,0.15),rgba(34,197,94,0.05))', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                            <Check size={26} color="#22c55e" />
                        </div>
                        <h3 style={{ margin: '0 0 6px', color: 'var(--text-primary)', fontSize: '1.15rem' }}>Session Ended</h3>
                        <p style={{ margin: '0 0 24px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>Call with <strong>{postCallPatient}</strong> is complete. Document the visit now?</p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <button onClick={() => { setPostCallPatient(null); navigate(`/visits?patient=${encodeURIComponent(postCallPatient)}`); }} style={{ padding: '12px', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg,#E0AA3E,#c8932a)', color: '#000', fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer' }}>Start Visit Documentation</button>
                            <button onClick={() => setPostCallPatient(null)} style={{ padding: '10px', borderRadius: 10, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontWeight: 600, cursor: 'pointer' }}>Return to Sessions</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default TelemedicinePage;
