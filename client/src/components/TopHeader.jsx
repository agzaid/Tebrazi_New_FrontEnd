import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useUserContext } from '../contexts/UserContextProvider';
import NotificationCenter from './NotificationCenter';
import {
    Menu, Search, MessageSquare, ChevronDown,
    Sun, Moon, Settings, LogOut, User,
    Home, Users, BarChart3, FileText, HelpCircle,
    Stethoscope, ClipboardList, Pill, FolderOpen, Package, Target,
    Heart, Clock, Building2, Calendar, Video, CreditCard, Newspaper, Bell, Link2, BookOpenCheck, Bot, Shield, UserCog
} from 'lucide-react';
import api, { fileUrl } from '../services/api';
import './TopHeader.css';

/**
 * TopHeader — Global actions bar
 *
 * Contains: Search (Ctrl+K), Messages badge, Notifications, User menu.
 * Replaces the sidebar header/footer for these global actions.
 */
const TopHeader = ({ onOpenSidebar, researchMode }) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const location = useLocation();
    const { resetContext } = useUserContext();

    // ── User data ──
    const [userData] = useState(() => {
        try {
            const user = JSON.parse(localStorage.getItem('user'));
            return {
                name: user?.displayName || user?.name || 'User',
                userType: user?.userType || 'PATIENT',
                profilePictureUrl: user?.profilePictureUrl || null,
            };
        } catch {
            return { name: 'User', userType: 'PATIENT', profilePictureUrl: null };
        }
    });

    // ── Theme ──
    const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');

    // Apply theme on mount and change
    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
    }, [theme]);

    const toggleTheme = () => {
        setTheme(prev => prev === 'dark' ? 'light' : 'dark');
    };

    // ── Messages unread count (polled every 30s) ──
    const [unreadMessages, setUnreadMessages] = useState(0);
    useEffect(() => {
        const fetchUnread = async () => {
            try {
                const res = await api.get('/messages/conversations');
                const total = (res.data || []).reduce((sum, c) => sum + (c.unreadCount || 0), 0);
                setUnreadMessages(total);
            } catch {}
        };
        fetchUnread();
        const interval = setInterval(fetchUnread, 30000);
        return () => clearInterval(interval);
    }, []);

    // ── Search (command palette) ──
    const [searchQuery, setSearchQuery] = useState('');
    const [searchOpen, setSearchOpen] = useState(false);
    const searchRef = useRef(null);
    const searchInputRef = useRef(null);

    // Ctrl+K shortcut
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

    // Close search dropdown on outside click
    useEffect(() => {
        const handler = (e) => {
            if (searchRef.current && !searchRef.current.contains(e.target)) {
                setSearchOpen(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    // ── Navigation items for search ──
    const { activeContext, isPersonalMode, isClinicMode, isPhysicianMode, staffRole } = useUserContext();
    const userType = userData.userType;

    const allNavItems = [
        { id: 'home', label: t('nav.dashboard', 'Dashboard'), path: '/', icon: Home },
        { id: 'connections', label: t('nav.myPatients', 'My Patients'), path: '/connections', icon: Users },
        { id: 'appointments', label: t('nav.appointments', 'Appointments'), path: '/appointments', icon: Calendar },
        { id: 'visits', label: t('nav.visits', 'Visits'), path: '/visits', icon: ClipboardList },
        { id: 'prescriptions', label: t('nav.prescriptions', 'Prescriptions'), path: '/prescriptions', icon: Pill },
        { id: 'messages', label: t('nav.messages', 'Messages'), path: '/messages', icon: MessageSquare },
        { id: 'clinics', label: t('nav.myClinics', 'My Clinics'), path: '/clinics', icon: Building2 },
        { id: 'clinic-analytics', label: t('nav.clinicAnalytics', 'Clinic Analytics'), path: '/clinic-analytics', icon: BarChart3 },
        { id: 'payments', label: t('nav.payments', 'Payments'), path: '/payments', icon: CreditCard },
        { id: 'settings', label: 'Settings', path: '/settings', icon: Settings },
        { id: 'health-profile', label: t('nav.healthProfile', 'Health Profile'), path: '/health-profile', icon: Heart },
        { id: 'health-chat', label: t('nav.healthChat', 'Health Assistant'), path: '/health-chat', icon: Bot },
        { id: 'telemedicine', label: t('nav.telemedicine', 'Telemedicine'), path: '/telemedicine', icon: Video },
        { id: 'newsfeed', label: t('nav.newsfeed', 'Newsfeed'), path: '/newsfeed', icon: Newspaper },
        { id: 'inventory', label: t('nav.inventory', 'Inventory'), path: '/inventory', icon: Package },
        { id: 'crm', label: t('nav.crm', 'Patient CRM'), path: '/crm', icon: Target },
        { id: 'waiting-room', label: t('nav.waitingRoom', 'Waiting Room'), path: '/waiting-room', icon: Clock },
        { id: 'reminders', label: t('nav.reminders', 'Reminders'), path: '/reminders', icon: Bell },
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
            if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
                setUserMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const handleLogout = () => {
        localStorage.removeItem('user');
        localStorage.removeItem('token');
        resetContext();
        navigate('/login');
    };

    if (researchMode) return null;

    return (
        <header className="top-header">
            {/* ── Left ── */}
            <div className="header-left">
                <button className="header-hamburger" onClick={onOpenSidebar} aria-label="Open menu">
                    <Menu size={20} />
                </button>

                {/* Search */}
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
                {/* Messages */}
                <button
                    className="header-action-btn"
                    onClick={() => navigate('/messages')}
                    title={`${unreadMessages} unread messages`}
                >
                    <MessageSquare size={19} />
                    {unreadMessages > 0 && (
                        <span className="header-badge">
                            {unreadMessages > 99 ? '99+' : unreadMessages}
                        </span>
                    )}
                </button>

                {/* Notifications */}
                <NotificationCenter />

                <div className="header-separator" />

                {/* User Menu */}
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
                                <span>Settings</span>
                            </button>
                            <button className="header-dropdown-item" onClick={() => { toggleTheme(); }}>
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

export default TopHeader;
