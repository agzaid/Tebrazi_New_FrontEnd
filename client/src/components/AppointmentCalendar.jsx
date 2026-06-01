import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Clock, User, Building2, AlertCircle, Repeat, ClipboardList } from 'lucide-react';

const STATUS_COLORS = {
    PENDING: { bg: 'rgba(245,158,11,0.15)', border: '#f59e0b', text: '#f59e0b' },
    CONFIRMED: { bg: 'rgba(59,130,246,0.15)', border: '#3b82f6', text: '#3b82f6' },
    COMPLETED: { bg: 'rgba(34,197,94,0.15)', border: '#22c55e', text: '#22c55e' },
    CANCELLED: { bg: 'rgba(239,68,68,0.1)', border: '#ef4444', text: '#ef4444' },
    NO_SHOW: { bg: 'rgba(100,116,139,0.1)', border: '#64748b', text: '#64748b' },
};

const HOURS = Array.from({ length: 13 }, (_, i) => i + 8); // 8AM – 8PM
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const getWeekDates = (date) => {
    const d = new Date(date);
    const day = d.getDay();
    const start = new Date(d);
    start.setDate(d.getDate() - day);
    return Array.from({ length: 7 }, (_, i) => {
        const wd = new Date(start);
        wd.setDate(start.getDate() + i);
        return wd;
    });
};

const isSameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const parseTime = (t) => { const [h, m] = (t || '08:00').split(':').map(Number); return h + m / 60; };

const AppointmentCalendar = ({
    appointments = [], isPhysician, onConfirm, onComplete, onCancel, onNoShow,
    selectedDate, onDateChange,
    // A1: callback to open the detail drawer
    onApptClick,
    // A2: callback to start visit
    onStartVisit,
}) => {
    const [hoveredAppt, setHoveredAppt] = useState(null);
    const today = new Date();
    const weekDates = useMemo(() => getWeekDates(selectedDate || today), [selectedDate]);

    const weekLabel = `${weekDates[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${weekDates[6].toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;

    const navigateWeek = (dir) => {
        const next = new Date(selectedDate || today);
        next.setDate(next.getDate() + dir * 7);
        onDateChange(next);
    };

    const goToday = () => onDateChange(new Date());

    // Group appointments by day index
    const apptsByDay = useMemo(() => {
        const map = {};
        for (let i = 0; i < 7; i++) map[i] = [];
        appointments.forEach(appt => {
            const apptDate = new Date(appt.appointmentDate);
            const idx = weekDates.findIndex(wd => isSameDay(wd, apptDate));
            if (idx >= 0) map[idx].push(appt);
        });
        return map;
    }, [appointments, weekDates]);

    // Current time indicator
    const nowHour = today.getHours() + today.getMinutes() / 60;
    const showNowLine = nowHour >= 8 && nowHour <= 20 && weekDates.some(d => isSameDay(d, today));
    const nowDayIdx = weekDates.findIndex(d => isSameDay(d, today));

    return (
        <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', overflow: 'hidden' }}>
            {/* Calendar Header */}
            <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '14px 20px', borderBottom: '1px solid var(--border)'
            }}>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                    {weekLabel}
                </h3>
                <div style={{ display: 'flex', gap: '6px' }}>
                    <button onClick={() => navigateWeek(-1)} style={navBtnStyle}><ChevronLeft size={16} /></button>
                    <button onClick={goToday} style={{ ...navBtnStyle, padding: '5px 12px', fontSize: '0.75rem', fontWeight: '600' }}>Today</button>
                    <button onClick={() => navigateWeek(1)} style={navBtnStyle}><ChevronRight size={16} /></button>
                </div>
            </div>

            {/* Day Headers */}
            <div style={{ display: 'grid', gridTemplateColumns: '56px repeat(7, 1fr)', borderBottom: '1px solid var(--border)' }}>
                <div style={{ padding: '8px', borderRight: '1px solid var(--border)' }} />
                {weekDates.map((d, i) => {
                    const isToday = isSameDay(d, today);
                    return (
                        <div key={i} style={{
                            padding: '8px 4px', textAlign: 'center',
                            borderRight: i < 6 ? '1px solid var(--border)' : 'none',
                            backgroundColor: isToday ? 'rgba(224,170,62,0.06)' : 'transparent'
                        }}>
                            <div style={{ fontSize: '0.68rem', fontWeight: '600', color: 'var(--text-dim)', textTransform: 'uppercase' }}>
                                {DAYS_SHORT[i]}
                            </div>
                            <div style={{
                                fontSize: '1.05rem', fontWeight: isToday ? '800' : '600',
                                color: isToday ? '#E0AA3E' : 'var(--text-primary)',
                                width: '28px', height: '28px', borderRadius: '50%', margin: '2px auto 0',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                backgroundColor: isToday ? 'rgba(224,170,62,0.12)' : 'transparent'
                            }}>
                                {d.getDate()}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Time Grid */}
            <div style={{ position: 'relative', maxHeight: '520px', overflowY: 'auto' }}>
                {HOURS.map(hour => (
                    <div key={hour} style={{
                        display: 'grid', gridTemplateColumns: '56px repeat(7, 1fr)',
                        minHeight: '48px', borderBottom: '1px solid var(--border)'
                    }}>
                        {/* Time label */}
                        <div style={{
                            padding: '4px 6px', fontSize: '0.68rem', fontWeight: '600',
                            color: 'var(--text-dim)', borderRight: '1px solid var(--border)', textAlign: 'right'
                        }}>
                            {hour > 12 ? `${hour - 12}PM` : hour === 12 ? '12PM' : `${hour}AM`}
                        </div>

                        {/* Day cells */}
                        {weekDates.map((_, dayIdx) => {
                            const dayAppts = (apptsByDay[dayIdx] || []).filter(a => {
                                const t = parseTime(a.startTime);
                                return Math.floor(t) === hour;
                            });

                            return (
                                <div key={dayIdx} style={{
                                    position: 'relative', borderRight: dayIdx < 6 ? '1px solid var(--border)' : 'none',
                                    padding: '2px', minHeight: '48px',
                                    backgroundColor: isSameDay(weekDates[dayIdx], today) ? 'rgba(224,170,62,0.02)' : 'transparent'
                                }}>
                                    {dayAppts.map(appt => {
                                        const sc = STATUS_COLORS[appt.status] || STATUS_COLORS.PENDING;
                                        const isWalkIn = appt.notes === 'WALK_IN';
                                        const isRecurring = !!appt.recurringGroupId;
                                        const patientName = isPhysician
                                            ? (appt.patientUser?.displayName || appt.clinicPatient?.name || 'Patient')
                                            : `Dr. ${appt.physician?.user?.displayName || ''}`;

                                        return (
                                            <div key={appt.id}
                                                onMouseEnter={() => setHoveredAppt(appt.id)}
                                                onMouseLeave={() => setHoveredAppt(null)}
                                                // A1: click opens drawer
                                                onClick={() => onApptClick && onApptClick(appt)}
                                                style={{
                                                    padding: '4px 6px', borderRadius: '6px', marginBottom: '2px',
                                                    backgroundColor: sc.bg, borderLeft: `3px solid ${sc.border}`,
                                                    fontSize: '0.7rem', cursor: 'pointer', position: 'relative',
                                                    transition: 'transform 100ms ease, box-shadow 100ms ease',
                                                    transform: hoveredAppt === appt.id ? 'scale(1.02)' : 'scale(1)',
                                                    boxShadow: hoveredAppt === appt.id ? `0 2px 10px ${sc.border}22` : 'none',
                                                }}
                                            >
                                                <div style={{ fontWeight: '700', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                                    {patientName}
                                                    {isWalkIn && <span style={{ fontSize: '0.55rem', padding: '0px 4px', borderRadius: '4px', backgroundColor: 'rgba(168,85,247,0.15)', color: '#a855f7' }}>Walk-in</span>}
                                                    {isRecurring && <Repeat size={9} color="#3b82f6" />}
                                                </div>
                                                <div style={{ color: 'var(--text-muted)', fontSize: '0.62rem' }}>
                                                    {appt.startTime}{appt.endTime !== appt.startTime ? `–${appt.endTime}` : ''}
                                                </div>

                                                {/* Hover popover — stop propagation so it doesn't open drawer */}
                                                {hoveredAppt === appt.id && (
                                                    <div
                                                        onClick={e => e.stopPropagation()}
                                                        style={{
                                                            position: 'absolute', top: '100%', left: 0, zIndex: 30,
                                                            backgroundColor: 'var(--bg-surface)', borderRadius: '8px',
                                                            border: '1px solid var(--border)', padding: '10px 12px',
                                                            boxShadow: '0 6px 20px rgba(0,0,0,0.3)', minWidth: '190px',
                                                            fontSize: '0.78rem'
                                                        }}
                                                    >
                                                        <div style={{ fontWeight: '600', marginBottom: '4px', color: 'var(--text-primary)' }}>{patientName}</div>
                                                        <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem', marginBottom: '2px' }}>
                                                            <Clock size={10} style={{ verticalAlign: 'middle' }} /> {appt.startTime} – {appt.endTime}
                                                        </div>
                                                        {appt.clinic?.name && <div style={{ color: 'var(--text-dim)', fontSize: '0.72rem', marginBottom: '2px' }}><Building2 size={10} style={{ verticalAlign: 'middle' }} /> {appt.clinic.name}</div>}
                                                        {appt.reason && <div style={{ color: 'var(--text-dim)', fontSize: '0.72rem', marginBottom: '6px' }}>{appt.reason}</div>}
                                                        <span style={{ fontSize: '0.65rem', fontWeight: '700', padding: '2px 7px', borderRadius: '8px', backgroundColor: sc.bg, color: sc.text }}>{appt.status.replace('_', ' ')}</span>

                                                        {isPhysician && (
                                                            <div style={{ display: 'flex', gap: '4px', marginTop: '8px', flexWrap: 'wrap' }}>
                                                                {/* A2: Start Visit in popover */}
                                                                {appt.status === 'CONFIRMED' && onStartVisit && (
                                                                    <button onClick={() => onStartVisit(appt)} style={popBtnStyle('#22c55e')}>
                                                                        <ClipboardList size={10} style={{ verticalAlign: 'middle', marginRight: 2 }} />Start Visit
                                                                    </button>
                                                                )}
                                                                {appt.status === 'PENDING' && <button onClick={() => onConfirm(appt.id)} style={popBtnStyle('#3b82f6')}>Confirm</button>}
                                                                {appt.status === 'CONFIRMED' && <button onClick={() => onComplete(appt.id)} style={popBtnStyle('#E0AA3E')}>Complete</button>}
                                                                {appt.status === 'CONFIRMED' && <button onClick={() => onNoShow(appt.id)} style={popBtnStyle('#64748b')}>No Show</button>}
                                                                {['PENDING', 'CONFIRMED'].includes(appt.status) && <button onClick={() => onCancel(appt.id)} style={popBtnStyle('#ef4444')}>Cancel</button>}
                                                                <button onClick={() => onApptClick && onApptClick(appt)} style={popBtnStyle('var(--text-muted)')}>Details →</button>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            );
                        })}
                    </div>
                ))}

                {/* Current time indicator */}
                {showNowLine && nowDayIdx >= 0 && (
                    <div style={{
                        position: 'absolute',
                        top: `${((nowHour - 8) / 13) * 100}%`,
                        left: `${(56 + (nowDayIdx * ((100 - 56 / window.innerWidth * 100) / 7)))}px`,
                        right: 0, height: '2px', backgroundColor: '#ef4444',
                        zIndex: 10, pointerEvents: 'none'
                    }}>
                        <div style={{
                            position: 'absolute', left: '-3px', top: '-3px',
                            width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#ef4444'
                        }} />
                    </div>
                )}
            </div>
        </div>
    );
};

const navBtnStyle = {
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: '5px 8px', borderRadius: '6px',
    border: '1px solid var(--border)', backgroundColor: 'transparent',
    color: 'var(--text-primary)', cursor: 'pointer'
};

const popBtnStyle = (color) => ({
    padding: '3px 8px', borderRadius: '5px', border: 'none',
    backgroundColor: `${color}18`, color, fontSize: '0.68rem',
    fontWeight: '600', cursor: 'pointer', display: 'inline-flex', alignItems: 'center'
});

export default AppointmentCalendar;
