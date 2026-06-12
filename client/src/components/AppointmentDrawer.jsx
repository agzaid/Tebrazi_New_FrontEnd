import React, { useEffect, useRef } from 'react';
import {
    X, Calendar, Clock, Building2, User, Stethoscope,
    CheckCircle, XCircle, AlertCircle, Video, ClipboardList,
    Repeat, ChevronRight, UserPlus, Phone, Mail, Trash2
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const STATUS_COLORS = {
    PENDING:   { bg: 'rgba(245,158,11,0.12)',  border: 'rgba(245,158,11,0.35)',  text: '#f59e0b' },
    CONFIRMED: { bg: 'rgba(59,130,246,0.12)',  border: 'rgba(59,130,246,0.35)',  text: '#3b82f6' },
    COMPLETED: { bg: 'rgba(34,197,94,0.12)',   border: 'rgba(34,197,94,0.35)',   text: '#22c55e' },
    CANCELLED: { bg: 'rgba(239,68,68,0.12)',   border: 'rgba(239,68,68,0.35)',   text: '#ef4444' },
    NO_SHOW:   { bg: 'rgba(100,116,139,0.12)', border: 'rgba(100,116,139,0.35)', text: '#64748b' },
};

const fmtDate = (d) => {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
};

const fmtTime = (t) => t || '—';

const AppointmentDrawer = ({
    appointment,
    isPhysician,
    onClose,
    onConfirm,
    onComplete,
    onNoShow,
    onCancel,
    onDelete,
    onStartVisit,
    onStartVideo,
}) => {
    const navigate = useNavigate();
    const drawerRef = useRef(null);
    const appt = appointment;
    if (!appt) return null;

    const sc = STATUS_COLORS[appt.status] || STATUS_COLORS.PENDING;
    const isWalkIn = appt.notes === 'WALK_IN';
    const isRecurring = !!appt.recurringGroupId;
    const patientName  = appt.patientUser?.displayName  || appt.clinicPatient?.name || 'Patient';
    const patientEmail = appt.patientUser?.email        || appt.clinicPatient?.email || null;
    const patientPhone = appt.patientUser?.phone        || appt.clinicPatient?.phone || null;
    const doctorName   = appt.physician?.user?.displayName || '—';
    const clinicName   = appt.clinic?.name || '—';

    // Close on Escape
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    // Close on backdrop click
    const handleBackdrop = (e) => {
        if (drawerRef.current && !drawerRef.current.contains(e.target)) onClose();
    };

    return (
        <div
            onClick={handleBackdrop}
            style={{
                position: 'fixed', inset: 0, zIndex: 1000,
                backgroundColor: 'rgba(0,0,0,0.5)',
                display: 'flex', justifyContent: 'flex-end',
                animation: 'fadeIn 150ms ease'
            }}
        >
            <div
                ref={drawerRef}
                style={{
                    width: '100%', maxWidth: 440,
                    height: '100%',
                    backgroundColor: 'var(--bg-surface)',
                    borderLeft: '1px solid var(--border)',
                    display: 'flex', flexDirection: 'column',
                    animation: 'slideInRight 200ms cubic-bezier(0.4,0,0.2,1)',
                    overflowY: 'auto'
                }}
            >
                {/* ── Header ── */}
                <div style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
                    padding: '20px 20px 16px',
                    borderBottom: '1px solid var(--border)',
                    flexShrink: 0
                }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                            <span style={{
                                padding: '3px 10px', borderRadius: 10, fontSize: '0.72rem',
                                fontWeight: 700, backgroundColor: sc.bg, border: `1px solid ${sc.border}`, color: sc.text
                            }}>
                                {appt.status.replace('_', ' ')}
                            </span>
                            {isWalkIn && (
                                <span style={{ padding: '3px 8px', borderRadius: 8, fontSize: '0.68rem', fontWeight: 700, backgroundColor: 'rgba(168,85,247,0.12)', color: '#a855f7' }}>
                                    Walk-in
                                </span>
                            )}
                            {isRecurring && (
                                <span style={{ display: 'flex', alignItems: 'center', gap: 3, padding: '3px 8px', borderRadius: 8, fontSize: '0.68rem', fontWeight: 700, backgroundColor: 'rgba(59,130,246,0.1)', color: '#3b82f6' }}>
                                    <Repeat size={10} /> Recurring
                                </span>
                            )}
                        </div>
                        <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            {fmtDate(appt.appointmentDate)}
                        </div>
                        <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: 2 }}>
                            {fmtTime(appt.startTime)} – {fmtTime(appt.endTime)}
                        </div>
                    </div>
                    <button onClick={onClose} style={{
                        background: 'none', border: '1px solid var(--border)', borderRadius: 8,
                        padding: '6px', cursor: 'pointer', color: 'var(--text-muted)',
                        display: 'flex', alignItems: 'center', flexShrink: 0
                    }}>
                        <X size={16} />
                    </button>
                </div>

                {/* ── Body ── */}
                <div style={{ flex: 1, padding: '20px', display: 'flex', flexDirection: 'column', gap: 16 }}>

                    {/* Patient / Doctor card */}
                    <div style={{
                        padding: '14px 16px', borderRadius: 12,
                        backgroundColor: 'var(--bg-page)',
                        border: '1px solid var(--border)',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div style={{
                                width: 46, height: 46, borderRadius: 12,
                                background: 'linear-gradient(135deg, rgba(224,170,62,0.18), rgba(224,170,62,0.06))',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: '1.1rem', fontWeight: 700, color: '#E0AA3E', flexShrink: 0
                            }}>
                                {isPhysician ? (patientName.charAt(0) || 'P') : (doctorName.charAt(0) || 'D')}
                            </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                <div
                                    onClick={() => {
                                        const patientId = appt.patientUserId || appt.clinicPatientId;
                                        if (patientId) navigate(`/patients/${patientId}`);
                                    }}
                                    style={{
                                        fontSize: '0.95rem', fontWeight: 700,
                                        color: (appt.patientUserId || appt.clinicPatientId) ? '#E0AA3E' : 'var(--text-primary)',
                                        cursor: (appt.patientUserId || appt.clinicPatientId) ? 'pointer' : 'default',
                                        transition: 'opacity 120ms',
                                    }}
                                    onMouseEnter={e => { if (appt.patientUserId || appt.clinicPatientId) e.currentTarget.style.opacity = '0.8'; }}
                                    onMouseLeave={e => { e.currentTarget.style.opacity = '1'; }}
                                    title={isPhysician && (appt.patientUserId || appt.clinicPatientId) ? 'Open patient file' : undefined}
                                >
                                    {isPhysician ? patientName : `Dr. ${doctorName}`}
                                </div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 2, marginTop: 3 }}>
                                    {patientEmail && (
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                            <Mail size={11} /> {patientEmail}
                                        </span>
                                    )}
                                    {patientPhone && (
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                            <Phone size={11} /> {patientPhone}
                                        </span>
                                    )}
                                </div>
                            </div>
                            {isPhysician && appt.patientUserId && (
                                <button
                                    onClick={() => navigate(`/patients/${appt.patientUserId}`)}
                                    style={{
                                        display: 'flex', alignItems: 'center', gap: 4,
                                        padding: '6px 12px', borderRadius: 8,
                                        border: '1px solid var(--border)', background: 'none',
                                        color: '#E0AA3E', fontSize: '0.75rem', fontWeight: 600,
                                        cursor: 'pointer', flexShrink: 0
                                    }}
                                >
                                    File <ChevronRight size={12} />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Detail rows */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <DetailRow icon={Building2} label="Clinic" value={clinicName} />
                        {!isPhysician && <DetailRow icon={Stethoscope} label="Doctor" value={`Dr. ${doctorName}`} />}
                        {appt.reason && <DetailRow icon={ClipboardList} label="Reason" value={appt.reason} />}
                        {appt.notes && appt.notes !== 'WALK_IN' && (
                            <DetailRow icon={User} label="Notes" value={appt.notes} />
                        )}
                        {appt.recurringGroupId && (
                            <DetailRow icon={Repeat} label="Recurring" value="Part of a recurring series" color="#3b82f6" />
                        )}
                    </div>

                    {/* Timestamps */}
                    {(appt.confirmedAt || appt.completedAt || appt.cancelledAt) && (
                        <div style={{
                            padding: '12px 14px', borderRadius: 10,
                            backgroundColor: 'rgba(255,255,255,0.03)',
                            border: '1px solid var(--border)',
                            display: 'flex', flexDirection: 'column', gap: 6
                        }}>
                            {appt.confirmedAt && <TimestampRow label="Confirmed" ts={appt.confirmedAt} color="#3b82f6" />}
                            {appt.completedAt && <TimestampRow label="Completed" ts={appt.completedAt} color="#22c55e" />}
                            {appt.cancelledAt && <TimestampRow label="Cancelled" ts={appt.cancelledAt} color="#ef4444" />}
                            {appt.cancelReason && (
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', paddingTop: 4, borderTop: '1px solid var(--border)', marginTop: 2 }}>
                                    Reason: {appt.cancelReason}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* ── Footer Actions ── */}
                <div style={{
                    padding: '16px 20px',
                    borderTop: '1px solid var(--border)',
                    display: 'flex', flexDirection: 'column', gap: 8,
                    flexShrink: 0
                }}>
                    {isPhysician && (
                        <>
                            {/* Start Visit — CONFIRMED only */}
                            {appt.status === 'CONFIRMED' && (
                                <button
                                    onClick={() => { onStartVisit(appt); onClose(); }}
                                    style={actionBtn('#22c55e')}
                                >
                                    <ClipboardList size={16} /> Start Visit
                                </button>
                            )}

                            {/* Confirm — PENDING only */}
                            {appt.status === 'PENDING' && (
                                <button onClick={() => { onConfirm(appt.id); onClose(); }} style={actionBtn('#3b82f6')}>
                                    <CheckCircle size={16} /> Confirm Appointment
                                </button>
                            )}

                            {/* Complete — CONFIRMED only */}
                            {appt.status === 'CONFIRMED' && (
                                <button onClick={() => { onComplete(appt.id); onClose(); }} style={actionBtn('#E0AA3E', '#000')}>
                                    <CheckCircle size={16} /> Mark as Completed
                                </button>
                            )}

                            {/* No-Show — CONFIRMED only */}
                            {appt.status === 'CONFIRMED' && (
                                <button onClick={() => { onNoShow(appt.id); onClose(); }} style={actionBtnOutline('#64748b')}>
                                    <AlertCircle size={16} /> Mark No-Show
                                </button>
                            )}

                            {/* Video — CONFIRMED only */}
                            {appt.status === 'CONFIRMED' && (
                                <button onClick={() => { onStartVideo(appt); onClose(); }} style={actionBtnOutline('#3b82f6')}>
                                    <Video size={16} /> Start Video Call
                                </button>
                            )}
                        </>
                    )}

                    {/* Patient actions */}
                    {!isPhysician && appt.status === 'CONFIRMED' && (
                        <button onClick={() => { navigate('/telemedicine'); onClose(); }} style={actionBtn('#3b82f6')}>
                            <Video size={16} /> Join Video Call
                        </button>
                    )}

                    {/* Cancel — both */}
                    {['PENDING', 'CONFIRMED'].includes(appt.status) && (
                        <button onClick={() => { onCancel(appt.id); onClose(); }} style={actionBtnOutline('#ef4444')}>
                            <XCircle size={16} /> Cancel Appointment
                        </button>
                    )}

                    {/* Delete — cancelled/completed/no-show */}
                    {onDelete && ['CANCELLED', 'COMPLETED', 'NO_SHOW'].includes(appt.status) && (
                        <button onClick={() => { onDelete(appt.id); onClose(); }} style={actionBtnOutline('#ef4444')}>
                            <Trash2 size={16} /> Delete Appointment
                        </button>
                    )}
                </div>
            </div>

            <style>{`
                @keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }
                @keyframes slideInRight { from { transform: translateX(100%) } to { transform: translateX(0) } }
            `}</style>
        </div>
    );
};

// ── Sub-components ──────────────────────────────────────────
const DetailRow = ({ icon: Icon, label, value, color }) => (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <div style={{
            width: 32, height: 32, borderRadius: 8, flexShrink: 0,
            background: `${color || '#E0AA3E'}12`,
            display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
            <Icon size={14} color={color || '#E0AA3E'} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px', marginBottom: 1 }}>
                {label}
            </div>
            <div style={{ fontSize: '0.88rem', color: 'var(--text-primary)', wordBreak: 'break-word' }}>
                {value}
            </div>
        </div>
    </div>
);

const TimestampRow = ({ label, ts, color }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '0.72rem', color, fontWeight: 600 }}>{label}</span>
        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            {new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </span>
    </div>
);

// ── Shared button styles ──────────────────────────────────────
const actionBtn = (bg, color = '#fff') => ({
    width: '100%', padding: '12px', borderRadius: 10, border: 'none',
    backgroundColor: bg, color,
    fontSize: '0.9rem', fontWeight: 700, cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8
});

const actionBtnOutline = (borderColor) => ({
    width: '100%', padding: '11px', borderRadius: 10,
    border: `1px solid ${borderColor}22`,
    backgroundColor: `${borderColor}08`, color: borderColor,
    fontSize: '0.88rem', fontWeight: 600, cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8
});

export default AppointmentDrawer;
