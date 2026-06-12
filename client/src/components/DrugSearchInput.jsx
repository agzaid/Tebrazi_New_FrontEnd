import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, Pill } from 'lucide-react';
import api from '../services/api';

/**
 * DrugSearchInput — Autocomplete drug search with dosage form resolution
 *
 * Props:
 *   value        — Current drug name string
 *   onChange     — Callback({ drugName, category, forms })
 *   placeholder  — Input placeholder
 *   autoFocus    — Boolean
 */
const DrugSearchInput = ({ value = '', onChange, placeholder = 'Search drug name...', autoFocus = false }) => {
    const [query, setQuery] = useState(value);
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [showDropdown, setShowDropdown] = useState(false);
    const wrapperRef = useRef(null);
    const debounceRef = useRef(null);
    const isExternalUpdate = useRef(false);

    // Sync external value changes (from AI extraction, favorites, etc.)
    useEffect(() => {
        if (value !== query) {
            isExternalUpdate.current = true;
            setQuery(value);
        }
    }, [value]);

    // Debounced search — skip if value was set programmatically
    const searchDrugs = useCallback(async (q) => {
        if (!q || q.length < 2) {
            setResults([]);
            setShowDropdown(false);
            return;
        }
        setLoading(true);
        try {
            const res = await api.get(`/templates/drugs/search?q=${encodeURIComponent(q)}&limit=8`);
            setResults(res.data || []);
            setShowDropdown(true);
        } catch {
            setResults([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (isExternalUpdate.current) {
            isExternalUpdate.current = false;
            return; // Don't search when value was set programmatically
        }
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => searchDrugs(query), 300);
        return () => clearTimeout(debounceRef.current);
    }, [query, searchDrugs]);

    // Close on outside click
    useEffect(() => {
        const handleClick = (e) => {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
                setShowDropdown(false);
            }
        };
        document.addEventListener('mousedown', handleClick);
        return () => document.removeEventListener('mousedown', handleClick);
    }, []);

    const handleSelect = (drug) => {
        setQuery(drug.name);
        setShowDropdown(false);
        onChange({ drugName: drug.name, category: drug.category, forms: drug.forms || [] });
    };

    const handleInputChange = (e) => {
        const val = e.target.value;
        setQuery(val);
        // If user types freely (not selecting from dropdown), notify parent with just the name
        onChange({ drugName: val, category: null, forms: [] });
    };

    const handleBlur = () => {
        // Small delay to allow dropdown click to register
        setTimeout(() => setShowDropdown(false), 200);
    };

    const CATEGORY_COLORS = {
        'Antidiabetic': '#22c55e',
        'Antihypertensive': '#3b82f6',
        'PPI': '#a855f7',
        'Antibiotic': '#ef4444',
        'Analgesic': '#f59e0b',
        'NSAID': '#f97316',
        'ARB': '#06b6d4',
        'Statin': '#8b5cf6',
        'Beta Blocker': '#ec4899',
        'Thyroid': '#14b8a6',
        'SSRI': '#6366f1',
        'Bronchodilator': '#10b981'
    };

    return (
        <div ref={wrapperRef} style={{ position: 'relative', flex: 1 }}>
            <div style={{ position: 'relative' }}>
                <Pill size={14} style={{
                    position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)',
                    color: 'var(--text-dim)', pointerEvents: 'none'
                }} />
                <input
                    type="text"
                    value={query}
                    onChange={handleInputChange}
                    onFocus={(e) => { e.target.style.borderColor = '#E0AA3E'; results.length > 0 && setShowDropdown(true); }}
                    onBlur={(e) => { e.target.style.borderColor = 'var(--border)'; handleBlur(); }}
                    placeholder={placeholder}
                    autoFocus={autoFocus}
                    style={{
                        width: '100%', padding: '8px 10px 8px 30px', borderRadius: '8px',
                        border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
                        color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none',
                        boxSizing: 'border-box', transition: 'border-color 150ms ease'
                    }}
                />
                {loading && (
                    <div style={{
                        position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)',
                        width: '14px', height: '14px', borderRadius: '50%',
                        border: '2px solid rgba(224,170,62,0.2)', borderTopColor: '#E0AA3E',
                        animation: 'drug-spin 0.6s linear infinite'
                    }} />
                )}
            </div>

            {/* Results Dropdown */}
            {showDropdown && results.length > 0 && (
                <div style={{
                    position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50,
                    marginTop: '3px', borderRadius: '8px', overflow: 'hidden',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                    boxShadow: '0 6px 20px rgba(0,0,0,0.25)',
                    maxHeight: '220px', overflowY: 'auto'
                }}>
                    {results.map((drug, idx) => {
                        const catColor = CATEGORY_COLORS[drug.category] || 'var(--text-dim)';
                        return (
                            <button
                                key={drug.name}
                                onMouseDown={(e) => { e.preventDefault(); handleSelect(drug); }}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: '8px',
                                    width: '100%', padding: '9px 12px', border: 'none',
                                    backgroundColor: 'transparent', color: 'var(--text-primary)',
                                    cursor: 'pointer', textAlign: 'left', fontSize: '0.83rem',
                                    borderBottom: idx < results.length - 1 ? '1px solid var(--border)' : 'none',
                                    transition: 'background-color 100ms ease'
                                }}
                                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.06)'}
                                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                            >
                                <Pill size={14} color={catColor} />
                                <span style={{ fontWeight: '600', flex: 1 }}>{drug.name}</span>
                                <span style={{
                                    fontSize: '0.65rem', fontWeight: '600', padding: '2px 7px',
                                    borderRadius: '6px', backgroundColor: `${catColor}12`,
                                    color: catColor
                                }}>{drug.category}</span>
                            </button>
                        );
                    })}
                </div>
            )}

            <style>{`
                @keyframes drug-spin { to { transform: translateY(-50%) rotate(360deg); } }
            `}</style>
        </div>
    );
};

export default DrugSearchInput;
