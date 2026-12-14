import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Menu, Search, ChevronDown, Sun, Moon, Settings, LogOut,
    Bell, Check, CheckCheck, X,
    Home, Heart, Bot, Clock, FolderOpen, Shield, Syringe,
    Stethoscope, Calendar, FileText, Pill, Users, AlarmClock
} from 'lucide-react';
import patientApi from './patientApi';
import toast from '../utils/toast';
import '../components/TopHeader.css';
import './patient.css';

/**
 * Rewrite /uploads/... paths to /api/files/... so they go through the Netlify proxy.
 * Local copy of the doctor app's `fileUrl` — the patient area never imports services/api.
 */
const fileUrl = (url) => {
    if (!url) return url;
    if (url.startsWith('/uploads/')) return url.replace('/uploads/', '/api/files/');
    return url;
};

const NOTIFICATION_TYPES = {
    CONNECTION_REQUEST: { icon: Users, color: '#a855f7' },
    CONNECTION_ACCEPTED: { icon: Users, color: '#22c55e' },
    APPOINTMENT_BOOKED: { icon: Calendar, color: '#3b82f6' },
    APPOINTMENT_CONFIRMED: { icon: Calendar, color: '#22c55e' },
    APPOINTMENT_CANCELLED: { icon: Calendar, color: '#ef4444' },
    APPOINTMENT_REMINDER: { icon: Calendar, color: '#f59e0b' },
    VISIT_COMPLETED: { icon: FileText, color: '#22c55e' },
    PRESCRIPTION_SENT: { icon: Pill, color: '#E0AA3E' },
    REFILL_RESPONSE: { icon: Pill, color: '#22c55e' },
    MEDICATION_STOPPED: { icon: Pill, color: '#ef4444' },
    MEDICATION_REMINDER: { icon: Bell, color: '#E0AA3E' },
    MEDICATION_DUE: { icon: Bell, color: '#0f9d8a' },
    FOLLOW_UP_REMINDER: { icon: Clock, color: '#f59e0b' },
    LAB_RESULT_UPLOADED: { icon: FileText, color: '#0ea5e9' },
    DOCUMENT_SHARED: { icon: FolderOpen, color: '#06b6d4' },
    DOCUMENT_UPLOADED: { icon: FolderOpen, color: '#0ea5e9' },
    DRUG_INTERACTION_ALERT: { icon: Shield, color: '#ef4444' },
    FAMILY_HEALTH_ALERT: { icon: Heart, color: '#ec4899' },
    INTAKE_FORM_REQUEST: { icon: FileText, color: '#8b5cf6' },
    SYSTEM: { icon: Bell, color: '#64748b' },
};

/** Where a notification takes the patient when tapped. */
const NOTIFICATION_TARGET = {
    CONNECTION_REQUEST: '/connections',
    CONNECTION_ACCEPTED: '/connections',
    APPOINTMENT_BOOKED: '/appointments',
    APPOINTMENT_CONFIRMED: '/appointments',
    APPOINTMENT_CANCELLED: '/appointments',
    APPOINTMENT_REMINDER: '/appointments',
    VISIT_COMPLETED: '/visit-inbox',
    PRESCRIPTION_SENT: '/prescriptions',
    REFILL_RESPONSE: '/prescriptions',
    MEDICATION_STOPPED: '/prescriptions',
    MEDICATION_REMINDER: '/reminders',
    MEDICATION_DUE: '/pill-organizer',
    FOLLOW_UP_REMINDER: '/reminders',
    LAB_RESULT_UPLOADED: '/health-vault',
    DOCUMENT_SHARED: '/health-vault',
    DOCUMENT_UPLOADED: '/health-vault',
    DRUG_INTERACTION_ALERT: '/health-alerts',
    FAMILY_HEALTH_ALERT: '/family',
    INTAKE_FORM_REQUEST: '/appointments',
};

const timeAgo = (date) => {
    const diff = (Date.now() - new Date(date).getTime()) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
};

/**
 * PatientNotifications — patient-local notification dropdown.
 *
 * The shared `components/NotificationCenter` is hard-wired to `services/api` (the doctor
 * instance, clinic-scoped); the patient area must go through `patientApi`, so this is a
 * local copy rather than an edit to the shared component.
 */
const PatientNotifications = () => {
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const ref = useRef(null);

    // Poll the unread count; when it goes UP, pop the newest notification up so a due dose is
    // noticed even when the bell is out of sight.
    const lastCount = useRef(null);
    useEffect(() => {
        const fetchCount = () => {
            patientApi.get('/notifications/unread-count')
                .then(r => {
                    const count = r.data?.count || 0;
                    if (lastCount.current !== null && count > lastCount.current) {
                        patientApi.get('/notifications?limit=1')
                            .then(n => {
                                const latest = Array.isArray(n.data) ? n.data[0] : null;
                                if (latest) toast.info(`${latest.title} — ${latest.message}`);
                            })
                            .catch(() => { });
                    }
                    lastCount.current = count;
                    setUnreadCount(count);
                })
                .catch(() => { });
        };
        fetchCount();
        const interval = setInterval(fetchCount, 15000);
        window.addEventListener('focus', fetchCount);
        return () => {
            clearInterval(interval);
            window.removeEventListener('focus', fetchCount);
        };
    }, []);

    // Fetch the list when the panel opens
    useEffect(() => {
        if (!open) return;
        setLoading(true);
        patientApi.get('/notifications?limit=25')
            .then(r => setNotifications(Array.isArray(r.data) ? r.data : []))
            .catch(() => { })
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
            await patientApi.put(`/notifications/${id}/read`);
            setNotifications(prev => prev.map(n => (n.id === id ? { ...n, isRead: true } : n)));
            setUnreadCount(prev => Math.max(0, prev - 1));
        } catch { /* non-blocking */ }
    };

    const markAllRead = async () => {
        try {
            await patientApi.put('/notifications/read-all');
            setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
            setUnreadCount(0);
        } catch { /* non-blocking */ }
    };

    const handleClick = (n) => {
        if (!n.isRead) markRead(n.id);
        setOpen(false);
        // Ids ride inside the `data` payload — deep-link when one is present.
        const visitId = n.data?.visitId;
        if (visitId) { navigate(`/visits/${visitId}`); return; }
        const target = NOTIFICATION_TARGET[n.type];
        if (target) navigate(target);
    };

    return (
        <div ref={ref} style={{ position: 'relative' }}>
            <button onClick={() => setOpen(!open)} aria-label="Notifications" style={{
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

            {open && (
                <div style={{
                    position: 'absolute', top: '100%', insetInlineEnd: 0, marginTop: '8px',
                    width: '380px', maxWidth: 'calc(100vw - 32px)', maxHeight: '480px', overflow: 'auto',
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)', boxShadow: '0 12px 40px rgba(0,0,0,0.25)',
                    zIndex: 1000
                }}>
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
                            <button onClick={() => setOpen(false)} aria-label="Close" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)' }}><X size={16} /></button>
                        </div>
                    </div>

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
                                const cfg = NOTIFICATION_TYPES[n.type] || NOTIFICATION_TYPES.SYSTEM;
                                const Icon = cfg.icon;
                                return (
                                    <button key={n.id} onClick={() => handleClick(n)} style={{
                                        width: '100%', display: 'flex', alignItems: 'flex-start', gap: '10px',
                                        padding: '12px 16px', border: 'none', cursor: 'pointer', textAlign: 'start',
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

/**
 * PatientTopHeader — global actions bar for the patient area.
 *
 * Mirrors `components/TopHeader` (search palette, theme toggle, notifications, user menu)
 * but is clinic-free and talks only to `patientApi`.
 */
const PatientTopHeader = ({ onOpenSidebar }) => {
    const { t } = useTranslation();
    const navigate = useNavigate();

    // ── User data ──
    const [userData] = useState(() => {
        try {
            const user = JSON.parse(localStorage.getItem('user'));
            return {
                name: user?.displayName || user?.name || 'User',
                profilePictureUrl: user?.profilePictureUrl || null,
            };
        } catch {
            return { name: 'User', profilePictureUrl: null };
        }
    });

    // ── Theme ──
    const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
    }, [theme]);

    const toggleTheme = () => setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));

    // ── Search (command palette) ──
    const [searchQuery, setSearchQuery] = useState('');
    const [searchOpen, setSearchOpen] = useState(false);
    const searchRef = useRef(null);
    const searchInputRef = useRef(null);

    useEffect(() => {
        const handler = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
                e.preventDefault();
                searchInputRef.current?.focus();
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, []);

    useEffect(() => {
        const handler = (e) => {
            if (searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const allNavItems = [
        { id: 'dashboard', label: t('nav.dashboard', 'Dashboard'), path: '/dashboard', icon: Home },
        { id: 'health-profile', label: t('nav.healthProfile', 'Health Profile'), path: '/health-profile', icon: Heart },
        { id: 'health-chat', label: t('nav.healthChat', 'Health Chat'), path: '/health-chat', icon: Bot },
        { id: 'health-timeline', label: t('nav.timeline', 'Timeline'), path: '/health-timeline', icon: Clock },
        { id: 'health-vault', label: t('nav.healthVault', 'Health Vault'), path: '/health-vault', icon: FolderOpen },
        { id: 'womens-health', label: t('nav.womensHealth', "Women's Health"), path: '/womens-health', icon: Heart },
        { id: 'child-vaccines', label: t('nav.childVaccines', 'Child Vaccines'), path: '/child-vaccines', icon: Syringe },
        { id: 'health-alerts', label: t('nav.healthAlerts', 'Health Alerts'), path: '/health-alerts', icon: Shield },
        { id: 'connections', label: t('nav.careTeam', 'Care Team'), path: '/connections', icon: Stethoscope },
        { id: 'appointments', label: t('nav.appointments', 'Appointments'), path: '/appointments', icon: Calendar },
        { id: 'visit-inbox', label: t('nav.myVisits', 'My Visits'), path: '/visit-inbox', icon: FileText },
        { id: 'prescriptions', label: t('nav.prescriptions', 'Prescriptions'), path: '/prescriptions', icon: Pill },
        { id: 'pill-organizer', label: t('nav.pillOrganizer', 'Pill Organiser'), path: '/pill-organizer', icon: AlarmClock },
        { id: 'family', label: t('nav.familyHub', 'Family Hub'), path: '/family', icon: Users },
        { id: 'reminders', label: t('nav.reminders', 'Reminders'), path: '/reminders', icon: Bell },
        { id: 'settings', label: t('nav.settings', 'Settings'), path: '/settings', icon: Settings },
    ];

    const searchResults = searchQuery.length > 0
        ? allNavItems.filter(item => {
            const q = searchQuery.toLowerCase();
            return item.label.toLowerCase().includes(q) || item.id.includes(q);
        }).slice(0, 8)
        : [];

    const handleSearchNav = (path) => {
        navigate(path);
        setSearchQuery('');
        setSearchOpen(false);
    };

    // ── User menu ──
    const [userMenuOpen, setUserMenuOpen] = useState(false);
    const userMenuRef = useRef(null);

    useEffect(() => {
        const handler = (e) => {
            if (userMenuRef.current && !userMenuRef.current.contains(e.target)) setUserMenuOpen(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const handleLogout = () => {
        localStorage.removeItem('user');
        localStorage.removeItem('token');
        navigate('/login');
    };

    return (
        <header className="top-header">
            {/* ── Left ── */}
            <div className="header-left">
                <button className="header-hamburger" onClick={onOpenSidebar} aria-label="Open menu">
                    <Menu size={20} />
                </button>

                <div className="header-search" ref={searchRef}>
                    <input
                        ref={searchInputRef}
                        type="text"
                        className="header-search-input"
                        placeholder={t('nav.searchPlaceholder', 'Jump to... (⌘K)')}
                        value={searchQuery}
                        onChange={(e) => {
                            setSearchQuery(e.target.value);
                            setSearchOpen(e.target.value.length > 0);
                        }}
                        onFocus={() => searchQuery.length > 0 && setSearchOpen(true)}
                    />
                    <Search size={15} className="header-search-icon" />
                    {!searchQuery && <span className="header-search-kbd">⌘K</span>}

                    {searchOpen && searchResults.length > 0 && (
                        <div className="header-search-dropdown">
                            {searchResults.map(item => (
                                <button
                                    key={item.id}
                                    className="header-search-result"
                                    onClick={() => handleSearchNav(item.path)}
                                >
                                    <item.icon size={16} />
                                    <span>{item.label}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* ── Right ── */}
            <div className="header-right">
                <PatientNotifications />

                <div className="header-separator" />

                <div style={{ position: 'relative' }} ref={userMenuRef}>
                    <button
                        className="header-user-btn"
                        onClick={() => setUserMenuOpen(!userMenuOpen)}
                        aria-expanded={userMenuOpen}
                    >
                        <div className="header-user-avatar">
                            {userData.profilePictureUrl
                                ? <img src={fileUrl(userData.profilePictureUrl)} alt="" />
                                : userData.name.charAt(0).toUpperCase()
                            }
                        </div>
                        <span className="header-user-name">{userData.name}</span>
                        <ChevronDown size={14} className="header-user-chevron" />
                    </button>

                    {userMenuOpen && (
                        <div className="header-user-dropdown">
                            <button className="header-dropdown-item" onClick={() => { navigate('/settings'); setUserMenuOpen(false); }}>
                                <Settings size={16} />
                                <span>{t('nav.settings', 'Settings')}</span>
                            </button>
                            <button className="header-dropdown-item" onClick={toggleTheme}>
                                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                                <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                            </button>
                            <div className="header-dropdown-divider" />
                            <button className="header-dropdown-item danger" onClick={handleLogout}>
                                <LogOut size={16} />
                                <span>Log Out</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
};

export default PatientTopHeader;
