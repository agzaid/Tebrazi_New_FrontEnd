import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Stethoscope, Pill, Users, Calendar,
    ChevronRight, Shield, Clock,
    AlertCircle, Baby, Bell, UserPlus, CheckCircle2,
    Activity, FolderOpen
} from 'lucide-react';
import patientApi from '../patientApi';
import HealthCardsSection from '../../components/HealthCardsSection';

/**
 * DashboardPage — the patient area home screen.
 *
 * Endpoints: GET /dashboard, GET /care-team?status=PENDING, GET /notifications/unread-count.
 */
const DashboardPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [user, setUser] = useState(null);
    const [notifCount, setNotifCount] = useState(0);
    const [pendingConns, setPendingConns] = useState(0);
    const [familyTab, setFamilyTab] = useState('family'); // 'family' | 'reminders'

    useEffect(() => {
        try {
            const userData = localStorage.getItem('user');
            if (userData) setUser(JSON.parse(userData));
        } catch { /* corrupt cache — the greeting falls back to "there" */ }
    }, []);

    const fetchDashboard = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const res = await patientApi.get('/dashboard');
            setData(res.data);
        } catch {
            setError(t('patient.dashboard.loadFailed', 'Failed to load dashboard'));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => { fetchDashboard(); }, [fetchDashboard]);

    useEffect(() => {
        patientApi.get('/care-team', { params: { status: 'PENDING' } })
            .then(r => setPendingConns(Array.isArray(r.data) ? r.data.length : 0))
            .catch(() => { /* badge stays at 0 */ });
        patientApi.get('/notifications/unread-count')
            .then(r => setNotifCount(r.data?.count || 0))
            .catch(() => { /* badge stays at 0 */ });
    }, []);

    // ── Loading ──────────────────────────────────────────────
    if (loading) {
        return (
            <div style={s.page}>
                <div style={{ ...s.skeleton, height: 56, marginBottom: 24 }} />
                <div style={{ ...s.skeleton, height: 80, marginBottom: 16 }} />
                <div style={{ ...s.skeleton, height: 120, marginBottom: 16 }} />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                    <div style={{ ...s.skeleton, height: 200 }} />
                    <div style={{ ...s.skeleton, height: 200 }} />
                </div>
                <style>{`@keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.55; } }`}</style>
            </div>
        );
    }

    // ── Error ────────────────────────────────────────────────
    if (error) {
        return (
            <div style={s.page}>
                <div style={{ ...s.card, textAlign: 'center', padding: '48px 24px' }}>
                    <AlertCircle size={36} style={{ color: '#ef4444' }} />
                    <p style={{ color: 'var(--text-muted)', marginTop: 12 }}>{error}</p>
                    <button onClick={fetchDashboard} style={s.primaryBtn}>
                        {t('common.tryAgain', 'Try Again')}
                    </button>
                </div>
            </div>
        );
    }

    // ── Derived data ─────────────────────────────────────────
    const stats     = data?.stats || {};
    const greeting  = getGreeting(t);
    const dateStr   = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    const firstName = (user?.displayName || data?.profile?.name || '').split(' ')[0] || t('patient.dashboard.there', 'there');

    const followUps        = data?.upcomingFollowUps || [];
    const overdueFollowUps = followUps.filter(f => f.isOverdue);
    const actionItems = overdueFollowUps.map(fu => ({
        icon: Calendar, color: '#f59e0b',
        title: t('patient.dashboard.overdueFollowUp', 'Overdue follow-up'),
        sub: `${fu.doctorName} · ${fu.chiefComplaint || t('patient.dashboard.followUp', 'Follow-up')}`,
        onClick: () => navigate('/visit-inbox')
    })).slice(0, 4);

    // Profile completion — the dashboard profile card carries exactly these three.
    const profileFields = ['bloodType', 'gender', 'dateOfBirth'];
    const profileFilled = profileFields.filter(f => {
        const v = data?.profile?.[f];
        return v !== undefined && v !== null && v !== '';
    }).length;
    const profilePct = Math.round((profileFilled / profileFields.length) * 100);

    const appointments = data?.upcomingAppointments || [];
    const doctors      = deduplicateDoctors(data?.doctors || []);
    const medications  = data?.medications || [];
    const family       = data?.familyMembers || [];
    const reminders    = data?.reminders || [];

    // ── Render ───────────────────────────────────────────────
    return (
        <div style={s.page}>

            {/* ── 1. HEADER ── */}
            <div style={s.header}>
                <div>
                    <h1 style={s.greeting}>{greeting}, {firstName} 👋</h1>
                    <p style={s.dateLabel}>{dateStr}</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                        onClick={() => navigate('/health-alerts')}
                        style={s.headerBtn}
                        title={t('patient.dashboard.alerts', 'Health alerts')}
                    >
                        <Bell size={16} />
                        {notifCount > 0 && <span style={s.badgeDot} />}
                    </button>
                </div>
            </div>

            {/* ── 2. PENDING CONNECTIONS BANNER ── */}
            {pendingConns > 0 && (
                <div onClick={() => navigate('/connections')} style={s.connBanner}>
                    <UserPlus size={14} style={{ color: '#E0AA3E', flexShrink: 0 }} />
                    <span style={{ fontSize: '0.82rem', color: '#E0AA3E', fontWeight: 600 }}>
                        {pendingConns} {pendingConns > 1
                            ? t('patient.dashboard.pendingRequests', 'pending connection requests')
                            : t('patient.dashboard.pendingRequest', 'pending connection request')}
                    </span>
                    <ChevronRight size={14} style={{ color: '#E0AA3E', marginLeft: 'auto' }} />
                </div>
            )}

            {/* ── 3. NEEDS ATTENTION ── */}
            {actionItems.length > 0 && (
                <div style={s.card}>
                    <div style={s.cardHeader}>
                        <span style={s.cardTitle}>{t('patient.dashboard.needsAttention', 'Needs attention')}</span>
                        <span style={{ ...s.badge, background: 'rgba(239,68,68,0.12)', color: '#ef4444' }}>
                            {actionItems.length}
                        </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {actionItems.map((item, i) => {
                            const Icon = item.icon;
                            return (
                                <div key={i} style={s.attentionRow} onClick={item.onClick}>
                                    <div style={{ ...s.attentionDot, background: `${item.color}20`, color: item.color }}>
                                        <Icon size={14} />
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={s.rowTitle}>{item.title}</div>
                                        <div style={s.rowSub}>{item.sub}</div>
                                    </div>
                                    <ChevronRight size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* ── 4. UPCOMING APPOINTMENTS ── */}
            {appointments.length > 0 && (
                <div style={s.card}>
                    <div style={s.cardHeader}>
                        <span style={s.cardTitle}>{t('patient.dashboard.upcoming', 'Upcoming')}</span>
                        <button style={s.viewAllBtn} onClick={() => navigate('/appointments')}>
                            {t('common.viewAll', 'View all')} <ChevronRight size={13} />
                        </button>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {appointments.slice(0, 3).map((appt, i, shown) => {
                            const isVideo = appt.type === 'VIDEO' || appt.type === 'TELEMEDICINE';
                            const isLast  = i === shown.length - 1;
                            return (
                                <div key={appt.id || i}>
                                    <div style={s.apptRow} onClick={() => navigate('/appointments')}>
                                        <div style={{ ...s.avatarCircle, width: 38, height: 38, fontSize: '1rem' }}>
                                            {(appt.doctorName || '?').charAt(0)}
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={s.rowTitle}>
                                                Dr. {appt.doctorName || t('patient.dashboard.doctor', 'Doctor')}
                                                {isVideo
                                                    ? <span style={{ ...s.typePill, background: 'rgba(168,85,247,0.12)', color: '#a855f7', marginLeft: 6 }}>📹 Video</span>
                                                    : <span style={{ ...s.typePill, background: 'rgba(34,197,94,0.12)', color: '#22c55e', marginLeft: 6 }}>🏥 In-Person</span>
                                                }
                                            </div>
                                            <div style={s.rowSub}>
                                                {formatDate(appt.appointmentDate)}
                                                {appt.startTime ? ` · ${appt.startTime}` : ''}
                                                {appt.clinicName ? ` · ${appt.clinicName}` : ''}
                                            </div>
                                        </div>
                                        <ChevronRight size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                                    </div>
                                    {!isLast && <div style={s.divider} />}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* ── 5. QUICK ACTIONS BAR ── */}
            <div style={s.quickBar}>
                {[
                    { icon: Calendar,   label: t('patient.nav.appointments', 'Appointments'), path: '/appointments', color: '#E0AA3E' },
                    { icon: Bell,       label: t('patient.nav.reminders', 'Reminders'),       path: '/reminders',    color: '#a855f7' },
                    { icon: Activity,   label: t('patient.nav.healthChat', 'AI Chat'),        path: '/health-chat',  color: '#22c55e' },
                    { icon: FolderOpen, label: t('patient.nav.vault', 'Vault'),               path: '/health-vault', color: '#3b82f6' },
                ].map(({ icon: Icon, label, path, color }) => (
                    <button key={path} style={s.quickBtn} onClick={() => navigate(path)}>
                        <Icon size={15} style={{ color }} />
                        <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-main)' }}>{label}</span>
                    </button>
                ))}
            </div>

            {/* ── 6. STAT CHIPS ── */}
            <div style={s.card}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0 }}>
                    {[
                        { value: stats.totalDoctors      || 0, label: t('patient.dashboard.careTeam', 'Care Team'),  color: '#E0AA3E', path: '/connections'   },
                        { value: stats.activeMedications || 0, label: t('patient.dashboard.activeMeds', 'Active Meds'), color: '#3b82f6', path: '/prescriptions' },
                        { value: stats.totalVisits       || 0, label: t('patient.dashboard.visits', 'Visits'),       color: '#22c55e', path: '/visit-inbox'   },
                        { value: stats.familyMembers     || 0, label: t('patient.dashboard.family', 'Family'),       color: '#a855f7', path: '/family'        },
                    ].map(({ value, label, color, path }, i, arr) => (
                        <button
                            key={path}
                            style={{
                                ...s.statChip,
                                borderRight: i < arr.length - 1 ? '1px solid var(--border, #333)' : 'none',
                            }}
                            onClick={() => navigate(path)}
                        >
                            <span style={{ fontSize: '1.4rem', fontWeight: 700, color }}>{value}</span>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>{label}</span>
                        </button>
                    ))}
                </div>
                {/* Profile completion line */}
                {profilePct < 80 && (
                    <div onClick={() => navigate('/health-profile')} style={{ cursor: 'pointer', marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border, #333)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                <CheckCircle2 size={12} style={{ color: '#E0AA3E', marginRight: 4, verticalAlign: 'middle' }} />
                                {t('patient.dashboard.completeProfile', 'Complete your health profile')}
                            </span>
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#E0AA3E' }}>{profilePct}%</span>
                        </div>
                        <div style={{ height: 3, borderRadius: 2, background: 'var(--border, #333)' }}>
                            <div style={{ height: '100%', borderRadius: 2, background: 'linear-gradient(90deg, #E0AA3E, #f59e0b)', width: `${profilePct}%`, transition: 'width 600ms ease' }} />
                        </div>
                    </div>
                )}
            </div>

            {/* ── 7. HEALTH CARDS WIDGET ── */}
            <div style={{ padding: '16px 20px', borderRadius: '14px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-main)' }}>
                        📊 {t('patient.dashboard.healthCards', 'My Health Cards')}
                    </span>
                    <button onClick={() => navigate('/health-profile')} style={{ background: 'none', border: 'none', color: 'var(--primary, #E0AA3E)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}>
                        {t('patient.dashboard.manage', 'Manage')} →
                    </button>
                </div>
                <HealthCardsSection compact={true} />
            </div>

            {/* ── 8. WIDGET GRID ── */}
            <div style={s.widgetGrid}>

                {/* Care Team */}
                <div style={s.card}>
                    <div style={s.cardHeader}>
                        <span style={s.cardTitle}>
                            <Stethoscope size={15} style={{ color: 'var(--primary, #E0AA3E)', marginRight: 6, verticalAlign: 'middle' }} />
                            {t('patient.dashboard.myCareTeam', 'My Care Team')}
                        </span>
                        <button style={s.viewAllBtn} onClick={() => navigate('/connections')}>
                            {t('common.viewAll', 'View all')} <ChevronRight size={13} />
                        </button>
                    </div>
                    {doctors.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            {doctors.slice(0, 4).map((doc, i) => (
                                <div key={doc.id || i} style={s.listRow} onClick={() => navigate('/connections')}>
                                    <div style={s.avatarCircle}>{(doc.name || '?').charAt(0)}</div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={s.rowTitle}>
                                            {doc.name}
                                            {doc.verified && <Shield size={12} style={{ color: '#E0AA3E', marginLeft: 5 }} />}
                                        </div>
                                        <div style={s.rowSub}>{doc.specialty || t('patient.dashboard.general', 'General')}</div>
                                    </div>
                                    <ChevronRight size={14} style={{ color: 'var(--text-muted)' }} />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <EmptyState
                            icon={Stethoscope}
                            message={t('patient.dashboard.noDoctors', 'No doctors connected')}
                            action={t('patient.dashboard.findDoctor', 'Find a Doctor')}
                            onAction={() => navigate('/connections')}
                        />
                    )}
                </div>

                {/* Active Medications */}
                <div style={s.card}>
                    <div style={s.cardHeader}>
                        <span style={s.cardTitle}>
                            <Pill size={15} style={{ color: 'var(--primary, #E0AA3E)', marginRight: 6, verticalAlign: 'middle' }} />
                            {t('patient.dashboard.activeMedications', 'Active Medications')}
                        </span>
                        <button style={s.viewAllBtn} onClick={() => navigate('/prescriptions')}>
                            {t('common.viewAll', 'View all')} <ChevronRight size={13} />
                        </button>
                    </div>
                    {medications.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            {medications.slice(0, 4).map((med, i) => {
                                const isPrescribed = med.source === 'PRESCRIBED';
                                return (
                                    <div key={med.id || i} style={s.listRow} onClick={() => navigate('/prescriptions')}>
                                        <div style={{ ...s.avatarCircle, background: isPrescribed ? 'rgba(34,197,94,0.12)' : 'rgba(59,130,246,0.12)', color: isPrescribed ? '#22c55e' : '#3b82f6' }}>
                                            <Pill size={14} />
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={s.rowTitle}>
                                                {med.drugName}
                                                <span style={{ ...s.typePill, background: isPrescribed ? 'rgba(34,197,94,0.12)' : 'rgba(59,130,246,0.12)', color: isPrescribed ? '#22c55e' : '#3b82f6', marginLeft: 6 }}>
                                                    {isPrescribed ? 'Rx' : 'OTC'}
                                                </span>
                                            </div>
                                            <div style={s.rowSub}>
                                                {[med.dosage, med.frequency].filter(Boolean).join(' · ') || t('patient.dashboard.asPrescribed', 'As prescribed')}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <EmptyState
                            icon={Pill}
                            message={t('patient.dashboard.noMeds', 'No active medications')}
                            action={t('patient.dashboard.addMeds', 'Add Medication')}
                            onAction={() => navigate('/health-profile')}
                        />
                    )}
                </div>

                {/* Follow-Ups Due */}
                <div style={s.card}>
                    <div style={s.cardHeader}>
                        <span style={s.cardTitle}>
                            <Clock size={15} style={{ color: 'var(--primary, #E0AA3E)', marginRight: 6, verticalAlign: 'middle' }} />
                            {t('patient.dashboard.followUpsDue', 'Follow-Ups Due')}
                        </span>
                        <button style={s.viewAllBtn} onClick={() => navigate('/visit-inbox')}>
                            {t('common.viewAll', 'View all')} <ChevronRight size={13} />
                        </button>
                    </div>
                    {followUps.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            {followUps.slice(0, 4).map((fu, i) => {
                                const daysUntil = Math.ceil((new Date(fu.followUpDate) - Date.now()) / 86400000);
                                const isOverdue = fu.isOverdue ?? daysUntil < 0;
                                const urgColor  = isOverdue ? '#ef4444' : daysUntil <= 7 ? '#f59e0b' : '#22c55e';
                                return (
                                    <div key={fu.visitId || i} style={s.listRow} onClick={() => navigate('/visit-inbox')}>
                                        <div style={{ ...s.avatarCircle, background: `${urgColor}15`, color: urgColor }}>
                                            {isOverdue ? <AlertCircle size={14} /> : <Clock size={14} />}
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={s.rowTitle}>
                                                {fu.doctorName}
                                                {isOverdue && <span style={{ ...s.typePill, background: '#ef4444', color: '#fff', marginLeft: 6 }}>OVERDUE</span>}
                                            </div>
                                            <div style={s.rowSub}>
                                                {fu.chiefComplaint || t('patient.dashboard.followUp', 'Follow-up')} · {isOverdue ? `${Math.abs(daysUntil)}d ago` : `in ${daysUntil}d`}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <EmptyState icon={Clock} message={t('patient.dashboard.noFollowUps', 'No follow-ups due')} />
                    )}
                </div>

                {/* Family + Reminders (tabbed) */}
                <div style={s.card}>
                    <div style={s.cardHeader}>
                        <div style={{ display: 'flex', gap: 0, background: 'var(--bg-page, #111)', borderRadius: 8, padding: 2 }}>
                            <button
                                style={{ ...s.tabBtn, ...(familyTab === 'family' ? s.tabActive : {}) }}
                                onClick={() => setFamilyTab('family')}
                            >
                                <Users size={13} /> {t('patient.dashboard.family', 'Family')}
                            </button>
                            <button
                                style={{ ...s.tabBtn, ...(familyTab === 'reminders' ? s.tabActive : {}) }}
                                onClick={() => setFamilyTab('reminders')}
                            >
                                <Bell size={13} /> {t('patient.nav.reminders', 'Reminders')}
                                {reminders.length > 0 && <span style={{ ...s.badge, marginLeft: 4 }}>{reminders.length}</span>}
                            </button>
                        </div>
                        <button style={s.viewAllBtn} onClick={() => navigate(familyTab === 'family' ? '/family' : '/reminders')}>
                            {t('common.viewAll', 'View all')} <ChevronRight size={13} />
                        </button>
                    </div>

                    {familyTab === 'family' ? (
                        family.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                {family.slice(0, 4).map((member, i) => (
                                    <div key={member.id || i} style={s.listRow} onClick={() => navigate('/family')}>
                                        <div style={{ ...s.avatarCircle, background: 'rgba(168,85,247,0.12)', color: '#a855f7' }}>
                                            {member.relation === 'CHILD' ? <Baby size={14} /> : (member.name || '?').charAt(0)}
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={s.rowTitle}>{member.name}</div>
                                            <div style={s.rowSub}>
                                                {titleCase(member.relation)}
                                                {member.visitsCount > 0 && ` · ${member.visitsCount} visit${member.visitsCount > 1 ? 's' : ''}`}
                                            </div>
                                        </div>
                                        <ChevronRight size={14} style={{ color: 'var(--text-muted)' }} />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <EmptyState
                                icon={Users}
                                message={t('patient.dashboard.noFamily', 'No family members added')}
                                action={t('patient.dashboard.addFamily', 'Add Family')}
                                onAction={() => navigate('/family')}
                            />
                        )
                    ) : (
                        reminders.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                {reminders.slice(0, 4).map((r, i) => (
                                    <div key={r.id || i} style={s.listRow} onClick={() => navigate('/reminders')}>
                                        <div style={{ ...s.avatarCircle, background: 'rgba(245,158,11,0.12)', color: '#f59e0b' }}>
                                            <Bell size={14} />
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={s.rowTitle}>{r.title}</div>
                                            {r.dueDate && <div style={s.rowSub}>{formatDate(r.dueDate)}</div>}
                                        </div>
                                        <ChevronRight size={14} style={{ color: 'var(--text-muted)' }} />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <EmptyState
                                icon={Bell}
                                message={t('patient.dashboard.noReminders', 'No active reminders')}
                                action={t('patient.dashboard.setReminder', 'Set Reminder')}
                                onAction={() => navigate('/reminders')}
                            />
                        )
                    )}
                </div>

            </div>
        </div>
    );
};

// ── Sub-components ────────────────────────────────────────

const EmptyState = ({ icon: Icon, message, action, onAction }) => (
    <div style={{ textAlign: 'center', padding: '28px 16px' }}>
        <Icon size={28} style={{ color: 'var(--text-muted)', opacity: 0.4 }} />
        <p style={{ color: 'var(--text-muted)', margin: '8px 0 0', fontSize: '0.85rem' }}>{message}</p>
        {action && (
            <button onClick={onAction} style={{
                marginTop: 12, padding: '6px 18px', borderRadius: 8,
                border: '1px solid var(--primary, #E0AA3E)', background: 'transparent',
                color: 'var(--primary, #E0AA3E)', cursor: 'pointer', fontWeight: 600, fontSize: '0.82rem'
            }}>{action}</button>
        )}
    </div>
);

// ── Helpers ───────────────────────────────────────────────

function getGreeting(t) {
    const h = new Date().getHours();
    if (h < 12) return t('patient.dashboard.goodMorning', 'Good morning');
    if (h < 18) return t('patient.dashboard.goodAfternoon', 'Good afternoon');
    return t('patient.dashboard.goodEvening', 'Good evening');
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d)) return '';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function titleCase(value) {
    if (!value) return '';
    return value.charAt(0) + value.slice(1).toLowerCase();
}

function deduplicateDoctors(doctors) {
    const seen = new Set();
    return doctors.filter(d => { if (seen.has(d.id)) return false; seen.add(d.id); return true; });
}

// ── Styles ────────────────────────────────────────────────

const s = {
    page: {
        padding: '24px',
        maxWidth: '960px',
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
    },
    skeleton: {
        borderRadius: 12,
        background: 'var(--bg-surface, #1C1C1C)',
        animation: 'pulse 1.5s ease-in-out infinite',
    },
    header: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 4,
    },
    greeting: {
        fontSize: '1.45rem',
        fontWeight: 600,
        color: 'var(--text-main)',
        margin: 0,
        letterSpacing: '-0.02em',
    },
    dateLabel: {
        fontSize: '0.82rem',
        color: 'var(--text-muted)',
        marginTop: 3,
    },
    headerBtn: {
        position: 'relative',
        width: 34, height: 34,
        borderRadius: 9,
        border: '1px solid var(--border, #333)',
        background: 'none',
        color: 'var(--text-muted)',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
    },
    badgeDot: {
        position: 'absolute', top: 5, right: 5,
        width: 7, height: 7, borderRadius: '50%',
        background: '#ef4444',
        border: '1.5px solid var(--bg-surface, #1C1C1C)',
    },
    connBanner: {
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '10px 16px', borderRadius: 10,
        background: 'rgba(224,170,62,0.06)',
        border: '1px solid rgba(224,170,62,0.25)',
        cursor: 'pointer',
    },
    card: {
        background: 'var(--bg-surface, #1C1C1C)',
        border: '1px solid var(--border, #333)',
        borderRadius: 14,
        padding: '16px 18px',
    },
    cardHeader: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    cardTitle: {
        fontSize: '0.92rem',
        fontWeight: 600,
        color: 'var(--text-main)',
        display: 'flex',
        alignItems: 'center',
    },
    viewAllBtn: {
        display: 'flex', alignItems: 'center', gap: 2,
        background: 'none', border: 'none',
        color: 'var(--primary, #E0AA3E)', fontSize: '0.78rem',
        cursor: 'pointer', fontWeight: 500, padding: 0,
    },
    badge: {
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        minWidth: 18, height: 18, borderRadius: 9,
        background: 'rgba(239,68,68,0.12)', color: '#ef4444',
        fontSize: '0.65rem', fontWeight: 700, padding: '0 5px',
    },
    attentionRow: {
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '9px 0', cursor: 'pointer',
        borderLeft: '2px solid #E0AA3E',
        paddingLeft: 12, borderRadius: 2,
    },
    attentionDot: {
        width: 28, height: 28, borderRadius: 7,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0,
    },
    apptRow: {
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '10px 0', cursor: 'pointer',
    },
    divider: {
        height: 1, background: 'var(--border, #333)',
    },
    quickBar: {
        display: 'flex',
        gap: 8,
        flexWrap: 'wrap',
    },
    quickBtn: {
        flex: 1,
        minWidth: 100,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        gap: 7, padding: '10px 12px',
        background: 'var(--bg-surface, #1C1C1C)',
        border: '1px solid var(--border, #333)',
        borderRadius: 10, cursor: 'pointer',
        transition: 'background 0.15s',
    },
    statChip: {
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        padding: '12px 8px', gap: 2,
        background: 'none', border: 'none',
        cursor: 'pointer',
    },
    avatarCircle: {
        width: 36, height: 36, borderRadius: 10,
        background: 'rgba(224,170,62,0.12)', color: '#E0AA3E',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontWeight: 700, fontSize: '0.85rem', flexShrink: 0,
    },
    listRow: {
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '9px 6px', borderRadius: 9,
        cursor: 'pointer', transition: 'background 0.12s',
    },
    rowTitle: {
        fontSize: '0.875rem', fontWeight: 600,
        color: 'var(--text-main)',
        display: 'flex', alignItems: 'center',
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
    },
    rowSub: {
        fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 1,
    },
    typePill: {
        fontSize: '0.62rem', padding: '1px 6px',
        borderRadius: 5, fontWeight: 700, flexShrink: 0,
    },
    tabBtn: {
        display: 'flex', alignItems: 'center', gap: 4,
        padding: '4px 10px', borderRadius: 6,
        background: 'none', border: 'none',
        fontSize: '0.78rem', fontWeight: 500,
        color: 'var(--text-muted)', cursor: 'pointer',
        transition: 'all 0.15s',
    },
    tabActive: {
        background: 'var(--bg-surface, #1C1C1C)',
        color: 'var(--text-main)',
        fontWeight: 600,
    },
    widgetGrid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
        gap: 14,
    },
    primaryBtn: {
        marginTop: 16, padding: '9px 24px',
        borderRadius: 8, background: 'var(--primary, #E0AA3E)',
        color: '#000', border: 'none', fontWeight: 600,
        cursor: 'pointer', fontSize: '0.88rem',
    },
};

export default DashboardPage;
