import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../components/LanguageSwitcher';
import {
    Home, Heart, Bot, Clock, FolderOpen, Shield, Syringe,
    Stethoscope, Calendar, FileText, Pill, AlarmClock,
    Users, Bell, Settings,
    HelpCircle, GraduationCap, X
} from 'lucide-react';
import '../components/Sidebar.css';
import './patient.css';

/**
 * PatientSidebar — navigation for the patient area.
 *
 * Mirrors the doctor Sidebar's markup/classes (Sidebar.css) so the look is identical,
 * but the item set is fixed: no context switching, no clinic awareness.
 */
const PatientSidebar = ({ isOpen, onClose }) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const location = useLocation();

    const navItems = [
        { type: 'section', label: t('nav.myHealth', 'My Health') },
        { id: 'dashboard', label: t('nav.dashboard', 'Dashboard'), path: '/dashboard', match: ['/dashboard', '/'], icon: Home },
        { id: 'health-profile', label: t('nav.healthProfile', 'Health Profile'), path: '/health-profile', icon: Heart },
        { id: 'health-chat', label: t('nav.healthChat', 'Health Chat'), path: '/health-chat', icon: Bot },
        { id: 'health-timeline', label: t('nav.healthTimeline', 'Health Timeline'), path: '/health-timeline', icon: Clock },
        { id: 'health-vault', label: t('nav.healthVault', 'Health Vault'), path: '/health-vault', icon: FolderOpen },
        { id: 'womens-health', label: t('nav.womensHealth', "Women's Health"), path: '/womens-health', icon: Heart },
        { id: 'child-vaccines', label: t('nav.childVaccines', 'Child Vaccines'), path: '/child-vaccines', icon: Syringe },
        { id: 'health-alerts', label: t('nav.healthAlerts', 'Health Alerts'), path: '/health-alerts', icon: Shield },

        { type: 'section', label: t('nav.care', 'My Care') },
        { id: 'connections', label: t('nav.doctorsList', 'My Doctors'), path: '/connections', icon: Stethoscope },
        { id: 'appointments', label: t('nav.appointments', 'Appointments'), path: '/appointments', icon: Calendar },
        { id: 'visit-inbox', label: t('nav.visitHistory', 'My Visits'), path: '/visit-inbox', match: ['/visit-inbox', '/visits'], icon: FileText },
        { id: 'prescriptions', label: t('nav.prescriptions', 'Prescriptions'), path: '/prescriptions', icon: Pill },
        { id: 'pill-organizer', label: t('nav.pillOrganizer', 'Pill Organiser'), path: '/pill-organizer', icon: AlarmClock },

        { type: 'section', label: t('nav.family', 'Family') },
        { id: 'family', label: t('nav.family', 'Family'), path: '/family', icon: Users },

        { type: 'section', label: t('nav.account', 'Account') },
        { id: 'reminders', label: t('nav.reminders', 'Reminders'), path: '/reminders', icon: Bell },
        { id: 'settings', label: t('nav.settings', 'Settings'), path: '/settings', icon: Settings },
    ];

    // `/` is the dashboard and `/visits/:id` belongs to My Visits — hence the extra matches.
    const isActive = (item) => (item.match || [item.path])
        .some(p => (p === '/' ? location.pathname === '/' : location.pathname.startsWith(p)));

    const handleNavigation = (path) => {
        navigate(path);
        if (onClose) onClose(); // Close sidebar on mobile
    };

    return (
        <aside className={`sidebar patient-sidebar${isOpen ? ' open' : ''}`}>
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
                            className={`nav-item ${isActive(item) ? 'active' : ''}`}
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
            </div>
        </aside>
    );
};

export default PatientSidebar;
