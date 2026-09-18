import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Calendar, Clock, Users, FileText, Pill, Activity,
    ChevronRight, AlertCircle, Stethoscope, Video,
    UserPlus, Bell, ClipboardList, Building2, X,
    RefreshCw, ArrowUpRight, TrendingUp, TrendingDown, CheckCircle2, Package, UserMinus, RotateCcw,
    MapPin, ChevronDown
} from 'lucide-react';

import api, { fileUrl } from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import AddPatientFlow from '../components/AddPatientFlow';

const PhysicianDashboardPage = () => {
    const navigate = useNavigate();
    const [user, setUser] = useState(null);
    const [stats, setStats] = useState({});
    const [todayAppts, setTodayAppts] = useState([]);
    const [recentActivity, setRecentActivity] = useState([]);
    const [followUps, setFollowUps] = useState([]);
    const [revenue, setRevenue] = useState({});
    const [pendingCount, setPendingCount] = useState(0);
    const [notifCount, setNotifCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [telemedSessions, setTelemedSessions] = useState([]);
    const [draftRxCount, setDraftRxCount] = useState(0);
    const [liveClock, setLiveClock] = useState(new Date());
    const [hasClinics, setHasClinics] = useState(true);
    const [bannerDismissed, setBannerDismissed] = useState(
        () => localStorage.getItem('tebrazi_onboarding_dismissed') === 'true'
    );
    const [clinics, setClinics] = useState([]);
    const [lowStockCount, setLowStockCount] = useState(0);
    const [inactivePatientCount, setInactivePatientCount] = useState(0);
    const [pendingRefills, setPendingRefills] = useState(0);

    // Virtual Waiting Room
    const [queueWaiting, setQueueWaiting] = useState(0);
    const [checkedInIds, setCheckedInIds] = useState(new Set());

    // Action items expanded
    const [alertsExpanded, setAlertsExpanded] = useState(true);
    // Add patient modal
    const [showAddPatient, setShowAddPatient] = useState(false);

    useEffect(() => {
        const u = localStorage.getItem('user');
        if (u) setUser(JSON.parse(u));
    }, []);

    const fetchAll = useCallback(async () => {
        try {
            const [statsR, todayR, activityR, followR, pendingR, teleR, rxR, notifR, clinicsR, invR, crmR, rfR] = await Promise.allSettled([
                api.get('/analytics/overview'),
                api.get('/appointments/today'),
                api.get('/analytics/recent-activity'),
                api.get('/visits/follow-ups-due'),
                api.get('/connections?status=PENDING'),
                api.get('/telemedicine'),
                api.get('/prescriptions/summary'),
                api.get('/notifications?unread=true&limit=1'),
                api.get('/clinics'),
                api.get('/inventory/summary'),
                api.get('/crm/overview'),
                api.get('/prescriptions?refillStatus=PENDING'),
            ]);
            if (statsR.status === 'fulfilled') setStats(statsR.value.data);
            if (todayR.status === 'fulfilled') setTodayAppts(todayR.value.data || []);
            if (activityR.status === 'fulfilled') setRecentActivity(activityR.value.data?.slice(0, 6) || []);
            if (followR.status === 'fulfilled') setFollowUps(followR.value.data || []);
            if (pendingR.status === 'fulfilled') setPendingCount(Array.isArray(pendingR.value.data) ? pendingR.value.data.length : 0);
            if (teleR.status === 'fulfilled') {
                const sessions = teleR.value.data || [];
                setTelemedSessions(sessions.filter(s => s.status === 'SCHEDULED' || s.status === 'ACTIVE'));
            }
            if (rxR.status === 'fulfilled') setDraftRxCount(rxR.value.data?.signed || 0);
            if (notifR.status === 'fulfilled') {
                const notifs = notifR.value.data || [];
                setNotifCount(Array.isArray(notifs) ? notifs.length : 0);
            }
            const cl = clinicsR.status === 'fulfilled' ? (clinicsR.value.data || []) : [];
            setClinics(cl);
            setHasClinics(cl.length > 0);
            if (invR.status === 'fulfilled') setLowStockCount(invR.value.data?.lowStock || 0);
            if (crmR.status === 'fulfilled') setInactivePatientCount(crmR.value.data?.inactivePatients || 0);
            if (rfR.status === 'fulfilled') setPendingRefills(Array.isArray(rfR.value.data) ? rfR.value.data.length : 0);

            // Fetch waiting room stats (parallel for all clinics)
            try {
                const wrResults = await Promise.allSettled(cl.map(c => api.get(`/waiting-room/${c.id}`)));
                let totalWaiting = 0;
                const allCheckedIn = new Set();
                wrResults.forEach(wr => {
                    if (wr.status === 'fulfilled') {
                        totalWaiting += wr.value.data?.stats?.waiting || 0;
                        (wr.value.data?.queue || []).forEach(q => { if (q.appointmentId) allCheckedIn.add(q.appointmentId); });
                    }
                });
                setQueueWaiting(totalWaiting);
                setCheckedInIds(allCheckedIn);
            } catch {}
        } catch { /* silent */ }
        finally { setLoading(false); setRefreshing(false); }
    }, []);

    useEffect(() => { fetchAll(); }, [fetchAll]);

    useEffect(() => {
        const t = setInterval(() => setLiveClock(new Date()), 60000);
        return () => clearInterval(t);
    }, []);

    const handleCheckIn = async (appt) => {
        try {
            await api.post(`/waiting-room/${appt.clinicId}/add`, {
                patientUserId: appt.patientUserId || null,
                patientName: appt.patientName || 'Patient',
                source: 'APPOINTMENT',
                appointmentId: appt.id,
                reason: appt.reason || null,
            });
            fetchAll();
        } catch (err) {
            console.error('Check-in failed:', err);
        }
    };

    const greeting = (() => {
        const h = new Date().getHours();
        if (h < 12) return 'Good morning';
        if (h < 18) return 'Good afternoon';
        return 'Good evening';
    })();
    const dateStr = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    const clockStr = liveClock.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

    const handleRefresh = () => { setRefreshing(true); fetchAll(); };

    if (loading) return <LoadingSpinner message="Loading your dashboard..." />;

    return (
        <div style={S.container}>
            {/* First-run onboarding banner */}
            {!hasClinics && !bannerDismissed && (
                <div style={S.onboardingBanner}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16, flex: 1 }}>
                        <div style={S.onboardingIcon}>
                            <Building2 size={24} color="#E0AA3E" />
                        </div>
                        <div>
                            <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: 4 }}>
                                Welcome to Tebrazi! Set up your first clinic to get started.
                            </div>
                            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                                Create your clinic profile to manage appointments, patients, and your team.
                            </div>
                        </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                        <button
                            onClick={() => navigate('/clinics/create')}
                            style={S.onboardingCta}
                        >
                            Create Your Clinic →
                        </button>
                        <button
                            onClick={() => {
                                setBannerDismissed(true);
                                localStorage.setItem('tebrazi_onboarding_dismissed', 'true');
                            }}
                            style={S.onboardingDismiss}
                            title="Dismiss"
                        >
                            <X size={16} />
                        </button>
                    </div>
                </div>
            )}
            
            {/* Header */}
            <div style={S.header}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    {user?.profilePictureUrl ? (
                        <img src={fileUrl(user.profilePictureUrl)} alt="" style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover', border: '3px solid rgba(224,170,62,0.25)', flexShrink: 0 }} />
                    ) : (
                        <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'linear-gradient(135deg, rgba(224,170,62,0.15), rgba(224,170,62,0.05))', border: '3px solid rgba(224,170,62,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.3rem', fontWeight: 700, color: '#E0AA3E', flexShrink: 0 }}>
                            {(user?.displayName || 'D').charAt(0).toUpperCase()}
                        </div>
                    )}
                    <div>
                        <h1 style={S.title}>{greeting}, Dr. {user?.displayName?.split(' ').pop() || 'Doctor'} 👋</h1>
                        <p style={S.subtitle}>{dateStr} · <span style={{ color: '#E0AA3E', fontWeight: 600 }}>{clockStr}</span></p>
                    </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <button onClick={handleRefresh} title="Refresh" style={{ width: 36, height: 36, borderRadius: 10, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <RefreshCw size={15} style={{ animation: refreshing ? 'spin 1s linear infinite' : 'none' }} />
                    </button>
                    <button onClick={() => navigate('/notifications')} title="Notifications" style={{ position: 'relative', width: 36, height: 36, borderRadius: 10, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Bell size={15} />
                        {notifCount > 0 && <span style={{ position: 'absolute', top: 5, right: 5, width: 8, height: 8, borderRadius: '50%', backgroundColor: '#ef4444', border: '1.5px solid var(--bg-surface)' }} />}
                    </button>
                    {pendingCount > 0 && (
                        <button onClick={() => navigate('/connections')} style={S.pendingBadge}>
                            <UserPlus size={14} /> {pendingCount} pending
                        </button>
                    )}
                </div>
            </div>

            {/* Today's Appointments - Hero Section */}
            <div style={{ ...S.widget, marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Calendar size={18} color="#E0AA3E" />
                        <h3 style={S.wTitle}>Today's Appointments</h3>
                    </div>
                </div>
                
                {todayAppts.length > 0 ? (
                    <>
                        {(() => { 
                            const done = todayAppts.filter(a => a.status === 'COMPLETED').length; 
                            const pct = Math.round((done / todayAppts.length) * 100); 
                            return (
                                <div style={{ marginBottom: 16 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><CheckCircle2 size={14} color="#22c55e" />{done} of {todayAppts.length} seen</span>
                                        <span style={{ fontWeight: 600, color: pct === 100 ? '#22c55e' : 'var(--text-muted)' }}>{pct}%</span>
                                    </div>
                                    <div style={{ height: 6, borderRadius: 3, backgroundColor: 'var(--border)' }}>
                                        <div style={{ height: '100%', borderRadius: 3, background: 'linear-gradient(90deg,#22c55e,#16a34a)', width: `${pct}%`, transition: 'width 600ms ease' }} />
                                    </div>
                                </div>
                            );
                        })()}
                        
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {todayAppts.map((a, i) => {
                                const isCheckedIn = checkedInIds.has(a.id);
                                const dotColor = a.status === 'CONFIRMED' ? '#3b82f6' : a.status === 'COMPLETED' ? '#22c55e' : '#f59e0b';
                                return (
                                    <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderRadius: 10, background: 'var(--bg-page)', border: '1px solid var(--border)' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', width: 65, flexShrink: 0 }}>{a.startTime}</div>
                                            <div style={{ width: 10, height: 10, borderRadius: '50%', background: dotColor, flexShrink: 0 }} />
                                            <div style={{ minWidth: 0 }}>
                                                <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.patientName || 'Patient'}</div>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.clinicName || 'Clinic'}</div>
                                            </div>
                                        </div>
                                        <div style={{ flexShrink: 0 }}>
                                            {a.status === 'CONFIRMED' && !isCheckedIn && (
                                                <button onClick={() => handleCheckIn(a)} style={{ padding: '5px 12px', borderRadius: 8, border: 'none', background: '#22c55e', color: '#fff', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                                                    Check In
                                                </button>
                                            )}
                                            {a.status === 'CONFIRMED' && isCheckedIn && (
                                                <button onClick={() => navigate(`/visits?patient=${encodeURIComponent(a.patientName)}`)} style={{ padding: '5px 12px', borderRadius: 8, border: 'none', background: '#E0AA3E', color: '#000', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                                                    Start Visit
                                                </button>
                                            )}
                                            {a.status === 'PENDING' && (
                                                <span style={{ padding: '4px 10px', borderRadius: 8, background: 'rgba(245,158,11,0.12)', color: '#f59e0b', fontSize: '0.75rem', fontWeight: 700 }}>Pending</span>
                                            )}
                                            {a.status === 'COMPLETED' && (
                                                <span style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', color: '#22c55e', fontSize: '0.75rem', fontWeight: 700 }}>
                                                    <CheckCircle2 size={14} /> Done
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </>
                ) : <EmptyMsg text="No appointments today" />}
            </div>

            {/* Compact Stats Row */}
            <div style={{ fontSize: '0.85rem', marginBottom: 20, padding: '0 8px', display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ color: '#E0AA3E', fontWeight: 600 }}>{todayAppts.length} today</span>
                <span style={{ color: 'var(--text-muted)' }}>·</span>
                <span style={{ color: '#3b82f6', fontWeight: 600 }}>{todayAppts.filter(a => a.status === 'CONFIRMED').length} confirmed</span>
                <span style={{ color: 'var(--text-muted)' }}>·</span>
                <span style={{ color: '#f59e0b', fontWeight: 600 }}>{todayAppts.filter(a => a.status === 'PENDING').length} pending</span>
                <span style={{ color: 'var(--text-muted)' }}>·</span>
                <span style={{ color: '#ec4899', fontWeight: 600 }}>{queueWaiting} in waiting room</span>
            </div>

            {/* Quick Actions */}
            <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
                {[
                    { label: 'Waiting Room', icon: Clock, color: '#E0AA3E', path: '/waiting-room' },
                    { label: 'New Appointment', icon: Calendar, color: '#3b82f6', path: '/appointments' },
                    { label: 'New Patient', icon: UserPlus, color: '#22c55e', onClick: () => setShowAddPatient(true) },
                ].map(({ label, icon: Icon, color, path, onClick }) => (
                    <button
                        key={label}
                        onClick={onClick || (() => navigate(path))}
                        style={{
                            flex: '1 1 140px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            padding: '12px 14px',
                            borderRadius: 10,
                            border: `1px solid ${color}25`,
                            background: `${color}08`,
                            cursor: 'pointer',
                            transition: 'all 200ms ease',
                            color: 'var(--text-primary)',
                            fontSize: '0.85rem',
                            fontWeight: 600
                        }}
                        onMouseEnter={e => { e.currentTarget.style.backgroundColor = `${color}15`; }}
                        onMouseLeave={e => { e.currentTarget.style.backgroundColor = `${color}08`; }}
                    >
                        <Icon size={16} color={color} strokeWidth={2} />
                        {label}
                    </button>
                ))}
            </div>

            {/* Action Items (collapsed alerts) */}
            {(() => {
                const alerts = [];
                if (queueWaiting > 0) alerts.push({ icon: Clock, color: '#E0AA3E', text: `${queueWaiting} patient${queueWaiting > 1 ? 's' : ''} in waiting room`, path: '/waiting-room' });
                if (telemedSessions.length > 0) alerts.push({ icon: Video, color: '#ec4899', text: `${telemedSessions.length} upcoming video session${telemedSessions.length > 1 ? 's' : ''}`, path: '/telemedicine' });
                if (draftRxCount > 0) alerts.push({ icon: Pill, color: '#3b82f6', text: `${draftRxCount} Rx ready to send`, path: '/prescriptions' });
                if (pendingRefills > 0) alerts.push({ icon: RotateCcw, color: '#06b6d4', text: `${pendingRefills} refill request${pendingRefills > 1 ? 's' : ''}`, path: '/prescriptions' });
                if (lowStockCount > 0) alerts.push({ icon: Package, color: '#f59e0b', text: `${lowStockCount} item${lowStockCount > 1 ? 's' : ''} low stock`, path: '/inventory' });
                if (inactivePatientCount > 0) alerts.push({ icon: UserMinus, color: '#a855f7', text: `${inactivePatientCount} inactive patient${inactivePatientCount > 1 ? 's' : ''}`, path: '/crm' });
                if (alerts.length === 0) return null;
                return (
                    <div style={{ ...S.widget, marginBottom: 20, padding: '14px 18px' }}>
                        <button onClick={() => setAlertsExpanded(!alertsExpanded)} style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'var(--text-main)' }}>
                            <AlertCircle size={15} color="#f59e0b" />
                            <span style={{ fontSize: '0.88rem', fontWeight: 600, flex: 1, textAlign: 'left' }}>Action Items</span>
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '2px 8px', borderRadius: 10, background: 'rgba(245,158,11,0.12)', color: '#f59e0b' }}>{alerts.length}</span>
                            <ChevronDown size={14} color="var(--text-muted)" style={{ transition: 'transform 200ms', transform: alertsExpanded ? 'rotate(0deg)' : 'rotate(-90deg)' }} />
                        </button>
                        {alertsExpanded && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 10 }}>
                                {alerts.map((a, i) => (
                                    <div key={i} onClick={() => navigate(a.path)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 8, cursor: 'pointer', transition: 'background 120ms' }}
                                        onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--bg-page)'}
                                        onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
                                    >
                                        <a.icon size={14} color={a.color} />
                                        <span style={{ fontSize: '0.82rem', color: 'var(--text-primary)', flex: 1 }}>{a.text}</span>
                                        <ChevronRight size={12} color="var(--text-dim)" />
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                );
            })()}

            {/* 2-Column Layout */}
            <div style={S.twoCol}>
                {/* Recent Activity */}
                <div style={S.widget}>
                    <WidgetHeader icon={Activity} title="Recent Activity" count={recentActivity.length} onViewAll={() => navigate('/visits')} />
                    {recentActivity.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {recentActivity.map((a, i) => (
                                <div key={i} style={S.activityRow} onClick={() => navigate(`/visits/${a.id}`)}>
                                    <FileText size={14} color="#3b82f6" style={{ flexShrink: 0, marginTop: 2 }} />
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: '0.82rem', fontWeight: 500, color: 'var(--text-main)' }}>{a.patientName || 'Patient'}</div>
                                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                            {a.chiefComplaint || 'Visit'} • {a.clinicName || ''}
                                        </div>
                                    </div>
                                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', flexShrink: 0 }}>{fmtDate(a.visitDate)}</span>
                                </div>
                            ))}
                        </div>
                    ) : <EmptyMsg text="No recent activity" />}
                </div>

                {/* Follow-Ups Due */}
                <div style={S.widget}>
                    <WidgetHeader icon={Bell} title="Follow-Ups Due" count={followUps.length} onViewAll={() => navigate('/visits?followUp=true')} />
                    {followUps.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {followUps.slice(0, 6).map((f, i) => {
                                const uc = f.urgency === 'OVERDUE' ? '#ef4444' : f.urgency === 'TODAY' ? '#f59e0b' : '#3b82f6';
                                return (
                                    <div key={i} style={S.activityRow} onClick={() => navigate(`/visits/${f.id}`)}>
                                        <AlertCircle size={14} color={uc} style={{ flexShrink: 0, marginTop: 2 }} />
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)' }}>{f.patientName}</div>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{f.chiefComplaint || ''}</div>
                                        </div>
                                        <span style={{ fontSize: '0.68rem', fontWeight: 600, color: uc, flexShrink: 0, padding: '2px 8px', borderRadius: 10, background: `${uc}12` }}>
                                            {f.urgency === 'OVERDUE' ? `Overdue ${daysDiff(f.followUpDate)}d` : f.urgency === 'TODAY' ? 'Today' : fmtDate(f.followUpDate)}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    ) : <EmptyMsg text="No follow-ups due" icon={<Bell size={28} />} />}
                </div>
            </div>

            {/* Add Patient Modal */}
            {showAddPatient && (
                <AddPatientFlow
                    onClose={() => setShowAddPatient(false)}
                    onPatientAdded={() => fetchAll()}
                />
            )}
        </div>
    );
};

// ── Sub-Components ────────────────────────────
const KPI = ({ icon: Icon, label, value, sub, color, onClick, delta }) => (
    <div style={S.kpi} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined}>
        <div style={{ ...S.kpiIcon, background: `${color}15`, color }}><Icon size={20} /></div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, justifyContent: 'center' }}>
            <div style={{ fontSize: '1.6rem', fontWeight: 700, color: 'var(--text-main)', lineHeight: 1.2 }}>{value}</div>
            {delta != null && (
                <span style={{ fontSize: '0.68rem', fontWeight: 700, color: delta >= 0 ? '#22c55e' : '#ef4444', display: 'flex', alignItems: 'center' }}>
                    {delta >= 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />}{Math.abs(delta)}%
                </span>
            )}
        </div>
        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{label}{sub ? ` · ${sub}` : ''}</div>
    </div>
);

const WidgetHeader = ({ icon: Icon, title, count, onViewAll }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Icon size={16} color="var(--primary)" />
            <h3 style={S.wTitle}>{title}</h3>
            {count > 0 && <span style={S.countBadge}>{count}</span>}
        </div>
        {onViewAll && <button onClick={onViewAll} style={S.viewAll}>View All <ChevronRight size={12} /></button>}
    </div>
);

const EmptyMsg = ({ text, icon }) => (
    <div style={{ textAlign: 'center', padding: '20px 12px', color: 'var(--text-muted)' }}>
        {icon || <Stethoscope size={28} style={{ opacity: 0.3 }} />}
        <p style={{ margin: '6px 0 0', fontSize: '0.82rem' }}>{text}</p>
    </div>
);

// ── Helpers ──────────────────────────────
function fmtDate(d) { if (!d) return ''; return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
function daysDiff(d) { if (!d) return 0; return Math.max(0, Math.floor((Date.now() - new Date(d)) / 86400000)); }

// ── Styles ──────────────────────────────
const S = {
    container: { padding: 24, maxWidth: 1200, margin: '0 auto' },
    header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 },
    title: { fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 },
    subtitle: { color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: 4 },
    pendingBadge: { display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 20, border: 'none', background: 'rgba(224,170,62,0.12)', color: '#E0AA3E', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' },
    kpiGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14, marginBottom: 16 },
    kpi: { background: 'var(--bg-surface, #1C1C1C)', border: '1px solid var(--border, #333)', borderRadius: 14, padding: '18px 16px', cursor: 'pointer', transition: 'all 0.2s', textAlign: 'center' },
    kpiIcon: { width: 44, height: 44, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' },
    twoCol: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20, marginBottom: 20 },
    widget: { background: 'var(--bg-surface, #1C1C1C)', border: '1px solid var(--border, #333)', borderRadius: 14, padding: 20 },
    wTitle: { fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-main)', margin: 0 },
    countBadge: { fontSize: '0.68rem', fontWeight: 700, padding: '2px 8px', borderRadius: 10, background: 'rgba(224,170,62,0.12)', color: '#E0AA3E' },
    viewAll: { display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.78rem', cursor: 'pointer', fontWeight: 500, padding: 0 },
    activityRow: { display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 6px', borderRadius: 8, cursor: 'pointer' },

    onboardingBanner: {
        display: 'flex', alignItems: 'center', gap: 16, justifyContent: 'space-between',
        background: 'linear-gradient(135deg, rgba(224,170,62,0.10), rgba(224,170,62,0.04))',
        border: '1px solid rgba(224,170,62,0.35)',
        borderRadius: 14, padding: '18px 20px', marginBottom: 24
    },
    onboardingIcon: {
        width: 48, height: 48, borderRadius: 12, flexShrink: 0,
        background: 'rgba(224,170,62,0.12)',
        display: 'flex', alignItems: 'center', justifyContent: 'center'
    },
    onboardingCta: {
        padding: '10px 20px', borderRadius: 10, border: 'none',
        background: '#E0AA3E', color: '#000', fontWeight: 700,
        fontSize: '0.88rem', cursor: 'pointer', whiteSpace: 'nowrap'
    },
    onboardingDismiss: {
        width: 32, height: 32, borderRadius: 8, border: '1px solid var(--border)',
        background: 'none', color: 'var(--text-muted)', cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center'
    },
};

export default PhysicianDashboardPage;
