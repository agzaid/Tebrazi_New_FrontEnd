import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
    FileText, Calendar, Stethoscope, ChevronRight, Download,
    Inbox, CheckCircle, Clock, ClipboardList, Pill, FlaskConical,
    Eye, Filter, AlertCircle, Search, X, Users, FilePlus, PenLine,
    Trash2, Edit3, ChevronDown, Briefcase, Archive, MessageSquare, Save
} from 'lucide-react';
import api from '../services/api';
import toast from '../utils/toast';
import LoadingSpinner from '../components/LoadingSpinner';
import ConfirmModal from '../components/ConfirmModal';

/**
 * VisitInboxPage — Patient-only
 * Shows visit summaries received from doctors in an inbox-style layout.
 * Features: PC1–PC5
 */
const VisitInboxPage = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [visits, setVisits] = useState([]);
    const [loading, setLoading] = useState(true);
    // Detect if current user is a physician
    const isPhysician = (() => {
        try { return JSON.parse(localStorage.getItem('user'))?.userType === 'PHYSICIAN'; }
        catch { return false; }
    })();
    const [error, setError] = useState('');
    const [filter, setFilter] = useState('all'); // all | recent | has-rx | unread | external
    // V3: Search
    const [searchQuery, setSearchQuery] = useState('');
    // V2: Doctor filter
    const [doctorFilter, setDoctorFilter] = useState(null);
    // V4: Family member filter
    const [memberFilter, setMemberFilter] = useState(null);
    // External visits
    const [externalVisits, setExternalVisits] = useState([]);
    // Expanded external visit details
    const [expandedExternal, setExpandedExternal] = useState(null);
    // Patient note editing
    const [editingNoteId, setEditingNoteId] = useState(null);
    const [noteText, setNoteText] = useState('');
    const [savingNote, setSavingNote] = useState(false);
    const [confirmModal, setConfirmModal] = useState({ isOpen: false, title: '', message: '', onConfirm: () => {} });

    // PC3: Read/Unread tracking via localStorage
    const [readSet, setReadSet] = useState(() => {
        try { return new Set(JSON.parse(localStorage.getItem('tebrazi_read_visits') || '[]')); }
        catch { return new Set(); }
    });
    const markAsRead = (visitId) => {
        setReadSet(prev => {
            const next = new Set(prev);
            next.add(visitId);
            localStorage.setItem('tebrazi_read_visits', JSON.stringify([...next]));
            return next;
        });
    };

    const fetchVisits = useCallback(async () => {
        try {
            const [visitsRes, externalRes] = await Promise.all([
                api.get('/visits'),
                api.get('/patients/external-visits').catch(() => ({ data: [] }))
            ]);
            const visitsData = visitsRes.data;
            setVisits(Array.isArray(visitsData) ? visitsData : (visitsData.data || []));
            const extData = externalRes.data;
            const extArray = Array.isArray(extData) ? extData : (extData?.data || []);
            const normalized = extArray.map(ev => ({
                ...ev,
                _isExternal: true,
                physician: { user: { displayName: ev.doctorName } },
                clinic: ev.clinicName ? { name: ev.clinicName } : null,
                status: 'COMPLETED',
                diagnosis: ev.diagnosis ? [ev.diagnosis] : [],
                _count: { prescriptions: (ev.medications && ev.medications.length) || 0, investigations: 0 },
            }));
            setExternalVisits(normalized);
        } catch (err) {
            const msg = err?.response?.data?.detail || err?.response?.data?.error || 'Failed to load visit summaries';
            setError(msg);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchVisits(); }, [fetchVisits]);

    // V1: Consume ?member= deep-link from Family page
    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const member = params.get('member');
        if (member) {
            setMemberFilter(member);
            window.history.replaceState({}, '', location.pathname);
        }
    }, [location.search]);

    // V3: Search filter
    const sq = searchQuery.toLowerCase().trim();

    // Merge clinical + external visits, sort by date
    const allVisits = [...visits, ...externalVisits].sort((a, b) => new Date(b.visitDate) - new Date(a.visitDate));

    const filteredVisits = allVisits.filter(v => {
        // V1/V4: Family member filter
        if (memberFilter && v.subprofile?.id !== memberFilter) return false;
        // V2: Doctor filter
        if (doctorFilter && (v.physician?.user?.displayName || v.doctorName) !== doctorFilter) return false;
        // V3: Search
        if (sq) {
            const complaint = (v.chiefComplaint || '').toLowerCase();
            const docName = (v.physician?.user?.displayName || v.doctorName || '').toLowerCase();
            const clinicName = (v.clinic?.name || v.clinicName || '').toLowerCase();
            const diagText = (Array.isArray(v.diagnosis) ? v.diagnosis.join(' ') : (v.diagnosis || '')).toLowerCase();
            const subName = (v.subprofile?.name || '').toLowerCase();
            if (!complaint.includes(sq) && !docName.includes(sq) && !clinicName.includes(sq) && !diagText.includes(sq) && !subName.includes(sq)) return false;
        }
        // Category filters
        if (filter === 'external') return v._isExternal;
        if (filter === 'recent') {
            const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
            return new Date(v.visitDate) >= weekAgo;
        }
        if (filter === 'has-rx') return v._count?.prescriptions > 0;
        if (filter === 'unread') return !v._isExternal && !readSet.has(v.id);
        if (filter === 'follow-up') return !!v.followUpDate;
        return true;
    });
    const unreadCount = visits.filter(v => !readSet.has(v.id)).length;
    const followUpCount = allVisits.filter(v => v.followUpDate).length;

    // V2: Unique doctors for filter (merge both sources)
    const uniqueDoctors = [...new Set(allVisits.map(v => v.physician?.user?.displayName || v.doctorName).filter(Boolean))];
    // V4: Unique family members for filter
    const uniqueMembers = [...new Map(allVisits.filter(v => v.subprofile).map(v => [v.subprofile.id, v.subprofile])).values()];

    const handleDownloadRx = async (e, visitId) => {
        e.stopPropagation();
        try {
            const res = await api.get(`/visits/${visitId}`);
            const visit = res.data;
            if (visit.prescriptions?.length > 0) {
                const rxId = visit.prescriptions[0].id;
                window.open(`/api/prescriptions/${rxId}/pdf`, '_blank');
            }
        } catch {
            // Silent fail
        }
    };

    // Delete external visit
    const handleDeleteExternal = async (e, evId) => {
        e.stopPropagation();
        setConfirmModal({
            isOpen: true,
            title: 'Delete Visit',
            message: 'Delete this self-logged visit? This cannot be undone.',
            onConfirm: async () => {
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                try {
                    await api.delete(`/patients/external-visits/${evId}`);
                    toast.success('Visit deleted');
                    fetchVisits();
                } catch {
                    toast.error('Failed to delete visit');
                }
            }
        });
    };

    if (loading) return <LoadingSpinner message="Loading your visit inbox..." />;

    return (
        <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ marginBottom: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                    <Inbox size={28} style={{ color: '#E0AA3E' }} />
                    <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0, flex: 1 }}>
                        Visit Inbox
                    </h1>
                    <button onClick={() => navigate('/connections')} style={{
                        display: 'flex', alignItems: 'center', gap: '6px',
                        padding: '8px 18px', borderRadius: '10px', border: 'none',
                        background: '#E0AA3E', color: '#000', fontSize: '0.85rem',
                        fontWeight: '700', cursor: 'pointer', transition: 'all 0.2s'
                    }}>
                        <FilePlus size={16} /> Log Visit
                    </button>
                </div>
                <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                    All visit records — from your doctors and self-logged
                </p>
            </div>

            {error && (
                <div style={{
                    padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                    color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem'
                }}>{error}</div>
            )}

            {/* Stats Bar */}
            <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: '12px', marginBottom: '20px'
            }}>
                {[
                    { label: 'Total Visits', value: allVisits.length, icon: FileText, color: '#3b82f6' },
                    { label: 'Unread', value: unreadCount, icon: Inbox, color: '#E0AA3E' },
                    { label: 'Self-Logged', value: externalVisits.length, icon: PenLine, color: '#8b5cf6' },
                    { label: 'With Prescriptions', value: allVisits.filter(v => v._count?.prescriptions > 0).length, icon: Pill, color: '#22c55e' },
                    { label: 'Pending Follow-ups', value: followUpCount, icon: Clock, color: '#f59e0b' },
                ].map((s, i) => (
                    <div key={i} style={{
                        display: 'flex', alignItems: 'center', gap: '10px',
                        padding: '12px 16px', borderRadius: '10px',
                        backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)'
                    }}>
                        <div style={{
                            width: '36px', height: '36px', borderRadius: '10px',
                            background: `${s.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                            <s.icon size={18} style={{ color: s.color }} />
                        </div>
                        <div>
                            <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)' }}>{s.value}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{s.label}</div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Filters */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
                {[
                    { key: 'all', label: 'All Visits' },
                    { key: 'unread', label: `Unread (${unreadCount})` },
                    { key: 'recent', label: 'This Week' },
                    { key: 'has-rx', label: 'With Prescriptions' },
                    { key: 'follow-up', label: `Follow-ups (${followUpCount})` },
                    { key: 'external', label: `Self-Logged (${externalVisits.length})` },
                ].map(f => (
                    <button key={f.key} onClick={() => setFilter(f.key)} style={{
                        padding: '6px 14px', borderRadius: '20px', border: 'none',
                        fontSize: '0.8rem', fontWeight: '600',
                        backgroundColor: filter === f.key ? 'rgba(224,170,62,0.12)' : 'var(--bg-surface)',
                        color: filter === f.key ? '#E0AA3E' : 'var(--text-muted)',
                        cursor: 'pointer'
                    }}>{f.label}</button>
                ))}
            </div>

            {/* V3: Search bar */}
            <div style={{ position: 'relative', marginBottom: '14px' }}>
                <Search size={16} color={searchQuery ? '#E0AA3E' : 'var(--text-muted)'} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search by complaint, diagnosis, doctor, clinic..." style={{ width: '100%', padding: '11px 40px 11px 42px', borderRadius: '10px', border: `1px solid ${searchQuery ? '#E0AA3E' : 'var(--border)'}`, backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }} />
                {searchQuery && <button onClick={() => setSearchQuery('')} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', padding: '2px' }}><X size={15} /></button>}
            </div>

            {/* V2: Doctor filter + V4: Family member filter */}
            {(uniqueDoctors.length > 1 || uniqueMembers.length > 0) && (
                <div style={{ display: 'flex', gap: '6px', marginBottom: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {uniqueDoctors.length > 1 && (
                        <>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 600, marginRight: 2 }}>Doctor:</span>
                            <button onClick={() => setDoctorFilter(null)} style={{ padding: '4px 12px', borderRadius: 12, border: doctorFilter === null ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', backgroundColor: doctorFilter === null ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)', color: doctorFilter === null ? '#E0AA3E' : 'var(--text-muted)' }}>All</button>
                            {uniqueDoctors.map(doc => (
                                <button key={doc} onClick={() => setDoctorFilter(doctorFilter === doc ? null : doc)} style={{ padding: '4px 12px', borderRadius: 12, border: doctorFilter === doc ? '1px solid rgba(59,130,246,0.3)' : '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', backgroundColor: doctorFilter === doc ? 'rgba(59,130,246,0.1)' : 'var(--bg-surface)', color: doctorFilter === doc ? '#3b82f6' : 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}><Stethoscope size={11} /> {doc}</button>
                            ))}
                        </>
                    )}
                    {uniqueMembers.length > 0 && (
                        <>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 600, marginLeft: uniqueDoctors.length > 1 ? 8 : 0, marginRight: 2 }}>Member:</span>
                            <button onClick={() => setMemberFilter(null)} style={{ padding: '4px 12px', borderRadius: 12, border: !memberFilter ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', backgroundColor: !memberFilter ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)', color: !memberFilter ? '#E0AA3E' : 'var(--text-muted)' }}>All</button>
                            {uniqueMembers.map(m => (
                                <button key={m.id} onClick={() => setMemberFilter(memberFilter === m.id ? null : m.id)} style={{ padding: '4px 12px', borderRadius: 12, border: memberFilter === m.id ? '1px solid rgba(168,85,247,0.3)' : '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', backgroundColor: memberFilter === m.id ? 'rgba(168,85,247,0.1)' : 'var(--bg-surface)', color: memberFilter === m.id ? '#a855f7' : 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}><Users size={11} /> {m.name}</button>
                            ))}
                        </>
                    )}
                </div>
            )}

            {/* Active filters summary */}
            {(doctorFilter || memberFilter || searchQuery) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    <Filter size={13} />
                    <span>Showing {filteredVisits.length} of {allVisits.length} visits</span>
                    <button onClick={() => { setDoctorFilter(null); setMemberFilter(null); setSearchQuery(''); setFilter('all'); }} style={{ padding: '3px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.72rem', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}><X size={11} /> Clear all</button>
                </div>
            )}

            {/* Empty State */}
            {filteredVisits.length === 0 && (
                <div style={{
                    textAlign: 'center', padding: '4rem 2rem',
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)'
                }}>
                    <Inbox size={48} color="var(--text-dim)" style={{ marginBottom: '16px' }} />
                    <h3 style={{ color: 'var(--text-primary)', margin: '0 0 8px 0' }}>
                        {filter === 'all' ? 'No visit summaries yet' : 'No matching visits'}
                    </h3>
                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>
                        Visit summaries from your doctors will appear here after each consultation
                    </p>
                </div>
            )}

            {/* Visit Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {filteredVisits.map(visit => {
                    const hasRx = visit._count?.prescriptions > 0;
                    const hasInv = visit._count?.investigations > 0;
                    const diagnosisArr = Array.isArray(visit.diagnosis) ? visit.diagnosis : [];

                    return (
                        <div
                            key={visit.id}
                            onClick={() => { if (!visit._isExternal) { markAsRead(visit.id); navigate(`/visits/${visit.id}`); } }}
                            style={{
                                backgroundColor: 'var(--bg-surface)',
                                border: readSet.has(visit.id) ? '1px solid var(--border)' : '1px solid rgba(224,170,62,0.3)',
                                borderRadius: '12px',
                                padding: '18px 20px',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                                position: 'relative',
                            }}
                            onMouseEnter={e => {
                                e.currentTarget.style.borderColor = '#E0AA3E44';
                                e.currentTarget.style.transform = 'translateY(-1px)';
                            }}
                            onMouseLeave={e => {
                                e.currentTarget.style.borderColor = 'var(--border)';
                                e.currentTarget.style.transform = 'none';
                            }}
                        >
                            {/* PC3: Unread dot indicator — only for clinical visits */}
                            {!visit._isExternal && !readSet.has(visit.id) && (
                                <div style={{
                                    position: 'absolute', top: '12px', left: '8px',
                                    width: '8px', height: '8px', borderRadius: '50%',
                                    backgroundColor: '#E0AA3E', boxShadow: '0 0 6px rgba(224,170,62,0.4)'
                                }} />
                            )}
                            {/* Top row: Doctor + Date + Status */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <div style={{
                                        width: '40px', height: '40px', borderRadius: '10px',
                                        background: 'rgba(224,170,62,0.12)',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        color: '#E0AA3E', fontWeight: 700, fontSize: '0.9rem'
                                    }}>
                                        {visit.physician?.user?.displayName?.charAt(0) || 'D'}
                                    </div>
                                    <div>
                                        <div style={{ fontSize: '0.95rem', fontWeight: readSet.has(visit.id) ? '500' : '700', color: 'var(--text-primary)' }}>
                                            {(visit.physician?.user?.displayName || visit.doctorName || 'Doctor')}
                                        </div>
                                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            <Stethoscope size={11} />
                                            {visit.physician?.specialty || visit.specialty || visit.clinic?.specialty || 'General'}
                                            {visit.clinic && <span> · {visit.clinic.name}</span>}
                                        </div>
                                    </div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <Calendar size={12} />
                                        {new Date(visit.visitDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                    </div>
                                    <div style={{
                                        marginTop: '4px', fontSize: '0.7rem', fontWeight: '600',
                                        padding: '2px 10px', borderRadius: '10px',
                                        backgroundColor: visit._isExternal
                                            ? 'rgba(139,92,246,0.12)'
                                            : visit.status === 'ARCHIVED'
                                                ? 'rgba(245,158,11,0.12)'
                                                : 'rgba(34,197,94,0.12)',
                                        color: visit._isExternal
                                            ? '#8b5cf6'
                                            : visit.status === 'ARCHIVED'
                                                ? '#f59e0b'
                                                : '#22c55e',
                                        display: 'inline-block'
                                    }}>
                                        {visit._isExternal ? (
                                            <><PenLine size={10} style={{ marginRight: '3px', verticalAlign: 'middle' }} />Self-Logged</>
                                        ) : visit.status === 'ARCHIVED' ? (
                                            <><Archive size={10} style={{ marginRight: '3px', verticalAlign: 'middle' }} />Archived by Doctor</>
                                        ) : (
                                            <><CheckCircle size={10} style={{ marginRight: '3px', verticalAlign: 'middle' }} />Completed</>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Chief Complaint */}
                            {visit.chiefComplaint && (
                                <div style={{
                                    fontSize: '0.9rem', fontWeight: '500', color: 'var(--text-primary)',
                                    marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px'
                                }}>
                                    <ClipboardList size={14} style={{ color: '#3b82f6', flexShrink: 0 }} />
                                    {visit.chiefComplaint}
                                </div>
                            )}

                            {/* Diagnosis Badges */}
                            {diagnosisArr.length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
                                    {diagnosisArr.slice(0, 3).map((d, i) => (
                                        <span key={i} style={{
                                            padding: '3px 10px', borderRadius: '12px',
                                            backgroundColor: 'rgba(245,158,11,0.1)', color: '#f59e0b',
                                            fontSize: '0.72rem', fontWeight: '600'
                                        }}>{d}</span>
                                    ))}
                                    {diagnosisArr.length > 3 && (
                                        <span style={{
                                            padding: '3px 10px', borderRadius: '12px',
                                            backgroundColor: 'var(--bg-page)', color: 'var(--text-muted)',
                                            fontSize: '0.72rem', fontWeight: '600'
                                        }}>+{diagnosisArr.length - 3} more</span>
                                    )}
                                </div>
                            )}

                            {/* M2.5: Follow-up badge */}
                            {visit.followUpDate && (() => {
                                const fuDate = new Date(visit.followUpDate);
                                const daysUntil = Math.ceil((fuDate - Date.now()) / 86400000);
                                const isOverdue = daysUntil < 0;
                                const fuColor = isOverdue ? '#ef4444' : daysUntil <= 7 ? '#f59e0b' : '#22c55e';
                                return (
                                    <div style={{
                                        display: 'flex', alignItems: 'center', gap: '8px',
                                        padding: '8px 12px', borderRadius: '8px', marginBottom: '8px',
                                        backgroundColor: isOverdue ? 'rgba(239,68,68,0.06)' : 'rgba(245,158,11,0.06)',
                                        border: `1px solid ${fuColor}20`
                                    }}>
                                        {isOverdue ? <AlertCircle size={14} style={{ color: fuColor, flexShrink: 0 }} /> : <Clock size={14} style={{ color: fuColor, flexShrink: 0 }} />}
                                        <span style={{ fontSize: '0.78rem', fontWeight: 600, color: fuColor }}>
                                            Follow-up: {fuDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                            {isOverdue ? ` (${Math.abs(daysUntil)}d overdue)` : daysUntil === 0 ? ' (Today!)' : daysUntil <= 7 ? ` (in ${daysUntil}d)` : ''}
                                        </span>
                                        {visit.followUpNotes && <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginLeft: 4 }}>· {visit.followUpNotes}</span>}
                                    </div>
                                );
                            })()}

                            {/* Footer: Tags + Actions */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    {hasRx && (
                                        <span style={{
                                            display: 'flex', alignItems: 'center', gap: '4px',
                                            padding: '3px 10px', borderRadius: '12px',
                                            backgroundColor: 'rgba(34,197,94,0.08)', color: '#22c55e',
                                            fontSize: '0.72rem', fontWeight: '600'
                                        }}>
                                            <Pill size={11} /> {visit._count.prescriptions} Rx
                                        </span>
                                    )}
                                    {hasInv && (
                                        <span style={{
                                            display: 'flex', alignItems: 'center', gap: '4px',
                                            padding: '3px 10px', borderRadius: '12px',
                                            backgroundColor: 'rgba(168,85,247,0.08)', color: '#a855f7',
                                            fontSize: '0.72rem', fontWeight: '600'
                                        }}>
                                            <FlaskConical size={11} /> {visit._count.investigations} Lab
                                        </span>
                                    )}
                                    {visit.subprofile && (
                                        <span style={{
                                            padding: '3px 10px', borderRadius: '12px',
                                            backgroundColor: 'rgba(224,170,62,0.08)', color: '#E0AA3E',
                                            fontSize: '0.72rem', fontWeight: '600'
                                        }}>
                                            {visit.subprofile.name}
                                        </span>
                                    )}
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    {/* Rx PDF — only for clinical visits */}
                                    {hasRx && !visit._isExternal && (
                                        <button
                                            onClick={(e) => handleDownloadRx(e, visit.id)}
                                            style={{
                                                display: 'flex', alignItems: 'center', gap: '4px',
                                                padding: '4px 10px', borderRadius: '6px',
                                                border: '1px solid var(--border)', background: 'none',
                                                color: 'var(--text-muted)', fontSize: '0.72rem',
                                                cursor: 'pointer', fontWeight: '500'
                                            }}
                                            title="Download Prescription PDF"
                                        >
                                            <Download size={12} /> Rx PDF
                                        </button>
                                    )}
                                    {/* View Details — clinical visits navigate, external expand inline */}
                                    {visit._isExternal ? (
                                        <>
                                            {!isPhysician && (
                                                <button onClick={(e) => handleDeleteExternal(e, visit.id)} style={{
                                                    display: 'flex', alignItems: 'center', gap: '4px',
                                                    padding: '4px 10px', borderRadius: '6px',
                                                    border: '1px solid rgba(239,68,68,0.2)', background: 'none',
                                                    color: '#ef4444', fontSize: '0.72rem',
                                                    cursor: 'pointer', fontWeight: '600', opacity: 0.7
                                                }}>
                                                    <Trash2 size={12} /> Remove
                                                </button>
                                            )}
                                            <button onClick={(e) => { e.stopPropagation(); setExpandedExternal(expandedExternal === visit.id ? null : visit.id); }} style={{
                                                display: 'flex', alignItems: 'center', gap: '4px',
                                                padding: '4px 10px', borderRadius: '6px',
                                                border: '1px solid rgba(224,170,62,0.3)', background: 'rgba(224,170,62,0.06)',
                                                color: '#E0AA3E', fontSize: '0.72rem',
                                                cursor: 'pointer', fontWeight: '600'
                                            }}>
                                                {expandedExternal === visit.id ? <ChevronDown size={12} /> : <Eye size={12} />}
                                                {expandedExternal === visit.id ? 'Collapse' : 'View Details'}
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            {!isPhysician && (
                                                <button onClick={(e) => {
                                                    e.stopPropagation();
                                                    setConfirmModal({
                                                        isOpen: true,
                                                        title: 'Remove Visit',
                                                        message: 'Remove this visit from your inbox? You won\'t see it anymore.',
                                                        onConfirm: async () => {
                                                            setConfirmModal(prev => ({ ...prev, isOpen: false }));
                                                            try {
                                                                await api.delete(`/visits/${visit.id}/patient-dismiss`);
                                                                toast.success('Visit removed from inbox');
                                                                fetchVisits();
                                                            } catch { toast.error('Failed to remove visit'); }
                                                        }
                                                    });
                                                }} style={{
                                                    display: 'flex', alignItems: 'center', gap: '4px',
                                                    padding: '4px 10px', borderRadius: '6px',
                                                    border: '1px solid rgba(239,68,68,0.2)', background: 'none',
                                                    color: '#ef4444', fontSize: '0.72rem',
                                                    cursor: 'pointer', fontWeight: '600', opacity: 0.7
                                                }}>
                                                    <Trash2 size={12} /> Remove
                                                </button>
                                            )}
                                            <button onClick={(e) => { e.stopPropagation(); markAsRead(visit.id); navigate(`/visits/${visit.id}`); }} style={{
                                                display: 'flex', alignItems: 'center', gap: '4px',
                                                padding: '4px 10px', borderRadius: '6px',
                                                border: '1px solid rgba(224,170,62,0.3)', background: 'rgba(224,170,62,0.06)',
                                                color: '#E0AA3E', fontSize: '0.72rem',
                                                cursor: 'pointer', fontWeight: '600'
                                            }}>
                                                <Eye size={12} /> View Details
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* Patient Note — persists even if physician archives */}
                            {!visit._isExternal && !isPhysician && (
                                <div style={{ marginTop: '8px' }}>
                                    {/* Existing note display */}
                                    {visit.patientFeedback && editingNoteId !== visit.id && (
                                        <div style={{
                                            padding: '10px 14px', borderRadius: '8px',
                                            backgroundColor: 'rgba(59,130,246,0.06)',
                                            border: '1px solid rgba(59,130,246,0.15)',
                                            marginBottom: '6px'
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                                                <MessageSquare size={12} style={{ color: '#3b82f6' }} />
                                                <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#3b82f6', textTransform: 'uppercase', letterSpacing: '0.05em' }}>My Note</span>
                                                <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginLeft: 'auto' }}>
                                                    {visit.patientFeedbackAt && new Date(visit.patientFeedbackAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                                </span>
                                            </div>
                                            <div style={{ fontSize: '0.82rem', color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>{visit.patientFeedback}</div>
                                            <button onClick={(e) => { e.stopPropagation(); setEditingNoteId(visit.id); setNoteText(visit.patientFeedback || ''); }} style={{
                                                marginTop: '6px', padding: '3px 10px', borderRadius: '6px',
                                                border: '1px solid var(--border)', background: 'none',
                                                color: 'var(--text-muted)', fontSize: '0.7rem', cursor: 'pointer', fontWeight: 600
                                            }}>
                                                <Edit3 size={10} style={{ marginRight: '4px', verticalAlign: 'middle' }} />Edit
                                            </button>
                                        </div>
                                    )}

                                    {/* Add/Edit note form */}
                                    {editingNoteId === visit.id ? (
                                        <div onClick={(e) => e.stopPropagation()} style={{
                                            padding: '12px', borderRadius: '8px',
                                            backgroundColor: 'rgba(59,130,246,0.04)',
                                            border: '1px solid rgba(59,130,246,0.2)'
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                                                <MessageSquare size={13} style={{ color: '#3b82f6' }} />
                                                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#3b82f6' }}>My Note</span>
                                                <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>— This note is yours and won’t be deleted</span>
                                            </div>
                                            <textarea
                                                value={noteText}
                                                onChange={(e) => setNoteText(e.target.value)}
                                                placeholder="Add your personal note about this visit…"
                                                rows={3}
                                                style={{
                                                    width: '100%', padding: '10px 12px', borderRadius: '8px',
                                                    border: '1px solid rgba(59,130,246,0.2)', backgroundColor: 'var(--bg-page)',
                                                    color: 'var(--text-primary)', fontSize: '0.85rem', resize: 'vertical',
                                                    outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit'
                                                }}
                                            />
                                            <div style={{ display: 'flex', gap: '8px', marginTop: '8px', justifyContent: 'flex-end' }}>
                                                <button onClick={() => { setEditingNoteId(null); setNoteText(''); }} style={{
                                                    padding: '5px 14px', borderRadius: '6px', border: '1px solid var(--border)',
                                                    background: 'none', color: 'var(--text-muted)', fontSize: '0.75rem',
                                                    cursor: 'pointer', fontWeight: 600
                                                }}>Cancel</button>
                                                <button
                                                    disabled={savingNote}
                                                    onClick={async () => {
                                                        setSavingNote(true);
                                                        try {
                                                            await api.patch(`/visits/${visit.id}/patient-note`, { note: noteText });
                                                            toast.success('Note saved');
                                                            setEditingNoteId(null);
                                                            fetchVisits();
                                                        } catch { toast.error('Failed to save note'); }
                                                        finally { setSavingNote(false); }
                                                    }}
                                                    style={{
                                                        padding: '5px 14px', borderRadius: '6px', border: 'none',
                                                        background: '#3b82f6', color: '#fff', fontSize: '0.75rem',
                                                        cursor: savingNote ? 'wait' : 'pointer', fontWeight: 600,
                                                        display: 'flex', alignItems: 'center', gap: '5px', opacity: savingNote ? 0.7 : 1
                                                    }}
                                                >
                                                    <Save size={12} />{savingNote ? 'Saving...' : 'Save Note'}
                                                </button>
                                            </div>
                                        </div>
                                    ) : !visit.patientFeedback && (
                                        <button onClick={(e) => { e.stopPropagation(); setEditingNoteId(visit.id); setNoteText(''); }} style={{
                                            display: 'flex', alignItems: 'center', gap: '5px',
                                            padding: '5px 12px', borderRadius: '6px',
                                            border: '1px dashed rgba(59,130,246,0.25)', background: 'none',
                                            color: '#3b82f6', fontSize: '0.72rem', cursor: 'pointer', fontWeight: 600, opacity: 0.8
                                        }}>
                                            <MessageSquare size={11} /> Add my note
                                        </button>
                                    )}
                                </div>
                            )}

                            {/* Expanded details for external visits */}
                            {visit._isExternal && expandedExternal === visit.id && (
                                <div style={{ marginTop: '12px', padding: '14px 16px', borderRadius: '10px', backgroundColor: 'rgba(0,0,0,0.15)', border: '1px solid var(--border)' }}>
                                    {/* Diagnosis */}
                                    {visit.diagnosis?.length > 0 && visit.diagnosis[0] && (
                                        <div style={{ marginBottom: '10px' }}>
                                            <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>Diagnosis</div>
                                            <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)' }}>{visit.diagnosis.join(', ')}</div>
                                        </div>
                                    )}
                                    {/* Notes */}
                                    {visit.notes && (
                                        <div style={{ marginBottom: '10px' }}>
                                            <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>Notes</div>
                                            <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>{visit.notes}</div>
                                        </div>
                                    )}
                                    {/* Medications */}
                                    {visit.medications && visit.medications.length > 0 && (
                                        <div style={{ marginBottom: '10px' }}>
                                            <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>Medications</div>
                                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                                {visit.medications.map((m, i) => (
                                                    <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 12px', borderRadius: 8, backgroundColor: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.15)', fontSize: '0.78rem', color: 'var(--text-primary)' }}>
                                                        <Pill size={11} color="#22c55e" />
                                                        <strong>{m.drugName}</strong>
                                                        {m.dosage && <span style={{ color: 'var(--text-muted)' }}>{m.dosage}</span>}
                                                        {m.frequency && <span style={{ color: 'var(--text-dim)' }}>· {m.frequency}</span>}
                                                        {m.duration && <span style={{ color: 'var(--text-dim)' }}>· {m.duration}</span>}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                    {/* Follow-up info */}
                                    {visit.followUpDate && (
                                        <div style={{ marginBottom: '10px' }}>
                                            <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>Follow-up</div>
                                            <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                                                {new Date(visit.followUpDate).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                                                {visit.followUpNotes && <span style={{ color: 'var(--text-muted)', marginLeft: 6 }}>— {visit.followUpNotes}</span>}
                                            </div>
                                        </div>
                                    )}
                                    {/* Edit / Delete actions */}
                                    <div style={{ display: 'flex', gap: 8, marginTop: 6, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                                        <button onClick={(e) => { e.stopPropagation(); navigate(`/visits?editId=${visit.id}`); }} style={{
                                            display: 'flex', alignItems: 'center', gap: 5, padding: '5px 14px', borderRadius: 7,
                                            border: '1px solid rgba(59,130,246,0.3)', background: 'rgba(59,130,246,0.06)',
                                            color: '#3b82f6', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer'
                                        }}>
                                            <Edit3 size={12} /> Edit Visit
                                        </button>
                                        <button onClick={(e) => handleDeleteExternal(e, visit.id)} style={{
                                            display: 'flex', alignItems: 'center', gap: 5, padding: '5px 14px', borderRadius: 7,
                                            border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.06)',
                                            color: '#ef4444', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer'
                                        }}>
                                            <Trash2 size={12} /> Delete
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
            <ConfirmModal
                isOpen={confirmModal.isOpen}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmLabel="Delete"
                onConfirm={confirmModal.onConfirm}
                onCancel={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
            />
        </div>
    );
};

export default VisitInboxPage;
