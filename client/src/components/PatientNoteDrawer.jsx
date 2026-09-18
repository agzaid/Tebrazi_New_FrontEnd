import React, { useState, useEffect, useCallback, useRef } from 'react';
import { X, Pin, Plus, Target } from 'lucide-react';
import api from '../services/api';

const COLORS = [
    '#E0AA3E', // Gold
    '#3B82F6', // Blue
    '#22C55E', // Green
    '#EF4444', // Red
    '#8B5CF6', // Purple
    '#14B8A6', // Teal
    '#F97316', // Orange
    '#6B7280'  // Gray
];

const PatientNoteDrawer = ({ patientUserId, patientName, patientEmail, onClose }) => {
    const [note, setNote] = useState('');
    const [isPinned, setIsPinned] = useState(false);
    const [tags, setTags] = useState([]);
    
    // UI State
    const [newTag, setNewTag] = useState('');
    const [selectedColor, setSelectedColor] = useState(COLORS[0]);
    const [showColorPicker, setShowColorPicker] = useState(false);
    const [saving, setSaving] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const debounceTimer = useRef(null);
    const isFirstLoad = useRef(true);

    const loadData = useCallback(async () => {
        try {
            const [noteRes, tagsRes] = await Promise.all([
                api.get(`/patient-notes/${patientUserId}`),
                api.get(`/patient-notes/${patientUserId}/tags`)
            ]);
            setNote(noteRes.data?.content || '');
            setIsPinned(noteRes.data?.isPinned || false);
            setTags(tagsRes.data || []);
        } catch (err) {
            setError('Failed to load patient notes');
        } finally {
            setLoading(false);
            isFirstLoad.current = false;
        }
    }, [patientUserId]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const saveNote = async (content, pinnedState) => {
        setSaving(true);
        try {
            await api.post(`/patient-notes/${patientUserId}`, {
                content,
                isPinned: pinnedState
            });
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to save note');
        } finally {
            setSaving(false);
        }
    };

    const handleNoteChange = (e) => {
        const val = e.target.value;
        if (val.length > 5000) return;
        setNote(val);
        
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        setSaving(true);
        debounceTimer.current = setTimeout(() => {
            saveNote(val, isPinned);
        }, 1000);
    };

    const togglePin = () => {
        const newPinned = !isPinned;
        setIsPinned(newPinned);
        saveNote(note, newPinned);
    };

    const handleAddTag = async () => {
        if (!newTag.trim()) return;
        if (newTag.length > 30) {
            setError('Tag exceeds 30 characters');
            return;
        }
        try {
            const res = await api.post(`/patient-notes/${patientUserId}/tags`, {
                tag: newTag.trim(),
                color: selectedColor
            });
            setTags(prev => [...prev, res.data]);
            setNewTag('');
            setShowColorPicker(false);
            setError('');
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to add tag');
        }
    };

    const handleRemoveTag = async (tagId) => {
        try {
            await api.delete(`/patient-notes/${patientUserId}/tags/${tagId}`);
            setTags(prev => prev.filter(t => t.id !== tagId));
        } catch (err) {
            setError('Failed to remove tag');
        }
    };

    return (
        <>
            <div 
                style={{ 
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, 
                    backgroundColor: 'rgba(0,0,0,0.4)', zIndex: 998,
                    backdropFilter: 'blur(2px)'
                }} 
                onClick={onClose}
            ></div>
            <div 
                style={{
                    position: 'fixed', top: 0, right: 0, bottom: 0, width: '420px',
                    backgroundColor: 'var(--bg-page)', boxShadow: '-4px 0 24px rgba(0,0,0,0.2)',
                    zIndex: 999, display: 'flex', flexDirection: 'column',
                    borderLeft: '1px solid var(--border)',
                    animation: 'slideInRight 0.2s ease-out forwards'
                }}
            >
                <style>{`
                    @keyframes slideInRight {
                        from { transform: translateX(100%); }
                        to { transform: translateX(0); }
                    }
                `}</style>
                
                {/* Header */}
                <div style={{ 
                    padding: '24px', borderBottom: '1px solid var(--border)',
                    display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between'
                }}>
                    <div>
                        <h2 style={{ margin: '0 0 4px 0', fontSize: '1.2rem', color: 'var(--text-primary)' }}>
                            {patientName}
                        </h2>
                        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                            {patientEmail}
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <button 
                            onClick={togglePin}
                            title={isPinned ? "Unpin note" : "Pin note"}
                            style={{
                                background: isPinned ? 'rgba(224,170,62,0.1)' : 'transparent',
                                border: 'none', padding: '8px', borderRadius: '8px',
                                color: isPinned ? '#E0AA3E' : 'var(--text-dim)', cursor: 'pointer',
                                transition: 'all 0.2s'
                            }}
                        >
                            <Pin size={18} fill={isPinned ? '#E0AA3E' : 'none'} />
                        </button>
                        <button 
                            onClick={onClose}
                            style={{
                                background: 'transparent', border: 'none', padding: '8px',
                                borderRadius: '8px', color: 'var(--text-dim)', cursor: 'pointer'
                            }}
                        >
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {error && (
                    <div style={{
                        margin: '16px 24px 0', padding: '10px 14px', backgroundColor: 'rgba(220,38,38,0.1)',
                        border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                        color: '#fca5a5', fontSize: '0.85rem', display: 'flex', justifyContent: 'space-between'
                    }}>
                        {error}
                        <button onClick={() => setError('')} style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button>
                    </div>
                )}

                <div style={{ padding: '24px', flex: 1, overflowY: 'auto' }}>
                    {loading ? (
                        <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem 0' }}>Loading notes...</div>
                    ) : (
                        <>
                            {/* Private Note Area */}
                            <div style={{ marginBottom: '32px' }}>
                                <label style={{ 
                                    display: 'block', fontSize: '0.8rem', fontWeight: '600', 
                                    color: 'var(--text-muted)', textTransform: 'uppercase', 
                                    letterSpacing: '0.5px', marginBottom: '8px' 
                                }}>
                                    Private Medical Note
                                </label>
                                <textarea
                                    value={note}
                                    onChange={handleNoteChange}
                                    placeholder="Write your private notes here. Auto-saves..."
                                    style={{
                                        width: '100%', height: '240px', padding: '14px',
                                        borderRadius: '12px', border: '1px solid var(--border)',
                                        backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)',
                                        fontSize: '0.95rem', lineHeight: '1.5', resize: 'vertical',
                                        outline: 'none', boxSizing: 'border-box',
                                        fontFamily: 'inherit'
                                    }}
                                    onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                    onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                                />
                                <div style={{ 
                                    display: 'flex', justifyContent: 'space-between', 
                                    alignItems: 'center', marginTop: '8px', fontSize: '0.8rem' 
                                }}>
                                    <span style={{ 
                                        color: saving ? 'var(--text-muted)' : '#22C55E',
                                        transition: 'color 0.3s'
                                    }}>
                                        {!isFirstLoad.current && (saving ? 'Saving...' : 'Saved ✓')}
                                    </span>
                                    <span style={{ color: note.length >= 5000 ? '#ef4444' : 'var(--text-dim)' }}>
                                        {note.length} / 5000
                                    </span>
                                </div>
                            </div>

                            {/* Tags Area */}
                            <div>
                                <label style={{ 
                                    display: 'block', fontSize: '0.8rem', fontWeight: '600', 
                                    color: 'var(--text-muted)', textTransform: 'uppercase', 
                                    letterSpacing: '0.5px', marginBottom: '12px' 
                                }}>
                                    Tags & Labels
                                </label>
                                
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
                                    {tags.map(t => (
                                        <div key={t.id} style={{
                                            display: 'inline-flex', alignItems: 'center', gap: '6px',
                                            padding: '4px 10px', borderRadius: '16px',
                                            backgroundColor: `${t.color}20`, // 20% opacity
                                            border: `1px solid ${t.color}40`,
                                            fontSize: '0.85rem', fontWeight: '500', color: t.color
                                        }}>
                                            {t.tag}
                                            <button 
                                                onClick={() => handleRemoveTag(t.id)}
                                                style={{ 
                                                    background: 'none', border: 'none', padding: 0,
                                                    display: 'flex', alignItems: 'center', color: t.color,
                                                    cursor: 'pointer', opacity: 0.7 
                                                }}
                                            ><X size={14} /></button>
                                        </div>
                                    ))}
                                    {tags.length === 0 && <span style={{ color: 'var(--text-dim)', fontSize: '0.85rem' }}>No tags yet</span>}
                                </div>

                                <div style={{ position: 'relative' }}>
                                    <div style={{ display: 'flex', gap: '8px' }}>
                                        <div style={{ position: 'relative', flex: 1 }}>
                                            <input 
                                                value={newTag}
                                                onChange={(e) => {
                                                    if(e.target.value.length <= 30) setNewTag(e.target.value);
                                                }}
                                                placeholder="Add a new tag..."
                                                onKeyDown={(e) => { if (e.key === 'Enter') handleAddTag(); }}
                                                style={{
                                                    width: '100%', padding: '10px 14px 10px 36px',
                                                    borderRadius: '8px', border: '1px solid var(--border)',
                                                    backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)',
                                                    fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box'
                                                }}
                                            />
                                            <button 
                                                onClick={() => setShowColorPicker(!showColorPicker)}
                                                style={{
                                                    position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)',
                                                    width: '16px', height: '16px', borderRadius: '50%',
                                                    backgroundColor: selectedColor, border: 'none', cursor: 'pointer'
                                                }}
                                            />
                                        </div>
                                        <button 
                                            onClick={handleAddTag}
                                            disabled={!newTag.trim()}
                                            style={{
                                                padding: '10px 14px', borderRadius: '8px', border: 'none',
                                                backgroundColor: newTag.trim() ? '#E0AA3E' : 'var(--bg-surface)',
                                                color: newTag.trim() ? '#000' : 'var(--text-dim)',
                                                fontWeight: '600', cursor: newTag.trim() ? 'pointer' : 'default',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center'
                                            }}
                                        >
                                            <Plus size={18} />
                                        </button>
                                    </div>
                                    
                                    {showColorPicker && (
                                        <div style={{
                                            position: 'absolute', top: '100%', left: 0, marginTop: '8px',
                                            backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)',
                                            borderRadius: '8px', padding: '12px', display: 'flex', gap: '8px',
                                            boxShadow: '0 4px 12px rgba(0,0,0,0.1)', zIndex: 10
                                        }}>
                                            {COLORS.map(c => (
                                                <button
                                                    key={c}
                                                    onClick={() => { setSelectedColor(c); setShowColorPicker(false); }}
                                                    style={{
                                                        width: '24px', height: '24px', borderRadius: '50%',
                                                        backgroundColor: c, border: selectedColor === c ? '2px solid #fff' : 'none',
                                                        boxShadow: selectedColor === c ? `0 0 0 2px ${c}` : 'none',
                                                        cursor: 'pointer'
                                                    }}
                                                />
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </>
    );
};

export default PatientNoteDrawer;
