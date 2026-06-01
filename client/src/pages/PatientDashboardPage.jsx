import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Stethoscope, Pill, FileText, Users, Calendar, Upload,
    MessageSquare, Heart, ChevronRight, Shield, Clock, Activity,
    AlertCircle, Baby, FlaskConical, Bell, Video, UserPlus, Download,
    Building2, CheckCircle2
} from 'lucide-react';
import api from '../services/api';

const PatientDashboardPage = () => {
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [user, setUser] = useState(null);
    // Tier 1: G1+G2 notification + message counts
    const [unreadMsgs, setUnreadMsgs] = useState(0);
    const [notifCount, setNotifCount] = useState(0);
    // Tier 2: G5 pending connections
    const [pendingConns, setPendingConns] = useState(0);

    useEffect(() => {
        const userData = localStorage.getItem('user');
        if (userData) setUser(JSON.parse(userData));
    }, []);

    const fetchDashboard = useCallback(async () => {
        try {
            setLoading(true);
            const res = await api.get('/patients/dashboard');
            setData(res.data);
        } catch (err) {
            setError('Failed to load dashboard');
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchDashboard(); }, [fetchDashboard]);

    // Tier 1: G1+G2 fetch notification + message counts
    useEffect(() => {
        api.get('/messages/unread-count').then(r => setUnreadMsgs(r.data?.count || 0)).catch(() => {});
        api.get('/notifications?unread=true&limit=1').then(r => {
            const n = r.data || [];
            setNotifCount(Array.isArray(n) ? n.length : 0);
        }).catch(() => {});
        // Tier 2: G5 pending connections
        api.get('/connections?status=PENDING').then(r => {
            setPendingConns(Array.isArray(r.data) ? r.data.length : 0);
        }).catch(() => {});
    }, []);

    if (loading) {
        return (
            <div style={styles.container}>
                <div style={styles.skeletonHeader} />
                <div style={styles.statsGrid}>
                    {[1,2,3,4].map(i => <div key={i} style={styles.skeletonCard} />)}
                </div>
                <div style={styles.widgetGrid}>
                    <div style={styles.skeletonWidget} />
                    <div style={styles.skeletonWidget} />
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div style={styles.container}>
                <div style={styles.errorCard}>
                    <AlertCircle size={40} style={{ color: 'var(--error, #ef4444)' }} />
                    <h2 style={{ color: 'var(--text-main)', marginTop: '12px' }}>{error}</h2>
                    <button onClick={fetchDashboard} style={styles.retryBtn}>Try Again</button>
                </div>
            </div>
        );
    }

    const stats = data?.stats || {};
    const greeting = getGreeting();
    const dateStr = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

    // Tier 2: G4 profile completion
    const profileFields = ['bloodType', 'gender', 'dateOfBirth', 'allergiesCount', 'conditionsCount', 'emergencyContact'];
    const profileFilled = profileFields.filter(f => data?.profile?.[f]).length;
    const profilePct = Math.round((profileFilled / profileFields.length) * 100);

    return (
        <div style={styles.container}>
            {/* Header — G9: date context, G1+G2: notification + message badges */}
            <div style={styles.header}>
                <div>
                    <h1 style={styles.title}>
                        {greeting}, {user?.displayName?.split(' ')[0] || 'there'} 👋
                    </h1>
                    <p style={styles.subtitle}>{dateStr}</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {/* G2: Unread messages */}
                    {unreadMsgs > 0 && (
                        <button onClick={() => navigate('/messages')} style={{ position: 'relative', width: 36, height: 36, borderRadius: 10, border: '1px solid var(--border, #333)', background: 'none', color: '#3b82f6', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }} title={`${unreadMsgs} unread messages`}>
                            <MessageSquare size={16} />
                            <span style={{ position: 'absolute', top: 4, right: 4, minWidth: 14, height: 14, borderRadius: '50%', backgroundColor: '#ef4444', color: '#fff', fontSize: '0.55rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1.5px solid var(--bg-surface, #1C1C1C)' }}>{unreadMsgs > 9 ? '9+' : unreadMsgs}</span>
                        </button>
                    )}
                    {/* G1: Notifications */}
                    <button onClick={() => navigate('/notifications')} style={{ position: 'relative', width: 36, height: 36, borderRadius: 10, border: '1px solid var(--border, #333)', background: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }} title="Notifications">
                        <Bell size={16} />
                        {notifCount > 0 && <span style={{ position: 'absolute', top: 5, right: 5, width: 8, height: 8, borderRadius: '50%', backgroundColor: '#ef4444', border: '1.5px solid var(--bg-surface, #1C1C1C)' }} />}
                    </button>
                    {/* Blood type badge */}
                    {data?.profile?.bloodType && (
                        <div style={styles.bloodBadge}>
                            <Heart size={14} />
                            <span>{data.profile.bloodType}</span>
                        </div>
                    )}
                </div>
            </div>

            {/* G5: Pending connection requests */}
            {pendingConns > 0 && (
                <div onClick={() => navigate('/connections')} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderRadius: 10, backgroundColor: 'rgba(224,170,62,0.06)', border: '1px solid rgba(224,170,62,0.2)', marginBottom: 16, cursor: 'pointer' }}>
                    <UserPlus size={15} color="#E0AA3E" />
                    <span style={{ fontSize: '0.82rem', color: '#E0AA3E', fontWeight: 600 }}>{pendingConns} pending connection request{pendingConns > 1 ? 's' : ''}</span>
                    <ChevronRight size={14} color="#E0AA3E" style={{ marginLeft: 'auto' }} />
                </div>
            )}

            {/* G4: Profile completion bar */}
            {profilePct < 100 && (
                <div onClick={() => navigate('/health-profile')} style={{ padding: '14px 18px', borderRadius: 12, background: 'var(--bg-surface, #1C1C1C)', border: '1px solid var(--border, #333)', marginBottom: 16, cursor: 'pointer' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <CheckCircle2 size={14} color="#E0AA3E" /> Complete Your Health Profile
                        </span>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#E0AA3E' }}>{profilePct}%</span>
                    </div>
                    <div style={{ height: 4, borderRadius: 2, backgroundColor: 'var(--border, #333)' }}>
                        <div style={{ height: '100%', borderRadius: 2, background: 'linear-gradient(90deg, #E0AA3E, #f59e0b)', width: `${profilePct}%`, transition: 'width 600ms ease' }} />
                    </div>
                </div>
            )}

            {/* Stats Cards */}
            <div style={styles.statsGrid}>
                <StatCard icon={Stethoscope} label="My Doctors" value={stats.totalDoctors || 0} color="#E0AA3E" onClick={() => navigate('/connections')} />
                <StatCard icon={FileText} label="Total Visits" value={stats.totalVisits || 0} color="#22c55e" onClick={() => navigate('/visits')} />
                <StatCard icon={Pill} label="Active Meds" value={stats.activeMedications || 0} color="#3b82f6" onClick={() => navigate('/prescriptions')} />
                <StatCard icon={Users} label="Family Members" value={stats.familyMembers || 0} color="#a855f7" onClick={() => navigate('/family')} />
            </div>

            {/* Two Column Layout */}
            <div style={styles.widgetGrid}>
                {/* Left Column */}
                <div style={styles.column}>
                    {/* My Doctors */}
                    <WidgetCard title="My Doctors" icon={Stethoscope} onViewAll={() => navigate('/connections')}>
                        {data?.doctors?.length > 0 ? (
                            <div style={styles.listContainer}>
                                {deduplicateDoctors(data.doctors).map((doc, i) => (
                                    <div key={i} style={styles.listItem}>
                                        <div style={styles.avatarCircle}>
                                            {doc.name.charAt(0)}
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={styles.listItemTitle}>
                                                {doc.name}
                                                {doc.verified && (
                                                    <Shield size={14} style={{ color: '#E0AA3E', marginLeft: '6px', flexShrink: 0 }} />
                                                )}
                                            </div>
                                            <div style={styles.listItemSub}>{doc.specialty}</div>
                                        </div>
                                        <div style={{ ...styles.tag, background: 'rgba(224,170,62,0.15)', color: '#E0AA3E' }}>
                                            {doc.forMember}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <EmptyState icon={Stethoscope} message="No doctors connected yet" action="Find a Doctor" onAction={() => navigate('/connections')} />
                        )}
                    </WidgetCard>

                    {/* Upcoming Appointments (PA2) — g4: appointment type badge */}
                    <WidgetCard title="Upcoming Appointments" icon={Calendar} onViewAll={() => navigate('/appointments')}>
                        {data?.upcomingAppointments?.length > 0 ? (
                            <div style={styles.listContainer}>
                                {data.upcomingAppointments.slice(0, 4).map((appt, i) => {
                                    const isVideo = appt.type === 'VIDEO' || appt.type === 'TELEMEDICINE';
                                    return (
                                        <div key={i} style={styles.listItem} onClick={() => navigate('/appointments')}>
                                            <div style={{ ...styles.avatarCircle, background: isVideo ? 'rgba(236,72,153,0.15)' : 'rgba(224,170,62,0.15)', color: isVideo ? '#ec4899' : '#E0AA3E' }}>
                                                {isVideo ? <Video size={16} /> : <Calendar size={16} />}
                                            </div>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={styles.listItemTitle}>
                                                    {appt.doctorName || 'Appointment'}
                                                    {isVideo && <span style={{ marginLeft: 6, fontSize: '0.6rem', padding: '1px 6px', borderRadius: 6, backgroundColor: 'rgba(236,72,153,0.12)', color: '#ec4899', fontWeight: 700 }}>VIDEO</span>}
                                                </div>
                                                <div style={styles.listItemSub}>
                                                    {appt.clinicName || 'Clinic'} • {appt.startTime || ''}
                                                </div>
                                            </div>
                                            <div style={styles.dateLabel}>
                                                {formatDate(appt.appointmentDate)}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <EmptyState icon={Calendar} message="No upcoming appointments" action="Book Now" onAction={() => navigate('/appointments')} />
                        )}
                    </WidgetCard>

                    {/* Recent Visits */}
                    <WidgetCard title="Recent Visits" icon={FileText} onViewAll={() => navigate('/visits')}>
                        {data?.recentVisits?.length > 0 ? (
                            <div style={styles.listContainer}>
                                {data.recentVisits.map((visit, i) => (
                                    <div key={i} style={styles.listItem} onClick={() => navigate(`/visits/${visit.id}`)}>
                                        <div style={{ ...styles.avatarCircle, background: 'rgba(34,197,94,0.15)', color: '#22c55e' }}>
                                            <FileText size={16} />
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={styles.listItemTitle}>
                                                {visit.chiefComplaint || 'Visit'}
                                            </div>
                                            <div style={styles.listItemSub}>
                                                {visit.doctorName} • {visit.forMember}
                                            </div>
                                        </div>
                                        <div style={styles.dateLabel}>
                                            {formatDate(visit.visitDate)}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <EmptyState icon={FileText} message="No visits yet" />
                        )}
                    </WidgetCard>
                </div>

                {/* Right Column */}
                <div style={styles.column}>
                    {/* M2.5: Upcoming Follow-ups */}
                    {data?.upcomingFollowUps?.length > 0 && (
                        <WidgetCard title="Upcoming Follow-ups" icon={Calendar} onViewAll={() => navigate('/visit-inbox')}>
                            <div style={styles.listContainer}>
                                {data.upcomingFollowUps.map((fu, i) => {
                                    const fuDate = new Date(fu.followUpDate);
                                    const daysUntil = Math.ceil((fuDate - Date.now()) / 86400000);
                                    const isOverdue = daysUntil < 0;
                                    const urgencyColor = isOverdue ? '#ef4444' : daysUntil <= 7 ? '#f59e0b' : '#22c55e';
                                    return (
                                        <div key={i} style={{ ...styles.listItem, border: isOverdue ? '1px solid rgba(239,68,68,0.2)' : undefined, borderRadius: 10, background: isOverdue ? 'rgba(239,68,68,0.04)' : undefined }}
                                            onClick={() => navigate(`/visits/${fu.visitId}`)}>
                                            <div style={{ ...styles.avatarCircle, background: `${urgencyColor}15`, color: urgencyColor }}>
                                                {isOverdue ? <AlertCircle size={16} /> : <Calendar size={16} />}
                                            </div>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={styles.listItemTitle}>
                                                    {fu.doctorName}
                                                    {isOverdue && <span style={{ marginLeft: 6, fontSize: '0.65rem', padding: '1px 6px', borderRadius: 6, backgroundColor: '#ef4444', color: '#fff', fontWeight: 700 }}>OVERDUE</span>}
                                                </div>
                                                <div style={styles.listItemSub}>
                                                    {fu.chiefComplaint || 'Follow-up visit'}
                                                    {fu.followUpNotes && ` · ${fu.followUpNotes}`}
                                                </div>
                                            </div>
                                            <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: urgencyColor }}>
                                                    {formatDate(fu.followUpDate)}
                                                </div>
                                                <div style={{ fontSize: '0.68rem', color: isOverdue ? '#ef4444' : 'var(--text-dim)', marginTop: 1 }}>
                                                    {isOverdue ? `${Math.abs(daysUntil)}d overdue` : daysUntil === 0 ? 'Today' : daysUntil === 1 ? 'Tomorrow' : `in ${daysUntil}d`}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </WidgetCard>
                    )}

                    {/* Active Medications — M3.2 Reconciled view */}
                    <WidgetCard title="Active Medications" icon={Pill} onViewAll={() => navigate('/prescriptions')}>
                        {data?.medications?.length > 0 ? (
                            <div style={styles.listContainer}>
                                {data.medications.map((med, i) => {
                                    const isPrescribed = med.source === 'PRESCRIBED';
                                    return (
                                        <div key={i} style={styles.listItem}>
                                            <div style={{ ...styles.avatarCircle, background: isPrescribed ? 'rgba(34,197,94,0.15)' : 'rgba(59,130,246,0.15)', color: isPrescribed ? '#22c55e' : '#3b82f6' }}>
                                                <Pill size={16} />
                                            </div>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={styles.listItemTitle}>
                                                    {med.drugName}
                                                    <span style={{
                                                        marginLeft: 6, fontSize: '0.6rem', padding: '1px 6px',
                                                        borderRadius: 6, fontWeight: 700,
                                                        backgroundColor: isPrescribed ? 'rgba(34,197,94,0.12)' : 'rgba(59,130,246,0.12)',
                                                        color: isPrescribed ? '#22c55e' : '#3b82f6'
                                                    }}>
                                                        {isPrescribed ? 'Rx' : 'OTC'}
                                                    </span>
                                                </div>
                                                <div style={styles.listItemSub}>
                                                    {[med.dosage, med.frequency].filter(Boolean).join(' • ') || 'As prescribed'}
                                                    {isPrescribed && med.prescribedBy && <span> · Dr. {med.prescribedBy}</span>}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <EmptyState icon={Pill} message="No active medications" />
                        )}
                    </WidgetCard>

                    {/* Follow-up Reminders */}
                    {data?.reminders?.length > 0 && (
                        <WidgetCard title="Reminders" icon={Bell} onViewAll={() => navigate('/visits')}>
                            <div style={styles.listContainer}>
                                {data.reminders.map((r, i) => (
                                    <div key={i} style={{ ...styles.listItem, cursor: 'default' }}>
                                        <div style={{ ...styles.avatarCircle, background: 'rgba(245,158,11,0.15)', color: '#f59e0b' }}>
                                            <Bell size={16} />
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={styles.listItemTitle}>{r.title}</div>
                                            {r.dueDate && <div style={styles.listItemSub}>{formatDate(r.dueDate)}</div>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </WidgetCard>
                    )}

                    {/* Family Members — g6: show visit count */}
                    <WidgetCard title="Family Members" icon={Users} onViewAll={() => navigate('/family')}>
                        {data?.familyMembers?.length > 0 ? (
                            <div style={styles.listContainer}>
                                {data.familyMembers.map((member, i) => (
                                    <div key={i} style={styles.listItem} onClick={() => navigate('/family')}>
                                        <div style={{ ...styles.avatarCircle, background: 'rgba(168,85,247,0.15)', color: '#a855f7' }}>
                                            {member.relation === 'CHILD' ? <Baby size={16} /> : member.name.charAt(0)}
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={styles.listItemTitle}>{member.name}</div>
                                            <div style={styles.listItemSub}>
                                                {member.relation.charAt(0) + member.relation.slice(1).toLowerCase()}
                                                {member.visitsCount > 0 && ` • ${member.visitsCount} visit${member.visitsCount > 1 ? 's' : ''}`}
                                                {member.medicationsCount > 0 && ` • ${member.medicationsCount} meds`}
                                            </div>
                                        </div>
                                        <ChevronRight size={16} style={{ color: 'var(--text-muted)' }} />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <EmptyState icon={Users} message="No family members added" action="Add Family" onAction={() => navigate('/family')} />
                        )}
                    </WidgetCard>
                </div>
            </div>

            {/* Quick Actions — G6+G7: added Export + Clinic Directory */}
            <div style={styles.quickActionsCard}>
                <h3 style={styles.widgetTitle}>Quick Actions</h3>
                <div style={styles.quickGrid}>
                    <QuickAction icon={Calendar} label="Book Appointment" onClick={() => navigate('/appointments')} color="#E0AA3E" />
                    <QuickAction icon={Upload} label="Upload Document" onClick={() => navigate('/health-vault')} color="#22c55e" />
                    <QuickAction icon={Pill} label="View Prescriptions" onClick={() => navigate('/prescriptions')} color="#3b82f6" />
                    <QuickAction icon={MessageSquare} label="Message Doctor" onClick={() => navigate('/messages')} color="#a855f7" />
                    <QuickAction icon={Download} label="Export Health Data" onClick={() => navigate('/health-timeline')} color="#06b6d4" />
                    <QuickAction icon={Building2} label="Clinic Directory" onClick={() => navigate('/connections')} color="#f59e0b" />
                </div>
            </div>
        </div>
    );
};

// ── Sub-Components ────────────────────────────────

const StatCard = ({ icon: Icon, label, value, color, onClick }) => (
    <div style={styles.statCard} onClick={onClick} role="button" tabIndex={0}
        onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-3px)'; e.currentTarget.style.borderColor = `${color}40`; }}
        onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = 'var(--border, #333)'; }}>
        <div style={{ ...styles.statIcon, background: `${color}15`, color }}>
            <Icon size={22} />
        </div>
        <div style={styles.statValue}>{value}</div>
        <div style={styles.statLabel}>{label}</div>
    </div>
);

const WidgetCard = ({ title, icon: Icon, children, onViewAll }) => (
    <div style={styles.widget}>
        <div style={styles.widgetHeader}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Icon size={18} style={{ color: 'var(--primary)' }} />
                <h3 style={styles.widgetTitle}>{title}</h3>
            </div>
            {onViewAll && (
                <button onClick={onViewAll} style={styles.viewAllBtn}>
                    View All <ChevronRight size={14} />
                </button>
            )}
        </div>
        {children}
    </div>
);

const EmptyState = ({ icon: Icon, message, action, onAction }) => (
    <div style={styles.emptyState}>
        <Icon size={32} style={{ color: 'var(--text-muted)', opacity: 0.5 }} />
        <p style={{ color: 'var(--text-muted)', margin: '8px 0 0' }}>{message}</p>
        {action && (
            <button onClick={onAction} style={styles.emptyAction}>{action}</button>
        )}
    </div>
);

const QuickAction = ({ icon: Icon, label, onClick, color }) => (
    <button onClick={onClick} style={styles.quickBtn}>
        <div style={{ ...styles.quickIcon, background: `${color}15`, color }}>
            <Icon size={20} />
        </div>
        <span style={styles.quickLabel}>{label}</span>
    </button>
);

// ── Helpers ────────────────────────────────

function getGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function deduplicateDoctors(doctors) {
    const seen = new Set();
    return doctors.filter(d => {
        if (seen.has(d.id)) return false;
        seen.add(d.id);
        return true;
    });
}

// ── Styles ────────────────────────────────

const styles = {
    container: {
        padding: '24px',
        maxWidth: '1200px',
        margin: '0 auto',
    },
    header: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: '28px',
    },
    title: {
        fontSize: '1.75rem',
        fontWeight: 700,
        color: 'var(--text-main)',
        margin: 0,
    },
    subtitle: {
        color: 'var(--text-muted)',
        fontSize: '0.95rem',
        marginTop: '4px',
    },
    bloodBadge: {
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        padding: '6px 14px',
        borderRadius: '20px',
        background: 'rgba(239,68,68,0.1)',
        color: '#ef4444',
        fontSize: '0.85rem',
        fontWeight: 600,
    },
    statsGrid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '16px',
        marginBottom: '24px',
    },
    statCard: {
        background: 'var(--bg-surface, #1C1C1C)',
        border: '1px solid var(--border, #333)',
        borderRadius: '16px',
        padding: '20px',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        textAlign: 'center',
        /* g1: hover handled via onMouseEnter/Leave */
    },
    statIcon: {
        width: '48px',
        height: '48px',
        borderRadius: '14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        margin: '0 auto 12px',
    },
    statValue: {
        fontSize: '2rem',
        fontWeight: 700,
        color: 'var(--text-main)',
        lineHeight: 1.2,
    },
    statLabel: {
        fontSize: '0.85rem',
        color: 'var(--text-muted)',
        marginTop: '4px',
    },
    widgetGrid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))',
        gap: '20px',
        marginBottom: '24px',
    },
    column: {
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
    },
    widget: {
        background: 'var(--bg-surface, #1C1C1C)',
        border: '1px solid var(--border, #333)',
        borderRadius: '16px',
        padding: '20px',
    },
    widgetHeader: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '16px',
    },
    widgetTitle: {
        fontSize: '1rem',
        fontWeight: 600,
        color: 'var(--text-main)',
        margin: 0,
    },
    viewAllBtn: {
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        background: 'none',
        border: 'none',
        color: 'var(--primary)',
        fontSize: '0.825rem',
        cursor: 'pointer',
        fontWeight: 500,
        padding: 0,
    },
    listContainer: {
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
    },
    listItem: {
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '10px 8px',
        borderRadius: '10px',
        cursor: 'pointer',
        transition: 'background 0.15s',
    },
    avatarCircle: {
        width: '40px',
        height: '40px',
        borderRadius: '12px',
        background: 'rgba(224,170,62,0.15)',
        color: '#E0AA3E',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 700,
        fontSize: '0.9rem',
        flexShrink: 0,
    },
    listItemTitle: {
        fontSize: '0.9rem',
        fontWeight: 600,
        color: 'var(--text-main)',
        display: 'flex',
        alignItems: 'center',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
    },
    listItemSub: {
        fontSize: '0.8rem',
        color: 'var(--text-muted)',
        marginTop: '2px',
    },
    tag: {
        padding: '3px 10px',
        borderRadius: '12px',
        fontSize: '0.75rem',
        fontWeight: 600,
        flexShrink: 0,
    },
    dateLabel: {
        fontSize: '0.8rem',
        color: 'var(--text-muted)',
        flexShrink: 0,
    },
    emptyState: {
        textAlign: 'center',
        padding: '24px 16px',
    },
    emptyAction: {
        marginTop: '12px',
        padding: '8px 20px',
        borderRadius: '8px',
        border: '1px solid var(--primary)',
        background: 'transparent',
        color: 'var(--primary)',
        cursor: 'pointer',
        fontWeight: 600,
        fontSize: '0.85rem',
    },
    quickActionsCard: {
        background: 'var(--bg-surface, #1C1C1C)',
        border: '1px solid var(--border, #333)',
        borderRadius: '16px',
        padding: '20px',
    },
    quickGrid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
        gap: '12px',
        marginTop: '12px',
    },
    quickBtn: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '10px',
        padding: '20px 16px',
        background: 'var(--bg-page, #0F0F0F)',
        border: '1px solid var(--border, #333)',
        borderRadius: '12px',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        color: 'var(--text-main)',
    },
    quickIcon: {
        width: '44px',
        height: '44px',
        borderRadius: '12px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
    },
    quickLabel: {
        fontSize: '0.85rem',
        fontWeight: 500,
    },
    // Skeletons
    skeletonHeader: {
        height: '60px',
        borderRadius: '12px',
        background: 'var(--bg-surface, #1C1C1C)',
        marginBottom: '24px',
        animation: 'pulse 1.5s ease-in-out infinite',
    },
    skeletonCard: {
        height: '120px',
        borderRadius: '16px',
        background: 'var(--bg-surface, #1C1C1C)',
        animation: 'pulse 1.5s ease-in-out infinite',
    },
    skeletonWidget: {
        height: '250px',
        borderRadius: '16px',
        background: 'var(--bg-surface, #1C1C1C)',
        animation: 'pulse 1.5s ease-in-out infinite',
    },
    errorCard: {
        textAlign: 'center',
        padding: '60px 24px',
        background: 'var(--bg-surface, #1C1C1C)',
        borderRadius: '16px',
        border: '1px solid var(--border, #333)',
    },
    retryBtn: {
        marginTop: '16px',
        padding: '10px 24px',
        borderRadius: '8px',
        background: 'var(--primary)',
        color: '#000',
        border: 'none',
        fontWeight: 600,
        cursor: 'pointer',
        fontSize: '0.9rem',
    },
};

export default PatientDashboardPage;
