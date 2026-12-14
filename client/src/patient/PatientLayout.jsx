import React, { useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import PatientTopHeader from './PatientTopHeader';
import PatientSidebar from './PatientSidebar';
import DoseAlarm from './components/DoseAlarm';
import './patient.css';

/**
 * PatientLayout — shell for the patient area.
 *
 * Layout: PatientTopHeader (56px) + PatientSidebar (240px) + content.
 * Mobile: hamburger in the header, sidebar slides over a dimming overlay.
 *
 * Same markup/classes as `components/AppLayout` so Sidebar.css / TopHeader.css apply
 * unchanged — minus research mode and the patient onboarding wizard (doctor-side features).
 */
const PatientLayout = () => {
    const [sidebarOpen, setSidebarOpen] = useState(false);

    // Close the drawer when the viewport grows back to desktop
    useEffect(() => {
        const onResize = () => { if (window.innerWidth > 768) setSidebarOpen(false); };
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    return (
        <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg-page, #0F0F0F)' }}>
            {/* Mobile Overlay */}
            {sidebarOpen && (
                <div
                    className="mobile-overlay"
                    onClick={() => setSidebarOpen(false)}
                />
            )}

            <PatientTopHeader onOpenSidebar={() => setSidebarOpen(true)} />

            <PatientSidebar
                isOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
            />

            {/* Main Content */}
            <main
                className="app-main-content"
                style={{
                    flex: 1,
                    paddingTop: '80px',
                    paddingLeft: '24px',
                    paddingRight: '24px',
                    paddingBottom: '24px',
                    overflowY: 'auto',
                }}
            >
                <Outlet />
            </main>

            <DoseAlarm />
        </div>
    );
};

export default PatientLayout;
