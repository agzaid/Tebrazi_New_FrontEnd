import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, ChevronDown, Plus, Check } from 'lucide-react';
import { useClinic } from '../contexts/ClinicContext';

const ClinicSwitcher = () => {
    const navigate = useNavigate();
    const { clinics, activeClinic, switchClinic, loading } = useClinic();
    const [open, setOpen] = useState(false);
    const dropdownRef = useRef(null);

    // Close on outside click
    useEffect(() => {
        const handleClick = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClick);
        return () => document.removeEventListener('mousedown', handleClick);
    }, []);

    if (loading || clinics.length === 0) return null;

    return (
        <div ref={dropdownRef} style={{ position: 'relative', padding: '0 12px', marginBottom: '8px' }}>
            {/* Trigger Button */}
            <button
                onClick={() => setOpen(!open)}
                style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    transition: 'border-color 150ms ease',
                    textAlign: 'left'
                }}
                onMouseEnter={(e) => e.currentTarget.style.borderColor = '#E0AA3E44'}
                onMouseLeave={(e) => e.currentTarget.style.borderColor = open ? '#E0AA3E44' : 'var(--border)'}
            >
                <div style={{
                    width: '28px', height: '28px', borderRadius: '6px',
                    background: 'linear-gradient(135deg, rgba(224,170,62,0.15), rgba(224,170,62,0.05))',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                }}>
                    <Building2 size={14} color="#E0AA3E" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                        fontSize: '0.82rem', fontWeight: '600',
                        color: 'var(--text-primary)',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                    }}>
                        {activeClinic?.name || 'Select Clinic'}
                    </div>
                    {activeClinic?.specialty && (
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginTop: '1px' }}>
                            {activeClinic.specialty}
                        </div>
                    )}
                </div>
                <ChevronDown
                    size={14}
                    color="var(--text-dim)"
                    style={{
                        transition: 'transform 150ms ease',
                        transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
                        flexShrink: 0
                    }}
                />
            </button>

            {/* Dropdown */}
            {open && (
                <div style={{
                    position: 'absolute',
                    top: 'calc(100% + 4px)',
                    left: '12px',
                    right: '12px',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                    borderRadius: '10px',
                    padding: '6px',
                    zIndex: 100,
                    boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
                    maxHeight: '240px',
                    overflowY: 'auto'
                }}>
                    {clinics.map(clinic => (
                        <button
                            key={clinic.id}
                            onClick={() => { switchClinic(clinic.id); setOpen(false); }}
                            style={{
                                width: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '8px 10px',
                                borderRadius: '6px',
                                border: 'none',
                                backgroundColor: clinic.id === activeClinic?.id
                                    ? 'rgba(224,170,62,0.08)'
                                    : 'transparent',
                                color: 'var(--text-primary)',
                                cursor: 'pointer',
                                textAlign: 'left',
                                fontSize: '0.82rem',
                                transition: 'background-color 100ms ease'
                            }}
                            onMouseEnter={(e) => {
                                if (clinic.id !== activeClinic?.id) {
                                    e.currentTarget.style.backgroundColor = 'var(--bg-page)';
                                }
                            }}
                            onMouseLeave={(e) => {
                                e.currentTarget.style.backgroundColor = clinic.id === activeClinic?.id
                                    ? 'rgba(224,170,62,0.08)'
                                    : 'transparent';
                            }}
                        >
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{
                                    fontWeight: clinic.id === activeClinic?.id ? '600' : '500',
                                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                                }}>
                                    {clinic.name}
                                </div>
                                {clinic.specialty && (
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: '1px' }}>
                                        {clinic.specialty}
                                    </div>
                                )}
                            </div>
                            {clinic.id === activeClinic?.id && (
                                <Check size={14} color="#E0AA3E" style={{ flexShrink: 0 }} />
                            )}
                        </button>
                    ))}

                    {/* Add Clinic */}
                    <div style={{ borderTop: '1px solid var(--border)', margin: '4px 0', padding: '0' }} />
                    <button
                        onClick={() => { navigate('/clinics/new'); setOpen(false); }}
                        style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '8px 10px',
                            borderRadius: '6px',
                            border: 'none',
                            backgroundColor: 'transparent',
                            color: '#E0AA3E',
                            cursor: 'pointer',
                            textAlign: 'left',
                            fontSize: '0.82rem',
                            fontWeight: '600'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--bg-page)'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                    >
                        <Plus size={14} />
                        Add New Clinic
                    </button>
                </div>
            )}
        </div>
    );
};

export default ClinicSwitcher;
