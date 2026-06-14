import React, { useState, useRef, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';

/**
 * CalendarPicker — A dropdown calendar date picker.
 *
 * Props:
 *   value       — 'YYYY-MM-DD' string or ''
 *   onChange     — fn(dateString) called with 'YYYY-MM-DD'
 *   label        — optional label text
 *   required     — shows * after label
 *   accentColor  — theme color (default #ec4899)
 *   placeholder  — placeholder text
 */
const CalendarPicker = ({ value = '', onChange, label, required, accentColor = '#ec4899', placeholder = 'Select date' }) => {
    const [open, setOpen] = useState(false);
    const [viewDate, setViewDate] = useState(() => {
        if (value) return new Date(value + 'T00:00:00');
        return new Date();
    });
    const wrapperRef = useRef(null);

    // Update viewDate when value changes externally
    useEffect(() => {
        if (value) setViewDate(new Date(value + 'T00:00:00'));
    }, [value]);

    // Close on outside click
    useEffect(() => {
        const handleClick = (e) => {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClick);
        return () => document.removeEventListener('mousedown', handleClick);
    }, []);

    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0=Sun

    const prevMonth = () => setViewDate(new Date(year, month - 1, 1));
    const nextMonth = () => setViewDate(new Date(year, month + 1, 1));

    const selectDay = (day) => {
        const d = new Date(year, month, day);
        const str = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        onChange(str);
        setOpen(false);
    };

    const selectedParts = value ? value.split('-').map(Number) : null;
    const isSelected = (day) => selectedParts && selectedParts[0] === year && selectedParts[1] === month + 1 && selectedParts[2] === day;
    const isToday = (day) => today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;

    const displayValue = value
        ? new Date(value + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
        : '';

    const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

    return (
        <div ref={wrapperRef} style={{ position: 'relative' }}>
            {label && (
                <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>
                    {label}{required && ' *'}
                </label>
            )}
            {/* Trigger button */}
            <button
                type="button"
                onClick={() => setOpen(!open)}
                style={{
                    width: '100%', padding: '10px 12px', borderRadius: '8px',
                    border: open ? `1px solid ${accentColor}` : '1px solid var(--border)',
                    backgroundColor: 'var(--bg-input)', color: displayValue ? 'var(--text-primary)' : 'var(--text-dim)',
                    fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box',
                    cursor: 'pointer', textAlign: 'left',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    transition: 'border-color 150ms ease'
                }}
            >
                <span>{displayValue || placeholder}</span>
                <Calendar size={16} color={open ? accentColor : 'var(--text-dim)'} />
            </button>

            {/* Calendar dropdown */}
            {open && (
                <div style={{
                    position: 'absolute', top: '100%', left: 0, zIndex: 100,
                    marginTop: '4px', width: '280px', padding: '12px',
                    borderRadius: '12px', backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                    boxShadow: '0 12px 40px rgba(0,0,0,0.35)',
                    animation: 'calFadeIn 150ms ease'
                }}>
                    {/* Month / Year header */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                        <button type="button" onClick={prevMonth} style={navBtnStyle}>
                            <ChevronLeft size={16} />
                        </button>
                        <span style={{ fontSize: '0.88rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                            {MONTHS[month]} {year}
                        </span>
                        <button type="button" onClick={nextMonth} style={navBtnStyle}>
                            <ChevronRight size={16} />
                        </button>
                    </div>

                    {/* Day-of-week headers */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px', marginBottom: '4px' }}>
                        {DAYS.map(d => (
                            <div key={d} style={{
                                textAlign: 'center', fontSize: '0.65rem', fontWeight: '700',
                                color: 'var(--text-dim)', padding: '4px 0', textTransform: 'uppercase'
                            }}>{d}</div>
                        ))}
                    </div>

                    {/* Day grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px' }}>
                        {/* Empty cells for first week offset */}
                        {Array.from({ length: firstDayOfWeek }, (_, i) => (
                            <div key={`empty-${i}`} />
                        ))}
                        {/* Day cells */}
                        {Array.from({ length: daysInMonth }, (_, i) => {
                            const day = i + 1;
                            const sel = isSelected(day);
                            const tod = isToday(day);
                            return (
                                <button
                                    key={day}
                                    type="button"
                                    onClick={() => selectDay(day)}
                                    style={{
                                        width: '100%', aspectRatio: '1', borderRadius: '8px',
                                        border: tod && !sel ? `1px solid ${accentColor}40` : 'none',
                                        backgroundColor: sel ? accentColor : 'transparent',
                                        color: sel ? '#fff' : tod ? accentColor : 'var(--text-primary)',
                                        fontWeight: sel || tod ? '700' : '500',
                                        fontSize: '0.82rem', cursor: 'pointer',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        transition: 'all 100ms ease'
                                    }}
                                    onMouseEnter={e => { if (!sel) { e.currentTarget.style.backgroundColor = `${accentColor}15`; } }}
                                    onMouseLeave={e => { if (!sel) { e.currentTarget.style.backgroundColor = 'transparent'; } }}
                                >
                                    {day}
                                </button>
                            );
                        })}
                    </div>

                    {/* Today shortcut */}
                    <div style={{ display: 'flex', justifyContent: 'center', marginTop: '8px', borderTop: '1px solid var(--border)', paddingTop: '8px' }}>
                        <button
                            type="button"
                            onClick={() => {
                                const t = new Date();
                                const str = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
                                onChange(str);
                                setOpen(false);
                            }}
                            style={{
                                padding: '4px 14px', borderRadius: '6px', border: 'none',
                                backgroundColor: `${accentColor}12`, color: accentColor,
                                fontSize: '0.75rem', fontWeight: '600', cursor: 'pointer'
                            }}
                        >
                            Today
                        </button>
                    </div>
                </div>
            )}

            <style>{`
                @keyframes calFadeIn {
                    from { opacity: 0; transform: translateY(-4px); }
                    to { opacity: 1; transform: translateY(0); }
                }
            `}</style>
        </div>
    );
};

const navBtnStyle = {
    background: 'none', border: '1px solid var(--border)', borderRadius: '6px',
    width: '28px', height: '28px', display: 'flex', alignItems: 'center',
    justifyContent: 'center', color: 'var(--text-muted)', cursor: 'pointer',
    padding: 0
};

export default CalendarPicker;
