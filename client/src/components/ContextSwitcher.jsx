/**
 * ContextSwitcher Component
 * 
 * Displays the active context (Personal / Clinic) and lets the user switch.
 * Shown in the Sidebar below the search bar.
 * Only visible when the user has clinic access (is staff somewhere).
 */

import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, CheckCircle2, User, Stethoscope, Building2 } from 'lucide-react';
import { useUserContext } from '../contexts/UserContextProvider';

const ROLE_LABELS = {
    PHYSICIAN: 'Physician',
    ASSISTANT: 'Assistant',
    RECEPTIONIST: 'Receptionist',
    NURSE: 'Nurse',
    ADMIN: 'Admin',
};

const ModeIcon = ({ mode, role, size = 16 }) => {
    if (mode === 'personal') return <User size={size} />;
    if (role === 'PHYSICIAN') return <Stethoscope size={size} />;
    return <Building2 size={size} />;
};

const ContextSwitcher = () => {
    const { contexts, activeContext, switchContext, hasClinicAccess, loading } = useUserContext();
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

    // Don't render if user only has personal context
    if (!hasClinicAccess || contexts.length <= 1) return null;
    if (loading) return null;

    const isPersonal = activeContext.mode === 'personal';
    const activeColor = isPersonal ? '#22c55e' : activeContext.role === 'PHYSICIAN' ? '#E0AA3E' : '#3b82f6';

    return (
        <div ref={dropdownRef} style={{ position: 'relative', margin: '4px 12px 8px' }}>
            {/* Active context pill / trigger */}
            <button
                onClick={() => setOpen(!open)}
                style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '12px',
                    border: `1px solid ${activeColor}30`,
                    background: `${activeColor}10`,
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 150ms ease',
                }}
                onMouseEnter={e => e.currentTarget.style.background = `${activeColor}18`}
                onMouseLeave={e => e.currentTarget.style.background = `${activeColor}10`}
            >
                {/* Icon */}
                <div style={{
                    width: '32px', height: '32px', borderRadius: '8px',
                    background: `${activeColor}20`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: activeColor, flexShrink: 0
                }}>
                    <ModeIcon mode={activeContext.mode} role={activeContext.role} size={15} />
                </div>

                {/* Label */}
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {activeContext.label}
                    </div>
                    <div style={{ fontSize: '0.62rem', color: activeColor, fontWeight: 600, marginTop: '1px' }}>
                        {activeContext.mode === 'personal' ? 'Personal Health' :
                            activeContext.role ? ROLE_LABELS[activeContext.role] || activeContext.role : 'Clinic'}
                        {activeContext.physicianName && ` · ${activeContext.physicianName}`}
                    </div>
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
                    boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
                    overflow: 'hidden',
                    zIndex: 200,
                }}>
                    {/* Header */}
                    <div style={{ padding: '8px 12px 6px', borderBottom: '1px solid var(--border)' }}>
                        <div style={{ fontSize: '0.6rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                            Switch Context
                        </div>
                    </div>

                    {/* Context options */}
                    {contexts.map((ctx, i) => {
                        const isActive = ctx.mode === activeContext.mode && ctx.clinicId === activeContext.clinicId;
                        const color = ctx.mode === 'personal' ? '#22c55e' : ctx.role === 'PHYSICIAN' ? '#E0AA3E' : '#3b82f6';

                        return (
                            <button
                                key={`${ctx.mode}-${ctx.clinicId || i}`}
                                onClick={() => { switchContext(ctx); setOpen(false); }}
                                style={{
                                    width: '100%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '10px',
                                    padding: '10px 12px',
                                    border: 'none',
                                    cursor: 'pointer',
                                    backgroundColor: isActive ? `${color}08` : 'transparent',
                                    borderBottom: i < contexts.length - 1 ? '1px solid var(--border)' : 'none',
                                    transition: 'background 100ms',
                                    textAlign: 'left',
                                }}
                                onMouseEnter={e => !isActive && (e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.03)')}
                                onMouseLeave={e => !isActive && (e.currentTarget.style.backgroundColor = 'transparent')}
                            >
                                <div style={{
                                    width: '30px', height: '30px', borderRadius: '8px',
                                    background: `${color}15`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    color: color, flexShrink: 0
                                }}>
                                    <ModeIcon mode={ctx.mode} role={ctx.role} size={14} />
                                </div>

                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {ctx.label}
                                    </div>
                                    <div style={{ fontSize: '0.62rem', color, fontWeight: 500, marginTop: '1px' }}>
                                        {ctx.mode === 'personal' ? 'Your health records' :
                                            ctx.role ? ROLE_LABELS[ctx.role] || ctx.role : 'Clinic'}
                                        {ctx.physicianName && ` · ${ctx.physicianName}`}
                                    </div>
                                </div>

                                {isActive && <CheckCircle2 size={14} color={color} style={{ flexShrink: 0 }} />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default ContextSwitcher;
