import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    ArrowLeft, Phone, Mail, Calendar, Heart, AlertTriangle, Pill,
    Stethoscope, ClipboardList, FileText, ChevronDown, ChevronRight,
    Clock, Plus, Upload, Tag as TagIcon, X, Pin, Activity,
    ExternalLink, MessageSquare, Beaker, Save, Check,
    Download, Eye, Image as ImageIcon
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';

// Age calculator
const calcAge = (dob) => {
    if (!dob) return null;
    const d = new Date(dob);
    const diff = Date.now() - d.getTime();
    return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
};

const fmtDate = (d, opts) => d ? new Date(d).toLocaleDateString('en-US', opts || { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
const fmtDateTime = (d) => d ? new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';

// Section header component
const SectionHeader = ({ icon: Icon, title, count, color = '#E0AA3E', children }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <h3 style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Icon size={15} color={color} />
            {title} {count !== undefined && <span style={{ color, fontWeight: '700' }}>({count})</span>}
        </h3>
        {children}
    </div>
);

const PatientFilePage = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const [chart, setChart] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [expandedVisit, setExpandedVisit] = useState(null);
    const [newNote, setNewNote] = useState('');
    const [savingNote, setSavingNote] = useState(false);
    const [noteSaved, setNoteSaved] = useState(false);

    // Document preview
    const [selectedDoc, setSelectedDoc] = useState(null);

    // Tag management
    const [addingTag, setAddingTag] = useState(false);
    const [newTagText, setNewTagText] = useState('');
    const [newTagColor, setNewTagColor] = useState('#E0AA3E');
    const [localTags, setLocalTags] = useState(null); // null = use chart.tags

    const TAG_COLORS = ['#E0AA3E','#22c55e','#3b82f6','#ef4444','#a855f7','#f97316','#14b8a6','#ec4899'];

    useEffect(() => {
        api.get(`/connections/clinic-patients/${id}/full-chart`)
            .then(r => { setChart(r.data); setNewNote(r.data.notes?.[0]?.content || ''); })
            .catch(e => setError(e.response?.data?.error || 'Failed to load patient chart'))
            .finally(() => setLoading(false));
    }, [id]);

    if (loading) return <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}><LoadingSpinner /></div>;
    if (error) return <div style={{ padding: '2rem', color: '#ef4444', textAlign: 'center' }}>{error}</div>;
    if (!chart) return null;

    const { demographics: d, visits, medications, investigations, conditions, followUp, notes, tags: chartTags, documents, stats } = chart;
    const displayTags = localTags !== null ? localTags : (chartTags || []);
    const age = calcAge(d.dateOfBirth);
    const hasAllergies = d.allergies && d.allergies.length > 0;

    // Note save handler
    const handleSaveNote = async () => {
        if (!newNote.trim()) return;
        setSavingNote(true);
        try {
            if (d.linkedUserId) {
                await api.post(`/patient-notes/${d.linkedUserId}`, { content: newNote });
            } else {
                // Clinic-only patient — use clinic-patient note endpoint
                await api.put(`/connections/clinic-patients/${id}/notes`, { content: newNote });
            }
            setNoteSaved(true);
            setTimeout(() => setNoteSaved(false), 2500);
        } catch { /* silent */ }
        finally { setSavingNote(false); }
    };

    // Tag handlers
    const handleAddTag = async () => {
        if (!newTagText.trim()) return;
        try {
            let res;
            if (d.linkedUserId) {
                res = await api.post(`/patient-notes/${d.linkedUserId}/tags`, { tag: newTagText.trim(), color: newTagColor });
            } else {
                res = await api.post(`/connections/clinic-patients/${id}/tags`, { tag: newTagText.trim(), color: newTagColor });
            }
            setLocalTags([...(localTags || chartTags || []), res.data]);
            setNewTagText(''); setAddingTag(false);
        } catch { /* silent */ }
    };

    const handleRemoveTag = async (tagId) => {
        try {
            if (d.linkedUserId) {
                await api.delete(`/patient-notes/${d.linkedUserId}/tags/${tagId}`);
            } else {
                await api.delete(`/connections/clinic-patients/${id}/tags/${tagId}`);
            }
            setLocalTags((localTags || chartTags || []).filter(t => t.id !== tagId));
        } catch { /* silent */ }
    };

    return (
        <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '24px' }}>
            {/* Back button */}
            <button onClick={() => navigate(-1)} style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.85rem', marginBottom: '16px', padding: 0 }}>
                <ArrowLeft size={16} /> Back to My Patients
            </button>

            {/* ============================================================= */}
            {/* CLINICAL SUMMARY HEADER */}
            {/* ============================================================= */}
            <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '16px', border: '1px solid var(--border)', padding: '24px', marginBottom: '20px' }}>
                <div style={{ display: 'flex', gap: '18px', alignItems: 'flex-start' }}>
                    <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'linear-gradient(135deg, rgba(224,170,62,0.15), rgba(224,170,62,0.05))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.6rem', fontWeight: '800', color: '#E0AA3E', flexShrink: 0 }}>{d.name?.charAt(0) || '?'}</div>
                    <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                            <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: '700', color: 'var(--text-primary)' }}>{d.name}</h1>
                            {d.isClinicPatient && <span style={{ fontSize: '0.6rem', padding: '2px 8px', borderRadius: 8, background: 'rgba(59,130,246,0.1)', color: '#3b82f6', fontWeight: 700 }}>Local</span>}
                            {d.linkedUserId && <span style={{ fontSize: '0.6rem', padding: '2px 8px', borderRadius: 8, background: 'rgba(34,197,94,0.1)', color: '#22c55e', fontWeight: 700 }}>Linked</span>}
                        </div>
                        <div style={{ display: 'flex', gap: '16px', fontSize: '0.82rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                            {age && <span>{age}y</span>}
                            {d.gender && <span>{d.gender === 'MALE' ? '♂' : '♀'} {d.gender}</span>}
                            {d.bloodType && <span style={{ color: '#ef4444' }}>🩸 {d.bloodType}</span>}
                            {d.phone && <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><Phone size={12} /> {d.phone}</span>}
                            {d.email && <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><Mail size={12} /> {d.email}</span>}
                            {d.dateOfBirth && <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><Calendar size={12} /> {fmtDate(d.dateOfBirth)}</span>}
                        </div>
                    </div>
                    {/* Stats pills */}
                    <div style={{ display: 'flex', gap: '10px', flexShrink: 0, flexWrap: 'wrap' }}>
                        {[
                            { label: 'Visits', value: stats.totalVisits, color: '#E0AA3E' },
                            { label: 'Meds', value: stats.activeMedications, color: '#3b82f6' },
                            { label: 'Pending Labs', value: stats.pendingInvestigations, color: '#f59e0b' },
                        ].map(s => (
                            <div key={s.label} style={{ textAlign: 'center', padding: '8px 14px', borderRadius: 10, background: `${s.color}10`, border: `1px solid ${s.color}25` }}>
                                <div style={{ fontSize: '1.2rem', fontWeight: '800', color: s.color }}>{s.value}</div>
                                <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.3px' }}>{s.label}</div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Allergy alert */}
                {hasAllergies && (
                    <div style={{ marginTop: '14px', padding: '10px 14px', borderRadius: '10px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <AlertTriangle size={16} color="#ef4444" />
                        <span style={{ fontSize: '0.82rem', fontWeight: '600', color: '#ef4444' }}>Allergies: {d.allergies.join(', ')}</span>
                    </div>
                )}

                {/* Tags */}
                {displayTags.length > 0 && (
                    <div style={{ marginTop: '10px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {displayTags.map(t => (
                            <span key={t.id} style={{ padding: '3px 10px', borderRadius: 12, fontSize: '0.72rem', fontWeight: 600, background: `${t.color}20`, color: t.color, border: `1px solid ${t.color}30` }}>{t.tag}</span>
                        ))}
                    </div>
                )}
            </div>

            <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap' }}>
                {[
                    { label: 'Start Visit', icon: Stethoscope, primary: true, action: () => {
                        // Pass clinicPatientId if local; otherwise patient name for search
                        if (d.isClinicPatient) navigate(`/visits`, { state: { openNewVisit: true, clinicPatientId: id, clinicPatientName: d.name } });
                        else navigate(`/visits?patient=${encodeURIComponent(d.name || '')}`);
                    }},
                    { label: 'New Prescription', icon: Pill, action: () => navigate('/prescriptions') },
                    { label: 'Order Lab', icon: Beaker, action: () => navigate(`/visits?patient=${encodeURIComponent(d.name || '')}`) },
                    { label: 'Message', icon: MessageSquare, action: () => navigate('/messages') },
                ].map(a => (
                    <button key={a.label} onClick={a.action} style={{
                        padding: '10px 18px', borderRadius: '10px',
                        border: a.primary ? 'none' : '1px solid var(--border)',
                        cursor: 'pointer',
                        backgroundColor: a.primary ? '#E0AA3E' : 'var(--bg-surface)',
                        color: a.primary ? '#000' : 'var(--text-primary)',
                        fontSize: '0.82rem', fontWeight: a.primary ? '700' : '500',
                        display: 'flex', alignItems: 'center', gap: '6px', transition: 'all 120ms'
                    }}
                        onMouseEnter={e => { if (!a.primary) { e.currentTarget.style.borderColor = '#E0AA3E'; e.currentTarget.style.color = '#E0AA3E'; } }}
                        onMouseLeave={e => { if (!a.primary) { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-primary)'; } }}
                    >
                        <a.icon size={15} /> {a.label}
                    </button>
                ))}
            </div>

            {/* Main content grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: '20px' }}>
                {/* LEFT COLUMN — Timeline + Visits */}
                <div>
                    {/* Follow-Up Tracker */}
                    {followUp && (
                        <div style={{
                            padding: '14px 18px', borderRadius: '12px', marginBottom: '16px',
                            background: followUp.isOverdue ? 'rgba(239,68,68,0.06)' : 'rgba(34,197,94,0.06)',
                            border: `1px solid ${followUp.isOverdue ? 'rgba(239,68,68,0.2)' : 'rgba(34,197,94,0.2)'}`,
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                        }}>
                            <div>
                                <div style={{ fontSize: '0.82rem', fontWeight: '600', color: followUp.isOverdue ? '#ef4444' : '#22c55e', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <Clock size={14} /> Follow-Up {followUp.isOverdue ? 'Overdue' : 'Scheduled'}
                                </div>
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>{fmtDate(followUp.date)} {followUp.notes && `· ${followUp.notes}`}</div>
                            </div>
                            <button
                                onClick={() => navigate('/appointments', { state: { openNew: true, patientName: d.name } })}
                                style={{ padding: '6px 14px', borderRadius: '8px', border: 'none', background: '#E0AA3E', color: '#000', fontSize: '0.75rem', fontWeight: '600', cursor: 'pointer' }}
                            >Schedule</button>
                        </div>
                    )}

                    {/* Visit Timeline */}
                    <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border)', padding: '20px', marginBottom: '16px' }}>
                        <SectionHeader icon={ClipboardList} title="Visit History" count={visits.length} />
                        {visits.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-dim)', fontSize: '0.85rem' }}>No visits recorded yet</div>
                        ) : (
                            <div style={{ position: 'relative' }}>
                                {/* Timeline line */}
                                <div style={{ position: 'absolute', left: '16px', top: 0, bottom: 0, width: '2px', background: 'var(--border)' }} />
                                {visits.map((v, i) => {
                                    const isExpanded = expandedVisit === v.id;
                                    return (
                                        <div key={v.id} style={{ position: 'relative', paddingLeft: '42px', marginBottom: i < visits.length - 1 ? '16px' : 0 }}>
                                            {/* Timeline dot */}
                                            <div style={{ position: 'absolute', left: '10px', top: '6px', width: '14px', height: '14px', borderRadius: '50%', background: v.status === 'COMPLETED' ? '#22c55e' : '#E0AA3E', border: '3px solid var(--bg-surface)', zIndex: 1 }} />
                                            <div
                                                onClick={() => setExpandedVisit(isExpanded ? null : v.id)}
                                                style={{ cursor: 'pointer', padding: '12px 14px', borderRadius: '10px', background: 'var(--bg-page)', border: '1px solid var(--border)', transition: 'all 120ms' }}
                                                onMouseEnter={e => e.currentTarget.style.borderColor = '#E0AA3E40'}
                                                onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
                                            >
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                                    <div>
                                                        <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginBottom: '2px' }}>{fmtDateTime(v.visitDate)} · {v.clinicName || 'Clinic'}</div>
                                                        <div style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--text-primary)' }}>{v.chiefComplaint || 'Visit'}</div>
                                                        {v.diagnosis?.length > 0 && (
                                                            <div style={{ display: 'flex', gap: '4px', marginTop: '4px', flexWrap: 'wrap' }}>
                                                                {v.diagnosis.map((dx, j) => (
                                                                    <span key={j} style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: 6, background: 'rgba(224,170,62,0.08)', color: '#E0AA3E', fontWeight: 500 }}>{dx}</span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                                                        {v.rxCount > 0 && <span style={{ fontSize: '0.65rem', color: '#3b82f6' }}>{v.rxCount} Rx</span>}
                                                        {v.invCount > 0 && <span style={{ fontSize: '0.65rem', color: '#f59e0b' }}>{v.invCount} Lab</span>}
                                                        {isExpanded ? <ChevronDown size={14} color="var(--text-dim)" /> : <ChevronRight size={14} color="var(--text-dim)" />}
                                                    </div>
                                                </div>
                                                {/* Expanded SOAP */}
                                                {isExpanded && (
                                                    <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
                                                        {['subjective', 'objective', 'assessment', 'plan'].map(key => v[key] && (
                                                            <div key={key} style={{ marginBottom: '8px' }}>
                                                                <div style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.3px', marginBottom: '2px' }}>{key}</div>
                                                                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.4, whiteSpace: 'pre-wrap' }}>{v[key]}</div>
                                                            </div>
                                                        ))}
                                                        <button onClick={() => navigate(`/visits/${v.id}`)} style={{ marginTop: '4px', padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: '#E0AA3E', fontSize: '0.72rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                            <ExternalLink size={11} /> Open Full Visit
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Documents & Labs */}
                    <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border)', padding: '20px' }}>
                        <SectionHeader icon={FileText} title="Documents & Labs" count={documents.length + investigations.length} color="#3b82f6">
                            <button style={{ padding: '6px 14px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: '#3b82f6', fontSize: '0.75rem', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Upload size={13} /> Upload
                            </button>
                        </SectionHeader>
                        {documents.length === 0 && investigations.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-dim)', fontSize: '0.85rem' }}>No documents or lab results uploaded yet</div>
                        ) : (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '10px' }}>
                                {investigations.map(inv => (
                                    <div key={inv.id} style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg-page)', transition: 'border-color 120ms' }}
                                        onMouseEnter={e => e.currentTarget.style.borderColor = '#3b82f640'}
                                        onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
                                    >
                                        <div style={{ fontSize: '0.72rem', color: inv.status === 'COMPLETED' ? '#22c55e' : '#f59e0b', fontWeight: 600, marginBottom: '4px' }}>{inv.status}</div>
                                        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '2px' }}>{inv.name}</div>
                                        <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginBottom: '6px' }}>{inv.type} · {fmtDate(inv.visitDate, { month: 'short', day: 'numeric' })}</div>
                                        {inv.resultUrl && <a href={inv.resultUrl} target="_blank" rel="noreferrer" style={{ fontSize: '0.72rem', color: '#3b82f6', display: 'inline-flex', alignItems: 'center', gap: '3px', textDecoration: 'none' }}><Eye size={11} /> View Result</a>}
                                    </div>
                                ))}
                                {documents.map(doc => (
                                    <div key={doc.id} style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg-page)', position: 'relative', cursor: 'pointer', transition: 'border-color 120ms' }}
                                        onMouseEnter={e => e.currentTarget.style.borderColor = doc.isShared ? '#a855f740' : '#3b82f640'}
                                        onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
                                        onClick={() => {
                                            // Mark shared docs as viewed on first open
                                            if (doc.isShared && doc.shareId && !doc.viewedAt) {
                                                api.patch(`/health-vault/shares/${doc.shareId}/viewed`).catch(() => {});
                                            }
                                            setSelectedDoc(doc);
                                        }}
                                    >
                                        <div style={{ display: 'flex', gap: 4, marginBottom: '4px', alignItems: 'center' }}>
                                            <span style={{ fontSize: '0.72rem', color: '#3b82f6', fontWeight: 600 }}>{doc.category?.replace('_', ' ')}</span>
                                            {doc.isShared && (
                                                <span style={{ fontSize: '0.55rem', padding: '1px 5px', borderRadius: 6, backgroundColor: 'rgba(168,85,247,0.08)', color: '#a855f7', fontWeight: 700 }}>📎 Shared</span>
                                            )}
                                        </div>
                                        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{doc.title}</div>
                                        <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginBottom: '8px' }}>
                                            {doc.fileType && <span>{doc.fileType.split('/').pop()?.toUpperCase()} · </span>}
                                            {fmtDate(doc.createdAt, { month: 'short', day: 'numeric' })}
                                        </div>
                                        <div style={{ display: 'flex', gap: '6px' }}>
                                            <button
                                                onClick={(e) => { e.stopPropagation(); setSelectedDoc(doc); }}
                                                style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--border)', background: 'none', color: '#3b82f6', fontSize: '0.68rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}
                                            >
                                                <Eye size={11} /> View
                                            </button>
                                            {doc.fileUrl && (
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        window.open(`${api.defaults.baseURL}/health-vault/${doc.id}/download`, '_blank');
                                                    }}
                                                    style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--border)', background: 'none', color: '#22c55e', fontSize: '0.68rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}
                                                >
                                                    <Download size={11} /> Save
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* RIGHT COLUMN — Clinical sidebar */}
                <div>
                    {/* Active Conditions */}
                    <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border)', padding: '18px', marginBottom: '14px' }}>
                        <SectionHeader icon={Heart} title="Active Conditions" count={conditions.length + (d.chronicConditions?.length || 0)} color="#ef4444" />
                        {[...(d.chronicConditions || []).map(c => ({ name: c, source: 'chart' })), ...conditions.map(c => ({ ...c, source: 'visit' }))].length === 0 ? (
                            <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)' }}>No conditions recorded</div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                {(d.chronicConditions || []).map((c, i) => (
                                    <div key={`cc-${i}`} style={{ padding: '8px 12px', borderRadius: '8px', background: 'rgba(239,68,68,0.04)', fontSize: '0.82rem', color: 'var(--text-primary)', display: 'flex', justifyContent: 'space-between' }}>
                                        <span>{c}</span>
                                        <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>Chart</span>
                                    </div>
                                ))}
                                {conditions.map((c, i) => (
                                    <div key={`vc-${i}`} style={{ padding: '8px 12px', borderRadius: '8px', background: 'rgba(239,68,68,0.04)', fontSize: '0.82rem', color: 'var(--text-primary)', display: 'flex', justifyContent: 'space-between' }}>
                                        <span>{c.name}</span>
                                        <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>{fmtDate(c.diagnosedDate, { month: 'short', year: '2-digit' })}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Active Medications */}
                    <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border)', padding: '18px', marginBottom: '14px' }}>
                        <SectionHeader icon={Pill} title="Medications" count={medications.length} color="#3b82f6" />
                        {medications.length === 0 ? (
                            <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)' }}>No medications prescribed</div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                {medications.map((m, i) => (
                                    <div key={i} style={{ padding: '8px 12px', borderRadius: '8px', background: 'rgba(59,130,246,0.04)', fontSize: '0.82rem' }}>
                                        <div style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{m.drugName || m.name || 'Medication'}</div>
                                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', gap: '8px', marginTop: '2px' }}>
                                            {m.dosage && <span>{m.dosage}</span>}
                                            {m.frequency && <span>· {m.frequency}</span>}
                                            {m.duration && <span>· {m.duration}</span>}
                                            <span style={{ marginLeft: 'auto', color: 'var(--text-dim)' }}>{fmtDate(m.visitDate, { month: 'short', day: 'numeric' })}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Physician Notes (Timestamped) */}
                    <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border)', padding: '18px', marginBottom: '14px' }}>
                        <SectionHeader icon={FileText} title="Physician Notes" count={notes.length} color="#8b5cf6" />
                        <textarea
                            value={newNote}
                            onChange={(e) => setNewNote(e.target.value)}
                            placeholder="Add a note about this patient..."
                            style={{ width: '100%', height: '80px', padding: '10px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem', resize: 'vertical', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit', marginBottom: '8px' }}
                            onFocus={e => e.target.style.borderColor = '#8b5cf6'}
                            onBlur={e => e.target.style.borderColor = 'var(--border)'}
                        />
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
                            <button
                                onClick={handleSaveNote}
                                disabled={savingNote || !newNote.trim()}
                                style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 16px', borderRadius: 8, border: 'none', backgroundColor: noteSaved ? '#22c55e' : '#8b5cf6', color: '#fff', fontSize: '0.78rem', fontWeight: 600, cursor: savingNote ? 'not-allowed' : 'pointer', opacity: !newNote.trim() ? 0.5 : 1 }}
                            >
                                {noteSaved ? <><Check size={13} /> Saved</> : <><Save size={13} /> {savingNote ? 'Saving...' : 'Save Note'}</>}
                            </button>
                        </div>
                        {notes.map((n, i) => (
                            <div key={i} style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(139,92,246,0.04)', border: '1px solid rgba(139,92,246,0.1)', marginBottom: '6px' }}>
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginBottom: '4px', display: 'flex', justifyContent: 'space-between' }}>
                                    <span>{fmtDateTime(n.updatedAt || n.createdAt)}</span>
                                    {n.isPinned && <Pin size={11} color="#E0AA3E" fill="#E0AA3E" />}
                                </div>
                                <div style={{ fontSize: '0.82rem', color: 'var(--text-primary)', lineHeight: 1.4, whiteSpace: 'pre-wrap' }}>{n.content}</div>
                            </div>
                        ))}
                    </div>

                    {/* Tags */}
                    <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border)', padding: '18px' }}>
                        <SectionHeader icon={TagIcon} title="Tags &amp; Labels" count={displayTags.length} color="#14b8a6">
                            {d.linkedUserId && (
                                <button onClick={() => setAddingTag(v => !v)} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 7, border: '1px solid var(--border)', background: 'none', color: '#14b8a6', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' }}>
                                    <Plus size={12} /> Add Tag
                                </button>
                            )}
                        </SectionHeader>
                        {addingTag && (
                            <div style={{ marginBottom: 10, padding: '10px 12px', borderRadius: 9, border: '1px solid rgba(20,184,166,0.2)', background: 'rgba(20,184,166,0.05)' }}>
                                <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                                    {TAG_COLORS.map(c => (
                                        <button key={c} onClick={() => setNewTagColor(c)} style={{ width: 18, height: 18, borderRadius: '50%', background: c, border: newTagColor === c ? '2px solid #fff' : '2px solid transparent', cursor: 'pointer', outline: newTagColor === c ? `2px solid ${c}` : 'none' }} />
                                    ))}
                                </div>
                                <div style={{ display: 'flex', gap: 6 }}>
                                    <input value={newTagText} onChange={e => setNewTagText(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAddTag()} placeholder="Tag name..." style={{ flex: 1, padding: '6px 10px', borderRadius: 7, border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none' }} />
                                    <button onClick={handleAddTag} style={{ padding: '6px 12px', borderRadius: 7, border: 'none', background: '#14b8a6', color: '#fff', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}>Add</button>
                                    <button onClick={() => setAddingTag(false)} style={{ padding: '6px 10px', borderRadius: 7, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.78rem', cursor: 'pointer' }}>Cancel</button>
                                </div>
                            </div>
                        )}
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            {displayTags.map(t => (
                                <span key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 12, fontSize: '0.78rem', fontWeight: 600, background: `${t.color}20`, color: t.color, border: `1px solid ${t.color}30` }}>
                                    {t.tag}
                                    <button onClick={() => handleRemoveTag(t.id)} style={{ background: 'none', border: 'none', color: t.color, cursor: 'pointer', display: 'flex', padding: 0, marginLeft: 2 }}><X size={11} /></button>
                                </span>
                            ))}
                            {displayTags.length === 0 && <span style={{ fontSize: '0.82rem', color: 'var(--text-dim)' }}>No tags</span>}
                        </div>
                    </div>
                </div>
            </div>

            {/* ============================================================= */}
            {/* DOCUMENT PREVIEW MODAL */}
            {/* ============================================================= */}
            {selectedDoc && (
                <div
                    style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}
                    onClick={() => setSelectedDoc(null)}
                >
                    <div
                        style={{ background: 'var(--bg-surface)', borderRadius: '16px', border: '1px solid var(--border)', maxWidth: '700px', width: '100%', maxHeight: '85vh', overflow: 'auto', padding: '0' }}
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 22px', borderBottom: '1px solid var(--border)' }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>{selectedDoc.title}</h3>
                                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '4px' }}>
                                    <span style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: 6, background: 'rgba(59,130,246,0.08)', color: '#3b82f6', fontWeight: 600 }}>{selectedDoc.category?.replace('_', ' ')}</span>
                                    {selectedDoc.isShared && (
                                        <span style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: 6, background: 'rgba(168,85,247,0.08)', color: '#a855f7', fontWeight: 600 }}>📎 Shared by Patient</span>
                                    )}
                                    <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>{fmtDate(selectedDoc.sharedAt || selectedDoc.createdAt)}</span>
                                </div>
                            </div>
                            <button onClick={() => setSelectedDoc(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}><X size={20} /></button>
                        </div>

                        {/* File Preview */}
                        <div style={{ padding: '20px 22px' }}>
                            {selectedDoc.description && (
                                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.5, marginTop: 0, marginBottom: '16px' }}>{selectedDoc.description}</p>
                            )}

                            {selectedDoc.fileUrl ? (
                                <div style={{ borderRadius: '12px', border: '1px solid var(--border)', overflow: 'hidden', marginBottom: '16px' }}>
                                    {selectedDoc.fileType?.startsWith('image/') ? (
                                        <img
                                            src={`${api.defaults.baseURL?.replace('/api', '')}${selectedDoc.fileUrl}`}
                                            alt={selectedDoc.title}
                                            style={{ width: '100%', maxHeight: '400px', objectFit: 'contain', background: '#111' }}
                                        />
                                    ) : selectedDoc.fileType === 'application/pdf' ? (
                                        <iframe
                                            src={`${api.defaults.baseURL?.replace('/api', '')}${selectedDoc.fileUrl}`}
                                            title={selectedDoc.title}
                                            style={{ width: '100%', height: '400px', border: 'none' }}
                                        />
                                    ) : (
                                        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-dim)' }}>
                                            <FileText size={48} style={{ opacity: 0.3, marginBottom: '12px' }} />
                                            <div style={{ fontSize: '0.85rem' }}>Preview not available for this file type</div>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginTop: '4px' }}>{selectedDoc.fileType || 'Unknown type'}</div>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div style={{ textAlign: 'center', padding: '40px', borderRadius: '12px', border: '1px dashed var(--border)', color: 'var(--text-dim)', marginBottom: '16px' }}>
                                    <FileText size={40} style={{ opacity: 0.3, marginBottom: '8px' }} />
                                    <div style={{ fontSize: '0.85rem' }}>No file attached to this document</div>
                                </div>
                            )}

                            {/* Meta info row */}
                            <div style={{ display: 'flex', gap: '16px', fontSize: '0.75rem', color: 'var(--text-dim)', marginBottom: '16px', flexWrap: 'wrap' }}>
                                {selectedDoc.fileType && <span>Type: {selectedDoc.fileType.split('/').pop()?.toUpperCase()}</span>}
                                {selectedDoc.fileSize && <span>Size: {(selectedDoc.fileSize / 1024).toFixed(0)} KB</span>}
                                {selectedDoc.isShared && selectedDoc.sharedAt && <span>Shared: {fmtDate(selectedDoc.sharedAt)}</span>}
                            </div>

                            {/* Action buttons */}
                            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                                <button
                                    onClick={() => setSelectedDoc(null)}
                                    style={{ padding: '8px 20px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontSize: '0.82rem', cursor: 'pointer' }}
                                >Close</button>
                                {selectedDoc.fileUrl && (
                                    <button
                                        onClick={() => {
                                            const token = localStorage.getItem('token');
                                            const url = `${api.defaults.baseURL}/health-vault/${selectedDoc.id}/download`;
                                            // Use fetch with auth header then trigger download
                                            fetch(url, { headers: { Authorization: `Bearer ${token}` } })
                                                .then(r => r.blob())
                                                .then(blob => {
                                                    const a = document.createElement('a');
                                                    a.href = URL.createObjectURL(blob);
                                                    a.download = selectedDoc.title + (selectedDoc.fileType ? '.' + selectedDoc.fileType.split('/').pop() : '');
                                                    document.body.appendChild(a);
                                                    a.click();
                                                    a.remove();
                                                })
                                                .catch(() => {});
                                        }}
                                        style={{ padding: '8px 20px', borderRadius: '8px', border: 'none', background: '#E0AA3E', color: '#000', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <Download size={14} /> Save to Device
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PatientFilePage;
