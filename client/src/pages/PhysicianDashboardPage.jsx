import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Calendar, Clock, Users, FileText, Pill, Activity, DollarSign,
    MessageSquare, ChevronRight, AlertCircle, Stethoscope, Video,
    BarChart3, StickyNote, Save, UserPlus, Bell, ClipboardList, Building2, X,
    RefreshCw, ArrowUpRight, TrendingUp, TrendingDown, CheckCircle2, Microscope, Filter, Package, UserMinus, RotateCcw, Share2,
    Lightbulb, FlaskConical, Newspaper, Send, PenLine, Eye, MapPin, BookOpen
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import api from '../services/api';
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
    const [unreadMsgs, setUnreadMsgs] = useState(0);
    const [notifCount, setNotifCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    // A1: Telemedicine sessions
    const [telemedSessions, setTelemedSessions] = useState([]);
    // A2: Draft Rx count
    const [draftRxCount, setDraftRxCount] = useState(0);
    // B2: Live clock
    const [liveClock, setLiveClock] = useState(new Date());
    const [scratchpad, setScratchpad] = useState(() =>
        localStorage.getItem('tebrazi_scratchpad') || ''
    );
    const [scratchSaved, setScratchSaved] = useState(true);
    const [hasClinics, setHasClinics] = useState(true);
    const [bannerDismissed, setBannerDismissed] = useState(
        () => localStorage.getItem('tebrazi_onboarding_dismissed') === 'true'
    );
    // C1: sparkline, C2: investigations, C4: clinic filter
    const [weekDays, setWeekDays] = useState([]);
    const [invSummary, setInvSummary] = useState(null);
    const [clinicId, setClinicId] = useState('');
    const [clinics, setClinics] = useState([]);
    const [lowStockCount, setLowStockCount] = useState(0);
    const [inactivePatientCount, setInactivePatientCount] = useState(0);
    // G3: Pending refill requests
    const [pendingRefills, setPendingRefills] = useState(0);
    // Shared documents from patients
    const [sharedDocsCount, setSharedDocsCount] = useState(0);
    // Virtual Waiting Room
    const [queueWaiting, setQueueWaiting] = useState(0);

    // Post composer state
    const [postMode, setPostMode] = useState(null); // null | 'tip' | 'article'
    const [tipContent, setTipContent] = useState('');
    const [articleForm, setArticleForm] = useState({ title: '', content: '', category: 'GENERAL' });
    const [posting, setPosting] = useState(false);
    const [postSuccess, setPostSuccess] = useState('');

    useEffect(() => {
        const u = localStorage.getItem('user');
        if (u) setUser(JSON.parse(u));
    }, []);

    const fetchAll = useCallback(async () => {
        try {
            const q = clinicId ? `?clinicId=${clinicId}` : '';
            const weekFrom = new Date(); weekFrom.setDate(weekFrom.getDate()-6); weekFrom.setHours(0,0,0,0);
            const [statsR, todayR, activityR, followR, revR, pendingR, msgsR, teleR, rxR, notifR, daysR, invR, clinicsR, scratchR, invSumR] = await Promise.allSettled([
                api.get(`/analytics/overview${q}`),
                api.get('/appointments/today'),
                api.get('/analytics/recent-activity'),
                api.get('/visits/follow-ups-due'),
                api.get('/payments/summary'),
                api.get('/connections?status=PENDING'),
                api.get('/messages/unread-count'),
                api.get('/telemedicine'),
                api.get('/prescriptions/summary'),
                api.get('/notifications?unread=true&limit=1'),
                api.get('/analytics/visits-by-day'),
                api.get(`/analytics/investigations?from=${weekFrom.toISOString()}&to=${new Date().toISOString()}`),
                api.get('/clinics'),
                api.get('/analytics/scratchpad'),
                api.get(`/inventory/summary${q}`),
            ]);
            if (statsR.status === 'fulfilled') setStats(statsR.value.data);
            if (todayR.status === 'fulfilled') setTodayAppts(todayR.value.data || []);
            if (activityR.status === 'fulfilled') setRecentActivity(activityR.value.data?.slice(0, 6) || []);
            if (followR.status === 'fulfilled') setFollowUps(followR.value.data || []);
            if (revR.status === 'fulfilled') setRevenue(revR.value.data || {});
            if (pendingR.status === 'fulfilled') setPendingCount(Array.isArray(pendingR.value.data) ? pendingR.value.data.length : 0);
            if (msgsR.status === 'fulfilled') setUnreadMsgs(msgsR.value.data?.count || 0);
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
            if (invR.status === 'fulfilled') setInvSummary(invR.value.data);
            if (clinicsR.status === 'fulfilled') setClinics(clinicsR.value.data || []);
            if (scratchR.status === 'fulfilled' && scratchR.value.data?.notes) {
                setScratchpad(scratchR.value.data.notes);
            }
            if (invSumR.status === 'fulfilled') setLowStockCount(invSumR.value.data?.lowStock || 0);
            try { const crmR = await api.get('/crm/overview'); setInactivePatientCount(crmR.data?.inactivePatients || 0); } catch {}
            // G3: Fetch pending refill count
            try { const rfR = await api.get('/prescriptions?refillStatus=PENDING'); setPendingRefills(Array.isArray(rfR.data) ? rfR.data.length : 0); } catch {}
            // Shared documents from patients
            try { const sdR = await api.get('/health-vault/shared-with-me'); const unviewed = (sdR.data || []).filter(d => !d.viewedAt); setSharedDocsCount(unviewed.length); } catch {}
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
    }, [clinicId]);

    useEffect(() => { fetchAll(); }, [fetchAll]);

    // B2: Live clock tick
    useEffect(() => {
        const t = setInterval(() => setLiveClock(new Date()), 60000);
        return () => clearInterval(t);
    }, []);

    // g7: Auto-save scratchpad every 30s
    useEffect(() => {
        if (scratchSaved) return;
        const t = setTimeout(persistScratchpad, 30000);
        return () => clearTimeout(t);
    }, [scratchpad, scratchSaved]);

    // Check if physician has any clinics (for first-run banner)
    useEffect(() => {
        api.get('/clinics').then(r => {
            setHasClinics((r.data || []).length > 0);
        }).catch(() => {});
    }, []);

    const saveScratchpad = (val) => {
        setScratchpad(val);
        setScratchSaved(false);
    };
    const persistScratchpad = async () => {
        try {
            await api.put('/analytics/scratchpad', { notes: scratchpad });
            localStorage.setItem('tebrazi_scratchpad', scratchpad); // keep local as fallback
            setScratchSaved(true);
        } catch {
            localStorage.setItem('tebrazi_scratchpad', scratchpad);
            setScratchSaved(true);
        }
    };

    // Post handlers
    const handlePostTip = async () => {
        if (!tipContent.trim()) return;
        setPosting(true);
        try {
            await api.post('/newsfeed', { postType: 'QUICK_ADVICE', content: tipContent.trim(), title: '' });
            setTipContent(''); setPostMode(null);
            setPostSuccess('Quick tip published!');
            setTimeout(() => setPostSuccess(''), 3000);
        } catch { /* silent */ } finally { setPosting(false); }
    };

    const handlePostArticle = async () => {
        if (!articleForm.title || !articleForm.content) return;
        setPosting(true);
        try {
            await api.post('/newsfeed', { ...articleForm, postType: 'CASE_DISCUSSION', tags: [] });
            setArticleForm({ title: '', content: '', category: 'GENERAL' }); setPostMode(null);
            setPostSuccess('Post published!');
            setTimeout(() => setPostSuccess(''), 3000);
        } catch { /* silent */ } finally { setPosting(false); }
    };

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
                        <img src={user.profilePictureUrl} alt="" style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover', border: '3px solid rgba(224,170,62,0.25)', flexShrink: 0 }} />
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

            {/* KPI Row 2 — Practice */}
            <div style={S.kpiGrid}>
                <KPI icon={Pill} label="Prescriptions" value={stats.totalPrescriptions || 0} sub="total" color="#a855f7" onClick={() => navigate('/prescriptions')} />
                <KPI icon={DollarSign} label="Revenue (Month)" value={`${(revenue.thisMonth || 0).toLocaleString()}`} sub={revenue.currency || 'EGP'} color="#22c55e" onClick={() => navigate('/payments')} />
                <KPI icon={MessageSquare} label="Unread Messages" value={unreadMsgs} color={unreadMsgs > 0 ? '#ef4444' : '#64748b'} onClick={() => navigate('/messages')} />
                <KPI icon={Microscope} label="Investigations" value={invSummary?.total || 0} sub={`${invSummary?.completed || 0} done`} color="#06b6d4" onClick={() => navigate('/visits')} />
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

            {/* A1: Telemedicine banner */}
            {telemedSessions.length > 0 && (
                <div onClick={() => navigate('/telemedicine')} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderRadius: 10, backgroundColor: 'rgba(236,72,153,0.06)', border: '1px solid rgba(236,72,153,0.2)', marginBottom: 12, cursor: 'pointer' }}>
                    <Video size={15} color="#ec4899" />
                    <span style={{ fontSize: '0.82rem', color: '#ec4899', fontWeight: 600 }}>
                        {telemedSessions.length} upcoming video session{telemedSessions.length > 1 ? 's' : ''}
                        {telemedSessions[0]?.patientName && <> — Next: <strong>{telemedSessions[0].patientName}</strong></>}
                    </span>
                    <ChevronRight size={14} color="#ec4899" style={{ marginLeft: 'auto' }} />
                </div>
            )}

            {/* Pending-send prescriptions alert (replaces old draft alert) */}
            {draftRxCount > 0 && (
                <div onClick={() => navigate('/prescriptions')} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderRadius: 10, backgroundColor: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.2)', marginBottom: 12, cursor: 'pointer' }}>
                    <Pill size={15} color="#3b82f6" />
                    <span style={{ fontSize: '0.82rem', color: '#3b82f6', fontWeight: 600 }}>{draftRxCount} prescription{draftRxCount > 1 ? 's' : ''} ready to send to patient{draftRxCount > 1 ? 's' : ''}</span>
                    <ChevronRight size={14} color="#3b82f6" style={{ marginLeft: 'auto' }} />
                </div>
            )}

            {/* Low-stock inventory alert */}
            {lowStockCount > 0 && (
                <div onClick={() => navigate('/inventory')} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderRadius: 10, backgroundColor: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.2)', marginBottom: 12, cursor: 'pointer' }}>
                    <Package size={15} color="#f59e0b" />
                    <span style={{ fontSize: '0.82rem', color: '#f59e0b', fontWeight: 600 }}>{lowStockCount} inventory item{lowStockCount > 1 ? 's' : ''} running low — restock needed</span>
                    <ChevronRight size={14} color="#f59e0b" style={{ marginLeft: 'auto' }} />
                </div>
            )}

            {/* Inactive patients CRM alert */}
            {inactivePatientCount > 0 && (
                <div onClick={() => navigate('/crm')} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderRadius: 10, backgroundColor: 'rgba(168,85,247,0.06)', border: '1px solid rgba(168,85,247,0.2)', marginBottom: 12, cursor: 'pointer' }}>
                    <UserMinus size={15} color="#a855f7" />
                    <span style={{ fontSize: '0.82rem', color: '#a855f7', fontWeight: 600 }}>{inactivePatientCount} patient{inactivePatientCount > 1 ? 's' : ''} inactive for 90+ days — send a recall</span>
                    <ChevronRight size={14} color="#a855f7" style={{ marginLeft: 'auto' }} />
                </div>
            )}

            {/* G3: Pending refill requests alert */}
            {pendingRefills > 0 && (
                <div onClick={() => navigate('/prescriptions')} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderRadius: 10, backgroundColor: 'rgba(6,182,212,0.06)', border: '1px solid rgba(6,182,212,0.2)', marginBottom: 12, cursor: 'pointer' }}>
                    <RotateCcw size={15} color="#06b6d4" />
                    <span style={{ fontSize: '0.82rem', color: '#06b6d4', fontWeight: 600 }}>{pendingRefills} prescription refill request{pendingRefills > 1 ? 's' : ''} awaiting review</span>
                    <ChevronRight size={14} color="#06b6d4" style={{ marginLeft: 'auto' }} />
                </div>
            )}

            {/* Shared documents alert */}
            {sharedDocsCount > 0 && (
                <div onClick={() => navigate('/shared-documents')} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderRadius: 10, backgroundColor: 'rgba(168,85,247,0.06)', border: '1px solid rgba(168,85,247,0.2)', marginBottom: 12, cursor: 'pointer' }}>
                    <Share2 size={15} color="#a855f7" />
                    <span style={{ fontSize: '0.82rem', color: '#a855f7', fontWeight: 600 }}>{sharedDocsCount} new document{sharedDocsCount > 1 ? 's' : ''} shared by patient{sharedDocsCount > 1 ? 's' : ''}</span>
                    <ChevronRight size={14} color="#a855f7" style={{ marginLeft: 'auto' }} />
                </div>
            )}

            {/* Waiting Room alert */}
            {queueWaiting > 0 && (
                <div onClick={() => navigate('/waiting-room')} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderRadius: 10, backgroundColor: 'rgba(224,170,62,0.06)', border: '1px solid rgba(224,170,62,0.2)', marginBottom: 12, cursor: 'pointer' }}>
                    <Clock size={15} color="#E0AA3E" />
                    <span style={{ fontSize: '0.82rem', color: '#E0AA3E', fontWeight: 600 }}>{queueWaiting} patient{queueWaiting > 1 ? 's' : ''} waiting in the waiting room</span>
                    <ChevronRight size={14} color="#E0AA3E" style={{ marginLeft: 'auto' }} />
                </div>
            )}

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

            {/* C1: 7-Day Sparkline + C4: clinic filter */}
            <div style={{ display:'grid', gridTemplateColumns: clinics.length > 1 ? '1fr auto' : '1fr', gap: 16, marginBottom: 20, alignItems: 'stretch' }}>
                <div style={S.widget}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: 14 }}>
                        <div style={{ display:'flex', alignItems:'center', gap: 8 }}>
                            <BarChart3 size={16} color="var(--primary)" />
                            <h3 style={S.wTitle}>This Week</h3>
                            <span style={{ ...S.countBadge }}>{stats.weekVisits || 0} visits</span>
                        </div>
                    </div>
                    {weekDays.length > 0 ? (
                        <ResponsiveContainer width="100%" height={80}>
                            <BarChart data={weekDays} margin={{ top: 0, right: 0, left: -30, bottom: 0 }}>
                                <XAxis dataKey="day" tick={{ fontSize: 10, fill: 'var(--text-dim)' }} axisLine={false} tickLine={false} />
                                <YAxis tick={{ fontSize: 10, fill: 'var(--text-dim)' }} axisLine={false} tickLine={false} allowDecimals={false} />
                                <Tooltip contentStyle={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: '0.78rem' }} />
                                <Bar dataKey="count" radius={[4,4,0,0]}>
                                    {weekDays.map((d, i) => (
                                        <Cell key={i} fill={i === weekDays.length - 1 ? '#E0AA3E' : '#3b82f6'} opacity={i === weekDays.length - 1 ? 1 : 0.6} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    ) : <div style={{ height: 80, display:'flex', alignItems:'center', justifyContent:'center', color:'var(--text-dim)', fontSize:'0.8rem' }}>No visit data this week</div>}
                </div>
                {clinics.length > 1 && (
                    <div style={{ ...S.widget, display:'flex', flexDirection:'column', justifyContent:'center', minWidth: 180 }}>
                        <div style={{ display:'flex', alignItems:'center', gap: 6, marginBottom: 8 }}>
                            <Filter size={13} color="var(--text-muted)" />
                            <span style={{ fontSize:'0.78rem', fontWeight:600, color:'var(--text-muted)' }}>Filter by Clinic</span>
                        </div>
                        <select value={clinicId} onChange={e => setClinicId(e.target.value)}
                            style={{ padding:'8px 10px', borderRadius: 8, border:'1px solid var(--border)', backgroundColor:'var(--bg-page)', color:'var(--text-main)', fontSize:'0.85rem', cursor:'pointer' }}>
                            <option value="">All Clinics</option>
                            {clinics.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                    </div>
                )}
            </div>

            {/* Post Composer Widget */}
            <div style={S.widget}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <PenLine size={16} color="#E0AA3E" />
                        <h3 style={S.wTitle}>Create Post</h3>
                    </div>
                    <button onClick={() => navigate('/newsfeed')} style={S.viewAll}>
                        View Feed <ChevronRight size={12} />
                    </button>
                </div>

                {postSuccess && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, backgroundColor: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)', color: '#22c55e', fontSize: '0.82rem', fontWeight: 600, marginBottom: 12 }}>
                        <CheckCircle2 size={14} /> {postSuccess}
                    </div>
                )}

                {/* Mode selector */}
                {!postMode && (
                    <div style={{ display: 'flex', gap: 10 }}>
                        <button onClick={() => setPostMode('tip')} style={{
                            flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                            padding: '14px 16px', borderRadius: 10, border: '1px solid rgba(234,179,8,0.25)',
                            background: 'rgba(234,179,8,0.04)', color: '#eab308', fontSize: '0.88rem',
                            fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s'
                        }}>
                            <Lightbulb size={18} /> Quick Health Tip
                        </button>
                        <button onClick={() => setPostMode('article')} style={{
                            flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                            padding: '14px 16px', borderRadius: 10, border: '1px solid rgba(59,130,246,0.25)',
                            background: 'rgba(59,130,246,0.04)', color: '#3b82f6', fontSize: '0.88rem',
                            fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s'
                        }}>
                            <Newspaper size={18} /> Case Discussion
                        </button>
                    </div>
                )}

                {/* Quick Tip form */}
                {postMode === 'tip' && (
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                            <Lightbulb size={14} color="#eab308" />
                            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#eab308' }}>Quick Health Tip</span>
                            <span style={{ fontSize: '0.68rem', color: tipContent.length > 250 ? '#ef4444' : 'var(--text-dim)', marginLeft: 'auto' }}>{tipContent.length}/280</span>
                        </div>
                        <textarea
                            value={tipContent}
                            onChange={e => { if (e.target.value.length <= 280) setTipContent(e.target.value); }}
                            rows={3}
                            placeholder="💡 Share a quick health tip with your patients..."
                            style={{ width: '100%', padding: '12px', borderRadius: 10, border: '1px solid rgba(234,179,8,0.25)', backgroundColor: 'var(--bg-page)', color: 'var(--text-main)', fontSize: '0.88rem', outline: 'none', resize: 'none', fontFamily: 'inherit', boxSizing: 'border-box', marginBottom: 10 }}
                            autoFocus
                        />
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                            <button onClick={() => { setPostMode(null); setTipContent(''); }} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontWeight: 600, cursor: 'pointer', fontSize: '0.82rem' }}>Cancel</button>
                            <button onClick={handlePostTip} disabled={!tipContent.trim() || posting} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: tipContent.trim() ? '#eab308' : 'var(--border)', color: tipContent.trim() ? '#000' : 'var(--text-dim)', fontWeight: 600, cursor: tipContent.trim() ? 'pointer' : 'default', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                                <Send size={13} /> {posting ? 'Posting...' : 'Post Tip'}
                            </button>
                        </div>
                    </div>
                )}

                {/* Case Discussion form */}
                {postMode === 'article' && (
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                            <Newspaper size={14} color="#3b82f6" />
                            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#3b82f6' }}>Case Discussion</span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
                            <input
                                value={articleForm.title}
                                onChange={e => setArticleForm(p => ({ ...p, title: e.target.value }))}
                                placeholder="Post title *"
                                style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-page)', color: 'var(--text-main)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }}
                                autoFocus
                            />
                            <textarea
                                value={articleForm.content}
                                onChange={e => setArticleForm(p => ({ ...p, content: e.target.value }))}
                                rows={4}
                                placeholder="Write your case discussion, clinical insight, or medical update..."
                                style={{ width: '100%', padding: '12px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-page)', color: 'var(--text-main)', fontSize: '0.88rem', outline: 'none', resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box' }}
                            />
                            <select
                                value={articleForm.category}
                                onChange={e => setArticleForm(p => ({ ...p, category: e.target.value }))}
                                style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-page)', color: 'var(--text-main)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box', appearance: 'auto' }}
                            >
                                <option value="GENERAL">General</option>
                                <option value="RESEARCH">Research</option>
                                <option value="CLINICAL_UPDATE">Clinical Update</option>
                                <option value="DRUG_ALERT">Drug Alert</option>
                                <option value="CME">CME</option>
                                <option value="COMMUNITY">Community</option>
                            </select>
                        </div>
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                            <button onClick={() => { setPostMode(null); setArticleForm({ title: '', content: '', category: 'GENERAL' }); }} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontWeight: 600, cursor: 'pointer', fontSize: '0.82rem' }}>Cancel</button>
                            <button onClick={handlePostArticle} disabled={!articleForm.title || !articleForm.content || posting} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: (articleForm.title && articleForm.content) ? '#3b82f6' : 'var(--border)', color: (articleForm.title && articleForm.content) ? '#fff' : 'var(--text-dim)', fontWeight: 600, cursor: (articleForm.title && articleForm.content) ? 'pointer' : 'default', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                                <Send size={13} /> {posting ? 'Publishing...' : 'Publish'}
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Quick Actions + Scratchpad */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginTop: 4 }}>
                <div style={S.widget}>
                    <h3 style={S.wTitle}>Quick Actions</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginTop: 12 }}>
                        <QA icon={ClipboardList} label="Start Visit" color="#22c55e" onClick={() => navigate('/visits')} />
                        <QA icon={Calendar} label="Schedule" color="#E0AA3E" onClick={() => navigate('/appointments')} />
                        <QA icon={Pill} label="Write Rx" color="#a855f7" onClick={() => navigate('/prescriptions')} />
                        <QA icon={MessageSquare} label="Messages" color="#3b82f6" onClick={() => navigate('/messages')} />
                        <QA icon={Clock} label="Waiting Room" color="#f59e0b" onClick={() => navigate('/waiting-room')} />
                        <QA icon={Eye} label="My Profile" color="#06b6d4" onClick={() => navigate(`/doctor/${user?.id}`)} />
                        <QA icon={BookOpen} label="Ask Razi" color="#10b981" onClick={() => navigate('/clinical-reference')} />
                    </div>
                </div>

                <div style={S.widget}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3 style={{ ...S.wTitle, display: 'flex', alignItems: 'center', gap: 8 }}>
                            <StickyNote size={16} color="#f59e0b" /> Scratchpad
                        </h3>
                        <button onClick={persistScratchpad} style={{ ...S.saveBtn, opacity: scratchSaved ? 0.4 : 1 }} disabled={scratchSaved}>
                            <Save size={12} /> {scratchSaved ? 'Saved' : 'Save'}
                        </button>
                    </div>
                    <textarea
                        value={scratchpad}
                        onChange={(e) => saveScratchpad(e.target.value)}
                        onBlur={persistScratchpad}
                        placeholder="Quick notes, reminders, to-dos..."
                        style={S.scratchArea}
                    />
                </div>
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

const QA = ({ icon: Icon, label, color, onClick }) => (
    <button onClick={onClick} style={S.qaBtn}>
        <div style={{ ...S.qaIcon, background: `${color}15`, color }}><Icon size={18} /></div>
        <span style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-main)' }}>{label}</span>
    </button>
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
    qaBtn: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '16px 10px', background: 'var(--bg-page, #0F0F0F)', border: '1px solid var(--border, #333)', borderRadius: 10, cursor: 'pointer', transition: 'all 0.2s', color: 'var(--text-main)' },
    qaIcon: { width: 38, height: 38, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' },
    saveBtn: { display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' },
    scratchArea: { width: '100%', minHeight: 120, marginTop: 10, padding: 12, borderRadius: 10, border: '1px solid var(--border, #333)', background: 'var(--bg-page, #0F0F0F)', color: 'var(--text-main)', fontSize: '0.85rem', resize: 'vertical', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' },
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
