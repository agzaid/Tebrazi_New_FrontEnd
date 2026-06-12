import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Calendar, Clock, ChevronLeft, ChevronRight, CheckCircle, MapPin, Stethoscope, ArrowLeft, Check, Building2 } from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import toast from '../utils/toast';

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const DoctorSchedulePage = () => {
    const { id } = useParams(); // physician user ID
    const navigate = useNavigate();
    const [doctor, setDoctor] = useState(null);
    const [loading, setLoading] = useState(true);
    const [weekOffset, setWeekOffset] = useState(0);
    const [slotsByDate, setSlotsByDate] = useState({});
    const [selectedSlot, setSelectedSlot] = useState(null);
    const [reason, setReason] = useState('');
    const [booking, setBooking] = useState(false);
    const [selectedClinicId, setSelectedClinicId] = useState(null);

    const clinics = doctor?.clinics || [];
    const selectedClinic = clinics.find(c => c.id === selectedClinicId) || clinics[0] || null;

    // Get the 7 dates for the current week view
    const getWeekDates = useCallback(() => {
        const today = new Date();
        const startOfWeek = new Date(today);
        startOfWeek.setDate(today.getDate() - today.getDay() + (weekOffset * 7));
        return Array.from({ length: 7 }, (_, i) => {
            const d = new Date(startOfWeek);
            d.setDate(startOfWeek.getDate() + i);
            return d;
        });
    }, [weekOffset]);

    // Load doctor info
    useEffect(() => {
        (async () => {
            try {
                const res = await api.get('/newsfeed/discover-doctors?q=');
                const doc = res.data.find(d => d.id === id);
                if (doc) {
                    setDoctor(doc);
                    // Auto-select first clinic
                    if (doc.clinics?.length > 0 && !selectedClinicId) {
                        setSelectedClinicId(doc.clinics[0].id);
                    }
                }
            } catch {} finally { setLoading(false); }
        })();
    }, [id]);

    // Load availability for the visible week — filtered by selected clinic
    useEffect(() => {
        if (!id || !selectedClinicId) return;
        const dates = getWeekDates();
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        (async () => {
            const results = {};
            await Promise.all(dates.map(async (d) => {
                if (d < today) return; // Skip past dates
                const dateStr = d.toISOString().split('T')[0];
                try {
                    const res = await api.get(`/appointments/available?physicianUserId=${id}&clinicId=${selectedClinicId}&date=${dateStr}`);
                    results[dateStr] = res.data;
                } catch { results[dateStr] = []; }
            }));
            setSlotsByDate(results);
        })();
    }, [id, weekOffset, getWeekDates, selectedClinicId]);

    // When clinic changes, clear selected slot
    const handleClinicChange = (clinicId) => {
        setSelectedClinicId(clinicId);
        setSelectedSlot(null);
    };

    const handleBook = async () => {
        if (!selectedSlot) return;
        setBooking(true);
        try {
            await api.post('/appointments', {
                clinicId: selectedSlot.clinicId || selectedClinicId,
                physicianUserId: id,
                appointmentDate: selectedSlot.date,
                startTime: selectedSlot.startTime,
                endTime: selectedSlot.endTime,
                reason: reason || undefined
            });
            toast.success('Appointment booked successfully!');
            navigate('/appointments');
        } catch (err) {
            toast.error(err.response?.data?.error || 'Booking failed');
        } finally { setBooking(false); }
    };

    if (loading) return <LoadingSpinner message="Loading schedule..." />;
    if (!doctor) return (
        <div style={{ padding: '4rem', textAlign: 'center' }}>
            <h2 style={{ color: 'var(--text-primary)' }}>Doctor not found</h2>
            <button onClick={() => navigate(-1)} style={{ marginTop: 12, padding: '8px 20px', borderRadius: 8, border: 'none', background: '#E0AA3E', color: '#000', fontWeight: 600, cursor: 'pointer' }}>Go Back</button>
        </div>
    );

    const weekDates = getWeekDates();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const weekLabel = `${weekDates[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${weekDates[6].toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;

    return (
        <div style={{ padding: '2rem', maxWidth: 900, margin: '0 auto' }}>
            {/* Back button */}
            <button onClick={() => navigate(-1)} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 12px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.82rem', cursor: 'pointer', marginBottom: 20 }}>
                <ArrowLeft size={14} /> Back to Profile
            </button>

            {/* Doctor info header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 20, borderRadius: 14, backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', marginBottom: 16 }}>
                <div style={{ width: 52, height: 52, borderRadius: 14, background: 'linear-gradient(135deg, #E0AA3E, #c4922e)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '1.3rem', fontWeight: 700, flexShrink: 0 }}>
                    {doctor.displayName?.charAt(0) || 'D'}
                </div>
                <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                        {doctor.displayName} {doctor.verified && <CheckCircle size={16} color="#22c55e" />}
                    </div>
                    <div style={{ fontSize: '0.85rem', color: '#E0AA3E', fontWeight: 600 }}>{doctor.specialty}</div>
                    {selectedClinic && <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 3, marginTop: 2 }}><MapPin size={12} /> {selectedClinic.city || selectedClinic.country}{selectedClinic.name ? ` · ${selectedClinic.name}` : ''}</div>}
                </div>
                <div style={{ textAlign: 'right' }}>
                    <Calendar size={20} color="#E0AA3E" />
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>Schedule</div>
                </div>
            </div>

            {/* Clinic selector — only shown if physician has multiple clinics */}
            {clinics.length > 1 && (
                <div style={{ marginBottom: 20 }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Building2 size={13} /> Select Clinic
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {clinics.map(c => {
                            const isActive = c.id === selectedClinicId;
                            return (
                                <button key={c.id} onClick={() => handleClinicChange(c.id)}
                                    style={{
                                        padding: '10px 16px', borderRadius: 10, cursor: 'pointer',
                                        border: isActive ? '2px solid #E0AA3E' : '1px solid var(--border)',
                                        background: isActive ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)',
                                        color: isActive ? '#E0AA3E' : 'var(--text-primary)',
                                        fontWeight: 600, fontSize: '0.82rem',
                                        display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2,
                                        transition: 'all 0.15s', minWidth: 160
                                    }}>
                                    <span>{c.name}</span>
                                    <span style={{ fontSize: '0.68rem', fontWeight: 400, color: isActive ? 'rgba(224,170,62,0.7)' : 'var(--text-dim)' }}>
                                        {[c.city, c.country].filter(Boolean).join(', ') || 'No location'}
                                        {c.address ? ` · ${c.address}` : ''}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Week navigation */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <button onClick={() => setWeekOffset(p => Math.max(p - 1, 0))} disabled={weekOffset === 0} style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: weekOffset === 0 ? 'var(--text-dim)' : 'var(--text-muted)', cursor: weekOffset === 0 ? 'default' : 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <ChevronLeft size={14} /> Prev
                </button>
                <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)' }}>{weekLabel}</div>
                <button onClick={() => setWeekOffset(p => Math.min(p + 1, 4))} style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                    Next <ChevronRight size={14} />
                </button>
            </div>

            {/* Schedule grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 8, marginBottom: 24 }}>
                {weekDates.map((date, i) => {
                    const dateStr = date.toISOString().split('T')[0];
                    const isPast = date < today;
                    const isToday = date.toDateString() === new Date().toDateString();
                    const slots = slotsByDate[dateStr] || [];
                    const available = slots.filter(s => !s.isBooked);

                    return (
                        <div key={dateStr} style={{
                            borderRadius: 10, border: isToday ? '2px solid #E0AA3E' : '1px solid var(--border)',
                            backgroundColor: isPast ? 'rgba(100,116,139,0.04)' : 'var(--bg-surface)',
                            overflow: 'hidden', opacity: isPast ? 0.4 : 1, minHeight: 160
                        }}>
                            {/* Day header */}
                            <div style={{
                                padding: '8px 10px', borderBottom: '1px solid var(--border)', textAlign: 'center',
                                backgroundColor: isToday ? 'rgba(224,170,62,0.08)' : 'transparent'
                            }}>
                                <div style={{ fontSize: '0.7rem', fontWeight: 600, color: isToday ? '#E0AA3E' : 'var(--text-muted)', textTransform: 'uppercase' }}>{DAYS_SHORT[i]}</div>
                                <div style={{ fontSize: '1rem', fontWeight: 700, color: isToday ? '#E0AA3E' : 'var(--text-primary)' }}>{date.getDate()}</div>
                            </div>
                            {/* Slots */}
                            <div style={{ padding: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                                {!isPast && slots.length === 0 && (
                                    <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)', textAlign: 'center', padding: '16px 4px' }}>No slots</div>
                                )}
                                {!isPast && available.length > 0 && available.map(s => {
                                    const isSelected = selectedSlot?.date === dateStr && selectedSlot?.startTime === s.startTime;
                                    return (
                                        <button key={s.id} onClick={() => setSelectedSlot({ ...s, date: dateStr })}
                                            style={{
                                                padding: '5px 6px', borderRadius: 6, fontSize: '0.68rem', fontWeight: 600,
                                                border: isSelected ? '2px solid #E0AA3E' : '1px solid var(--border)',
                                                backgroundColor: isSelected ? 'rgba(224,170,62,0.12)' : 'transparent',
                                                color: isSelected ? '#E0AA3E' : 'var(--text-primary)',
                                                cursor: 'pointer', textAlign: 'center', transition: 'all 0.15s'
                                            }}>
                                            {s.startTime}
                                        </button>
                                    );
                                })}
                                {!isPast && slots.filter(s => s.isBooked).length > 0 && (
                                    <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', textAlign: 'center', marginTop: 2 }}>
                                        {slots.filter(s => s.isBooked).length} booked
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Booking panel — shown when a slot is selected */}
            {selectedSlot && (
                <div style={{ padding: 20, borderRadius: 14, backgroundColor: 'var(--bg-surface)', border: '2px solid rgba(224,170,62,0.3)', marginBottom: 24 }}>
                    <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Calendar size={16} color="#E0AA3E" /> Confirm Your Appointment
                    </h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 14 }}>
                        <div style={{ padding: '10px 14px', borderRadius: 8, backgroundColor: 'var(--bg-page)', border: '1px solid var(--border)' }}>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: 2 }}>Date</div>
                            <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                {new Date(selectedSlot.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                            </div>
                        </div>
                        <div style={{ padding: '10px 14px', borderRadius: 8, backgroundColor: 'var(--bg-page)', border: '1px solid var(--border)' }}>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: 2 }}>Time</div>
                            <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#E0AA3E' }}>
                                {selectedSlot.startTime} – {selectedSlot.endTime}
                            </div>
                        </div>
                        <div style={{ padding: '10px 14px', borderRadius: 8, backgroundColor: 'var(--bg-page)', border: '1px solid var(--border)' }}>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: 2 }}>Clinic</div>
                            <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                {selectedClinic?.name || selectedSlot.clinic?.name || 'Clinic'}
                            </div>
                        </div>
                    </div>
                    <div style={{ marginBottom: 14 }}>
                        <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>Reason (optional)</label>
                        <input value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Follow-up, New symptoms..."
                            style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }} />
                    </div>
                    <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                        <button onClick={() => setSelectedSlot(null)} style={{ padding: '8px 20px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
                        <button onClick={handleBook} disabled={booking} style={{ padding: '8px 24px', borderRadius: 8, border: 'none', background: '#E0AA3E', color: '#000', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.88rem' }}>
                            <Check size={16} /> {booking ? 'Booking...' : 'Confirm Booking'}
                        </button>
                    </div>
                </div>
            )}

            {/* Legend */}
            <div style={{ display: 'flex', gap: 16, fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><div style={{ width: 10, height: 10, borderRadius: 3, border: '1px solid var(--border)' }} /> Available</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><div style={{ width: 10, height: 10, borderRadius: 3, background: 'rgba(224,170,62,0.2)', border: '2px solid #E0AA3E' }} /> Selected</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><div style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--text-dim)', opacity: 0.3 }} /> Past</span>
            </div>
        </div>
    );
};

export default DoctorSchedulePage;
