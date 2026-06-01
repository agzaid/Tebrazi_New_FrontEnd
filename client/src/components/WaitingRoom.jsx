import React, { useState, useEffect } from 'react';
import { Users, Clock, ChevronRight, UserCheck, LogOut, Wifi, WifiOff } from 'lucide-react';
import api from '../services/api';

const WaitingRoom = ({ isPhysician, onAdmit, sessions = [] }) => {
    const [queue, setQueue] = useState([]);
    const [loading, setLoading] = useState(true);
    const [checkedInSessions, setCheckedInSessions] = useState(new Set());

    // Physician: fetch queue
    useEffect(() => {
        if (!isPhysician) return;
        const fetchQueue = async () => {
            try {
                const res = await api.get('/telemedicine/queue');
                setQueue(res.data || []);
            } catch { }
            finally { setLoading(false); }
        };
        fetchQueue();
        const interval = setInterval(fetchQueue, 15000);
        return () => clearInterval(interval);
    }, [isPhysician]);

    // Patient: check-in handler
    const handleCheckIn = async (sessionId) => {
        try {
            await api.put(`/telemedicine/${sessionId}/check-in`);
            setCheckedInSessions(prev => new Set([...prev, sessionId]));
        } catch { }
    };

    // Patient: find their scheduled sessions
    const patientScheduled = sessions.filter(s => s.status === 'SCHEDULED');
    const hasCheckedIn = patientScheduled.some(s => checkedInSessions.has(s.id));

    // ===================== PHYSICIAN VIEW =====================
    if (isPhysician) {
        return (
            <div style={{
                backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                border: '1px solid var(--border)', marginBottom: '20px', overflow: 'hidden'
            }}>
                <div style={{
                    padding: '14px 20px', borderBottom: '1px solid var(--border)',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    background: 'linear-gradient(135deg, rgba(59,130,246,0.06), rgba(59,130,246,0.02))'
                }}>
                    <h3 style={{
                        margin: 0, fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)',
                        display: 'flex', alignItems: 'center', gap: '8px'
                    }}>
                        <Users size={16} color="#3b82f6" /> Waiting Room
                    </h3>
                    {queue.length > 0 && (
                        <span style={{
                            fontSize: '0.7rem', fontWeight: '700', padding: '3px 9px',
                            borderRadius: '10px', backgroundColor: 'rgba(59,130,246,0.12)', color: '#3b82f6'
                        }}>{queue.length} waiting</span>
                    )}
                </div>

                <div style={{ padding: '8px' }}>
                    {loading ? (
                        <div style={{ textAlign: 'center', padding: '16px', color: 'var(--text-dim)', fontSize: '0.82rem' }}>Loading queue...</div>
                    ) : queue.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-dim)' }}>
                            <Users size={24} style={{ marginBottom: '6px', opacity: 0.3 }} />
                            <div style={{ fontSize: '0.82rem' }}>No patients waiting</div>
                        </div>
                    ) : (
                        <div style={{ display: 'grid', gap: '4px' }}>
                            {queue.map((item, idx) => (
                                <div key={item.id} style={{
                                    display: 'flex', alignItems: 'center', gap: '12px',
                                    padding: '10px 12px', borderRadius: '8px',
                                    backgroundColor: idx === 0 ? 'rgba(34,197,94,0.04)' : 'transparent',
                                    border: idx === 0 ? '1px solid rgba(34,197,94,0.15)' : '1px solid transparent'
                                }}>
                                    {/* Position */}
                                    <div style={{
                                        width: '24px', height: '24px', borderRadius: '50%',
                                        backgroundColor: idx === 0 ? 'rgba(34,197,94,0.12)' : 'rgba(100,116,139,0.1)',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        fontSize: '0.72rem', fontWeight: '700',
                                        color: idx === 0 ? '#22c55e' : 'var(--text-dim)'
                                    }}>{idx + 1}</div>

                                    {/* Patient info */}
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                            {item.patientName || 'Patient'}
                                        </div>
                                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            <Clock size={10} /> Waiting {item.waitMinutes || 0}m
                                            {item.clinic?.name && <span>· {item.clinic.name}</span>}
                                        </div>
                                    </div>

                                    {/* Admit button */}
                                    <button onClick={() => onAdmit(item.id)} style={{
                                        padding: '5px 12px', borderRadius: '6px', border: 'none',
                                        backgroundColor: idx === 0 ? 'rgba(34,197,94,0.15)' : 'rgba(59,130,246,0.1)',
                                        color: idx === 0 ? '#22c55e' : '#3b82f6',
                                        fontSize: '0.75rem', fontWeight: '600', cursor: 'pointer',
                                        display: 'flex', alignItems: 'center', gap: '4px'
                                    }}>
                                        Admit <ChevronRight size={12} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        );
    }

    // ===================== PATIENT VIEW =====================
    if (patientScheduled.length === 0) return null;

    return (
        <div style={{
            backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
            border: '1px solid var(--border)', marginBottom: '20px', overflow: 'hidden'
        }}>
            <div style={{
                padding: '14px 20px', borderBottom: '1px solid var(--border)',
                background: 'linear-gradient(135deg, rgba(34,197,94,0.06), rgba(34,197,94,0.02))'
            }}>
                <h3 style={{
                    margin: 0, fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)',
                    display: 'flex', alignItems: 'center', gap: '8px'
                }}>
                    <UserCheck size={16} color="#22c55e" /> Waiting Room
                </h3>
            </div>

            <div style={{ padding: '16px 20px' }}>
                {hasCheckedIn ? (
                    <div style={{ textAlign: 'center', padding: '20px 0' }}>
                        {/* Pulsing waiting animation */}
                        <div style={{ position: 'relative', width: '60px', height: '60px', margin: '0 auto 16px' }}>
                            <div style={{
                                width: '60px', height: '60px', borderRadius: '50%',
                                backgroundColor: 'rgba(34,197,94,0.12)',
                                display: 'flex', alignItems: 'center', justifyContent: 'center'
                            }}>
                                <Wifi size={24} color="#22c55e" />
                            </div>
                            <div style={{
                                position: 'absolute', top: '-4px', left: '-4px',
                                width: '68px', height: '68px', borderRadius: '50%',
                                border: '2px solid rgba(34,197,94,0.3)',
                                animation: 'waitPulse 2s ease-in-out infinite'
                            }} />
                        </div>
                        <div style={{ fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)', marginBottom: '4px' }}>
                            Waiting for your doctor...
                        </div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                            You'll be admitted shortly. Please stay on this page.
                        </div>
                        <div style={{
                            marginTop: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px',
                            padding: '4px 12px', borderRadius: '8px',
                            backgroundColor: 'rgba(34,197,94,0.08)', fontSize: '0.75rem', color: '#22c55e', fontWeight: '600'
                        }}>
                            <div style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#22c55e' }} />
                            Connection Ready
                        </div>
                    </div>
                ) : (
                    <div style={{ display: 'grid', gap: '8px' }}>
                        {patientScheduled.map(s => (
                            <div key={s.id} style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)'
                            }}>
                                <div>
                                    <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                        Dr. {s.physician?.user?.displayName}
                                    </div>
                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{s.clinic?.name}</div>
                                </div>
                                <button onClick={() => handleCheckIn(s.id)} style={{
                                    padding: '7px 16px', borderRadius: '8px', border: 'none',
                                    background: 'linear-gradient(135deg, #22c55e, #16a34a)',
                                    color: '#fff', fontWeight: '600', fontSize: '0.82rem', cursor: 'pointer',
                                    display: 'flex', alignItems: 'center', gap: '6px'
                                }}>
                                    <UserCheck size={14} /> Check In
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <style>{`
                @keyframes waitPulse {
                    0%, 100% { transform: scale(1); opacity: 0.6; }
                    50% { transform: scale(1.3); opacity: 0; }
                }
            `}</style>
        </div>
    );
};

export default WaitingRoom;
