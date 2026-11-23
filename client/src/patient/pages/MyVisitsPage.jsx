import { OWN_APPT_MARK } from '../ownAppointment';
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    FileText, Calendar, Stethoscope, Download, Inbox, CheckCircle, Clock,
    ClipboardList, Pill, FlaskConical, Eye, Filter, AlertCircle, Search, X,
    Users, PenLine, Trash2, Edit3, ChevronDown, Archive, MessageSquare, Save,
} from 'lucide-react';
import patientApi from '../patientApi';
import toast from '../../utils/toast';
import LoadingSpinner from '../../components/LoadingSpinner';
import ConfirmModal from '../../components/ConfirmModal';

const READ_KEY = 'tebrazi_read_visits';

/**
 * MyVisitsPage — the patient's visit inbox.
 *
 * Merges clinical visits written by doctors (`/visits`) with visits the patient
 * logged themselves (`/external-visits`), and lets them attach a private note
 * or drop a visit from the inbox.
 */
const MyVisitsPage = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { t } = useTranslation();

    const [visits, setVisits] = useState([]);
    const [externalVisits, setExternalVisits] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [filter, setFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [doctorFilter, setDoctorFilter] = useState(null);
    const [memberFilter, setMemberFilter] = useState(null);
    const [expandedExternal, setExpandedExternal] = useState(null);

    const [editingNoteId, setEditingNoteId] = useState(null);
    const [noteText, setNoteText] = useState('');
    const [savingNote, setSavingNote] = useState(false);
    const [downloadingRx, setDownloadingRx] = useState(null);
    const [confirmModal, setConfirmModal] = useState({ isOpen: false, title: '', message: '', onConfirm: () => { } });

    const [readSet, setReadSet] = useState(() => {
        try { return new Set(JSON.parse(localStorage.getItem(READ_KEY) || '[]')); }
        catch { return new Set(); }
    });

    const markAsRead = (visitId) => {
        setReadSet(prev => {
            const next = new Set(prev);
            next.add(visitId);
            localStorage.setItem(READ_KEY, JSON.stringify([...next]));
            return next;
        });
    };

    const fetchVisits = useCallback(async () => {
        try {
            const [visitsRes, externalRes] = await Promise.all([
                patientApi.get('/visits'),
                patientApi.get('/external-visits').catch(() => ({ data: [] })),
            ]);
            setVisits(Array.isArray(visitsRes.data) ? visitsRes.data : []);
            const ext = Array.isArray(externalRes.data) ? externalRes.data : [];
            setExternalVisits(ext.filter(ev => ev.followUpNotes !== OWN_APPT_MARK).map(ev => ({
                ...ev,
                _isExternal: true,
                physician: { user: { displayName: ev.doctorName } },
                clinic: ev.clinicName ? { name: ev.clinicName } : null,
                status: 'COMPLETED',
                diagnosis: ev.diagnosis ? [ev.diagnosis] : [],
                _count: { prescriptions: ev.medications?.length || 0, investigations: 0 },
            })));
            setError('');
        } catch (err) {
            setError(err?.response?.data?.detail || err?.response?.data?.error || t('visits.loadFailed', 'Failed to load your visits'));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => { fetchVisits(); }, [fetchVisits]);

    // Deep link from Family Hub: /visit-inbox?member=<name>
    useEffect(() => {
        const member = new URLSearchParams(location.search).get('member');
        if (member) {
            setMemberFilter(member);
            window.history.replaceState({}, '', location.pathname);
        }
    }, [location.search, location.pathname]);

    const handleDownloadRx = async (e, visitId) => {
        e.stopPropagation();
        setDownloadingRx(visitId);
        try {
            const res = await patientApi.get(`/visits/${visitId}`);
            const rxId = res.data?.prescriptions?.[0]?.id;
            if (!rxId) { toast.error(t('visits.noRx', 'No prescription on this visit')); return; }
            const pdfRes = await patientApi.get(`/prescriptions/${rxId}/pdf`, { responseType: 'text' });
            const win = window.open('', '_blank');
            if (win) {
                win.document.write(pdfRes.data);
                win.document.close();
            } else {
                const blob = new Blob([pdfRes.data], { type: 'text/html' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `prescription-${rxId}.html`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
        } catch (err) {
            toast.error(err.response?.data?.error || t('visits.rxFailed', 'Failed to open the prescription'));
        } finally {
            setDownloadingRx(null);
        }
    };

    const handleDeleteExternal = (e, evId) => {
        e.stopPropagation();
        setConfirmModal({
            isOpen: true,
            title: t('visits.deleteTitle', 'Delete Visit'),
            message: t('visits.deleteMsg', 'Delete this self-logged visit? This cannot be undone.'),
            onConfirm: async () => {
                setConfirmModal(p => ({ ...p, isOpen: false }));
                try {
                    await patientApi.delete(`/external-visits/${evId}`);
                    toast.success(t('visits.deleted', 'Visit deleted'));
                    fetchVisits();
                } catch (err) {
                    toast.error(err.response?.data?.error || t('visits.deleteFailed', 'Failed to delete visit'));
                }
            },
        });
    };

    const handleDismiss = (e, visitId) => {
        e.stopPropagation();
        setConfirmModal({
            isOpen: true,
            title: t('visits.removeTitle', 'Remove Visit'),
            message: t('visits.removeMsg', "Remove this visit from your inbox? You won't see it anymore."),
            onConfirm: async () => {
                setConfirmModal(p => ({ ...p, isOpen: false }));
                try {
                    await patientApi.delete(`/visits/${visitId}/dismiss`);
                    toast.success(t('visits.removed', 'Visit removed from inbox'));
                    fetchVisits();
                } catch (err) {
                    toast.error(err.response?.data?.error || t('visits.removeFailed', 'Failed to remove visit'));
                }
            },
        });
    };

    const handleSaveNote = async (visitId) => {
        setSavingNote(true);
        try {
            await patientApi.patch(`/visits/${visitId}/note`, { note: noteText });
            toast.success(t('visits.noteSaved', 'Note saved'));
            setEditingNoteId(null);
            setNoteText('');
            fetchVisits();
        } catch (err) {
            toast.error(err.response?.data?.error || t('visits.noteFailed', 'Failed to save note'));
        } finally {
            setSavingNote(false);
        }
    };

    // ── Derived ──────────────────────────────────────────────────────────────
    const sq = searchQuery.toLowerCase().trim();
    const allVisits = [...visits, ...externalVisits].sort((a, b) => new Date(b.visitDate) - new Date(a.visitDate));

    const filteredVisits = allVisits.filter(v => {
        if (memberFilter && v.subprofile?.id !== memberFilter && v.subprofile?.name !== memberFilter) return false;
        if (doctorFilter && (v.physician?.user?.displayName || v.doctorName) !== doctorFilter) return false;
        if (sq) {
            const haystack = [
                v.chiefComplaint, v.physician?.user?.displayName, v.doctorName,
                v.clinic?.name, v.clinicName, v.subprofile?.name,
                Array.isArray(v.diagnosis) ? v.diagnosis.join(' ') : v.diagnosis,
            ].map(x => (x || '').toLowerCase());
            if (!haystack.some(h => h.includes(sq))) return false;
        }
        if (filter === 'external') return !!v._isExternal;
        if (filter === 'recent') return new Date(v.visitDate) >= new Date(Date.now() - 7 * 86400000);
        if (filter === 'has-rx') return (v._count?.prescriptions || 0) > 0;
        if (filter === 'unread') return !v._isExternal && !readSet.has(v.id);
        if (filter === 'follow-up') return !!v.followUpDate;
        return true;
    });

    const unreadCount = visits.filter(v => !readSet.has(v.id)).length;
    const followUpCount = allVisits.filter(v => v.followUpDate).length;
    const uniqueDoctors = [...new Set(allVisits.map(v => v.physician?.user?.displayName || v.doctorName).filter(Boolean))];
    const uniqueMembers = [...new Map(allVisits.filter(v => v.subprofile).map(v => [v.subprofile.id, v.subprofile])).values()];

    if (loading) return <LoadingSpinner message={t('visits.loading', 'Loading your visits...')} />;

    return (
        <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ marginBottom: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px', flexWrap: 'wrap' }}>
                    <Inbox size={28} style={{ color: 'var(--primary, #E0AA3E)' }} />
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-main)', margin: 0, flex: 1 }}>
                        {t('myVisits.title', 'My Visits')}
                    </h1>
                    <button onClick={() => navigate('/connections')} style={{
                        display: 'flex', alignItems: 'center', gap: 6, padding: '8px 18px',
                        borderRadius: 10, border: 'none', background: 'var(--primary, #E0AA3E)',
                        color: '#000', fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer',
                    }}>
                        <PenLine size={16} /> {t('visits.logVisit', 'Log a Visit')}
                    </button>
                </div>
                <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                    {t('visits.subtitle', 'All visit records — from your doctors and self-logged')}
                </p>
            </div>

            {error && (
                <div style={{
                    padding: '12px 16px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: 8,
                    color: '#fca5a5', marginBottom: 16, fontSize: '0.9rem',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                }}>
                    <span>{error}</span>
                    <button onClick={() => { setError(''); setLoading(true); fetchVisits(); }} style={{
                        padding: '6px 16px', background: 'var(--primary, #E0AA3E)', color: '#000',
                        border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600,
                    }}>{t('common.tryAgain', 'Try Again')}</button>
                </div>
            )}

            {/* Stats */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginBottom: '20px' }}>
                {[
                    { label: t('visits.total', 'Total Visits'), value: allVisits.length, icon: FileText, color: '#3b82f6' },
                    { label: t('visits.unread', 'Unread'), value: unreadCount, icon: Inbox, color: 'var(--primary, #E0AA3E)' },
                    { label: t('visits.selfLogged', 'Self-Logged'), value: externalVisits.length, icon: PenLine, color: '#8b5cf6' },
                    { label: t('visits.withRx', 'With Prescriptions'), value: allVisits.filter(v => v._count?.prescriptions > 0).length, icon: Pill, color: '#22c55e' },
                    { label: t('visits.followUps', 'Follow-ups'), value: followUpCount, icon: Clock, color: '#f59e0b' },
                ].map(s => (
                    <div key={s.label} style={{
                        display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px',
                        borderRadius: 10, backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)',
                    }}>
                        <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <s.icon size={18} style={{ color: s.color }} />
                        </div>
                        <div>
                            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-main)' }}>{s.value}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{s.label}</div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Category filters */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
                {[
                    { key: 'all', label: t('visits.filterAll', 'All Visits') },
                    { key: 'unread', label: `${t('visits.unread', 'Unread')} (${unreadCount})` },
                    { key: 'recent', label: t('visits.thisWeek', 'This Week') },
                    { key: 'has-rx', label: t('visits.withRx', 'With Prescriptions') },
                    { key: 'follow-up', label: `${t('visits.followUps', 'Follow-ups')} (${followUpCount})` },
                    { key: 'external', label: `${t('visits.selfLogged', 'Self-Logged')} (${externalVisits.length})` },
                ].map(f => (
                    <button key={f.key} onClick={() => setFilter(f.key)} style={{
                        padding: '6px 14px', borderRadius: 20, border: 'none', fontSize: '0.8rem', fontWeight: 600,
                        backgroundColor: filter === f.key ? 'rgba(224,170,62,0.12)' : 'var(--bg-surface)',
                        color: filter === f.key ? 'var(--primary, #E0AA3E)' : 'var(--text-muted)', cursor: 'pointer',
                    }}>{f.label}</button>
                ))}
            </div>

            {/* Search */}
            <div style={{ position: 'relative', marginBottom: 14 }}>
                <Search size={16} color={searchQuery ? 'var(--primary, #E0AA3E)' : 'var(--text-muted)'} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder={t('visits.searchPlaceholder', 'Search by complaint, diagnosis, doctor, clinic...')}
                    style={{
                        width: '100%', padding: '11px 40px 11px 42px', borderRadius: 10,
                        border: `1px solid ${searchQuery ? 'var(--primary, #E0AA3E)' : 'var(--border)'}`,
                        backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)',
                        fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box',
                    }}
                />
                {searchQuery && (
                    <button onClick={() => setSearchQuery('')} style={{
                        position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                        background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)',
                        display: 'flex', alignItems: 'center', padding: 2,
                    }}><X size={15} /></button>
                )}
            </div>

            {/* Doctor / member filters */}
            {(uniqueDoctors.length > 1 || uniqueMembers.length > 0) && (
                <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                    {uniqueDoctors.length > 1 && (
                        <>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>{t('visits.doctor', 'Doctor')}:</span>
                            <button onClick={() => setDoctorFilter(null)} style={{
                                padding: '4px 12px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                border: `1px solid ${doctorFilter === null ? 'rgba(224,170,62,0.3)' : 'var(--border)'}`,
                                backgroundColor: doctorFilter === null ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)',
                                color: doctorFilter === null ? 'var(--primary, #E0AA3E)' : 'var(--text-muted)',
                            }}>{t('common.all', 'All')}</button>
                            {uniqueDoctors.map(doc => (
                                <button key={doc} onClick={() => setDoctorFilter(doctorFilter === doc ? null : doc)} style={{
                                    padding: '4px 12px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                    border: `1px solid ${doctorFilter === doc ? 'rgba(59,130,246,0.3)' : 'var(--border)'}`,
                                    backgroundColor: doctorFilter === doc ? 'rgba(59,130,246,0.1)' : 'var(--bg-surface)',
                                    color: doctorFilter === doc ? '#3b82f6' : 'var(--text-muted)',
                                    display: 'flex', alignItems: 'center', gap: 4,
                                }}><Stethoscope size={11} /> {doc}</button>
                            ))}
                        </>
                    )}
                    {uniqueMembers.length > 0 && (
                        <>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, marginLeft: uniqueDoctors.length > 1 ? 8 : 0 }}>{t('visits.member', 'Member')}:</span>
                            <button onClick={() => setMemberFilter(null)} style={{
                                padding: '4px 12px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                border: `1px solid ${!memberFilter ? 'rgba(224,170,62,0.3)' : 'var(--border)'}`,
                                backgroundColor: !memberFilter ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)',
                                color: !memberFilter ? 'var(--primary, #E0AA3E)' : 'var(--text-muted)',
                            }}>{t('common.all', 'All')}</button>
                            {uniqueMembers.map(m => (
                                <button key={m.id} onClick={() => setMemberFilter(memberFilter === m.id ? null : m.id)} style={{
                                    padding: '4px 12px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                    border: `1px solid ${memberFilter === m.id ? 'rgba(168,85,247,0.3)' : 'var(--border)'}`,
                                    backgroundColor: memberFilter === m.id ? 'rgba(168,85,247,0.1)' : 'var(--bg-surface)',
                                    color: memberFilter === m.id ? '#a855f7' : 'var(--text-muted)',
                                    display: 'flex', alignItems: 'center', gap: 4,
                                }}><Users size={11} /> {m.name}</button>
                            ))}
                        </>
                    )}
                </div>
            )}

            {(doctorFilter || memberFilter || searchQuery) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    <Filter size={13} />
                    <span>{t('visits.showing', 'Showing')} {filteredVisits.length} / {allVisits.length}</span>
                    <button onClick={() => { setDoctorFilter(null); setMemberFilter(null); setSearchQuery(''); setFilter('all'); }} style={{
                        padding: '3px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'none',
                        color: 'var(--text-muted)', fontSize: '0.72rem', cursor: 'pointer', fontWeight: 600,
                        display: 'flex', alignItems: 'center', gap: 4,
                    }}><X size={11} /> {t('common.clearAll', 'Clear all')}</button>
                </div>
            )}

            {/* Empty */}
            {filteredVisits.length === 0 && (
                <div style={{ textAlign: 'center', padding: '4rem 2rem', backgroundColor: 'var(--bg-surface)', borderRadius: 12, border: '1px solid var(--border)' }}>
                    <Inbox size={48} color="var(--text-muted)" style={{ marginBottom: 16 }} />
                    <h3 style={{ color: 'var(--text-main)', margin: '0 0 8px 0' }}>
                        {filter === 'all' && !sq ? t('visits.empty', 'No visit summaries yet') : t('visits.noMatch', 'No matching visits')}
                    </h3>
                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>
                        {t('visits.emptyHint', 'Visit summaries from your doctors appear here. You can also log your own visits from My Care Team.')}
                    </p>
                </div>
            )}

            {/* Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {filteredVisits.map(visit => {
                    const hasRx = (visit._count?.prescriptions || 0) > 0;
                    const hasInv = (visit._count?.investigations || 0) > 0;
                    const diagnosisArr = Array.isArray(visit.diagnosis) ? visit.diagnosis.filter(Boolean) : [];
                    const isRead = readSet.has(visit.id);

                    return (
                        <div
                            key={visit.id}
                            onClick={() => { if (!visit._isExternal) { markAsRead(visit.id); navigate(`/visits/${visit.id}`); } }}
                            style={{
                                backgroundColor: 'var(--bg-surface)',
                                border: `1px solid ${visit._isExternal || isRead ? 'var(--border)' : 'rgba(224,170,62,0.3)'}`,
                                borderRadius: 12, padding: '18px 20px',
                                cursor: visit._isExternal ? 'default' : 'pointer', position: 'relative',
                            }}
                        >
                            {!visit._isExternal && !isRead && (
                                <div style={{
                                    position: 'absolute', top: 12, left: 8, width: 8, height: 8, borderRadius: '50%',
                                    backgroundColor: 'var(--primary, #E0AA3E)', boxShadow: '0 0 6px rgba(224,170,62,0.4)',
                                }} />
                            )}

                            {/* Top row */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10, gap: 12, flexWrap: 'wrap' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                    <div style={{
                                        width: 40, height: 40, borderRadius: 10, background: 'rgba(224,170,62,0.12)',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        color: 'var(--primary, #E0AA3E)', fontWeight: 700, fontSize: '0.9rem',
                                    }}>
                                        {(visit.physician?.user?.displayName || visit.doctorName || 'D').charAt(0).toUpperCase()}
                                    </div>
                                    <div>
                                        <div style={{ fontSize: '0.95rem', fontWeight: isRead ? 500 : 700, color: 'var(--text-main)' }}>
                                            {visit.physician?.user?.displayName || visit.doctorName || t('visits.doctor', 'Doctor')}
                                        </div>
                                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                            <Stethoscope size={11} />
                                            {visit.physician?.specialty || visit.specialty || 'General'}
                                            {visit.clinic?.name && <span> · {visit.clinic.name}</span>}
                                        </div>
                                    </div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'flex-end' }}>
                                        <Calendar size={12} />
                                        {new Date(visit.visitDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                    </div>
                                    <div style={{
                                        marginTop: 4, fontSize: '0.7rem', fontWeight: 600, padding: '2px 10px', borderRadius: 10,
                                        display: 'inline-block',
                                        backgroundColor: visit._isExternal ? 'rgba(139,92,246,0.12)' : visit.status === 'ARCHIVED' ? 'rgba(245,158,11,0.12)' : 'rgba(34,197,94,0.12)',
                                        color: visit._isExternal ? '#8b5cf6' : visit.status === 'ARCHIVED' ? '#f59e0b' : '#22c55e',
                                    }}>
                                        {visit._isExternal ? (
                                            <><PenLine size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />{t('visits.selfLogged', 'Self-Logged')}</>
                                        ) : visit.status === 'ARCHIVED' ? (
                                            <><Archive size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />{t('visits.archived', 'Archived by Doctor')}</>
                                        ) : (
                                            <><CheckCircle size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />{t('visits.completed', 'Completed')}</>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {visit.chiefComplaint && (
                                <div style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-main)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <ClipboardList size={14} style={{ color: '#3b82f6', flexShrink: 0 }} />
                                    {visit.chiefComplaint}
                                </div>
                            )}

                            {diagnosisArr.length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                    {diagnosisArr.slice(0, 3).map((d, i) => (
                                        <span key={i} style={{
                                            padding: '3px 10px', borderRadius: 12, backgroundColor: 'rgba(245,158,11,0.1)',
                                            color: '#f59e0b', fontSize: '0.72rem', fontWeight: 600,
                                        }}>{d}</span>
                                    ))}
                                    {diagnosisArr.length > 3 && (
                                        <span style={{ padding: '3px 10px', borderRadius: 12, color: 'var(--text-muted)', fontSize: '0.72rem', fontWeight: 600 }}>
                                            +{diagnosisArr.length - 3}
                                        </span>
                                    )}
                                </div>
                            )}

                            {visit.followUpDate && (() => {
                                const fuDate = new Date(visit.followUpDate);
                                const daysUntil = Math.ceil((fuDate - Date.now()) / 86400000);
                                const isOverdue = daysUntil < 0;
                                const fuColor = isOverdue ? '#ef4444' : daysUntil <= 7 ? '#f59e0b' : '#22c55e';
                                return (
                                    <div style={{
                                        display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px',
                                        borderRadius: 8, marginBottom: 8,
                                        backgroundColor: isOverdue ? 'rgba(239,68,68,0.06)' : 'rgba(245,158,11,0.06)',
                                        border: `1px solid ${fuColor}33`,
                                    }}>
                                        {isOverdue ? <AlertCircle size={14} style={{ color: fuColor }} /> : <Clock size={14} style={{ color: fuColor }} />}
                                        <span style={{ fontSize: '0.78rem', fontWeight: 600, color: fuColor }}>
                                            {t('visits.followUp', 'Follow-up')}: {fuDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                            {isOverdue ? ` (${Math.abs(daysUntil)}d overdue)` : daysUntil === 0 ? ' (today)' : daysUntil <= 7 ? ` (in ${daysUntil}d)` : ''}
                                        </span>
                                        {visit.followUpNotes && <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>· {visit.followUpNotes}</span>}
                                    </div>
                                );
                            })()}

                            {/* Footer */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, gap: 10, flexWrap: 'wrap' }}>
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                    {hasRx && (
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '3px 10px', borderRadius: 12, backgroundColor: 'rgba(34,197,94,0.08)', color: '#22c55e', fontSize: '0.72rem', fontWeight: 600 }}>
                                            <Pill size={11} /> {visit._count.prescriptions} Rx
                                        </span>
                                    )}
                                    {hasInv && (
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '3px 10px', borderRadius: 12, backgroundColor: 'rgba(168,85,247,0.08)', color: '#a855f7', fontSize: '0.72rem', fontWeight: 600 }}>
                                            <FlaskConical size={11} /> {visit._count.investigations} Lab
                                        </span>
                                    )}
                                    {visit.subprofile && (
                                        <span style={{ padding: '3px 10px', borderRadius: 12, backgroundColor: 'rgba(224,170,62,0.08)', color: 'var(--primary, #E0AA3E)', fontSize: '0.72rem', fontWeight: 600 }}>
                                            {visit.subprofile.name}
                                        </span>
                                    )}
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    {hasRx && !visit._isExternal && (
                                        <button onClick={e => handleDownloadRx(e, visit.id)} disabled={downloadingRx === visit.id} style={{
                                            display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 6,
                                            border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)',
                                            fontSize: '0.72rem', cursor: downloadingRx === visit.id ? 'wait' : 'pointer', fontWeight: 500,
                                        }}>
                                            <Download size={12} /> {downloadingRx === visit.id ? t('common.opening', 'Opening...') : t('visits.rxPdf', 'Rx PDF')}
                                        </button>
                                    )}

                                    {visit._isExternal ? (
                                        <>
                                            <button onClick={e => handleDeleteExternal(e, visit.id)} style={{
                                                display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 6,
                                                border: '1px solid rgba(239,68,68,0.2)', background: 'none', color: '#ef4444',
                                                fontSize: '0.72rem', cursor: 'pointer', fontWeight: 600,
                                            }}><Trash2 size={12} /> {t('common.remove', 'Remove')}</button>
                                            <button onClick={e => { e.stopPropagation(); setExpandedExternal(expandedExternal === visit.id ? null : visit.id); }} style={{
                                                display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 6,
                                                border: '1px solid rgba(224,170,62,0.3)', background: 'rgba(224,170,62,0.06)',
                                                color: 'var(--primary, #E0AA3E)', fontSize: '0.72rem', cursor: 'pointer', fontWeight: 600,
                                            }}>
                                                {expandedExternal === visit.id ? <ChevronDown size={12} /> : <Eye size={12} />}
                                                {expandedExternal === visit.id ? t('common.collapse', 'Collapse') : t('visits.viewDetails', 'View Details')}
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <button onClick={e => handleDismiss(e, visit.id)} style={{
                                                display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 6,
                                                border: '1px solid rgba(239,68,68,0.2)', background: 'none', color: '#ef4444',
                                                fontSize: '0.72rem', cursor: 'pointer', fontWeight: 600,
                                            }}><Trash2 size={12} /> {t('common.remove', 'Remove')}</button>
                                            <button onClick={e => { e.stopPropagation(); markAsRead(visit.id); navigate(`/visits/${visit.id}`); }} style={{
                                                display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 6,
                                                border: '1px solid rgba(224,170,62,0.3)', background: 'rgba(224,170,62,0.06)',
                                                color: 'var(--primary, #E0AA3E)', fontSize: '0.72rem', cursor: 'pointer', fontWeight: 600,
                                            }}><Eye size={12} /> {t('visits.viewDetails', 'View Details')}</button>
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* Private note (clinical visits only) */}
                            {!visit._isExternal && (
                                <div style={{ marginTop: 8 }}>
                                    {visit.patientFeedback && editingNoteId !== visit.id && (
                                        <div style={{
                                            padding: '10px 14px', borderRadius: 8, backgroundColor: 'rgba(59,130,246,0.06)',
                                            border: '1px solid rgba(59,130,246,0.15)', marginBottom: 6,
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                                                <MessageSquare size={12} style={{ color: '#3b82f6' }} />
                                                <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#3b82f6', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                                    {t('visits.myNote', 'My Note')}
                                                </span>
                                                {visit.patientFeedbackAt && (
                                                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>
                                                        {new Date(visit.patientFeedbackAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                                    </span>
                                                )}
                                            </div>
                                            <div style={{ fontSize: '0.82rem', color: 'var(--text-main)', whiteSpace: 'pre-wrap' }}>{visit.patientFeedback}</div>
                                            <button onClick={e => { e.stopPropagation(); setEditingNoteId(visit.id); setNoteText(visit.patientFeedback || ''); }} style={{
                                                marginTop: 6, padding: '3px 10px', borderRadius: 6, border: '1px solid var(--border)',
                                                background: 'none', color: 'var(--text-muted)', fontSize: '0.7rem', cursor: 'pointer', fontWeight: 600,
                                                display: 'inline-flex', alignItems: 'center', gap: 4,
                                            }}><Edit3 size={10} /> {t('common.edit', 'Edit')}</button>
                                        </div>
                                    )}

                                    {editingNoteId === visit.id ? (
                                        <div onClick={e => e.stopPropagation()} style={{
                                            padding: 12, borderRadius: 8, backgroundColor: 'rgba(59,130,246,0.04)',
                                            border: '1px solid rgba(59,130,246,0.2)',
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                                                <MessageSquare size={13} style={{ color: '#3b82f6' }} />
                                                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#3b82f6' }}>{t('visits.myNote', 'My Note')}</span>
                                            </div>
                                            <textarea
                                                value={noteText}
                                                onChange={e => setNoteText(e.target.value)}
                                                placeholder={t('visits.notePlaceholder', 'Add your personal note about this visit…')}
                                                rows={3}
                                                style={{
                                                    width: '100%', padding: '10px 12px', borderRadius: 8,
                                                    border: '1px solid rgba(59,130,246,0.2)', backgroundColor: 'var(--bg-input)',
                                                    color: 'var(--text-main)', fontSize: '0.85rem', resize: 'vertical',
                                                    outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit',
                                                }}
                                            />
                                            <div style={{ display: 'flex', gap: 8, marginTop: 8, justifyContent: 'flex-end' }}>
                                                <button onClick={() => { setEditingNoteId(null); setNoteText(''); }} style={{
                                                    padding: '5px 14px', borderRadius: 6, border: '1px solid var(--border)',
                                                    background: 'none', color: 'var(--text-muted)', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 600,
                                                }}>{t('common.cancel', 'Cancel')}</button>
                                                <button onClick={() => handleSaveNote(visit.id)} disabled={savingNote} style={{
                                                    padding: '5px 14px', borderRadius: 6, border: 'none', background: '#3b82f6',
                                                    color: '#fff', fontSize: '0.75rem', cursor: savingNote ? 'wait' : 'pointer', fontWeight: 600,
                                                    display: 'flex', alignItems: 'center', gap: 5, opacity: savingNote ? 0.7 : 1,
                                                }}><Save size={12} /> {savingNote ? t('common.saving', 'Saving...') : t('visits.saveNote', 'Save Note')}</button>
                                            </div>
                                        </div>
                                    ) : !visit.patientFeedback && (
                                        <button onClick={e => { e.stopPropagation(); setEditingNoteId(visit.id); setNoteText(''); }} style={{
                                            display: 'flex', alignItems: 'center', gap: 5, padding: '5px 12px', borderRadius: 6,
                                            border: '1px dashed rgba(59,130,246,0.25)', background: 'none', color: '#3b82f6',
                                            fontSize: '0.72rem', cursor: 'pointer', fontWeight: 600,
                                        }}><MessageSquare size={11} /> {t('visits.addNote', 'Add my note')}</button>
                                    )}
                                </div>
                            )}

                            {/* Expanded self-logged detail */}
                            {visit._isExternal && expandedExternal === visit.id && (
                                <div style={{ marginTop: 12, padding: '14px 16px', borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.15)', border: '1px solid var(--border)' }}>
                                    {diagnosisArr.length > 0 && (
                                        <div style={{ marginBottom: 10 }}>
                                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>
                                                {t('visits.diagnosis', 'Diagnosis')}
                                            </div>
                                            <div style={{ fontSize: '0.85rem', color: 'var(--text-main)' }}>{diagnosisArr.join(', ')}</div>
                                        </div>
                                    )}
                                    {visit.notes && (
                                        <div style={{ marginBottom: 10 }}>
                                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>
                                                {t('visits.notes', 'Notes')}
                                            </div>
                                            <div style={{ fontSize: '0.85rem', color: 'var(--text-main)', whiteSpace: 'pre-wrap' }}>{visit.notes}</div>
                                        </div>
                                    )}
                                    {visit.medications?.length > 0 && (
                                        <div>
                                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                                                {t('visits.medications', 'Medications')}
                                            </div>
                                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                                {visit.medications.map((m, i) => (
                                                    <span key={i} style={{
                                                        display: 'flex', alignItems: 'center', gap: 5, padding: '5px 12px', borderRadius: 8,
                                                        backgroundColor: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.15)',
                                                        fontSize: '0.78rem', color: 'var(--text-main)',
                                                    }}>
                                                        <Pill size={11} color="#22c55e" />
                                                        <strong>{m.drugName}</strong>
                                                        {m.dosage && <span style={{ color: 'var(--text-muted)' }}>{m.dosage}</span>}
                                                        {m.frequency && <span style={{ color: 'var(--text-muted)' }}>· {m.frequency}</span>}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}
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
                confirmLabel={t('common.remove', 'Remove')}
                onConfirm={confirmModal.onConfirm}
                onCancel={() => setConfirmModal(p => ({ ...p, isOpen: false }))}
            />
        </div>
    );
};

export default MyVisitsPage;
