import React, { useState, useEffect, useCallback } from 'react';
import { Outlet } from 'react-router-dom';
import PatientOnboardingWizard from './PatientOnboardingWizard';
import { X } from 'lucide-react';
import Sidebar from './Sidebar';
import TopHeader from './TopHeader';

/**
 * AppLayout - Main application shell
 * 
 * Layout: TopHeader (56px) + Sidebar (240px) + Content area.
 * 
 * Features:
 * - TopHeader: search, messages, notifications, user menu
 * - Sidebar: navigation only
 * - Mobile responsive: hamburger in header, sidebar slides over
 * - Research Mode: hides both sidebar and header
 */
const AppLayout = () => {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [researchMode, setResearchMode] = useState(() => localStorage.getItem('researchMode') === 'true');

    // Close sidebar on resize to desktop
    useEffect(() => {
        const onResize = () => { if (window.innerWidth > 768) setSidebarOpen(false); };
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    // Persist research mode
    const toggleResearch = useCallback(() => {
        setResearchMode(prev => {
            const next = !prev;
            localStorage.setItem('researchMode', String(next));
            return next;
        });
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

            {/* Top Header — hidden in research mode */}
            <TopHeader
                onOpenSidebar={() => setSidebarOpen(true)}
                researchMode={researchMode}
            />

            {/* Sidebar — hidden in research mode */}
            {!researchMode && (
                <Sidebar
                    isOpen={sidebarOpen}
                    onClose={() => setSidebarOpen(false)}
                    onToggleResearch={toggleResearch}
                />
            )}

            {/* Main Content */}
            <main style={{
                flex: 1,
                marginInlineStart: researchMode ? '0' : undefined,
                paddingTop: researchMode ? '24px' : '80px',
                paddingLeft: '24px',
                paddingRight: '24px',
                paddingBottom: '24px',
                overflowY: 'auto',
            }} className={researchMode ? 'research-mode-content' : 'app-main-content'}>

                {/* Research Mode Exit Button */}
                {researchMode && (
                    <button onClick={toggleResearch} style={{
                        position: 'fixed', top: '16px', left: '16px', zIndex: 1100,
                        display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px',
                        borderRadius: '8px', border: '1px solid var(--border)',
                        backgroundColor: 'var(--bg-surface)', color: '#E0AA3E',
                        fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.3)'
                    }}>
                        <X size={14} /> Exit Research Mode
                    </button>
                )}

                <Outlet />
                <PatientOnboardingWizard />
            </main>
        </div>
    );
};

export default AppLayout;

