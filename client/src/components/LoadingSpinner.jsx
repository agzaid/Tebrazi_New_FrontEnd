import React from 'react';

/**
 * Branded Tebrazi loading spinner — inline version.
 * Used inside pages while data is fetching (not the full-screen Suspense fallback).
 * Props: message (optional string)
 */
const LoadingSpinner = ({ message = 'Loading...' }) => (
    <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', padding: '4rem 2rem', minHeight: '300px'
    }}>
        {/* Spinning ring + pulsing logo */}
        <div style={{ position: 'relative', width: '64px', height: '64px', marginBottom: '20px' }}>
            <div style={{
                position: 'absolute', inset: 0, borderRadius: '50%',
                border: '3px solid rgba(224,170,62,0.12)',
                borderTopColor: '#E0AA3E',
                animation: 'mm-spin 1s linear infinite',
            }} />
            <img
                src="/assets/logo.png"
                alt="Tebrazi"
                style={{
                    position: 'absolute', top: '50%', left: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: '32px', height: '32px', objectFit: 'contain',
                    animation: 'mm-pulse 2s ease-in-out infinite',
                }}
            />
        </div>
        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', letterSpacing: '0.05em' }}>
            {message}
        </div>
        <style>{`
            @keyframes mm-spin {
                to { transform: rotate(360deg); }
            }
            @keyframes mm-pulse {
                0%, 100% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
                50% { opacity: 0.6; transform: translate(-50%, -50%) scale(0.88); }
            }
        `}</style>
    </div>
);

export default LoadingSpinner;
