import React, { useState, useEffect, useRef } from 'react';
import {
    X, Search, LayoutTemplate, ChevronRight, Star,
    Globe, User, Save, BookOpen, ClipboardList,
    Activity, Target, Trash2
} from 'lucide-react';
import api from '../services/api';
import ConfirmModal from './ConfirmModal';

const SOAP_FIELDS = [
    { key: 'chiefComplaint', label: 'Chief Complaint', color: '#E0AA3E' },
    { key: 'subjective', label: 'Subjective', color: '#3b82f6' },
    { key: 'objective', label: 'Objective', color: '#22c55e' },
    { key: 'assessment', label: 'Assessment', color: '#f59e0b' },
    { key: 'plan', label: 'Plan', color: '#a855f7' },
];

// Fallback: static list so specialty templates always render even if API fails
const FALLBACK_SPECIALTY_TEMPLATES = [
    { key: 'ophthalmology', label: 'Ophthalmology Exam', icon: '👁️' },
    { key: 'cardiology', label: 'Cardiology Exam', icon: '🫀' },
    { key: 'neurology', label: 'Neurological Exam', icon: '🧠' },
    { key: 'orthopedics', label: 'Orthopedic Exam', icon: '🦴' },
    { key: 'pediatrics', label: 'Pediatric Exam', icon: '👶' },
    { key: 'pulmonology', label: 'Pulmonology Exam', icon: '🫁' },
    { key: 'internal_medicine', label: 'Systems Review', icon: '🩺' },
    { key: 'dermatology', label: 'Dermatology Exam', icon: '🧬' },
    { key: 'obgyn', label: 'OB/GYN Exam', icon: '🤰' },
    { key: 'psychiatry', label: 'Mental Status Exam', icon: '🧠' },
    { key: 'ent', label: 'ENT Exam', icon: '🏥' },
];

/**
 * VisitTemplatePicker — Modal to load or save visit templates
 *
 * Props:
 *   isOpen               — Boolean to show/hide modal
 *   onClose              — Callback to close modal
 *   onSelect             — Callback(template) when user picks a SOAP template (load mode)
 *   onSelectSpecialty     — Callback(specialtyKey) when user picks a specialty exam sheet
 *   mode                 — 'load' (default) or 'save'
 *   visitData            — { chiefComplaint, subjective, objective, assessment, plan } (save mode)
 *   onSaved              — Callback(newTemplate) after save success
 */
const VisitTemplatePicker = ({ isOpen, onClose, onSelect, onSelectSpecialty, mode = 'load', visitData = {}, onSaved }) => {
    const [templates, setTemplates] = useState([]);
    const [specialtyTemplates, setSpecialtyTemplates] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [previewId, setPreviewId] = useState(null);
    const [error, setError] = useState('');

    // Save mode state
    const [saveName, setSaveName] = useState('');
    const [saveSpecialty, setSaveSpecialty] = useState('');
    const [saving, setSaving] = useState(false);
    const [saveSuccess, setSaveSuccess] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);

    const modalRef = useRef(null);

    // Fetch templates
    useEffect(() => {
        if (!isOpen) return;
        setLoading(true);
        setError('');
        setSearchQuery('');
        setPreviewId(null);
        setSaveSuccess(false);
        setSaveName('');
        setSaveSpecialty('');

        if (mode === 'load' || mode === 'save') {
            // Fetch independently so one failure doesn't block the other
            let loaded = 0;
            const total = mode === 'load' ? 2 : 1;
            const done = () => { loaded++; if (loaded >= total) setLoading(false); };

            api.get('/templates/visits')
                .then(r => setTemplates(r.data || []))
                .catch(err => { console.error('[TemplatePicker] visits error:', err); setTemplates([]); })
                .finally(done);

            if (mode === 'load') {
                api.get('/visits/specialty-template')
                    .then(r => {
                        const allTpl = r.data?.allTemplates;
                        setSpecialtyTemplates(allTpl?.length ? allTpl : FALLBACK_SPECIALTY_TEMPLATES);
                    })
                    .catch(err => {
                        console.error('[TemplatePicker] specialty error:', err);
                        setSpecialtyTemplates(FALLBACK_SPECIALTY_TEMPLATES);
                    })
                    .finally(done);
            }
        } else {
            setLoading(false);
        }
    }, [isOpen, mode]);

    // Close on ESC
    useEffect(() => {
        const handleEsc = (e) => e.key === 'Escape' && onClose();
        if (isOpen) window.addEventListener('keydown', handleEsc);
        return () => window.removeEventListener('keydown', handleEsc);
    }, [isOpen, onClose]);

    // Close on backdrop click
    const handleBackdrop = (e) => {
        if (modalRef.current && !modalRef.current.contains(e.target)) onClose();
    };

    if (!isOpen) return null;

    // Filter templates by search
    const filtered = templates.filter(t =>
        t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (t.specialty || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (t.chiefComplaint || '').toLowerCase().includes(searchQuery.toLowerCase())
    );

    // Group by specialty
    const grouped = {};
    filtered.forEach(t => {
        const key = t.specialty || 'General';
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(t);
    });

    // Handle select
    const handleSelect = (template) => {
        if (onSelect) onSelect(template);
    };

    // Handle delete
    const handleDelete = (e, templateId) => {
        e.stopPropagation();
        setDeleteTarget(templateId);
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        const id = deleteTarget;
        setDeleteTarget(null);
        try {
            await api.delete(`/templates/visits/${id}`);
            setTemplates(prev => prev.filter(t => t.id !== id));
        } catch {
            setError('Failed to delete template');
        }
    };

    // Handle save
    const handleSave = async () => {
        if (!saveName.trim()) {
            setError('Template name is required');
            return;
        }
        setSaving(true);
        setError('');
        try {
            const res = await api.post('/templates/visits', {
                name: saveName,
                specialty: saveSpecialty || null,
                chiefComplaint: visitData.chiefComplaint || null,
                subjective: visitData.subjective || null,
                objective: visitData.objective || null,
                assessment: visitData.assessment || null,
                plan: visitData.plan || null
            });
            setSaveSuccess(true);
            if (onSaved) onSaved(res.data);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to save template');
        } finally {
            setSaving(false);
        }
    };

    const previewTemplate = filtered.find(t => t.id === previewId);

    return (
        <div onClick={handleBackdrop} style={{
            position: 'fixed', inset: 0, zIndex: 1000,
            backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '20px', animation: 'tpl-fadein 150ms ease'
        }}>
            <div ref={modalRef} style={{
                width: '100%', maxWidth: mode === 'save' ? '520px' : '680px',
                maxHeight: '85vh', borderRadius: '16px', overflow: 'hidden',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border)',
                boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
                display: 'flex', flexDirection: 'column',
                animation: 'tpl-slideup 200ms ease'
            }}>
                {/* Header */}
                <div style={{
                    padding: '20px 24px', borderBottom: '1px solid var(--border)',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                }}>
                    <h2 style={{
                        margin: 0, fontSize: '1.1rem', fontWeight: '700',
                        color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px'
                    }}>
                        <LayoutTemplate size={20} color="#E0AA3E" />
                        {mode === 'save' ? 'Save as Template' : 'Visit Templates'}
                    </h2>
                    <button onClick={onClose} style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        width: '32px', height: '32px', borderRadius: '8px',
                        border: 'none', backgroundColor: 'rgba(255,255,255,0.05)',
                        color: 'var(--text-muted)', cursor: 'pointer'
                    }}>
                        <X size={18} />
                    </button>
                </div>

                {/* ── SAVE MODE ── */}
                {mode === 'save' && (
                    <div style={{ padding: '24px', overflowY: 'auto', flex: 1 }}>
                        {saveSuccess ? (
                            <div style={{ textAlign: 'center', padding: '32px 16px' }}>
                                <div style={{
                                    width: '56px', height: '56px', borderRadius: '50%',
                                    background: 'linear-gradient(135deg, rgba(34,197,94,0.15), rgba(34,197,94,0.05))',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    margin: '0 auto 16px'
                                }}>
                                    <Save size={24} color="#22c55e" />
                                </div>
                                <h3 style={{ color: 'var(--text-primary)', margin: '0 0 8px 0', fontSize: '1.05rem' }}>
                                    Template Saved!
                                </h3>
                                <p style={{ color: 'var(--text-muted)', margin: '0 0 20px 0', fontSize: '0.85rem' }}>
                                    "{saveName}" is now available in your template library.
                                </p>
                                <button onClick={onClose} style={{
                                    padding: '10px 24px', borderRadius: '8px', border: 'none',
                                    backgroundColor: '#E0AA3E', color: '#000',
                                    fontSize: '0.88rem', fontWeight: '600', cursor: 'pointer'
                                }}>Done</button>
                            </div>
                        ) : (
                            <>
                                {error && (
                                    <div style={{
                                        padding: '8px 12px', backgroundColor: 'rgba(220,38,38,0.1)',
                                        border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                                        color: '#fca5a5', marginBottom: '16px', fontSize: '0.82rem'
                                    }}>{error}</div>
                                )}
                                <div style={{ marginBottom: '16px' }}>
                                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>
                                        Template Name *
                                    </label>
                                    <input value={saveName} onChange={(e) => setSaveName(e.target.value)}
                                        placeholder="e.g. Diabetic Follow-up, Migraine Assessment"
                                        autoFocus
                                        style={{
                                            width: '100%', padding: '10px 12px', borderRadius: '8px',
                                            border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
                                            color: 'var(--text-primary)', fontSize: '0.9rem',
                                            outline: 'none', boxSizing: 'border-box'
                                        }}
                                        onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                        onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                                    />
                                </div>
                                <div style={{ marginBottom: '20px' }}>
                                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>
                                        Specialty (optional)
                                    </label>
                                    <input value={saveSpecialty} onChange={(e) => setSaveSpecialty(e.target.value)}
                                        placeholder="e.g. IM, GP, PED"
                                        style={{
                                            width: '100%', padding: '10px 12px', borderRadius: '8px',
                                            border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
                                            color: 'var(--text-primary)', fontSize: '0.9rem',
                                            outline: 'none', boxSizing: 'border-box'
                                        }}
                                        onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                        onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                                    />
                                </div>

                                {/* Preview of what will be saved */}
                                <div style={{
                                    padding: '14px', backgroundColor: 'var(--bg-page)', borderRadius: '10px',
                                    border: '1px solid var(--border)', marginBottom: '20px'
                                }}>
                                    <div style={{ fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-dim)', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                        Content to Save
                                    </div>
                                    {SOAP_FIELDS.map(f => (
                                        <div key={f.key} style={{ marginBottom: '6px' }}>
                                            <span style={{ fontSize: '0.72rem', fontWeight: '700', color: f.color, marginRight: '6px' }}>
                                                {f.label}:
                                            </span>
                                            <span style={{ fontSize: '0.8rem', color: visitData[f.key] ? 'var(--text-primary)' : 'var(--text-dim)' }}>
                                                {visitData[f.key] ? (visitData[f.key].length > 60 ? visitData[f.key].slice(0, 60) + '...' : visitData[f.key]) : '(empty)'}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                                    <button onClick={onClose} style={{
                                        padding: '10px 20px', borderRadius: '8px', border: '1px solid var(--border)',
                                        backgroundColor: 'transparent', color: 'var(--text-primary)',
                                        fontSize: '0.88rem', fontWeight: '600', cursor: 'pointer'
                                    }}>Cancel</button>
                                    <button onClick={handleSave} disabled={saving} style={{
                                        padding: '10px 20px', borderRadius: '8px', border: 'none',
                                        backgroundColor: '#E0AA3E', color: '#000',
                                        fontSize: '0.88rem', fontWeight: '600',
                                        cursor: saving ? 'not-allowed' : 'pointer',
                                        opacity: saving ? 0.7 : 1
                                    }}>{saving ? 'Saving...' : 'Save Template'}</button>
                                </div>
                            </>
                        )}
                    </div>
                )}

                {/* ── LOAD MODE ── */}
                {mode === 'load' && (
                    <>
                        {/* Search */}
                        <div style={{ padding: '12px 24px', borderBottom: '1px solid var(--border)' }}>
                            <div style={{ position: 'relative' }}>
                                <Search size={15} style={{
                                    position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)',
                                    color: 'var(--text-dim)', pointerEvents: 'none'
                                }} />
                                <input
                                    type="text" value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search templates by name, specialty..."
                                    autoFocus
                                    style={{
                                        width: '100%', padding: '10px 12px 10px 36px', borderRadius: '8px',
                                        border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
                                        color: 'var(--text-primary)', fontSize: '0.88rem',
                                        outline: 'none', boxSizing: 'border-box'
                                    }}
                                    onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                    onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                                />
                            </div>
                        </div>

                        {/* Template List */}
                        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px' }}>
                            {error && (
                                <div style={{
                                    padding: '8px 12px', backgroundColor: 'rgba(220,38,38,0.1)',
                                    borderRadius: '8px', color: '#fca5a5', marginBottom: '12px', fontSize: '0.82rem'
                                }}>{error}</div>
                            )}

                            {/* ── Specialty Exam Sheets — only when handler is provided ── */}
                            {onSelectSpecialty && specialtyTemplates.length > 0 && (!searchQuery || specialtyTemplates.some(s => s.label.toLowerCase().includes(searchQuery.toLowerCase()))) && (
                                <div style={{ marginBottom: '20px' }}>
                                    <div style={{
                                        fontSize: '0.72rem', fontWeight: '700', color: '#E0AA3E',
                                        textTransform: 'uppercase', letterSpacing: '0.6px',
                                        marginBottom: '10px', padding: '0 4px',
                                        display: 'flex', alignItems: 'center', gap: '6px'
                                    }}>
                                        📋 Specialty Exam Sheets
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(155px, 1fr))', gap: '8px' }}>
                                        {specialtyTemplates
                                            .filter(s => !searchQuery || s.label.toLowerCase().includes(searchQuery.toLowerCase()))
                                            .map(s => (
                                            <button
                                                key={s.key}
                                                onClick={() => {
                                                    if (onSelectSpecialty) onSelectSpecialty(s.key);
                                                    onClose();
                                                }}
                                                style={{
                                                    display: 'flex', alignItems: 'center', gap: '8px',
                                                    padding: '12px 14px', borderRadius: '10px',
                                                    border: '1px solid var(--border)',
                                                    backgroundColor: 'transparent',
                                                    cursor: 'pointer', textAlign: 'left',
                                                    transition: 'all 150ms ease'
                                                }}
                                                onMouseEnter={(e) => {
                                                    e.currentTarget.style.borderColor = '#E0AA3E';
                                                    e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.04)';
                                                }}
                                                onMouseLeave={(e) => {
                                                    e.currentTarget.style.borderColor = 'var(--border)';
                                                    e.currentTarget.style.backgroundColor = 'transparent';
                                                }}
                                            >
                                                <span style={{ fontSize: '1.2rem' }}>{s.icon}</span>
                                                <span style={{
                                                    fontSize: '0.82rem', fontWeight: '600',
                                                    color: 'var(--text-primary)', lineHeight: 1.2
                                                }}>{s.label.replace(' Exam', '').replace(' Review', '')}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* ── Saved SOAP Templates ── */}
                            {filtered.length > 0 && (
                                <div style={{
                                    fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-dim)',
                                    textTransform: 'uppercase', letterSpacing: '0.6px',
                                    marginBottom: '10px', padding: '0 4px'
                                }}>
                                    💾 Saved SOAP Templates
                                </div>
                            )}

                            {loading ? (
                                <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-dim)' }}>
                                    Loading templates...
                                </div>
                            ) : filtered.length === 0 && (!onSelectSpecialty || specialtyTemplates.length === 0) ? (
                                <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-dim)' }}>
                                    <LayoutTemplate size={36} style={{ marginBottom: '8px', opacity: 0.3 }} />
                                    <div style={{ fontSize: '0.9rem' }}>
                                        {searchQuery ? 'No templates match your search' : 'No saved templates yet'}
                                    </div>
                                    <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', marginTop: '6px' }}>
                                        Save SOAP note templates from within a visit to reuse them here.
                                    </div>
                                    </div>
                                </div>
                            ) : (
                                Object.entries(grouped).map(([specialty, items]) => (
                                    <div key={specialty} style={{ marginBottom: '16px' }}>
                                        <div style={{
                                            fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-dim)',
                                            textTransform: 'uppercase', letterSpacing: '0.6px',
                                            marginBottom: '8px', padding: '0 4px'
                                        }}>
                                            {specialty}
                                        </div>
                                        <div style={{ display: 'grid', gap: '6px' }}>
                                            {items.map(tpl => (
                                                <div key={tpl.id}>
                                                    <button
                                                        onClick={() => setPreviewId(previewId === tpl.id ? null : tpl.id)}
                                                        style={{
                                                            display: 'flex', alignItems: 'center', gap: '10px',
                                                            width: '100%', padding: '12px 14px', borderRadius: '8px',
                                                            border: '1px solid var(--border)',
                                                            backgroundColor: previewId === tpl.id ? 'rgba(224,170,62,0.04)' : 'transparent',
                                                            cursor: 'pointer', textAlign: 'left',
                                                            transition: 'all 150ms ease'
                                                        }}
                                                        onMouseEnter={(e) => { if (previewId !== tpl.id) e.currentTarget.style.borderColor = 'rgba(224,170,62,0.3)'; }}
                                                        onMouseLeave={(e) => { if (previewId !== tpl.id) e.currentTarget.style.borderColor = 'var(--border)'; }}
                                                    >
                                                        <div style={{ flex: 1, minWidth: 0 }}>
                                                            <div style={{
                                                                fontSize: '0.88rem', fontWeight: '600',
                                                                color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px'
                                                            }}>
                                                                {tpl.name}
                                                                {tpl.isGlobal && (
                                                                    <span style={{
                                                                        fontSize: '0.62rem', fontWeight: '700', padding: '2px 6px',
                                                                        borderRadius: '4px', backgroundColor: 'rgba(224,170,62,0.1)',
                                                                        color: '#E0AA3E'
                                                                    }}>GLOBAL</span>
                                                                )}
                                                            </div>
                                                            <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '2px' }}>
                                                                {tpl.chiefComplaint || 'No chief complaint'}
                                                                {tpl.usageCount > 0 && <span> · Used {tpl.usageCount}×</span>}
                                                            </div>
                                                        </div>
                                                        {!tpl.isGlobal && (
                                                            <button onClick={(e) => handleDelete(e, tpl.id)} style={{
                                                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                                width: '26px', height: '26px', borderRadius: '6px',
                                                                border: 'none', backgroundColor: 'rgba(239,68,68,0.06)',
                                                                color: '#ef4444', cursor: 'pointer', flexShrink: 0
                                                            }}>
                                                                <Trash2 size={13} />
                                                            </button>
                                                        )}
                                                        <ChevronRight size={16} color="var(--text-dim)" style={{
                                                            transform: previewId === tpl.id ? 'rotate(90deg)' : 'none',
                                                            transition: 'transform 150ms ease', flexShrink: 0
                                                        }} />
                                                    </button>

                                                    {/* Preview + Use */}
                                                    {previewId === tpl.id && (
                                                        <div style={{
                                                            padding: '14px', marginTop: '4px', borderRadius: '8px',
                                                            backgroundColor: 'var(--bg-page)',
                                                            border: '1px solid var(--border)',
                                                            animation: 'tpl-fadein 100ms ease'
                                                        }}>
                                                            {SOAP_FIELDS.filter(f => tpl[f.key]).map(f => (
                                                                <div key={f.key} style={{ marginBottom: '8px' }}>
                                                                    <div style={{
                                                                        fontSize: '0.7rem', fontWeight: '700', color: f.color,
                                                                        textTransform: 'uppercase', marginBottom: '3px'
                                                                    }}>{f.label}</div>
                                                                    <div style={{
                                                                        fontSize: '0.8rem', color: 'var(--text-muted)',
                                                                        lineHeight: '1.4', whiteSpace: 'pre-wrap',
                                                                        maxHeight: '60px', overflow: 'hidden'
                                                                    }}>{tpl[f.key]}</div>
                                                                </div>
                                                            ))}
                                                            <button onClick={() => handleSelect(tpl)} style={{
                                                                display: 'flex', alignItems: 'center', gap: '6px',
                                                                padding: '8px 18px', borderRadius: '8px', border: 'none',
                                                                backgroundColor: '#E0AA3E', color: '#000',
                                                                fontSize: '0.82rem', fontWeight: '600',
                                                                cursor: 'pointer', marginTop: '10px'
                                                            }}>
                                                                <LayoutTemplate size={14} /> Use Template
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </>
                )}
            </div>

            <style>{`
                @keyframes tpl-fadein { from { opacity: 0; } to { opacity: 1; } }
                @keyframes tpl-slideup { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
            `}</style>

        <ConfirmModal
            isOpen={!!deleteTarget}
            title="Delete Template?"
            message="This visit template will be permanently deleted and cannot be recovered."
            confirmLabel="Delete Template"
            onConfirm={confirmDelete}
            onCancel={() => setDeleteTarget(null)}
        />

        </div>
    );
};

export default VisitTemplatePicker;
