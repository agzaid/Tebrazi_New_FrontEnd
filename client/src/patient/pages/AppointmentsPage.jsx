import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Calendar, Clock, Plus, X, Check, Building2, CheckCircle,
    Stethoscope, AlertCircle, MapPin,
} from 'lucide-react';
import patientApi from '../patientApi';
import toast from '../../utils/toast';
import LoadingSpinner from '../../components/LoadingSpinner';
import ConfirmModal from '../../components/ConfirmModal';
import { OWN_APPT_MARK } from '../ownAppointment';

const STATUS_COLORS = {
    PENDING: { bg: 'rgba(245,158,11,0.1)', text: '#f59e0b' },
    CONFIRMED: { bg: 'rgba(59,130,246,0.1)', text: '#3b82f6' },
    COMPLETED: { bg: 'rgba(34,197,94,0.1)', text: '#22c55e' },
    CANCELLED: { bg: 'rgba(239,68,68,0.1)', text: '#ef4444' },
    NO_SHOW: { bg: 'rgba(100,116,139,0.1)', text: '#64748b' },
};

const TYPE_LABELS = {
    IN_PERSON: 'In Person',
    VIDEO: 'Video Call',
    TELEMEDICINE: 'Telemedicine',
    PHONE: 'Phone Call',
};

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box',
};

const todayStr = () => new Date().toISOString().split('T')[0];
const emptyOwn = () => ({ doctorName: '', clinicName: '', date: todayStr(), time: '09:00', reason: '', subprofileId: '' });

/**
 * AppointmentsPage — the patient's own appointments.
 *
 * Booking adds an appointment with one of the patient's own doctors (picked from
 * the doctors in My Care Team); the list shows every appointment the patient
 * owns, including doctor-booked rows and legacy self-tracked rows whose details
 * were stored as JSON in `reason`.
 */
const AppointmentsPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();

    const [appointments, setAppointments] = useState([]);
    const [family, setFamily] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [showBooking, setShowBooking] = useState(false);
    const [booking, setBooking] = useState(false);
    const [externalDoctors, setExternalDoctors] = useState([]);
    const [externalVisits, setExternalVisits] = useState([]);
    const [ownForm, setOwnForm] = useState(emptyOwn);

    const [tab, setTab] = useState('upcoming');
    const [cancelModal, setCancelModal] = useState({ open: false, id: null, reason: '' });
    const [confirmModal, setConfirmModal] = useState({ isOpen: false, title: '', message: '', onConfirm: () => { } });

    const fetchAppointments = useCallback(async () => {
        try {
            const res = await patientApi.get('/appointments');
            setAppointments(res.data || []);
            setError('');
        } catch (err) {
            setError(err.response?.data?.error || t('appointments.loadFailed', 'Failed to load appointments'));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => { fetchAppointments(); }, [fetchAppointments]);

    const fetchExternalVisits = useCallback(() => {
        patientApi.get('/external-visits')
            .then(res => setExternalVisits(Array.isArray(res.data) ? res.data : []))
            .catch(() => setExternalVisits([]));
    }, []);

    useEffect(() => { fetchExternalVisits(); }, [fetchExternalVisits]);

    useEffect(() => {
        patientApi.get('/external-doctors')
            .then(res => setExternalDoctors(Array.isArray(res.data) ? res.data : []))
            .catch(() => setExternalDoctors([]));
    }, []);

    useEffect(() => {
        patientApi.get('/family')
            .then(res => setFamily((res.data || []).filter(m => m.relation !== 'SELF')))
            .catch(() => setFamily([]));
    }, []);

    const handleBookOwn = async () => {
        const doctorName = ownForm.doctorName.trim();
        if (!doctorName || !ownForm.date) {
            setError(t('appointments.pickOwn', 'Enter the doctor and a date'));
            return;
        }
        const when = new Date(`${ownForm.date}T${ownForm.time || '09:00'}`);
        if (Number.isNaN(when.getTime()) || when < new Date()) {
            setError(t('appointments.futureOnly', 'Pick a date and time in the future'));
            return;
        }
        const known = externalDoctors.find(d => d.name === doctorName);
        setBooking(true);
        try {
            await patientApi.post('/external-visits', {
                doctorName,
                clinicName: ownForm.clinicName.trim() || known?.clinicName || null,
                specialty: known?.specialty || null,
                visitDate: when.toISOString(),
                chiefComplaint: ownForm.reason.trim() || null,
                followUpNotes: OWN_APPT_MARK,
                subprofileId: ownForm.subprofileId || null,
            });
            toast.success(t('appointments.ownSaved', 'Appointment added'));
            setShowBooking(false);
            setOwnForm(emptyOwn());
            setError('');
            fetchExternalVisits();
        } catch (err) {
            setError(err.response?.data?.error || t('appointments.bookFailed', 'Booking failed'));
        } finally {
            setBooking(false);
        }
    };

    const handleDeleteOwn = (appt) => {
        setConfirmModal({
            isOpen: true,
            title: t('appointments.cancelTitle', 'Cancel Appointment'),
            message: t('appointments.removeOwnMsg', 'Remove this appointment from your list?'),
            onConfirm: async () => {
                setConfirmModal(p => ({ ...p, isOpen: false }));
                try {
                    await patientApi.delete(`/external-visits/${appt.ownId}`);
                    toast.success(t('appointments.cancelled', 'Appointment cancelled'));
                    fetchExternalVisits();
                } catch (err) {
                    toast.error(err.response?.data?.error || t('appointments.cancelFailed', 'Failed to cancel'));
                }
            },
        });
    };

    const handleConfirm = (id) => {
        setConfirmModal({
            isOpen: true,
            title: t('appointments.confirmTitle', 'Confirm Appointment'),
            message: t('appointments.confirmMsg', 'Confirm you will attend this appointment?'),
            onConfirm: async () => {
                setConfirmModal(p => ({ ...p, isOpen: false }));
                try {
                    await patientApi.put(`/appointments/${id}/confirm`);
                    toast.success(t('appointments.confirmed', 'Appointment confirmed'));
                    fetchAppointments();
                } catch (err) {
                    toast.error(err.response?.data?.error || t('appointments.confirmFailed', 'Failed to confirm'));
                }
            },
        });
    };

    const submitCancel = async () => {
        try {
            await patientApi.put(`/appointments/${cancelModal.id}/cancel`, {
                reason: cancelModal.reason.trim() || 'Cancelled by patient',
            });
            toast.success(t('appointments.cancelled', 'Appointment cancelled'));
            setCancelModal({ open: false, id: null, reason: '' });
            fetchAppointments();
        } catch (err) {
            toast.error(err.response?.data?.error || t('appointments.cancelFailed', 'Failed to cancel'));
        }
    };

    // Legacy self-tracked rows stored their details as JSON inside `reason`.
    const parseAppt = (a) => {
        if (typeof a.reason === 'string' && a.reason.startsWith('{')) {
            try {
                const d = JSON.parse(a.reason);
                if (d.selfManaged) return { ...a, ...d, selfManaged: true };
            } catch { /* not JSON — fall through */ }
        }
        return {
            ...a,
            doctorName: a.physician?.user?.displayName ? `Dr. ${a.physician.user.displayName}` : '',
            clinicName: a.clinic?.name || '',
            selfManaged: false,
        };
    };

    const ownAppts = externalVisits
        .filter(v => v.followUpNotes === OWN_APPT_MARK)
        .map(v => ({
            id: `own-${v.id}`,
            ownId: v.id,
            isOwn: true,
            appointmentDate: v.visitDate,
            startTime: new Date(v.visitDate).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
            doctorName: v.doctorName,
            clinicName: v.clinicName || '',
            reason: v.chiefComplaint,
            subprofile: v.subprofile,
            status: 'CONFIRMED',
        }));
    const all = [...appointments.map(parseAppt), ...ownAppts];
    const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
    const upcoming = all
        .filter(a => new Date(a.appointmentDate) >= startOfToday && a.status !== 'CANCELLED')
        .sort((a, b) => new Date(a.appointmentDate) - new Date(b.appointmentDate));
    const past = all
        .filter(a => new Date(a.appointmentDate) < startOfToday || a.status === 'CANCELLED')
        .sort((a, b) => new Date(b.appointmentDate) - new Date(a.appointmentDate));

    if (loading) return <LoadingSpinner message={t('appointments.loading', 'Loading your appointments...')} />;

    const renderCard = (appt) => {
        const date = new Date(appt.appointmentDate);
        const dayStart = new Date(appt.appointmentDate); dayStart.setHours(0, 0, 0, 0);
        const isUpcoming = dayStart >= startOfToday && appt.status !== 'CANCELLED';
        const status = STATUS_COLORS[appt.status] || STATUS_COLORS.PENDING;

        return (
            <div key={appt.id} style={{
                padding: '16px', borderRadius: '12px', backgroundColor: 'var(--bg-surface)',
                border: `1px solid ${isUpcoming ? 'rgba(224,170,62,0.2)' : 'var(--border)'}`,
            }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', flexWrap: 'wrap' }}>
                    <div style={{
                        width: 52, flexShrink: 0, textAlign: 'center', padding: '8px 4px', borderRadius: 10,
                        backgroundColor: isUpcoming ? 'rgba(224,170,62,0.1)' : 'rgba(255,255,255,0.03)',
                        border: `1px solid ${isUpcoming ? 'rgba(224,170,62,0.25)' : 'var(--border)'}`,
                    }}>
                        <div style={{ fontSize: '0.65rem', fontWeight: 700, color: isUpcoming ? 'var(--primary, #E0AA3E)' : 'var(--text-muted)', textTransform: 'uppercase' }}>
                            {date.toLocaleDateString('en-US', { month: 'short' })}
                        </div>
                        <div style={{ fontSize: '1.4rem', fontWeight: 800, color: isUpcoming ? 'var(--primary, #E0AA3E)' : 'var(--text-muted)', lineHeight: 1.1 }}>
                            {date.getDate()}
                        </div>
                        <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>
                            {date.toLocaleDateString('en-US', { weekday: 'short' })}
                        </div>
                    </div>

                    <div style={{ flex: 1, minWidth: 160 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                            <span style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)' }}>
                                {appt.doctorName || t('appointments.doctorVisit', 'Doctor Visit')}
                            </span>
                            <span style={{ fontSize: '0.65rem', padding: '2px 8px', borderRadius: 6, fontWeight: 700, backgroundColor: 'rgba(59,130,246,0.08)', color: '#3b82f6' }}>
                                {TYPE_LABELS[appt.appointmentType] || TYPE_LABELS.IN_PERSON}
                            </span>
                            <span style={{ fontSize: '0.65rem', padding: '2px 8px', borderRadius: 6, fontWeight: 600, backgroundColor: status.bg, color: status.text }}>
                                {appt.isOwn ? t('appointments.ownDoctor', 'Own doctor') : appt.status}
                            </span>
                            {appt.subprofile && (
                                <span style={{ fontSize: '0.65rem', padding: '2px 8px', borderRadius: 6, fontWeight: 600, backgroundColor: 'rgba(168,85,247,0.1)', color: '#a855f7' }}>
                                    {t('appointments.for', 'for')} {appt.subprofile.name}
                                </span>
                            )}
                        </div>
                        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                <Clock size={12} /> {appt.startTime}{appt.endTime && appt.endTime !== appt.startTime ? ` – ${appt.endTime}` : ''}
                            </span>
                            {appt.clinicName && (
                                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Building2 size={12} /> {appt.clinicName}</span>
                            )}
                            {appt.location && (
                                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><MapPin size={12} /> {appt.location}</span>
                            )}
                        </div>
                        {appt.reason && typeof appt.reason === 'string' && !appt.reason.startsWith('{') && (
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>{appt.reason}</div>
                        )}
                        {appt.notes && (
                            <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: 4, fontStyle: 'italic' }}>{appt.notes}</div>
                        )}
                    </div>

                    {isUpcoming && (
                        <div style={{ display: 'flex', gap: 6, flexShrink: 0, flexWrap: 'wrap' }}>
                            {appt.status === 'PENDING' && (
                                <button onClick={() => handleConfirm(appt.id)} style={{
                                    padding: '6px 12px', borderRadius: 8, border: '1px solid rgba(34,197,94,0.3)',
                                    background: 'rgba(34,197,94,0.06)', color: '#22c55e',
                                    fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer',
                                    display: 'flex', alignItems: 'center', gap: 4,
                                }}><CheckCircle size={12} /> {t('common.confirm', 'Confirm')}</button>
                            )}
                            <button onClick={() => (appt.isOwn ? handleDeleteOwn(appt) : setCancelModal({ open: true, id: appt.id, reason: '' }))} style={{
                                padding: '6px 12px', borderRadius: 8, border: '1px solid rgba(239,68,68,0.2)',
                                background: 'transparent', color: '#ef4444',
                                fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer',
                                display: 'flex', alignItems: 'center', gap: 4,
                            }}><X size={12} /> {t('common.cancel', 'Cancel')}</button>
                        </div>
                    )}
                </div>
            </div>
        );
    };

    return (
        <div style={{ padding: '2rem', maxWidth: '860px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', gap: 12, flexWrap: 'wrap' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 4px' }}>
                        {t('appointments.title', 'Appointments')}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        {t('appointments.patSubtitle', 'Book and manage your appointments')}
                    </p>
                </div>
                <button
                    onClick={() => { setShowBooking(s => !s); setError(''); }}
                    style={{
                        display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px',
                        borderRadius: '8px', border: showBooking ? '1.5px solid var(--primary, #E0AA3E)' : 'none',
                        backgroundColor: showBooking ? 'rgba(224,170,62,0.1)' : 'var(--primary, #E0AA3E)',
                        color: showBooking ? 'var(--primary, #E0AA3E)' : '#000',
                        fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer',
                    }}
                >
                    {showBooking ? <X size={16} /> : <Plus size={16} />}
                    {showBooking ? t('common.close', 'Close') : t('appointments.book', 'Book Appointment')}
                </button>
            </div>

            {error && (
                <div style={{
                    padding: '12px 16px', borderRadius: '10px', background: 'rgba(239,68,68,0.08)',
                    border: '1px solid rgba(239,68,68,0.25)', color: '#ef4444', fontSize: '0.88rem',
                    marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
                }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><AlertCircle size={15} /> {error}</span>
                    <button onClick={() => setError('')} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '1.1rem' }}>×</button>
                </div>
            )}

            {/* Booking */}
            {showBooking && (() => {
                const label = { display: 'block', marginBottom: 6, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' };
                const picked = externalDoctors.find(d => d.name === ownForm.doctorName);
                return (
                    <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid rgba(224,170,62,0.25)', padding: '24px', marginBottom: '24px' }}>
                        <h3 style={{ margin: '0 0 16px', fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Calendar size={17} color="var(--primary, #E0AA3E)" /> {t('appointments.newBooking', 'New Appointment')}
                        </h3>

                        {externalDoctors.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '24px 16px', borderRadius: 10, border: '1px dashed var(--border)' }}>
                                <Stethoscope size={32} color="var(--text-muted)" style={{ marginBottom: 10 }} />
                                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: 6 }}>
                                    {t('appointments.noDoctors', 'No doctors yet')}
                                </div>
                                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 14 }}>
                                    {t('appointments.noDoctorsHint', 'Add your doctor in My Care Team first, then book an appointment with them here.')}
                                </div>
                                <button onClick={() => navigate('/connections')} style={{
                                    padding: '9px 18px', borderRadius: 8, border: 'none',
                                    background: 'var(--primary, #E0AA3E)', color: '#000', fontWeight: 700, cursor: 'pointer',
                                }}>{t('appointments.goCareTeam', 'Go to My Care Team')}</button>
                            </div>
                        ) : (
                            <>
                                <div style={{ marginBottom: 14 }}>
                                    <label style={label}>{t('appointments.doctor', 'Doctor *')}</label>
                                    <select
                                        value={ownForm.doctorName}
                                        onChange={e => setOwnForm(p => ({ ...p, doctorName: e.target.value, clinicName: '' }))}
                                        style={inputStyle}
                                    >
                                        <option value="">{t('appointments.selectDoctor', 'Select a doctor')}</option>
                                        {externalDoctors.map(d => (
                                            <option key={d.id} value={d.name}>{d.name}{d.specialty ? ` · ${d.specialty}` : ''}</option>
                                        ))}
                                    </select>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 14 }}>
                                    <div>
                                        <label style={label}>{t('appointments.date', 'Date *')}</label>
                                        <input type="date" value={ownForm.date} min={todayStr()} onChange={e => setOwnForm(p => ({ ...p, date: e.target.value }))} style={inputStyle} />
                                    </div>
                                    <div>
                                        <label style={label}>{t('appointments.time', 'Time')}</label>
                                        <input type="time" value={ownForm.time} onChange={e => setOwnForm(p => ({ ...p, time: e.target.value }))} style={inputStyle} />
                                    </div>
                                    <div>
                                        <label style={label}>{t('appointments.clinic', 'Clinic / place')}</label>
                                        <input type="text" value={ownForm.clinicName} onChange={e => setOwnForm(p => ({ ...p, clinicName: e.target.value }))}
                                            placeholder={picked?.clinicName || ''} style={inputStyle} />
                                    </div>
                                    {family.length > 0 && (
                                        <div>
                                            <label style={label}>{t('appointments.whoFor', 'Who is this for?')}</label>
                                            <select value={ownForm.subprofileId} onChange={e => setOwnForm(p => ({ ...p, subprofileId: e.target.value }))} style={inputStyle}>
                                                <option value="">{t('appointments.myself', 'Myself')}</option>
                                                {family.map(m => <option key={m.id} value={m.id}>{m.name} ({m.relation})</option>)}
                                            </select>
                                        </div>
                                    )}
                                </div>

                                <div style={{ marginBottom: 20 }}>
                                    <label style={label}>{t('appointments.reason', 'Reason for visit')}</label>
                                    <input type="text" value={ownForm.reason} onChange={e => setOwnForm(p => ({ ...p, reason: e.target.value }))}
                                        placeholder={t('appointments.reasonPlaceholder', 'e.g. Annual checkup')} style={inputStyle} />
                                </div>

                                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                                    <button onClick={() => { setShowBooking(false); setOwnForm(emptyOwn()); }} style={{
                                        padding: '10px 20px', borderRadius: 8, border: '1px solid var(--border)',
                                        background: 'none', color: 'var(--text-main)', fontWeight: 600, cursor: 'pointer',
                                    }}>{t('common.cancel', 'Cancel')}</button>
                                    <button onClick={handleBookOwn} disabled={booking || !ownForm.doctorName} style={{
                                        padding: '10px 24px', borderRadius: 8, border: 'none',
                                        background: 'var(--primary, #E0AA3E)', color: '#000', fontWeight: 700, fontSize: '0.9rem',
                                        cursor: booking ? 'not-allowed' : 'pointer', opacity: booking || !ownForm.doctorName ? 0.6 : 1,
                                        display: 'flex', alignItems: 'center', gap: 6,
                                    }}>
                                        <Check size={15} /> {booking ? t('common.saving', 'Saving...') : t('appointments.saveOwn', 'Save Appointment')}
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                );
            })()}

            {/* Stats */}
            {all.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px', marginBottom: '24px' }}>
                    {[
                        { label: t('appointments.upcoming', 'Upcoming'), value: upcoming.length, color: 'var(--primary, #E0AA3E)' },
                        { label: t('appointments.past', 'Past'), value: past.filter(a => a.status !== 'CANCELLED').length, color: '#22c55e' },
                        { label: t('appointments.cancelledLabel', 'Cancelled'), value: all.filter(a => a.status === 'CANCELLED').length, color: '#ef4444' },
                    ].map(s => (
                        <div key={s.label} style={{
                            padding: '14px 16px', borderRadius: 10, backgroundColor: 'var(--bg-surface)',
                            border: '1px solid var(--border)', display: 'flex', gap: 12, alignItems: 'center',
                        }}>
                            <div style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: s.color, flexShrink: 0 }} />
                            <div>
                                <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1 }}>{s.value}</div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>{s.label}</div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Tabs */}
            <div style={{
                display: 'flex', gap: 4, marginBottom: 16, backgroundColor: 'var(--bg-surface)',
                padding: 4, borderRadius: 10, border: '1px solid var(--border)', width: 'fit-content',
            }}>
                {[['upcoming', t('appointments.upcoming', 'Upcoming'), upcoming.length], ['past', t('appointments.past', 'Past'), past.length]].map(([key, label, count]) => (
                    <button key={key} onClick={() => setTab(key)} style={{
                        padding: '7px 20px', borderRadius: 7, border: 'none', cursor: 'pointer',
                        fontSize: '0.85rem', fontWeight: 600,
                        backgroundColor: tab === key ? 'var(--primary, #E0AA3E)' : 'transparent',
                        color: tab === key ? '#000' : 'var(--text-muted)',
                    }}>{label} ({count})</button>
                ))}
            </div>

            {/* List */}
            <div style={{ display: 'grid', gap: '10px' }}>
                {(tab === 'upcoming' ? upcoming : past).length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '48px 24px', borderRadius: 14, border: '1px dashed var(--border)' }}>
                        <Calendar size={40} color="var(--text-muted)" style={{ marginBottom: 12 }} />
                        <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: 6 }}>
                            {tab === 'upcoming' ? t('appointments.noUpcoming', 'No upcoming appointments') : t('appointments.noPast', 'No past appointments')}
                        </div>
                        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 16 }}>
                            {tab === 'upcoming'
                                ? t('appointments.noUpcomingHint', 'Add an appointment with one of your doctors to get started')
                                : t('appointments.noPastHint', 'Your appointment history will appear here')}
                        </div>
                        {tab === 'upcoming' && (
                            <button onClick={() => setShowBooking(true)} style={{
                                padding: '10px 20px', borderRadius: 8, border: 'none',
                                backgroundColor: 'var(--primary, #E0AA3E)', color: '#000', fontWeight: 700, cursor: 'pointer',
                                display: 'inline-flex', alignItems: 'center', gap: 6,
                            }}><Plus size={15} /> {t('appointments.book', 'Book Appointment')}</button>
                        )}
                    </div>
                ) : (
                    (tab === 'upcoming' ? upcoming : past).map(renderCard)
                )}
            </div>

            {/* Cancel modal */}
            {cancelModal.open && (
                <div style={{
                    position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 9999,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
                }}>
                    <div style={{
                        backgroundColor: 'var(--bg-surface)', borderRadius: 16, padding: 28,
                        width: '100%', maxWidth: 400, border: '1px solid var(--border)',
                    }}>
                        <h2 style={{ margin: '0 0 8px', fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 8 }}>
                            <X size={18} color="#ef4444" /> {t('appointments.cancelTitle', 'Cancel Appointment')}
                        </h2>
                        <p style={{ margin: '0 0 16px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                            {t('appointments.cancelHint', 'Let your doctor know why — optional.')}
                        </p>
                        <textarea
                            value={cancelModal.reason}
                            onChange={e => setCancelModal(p => ({ ...p, reason: e.target.value }))}
                            rows={3}
                            placeholder={t('appointments.cancelReason', 'Reason (optional)')}
                            style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }}
                        />
                        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
                            <button onClick={() => setCancelModal({ open: false, id: null, reason: '' })} style={{
                                padding: '9px 18px', borderRadius: 8, border: '1px solid var(--border)',
                                background: 'none', color: 'var(--text-main)', fontWeight: 600, cursor: 'pointer',
                            }}>{t('appointments.keepIt', 'Keep it')}</button>
                            <button onClick={submitCancel} style={{
                                padding: '9px 20px', borderRadius: 8, border: 'none',
                                backgroundColor: '#ef4444', color: '#fff', fontWeight: 700, cursor: 'pointer',
                            }}>{t('appointments.cancelConfirm', 'Cancel Appointment')}</button>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmModal
                isOpen={confirmModal.isOpen}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmLabel={t('common.confirm', 'Confirm')}
                confirmColor="#22c55e"
                onConfirm={confirmModal.onConfirm}
                onCancel={() => setConfirmModal(p => ({ ...p, isOpen: false }))}
            />
        </div>
    );
};

export default AppointmentsPage;
