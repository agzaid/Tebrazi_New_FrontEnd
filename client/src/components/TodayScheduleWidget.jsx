import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Clock, User, ChevronRight, Building2 } from 'lucide-react';
import api from '../services/api';

const STATUS_DOT = {
    PENDING: '#f59e0b',
    CONFIRMED: '#3b82f6',
};

/**
 * TodayScheduleWidget — Dashboard sidebar showing today's appointments
 * Self-contained: fetches its own data from GET /api/appointments/today
 * Auto-refreshes every 60s
 */
const TodayScheduleWidget = () => {
    const navigate = useNavigate();
    const [appointments, setAppointments] = useState([]);
    const [loading, setLoading] = useState(true);

    const fetchToday = async () => {
        try {
            const res = await api.get('/appointments/today');
            setAppointments(res.data || []);
        } catch { /* silently fail — widget is non-critical */ }
        finally { setLoading(false); }
    };

    useEffect(() => {
        fetchToday();
        const interval = setInterval(fetchToday, 60000);
        return () => clearInterval(interval);
    }, []);

    // Find next upcoming appointment
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const nextIdx = appointments.findIndex(a => {
        const [h, m] = (a.startTime || '00:00').split(':').map(Number);
        return h * 60 + m > currentMinutes;
    });

    const todayStr = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

    return (
        <div style={{
            backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
            border: '1px solid var(--border)', overflow: 'hidden'
        }}>
            {/* Header */}
            <div style={{
                padding: '16px 20px', borderBottom: '1px solid var(--border)',
                background: 'linear-gradient(135deg, rgba(224,170,62,0.06), rgba(224,170,62,0.02))'
            }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{
                        margin: 0, fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)',
                        display: 'flex', alignItems: 'center', gap: '8px'
                    }}>
                        <Calendar size={16} color="#E0AA3E" /> Today's Schedule
                    </h3>
                    {appointments.length > 0 && (
                        <span style={{
                            fontSize: '0.7rem', fontWeight: '700', padding: '3px 9px',
                            borderRadius: '10px', backgroundColor: 'rgba(224,170,62,0.12)', color: '#E0AA3E'
                        }}>{appointments.length}</span>
                    )}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>{todayStr}</div>
            </div>

            {/* Appointment List */}
            <div style={{ padding: '8px', maxHeight: '320px', overflowY: 'auto' }}>
                {loading ? (
                    <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-dim)', fontSize: '0.82rem' }}>
                        Loading...
                    </div>
                ) : appointments.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--text-dim)' }}>
                        <Calendar size={28} style={{ marginBottom: '6px', opacity: 0.3 }} />
                        <div style={{ fontSize: '0.85rem' }}>No appointments today</div>
                        <div style={{ fontSize: '0.72rem', marginTop: '4px' }}>Enjoy your free day!</div>
                    </div>
                ) : (
                    <div style={{ display: 'grid', gap: '4px' }}>
                        {appointments.map((appt, idx) => {
                            const isNext = idx === nextIdx;
                            const dotColor = STATUS_DOT[appt.status] || '#64748b';
                            const isWalkIn = appt.notes === 'WALK_IN';

                            // Calculate "in X min" for next appointment
                            let minutesAway = null;
                            if (isNext) {
                                const [h, m] = appt.startTime.split(':').map(Number);
                                minutesAway = (h * 60 + m) - currentMinutes;
                            }

                            return (
                                <div key={appt.id} style={{
                                    display: 'flex', alignItems: 'center', gap: '10px',
                                    padding: '10px 12px', borderRadius: '8px',
                                    backgroundColor: isNext ? 'rgba(224,170,62,0.06)' : 'transparent',
                                    border: isNext ? '1px solid rgba(224,170,62,0.2)' : '1px solid transparent',
                                    transition: 'background-color 150ms ease'
                                }}
                                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = isNext ? 'rgba(224,170,62,0.1)' : 'rgba(255,255,255,0.03)'}
                                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = isNext ? 'rgba(224,170,62,0.06)' : 'transparent'}
                                >
                                    {/* Status dot with pulse for next */}
                                    <div style={{ position: 'relative', flexShrink: 0 }}>
                                        <div style={{
                                            width: '8px', height: '8px', borderRadius: '50%',
                                            backgroundColor: dotColor
                                        }} />
                                        {isNext && (
                                            <div style={{
                                                position: 'absolute', top: '-3px', left: '-3px',
                                                width: '14px', height: '14px', borderRadius: '50%',
                                                border: `2px solid ${dotColor}`,
                                                animation: 'widget-pulse 1.5s ease-in-out infinite',
                                                opacity: 0.5
                                            }} />
                                        )}
                                    </div>

                                    {/* Time */}
                                    <div style={{ minWidth: '50px', flexShrink: 0 }}>
                                        <div style={{ fontSize: '0.82rem', fontWeight: '700', color: isNext ? '#E0AA3E' : 'var(--text-primary)' }}>
                                            {appt.startTime}
                                        </div>
                                        {isNext && minutesAway > 0 && (
                                            <div style={{
                                                fontSize: '0.6rem', fontWeight: '600', color: '#E0AA3E',
                                                marginTop: '1px'
                                            }}>
                                                in {minutesAway}m
                                            </div>
                                        )}
                                    </div>

                                    {/* Details */}
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{
                                            fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-primary)',
                                            display: 'flex', alignItems: 'center', gap: '4px'
                                        }}>
                                            <User size={11} style={{ flexShrink: 0 }} />
                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                {appt.patientUser?.displayName || 'Patient'}
                                            </span>
                                            {isWalkIn && (
                                                <span style={{
                                                    fontSize: '0.55rem', padding: '1px 5px', borderRadius: '4px',
                                                    backgroundColor: 'rgba(168,85,247,0.12)', color: '#a855f7', flexShrink: 0
                                                }}>Walk-in</span>
                                            )}
                                        </div>
                                        {appt.clinic?.name && (
                                            <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginTop: '1px' }}>
                                                {appt.clinic.name}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Footer */}
            <button onClick={() => navigate('/appointments')} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px',
                width: '100%', padding: '10px', borderTop: '1px solid var(--border)',
                border: 'none', borderTop: '1px solid var(--border)',
                backgroundColor: 'transparent', color: '#E0AA3E',
                fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer',
                transition: 'background-color 150ms ease'
            }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.04)'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
            >
                View All Appointments <ChevronRight size={14} />
            </button>

            <style>{`
                @keyframes widget-pulse {
                    0%, 100% { transform: scale(1); opacity: 0.5; }
                    50% { transform: scale(1.4); opacity: 0; }
                }
            `}</style>
        </div>
    );
};

export default TodayScheduleWidget;
