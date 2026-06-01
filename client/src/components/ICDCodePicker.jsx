import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, X, Hash } from 'lucide-react';
import api from '../services/api';

/**
 * ICDCodePicker — ICD-10 Diagnosis Code Search & Select
 *
 * Props:
 *   value       — Array of { code, description } objects
 *   onChange     — Callback receiving updated array
 *   readOnly    — If true, renders badges only (no input)
 */
const ICDCodePicker = ({ value = [], onChange, readOnly = false }) => {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [showDropdown, setShowDropdown] = useState(false);
    const wrapperRef = useRef(null);
    const debounceRef = useRef(null);

    // Debounced search
    const searchICD = useCallback(async (q) => {
        if (!q || q.length < 2) {
            setResults([]);
            setShowDropdown(false);
            return;
        }
        setLoading(true);
        try {
            const res = await api.get(`/templates/icd/search?q=${encodeURIComponent(q)}&limit=10`);
            // Filter out already-selected codes
            const selectedCodes = new Set(value.map(v => v.code));
            const filtered = (res.data || []).filter(r => !selectedCodes.has(r.code));
            setResults(filtered);
            setShowDropdown(true);
        } catch {
            setResults([]);
        } finally {
            setLoading(false);
        }
    }, [value]);

    useEffect(() => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => searchICD(query), 300);
        return () => clearTimeout(debounceRef.current);
    }, [query, searchICD]);

    // Close dropdown on outside click
    useEffect(() => {
        const handleClick = (e) => {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
                setShowDropdown(false);
            }
        };
        document.addEventListener('mousedown', handleClick);
        return () => document.removeEventListener('mousedown', handleClick);
    }, []);

    const handleSelect = (item) => {
        onChange([...value, { code: item.code, description: item.description }]);
        setQuery('');
        setResults([]);
        setShowDropdown(false);
    };

    const handleRemove = (code) => {
        onChange(value.filter(v => v.code !== code));
    };

    // Read-only: just render badges
    if (readOnly) {
        if (!value || value.length === 0) {
            return (
                <div style={{ fontSize: '0.85rem', color: 'var(--text-dim)', fontStyle: 'italic' }}>
                    No diagnosis codes assigned
                </div>
            );
        }
        return (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {value.map(item => (
                    <span key={item.code} style={{
                        display: 'inline-flex', alignItems: 'center', gap: '6px',
                        padding: '6px 12px', borderRadius: '8px',
                        backgroundColor: 'rgba(59,130,246,0.08)',
                        border: '1px solid rgba(59,130,246,0.2)',
                        fontSize: '0.8rem', color: 'var(--text-primary)'
                    }}>
                        <span style={{ fontWeight: '700', color: '#3b82f6', fontFamily: 'monospace', fontSize: '0.82rem' }}>
                            {item.code}
                        </span>
                        <span style={{ color: 'var(--text-muted)' }}>—</span>
                        <span style={{ maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.description}
                        </span>
                    </span>
                ))}
            </div>
        );
    }

    return (
        <div ref={wrapperRef} style={{ position: 'relative' }}>
            {/* Selected Codes as Badges */}
            {value.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                    {value.map(item => (
                        <span key={item.code} style={{
                            display: 'inline-flex', alignItems: 'center', gap: '6px',
                            padding: '5px 10px', borderRadius: '8px',
                            backgroundColor: 'rgba(59,130,246,0.08)',
                            border: '1px solid rgba(59,130,246,0.2)',
                            fontSize: '0.8rem', color: 'var(--text-primary)',
                            transition: 'all 150ms ease'
                        }}>
                            <span style={{ fontWeight: '700', color: '#3b82f6', fontFamily: 'monospace', fontSize: '0.82rem' }}>
                                {item.code}
                            </span>
                            <span style={{ color: 'var(--text-muted)', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {item.description}
                            </span>
                            <button onClick={() => handleRemove(item.code)} style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                width: '18px', height: '18px', borderRadius: '50%',
                                border: 'none', backgroundColor: 'rgba(239,68,68,0.15)',
                                color: '#ef4444', cursor: 'pointer', padding: 0,
                                marginLeft: '2px', flexShrink: 0
                            }}>
                                <X size={11} />
                            </button>
                        </span>
                    ))}
                </div>
            )}

            {/* Search Input */}
            <div style={{ position: 'relative' }}>
                <Search size={15} style={{
                    position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)',
                    color: 'var(--text-dim)', pointerEvents: 'none'
                }} />
                <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onFocus={() => results.length > 0 && setShowDropdown(true)}
                    placeholder="Search ICD-10 codes... (e.g. diabetes, E11, headache)"
                    style={{
                        width: '100%', padding: '10px 12px 10px 36px', borderRadius: '8px',
                        border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
                        color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none',
                        boxSizing: 'border-box', transition: 'border-color 150ms ease'
                    }}
                    onFocus={(e) => { e.target.style.borderColor = '#3b82f6'; results.length > 0 && setShowDropdown(true); }}
                    onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                />
                {loading && (
                    <div style={{
                        position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)',
                        width: '16px', height: '16px', borderRadius: '50%',
                        border: '2px solid rgba(59,130,246,0.2)', borderTopColor: '#3b82f6',
                        animation: 'icd-spin 0.6s linear infinite'
                    }} />
                )}
            </div>

            {/* Results Dropdown */}
            {showDropdown && results.length > 0 && (
                <div style={{
                    position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50,
                    marginTop: '4px', borderRadius: '10px', overflow: 'hidden',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
                    maxHeight: '260px', overflowY: 'auto'
                }}>
                    {results.map((item, idx) => (
                        <button
                            key={item.code}
                            onClick={() => handleSelect(item)}
                            style={{
                                display: 'flex', alignItems: 'flex-start', gap: '10px',
                                width: '100%', padding: '10px 14px', border: 'none',
                                backgroundColor: 'transparent', color: 'var(--text-primary)',
                                cursor: 'pointer', textAlign: 'left', fontSize: '0.85rem',
                                borderBottom: idx < results.length - 1 ? '1px solid var(--border)' : 'none',
                                transition: 'background-color 100ms ease'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(59,130,246,0.06)'}
                            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                        >
                            <span style={{
                                fontWeight: '700', color: '#3b82f6', fontFamily: 'monospace',
                                fontSize: '0.82rem', minWidth: '70px', flexShrink: 0
                            }}>
                                {item.code}
                            </span>
                            <span style={{ color: 'var(--text-muted)', lineHeight: '1.3' }}>
                                {item.description}
                            </span>
                        </button>
                    ))}
                </div>
            )}

            {/* No results message */}
            {showDropdown && query.length >= 2 && results.length === 0 && !loading && (
                <div style={{
                    position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50,
                    marginTop: '4px', padding: '12px 14px', borderRadius: '10px',
                    backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
                    fontSize: '0.83rem', color: 'var(--text-dim)', textAlign: 'center'
                }}>
                    No matching ICD-10 codes found
                </div>
            )}

            {/* Spinner keyframe */}
            <style>{`
                @keyframes icd-spin { to { transform: translateY(-50%) rotate(360deg); } }
            `}</style>
        </div>
    );
};

export default ICDCodePicker;
