/**
 * ContextSwitcher Component
 * 
 * For physicians with multiple clinics: shows the active clinic and lets them switch.
 * Simple clinic-only switcher — no mode switching needed since accounts are separate.
 */

import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Building2, Check } from 'lucide-react';
import { useClinic } from '../contexts/ClinicContext';

const ContextSwitcher = () => {
    const { clinics, activeClinic, switchClinic, loading } = useClinic();
    const [open, setOpen] = useState(false);
    const dropdownRef = useRef(null);

    // Close on outside click
    useEffect(() => {
        const handler = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    // Don't render if loading or only one clinic (no need to switch)
    if (loading || clinics.length <= 1) return null;

    return (
        <div ref={dropdownRef} style={{ position: 'relative', margin: '4px 12px 8px' }}>
            {/* Active clinic card */}
            <button
                onClick={() => setOpen(!open)}
                style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '12px',
                    border: '1px solid rgba(224,170,62,0.3)',
                    background: 'rgba(224,170,62,0.08)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 150ms ease',
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(224,170,62,0.14)'}
                onMouseLeave={e => e.currentTarget.style.background = 'rgba(224,170,62,0.08)'}
            >
                <div style={{
                    width: '32px', height: '32px', borderRadius: '8px',
                    background: 'rgba(224,170,62,0.15)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#E0AA3E', flexShrink: 0
                }}>
                    <Building2 size={15} />
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {activeClinic?.name || 'Select Clinic'}
                    </div>
                    {activeClinic?.specialty && (
                        <div style={{ fontSize: '0.62rem', color: '#E0AA3E', fontWeight: 600, marginTop: '1px' }}>
                            {activeClinic.specialty}
                        </div>
                    )}
                </div>

                <ChevronDown
                    size={14}
                    color="var(--text-dim)"
                    style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms' }}
                />
            </button>

            {/* Dropdown */}
            {open && (
                <div style={{
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    left: 0, right: 0,
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                    borderRadius: '12px',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
                    overflow: 'hidden',
                    zIndex: 200,
                }}>
                    {clinics.map((clinic, i) => {
                        const isCurrent = clinic.id === activeClinic?.id;
                        return (
                            <button
                                key={clinic.id}
                                onClick={() => { switchClinic(clinic.id); setOpen(false); }}
                                style={{
                                    width: '100%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '10px',
                                    padding: '10px 12px',
                                    border: 'none',
                                    cursor: 'pointer',
                                    backgroundColor: isCurrent ? 'rgba(224,170,62,0.06)' : 'transparent',
                                    borderBottom: i < clinics.length - 1 ? '1px solid var(--border)' : 'none',
                                    transition: 'background 100ms',
                                    textAlign: 'left',
                                }}
                                onMouseEnter={e => !isCurrent && (e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.03)')}
                                onMouseLeave={e => (e.currentTarget.style.backgroundColor = isCurrent ? 'rgba(224,170,62,0.06)' : 'transparent')}
                            >
                                <div style={{
                                    width: '30px', height: '30px', borderRadius: '8px',
                                    background: isCurrent ? 'rgba(224,170,62,0.15)' : 'rgba(255,255,255,0.04)',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    color: isCurrent ? '#E0AA3E' : 'var(--text-dim)', flexShrink: 0
                                }}>
                                    <Building2 size={14} />
                                </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{
                                        fontSize: '0.8rem', fontWeight: isCurrent ? '600' : '500',
                                        color: 'var(--text-primary)',
                                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                                    }}>
                                        {clinic.name}
                                    </div>
                                    {clinic.specialty && (
                                        <div style={{ fontSize: '0.62rem', color: 'var(--text-dim)', marginTop: '1px' }}>
                                            {clinic.specialty}
                                        </div>
                                    )}
                                </div>
                                {isCurrent && <Check size={14} color="#E0AA3E" style={{ flexShrink: 0 }} />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default ContextSwitcher;
