import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import PatientLayout from './PatientLayout';

// Lazy load patient pages for better performance
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const HealthProfilePage = lazy(() => import('./pages/HealthProfilePage'));
const HealthChatPage = lazy(() => import('./pages/HealthChatPage'));
const TimelinePage = lazy(() => import('./pages/TimelinePage'));
const HealthVaultPage = lazy(() => import('./pages/HealthVaultPage'));
const WomensHealthPage = lazy(() => import('./pages/WomensHealthPage'));
const ChildVaccinesPage = lazy(() => import('./pages/ChildVaccinesPage'));
const HealthAlertsPage = lazy(() => import('./pages/HealthAlertsPage'));
const CareTeamPage = lazy(() => import('./pages/CareTeamPage'));
const AppointmentsPage = lazy(() => import('./pages/AppointmentsPage'));
const MyVisitsPage = lazy(() => import('./pages/MyVisitsPage'));
const VisitDetailPage = lazy(() => import('./pages/VisitDetailPage'));
const PrescriptionsPage = lazy(() => import('./pages/PrescriptionsPage'));
const PillOrganizerPage = lazy(() => import('./pages/PillOrganizerPage'));
const FamilyHubPage = lazy(() => import('./pages/FamilyHubPage'));
const RemindersPage = lazy(() => import('./pages/RemindersPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

// Shared static pages (no clinic/API coupling)
const DocsPage = lazy(() => import('../pages/DocsPage'));
const DocsViewer = lazy(() => import('../pages/DocsViewer'));
const CampusPage = lazy(() => import('../pages/CampusPage'));

// Branded loading fallback with Tebrazi logo + golden spinner
const LoadingFallback = () => (
    <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg-page, #0F0F0F)',
        color: 'var(--text-primary, #F2F3EC)',
    }}>
        <div style={{ textAlign: 'center' }}>
            {/* Spinner ring + pulsing logo */}
            <div style={{
                position: 'relative',
                width: '80px',
                height: '80px',
                margin: '0 auto 24px',
            }}>
                {/* Spinning ring */}
                <div style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: '50%',
                    border: '3px solid rgba(224,170,62,0.15)',
                    borderTopColor: '#E0AA3E',
                    animation: 'mm-spin 1s linear infinite',
                }} />
                {/* Logo in center */}
                <img
                    src="/assets/logo.png"
                    alt="Tebrazi"
                    style={{
                        position: 'absolute',
                        top: '50%',
                        left: '50%',
                        transform: 'translate(-50%, -50%)',
                        width: '40px',
                        height: '40px',
                        objectFit: 'contain',
                        animation: 'mm-pulse 2s ease-in-out infinite',
                    }}
                />
            </div>
            {/* Brand text */}
            <div style={{
                fontSize: '1.1rem',
                fontWeight: 700,
                letterSpacing: '0.15em',
                textTransform: 'uppercase',
                color: '#E0AA3E',
                marginBottom: '6px',
            }}>Tebrazi</div>
            <div style={{
                fontSize: '0.7rem',
                letterSpacing: '0.2em',
                textTransform: 'uppercase',
                color: '#555',
            }}>Healthcare Platform</div>
        </div>
        {/* Keyframe animations injected via style tag */}
        <style>{`
            @keyframes mm-spin {
                to { transform: rotate(360deg); }
            }
            @keyframes mm-pulse {
                0%, 100% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
                50% { opacity: 0.6; transform: translate(-50%, -50%) scale(0.92); }
            }
        `}</style>
    </div>
);

/**
 * PatientRoutes — the whole patient app.
 *
 * Mounted by App.jsx at `/*` inside the protected route when the signed-in user is a
 * PATIENT. Paths are absolute because the mount point's base is `/` — the patient area
 * owns the entire authenticated URL space for patients.
 */
const PatientRoutes = () => (
    <Suspense fallback={<LoadingFallback />}>
        <Routes>
            <Route element={<PatientLayout />}>
                {/* My Health */}
                <Route path="/" element={<DashboardPage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/health-profile" element={<HealthProfilePage />} />
                <Route path="/health-chat" element={<HealthChatPage />} />
                <Route path="/health-timeline" element={<TimelinePage />} />
                <Route path="/health-vault" element={<HealthVaultPage />} />
                <Route path="/womens-health" element={<WomensHealthPage />} />
                <Route path="/child-vaccines" element={<ChildVaccinesPage />} />
                <Route path="/health-alerts" element={<HealthAlertsPage />} />

                {/* My Care */}
                <Route path="/connections" element={<CareTeamPage />} />
                <Route path="/appointments" element={<AppointmentsPage />} />
                <Route path="/visit-inbox" element={<MyVisitsPage />} />
                <Route path="/visits/:id" element={<VisitDetailPage />} />
                <Route path="/prescriptions" element={<PrescriptionsPage />} />
                <Route path="/pill-organizer" element={<PillOrganizerPage />} />

                {/* Family */}
                <Route path="/family" element={<FamilyHubPage />} />

                {/* Account */}
                <Route path="/reminders" element={<RemindersPage />} />
                <Route path="/settings" element={<SettingsPage />} />

                {/* Sidebar footer destinations */}
                <Route path="/docs" element={<DocsPage />} />
                <Route path="/docs/:slug" element={<DocsViewer />} />
                <Route path="/campus" element={<CampusPage />} />

                {/* Anything else belongs to the doctor app — send the patient home */}
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Route>
        </Routes>
    </Suspense>
);

export default PatientRoutes;
