import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from './LanguageSwitcher';
import ClinicSwitcher from './ClinicSwitcher';
import ContextSwitcher from './ContextSwitcher';
import { useUserContext } from '../contexts/UserContextProvider';
import {
    Home, Users, BarChart3, FileText, HelpCircle,
    GraduationCap, X, BookOpen, LayoutDashboard,
    Stethoscope, ClipboardList, Pill, FolderOpen, Package, Target,
    Heart, Clock, Building2, Calendar, Video, CreditCard, Newspaper, Bell, Link2, MessageSquare, BookOpenCheck, Bot, Shield, UserCog, FilePlus, Sparkles
} from 'lucide-react';
import './Sidebar.css';

const Sidebar = ({ isOpen, onClose, onToggleResearch }) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const location = useLocation();

    // Active context from UserContextProvider
    const { activeContext, isPersonalMode, isClinicMode, isPhysicianMode, hasClinicAccess, staffRole } = useUserContext();

    // User data - initialized from localStorage
    const [userData] = useState(() => {
        const userStr = localStorage.getItem('user');
        if (userStr) {
            try {
                const user = JSON.parse(userStr);
                return {
                    name: user.displayName || user.name || 'User',
                    role: user.role || 'USER',
                    userType: user.userType || 'PATIENT',
                    profilePictureUrl: user.profilePictureUrl || null
                };
            } catch (error) {
                console.error('Failed to load user data:', error);
            }
        }
        return { name: 'User', role: 'USER', userType: 'PATIENT' };
    });

    const userType = userData.userType;

    const isActive = (path) => {
        if (path === '/') return location.pathname === '/';
        return location.pathname.startsWith(path);
    };

    // ─── Navigation Definitions by UserType ─────────────────────────────

    const physicianNav = [
        // TODAY — what the doctor sees first when they open the app
        { type: 'section', label: t('nav.today', 'Today') },
        { id: 'home', label: t('nav.dashboard', 'Dashboard'), path: '/', icon: Home },
        { id: 'appointments', label: t('nav.appointments', 'Appointments'), path: '/appointments', icon: Calendar },
        { id: 'waiting-room', label: t('nav.waitingRoom', 'Waiting Room'), path: '/waiting-room', icon: Clock },

        // CLINICAL — the core work
        { type: 'section', label: t('nav.clinical', 'Clinical') },
        { id: 'clinical-reference', label: t('nav.clinicalRef', 'Ask Razi'), path: '/clinical-reference', icon: BookOpen },
        { id: 'connections', label: t('nav.myPatients', 'My Patients'), path: '/connections', icon: Users },
        { id: 'visits', label: t('nav.visits', 'Visits'), path: '/visits', icon: ClipboardList },
        { id: 'prescriptions', label: t('nav.prescriptions', 'Prescriptions'), path: '/prescriptions', icon: Pill },
        { id: 'telemedicine', label: t('nav.telemedicine', 'Telemedicine'), path: '/telemedicine', icon: Video },
        { id: 'reminders', label: t('nav.reminders', 'Reminders'), path: '/reminders', icon: Bell },
        { id: 'messages', label: t('nav.messages', 'Messages'), path: '/messages', icon: MessageSquare },
        // PRACTICE — business management (less frequent)
        { type: 'section', label: t('nav.practice', 'Practice') },
        { id: 'clinics', label: t('nav.myClinics', 'My Clinics'), path: '/clinics', icon: Building2 },
        { id: 'clinic-analytics', label: t('nav.clinicAnalytics', 'Ask Hawi'), path: '/clinic-analytics', icon: Sparkles },
        { id: 'payments', label: t('nav.payments', 'Payments'), path: '/payments', icon: CreditCard },
        { id: 'crm', label: t('nav.crm', 'Patient CRM'), path: '/crm', icon: Target },
        { id: 'inventory', label: t('nav.inventory', 'Inventory'), path: '/inventory', icon: Package },
        { id: 'dashboards', label: t('nav.dashboards', 'Dashboards'), path: '/analytics/dashboards', icon: LayoutDashboard },

        // COMMUNITY
        { type: 'section', label: t('nav.community', 'Community') },
        { id: 'newsfeed', label: t('nav.newsfeed', 'Newsfeed'), path: '/newsfeed', icon: Newspaper },
        { id: 'clubs', label: t('nav.clubs', 'Specialty Clubs'), path: '/clubs', icon: Users },
    ];

    const patientNav = [
        // HOME — overview
        { type: 'section', label: t('nav.care', 'Care') },
        { id: 'home', label: t('nav.dashboard', 'Dashboard'), path: '/', icon: Home },
        { id: 'appointments', label: t('nav.appointments', 'Appointments'), path: '/appointments', icon: Calendar },
        { id: 'waiting-room', label: t('nav.waitingRoom', 'Waiting Room'), path: '/waiting-room', icon: Clock },
        { id: 'visits', label: t('nav.visitHistory', 'Visit Inbox'), path: '/visit-inbox', icon: FileText },
        { id: 'prescriptions', label: t('nav.prescriptions', 'Prescriptions'), path: '/prescriptions', icon: Pill },

        // CONNECT — communication with doctors
        { type: 'section', label: t('nav.connect', 'Connect') },
        { id: 'doctors-list', label: t('nav.doctorsList', 'My Doctors'), path: '/connections', icon: Stethoscope },
        { id: 'messages', label: t('nav.messages', 'Messages'), path: '/messages', icon: MessageSquare },
        { id: 'telemedicine', label: t('nav.telemedicine', 'Telemedicine'), path: '/telemedicine', icon: Video },

        // MY HEALTH — personal health records
        { type: 'section', label: t('nav.myHealth', 'My Health') },
        { id: 'profile', label: t('nav.healthProfile', 'Health Profile'), path: '/health-profile', icon: Heart },
        { id: 'family', label: t('nav.family', 'Family'), path: '/family', icon: Users },
        { id: 'timeline', label: t('nav.healthTimeline', 'Timeline'), path: '/health-timeline', icon: Clock },
        { id: 'vault', label: t('nav.healthVault', 'Health Vault'), path: '/health-vault', icon: FolderOpen },
        { id: 'womens-health', label: t('nav.womensHealth', "Women's Health"), path: '/womens-health', icon: Heart },

        // SUPPORT — AI assistant, alerts, and extras
        { type: 'section', label: t('nav.support', 'Support') },
        { id: 'health-chat', label: t('nav.healthChat', 'Health Assistant'), path: '/health-chat', icon: Bot },
        { id: 'reminders', label: t('nav.reminders', 'Reminders'), path: '/reminders', icon: Bell },
        { id: 'health-alerts', label: t('nav.healthAlerts', 'Health Alerts'), path: '/health-alerts', icon: Shield },
        { id: 'newsfeed', label: t('nav.healthFeed', 'Health Feed'), path: '/newsfeed', icon: Newspaper },
        { id: 'join-clinic', label: t('nav.joinClinic', 'Join Clinic'), path: '/join-clinic', icon: Link2 },
    ];

    const assistantNav = [
        { type: 'section', label: 'Clinic' },
        { id: 'home', label: 'Dashboard', path: '/', icon: Home },
        { id: 'waiting-room', label: 'Waiting Room', path: '/waiting-room', icon: Clock },
        { id: 'appointments', label: 'Appointments', path: '/appointments', icon: Calendar },
        { id: 'patients', label: 'Patients', path: '/connections', icon: Users },
        { id: 'reminders', label: 'Reminders', path: '/reminders', icon: Bell },
    ];

    // Select navigation based on active CONTEXT (not just userType)
    const getNavItems = () => {
        // Clinic/assistant context → show assistant nav
        if (isClinicMode) return assistantNav;
        // Physician in PERSONAL HEALTH mode → show personal/patient nav
        if (userType === 'PHYSICIAN' && isPersonalMode) return patientNav;
        // Physician in physician context (or no context set yet) → physician nav
        if (userType === 'PHYSICIAN') return physicianNav;
        // PATIENT with a physician context
        if (isPhysicianMode) return physicianNav;
        // Default: patient nav
        return patientNav;
    };

    const navItems = getNavItems();

    const handleNavigation = (path) => {
        navigate(path);
        if (onClose) onClose(); // Close sidebar on mobile
    };



    return (
        <aside className={`sidebar${isOpen ? ' open' : ''}`}>
            {/* Header */}
            <div className="sidebar-header">
                <div className="sidebar-logo">
                    <img src="/assets/logo.png" alt="Tebrazi Logo" style={{ width: '40px', height: '40px', objectFit: 'contain' }} />
                </div>
                <div className="sidebar-branding">
                    <div className="brand-name">Tebrazi</div>
                </div>
                {onClose && <button className="mobile-close-btn" onClick={onClose} aria-label="Close menu"><X size={20} /></button>}
            </div>



            {/* Context Switcher — shown when user has clinic access */}
            <ContextSwitcher />

            {/* Clinic Switcher — physicians only, when in physician context */}
            {userType === 'PHYSICIAN' && isPhysicianMode && <ClinicSwitcher />}

            {/* Navigation */}
            <nav className="sidebar-nav">
                {navItems.map((item, index) => {
                    if (item.type === 'section') {
                        return (
                            <div key={`section-${index}`} className="nav-section">
                                <div className="section-label">{item.label}</div>
                            </div>
                        );
                    }

                    return (
                        <button
                            key={item.id}
                            className={`nav-item ${isActive(item.path) ? 'active' : ''}`}
                            onClick={() => handleNavigation(item.path)}
                        >
                            <item.icon size={18} className="nav-icon" />
                            <span className="nav-label">{item.label}</span>
                        </button>
                    );
                })}
            </nav>

            {/* Footer */}
            <div className="sidebar-footer">
                <div className="footer-links" style={{ padding: '8px 12px', borderBottom: 'none' }}>
                    <LanguageSwitcher />
                </div>
                {/* System Links */}
                <div className="footer-links">
                    <button className="footer-link" onClick={() => handleNavigation('/docs')}>
                        <HelpCircle size={16} />
                        <span>{t('nav.docs', 'Documentation')}</span>
                    </button>
                    <button className="footer-link" onClick={() => handleNavigation('/campus')}>
                        <GraduationCap size={16} />
                        <span>{t('nav.campus', 'Campus')}</span>
                    </button>
                </div>

                {/* Research Mode Toggle (N5) */}
                {onToggleResearch && (
                    <button className="footer-link" onClick={() => { onToggleResearch(); if (onClose) onClose(); }}>
                        <BookOpenCheck size={16} />
                        <span>{t('nav.researchMode', 'Research Mode')}</span>
                    </button>
                )}
            </div>
        </aside>
    );
};

export default Sidebar;
