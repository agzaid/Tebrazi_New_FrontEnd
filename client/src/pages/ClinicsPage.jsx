import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Building2, Plus, Users, Calendar, MapPin,
    ChevronRight, Stethoscope, Activity, BarChart3,
    MessageSquare, Clock, X, Trash2, UserMinus
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';

const ClinicsPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [clinics, setClinics] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [hoveredId, setHoveredId] = useState(null);
    const [showStaffModal, setShowStaffModal] = useState(false);
    const [staffList, setStaffList] = useState([]);
    const [staffLoading, setStaffLoading] = useState(false);
    const [confirmRemove, setConfirmRemove] = useState(null);
    const [confirmDeleteClinic, setConfirmDeleteClinic] = useState(null);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => { fetchClinics(); }, []);

    const fetchClinics = async () => {
        try {
            const response = await api.get('/clinics');
            setClinics(response.data);
        } catch (err) {
            setError('Failed to load clinics');
        } finally {
            setLoading(false);
        }
    };

    // A3: Computed stats from loaded clinics
    const stats = {
        total: clinics.length,
        staff: clinics.reduce((sum, c) => sum + (c._count?.staffMembers || 0), 0),
        visits: clinics.reduce((sum, c) => sum + (c._count?.visits || 0), 0),
    };

    // Fetch all staff across clinics
    const loadAllStaff = async () => {
        setShowStaffModal(true);
        setStaffLoading(true);
        try {
            const details = await Promise.all(
                clinics.map(c => api.get(`/clinics/${c.id}`).catch(() => ({ data: null })))
            );
            const allStaff = [];
            details.forEach((res, i) => {
                if (!res.data?.staffMembers) return;
                res.data.staffMembers.forEach(s => {
                    allStaff.push({
                        ...s,
                        clinicName: clinics[i].name,
                        clinicId: clinics[i].id
                    });
                });
            });
            setStaffList(allStaff);
        } catch { setStaffList([]); }
        finally { setStaffLoading(false); }
    };

    // Remove staff member
    const handleRemoveStaff = async (clinicId, staffId) => {
        try {
            await api.delete(`/clinics/${clinicId}/staff/${staffId}`);
            setStaffList(prev => prev.filter(s => s.id !== staffId));
            setConfirmRemove(null);
            fetchClinics(); // refresh counts
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to remove staff');
        }
    };

    // Delete a clinic
    const handleDeleteClinic = async (clinicId) => {
        setDeleting(true);
        try {
            await api.delete(`/clinics/${clinicId}`);
            setConfirmDeleteClinic(null);
            fetchClinics();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to delete clinic');
        } finally {
            setDeleting(false);
        }
    };

    if (loading) return <LoadingSpinner message="Loading clinics..." />;

    return (
        <div style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px 0' }}>
                        {t('clinics.title', 'My Clinics')}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        {t('clinics.subtitle', 'Manage your clinics and staff')}
                    </p>
                </div>
                <button
                    onClick={() => navigate('/clinics/new')}
                    style={{
                        display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px',
                        borderRadius: '10px', border: 'none', backgroundColor: '#E0AA3E',
                        color: '#000', fontSize: '0.9rem', fontWeight: '600', cursor: 'pointer',
                    }}
                    onMouseEnter={e => e.currentTarget.style.backgroundColor = '#F5C451'}
                    onMouseLeave={e => e.currentTarget.style.backgroundColor = '#E0AA3E'}
                >
                    <Plus size={18} /> {t('clinics.createNew', 'New Clinic')}
                </button>
            </div>

            {/* A3: Stats Bar */}
            {clinics.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 24 }}>
                    {[
                        { label: 'Total Clinics', value: stats.total, color: '#E0AA3E', icon: Building2 },
                        { label: 'Total Staff', value: stats.staff, color: '#3b82f6', icon: Users, onClick: () => loadAllStaff() },
                        { label: 'Total Visits', value: stats.visits, color: '#22c55e', icon: Calendar },
                    ].map(s => (
                        <div key={s.label} onClick={s.onClick} style={{
                            backgroundColor: 'var(--bg-surface)', borderRadius: 12,
                            border: `1px solid ${s.color}20`, padding: '14px 18px',
                            display: 'flex', alignItems: 'center', gap: 14,
                            cursor: s.onClick ? 'pointer' : 'default',
                            transition: 'border-color 150ms, transform 100ms',
                        }}
                            onMouseEnter={e => { if (s.onClick) { e.currentTarget.style.borderColor = `${s.color}50`; e.currentTarget.style.transform = 'translateY(-1px)'; } }}
                            onMouseLeave={e => { e.currentTarget.style.borderColor = `${s.color}20`; e.currentTarget.style.transform = 'translateY(0)'; }}
                        >
                            <div style={{ width: 40, height: 40, borderRadius: 10, background: `${s.color}12`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                <s.icon size={18} color={s.color} />
                            </div>
                            <div>
                                <div style={{ fontSize: '1.5rem', fontWeight: '800', color: s.color, lineHeight: 1 }}>{s.value}</div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, marginTop: 2, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{s.label}</div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Error */}
            {error && (
                <div style={{ padding: '12px 16px', backgroundColor: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px', color: '#fca5a5', marginBottom: '1rem' }}>
                    {error}
                </div>
            )}

            {/* Empty State */}
            {clinics.length === 0 && !error && (
                <div style={{ textAlign: 'center', padding: '4rem 2rem', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
                    <Building2 size={48} color="var(--text-dim)" style={{ marginBottom: '16px' }} />
                    <h3 style={{ color: 'var(--text-primary)', margin: '0 0 8px 0' }}>
                        {t('clinics.noClinicYet', 'No clinics yet')}
                    </h3>
                    <p style={{ color: 'var(--text-muted)', margin: '0 0 24px 0' }}>
                        {t('clinics.createFirstClinic', 'Create your first clinic to start accepting patients')}
                    </p>
                    <button
                        onClick={() => navigate('/clinics/new')}
                        style={{ padding: '12px 24px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontSize: '0.95rem', fontWeight: '600', cursor: 'pointer' }}
                    >
                        <Plus size={18} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                        {t('clinics.createNew', 'New Clinic')}
                    </button>
                </div>
            )}

            {/* Clinic Cards */}
            <div style={{ display: 'grid', gap: '12px' }}>
                {clinics.map(clinic => (
                    <div
                        key={clinic.id}
                        onClick={() => navigate(`/clinics/${clinic.id}`)}
                        onMouseEnter={() => setHoveredId(clinic.id)}
                        onMouseLeave={() => setHoveredId(null)}
                        style={{
                            padding: '20px 24px', backgroundColor: 'var(--bg-surface)',
                            borderRadius: '12px',
                            border: hoveredId === clinic.id ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)',
                            cursor: 'pointer',
                            transition: 'border-color 150ms ease, transform 100ms ease, box-shadow 150ms ease',
                            transform: hoveredId === clinic.id ? 'translateY(-2px)' : 'translateY(0)',
                            boxShadow: hoveredId === clinic.id ? '0 4px 20px rgba(224,170,62,0.06)' : 'none',
                            display: 'flex', alignItems: 'center', gap: '20px', position: 'relative', overflow: 'hidden'
                        }}
                    >
                        {/* Gold left accent on hover */}
                        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: '#E0AA3E', opacity: hoveredId === clinic.id ? 1 : 0, transition: 'opacity 150ms ease', borderRadius: '3px 0 0 3px' }} />

                        {/* Clinic Icon */}
                        <div style={{ width: '52px', height: '52px', borderRadius: '12px', background: 'linear-gradient(135deg, rgba(224,170,62,0.12), rgba(224,170,62,0.04))', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <Stethoscope size={24} color="#E0AA3E" />
                        </div>

                        {/* Clinic Info */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                                    {clinic.name}
                                </h3>
                                {clinic.staffRole && (
                                    <span style={{ fontSize: '0.62rem', padding: '2px 7px', borderRadius: 6, backgroundColor: 'rgba(59,130,246,0.1)', color: '#3b82f6', fontWeight: 700, textTransform: 'capitalize' }}>{clinic.staffRole}</span>
                                )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '0.8rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                                {clinic.specialty && (
                                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <Activity size={13} /> {clinic.specialty}
                                    </span>
                                )}
                                {clinic.city && (
                                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <MapPin size={13} /> {clinic.city}{clinic.country ? `, ${clinic.country}` : ''}
                                    </span>
                                )}
                                {clinic._count && (
                                    <>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            <Users size={13} /> {clinic._count.staffMembers} staff
                                        </span>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            <Calendar size={13} /> {clinic._count.visits} visits
                                        </span>
                                    </>
                                )}
                                {clinic.workingHours && (
                                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <Clock size={13} /> {typeof clinic.workingHours === 'string' ? clinic.workingHours : Object.entries(clinic.workingHours).filter(([,v]) => v).map(([d]) => d.charAt(0).toUpperCase() + d.slice(1,3)).join(', ') || 'Set'}
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* C3: Quick Actions — visible on hover */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, opacity: hoveredId === clinic.id || confirmDeleteClinic === clinic.id ? 1 : 0, transition: 'opacity 150ms ease' }} onClick={e => e.stopPropagation()}>
                            {confirmDeleteClinic === clinic.id ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <span style={{ fontSize: '0.72rem', color: '#fca5a5', fontWeight: 600, whiteSpace: 'nowrap' }}>Delete?</span>
                                    <button onClick={() => handleDeleteClinic(clinic.id)} disabled={deleting} style={{
                                        padding: '5px 12px', borderRadius: 6, border: 'none',
                                        backgroundColor: '#ef4444', color: '#fff', fontSize: '0.72rem',
                                        fontWeight: 700, cursor: deleting ? 'wait' : 'pointer', opacity: deleting ? 0.6 : 1
                                    }}>{deleting ? '...' : 'Yes'}</button>
                                    <button onClick={() => setConfirmDeleteClinic(null)} style={{
                                        padding: '5px 10px', borderRadius: 6, border: '1px solid var(--border)',
                                        background: 'none', color: 'var(--text-muted)', fontSize: '0.72rem', cursor: 'pointer'
                                    }}>No</button>
                                </div>
                            ) : (
                                <>
                                    <button onClick={() => navigate('/appointments')} title="Schedule" style={{ width: 34, height: 34, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-page)', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                        onMouseEnter={e => { e.currentTarget.style.borderColor = '#E0AA3E'; e.currentTarget.style.color = '#E0AA3E'; }}
                                        onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-muted)'; }}>
                                        <Calendar size={15} />
                                    </button>
                                    <button onClick={() => navigate('/clinic-analytics')} title="Analytics" style={{ width: 34, height: 34, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-page)', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                        onMouseEnter={e => { e.currentTarget.style.borderColor = '#3b82f6'; e.currentTarget.style.color = '#3b82f6'; }}
                                        onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-muted)'; }}>
                                        <BarChart3 size={15} />
                                    </button>
                                    <button onClick={() => navigate('/messages')} title="Messages" style={{ width: 34, height: 34, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-page)', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                        onMouseEnter={e => { e.currentTarget.style.borderColor = '#22c55e'; e.currentTarget.style.color = '#22c55e'; }}
                                        onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-muted)'; }}>
                                        <MessageSquare size={15} />
                                    </button>
                                    <button onClick={() => setConfirmDeleteClinic(clinic.id)} title="Delete Clinic" style={{ width: 34, height: 34, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-page)', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                        onMouseEnter={e => { e.currentTarget.style.borderColor = '#ef4444'; e.currentTarget.style.color = '#ef4444'; }}
                                        onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-muted)'; }}>
                                        <Trash2 size={15} />
                                    </button>
                                </>
                            )}
                        </div>

                        <ChevronRight size={18} color="var(--text-dim)" style={{ flexShrink: 0 }} />
                    </div>
                ))}
            </div>

            {/* ===== Staff Modal ===== */}
            {showStaffModal && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div onClick={() => { setShowStaffModal(false); setConfirmRemove(null); }} style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} />
                    <div style={{ position: 'relative', width: '90%', maxWidth: '520px', maxHeight: '80vh', backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border)', boxShadow: '0 24px 60px rgba(0,0,0,0.4)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                        {/* Header */}
                        <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ width: 34, height: 34, borderRadius: 9, background: 'rgba(59,130,246,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <Users size={16} color="#3b82f6" />
                                </div>
                                <div>
                                    <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>All Staff Members</div>
                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>{staffList.length} member{staffList.length !== 1 ? 's' : ''} across {clinics.filter(c => (c._count?.staffMembers || 0) > 0).length} clinic{clinics.filter(c => (c._count?.staffMembers || 0) > 0).length !== 1 ? 's' : ''}</div>
                                </div>
                            </div>
                            <button onClick={() => { setShowStaffModal(false); setConfirmRemove(null); }} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 4 }}><X size={18} /></button>
                        </div>

                        {/* Staff List */}
                        <div style={{ padding: '12px 16px', overflowY: 'auto', flex: 1 }}>
                            {staffLoading ? (
                                <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-dim)', fontSize: '0.85rem' }}>Loading staff...</div>
                            ) : staffList.length === 0 ? (
                                <div style={{ textAlign: 'center', padding: '2rem' }}>
                                    <Users size={36} color="var(--text-dim)" style={{ marginBottom: 10 }} />
                                    <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No staff members yet</div>
                                    <div style={{ color: 'var(--text-dim)', fontSize: '0.78rem', marginTop: 4 }}>Invite staff from a clinic's detail page</div>
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    {staffList.map(s => (
                                        <div key={s.id} style={{
                                            display: 'flex', alignItems: 'center', gap: 12,
                                            padding: '12px 14px', borderRadius: 10,
                                            backgroundColor: confirmRemove === s.id ? 'rgba(239,68,68,0.04)' : 'var(--bg-page)',
                                            border: confirmRemove === s.id ? '1px solid rgba(239,68,68,0.2)' : '1px solid var(--border)',
                                            transition: 'all 150ms'
                                        }}>
                                            <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(135deg, rgba(59,130,246,0.12), rgba(59,130,246,0.04))', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: '0.82rem', fontWeight: 700, color: '#3b82f6' }}>
                                                {(s.user?.displayName || s.user?.email || '?').charAt(0).toUpperCase()}
                                            </div>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {s.user?.displayName || s.user?.email || 'Staff'}
                                                </div>
                                                <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', display: 'flex', gap: 8, marginTop: 2 }}>
                                                    <span style={{ textTransform: 'capitalize', color: '#3b82f6', fontWeight: 600 }}>{(s.role || '').toLowerCase()}</span>
                                                    <span>·</span>
                                                    <span>{s.clinicName}</span>
                                                    {s.user?.email && <><span>·</span><span>{s.user.email}</span></>}
                                                </div>
                                            </div>
                                            {confirmRemove === s.id ? (
                                                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                                                    <button onClick={() => handleRemoveStaff(s.clinicId, s.id)} style={{ padding: '5px 12px', borderRadius: 6, border: 'none', backgroundColor: '#ef4444', color: '#fff', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}>Remove</button>
                                                    <button onClick={() => setConfirmRemove(null)} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.72rem', cursor: 'pointer' }}>Cancel</button>
                                                </div>
                                            ) : (
                                                <button onClick={() => setConfirmRemove(s.id)} title="Remove staff" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', padding: 4, borderRadius: 6, transition: 'color 100ms' }}
                                                    onMouseEnter={e => e.currentTarget.style.color = '#ef4444'}
                                                    onMouseLeave={e => e.currentTarget.style.color = 'var(--text-dim)'}>
                                                    <UserMinus size={15} />
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ClinicsPage;
