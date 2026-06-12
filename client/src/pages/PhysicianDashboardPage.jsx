import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Calendar, Clock, Users, FileText, Pill, Activity,
    ChevronRight, AlertCircle, Stethoscope, Video,
    BarChart3, UserPlus, Bell, ClipboardList, Building2, X,
    RefreshCw, ArrowUpRight, TrendingUp, TrendingDown, CheckCircle2, Package, UserMinus, RotateCcw,
    MapPin, ChevronDown
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import api, { fileUrl } from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';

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
    // A1: Telemedicine sessions
    const [telemedSessions, setTelemedSessions] = useState([]);
    // A2: Draft Rx count
    const [draftRxCount, setDraftRxCount] = useState(0);
    // B2: Live clock
    const [liveClock, setLiveClock] = useState(new Date());
    const [hasClinics, setHasClinics] = useState(true);
    const [bannerDismissed, setBannerDismissed] = useState(
        () => localStorage.getItem('tebrazi_onboarding_dismissed') === 'true'
    );
    // C1: sparkline
    const [weekDays, setWeekDays] = useState([]);
    const [clinics, setClinics] = useState([]);
    const [lowStockCount, setLowStockCount] = useState(0);
    const [inactivePatientCount, setInactivePatientCount] = useState(0);
    // G3: Pending refill requests
    const [pendingRefills, setPendingRefills] = useState(0);

    // Virtual Waiting Room
    const [queueWaiting, setQueueWaiting] = useState(0);

    // Action items expanded
    const [alertsExpanded, setAlertsExpanded] = useState(true);

    useEffect(() => {
        const u = localStorage.getItem('user');
        if (u) setUser(JSON.parse(u));
    }, []);

    const fetchAll = useCallback(async () => {
        try {
            const [statsR, todayR, activityR, followR, pendingR, teleR, rxR, notifR, daysR, clinicsR] = await Promise.allSettled([
                api.get('/analytics/overview'),
                api.get('/appointments/today'),
                api.get('/analytics/recent-activity'),
                api.get('/visits/follow-ups-due'),
                api.get('/connections?status=PENDING'),
                api.get('/telemedicine'),
                api.get('/prescriptions/summary'),
                api.get('/notifications?unread=true&limit=1'),
                api.get('/analytics/visits-by-day'),
                api.get('/clinics'),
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
            if (daysR.status === 'fulfilled') setWeekDays(daysR.value.data || []);
            if (clinicsR.status === 'fulfilled') setClinics(clinicsR.value.data || []);
            try { const invSumR = await api.get('/inventory/summary'); setLowStockCount(invSumR.data?.lowStock || 0); } catch {}
            try { const crmR = await api.get('/crm/overview'); setInactivePatientCount(crmR.data?.inactivePatients || 0); } catch {}
            try { const rfR = await api.get('/prescriptions?refillStatus=PENDING'); setPendingRefills(Array.isArray(rfR.data) ? rfR.data.length : 0); } catch {}

            // Waiting room count (sum across all clinics)
            try {
                const cl = clinicsR.status === 'fulfilled' ? (clinicsR.value.data || []) : [];
                let totalWaiting = 0;
                for (const c of cl) {
                    try { const wr = await api.get(`/waiting-room/${c.id}`); totalWaiting += wr.data?.stats?.waiting || 0; } catch {}
                }
                setQueueWaiting(totalWaiting);
            } catch {}
        } catch { /* silent */ }
        finally { setLoading(false); setRefreshing(false); }
    }, []);

    useEffect(() => { fetchAll(); }, [fetchAll]);

    // B2: Live clock tick
    useEffect(() => {
        const t = setInterval(() => setLiveClock(new Date()), 60000);
        return () => clearInterval(t);
    }, []);

    // Check if physician has any clinics (for first-run banner)
    useEffect(() => {
        api.get('/clinics').then(r => {
            setHasClinics((r.data || []).length > 0);
        }).catch(() => {});
    }, []);

    const greeting = (() => {
        const h = new Date().getHours();
        if (h < 12) return 'Good morning';
        if (h < 18) return 'Good afternoon';
        return 'Good evening';
    })();
    const dateStr = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    const clockStr = liveClock.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const nextAppt = todayAppts.find(a => a.status === 'CONFIRMED' || a.status === 'PENDING');

    // B1: Manual refresh
    const handleRefresh = () => { setRefreshing(true); fetchAll(); };

    if (loading) return <LoadingSpinner message="Loading your dashboard..." />;


    return (
        <div style={S.container}>
            {/* First-run onboarding banner — shown only when physician has no clinics */}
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
            {/* Header — B2: clock + B1: refresh */}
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

            {/* KPI Row 1 — Clinical */}
            <div style={S.kpiGrid}>
                <KPI icon={Calendar} label="Today's Patients" value={todayAppts.length} color="#E0AA3E" onClick={() => navigate('/appointments')} />
                <KPI icon={Activity} label="This Week" value={stats.weekVisits || 0} sub="visits" color="#3b82f6" delta={stats.delta?.visits} />
                <KPI icon={ClipboardList} label="In Progress" value={stats.inProgressVisits || 0} sub="visits" color="#f59e0b" onClick={() => navigate('/visits')} />
                <KPI icon={Users} label="My Patients" value={stats.totalPatients || 0} color="#22c55e" onClick={() => navigate('/connections')} />
            </div>



            {/* Next Patient Card — C1: Start Visit CTA */}
            {nextAppt && (
                <div style={S.nextPatient}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <Clock size={14} color="#E0AA3E" />
                        <span style={{ fontSize: '0.75rem', color: '#E0AA3E', fontWeight: 600 }}>NEXT PATIENT</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div style={S.nextAvatar}>{(nextAppt.patientName || 'P').charAt(0)}</div>
                        <div style={{ flex: 1 }}>
                            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)' }}>{nextAppt.patientName || 'Patient'}</div>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                {nextAppt.startTime} • {nextAppt.clinicName || 'Clinic'} {nextAppt.reason ? `• ${nextAppt.reason}` : ''}
                            </div>
                        </div>
                        <button onClick={() => navigate(`/visits?patient=${encodeURIComponent(nextAppt.patientName)}`)} style={{ padding: '7px 16px', borderRadius: 8, border: 'none', background: '#E0AA3E', color: '#000', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <ArrowUpRight size={14} /> Start Visit
                        </button>
                    </div>
                </div>
            )}

            {/* ── Action Items (collapsed alerts) ── */}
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

            {/* My Clinics Row */}
            {clinics.length > 0 && (
                <div style={{ ...S.widget, marginBottom: 20, padding: '14px 18px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: clinics.length > 1 ? 10 : 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Building2 size={15} color="#E0AA3E" />
                            <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-main)' }}>My Clinics</span>
                            <span style={S.countBadge}>{clinics.length}</span>
                        </div>
                        <button onClick={() => navigate('/clinics')} style={S.viewAll}>Manage <ChevronRight size={12} /></button>
                    </div>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        {clinics.map(c => (
                            <div key={c.id} onClick={() => navigate(`/clinics/${c.id}`)} style={{
                                display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px',
                                borderRadius: 10, border: '1px solid var(--border)',
                                background: 'var(--bg-page)', cursor: 'pointer', flex: '1 1 auto', minWidth: 200,
                                transition: 'border-color 0.15s'
                            }}>
                                <div style={{ width: 34, height: 34, borderRadius: 8, background: 'rgba(224,170,62,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                    <Building2 size={16} color="#E0AA3E" />
                                </div>
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</div>
                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 3 }}>
                                        {c.city && <><MapPin size={10} /> {c.city}</>}
                                        {c.specialty && <> · {c.specialty}</>}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* 3-Column Layout */}
            <div style={S.threeCol}>
                {/* Today's Schedule */}
                <div style={S.widget}>
                    <WidgetHeader icon={Calendar} title="Today's Schedule" count={todayAppts.length} onViewAll={() => navigate('/appointments')} />
                    {todayAppts.length > 0 ? (<>
                        {(() => { const done = todayAppts.filter(a => a.status === 'COMPLETED').length; const pct = Math.round((done / todayAppts.length) * 100); return (
                            <div style={{ marginBottom: 12 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><CheckCircle2 size={12} color="#22c55e" />{done} of {todayAppts.length} seen</span>
                                    <span style={{ fontWeight: 600, color: pct === 100 ? '#22c55e' : 'var(--text-muted)' }}>{pct}%</span>
                                </div>
                                <div style={{ height: 4, borderRadius: 2, backgroundColor: 'var(--border)' }}>
                                    <div style={{ height: '100%', borderRadius: 2, background: 'linear-gradient(90deg,#22c55e,#16a34a)', width: `${pct}%`, transition: 'width 600ms ease' }} />
                                </div>
                            </div>
                        );})()}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {todayAppts.slice(0, 6).map((a, i) => {
                                const dotColor = a.status === 'CONFIRMED' ? '#3b82f6' : a.status === 'COMPLETED' ? '#22c55e' : '#f59e0b';
                                return (
                                    <div key={i} style={{ ...S.scheduleRow, cursor: 'pointer' }}
                                        onClick={() => navigate('/appointments')}
                                        onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--bg-page)'}
                                        onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
                                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', width: 55, flexShrink: 0 }}>{a.startTime}</span>
                                        <div style={{ width: 8, height: 8, borderRadius: '50%', background: dotColor, flexShrink: 0 }} />
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.patientName || 'Patient'}</div>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{a.clinicName || ''}</div>
                                        </div>
                                        <ChevronRight size={12} color="var(--text-dim)" />
                                    </div>
                                );
                            })}
                        </div>
                    </>) : <EmptyMsg text="No appointments today" />}
                </div>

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

            {/* 7-Day Sparkline */}
            <div style={{ ...S.widget, marginBottom: 20 }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: 14 }}>
                    <div style={{ display:'flex', alignItems:'center', gap: 8 }}>
                        <BarChart3 size={16} color="var(--primary)" />
                        <h3 style={S.wTitle}>This Week</h3>
                        <span style={{ ...S.countBadge }}>{stats.weekVisits || 0} visits</span>
                    </div>
                </div>
                {weekDays.length > 0 ? (
                    <ResponsiveContainer width="100%" height={140}>
                        <BarChart data={weekDays} margin={{ top: 4, right: 8, left: -10, bottom: 0 }}>
                            <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#888' }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fontSize: 11, fill: '#888' }} axisLine={false} tickLine={false} allowDecimals={false} width={30} />
                            <Tooltip
                                contentStyle={{ backgroundColor: '#1C1C1C', border: '1px solid #333', borderRadius: 8, fontSize: '0.82rem', color: '#ccc' }}
                                labelStyle={{ color: '#aaa', fontWeight: 600 }}
                                itemStyle={{ color: '#E0AA3E' }}
                                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                            />
                            <Bar dataKey="count" radius={[6,6,0,0]} barSize={28}>
                                {weekDays.map((d, i) => (
                                    <Cell key={i} fill={i === weekDays.length - 1 ? '#E0AA3E' : '#3b82f6'} opacity={i === weekDays.length - 1 ? 1 : 0.6} />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                ) : <div style={{ height: 140, display:'flex', alignItems:'center', justifyContent:'center', color:'var(--text-dim)', fontSize:'0.85rem' }}>No visit data this week</div>}
            </div>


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
    nextPatient: { background: 'linear-gradient(135deg, rgba(224,170,62,0.08), rgba(224,170,62,0.02))', border: '1px solid rgba(224,170,62,0.25)', borderRadius: 14, padding: '16px 20px', marginBottom: 20, cursor: 'pointer', transition: 'all 0.2s' },
    nextAvatar: { width: 44, height: 44, borderRadius: 12, background: 'rgba(224,170,62,0.15)', color: '#E0AA3E', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '1rem' },
    threeCol: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20, marginBottom: 20 },
    widget: { background: 'var(--bg-surface, #1C1C1C)', border: '1px solid var(--border, #333)', borderRadius: 14, padding: 20 },
    wTitle: { fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-main)', margin: 0 },
    countBadge: { fontSize: '0.68rem', fontWeight: 700, padding: '2px 8px', borderRadius: 10, background: 'rgba(224,170,62,0.12)', color: '#E0AA3E' },
    viewAll: { display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.78rem', cursor: 'pointer', fontWeight: 500, padding: 0 },
    scheduleRow: { display: 'flex', alignItems: 'center', gap: 10, padding: '8px 6px', borderRadius: 8 },
    activityRow: { display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 6px', borderRadius: 8, cursor: 'pointer' },

    skeleton: { borderRadius: 14, background: 'var(--bg-surface, #1C1C1C)', animation: 'pulse 1.5s ease-in-out infinite' },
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
