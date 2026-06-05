import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Microscope, Plus, Trash2, ChevronDown, FileText, ClipboardList, X, Upload } from 'lucide-react';
import api from '../services/api';
import ConfirmModal from './ConfirmModal';

const STATUS_CONFIG = {
    REQUESTED: { label: 'Requested', color: '#f59e0b' },
    IN_PROGRESS: { label: 'In Progress', color: '#3b82f6' },
    COMPLETED: { label: 'Completed', color: '#22c55e' },
    CANCELLED: { label: 'Cancelled', color: '#ef4444' }
};

const INVESTIGATION_TYPES = [
    'BLOOD_WORK', 'X_RAY', 'MRI', 'CT_SCAN', 'ULTRASOUND', 'LAB', 'URINE', 'OTHER'
];

const TYPE_LABELS = {
    BLOOD_WORK: 'Blood Work', X_RAY: 'X-Ray', MRI: 'MRI', CT_SCAN: 'CT Scan',
    ULTRASOUND: 'Ultrasound', LAB: 'Lab', URINE: 'Urine', OTHER: 'Other'
};

/**
 * InvestigationPanel — Investigation CRUD with template support
 *
 * Props:
 *   visitId         — Visit ID
 *   investigations  — Array of investigation objects from the visit
 *   isPhysician     — Boolean
 *   isCompleted     — Boolean (visit status)
 *   onRefresh       — Callback to re-fetch visit data
 *   subprofileId    — Optional subprofile ID
 */
const InvestigationPanel = ({ visitId, investigations = [], isPhysician, isCompleted, onRefresh, subprofileId }) => {
    const [showAddForm, setShowAddForm] = useState(false);
    const [showTemplates, setShowTemplates] = useState(false);
    const [templates, setTemplates] = useState([]);
    const [newInv, setNewInv] = useState({ type: 'BLOOD_WORK', name: '', instructions: '' });
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState('');
    const [deleteTarget, setDeleteTarget] = useState(null);
    const navigate = useNavigate();

    // Fetch investigation templates
    const fetchTemplates = async () => {
        try {
            const res = await api.get('/templates/investigations');
            setTemplates(res.data || []);
        } catch { /* silently fail */ }
    };

    useEffect(() => {
        if (showTemplates && templates.length === 0) {
            fetchTemplates();
        }
    }, [showTemplates]);

    // Create single investigation
    const handleCreate = async () => {
        if (!newInv.name.trim()) {
            setError('Investigation name is required');
            return;
        }
        setCreating(true);
        setError('');
        try {
            await api.post(`/visits/${visitId}/investigations`, {
                type: newInv.type,
                name: newInv.name,
                instructions: newInv.instructions || null,
                subprofileId
            });
            setNewInv({ type: 'BLOOD_WORK', name: '', instructions: '' });
            setShowAddForm(false);
            onRefresh();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to create investigation');
        } finally {
            setCreating(false);
        }
    };

    // Create from template (batch)
    const handleUseTemplate = async (template) => {
        setCreating(true);
        setError('');
        try {
            const items = template.items || [];
            for (const item of items) {
                await api.post(`/visits/${visitId}/investigations`, {
                    type: item.type || template.type || 'LAB',
                    name: item.name,
                    instructions: item.instructions || null,
                    subprofileId
                });
            }
            setShowTemplates(false);
            onRefresh();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to create investigations from template');
        } finally {
            setCreating(false);
        }
    };

    // Delete investigation
    const handleDelete = (invId) => {
        setDeleteTarget(invId);
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        const id = deleteTarget;
        setDeleteTarget(null);
        try {
            await api.delete(`/visits/${visitId}/investigations/${id}`);
            onRefresh();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to delete');
        }
    };

    // Update status
    const handleStatusChange = async (invId, newStatus) => {
        try {
            await api.put(`/visits/${visitId}/investigations/${invId}`, { status: newStatus });
            onRefresh();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to update status');
        }
    };

    const canEdit = isPhysician && !isCompleted;

    return (
        <div style={{
            backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
            border: '1px solid var(--border)', padding: '24px', marginBottom: '20px'
        }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h2 style={{
                    margin: 0, fontSize: '1.05rem', fontWeight: '600',
                    color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px'
                }}>
                    <Microscope size={18} color="#8b5cf6" /> Investigations
                    {investigations.length > 0 && (
                        <span style={{
                            fontSize: '0.7rem', fontWeight: '700', padding: '2px 8px',
                            borderRadius: '10px', backgroundColor: 'rgba(139,92,246,0.12)',
                            color: '#8b5cf6'
                        }}>
                            {investigations.length}
                        </span>
                    )}
                </h2>
                {canEdit && (
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <button onClick={() => { setShowTemplates(!showTemplates); setShowAddForm(false); }} style={{
                            display: 'flex', alignItems: 'center', gap: '5px', padding: '6px 14px',
                            borderRadius: '8px', border: '1px solid var(--border)',
                            backgroundColor: 'transparent', color: 'var(--text-primary)',
                            fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer'
                        }}>
                            <ClipboardList size={14} /> From Template
                        </button>
                        <button onClick={() => { setShowAddForm(!showAddForm); setShowTemplates(false); }} style={{
                            display: 'flex', alignItems: 'center', gap: '5px', padding: '6px 14px',
                            borderRadius: '8px', border: 'none',
                            backgroundColor: '#8b5cf6', color: '#fff',
                            fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer'
                        }}>
                            <Plus size={14} /> Add
                        </button>
                    </div>
                )}
            </div>

            {error && (
                <div style={{
                    padding: '8px 12px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                    color: '#fca5a5', marginBottom: '12px', fontSize: '0.82rem'
                }}>
                    {error}
                    <button onClick={() => setError('')} style={{
                        float: 'right', background: 'none', border: 'none',
                        color: '#fca5a5', cursor: 'pointer', padding: 0
                    }}>×</button>
                </div>
            )}

            {/* Template Picker */}
            {showTemplates && (
                <div style={{
                    padding: '16px', backgroundColor: 'var(--bg-page)', borderRadius: '10px',
                    border: '1px solid var(--border)', marginBottom: '16px'
                }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                        <h3 style={{ margin: 0, fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                            Investigation Templates
                        </h3>
                        <button onClick={() => setShowTemplates(false)} style={{
                            background: 'none', border: 'none', color: 'var(--text-dim)',
                            cursor: 'pointer', padding: 0
                        }}>
                            <X size={16} />
                        </button>
                    </div>
                    {templates.length === 0 ? (
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)', textAlign: 'center', padding: '16px' }}>
                            Loading templates...
                        </div>
                    ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '10px' }}>
                            {templates.map(tpl => (
                                <button
                                    key={tpl.id}
                                    onClick={() => handleUseTemplate(tpl)}
                                    disabled={creating}
                                    style={{
                                        display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
                                        gap: '6px', padding: '12px 14px', borderRadius: '8px',
                                        border: '1px solid var(--border)', backgroundColor: 'var(--bg-surface)',
                                        cursor: creating ? 'not-allowed' : 'pointer', textAlign: 'left',
                                        transition: 'border-color 150ms ease', width: '100%'
                                    }}
                                    onMouseEnter={(e) => e.currentTarget.style.borderColor = 'rgba(139,92,246,0.4)'}
                                    onMouseLeave={(e) => e.currentTarget.style.borderColor = 'var(--border)'}
                                >
                                    <span style={{ fontWeight: '600', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                                        {tpl.name}
                                    </span>
                                    <span style={{
                                        fontSize: '0.72rem', fontWeight: '600', padding: '2px 8px',
                                        borderRadius: '6px', backgroundColor: 'rgba(139,92,246,0.08)',
                                        color: '#8b5cf6'
                                    }}>
                                        {tpl.type} · {(tpl.items || []).length} items
                                    </span>
                                    <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                                        {(tpl.items || []).map(i => i.name).join(', ')}
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Add Form */}
            {showAddForm && (
                <div style={{
                    padding: '16px', backgroundColor: 'var(--bg-page)', borderRadius: '10px',
                    border: '1px solid var(--border)', marginBottom: '16px'
                }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: '10px', marginBottom: '10px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.72rem', fontWeight: '600', color: 'var(--text-dim)' }}>Type</label>
                            <select value={newInv.type} onChange={(e) => setNewInv(p => ({ ...p, type: e.target.value }))} style={{
                                width: '100%', padding: '8px 10px', borderRadius: '8px',
                                border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
                                color: 'var(--text-primary)', fontSize: '0.85rem', boxSizing: 'border-box', appearance: 'auto'
                            }}>
                                {INVESTIGATION_TYPES.map(t => (
                                    <option key={t} value={t}>{TYPE_LABELS[t]}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.72rem', fontWeight: '600', color: 'var(--text-dim)' }}>Name *</label>
                            <input value={newInv.name} onChange={(e) => setNewInv(p => ({ ...p, name: e.target.value }))}
                                placeholder="e.g. CBC with Differential"
                                style={{
                                    width: '100%', padding: '8px 10px', borderRadius: '8px',
                                    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
                                    color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box'
                                }}
                                onFocus={(e) => e.target.style.borderColor = '#8b5cf6'}
                                onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                            />
                        </div>
                    </div>
                    <div style={{ marginBottom: '12px' }}>
                        <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.72rem', fontWeight: '600', color: 'var(--text-dim)' }}>Instructions (optional)</label>
                        <input value={newInv.instructions} onChange={(e) => setNewInv(p => ({ ...p, instructions: e.target.value }))}
                            placeholder="e.g. Fasting 12 hours"
                            style={{
                                width: '100%', padding: '8px 10px', borderRadius: '8px',
                                border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
                                color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box'
                            }}
                            onFocus={(e) => e.target.style.borderColor = '#8b5cf6'}
                            onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                        />
                    </div>
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                        <button onClick={() => setShowAddForm(false)} style={{
                            padding: '7px 16px', borderRadius: '8px', border: '1px solid var(--border)',
                            backgroundColor: 'transparent', color: 'var(--text-primary)',
                            fontSize: '0.82rem', fontWeight: '600', cursor: 'pointer'
                        }}>Cancel</button>
                        <button onClick={handleCreate} disabled={creating} style={{
                            padding: '7px 16px', borderRadius: '8px', border: 'none',
                            backgroundColor: '#8b5cf6', color: '#fff',
                            fontSize: '0.82rem', fontWeight: '600',
                            cursor: creating ? 'not-allowed' : 'pointer',
                            opacity: creating ? 0.7 : 1
                        }}>{creating ? 'Creating...' : 'Add Investigation'}</button>
                    </div>
                </div>
            )}

            {/* Investigation List */}
            {investigations.length === 0 ? (
                <div style={{
                    textAlign: 'center', padding: '24px 16px',
                    fontSize: '0.85rem', color: 'var(--text-dim)'
                }}>
                    <Microscope size={32} style={{ marginBottom: '8px', opacity: 0.3 }} />
                    <div>No investigations ordered for this visit</div>
                </div>
            ) : (
                <div style={{ display: 'grid', gap: '8px' }}>
                    {investigations.map(inv => {
                        const st = STATUS_CONFIG[inv.status] || STATUS_CONFIG.REQUESTED;
                        return (
                            <div key={inv.id} style={{
                                display: 'flex', alignItems: 'center', gap: '12px',
                                padding: '12px 14px', borderRadius: '8px',
                                backgroundColor: 'var(--bg-page)',
                                border: '1px solid var(--border)',
                                transition: 'border-color 150ms ease'
                            }}>
                                {/* Type icon */}
                                <div style={{
                                    width: '36px', height: '36px', borderRadius: '8px',
                                    background: `linear-gradient(135deg, ${st.color}14, ${st.color}08)`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    flexShrink: 0
                                }}>
                                    <FileText size={16} color={st.color} />
                                </div>

                                {/* Details */}
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                        {inv.name}
                                    </div>
                                    <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', display: 'flex', gap: '10px', marginTop: '2px' }}>
                                        <span>{TYPE_LABELS[inv.type] || inv.type}</span>
                                        {inv.instructions && <span>· {inv.instructions}</span>}
                                    </div>
                                </div>

                                {/* Status */}
                                {canEdit ? (
                                    <select
                                        value={inv.status}
                                        onChange={(e) => handleStatusChange(inv.id, e.target.value)}
                                        style={{
                                            padding: '4px 8px', borderRadius: '6px',
                                            border: `1px solid ${st.color}33`,
                                            backgroundColor: `${st.color}10`,
                                            color: st.color, fontSize: '0.72rem', fontWeight: '600',
                                            appearance: 'auto', cursor: 'pointer'
                                        }}
                                    >
                                        {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
                                            <option key={key} value={key}>{cfg.label}</option>
                                        ))}
                                    </select>
                                ) : (
                                    <span style={{
                                        fontSize: '0.72rem', fontWeight: '600', padding: '4px 10px',
                                        borderRadius: '12px', backgroundColor: `${st.color}12`,
                                        color: st.color
                                    }}>{st.label}</span>
                                )}

                                {/* Delete */}
                                {canEdit && inv.status === 'REQUESTED' && (
                                    <button onClick={() => handleDelete(inv.id)} style={{
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        width: '28px', height: '28px', borderRadius: '6px',
                                        border: 'none', backgroundColor: 'rgba(239,68,68,0.08)',
                                        color: '#ef4444', cursor: 'pointer', flexShrink: 0
                                    }}>
                                        <Trash2 size={14} />
                                    </button>
                                )}

                                {/* PC5: Upload Result button for patients */}
                                {!isPhysician && inv.status !== 'COMPLETED' && inv.status !== 'CANCELLED' && (
                                    <button
                                        onClick={(e) => { e.stopPropagation(); navigate(`/health-vault?upload=true&category=lab&name=${encodeURIComponent(inv.name)}`); }}
                                        style={{
                                            display: 'flex', alignItems: 'center', gap: '4px',
                                            padding: '4px 10px', borderRadius: '6px',
                                            border: '1px solid rgba(139,92,246,0.3)',
                                            backgroundColor: 'rgba(139,92,246,0.06)',
                                            color: '#8b5cf6', fontSize: '0.7rem', fontWeight: '600',
                                            cursor: 'pointer', flexShrink: 0
                                        }}
                                    >
                                        <Upload size={11} /> Upload Result
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
            <ConfirmModal
                isOpen={!!deleteTarget}
                title="Remove Investigation?"
                message="This investigation order will be removed from the visit. This action cannot be undone."
                confirmLabel="Remove"
                onConfirm={confirmDelete}
                onCancel={() => setDeleteTarget(null)}
            />
        </div>
    );
};

export default InvestigationPanel;
