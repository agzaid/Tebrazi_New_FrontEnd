import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import ManagerLayout from './components/ManagerLayout';
import LoginScreen from './pages/LoginScreen';
import { ClinicProvider } from './contexts/ClinicContext';

// Lazy load pages for better performance
const HomePage = lazy(() => import('./pages/HomePage'));
const CoPilotsPage = lazy(() => import('./pages/CoPilotsPage'));
const DocumentsLibrary = lazy(() => import('./pages/DocumentsLibrary'));
const DashboardsPage = lazy(() => import('./pages/DashboardsPage'));
const ReportBotPage = lazy(() => import('./pages/ReportBotPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const CampusPage = lazy(() => import('./pages/CampusPage'));
const DocsPage = lazy(() => import('./pages/DocsPage'));
const DocsViewer = lazy(() => import('./pages/DocsViewer'));
const SignupPage = lazy(() => import('./pages/SignupPage'));
const InviteAcceptPage = lazy(() => import('./pages/InviteAcceptPage'));
const StaffInviteAcceptPage = lazy(() => import('./pages/StaffInviteAcceptPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));

// Tebrazi pages
const ClinicsPage = lazy(() => import('./pages/ClinicsPage'));
const CreateClinicPage = lazy(() => import('./pages/CreateClinicPage'));
const ClinicDetailPage = lazy(() => import('./pages/ClinicDetailPage'));
const PatientProfilePage = lazy(() => import('./pages/PatientProfilePage'));
const FamilyPage = lazy(() => import('./pages/FamilyPage'));
const ConnectionsPage = lazy(() => import('./pages/ConnectionsPage'));
const VisitsPage = lazy(() => import('./pages/VisitsPage'));
const VisitDetailPage = lazy(() => import('./pages/VisitDetailPage'));
const PrescriptionsPage = lazy(() => import('./pages/PrescriptionsPage'));
const HealthVaultPage = lazy(() => import('./pages/HealthVaultPage'));
const TimelinePage = lazy(() => import('./pages/TimelinePage'));
const ClinicAnalyticsPage = lazy(() => import('./pages/ClinicAnalyticsPage'));
const AppointmentsPage = lazy(() => import('./pages/AppointmentsPage'));
const TelemedicinePage = lazy(() => import('./pages/TelemedicinePage'));
const PaymentsPage = lazy(() => import('./pages/PaymentsPage'));
const InventoryPage = lazy(() => import('./pages/InventoryPage'));
const CRMPage = lazy(() => import('./pages/CRMPage'));
const WomensHealthPage = lazy(() => import('./pages/WomensHealthPage'));
const NewsfeedPage = lazy(() => import('./pages/NewsfeedPage'));
const RemindersPage = lazy(() => import('./pages/RemindersPage'));
const MessagesPage = lazy(() => import('./pages/MessagesPage'));
const SpecialtyClubsPage = lazy(() => import('./pages/SpecialtyClubsPage'));
const VisitInboxPage = lazy(() => import('./pages/VisitInboxPage'));
const HealthChatPage = lazy(() => import('./pages/HealthChatPage'));
const PatientFilePage = lazy(() => import('./pages/PatientFilePage'));
const PatientBillingPage = lazy(() => import('./pages/PatientBillingPage'));
const DrugScreeningsPage = lazy(() => import('./pages/DrugScreeningsPage'));
const DoctorProfilePage = lazy(() => import('./pages/DoctorProfilePage'));
const DoctorSchedulePage = lazy(() => import('./pages/DoctorSchedulePage'));
const WaitingRoomPage = lazy(() => import('./pages/WaitingRoomPage'));
const WaitingRoomTVPage = lazy(() => import('./pages/WaitingRoomTVPage'));
const QRConnectPage = lazy(() => import('./pages/QRConnectPage'));
const ClinicalReferencePage = lazy(() => import('./pages/ClinicalReferencePage'));
const JoinClinicPage = lazy(() => import('./pages/JoinClinicPage'));
const IntakeFormPage = lazy(() => import('./pages/IntakeFormPage'));

// Patient area — the whole patient app, mounted in place of the clinic shell
const PatientRoutes = lazy(() => import('./patient/PatientRoutes'));

/** The signed-in user's type, read the way the rest of the app reads it. */
const currentUserType = () => {
    try {
        return JSON.parse(localStorage.getItem('user'))?.userType || null;
    } catch {
        return null;
    }
};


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

function RouteErrorBoundary() {
    return (
        <div style={{ padding: '40px', textAlign: 'center', color: '#ff6b6b' }}>
            <h2>Something went wrong</h2>
            <p>This page encountered an error. Your other pages still work.</p>
            <button onClick={() => window.location.href = '/'}
                style={{ padding: '10px 24px', background: '#667eea', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', marginTop: '16px' }}>
                Go Home
            </button>
        </div>
    );
}

function App() {
    // Subscribe to navigation so the user-type branch below is re-evaluated after login
    useLocation();
    const isPatient = currentUserType() === 'PATIENT';

    return (
        <Suspense fallback={<LoadingFallback />}>
            <Routes>
                {/* Public Routes */}
                <Route path="/login" element={<LoginScreen />} />
                <Route path="/signup" element={<SignupPage />} />
                <Route path="/invite/:token" element={<InviteAcceptPage />} />
                <Route path="/staff-invite/:token" element={<StaffInviteAcceptPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
                <Route path="/connect/:physicianId" element={<QRConnectPage />} />
                <Route path="/intake/:token" element={<IntakeFormPage />} />
                <Route path="/waiting-room/tv/:clinicId" element={<WaitingRoomTVPage />} />

                {/* Protected Routes */}
                <Route element={<ProtectedRoute />} errorElement={<RouteErrorBoundary />}>
                    {/* PATIENT users get the patient app instead of the clinic shell */}
                    {isPatient && <Route path="/*" element={<PatientRoutes />} />}
                    {!isPatient && <Route element={
                        <ClinicProvider>
                            <ManagerLayout />
                        </ClinicProvider>
                    }>
                        <Route path="/" element={<HomePage />} />
                        <Route path="/dashboard" element={<HomePage dashboardMode />} />
                        <Route path="/copilots" element={<CoPilotsPage />} />
                        <Route path="/documents" element={<DocumentsLibrary />} />
                        <Route path="/analytics/dashboards" element={<DashboardsPage />} />
                        <Route path="/report-bot" element={<ReportBotPage />} />
                        <Route path="/reports" element={<ReportsPage />} />
                        <Route path="/settings" element={<SettingsPage />} />
                        <Route path="/campus" element={<CampusPage />} />
                        <Route path="/docs" element={<DocsPage />} />
                        <Route path="/docs/:slug" element={<DocsViewer />} />

                        {/* Tebrazi — Clinic routes */}
                        <Route path="/clinics" element={<ClinicsPage />} />
                        <Route path="/clinics/new" element={<CreateClinicPage />} />
                        <Route path="/clinics/:id" element={<ClinicDetailPage />} />
                        <Route path="/join-clinic" element={<JoinClinicPage />} />

                        {/* Tebrazi — Patient routes */}
                        <Route path="/health-profile" element={<PatientProfilePage />} />
                        <Route path="/family" element={<FamilyPage />} />

                        {/* Tebrazi — Social Graph */}
                        <Route path="/connections" element={<ConnectionsPage />} />
                        <Route path="/patients/:id" element={<PatientFilePage />} />
                        <Route path="/patients/:id/billing" element={<PatientBillingPage />} />

                        {/* Tebrazi — Clinical Visits */}
                        <Route path="/visits" element={<VisitsPage />} />
                        <Route path="/visits/:id" element={<VisitDetailPage />} />

                        {/* Tebrazi — Patient Visit Inbox (P3) */}
                        <Route path="/visit-inbox" element={<VisitInboxPage />} />

                        {/* Tebrazi — Health Chat AI (P6) */}
                        <Route path="/health-chat" element={<HealthChatPage />} />

                        {/* Tebrazi — Drug Interactions & Screenings (P7) */}
                        <Route path="/health-alerts" element={<DrugScreeningsPage />} />

                        {/* Tebrazi — Prescriptions */}
                        <Route path="/prescriptions" element={<PrescriptionsPage />} />

                        {/* Tebrazi — Health Vault & Timeline */}
                        <Route path="/health-vault" element={<HealthVaultPage />} />
                        <Route path="/health-timeline" element={<TimelinePage />} />

                        {/* Tebrazi — Analytics */}
                        <Route path="/clinic-analytics" element={<ClinicAnalyticsPage />} />

                        {/* Tebrazi — Appointments */}
                        <Route path="/appointments" element={<AppointmentsPage />} />

                        {/* Tebrazi — Telemedicine */}
                        <Route path="/telemedicine" element={<TelemedicinePage />} />

                        {/* Tebrazi — Payments */}
                        <Route path="/payments" element={<PaymentsPage />} />
                        <Route path="/inventory" element={<InventoryPage />} />
                        <Route path="/crm" element={<CRMPage />} />

                        {/* Tebrazi — Women's Health */}
                        <Route path="/womens-health" element={<WomensHealthPage />} />

                        {/* Tebrazi — Newsfeed & Doctor Profile */}
                        <Route path="/newsfeed" element={<NewsfeedPage />} />
                        <Route path="/doctor/:id" element={<DoctorProfilePage />} />
                        <Route path="/doctor/:id/schedule" element={<DoctorSchedulePage />} />

                        {/* Tebrazi — Reminders */}
                        <Route path="/reminders" element={<RemindersPage />} />

                        {/* Tebrazi — Messages (K4) */}
                        <Route path="/messages" element={<MessagesPage />} />

                        {/* Tebrazi — Virtual Waiting Room */}
                        <Route path="/waiting-room" element={<WaitingRoomPage />} />

                        {/* Tebrazi — Specialty Clubs (L3) */}
                        <Route path="/clubs" element={<SpecialtyClubsPage />} />

                        {/* Tebrazi — Clinical Reference (Agent #9) */}
                        <Route path="/clinical-reference" element={<ClinicalReferencePage />} />


                    </Route>}
                </Route>

                {/* Fallback redirect */}
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </Suspense>
    );
}

export default App;
