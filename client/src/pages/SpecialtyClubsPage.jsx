import React, { useState, useEffect, useCallback } from 'react';
import { Users, Plus, X, Shield, LogOut, LogIn, Stethoscope } from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';

const SPECIALTIES = [
    'Cardiology', 'Dermatology', 'Endocrinology', 'Gastroenterology',
    'Internal Medicine', 'Neurology', 'Obstetrics & Gynecology', 'Oncology',
    'Ophthalmology', 'Orthopedics', 'Pediatrics', 'Psychiatry',
    'Pulmonology', 'Radiology', 'Surgery', 'Urology', 'Other'
];

const SPEC_COLORS = {
    Cardiology: '#ef4444', Dermatology: '#ec4899', Endocrinology: '#f59e0b',
    Gastroenterology: '#22c55e', 'Internal Medicine': '#3b82f6', Neurology: '#8b5cf6',
    'Obstetrics & Gynecology': '#f472b6', Oncology: '#64748b', Ophthalmology: '#06b6d4',
    Orthopedics: '#84cc16', Pediatrics: '#f97316', Psychiatry: '#a855f7',
    Pulmonology: '#14b8a6', Radiology: '#6366f1', Surgery: '#dc2626', Urology: '#0ea5e9'
};

const SpecialtyClubsPage = () => {
    const [clubs, setClubs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [showCreate, setShowCreate] = useState(false);
    const [form, setForm] = useState({ name: '', specialty: 'Cardiology', description: '' });

    const fetchClubs = useCallback(async () => {
        try {
            const res = await api.get('/clubs');
            setClubs(res.data || []);
        } catch { setError('Failed to load clubs'); }
        finally { setLoading(false); }
    }, []);

    useEffect(() => { fetchClubs(); }, [fetchClubs]);

    const handleCreate = async () => {
        if (!form.name) { setError('Club name is required'); return; }
        try {
            await api.post('/clubs', form);
            setShowCreate(false);
            setForm({ name: '', specialty: 'Cardiology', description: '' });
            fetchClubs();
        } catch (err) { setError(err.response?.data?.error || 'Failed to create'); }
    };

    const handleJoin = async (id) => {
        try { await api.post(`/clubs/${id}/join`); fetchClubs(); }
        catch (err) { setError(err.response?.data?.error || 'Failed'); }
    };

    const handleLeave = async (id) => {
        try { await api.delete(`/clubs/${id}/leave`); fetchClubs(); }
        catch { setError('Failed to leave'); }
    };

    if (loading) return <LoadingSpinner message="Loading clubs..." />;

    return (
        <div style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <Stethoscope size={24} color="#E0AA3E" /> Specialty Clubs
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        Join physician communities organized by medical specialty
                    </p>
                </div>
                <button onClick={() => setShowCreate(!showCreate)} style={{
                    display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 20px',
                    borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000',
                    fontSize: '0.88rem', fontWeight: '600', cursor: 'pointer'
                }}><Plus size={18} /> Create Club</button>
            </div>

            {error && (
                <div style={{ padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px', color: '#fca5a5', marginBottom: '16px', fontSize: '0.88rem' }}>
                    {error}<button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button>
                </div>
            )}

            {/* Create Form */}
            {showCreate && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '20px', marginBottom: '20px' }}>
                    <h3 style={{ margin: '0 0 12px', fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)' }}>Create New Club</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '12px' }}>
                        <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                            placeholder="Club name *" style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }} />
                        <select value={form.specialty} onChange={e => setForm(p => ({ ...p, specialty: e.target.value }))}
                            style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', appearance: 'auto', boxSizing: 'border-box' }}>
                            {SPECIALTIES.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <textarea value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                            placeholder="Description (optional)" rows={3}
                            style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box' }} />
                    </div>
                    <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                        <button onClick={() => setShowCreate(false)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                        <button onClick={handleCreate} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer' }}>Create</button>
                    </div>
                </div>
            )}

            {/* Empty State */}
            {clubs.length === 0 && (
                <div style={{ textAlign: 'center', padding: '4rem 2rem', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
                    <Users size={48} color="var(--text-dim)" style={{ marginBottom: '16px' }} />
                    <h3 style={{ color: 'var(--text-primary)', margin: '0 0 8px' }}>No clubs yet</h3>
                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>Be the first to create a specialty club for your peers</p>
                </div>
            )}

            {/* Club Cards Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '14px' }}>
                {clubs.map(club => {
                    const color = SPEC_COLORS[club.specialty] || '#E0AA3E';
                    return (
                        <div key={club.id} style={{
                            backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                            border: '1px solid var(--border)', padding: '20px',
                            borderTop: `3px solid ${color}`, transition: 'border-color 150ms ease'
                        }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                                <div>
                                    <h3 style={{ margin: '0 0 4px', fontSize: '1.05rem', fontWeight: '700', color: 'var(--text-primary)' }}>{club.name}</h3>
                                    <span style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: '700', backgroundColor: `${color}15`, color, textTransform: 'uppercase' }}>{club.specialty}</span>
                                </div>
                                {club.myRole === 'ADMIN' && (
                                    <span style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: '0.65rem', fontWeight: '600', color: '#E0AA3E' }}>
                                        <Shield size={12} /> Admin
                                    </span>
                                )}
                            </div>
                            {club.description && <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '8px 0 12px', lineHeight: 1.5 }}>{club.description}</p>}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px' }}>
                                <span style={{ fontSize: '0.78rem', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                    <Users size={14} /> {club.memberCount} member{club.memberCount !== 1 ? 's' : ''}
                                </span>
                                {club.isMember ? (
                                    <button onClick={() => handleLeave(club.id)} style={{
                                        display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 14px',
                                        borderRadius: '6px', border: '1px solid var(--border)', background: 'none',
                                        color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer'
                                    }}><LogOut size={13} /> Leave</button>
                                ) : (
                                    <button onClick={() => handleJoin(club.id)} style={{
                                        display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 14px',
                                        borderRadius: '6px', border: 'none', backgroundColor: '#E0AA3E',
                                        color: '#000', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer'
                                    }}><LogIn size={13} /> Join</button>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default SpecialtyClubsPage;
