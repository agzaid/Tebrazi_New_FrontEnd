import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, CalendarPlus, UserPlus } from 'lucide-react';
import PatientDashboardPage from './PatientDashboardPage';
import PhysicianDashboardPage from './PhysicianDashboardPage';
import AssistantDashboardPage from './AssistantDashboardPage';
import AddPatientFlow from '../components/AddPatientFlow';
import { useUserContext } from '../contexts/UserContextProvider';

function HomePage({ dashboardMode = false }) {
    const navigate = useNavigate();
    const { isClinicMode } = useUserContext();
    const [showAddPatient, setShowAddPatient] = useState(false);

    const [user] = useState(() => {
        try {
            const stored = localStorage.getItem('user');
            return stored ? JSON.parse(stored) : null;
        } catch {
            return null;
        }
    });

    const userType = user?.userType;

    // ── Dashboard Mode: render the full dashboard ──
    if (dashboardMode) {
        if (isClinicMode) return <AssistantDashboardPage />;
        if (userType === 'PHYSICIAN') return <PhysicianDashboardPage />;
        if (userType === 'PATIENT') return <PatientDashboardPage />;
    }

    // ── Patient landing: go straight to their dashboard ──
    if (userType === 'PATIENT') {
        return <PatientDashboardPage />;
    }

    // ── Physician / Staff Landing: Quick Action Hub ──
    const greeting = () => {
        const h = new Date().getHours();
        if (h < 12) return 'Good morning';
        if (h < 17) return 'Good afternoon';
        return 'Good evening';
    };

    const actions = [
        {
            label: 'Waiting Room',
            subtitle: 'See who\'s waiting',
            icon: Clock,
            color: '#E0AA3E',
            path: '/waiting-room',
        },
        {
            label: 'New Appointment',
            subtitle: 'Schedule a visit',
            icon: CalendarPlus,
            color: '#3b82f6',
            path: '/appointments',
        },
        {
            label: 'New Patient',
            subtitle: 'Register a patient',
            icon: UserPlus,
            color: '#22c55e',
            onClick: () => setShowAddPatient(true),
        },
    ];

    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 'calc(100vh - 64px)',
            padding: '2rem',
        }}>
            {/* Greeting */}
            <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
                <h1 style={{
                    fontSize: '2rem',
                    fontWeight: '700',
                    color: 'var(--text-primary)',
                    marginBottom: '0.5rem',
                }}>
                    {greeting()}, {user?.displayName?.split(' ')[0] || 'Doctor'} 👋
                </h1>
                <p style={{
                    fontSize: '1rem',
                    color: 'var(--text-muted)',
                    fontWeight: '400',
                }}>
                    What would you like to do?
                </p>
            </div>

            {/* Action Buttons */}
            <div style={{
                display: 'flex',
                gap: '1.5rem',
                flexWrap: 'wrap',
                justifyContent: 'center',
                maxWidth: '720px',
                width: '100%',
            }}>
                {actions.map(({ label, subtitle, icon: Icon, color, path, onClick }) => (
                    <button
                        key={label}
                        onClick={onClick || (() => navigate(path))}
                        style={{
                            flex: '1 1 200px',
                            maxWidth: '220px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '14px',
                            padding: '2rem 1.5rem',
                            borderRadius: '16px',
                            border: `1px solid ${color}25`,
                            backgroundColor: `${color}08`,
                            cursor: 'pointer',
                            transition: 'all 250ms cubic-bezier(0.4, 0, 0.2, 1)',
                        }}
                        onMouseEnter={e => {
                            e.currentTarget.style.transform = 'translateY(-6px)';
                            e.currentTarget.style.boxShadow = `0 12px 32px ${color}20`;
                            e.currentTarget.style.borderColor = `${color}50`;
                            e.currentTarget.style.backgroundColor = `${color}12`;
                        }}
                        onMouseLeave={e => {
                            e.currentTarget.style.transform = 'translateY(0)';
                            e.currentTarget.style.boxShadow = 'none';
                            e.currentTarget.style.borderColor = `${color}25`;
                            e.currentTarget.style.backgroundColor = `${color}08`;
                        }}
                    >
                        <div style={{
                            width: '56px',
                            height: '56px',
                            borderRadius: '14px',
                            background: `${color}18`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}>
                            <Icon size={28} color={color} strokeWidth={1.8} />
                        </div>
                        <div style={{ textAlign: 'center' }}>
                            <div style={{
                                fontSize: '1rem',
                                fontWeight: '700',
                                color: 'var(--text-primary)',
                                marginBottom: '4px',
                            }}>
                                {label}
                            </div>
                            <div style={{
                                fontSize: '0.78rem',
                                color: 'var(--text-muted)',
                                fontWeight: '400',
                            }}>
                                {subtitle}
                            </div>
                        </div>
                    </button>
                ))}
            </div>

            {/* Add Patient Modal */}
            {showAddPatient && (
                <AddPatientFlow
                    onClose={() => setShowAddPatient(false)}
                    onPatientAdded={() => {}}
                />
            )}
        </div>
    );
}

export default HomePage;
