import React, { useState, useMemo, useRef, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Clock, User, Building2, AlertCircle, Repeat, ClipboardList } from 'lucide-react';

const STATUS_COLORS = {
    PENDING: { bg: 'rgba(245,158,11,0.15)', border: '#f59e0b', text: '#f59e0b' },
    CONFIRMED: { bg: 'rgba(59,130,246,0.15)', border: '#3b82f6', text: '#3b82f6' },
    COMPLETED: { bg: 'rgba(34,197,94,0.15)', border: '#22c55e', text: '#22c55e' },
    CANCELLED: { bg: 'rgba(239,68,68,0.1)', border: '#ef4444', text: '#ef4444' },
    NO_SHOW: { bg: 'rgba(100,116,139,0.1)', border: '#64748b', text: '#64748b' },
};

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

const formatHourLabel = (hour) => {
    if (hour === 0) return '12AM';
    if (hour < 12) return `${hour}AM`;
    if (hour === 12) return '12PM';
    return `${hour - 12}PM`;
};

const AppointmentCalendar = ({
    appointments = [], isPhysician, onConfirm, onComplete, onCancel, onNoShow,
    selectedDate, onDateChange,
    onApptClick,
    onStartVisit,
    slots = [],
    onBookSlot,
}) => {
    const [hoveredAppt, setHoveredAppt] = useState(null);
    const [selectedDay, setSelectedDay] = useState(null);
    const gridRef = useRef(null);
    const today = new Date();
    const weekDates = useMemo(() => getWeekDates(selectedDate || today), [selectedDate]);

    const weekLabel = `${weekDates[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${weekDates[6].toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;

    const navigateWeek = (dir) => {
        const next = new Date(selectedDate || today);
        next.setDate(next.getDate() + dir * 7);
        onDateChange(next);
        setSelectedDay(null);
    };

    const goToday = () => { onDateChange(new Date()); setSelectedDay(null); };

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

    const slotsByDow = useMemo(() => {
        const map = {};
        slots.forEach(s => {
            if (!map[s.dayOfWeek]) map[s.dayOfWeek] = [];
            map[s.dayOfWeek].push(s);
        });
        Object.values(map).forEach(arr => arr.sort((a, b) => a.startTime.localeCompare(b.startTime)));
        return map;
    }, [slots]);

    const hours = useMemo(() => {
        let earliest = 24;
        let latest = 0;

        appointments.forEach(appt => {
            const start = parseTime(appt.startTime);
            const end = parseTime(appt.endTime || appt.startTime);
            if (start < earliest) earliest = start;
            if (end > latest) latest = end;
            if (start > latest) latest = start + 0.5;
        });

        slots.forEach(s => {
            const start = parseTime(s.startTime);
            const end = parseTime(s.endTime);
            if (start < earliest) earliest = start;
            if (end > latest) latest = end;
        });

        if (earliest >= latest) {
            const now = today.getHours();
            earliest = Math.max(0, now - 2);
            latest = Math.min(24, now + 6);
        }

        const startHour = Math.max(0, Math.floor(earliest) - 1);
        const endHour = Math.min(24, Math.ceil(latest) + 1);
        return Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
    }, [appointments, slots]);

    useEffect(() => {
        if (gridRef.current && hours.length > 0) {
            gridRef.current.scrollTop = Math.max(0, 1) * 54;
        }
    }, [hours, selectedDate]);

    const nowHour = today.getHours() + today.getMinutes() / 60;
    const startHour = hours[0] || 8;
    const endHour = (hours[hours.length - 1] || 20) + 1;
    const showNowLine = nowHour >= startHour && nowHour <= endHour && weekDates.some(d => isSameDay(d, today));
    const nowDayIdx = weekDates.findIndex(d => isSameDay(d, today));

    const isSlotBooked = (dayIdx, slotStartTime) => {
        return (apptsByDay[dayIdx] || []).find(a =>
            a.startTime === slotStartTime && ['PENDING', 'CONFIRMED'].includes(a.status)
        );
    };

    return (
        <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', overflow: 'hidden' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', borderBottom: '1px solid var(--border)' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)' }}>{weekLabel}</h3>
                <div style={{ display: 'flex', gap: '6px' }}>
                    <button onClick={() => navigateWeek(-1)} style={navBtnStyle}><ChevronLeft size={16} /></button>
                    <button onClick={() => navigateWeek(1)} style={navBtnStyle}><ChevronRight size={16} /></button>
                    <button onClick={goToday} style={{ ...navBtnStyle, fontSize: '0.78rem', fontWeight: '600', padding: '5px 12px' }}>Today</button>
                </div>
            </div>

            {/* Day Headers — clickable */}
            <div style={{ display: 'grid', gridTemplateColumns: '56px repeat(7, 1fr)', borderBottom: '1px solid var(--border)' }}>
                <div style={{ borderRight: '1px solid var(--border)' }} />
                {weekDates.map((d, i) => {
                    const isToday = isSameDay(d, today);
                    const isSelected = selectedDay === i;
                    const dow = d.getDay();
                    const hasSlotsForDay = (slotsByDow[dow] || []).length > 0;
                    const dayApptsCount = (apptsByDay[i] || []).filter(a => ['PENDING','CONFIRMED'].includes(a.status)).length;
                    const daySlotsCount = (slotsByDow[dow] || []).length;
                    return (
                        <div key={i}
                            onClick={() => hasSlotsForDay && setSelectedDay(isSelected ? null : i)}
                            style={{
                                padding: '8px 4px', textAlign: 'center',
                                borderRight: i < 6 ? '1px solid var(--border)' : 'none',
                                backgroundColor: isSelected ? 'rgba(59,130,246,0.08)' : isToday ? 'rgba(224,170,62,0.04)' : 'transparent',
                                cursor: hasSlotsForDay ? 'pointer' : 'default',
                                transition: 'background-color 150ms',
                                borderBottom: isSelected ? '2px solid #3b82f6' : '2px solid transparent',
                            }}
                        >
                            <div style={{ fontSize: '0.72rem', fontWeight: '700', textTransform: 'uppercase', color: isSelected ? '#3b82f6' : isToday ? '#E0AA3E' : 'var(--text-dim)', letterSpacing: '0.04em' }}>
                                {DAYS_SHORT[d.getDay()]}
                            </div>
                            <div style={{
                                fontSize: '1.05rem', fontWeight: isToday ? '800' : '600',
                                color: isSelected ? '#3b82f6' : isToday ? '#E0AA3E' : 'var(--text-primary)',
                                width: '28px', height: '28px', borderRadius: '50%', margin: '2px auto 0',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                backgroundColor: isSelected ? 'rgba(59,130,246,0.15)' : isToday ? 'rgba(224,170,62,0.12)' : 'transparent'
                            }}>
                                {d.getDate()}
                            </div>
                            {hasSlotsForDay && (
                                <div style={{ fontSize: '0.58rem', fontWeight: 600, marginTop: 2, color: dayApptsCount > 0 ? '#E0AA3E' : 'var(--text-dim)' }}>
                                    {dayApptsCount}/{daySlotsCount}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Day Slot Panel — shows when a day is clicked */}
            {selectedDay !== null && (() => {
                const dow = weekDates[selectedDay].getDay();
                const daySlots = slotsByDow[dow] || [];
                const dateStr = weekDates[selectedDay].toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
                const bookedCount = daySlots.filter(s => isSlotBooked(selectedDay, s.startTime)).length;
                const freeCount = daySlots.length - bookedCount;

                if (daySlots.length === 0) return (
                    <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', backgroundColor: 'rgba(100,116,139,0.04)', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No slots configured for {dateStr}</div>
                    </div>
                );

                return (
                    <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', backgroundColor: 'rgba(59,130,246,0.02)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>{dateStr}</span>
                                <span style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: 6, backgroundColor: 'rgba(34,197,94,0.1)', color: '#22c55e', fontWeight: 600 }}>{freeCount} free</span>
                                {bookedCount > 0 && <span style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: 6, backgroundColor: 'rgba(245,158,11,0.1)', color: '#f59e0b', fontWeight: 600 }}>{bookedCount} booked</span>}
                            </div>
                            <button onClick={() => setSelectedDay(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', fontSize: '0.78rem', fontWeight: 600 }}>Close ✕</button>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {daySlots.map((slot, idx) => {
                                const bookedAppt = isSlotBooked(selectedDay, slot.startTime);
                                const isPast = isSameDay(weekDates[selectedDay], today) && parseTime(slot.startTime) < nowHour;

                                if (bookedAppt) {
                                    const sc = STATUS_COLORS[bookedAppt.status] || STATUS_COLORS.PENDING;
                                    return (
                                        <div key={idx}
                                            onClick={() => onApptClick && onApptClick(bookedAppt)}
                                            style={{
                                                padding: '6px 12px', borderRadius: 8, cursor: 'pointer',
                                                backgroundColor: sc.bg, border: `1px solid ${sc.border}`,
                                                minWidth: 100, transition: 'transform 100ms',
                                            }}
                                            onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.03)'}
                                            onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
                                        >
                                            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: sc.text }}>{slot.startTime} – {slot.endTime}</div>
                                            <div style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: 2 }}>
                                                {bookedAppt.patientUser?.displayName || bookedAppt.clinicPatient?.name || 'Patient'}
                                            </div>
                                            <div style={{ fontSize: '0.58rem', fontWeight: 600, color: sc.text, marginTop: 1 }}>{bookedAppt.status.replace('_', ' ')}</div>
                                        </div>
                                    );
                                }

                                return (
                                    <div key={idx}
                                        onClick={() => !isPast && onBookSlot && onBookSlot(weekDates[selectedDay], slot)}
                                        style={{
                                            padding: '6px 12px', borderRadius: 8,
                                            backgroundColor: isPast ? 'rgba(100,116,139,0.05)' : 'rgba(34,197,94,0.06)',
                                            border: isPast ? '1px solid rgba(100,116,139,0.15)' : '1px solid rgba(34,197,94,0.2)',
                                            minWidth: 100, cursor: isPast ? 'default' : 'pointer', opacity: isPast ? 0.5 : 1,
                                            transition: 'transform 100ms, border-color 150ms',
                                        }}
                                        onMouseEnter={e => { if (!isPast) { e.currentTarget.style.borderColor = '#22c55e'; e.currentTarget.style.transform = 'scale(1.03)'; } }}
                                        onMouseLeave={e => { e.currentTarget.style.borderColor = isPast ? 'rgba(100,116,139,0.15)' : 'rgba(34,197,94,0.2)'; e.currentTarget.style.transform = 'scale(1)'; }}
                                    >
                                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: isPast ? 'var(--text-dim)' : '#22c55e' }}>{slot.startTime} – {slot.endTime}</div>
                                        <div style={{ fontSize: '0.62rem', fontWeight: 600, color: isPast ? 'var(--text-dim)' : 'var(--text-muted)', marginTop: 2 }}>
                                            {isPast ? 'Past' : 'Available'}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                );
            })()}

            {/* Time Grid */}
            <div ref={gridRef} style={{ position: 'relative', maxHeight: '620px', overflowY: 'auto' }}>
                {hours.map(hour => (
                    <div key={hour} style={{
                        display: 'grid', gridTemplateColumns: '56px repeat(7, 1fr)',
                        minHeight: '54px', borderBottom: '1px solid var(--border)'
                    }}>
                        <div style={{ padding: '4px 6px', fontSize: '0.68rem', fontWeight: '600', color: 'var(--text-dim)', borderRight: '1px solid var(--border)', textAlign: 'right' }}>
                            {formatHourLabel(hour)}
                        </div>
                        {weekDates.map((_, dayIdx) => {
                            const dow = weekDates[dayIdx].getDay();
                            const dayAppts = (apptsByDay[dayIdx] || []).filter(a => Math.floor(parseTime(a.startTime)) === hour);
                            const hourSlots = (slotsByDow[dow] || []).filter(s => Math.floor(parseTime(s.startTime)) === hour);
                            const hasSlots = hourSlots.length > 0;
                            const allBooked = hasSlots && hourSlots.every(s => isSlotBooked(dayIdx, s.startTime));

                            return (
                                <div key={dayIdx}
                                    onClick={() => hasSlots && setSelectedDay(selectedDay === dayIdx ? null : dayIdx)}
                                    style={{
                                        position: 'relative', borderRight: dayIdx < 6 ? '1px solid var(--border)' : 'none',
                                        padding: '2px', minHeight: '54px', cursor: hasSlots ? 'pointer' : 'default',
                                        backgroundColor: hasSlots ? (allBooked ? 'rgba(245,158,11,0.04)' : 'rgba(34,197,94,0.03)') : (isSameDay(weekDates[dayIdx], today) ? 'rgba(224,170,62,0.02)' : 'transparent'),
                                        borderLeft: hasSlots ? (allBooked ? '2px solid rgba(245,158,11,0.2)' : '2px solid rgba(34,197,94,0.15)') : 'none',
                                    }}
                                >
                                    {hasSlots && dayAppts.length === 0 && (
                                        <div style={{ display: 'flex', gap: 3, padding: '4px 2px', flexWrap: 'wrap' }}>
                                            {hourSlots.map((s, si) => {
                                                const booked = isSlotBooked(dayIdx, s.startTime);
                                                return (
                                                    <div key={si} style={{
                                                        fontSize: '0.55rem', fontWeight: 600, padding: '1px 5px', borderRadius: 4,
                                                        backgroundColor: booked ? 'rgba(245,158,11,0.1)' : 'rgba(34,197,94,0.1)',
                                                        color: booked ? '#f59e0b' : '#22c55e',
                                                    }}>
                                                        {s.startTime}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {dayAppts.map(appt => {
                                        const sc = STATUS_COLORS[appt.status] || STATUS_COLORS.PENDING;
                                        const isRecurring = !!appt.recurringGroupId;
                                        const patientName = isPhysician
                                            ? (appt.patientUser?.displayName || appt.clinicPatient?.name || 'Patient')
                                            : `Dr. ${appt.physician?.user?.displayName || ''}`;

                                        return (
                                            <div key={appt.id}
                                                onMouseEnter={() => setHoveredAppt(appt.id)}
                                                onMouseLeave={() => setHoveredAppt(null)}
                                                onClick={(e) => { e.stopPropagation(); onApptClick && onApptClick(appt); }}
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
                                                    {isRecurring && <Repeat size={9} color="#3b82f6" />}
                                                </div>
                                                <div style={{ color: 'var(--text-muted)', fontSize: '0.62rem' }}>
                                                    {appt.startTime}{appt.endTime !== appt.startTime ? `–${appt.endTime}` : ''}
                                                </div>

                                                {hoveredAppt === appt.id && (
                                                    <div onClick={e => e.stopPropagation()} style={{
                                                        position: 'absolute', top: '100%', left: 0, zIndex: 30,
                                                        backgroundColor: 'var(--bg-surface)', borderRadius: '8px',
                                                        border: '1px solid var(--border)', padding: '10px 12px',
                                                        boxShadow: '0 6px 20px rgba(0,0,0,0.3)', minWidth: '190px', fontSize: '0.78rem'
                                                    }}>
                                                        <div style={{ fontWeight: '600', marginBottom: '4px', color: 'var(--text-primary)' }}>{patientName}</div>
                                                        <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem', marginBottom: '2px' }}><Clock size={10} style={{ verticalAlign: 'middle' }} /> {appt.startTime} – {appt.endTime}</div>
                                                        {appt.clinic?.name && <div style={{ color: 'var(--text-dim)', fontSize: '0.72rem', marginBottom: '2px' }}><Building2 size={10} style={{ verticalAlign: 'middle' }} /> {appt.clinic.name}</div>}
                                                        {appt.reason && <div style={{ color: 'var(--text-dim)', fontSize: '0.72rem', marginBottom: '6px' }}>{appt.reason}</div>}
                                                        <span style={{ fontSize: '0.65rem', fontWeight: '700', padding: '2px 7px', borderRadius: '8px', backgroundColor: sc.bg, color: sc.text }}>{appt.status.replace('_', ' ')}</span>
                                                        {isPhysician && (
                                                            <div style={{ display: 'flex', gap: '4px', marginTop: '8px', flexWrap: 'wrap' }}>
                                                                {appt.status === 'CONFIRMED' && onStartVisit && <button onClick={() => onStartVisit(appt)} style={popBtnStyle('#22c55e')}><ClipboardList size={10} style={{ verticalAlign: 'middle', marginRight: 2 }} />Start Visit</button>}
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

                {showNowLine && nowDayIdx >= 0 && (
                    <div style={{
                        position: 'absolute', top: `${((nowHour - startHour) / hours.length) * 100}%`,
                        left: '56px', right: 0, height: '2px', backgroundColor: '#ef4444', zIndex: 10, pointerEvents: 'none'
                    }}>
                        <div style={{ position: 'absolute', left: '-3px', top: '-3px', width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#ef4444' }} />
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
