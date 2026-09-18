import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, CheckCheck, Calendar, MessageSquare, Pill, FileText, UserPlus, UserCheck, Zap, X, CreditCard, ClipboardList } from 'lucide-react';
import api from '../services/api';

const TYPE_CONFIG = {
    CONNECTION_REQUEST: { icon: UserPlus, color: '#a855f7', label: 'Connection' },
    CONNECTION_ACCEPTED: { icon: UserPlus, color: '#22c55e', label: 'Connection' },
    APPOINTMENT_BOOKED: { icon: Calendar, color: '#3b82f6', label: 'Appointment' },
    APPOINTMENT_CONFIRMED: { icon: Calendar, color: '#22c55e', label: 'Appointment' },
    APPOINTMENT_CANCELLED: { icon: Calendar, color: '#ef4444', label: 'Appointment' },
    APPOINTMENT_REMINDER: { icon: Calendar, color: '#f59e0b', label: 'Reminder' },
    NEW_APPOINTMENT_REQUEST: { icon: Calendar, color: '#3b82f6', label: 'Appointment' },
    VISIT_COMPLETED: { icon: FileText, color: '#22c55e', label: 'Visit' },
    PRESCRIPTION_SENT: { icon: Pill, color: '#E0AA3E', label: 'Prescription' },
    REFILL_REQUEST: { icon: Pill, color: '#a855f7', label: 'Refill' },
    REFILL_RESPONSE: { icon: Pill, color: '#22c55e', label: 'Refill' },
    MEDICATION_STOPPED: { icon: Pill, color: '#ef4444', label: 'Medication' },
    FOLLOW_UP_REMINDER: { icon: Zap, color: '#f59e0b', label: 'Follow-up' },
    MESSAGE_RECEIVED: { icon: MessageSquare, color: '#6366f1', label: 'Message' },
    LAB_RESULT_UPLOADED: { icon: FileText, color: '#0ea5e9', label: 'Lab Result' },
    DOCUMENT_SHARED: { icon: FileText, color: '#06b6d4', label: 'Document' },
    DOCUMENT_UPLOADED: { icon: FileText, color: '#0ea5e9', label: 'Document' },
    DOCUMENT_VIEWED: { icon: FileText, color: '#22c55e', label: 'Document' },
    DRUG_INTERACTION_ALERT: { icon: Pill, color: '#ef4444', label: 'Drug Alert' },
    FAMILY_HEALTH_ALERT: { icon: Bell, color: '#ec4899', label: 'Family' },
    PATIENT_ARRIVED: { icon: UserCheck, color: '#22c55e', label: 'Arrived' },
    INTAKE_NOTE_READY: { icon: FileText, color: '#f59e0b', label: 'Intake' },
    INTAKE_FORM_REQUEST: { icon: ClipboardList, color: '#8b5cf6', label: 'Intake Form' },
    INTAKE_FORM_COMPLETED: { icon: ClipboardList, color: '#22c55e', label: 'Intake Done' },
    PAYMENT_RECEIVED: { icon: CreditCard, color: '#22c55e', label: 'Payment' },
    PAYMENT_REFUNDED: { icon: CreditCard, color: '#f59e0b', label: 'Refund' },
    SYSTEM: { icon: Bell, color: '#64748b', label: 'System' },
};

const NotificationCenter = () => {
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const ref = useRef(null);

    // Navigate to the relevant page based on notification type
    const handleNotificationClick = (n) => {
        if (!n.isRead) markRead(n.id);
        const data = typeof n.data === 'string' ? (() => { try { return JSON.parse(n.data); } catch { return {}; } })() : (n.data || {});
        setOpen(false);

        // Helper: if already on the target page, force a re-navigation
        const goTo = (path, state) => {
            if (window.location.pathname === path) {
                // Already on this page — navigate with unique state to trigger useEffect/re-render
                navigate(path, { replace: true, state: { ...state, _t: Date.now() } });
                // Fallback: force page reload if React Router doesn't re-render
                window.dispatchEvent(new PopStateEvent('popstate'));
            } else {
                navigate(path, { state });
            }
        };

        switch (n.type) {
            case 'VISIT_COMPLETED':
            case 'PATIENT_FEEDBACK':
                if (data.visitId) navigate(`/visits/${data.visitId}`);
                else goTo('/visit-inbox');
                break;
            case 'PRESCRIPTION_SENT':
            case 'REFILL_REQUEST':
            case 'REFILL_RESPONSE':
            case 'MEDICATION_STOPPED':
            case 'DRUG_INTERACTION_ALERT':
                goTo('/prescriptions');
                break;
            case 'APPOINTMENT_BOOKED':
            case 'APPOINTMENT_CONFIRMED':
            case 'APPOINTMENT_CANCELLED':
            case 'APPOINTMENT_REMINDER':
            case 'NEW_APPOINTMENT_REQUEST':
            case 'PATIENT_ARRIVED':
            case 'INTAKE_NOTE_READY':
                goTo('/appointments', { highlightAppointment: data.appointmentId });
                break;
            case 'CONNECTION_REQUEST':
            case 'CONNECTION_ACCEPTED':
                goTo('/connections');
                break;
            case 'MESSAGE_RECEIVED':
                goTo('/messages');
                break;
            case 'FOLLOW_UP_REMINDER':
                if (data.visitId) navigate(`/visits/${data.visitId}`);
                else goTo('/appointments');
                break;
            case 'STAFF_JOINED':
                if (data.clinicId) navigate(`/clinics/${data.clinicId}`);
                break;
            case 'LAB_RESULT_UPLOADED':
                goTo('/health-vault');
                break;
            case 'DOCUMENT_SHARED':
            case 'DOCUMENT_UPLOADED':
                goTo('/messages');
                break;
            case 'DOCUMENT_VIEWED':
                goTo('/health-vault');
                break;
            case 'FAMILY_HEALTH_ALERT':
                goTo('/family');
                break;
            case 'PAYMENT_RECEIVED':
            case 'PAYMENT_REFUNDED':
                goTo('/payments');
                break;
            case 'INTAKE_FORM_REQUEST':
                if (data.token) navigate(`/intake/${data.token}`);
                else goTo('/health-profile');
                break;
            case 'INTAKE_FORM_COMPLETED':
                if (data.patientUserId) navigate(`/patients/${data.patientUserId}`);
                else goTo('/connections');
                break;
            default:
                // Fallback: check title for legacy 'SYSTEM' type payment notifications
                if (n.title && /payment/i.test(n.title)) {
                    goTo('/payments');
                }
                break;
        }
    };

    // Poll unread count
    useEffect(() => {
        const fetchCount = () => {
            api.get('/notifications/unread-count').then(r => setUnreadCount(r.data?.count || 0)).catch(() => {});
        };
        fetchCount();
        const interval = setInterval(fetchCount, 30000);
        return () => clearInterval(interval);
    }, []);

    // Fetch notifications when opened
    useEffect(() => {
        if (!open) return;
        setLoading(true);
        api.get('/notifications?limit=25')
            .then(r => setNotifications(r.data?.notifications || []))
            .catch(() => {})
            .finally(() => setLoading(false));
    }, [open]);

    // Close on click outside
    useEffect(() => {
        const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const markRead = async (id) => {
        try {
            await api.put(`/notifications/${id}/read`);
            setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
            setUnreadCount(prev => Math.max(0, prev - 1));
        } catch {}
    };

    const markAllRead = async () => {
        try {
            await api.put('/notifications/read-all');
            setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
            setUnreadCount(0);
        } catch {}
    };

    const timeAgo = (date) => {
        const diff = (Date.now() - new Date(date).getTime()) / 1000;
        if (diff < 60) return 'just now';
        if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
        if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
        return `${Math.floor(diff / 86400)}d ago`;
    };

    return (
        <div ref={ref} style={{ position: 'relative' }}>
            {/* Bell Button */}
            <button onClick={() => setOpen(!open)} style={{
                position: 'relative', background: 'none', border: 'none', cursor: 'pointer',
                padding: '8px', borderRadius: '8px', color: 'var(--text-muted)',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
                <Bell size={20} />
                {unreadCount > 0 && (
                    <span style={{
                        position: 'absolute', top: '2px', right: '2px',
                        width: '18px', height: '18px', borderRadius: '50%',
                        backgroundColor: '#ef4444', color: '#fff',
                        fontSize: '0.6rem', fontWeight: '800',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        border: '2px solid var(--bg-primary)'
                    }}>{unreadCount > 9 ? '9+' : unreadCount}</span>
                )}
            </button>

            {/* Dropdown Panel */}
            {open && (
                <div style={{
                    position: 'absolute', top: '100%', right: 0, marginTop: '8px',
                    width: '380px', maxHeight: '480px', overflow: 'auto',
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)', boxShadow: '0 12px 40px rgba(0,0,0,0.25)',
                    zIndex: 1000
                }}>
                    {/* Header */}
                    <div style={{
                        padding: '14px 16px', borderBottom: '1px solid var(--border)',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                    }}>
                        <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)' }}>Notifications</h3>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            {unreadCount > 0 && (
                                <button onClick={markAllRead} style={{
                                    background: 'none', border: 'none', cursor: 'pointer',
                                    color: '#E0AA3E', fontSize: '0.72rem', fontWeight: '600',
                                    display: 'flex', alignItems: 'center', gap: '3px'
                                }}><CheckCheck size={13} /> Mark All</button>
                            )}
                            <button onClick={() => setOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)' }}><X size={16} /></button>
                        </div>
                    </div>

                    {/* List */}
                    {loading ? (
                        <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-dim)', fontSize: '0.82rem' }}>Loading...</div>
                    ) : notifications.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '40px 24px' }}>
                            <Check size={32} color="#22c55e" style={{ marginBottom: '8px' }} />
                            <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>All caught up!</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>No new notifications</div>
                        </div>
                    ) : (
                        <div>
                            {notifications.map(n => {
                                const cfg = TYPE_CONFIG[n.type] || TYPE_CONFIG.SYSTEM;
                                const Icon = cfg.icon;
                                return (
                                    <button key={n.id} onClick={() => handleNotificationClick(n)} style={{
                                        width: '100%', display: 'flex', alignItems: 'flex-start', gap: '10px',
                                        padding: '12px 16px', border: 'none', cursor: 'pointer', textAlign: 'left',
                                        backgroundColor: n.isRead ? 'transparent' : 'rgba(224,170,62,0.03)',
                                        borderBottom: '1px solid var(--border)'
                                    }}>
                                        <div style={{
                                            width: '32px', height: '32px', borderRadius: '8px', flexShrink: 0,
                                            background: `${cfg.color}14`, display: 'flex', alignItems: 'center', justifyContent: 'center'
                                        }}>
                                            <Icon size={16} color={cfg.color} />
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontSize: '0.82rem', fontWeight: n.isRead ? '400' : '600', color: 'var(--text-primary)', lineHeight: '1.3' }}>
                                                {n.title}
                                            </div>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                {n.message}
                                            </div>
                                            <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)', marginTop: '3px' }}>
                                                {timeAgo(n.createdAt)}
                                            </div>
                                        </div>
                                        {!n.isRead && (
                                            <div style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#E0AA3E', flexShrink: 0, marginTop: '6px' }} />
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default NotificationCenter;
