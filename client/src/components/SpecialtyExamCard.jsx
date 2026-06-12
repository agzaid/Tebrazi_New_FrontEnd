import React, { useState, useEffect, useCallback } from 'react';
import { ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import api from '../services/api';

/**
 * SpecialtyExamCard — Renders specialty-specific structured exam fields
 *
 * Props:
 *   specialtyData                — current values { key: value }
 *   onChange                     — (newData) => void — parent syncs to autosave
 *   isCompleted                  — read-only mode
 *   isPhysician                  — only physicians see this
 *   requestedSpecialty           — specialty key requested from template picker
 *   onRequestedSpecialtyHandled  — callback after handling the request
 *   onTemplateChange             — (key) => void — notifies parent which template is active
 */
const SpecialtyExamCard = ({ specialtyData, onChange, isCompleted, isPhysician, requestedSpecialty, onRequestedSpecialtyHandled, onTemplateChange }) => {
    const cardRef = React.useRef(null);
    const [template, setTemplate] = useState(null);
    const [allTemplates, setAllTemplates] = useState([]);
    const [loading, setLoading] = useState(true);
    const [collapsed, setCollapsed] = useState({});
    const [selectedKey, setSelectedKey] = useState('');

    // Fetch template + all available templates
    useEffect(() => {
        if (!isPhysician) { setLoading(false); return; }
        // If specialtyData already has __templateKey, use that to restore the template
        const savedKey = specialtyData?.__templateKey;
        if (savedKey) {
            api.get(`/visits/specialty-template/${savedKey}`)
                .then(res => {
                    if (res.data?.template) {
                        setTemplate(res.data.template);
                        setSelectedKey(savedKey);
                        if (onTemplateChange) onTemplateChange(savedKey);
                    }
                })
                .catch(() => {})
                .finally(() => setLoading(false));
            // Also fetch all templates for the dropdown
            api.get('/visits/specialty-template')
                .then(res => setAllTemplates(res.data?.allTemplates || []))
                .catch(() => {});
        } else {
            api.get('/visits/specialty-template')
                .then(res => {
                    const matched = res.data?.template || null;
                    const all = res.data?.allTemplates || [];
                    setAllTemplates(all);
                    if (matched) {
                        setTemplate(matched);
                        setSelectedKey(matched.key);
                        // Save __templateKey so it persists
                        onChange({ ...specialtyData, __templateKey: matched.key });
                        if (onTemplateChange) onTemplateChange(matched.key);
                    }
                })
                .catch(() => {})
                .finally(() => setLoading(false));
        }
    }, [isPhysician]);

    // Handle external specialty request (from template picker)
    useEffect(() => {
        if (requestedSpecialty && requestedSpecialty !== selectedKey) {
            handleSwitchTemplate(requestedSpecialty).then(() => {
                if (onRequestedSpecialtyHandled) onRequestedSpecialtyHandled();
                // Scroll card into view
                setTimeout(() => {
                    cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 200);
            });
        }
    }, [requestedSpecialty]);

    // Switch specialty template
    const handleSwitchTemplate = useCallback(async (key) => {
        if (!key) {
            setTemplate(null);
            setSelectedKey('');
            // Remove __templateKey from specialtyData
            const { __templateKey, ...rest } = specialtyData || {};
            onChange(rest);
            return;
        }
        setSelectedKey(key);
        try {
            const res = await api.get(`/visits/specialty-template/${key}`);
            if (res.data?.template) {
                setTemplate(res.data.template);
                // Save __templateKey so the server knows which template is active
                onChange({ ...specialtyData, __templateKey: key });
                if (onTemplateChange) onTemplateChange(key);
            }
        } catch {
            setTemplate(null);
        }
    }, [specialtyData, onChange, onTemplateChange]);

    const handleChange = useCallback((key, value) => {
        const next = { ...specialtyData, [key]: value };
        onChange(next);
    }, [specialtyData, onChange]);

    const toggleSection = (title) => {
        setCollapsed(prev => ({ ...prev, [title]: !prev[title] }));
    };

    if (!isPhysician || loading) return null;

    // Show the card even without auto-match — physician can pick from dropdown
    const hasData = specialtyData && Object.values(specialtyData).some(v => v !== '' && v !== null && v !== undefined);

    return (
        <div ref={cardRef} style={{
            backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
            border: '1px solid var(--border)', padding: '24px', marginBottom: '20px'
        }}>
            {/* Header with picker */}
            <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                marginBottom: template ? '16px' : 0, flexWrap: 'wrap', gap: '8px'
            }}>
                <h2 style={{
                    margin: 0, fontSize: '1.05rem', fontWeight: '600',
                    color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px'
                }}>
                    <span style={{ fontSize: '1.15rem' }}>{template?.icon || '📋'}</span>
                    {template?.label || 'Specialty Exam'}
                    {hasData && (
                        <span style={{
                            fontSize: '0.62rem', padding: '2px 8px', borderRadius: '10px',
                            backgroundColor: 'rgba(34,197,94,0.12)', color: '#22c55e',
                            fontWeight: 700
                        }}>HAS DATA</span>
                    )}
                </h2>

                {/* Specialty picker */}
                {allTemplates.length > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <select
                            value={selectedKey}
                            onChange={(e) => handleSwitchTemplate(e.target.value)}
                            style={{
                                padding: '6px 10px', borderRadius: '8px',
                                border: '1px solid var(--border)',
                                backgroundColor: 'var(--bg-input)',
                                color: 'var(--text-primary)',
                                fontSize: '0.78rem', fontWeight: 600,
                                outline: 'none', cursor: 'pointer',
                                appearance: 'auto'
                            }}
                        >
                            <option value="">— Select Specialty —</option>
                            {allTemplates.map(t => (
                                <option key={t.key} value={t.key}>{t.icon} {t.label}</option>
                            ))}
                        </select>
                    </div>
                )}
            </div>

            {/* No template selected */}
            {!template && (
                <div style={{
                    textAlign: 'center', padding: '20px',
                    color: 'var(--text-dim)', fontSize: '0.85rem'
                }}>
                    Select a specialty above to load structured exam fields
                </div>
            )}

            {/* Template sections */}
            {template && template.sections.map((section, si) => {
                const isCollapsed = collapsed[section.title];
                const sectionHasData = section.fields.some(f =>
                    specialtyData?.[f.key] !== '' && specialtyData?.[f.key] !== null && specialtyData?.[f.key] !== undefined
                );

                return (
                    <div key={si} style={{ marginBottom: si < template.sections.length - 1 ? '16px' : 0 }}>
                        {/* Section header */}
                        <button
                            onClick={() => toggleSection(section.title)}
                            style={{
                                display: 'flex', alignItems: 'center', gap: '8px',
                                width: '100%', padding: '6px 0', border: 'none',
                                background: 'none', cursor: 'pointer', textAlign: 'left'
                            }}
                        >
                            <span style={{
                                fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-muted)',
                                textTransform: 'uppercase', letterSpacing: '0.6px',
                                flex: 1
                            }}>
                                {section.title}
                                {sectionHasData && (
                                    <span style={{
                                        marginLeft: '6px', fontSize: '0.6rem', padding: '1px 6px',
                                        borderRadius: '4px', backgroundColor: 'rgba(224,170,62,0.1)',
                                        color: '#E0AA3E', fontWeight: 700, verticalAlign: 'middle'
                                    }}>●</span>
                                )}
                            </span>
                            {isCollapsed ? <ChevronDown size={14} color="var(--text-dim)" /> : <ChevronUp size={14} color="var(--text-dim)" />}
                        </button>

                        {!isCollapsed && (
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: section.paired ? '1fr 1fr' : 'repeat(auto-fit, minmax(200px, 1fr))',
                                gap: '10px', marginTop: '6px'
                            }}>
                                {section.fields.map(field => (
                                    <FieldRenderer
                                        key={field.key}
                                        field={field}
                                        value={specialtyData?.[field.key] || ''}
                                        onChange={handleChange}
                                        readOnly={isCompleted}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
};

/**
 * FieldRenderer — Renders a single specialty field based on its type
 */
const FieldRenderer = ({ field, value, onChange, readOnly }) => {
    const labelStyle = {
        display: 'block', marginBottom: '4px', fontSize: '0.7rem',
        fontWeight: '700', color: 'var(--text-muted)',
        textTransform: 'uppercase', letterSpacing: '0.04em'
    };

    const inputStyle = {
        width: '100%', padding: '8px 10px', borderRadius: '8px',
        border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
        color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none',
        boxSizing: 'border-box', fontFamily: 'inherit'
    };

    const readOnlyStyle = {
        padding: '8px 10px', borderRadius: '8px',
        backgroundColor: 'var(--bg-page)', fontSize: '0.88rem',
        color: value ? 'var(--text-primary)' : 'var(--text-dim)',
        borderLeft: '3px solid var(--border)', minHeight: '36px'
    };

    // OD/OS visual indicator
    const isOD = field.key.endsWith('_od') || field.key.endsWith('_r');
    const isOS = field.key.endsWith('_os') || field.key.endsWith('_l');
    const sideColor = isOD ? '#3b82f6' : isOS ? '#22c55e' : null;

    if (readOnly) {
        return (
            <div>
                <label style={{ ...labelStyle, color: sideColor || labelStyle.color }}>
                    {field.label}
                    {field.unit && <span style={{ fontWeight: '500', opacity: 0.7 }}> ({field.unit})</span>}
                </label>
                <div style={{
                    ...readOnlyStyle,
                    borderLeft: sideColor ? `3px solid ${sideColor}` : readOnlyStyle.borderLeft,
                    whiteSpace: field.type === 'textarea' ? 'pre-wrap' : 'normal'
                }}>
                    {value ? `${value}${field.unit && field.type === 'number' ? ` ${field.unit}` : ''}` : '—'}
                </div>
            </div>
        );
    }

    const handleFocus = (e) => { e.target.style.borderColor = sideColor || '#E0AA3E'; };
    const handleBlur = (e) => { e.target.style.borderColor = 'var(--border)'; };

    return (
        <div>
            <label style={{ ...labelStyle, color: sideColor || labelStyle.color }}>
                {field.label}
                {field.unit && <span style={{ fontWeight: '500', opacity: 0.7 }}> ({field.unit})</span>}
            </label>

            {field.type === 'select' ? (
                <select
                    value={value}
                    onChange={(e) => onChange(field.key, e.target.value)}
                    style={{ ...inputStyle, appearance: 'auto', cursor: 'pointer' }}
                    onFocus={handleFocus}
                    onBlur={handleBlur}
                >
                    <option value="">— Select —</option>
                    {(field.options || []).map(opt => (
                        <option key={opt} value={opt}>{opt}</option>
                    ))}
                </select>
            ) : field.type === 'textarea' ? (
                <textarea
                    value={value}
                    onChange={(e) => onChange(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    rows={2}
                    style={{
                        ...inputStyle, resize: 'vertical', minHeight: '56px',
                        borderLeft: sideColor ? `3px solid ${sideColor}` : undefined
                    }}
                    onFocus={handleFocus}
                    onBlur={handleBlur}
                />
            ) : field.type === 'date' ? (
                <input
                    type="date"
                    value={value}
                    onChange={(e) => onChange(field.key, e.target.value)}
                    style={inputStyle}
                    onFocus={handleFocus}
                    onBlur={handleBlur}
                />
            ) : (
                <div style={{ position: 'relative' }}>
                    <input
                        type={field.type === 'number' ? 'number' : 'text'}
                        value={value}
                        onChange={(e) => onChange(field.key, e.target.value)}
                        placeholder={field.placeholder}
                        style={{
                            ...inputStyle,
                            paddingRight: field.unit ? '36px' : '10px',
                            borderLeft: sideColor ? `3px solid ${sideColor}` : undefined
                        }}
                        onFocus={handleFocus}
                        onBlur={handleBlur}
                    />
                    {field.unit && (
                        <span style={{
                            position: 'absolute', right: '8px', top: '50%',
                            transform: 'translateY(-50%)', fontSize: '0.65rem',
                            color: 'var(--text-dim)', fontWeight: 600
                        }}>{field.unit}</span>
                    )}
                </div>
            )}
        </div>
    );
};

export default SpecialtyExamCard;
