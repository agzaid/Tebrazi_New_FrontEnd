import React, { useState, useEffect } from 'react';
import { Star, Trash2, X, Pill, Plus } from 'lucide-react';
import api from '../services/api';

/**
 * RxFavoritePicker — Pick from saved Rx favorites or save a new one
 *
 * Props:
 *   isOpen      — Boolean
 *   onClose     — Callback
 *   onSelect    — Callback({ drugName, dosage, frequency, duration, instructions })
 */
const RxFavoritePicker = ({ isOpen, onClose, onSelect }) => {
    const [favorites, setFavorites] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!isOpen) return;
        setLoading(true);
        api.get('/templates/rx-favorites')
            .then(res => setFavorites(res.data || []))
            .catch(() => {})
            .finally(() => setLoading(false));
    }, [isOpen]);

    const handleDelete = async (e, id) => {
        e.stopPropagation();
        try {
            await api.delete(`/templates/rx-favorites/${id}`);
            setFavorites(prev => prev.filter(f => f.id !== id));
        } catch { /* silently fail */ }
    };

    const handleSelect = (fav) => {
        onSelect({
            drugName: fav.drugName,
            dosage: fav.dosage || '',
            frequency: fav.frequency || '',
            duration: fav.duration || '',
            instructions: fav.instructions || ''
        });
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div style={{
            padding: '16px', backgroundColor: 'var(--bg-page)', borderRadius: '10px',
            border: '1px solid var(--border)', marginBottom: '12px',
            animation: 'rxfav-fadein 150ms ease'
        }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h3 style={{
                    margin: 0, fontSize: '0.9rem', fontWeight: '600',
                    color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px'
                }}>
                    <Star size={16} color="#E0AA3E" fill="#E0AA3E" /> Rx Favorites
                </h3>
                <button onClick={onClose} style={{
                    background: 'none', border: 'none', color: 'var(--text-dim)',
                    cursor: 'pointer', padding: 0
                }}>
                    <X size={16} />
                </button>
            </div>

            {loading ? (
                <div style={{ textAlign: 'center', padding: '16px', color: 'var(--text-dim)', fontSize: '0.82rem' }}>
                    Loading favorites...
                </div>
            ) : favorites.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '16px', color: 'var(--text-dim)', fontSize: '0.82rem' }}>
                    <Star size={24} style={{ marginBottom: '6px', opacity: 0.3 }} />
                    <div>No favorites saved yet</div>
                    <div style={{ fontSize: '0.75rem', marginTop: '4px' }}>Save medications with the ★ button to access them quickly</div>
                </div>
            ) : (
                <div style={{ display: 'grid', gap: '6px', maxHeight: '220px', overflowY: 'auto' }}>
                    {favorites.map(fav => (
                        <button
                            key={fav.id}
                            onClick={() => handleSelect(fav)}
                            style={{
                                display: 'flex', alignItems: 'center', gap: '10px',
                                width: '100%', padding: '10px 12px', borderRadius: '8px',
                                border: '1px solid var(--border)', backgroundColor: 'var(--bg-surface)',
                                cursor: 'pointer', textAlign: 'left',
                                transition: 'border-color 150ms ease'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.borderColor = 'rgba(224,170,62,0.4)'}
                            onMouseLeave={(e) => e.currentTarget.style.borderColor = 'var(--border)'}
                        >
                            <Pill size={16} color="#E0AA3E" style={{ flexShrink: 0 }} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                    {fav.drugName}
                                    {fav.dosage && (
                                        <span style={{
                                            marginLeft: '6px', fontSize: '0.68rem', fontWeight: '600',
                                            padding: '2px 6px', borderRadius: '4px',
                                            backgroundColor: 'rgba(224,170,62,0.1)', color: '#E0AA3E'
                                        }}>{fav.dosage}</span>
                                    )}
                                </div>
                                <div style={{ fontSize: '0.73rem', color: 'var(--text-dim)', marginTop: '2px' }}>
                                    {[fav.frequency, fav.duration].filter(Boolean).join(' · ')}
                                    {fav.instructions && <span> · {fav.instructions}</span>}
                                    {fav.usageCount > 0 && <span style={{ color: 'var(--text-muted)' }}> · Used {fav.usageCount}×</span>}
                                </div>
                            </div>
                            <button onClick={(e) => handleDelete(e, fav.id)} style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                width: '24px', height: '24px', borderRadius: '6px',
                                border: 'none', backgroundColor: 'rgba(239,68,68,0.06)',
                                color: '#ef4444', cursor: 'pointer', flexShrink: 0
                            }}>
                                <Trash2 size={12} />
                            </button>
                        </button>
                    ))}
                </div>
            )}

            <style>{`
                @keyframes rxfav-fadein { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
            `}</style>
        </div>
    );
};

/**
 * RxFavoriteSaveButton — Inline button to save a medication to favorites
 *
 * Props:
 *   medication — { drugName, dosage, frequency, duration, instructions }
 */
export const RxFavoriteSaveButton = ({ medication }) => {
    const [saved, setSaved] = useState(false);
    const [saving, setSaving] = useState(false);

    const handleSave = async (e) => {
        e.stopPropagation();
        if (!medication.drugName || saved) return;
        setSaving(true);
        try {
            await api.post('/templates/rx-favorites', {
                drugName: medication.drugName,
                dosage: medication.dosage || null,
                frequency: medication.frequency || null,
                duration: medication.duration || null,
                instructions: medication.instructions || null
            });
            setSaved(true);
            setTimeout(() => setSaved(false), 3000);
        } catch { /* silently fail */ }
        finally { setSaving(false); }
    };

    return (
        <button
            onClick={handleSave}
            disabled={saving || !medication.drugName}
            title={saved ? 'Saved!' : 'Save to favorites'}
            style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: '28px', height: '28px', borderRadius: '6px',
                border: 'none',
                backgroundColor: saved ? 'rgba(224,170,62,0.15)' : 'rgba(255,255,255,0.04)',
                color: saved ? '#E0AA3E' : 'var(--text-dim)',
                cursor: saving || !medication.drugName ? 'not-allowed' : 'pointer',
                flexShrink: 0, transition: 'all 200ms ease'
            }}
        >
            <Star size={14} fill={saved ? '#E0AA3E' : 'none'} />
        </button>
    );
};

export default RxFavoritePicker;
