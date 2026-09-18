import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
    ArrowLeft, Phone, Mail, Calendar, Pill, Stethoscope,
    ClipboardList, FileText, ChevronRight, Clock, Beaker,
    MessageSquare, Image as ImageIcon, Activity, Loader2,
    ExternalLink, Eye, Download, Send, Check, Play, DollarSign,
    Trash2
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import { useClinic } from '../contexts/ClinicContext';

const fmtDate = (d, opts) => d ? new Date(d).toLocaleDateString('en-US', opts || { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
const fmtDateTime = (d) => d ? new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';
const toDiagnosisArray = (d) => {
    if (!d) return [];
    if (Array.isArray(d)) return d.map(item => typeof item === 'object' ? (item.description || item.code || '') : String(item)).filter(Boolean);
    if (typeof d === 'string') return [d];
    if (typeof d === 'object') return [d.description || d.code || ''].filter(Boolean);
    return [String(d)];
};

const PatientFilePage = () => {
    const { id } = useParams();
    const patientId = id;
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const subprofileId = searchParams.get('subprofileId');
    const [chart, setChart] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Active filter: 'visits' | 'rx' | 'lab' | 'images'
    const [activeFilter, setActiveFilter] = useState('visits');

    // Selected visit for detail view (only used in 'visits' filter)
    const [selectedVisitId, setSelectedVisitId] = useState(null);
    const [visitDetail, setVisitDetail] = useState(null);
    const [loadingDetail, setLoadingDetail] = useState(false);

    // Intake form
    const [intakeSent, setIntakeSent] = useState(false);
    const [sendingIntake, setSendingIntake] = useState(false);

    // Start visit
    const { activeClinic } = useClinic();
    const [startingVisit, setStartingVisit] = useState(false);

    // Remove patient
    const [showRemovePatient, setShowRemovePatient] = useState(false);
    const [removingPatient, setRemovingPatient] = useState(false);

    const handleRemovePatient = async () => {
        setRemovingPatient(true);
        try {
            await api.delete(`/connections/${patientId}`);
            navigate('/connections');
        } catch (err) {
            console.error('Failed to remove patient:', err);
        } finally {
            setRemovingPatient(false);
            setShowRemovePatient(false);
        }
    };

    useEffect(() => {
        const url = subprofileId
            ? `/connections/clinic-patients/${id}/full-chart?subprofileId=${subprofileId}`
            : `/connections/clinic-patients/${id}/full-chart`;
        api.get(url)
            .then(r => setChart(r.data))
            .catch(e => setError(e.response?.data?.error || 'Failed to load patient chart'))
            .finally(() => setLoading(false));
    }, [id, subprofileId]);

    // Auto-select the first visit
    useEffect(() => {
        if (chart?.visits?.length > 0 && !selectedVisitId) {
            handleSelectVisit(chart.visits[0]);
        }
    }, [chart]);

    const handleSelectVisit = async (visit) => {
        setSelectedVisitId(visit.id);
        setLoadingDetail(true);
        try {
            const res = await api.get(`/visits/${visit.id}`);
            setVisitDetail(res.data);
        } catch {
            setVisitDetail(visit);
        } finally {
            setLoadingDetail(false);
        }
    };

    if (loading) return <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}><LoadingSpinner /></div>;
    if (error) return (
        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <p style={{ fontSize: '1.1rem', marginBottom: '16px' }}>{error}</p>
            <button onClick={() => navigate(-1)} style={{ padding: '10px 24px', background: '#E0AA3E', color: '#000', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}>Go Back</button>
        </div>
    );
    if (!chart) return null;

    const { demographics: d, visits, medications, investigations, documents } = chart;

    // Derive imaging data: documents with IMAGING category + investigations with imaging types
    const imagingTypes = ['IMAGING', 'X-RAY', 'CT', 'MRI', 'ULTRASOUND', 'OCT'];
    const imagingDocs = (documents || []).filter(doc => doc.category === 'IMAGING');
    const imagingInvestigations = (investigations || []).filter(inv => imagingTypes.includes(inv.type?.toUpperCase()));
    const allImages = [
        ...imagingDocs.map(doc => ({ ...doc, source: 'document' })),
        ...imagingInvestigations.filter(inv => inv.resultUrl).map(inv => ({ ...inv, source: 'investigation', title: inv.name, fileUrl: inv.resultUrl, category: 'IMAGING' })),
    ];

    // Group medications by prescriptionId for the Rx view
    const rxGrouped = {};
    (medications || []).forEach(m => {
        const key = m.prescriptionId || m.visitDate;
        if (!rxGrouped[key]) rxGrouped[key] = { visitDate: m.visitDate, status: m.status, meds: [] };
        rxGrouped[key].meds.push(m);
    });
    const rxList = Object.values(rxGrouped).sort((a, b) => new Date(b.visitDate) - new Date(a.visitDate));

    // Feature filter icons
    const filters = [
        { key: 'visits', icon: Stethoscope, label: 'Visits', color: '#22c55e', count: visits.length },
        { key: 'rx', icon: Pill, label: 'Rx', color: '#3b82f6', count: medications?.length || 0 },
        { key: 'lab', icon: Beaker, label: 'Lab', color: '#f59e0b', count: investigations?.length || 0 },
        { key: 'images', icon: ImageIcon, label: 'Images', color: '#a855f7', count: allImages.length },
    ];

    const statusDot = (status) => {
        switch (status) {
            case 'COMPLETED': return '#22c55e';
            case 'IN_PROGRESS': return '#3b82f6';
            case 'CANCELLED': return '#ef4444';
            default: return '#9ca3af';
        }
    };

    const isFullWidth = activeFilter !== 'visits';

    return (
        <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '20px 24px' }}>
            {/* Back */}
            <button onClick={() => navigate(-1)} style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.82rem', marginBottom: '14px', padding: 0 }}>
                <ArrowLeft size={16} /> Back
            </button>

            {/* ── Patient Header ── */}
            <div style={{
                backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border)',
                padding: '20px 24px', marginBottom: '16px',
                display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap',
            }}>
                {/* Avatar */}
                <div style={{
                    width: 52, height: 52, borderRadius: '50%',
                    background: 'linear-gradient(135deg, rgba(224,170,62,0.15), rgba(224,170,62,0.05))',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '1.4rem', fontWeight: '800', color: '#E0AA3E', flexShrink: 0,
                }}>{d.name?.charAt(0) || '?'}</div>

                {/* Name + info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <h1 style={{ margin: 0, fontSize: '1.3rem', fontWeight: '700', color: 'var(--text-primary)' }}>{d.name}</h1>
                        {d.subprofile && (
                            <span style={{
                                fontSize: '0.68rem', padding: '2px 10px', borderRadius: 8,
                                background: 'rgba(168,85,247,0.1)', color: '#a855f7', fontWeight: 600,
                            }}>{d.subprofile.relation}</span>
                        )}
                        {/* Send Intake Form */}
                        {!d.isClinicPatient && (
                            <button
                                onClick={async () => {
                                    setSendingIntake(true);
                                    try {
                                        await api.post('/intake-form/send', { patientUserId: id });
                                        setIntakeSent(true);
                                        setTimeout(() => setIntakeSent(false), 4000);
                                    } catch (e) {
                                        alert(e.response?.data?.error || 'Failed to send');
                                    } finally {
                                        setSendingIntake(false);
                                    }
                                }}
                                disabled={sendingIntake || intakeSent}
                                title="Send intake form to patient"
                                style={{
                                    display: 'flex', alignItems: 'center', gap: 4,
                                    padding: '3px 10px', borderRadius: 8,
                                    border: intakeSent ? '1px solid rgba(34,197,94,0.3)' : '1px solid var(--border)',
                                    background: intakeSent ? 'rgba(34,197,94,0.08)' : 'none',
                                    color: intakeSent ? '#22c55e' : 'var(--text-muted)',
                                    fontSize: '0.68rem', fontWeight: 600, cursor: sendingIntake ? 'wait' : 'pointer',
                                    transition: 'all 150ms',
                                }}
                            >
                                {intakeSent ? <><Check size={11} /> Sent!</> : <><Send size={11} /> Intake Form</>}
                            </button>
                        )}
                        {/* Remove Patient */}
                        <button
                            onClick={() => setShowRemovePatient(true)}
                            title="Remove Patient"
                            style={{
                                display: 'flex', alignItems: 'center', gap: 4,
                                padding: '3px 10px', borderRadius: 8,
                                border: '1px solid rgba(239,68,68,0.25)',
                                background: 'rgba(239,68,68,0.06)',
                                color: '#ef4444',
                                fontSize: '0.68rem', fontWeight: 600, cursor: 'pointer',
                                transition: 'all 150ms',
                            }}
                            onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(239,68,68,0.12)'; e.currentTarget.style.borderColor = 'rgba(239,68,68,0.4)'; }}
                            onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'rgba(239,68,68,0.06)'; e.currentTarget.style.borderColor = 'rgba(239,68,68,0.25)'; }}
                        >
                            <Trash2 size={11} /> Remove Patient
                        </button>
                    </div>
                    <div style={{ display: 'flex', gap: '14px', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px', flexWrap: 'wrap' }}>
                        {d.subprofile && (
                            <span style={{ color: '#a855f7' }}>via {d.parentName}</span>
                        )}
                        {d.phone && <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><Phone size={12} /> {d.phone}</span>}
                        {d.email && <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><Mail size={12} /> {d.email}</span>}
                        {d.gender && <span>{d.gender === 'MALE' ? '♂' : '♀'} {d.gender}</span>}
                    </div>
                </div>

                {/* Filter icons + Message */}
                <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                    {filters.map(f => {
                        const isActive = activeFilter === f.key;
                        return (
                            <button
                                key={f.key}
                                onClick={() => setActiveFilter(f.key)}
                                title={`${f.label} (${f.count})`}
                                style={{
                                    width: 48, height: 48, borderRadius: '12px',
                                    border: isActive ? `2px solid ${f.color}` : '1px solid var(--border)',
                                    backgroundColor: isActive ? `${f.color}15` : 'var(--bg-page)',
                                    color: f.color, cursor: 'pointer',
                                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                                    gap: 1, transition: 'all 150ms', position: 'relative',
                                }}
                                onMouseEnter={e => { if (!isActive) { e.currentTarget.style.borderColor = f.color; e.currentTarget.style.backgroundColor = `${f.color}08`; } }}
                                onMouseLeave={e => { if (!isActive) { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.backgroundColor = 'var(--bg-page)'; } }}
                            >
                                <f.icon size={18} />
                                <span style={{ fontSize: '0.5rem', fontWeight: 700 }}>{f.label}</span>
                                {f.count > 0 && (
                                    <span style={{
                                        position: 'absolute', top: -4, right: -4,
                                        minWidth: 16, height: 16, borderRadius: 8,
                                        backgroundColor: f.color, color: '#fff',
                                        fontSize: '0.58rem', fontWeight: 700,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        padding: '0 4px',
                                    }}>{f.count}</span>
                                )}
                            </button>
                        );
                    })}
                    {/* Start Visit — instant action */}
                    <button
                        onClick={async () => {
                            if (!activeClinic?.id) { alert('Please select a clinic first'); return; }
                            setStartingVisit(true);
                            try {
                                const res = await api.post('/visits', {
                                    clinicId: activeClinic.id,
                                    patientUserId: d.isClinicPatient ? undefined : id,
                                    clinicPatientId: d.isClinicPatient ? id : undefined,
                                    subprofileId: subprofileId || undefined,
                                });
                                navigate(`/visits/${res.data.id}`);
                            } catch (e) {
                                alert(e.response?.data?.error || 'Failed to start visit');
                            } finally {
                                setStartingVisit(false);
                            }
                        }}
                        disabled={startingVisit}
                        title="Start Visit"
                        style={{
                            width: 48, height: 48, borderRadius: '12px',
                            border: '2px solid #E0AA3E',
                            backgroundColor: 'rgba(224,170,62,0.1)',
                            color: '#E0AA3E', cursor: startingVisit ? 'wait' : 'pointer',
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                            gap: 1, transition: 'all 150ms',
                        }}
                        onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.2)'; }}
                        onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.1)'; }}
                    >
                        {startingVisit ? <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /> : <Play size={18} />}
                        <span style={{ fontSize: '0.5rem', fontWeight: 700 }}>Visit</span>
                    </button>
                    {/* Billing */}
                    <button
                        onClick={() => navigate(`/patients/${id}/billing`)}
                        title="Billing"
                        style={{
                            width: 48, height: 48, borderRadius: '12px',
                            border: '1px solid var(--border)',
                            backgroundColor: 'var(--bg-page)',
                            color: '#22c55e', cursor: 'pointer',
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                            gap: 1, transition: 'all 150ms',
                        }}
                        onMouseEnter={e => { e.currentTarget.style.borderColor = '#22c55e'; e.currentTarget.style.backgroundColor = 'rgba(34,197,94,0.08)'; }}
                        onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.backgroundColor = 'var(--bg-page)'; }}
                    >
                        <DollarSign size={18} />
                        <span style={{ fontSize: '0.5rem', fontWeight: 700 }}>Billing</span>
                    </button>
                    {/* Message — stays as navigation */}
                    <button
                        onClick={() => navigate('/messages')}
                        title="Message"
                        style={{
                            width: 48, height: 48, borderRadius: '12px',
                            border: '1px solid var(--border)',
                            backgroundColor: 'var(--bg-page)',
                            color: '#14b8a6', cursor: 'pointer',
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                            gap: 1, transition: 'all 150ms',
                        }}
                        onMouseEnter={e => { e.currentTarget.style.borderColor = '#14b8a6'; e.currentTarget.style.backgroundColor = 'rgba(20,184,166,0.08)'; }}
                        onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.backgroundColor = 'var(--bg-page)'; }}
                    >
                        <MessageSquare size={18} />
                        <span style={{ fontSize: '0.5rem', fontWeight: 700 }}>Message</span>
                    </button>
                </div>
            </div>

            {/* ── Content Area ── */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: isFullWidth ? '1fr' : '340px 1fr',
                gap: '16px', minHeight: '60vh',
            }}>

                {/* ══════════ LEFT — Visit Timeline (only in 'visits' mode) ══════════ */}
                {!isFullWidth && (
                    <div style={{
                        backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border)',
                        padding: '16px', overflow: 'auto', maxHeight: 'calc(100vh - 240px)',
                    }}>
                        <h3 style={{
                            fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-muted)',
                            textTransform: 'uppercase', letterSpacing: '0.5px', margin: '0 0 14px 0',
                            display: 'flex', alignItems: 'center', gap: '6px',
                        }}>
                            <ClipboardList size={14} color="#E0AA3E" /> Visits ({visits.length})
                        </h3>

                        {visits.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-dim)' }}>
                                <ClipboardList size={32} style={{ opacity: 0.3, marginBottom: 8 }} />
                                <div style={{ fontSize: '0.85rem' }}>No visits yet</div>
                            </div>
                        ) : (
                            <div style={{ position: 'relative' }}>
                                <div style={{ position: 'absolute', left: '7px', top: 8, bottom: 8, width: '2px', background: 'rgba(224,170,62,0.12)', borderRadius: 1 }} />
                                {visits.map((v) => {
                                    const isSelected = selectedVisitId === v.id;
                                    return (
                                        <div
                                            key={v.id}
                                            onClick={() => handleSelectVisit(v)}
                                            style={{
                                                display: 'flex', gap: '12px', cursor: 'pointer',
                                                padding: '10px 12px', marginBottom: '2px',
                                                borderRadius: '10px', position: 'relative',
                                                backgroundColor: isSelected ? 'rgba(224,170,62,0.06)' : 'transparent',
                                                border: isSelected ? '1px solid rgba(224,170,62,0.2)' : '1px solid transparent',
                                                transition: 'all 120ms',
                                            }}
                                            onMouseEnter={e => { if (!isSelected) e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.03)'; }}
                                            onMouseLeave={e => { if (!isSelected) e.currentTarget.style.backgroundColor = 'transparent'; }}
                                        >
                                            <div style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: statusDot(v.status), border: '2px solid var(--bg-surface)', flexShrink: 0, marginTop: 4, zIndex: 1 }} />
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>{fmtDateTime(v.visitDate)}</div>
                                                <div style={{ fontSize: '0.85rem', fontWeight: isSelected ? 700 : 600, color: isSelected ? '#E0AA3E' : 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {v.chiefComplaint || 'Visit'}
                                                </div>
                                                {(() => {
                                                    const dxs = toDiagnosisArray(v.diagnosis);
                                                    if (dxs.length === 0) return null;
                                                    return (
                                                        <div style={{ display: 'flex', gap: '3px', marginTop: '3px', flexWrap: 'wrap' }}>
                                                            {dxs.slice(0, 2).map((dx, j) => (
                                                                <span key={j} style={{ fontSize: '0.62rem', padding: '1px 6px', borderRadius: 5, background: 'rgba(224,170,62,0.06)', color: '#E0AA3E', fontWeight: 500 }}>{dx}</span>
                                                            ))}
                                                            {dxs.length > 2 && <span style={{ fontSize: '0.62rem', color: 'var(--text-dim)' }}>+{dxs.length - 2}</span>}
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                            <ChevronRight size={14} color={isSelected ? '#E0AA3E' : 'var(--text-dim)'} style={{ flexShrink: 0, marginTop: 4 }} />
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* ══════════ RIGHT — Content Panel ══════════ */}
                <div style={{
                    backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border)',
                    padding: '24px', overflow: 'auto', maxHeight: 'calc(100vh - 240px)',
                }}>

                    {/* ──── VISITS Detail View ──── */}
                    {activeFilter === 'visits' && (
                        <>
                            {loadingDetail ? (
                                <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem 0' }}>
                                    <Loader2 size={28} color="#E0AA3E" style={{ animation: 'spin 1s linear infinite' }} />
                                </div>
                            ) : !visitDetail ? (
                                <EmptyState icon={FileText} title="Select a visit" subtitle="Click on a visit in the timeline to see its details here." />
                            ) : (
                                <div>
                                    {/* Visit header */}
                                    <div style={{ marginBottom: '20px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                                            <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                                                {visitDetail.chiefComplaint || 'Visit'}
                                            </h2>
                                            <StatusBadge status={visitDetail.status} />
                                        </div>
                                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                            {fmtDate(visitDetail.visitDate)} · {visitDetail.clinic?.name || visitDetail.clinicName || ''}
                                        </div>
                                    </div>

                                    {/* Diagnosis */}
                                    {(() => {
                                        const detailDxs = toDiagnosisArray(visitDetail.diagnosis);
                                        if (detailDxs.length === 0) return null;
                                        return (
                                            <div style={{ marginBottom: '20px' }}>
                                                <div style={sectionLabel}>Diagnosis</div>
                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                                    {detailDxs.map((dx, i) => (
                                                        <span key={i} style={{ fontSize: '0.78rem', padding: '4px 12px', borderRadius: 8, backgroundColor: 'rgba(224,170,62,0.08)', border: '1px solid rgba(224,170,62,0.2)', color: '#E0AA3E', fontWeight: 600 }}>{dx}</span>
                                                    ))}
                                                </div>
                                            </div>
                                        );
                                    })()}

                                    {/* SOAP Notes */}
                                    {[
                                        { key: 'subjective', label: 'Subjective', emoji: '🗣️' },
                                        { key: 'objective', label: 'Objective', emoji: '🔍' },
                                        { key: 'assessment', label: 'Assessment', emoji: '📋' },
                                        { key: 'plan', label: 'Plan', emoji: '📝' },
                                    ].map(section => {
                                        const content = visitDetail[section.key];
                                        if (!content) return null;
                                        return (
                                            <div key={section.key} style={{ marginBottom: '18px' }}>
                                                <div style={sectionLabel}>{section.emoji} {section.label}</div>
                                                <div style={{ fontSize: '0.84rem', color: 'var(--text-primary)', lineHeight: 1.7, padding: '12px 16px', borderRadius: 10, backgroundColor: 'var(--bg-page)', border: '1px solid var(--border)', whiteSpace: 'pre-wrap' }}>{content}</div>
                                            </div>
                                        );
                                    })}

                                    {/* Prescriptions */}
                                    {visitDetail.prescriptions?.length > 0 && (
                                        <div style={{ marginBottom: '18px' }}>
                                            <div style={sectionLabel}><Pill size={14} /> Prescriptions</div>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                                {visitDetail.prescriptions.map((rx, i) => (
                                                    <RxCard key={i} rx={rx} />
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Investigations */}
                                    {visitDetail.investigations?.length > 0 && (
                                        <div style={{ marginBottom: '18px' }}>
                                            <div style={sectionLabel}><Beaker size={14} /> Lab & Investigations</div>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                                {visitDetail.investigations.map((inv, i) => (
                                                    <InvCard key={i} inv={inv} />
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Follow-up */}
                                    {visitDetail.followUpDate && (
                                        <div style={{ padding: '12px 16px', borderRadius: 10, backgroundColor: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.12)' }}>
                                            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#3b82f6', marginBottom: 3, display: 'flex', alignItems: 'center', gap: 5 }}>
                                                <Clock size={13} /> Follow-up
                                            </div>
                                            <div style={{ fontSize: '0.84rem', color: 'var(--text-primary)' }}>{fmtDate(visitDetail.followUpDate)}</div>
                                            {visitDetail.followUpNotes && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 3 }}>{visitDetail.followUpNotes}</div>}
                                        </div>
                                    )}
                                </div>
                            )}
                        </>
                    )}

                    {/* ──── RX (Prescriptions) View ──── */}
                    {activeFilter === 'rx' && (
                        <div>
                            <h3 style={{ ...sectionLabel, fontSize: '0.85rem', marginBottom: 16 }}>
                                <Pill size={16} color="#3b82f6" /> All Prescriptions ({medications?.length || 0} medications)
                            </h3>
                            {rxList.length === 0 ? (
                                <EmptyState icon={Pill} title="No prescriptions" subtitle="No medications have been prescribed for this patient yet." />
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                    {rxList.map((group, gi) => (
                                        <div key={gi} style={{
                                            padding: '16px 18px', borderRadius: 12,
                                            backgroundColor: 'var(--bg-page)', border: '1px solid var(--border)',
                                        }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                                                    {fmtDate(group.visitDate)}
                                                </div>
                                                <StatusBadge status={group.status} />
                                            </div>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                                {group.meds.map((m, mi) => (
                                                    <div key={mi} style={{
                                                        padding: '10px 14px', borderRadius: 10,
                                                        backgroundColor: 'rgba(59,130,246,0.04)',
                                                        border: '1px solid rgba(59,130,246,0.1)',
                                                    }}>
                                                        <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                                            {m.drugName || m.name || 'Medication'}
                                                        </div>
                                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
                                                            {[m.dosage, m.frequency, m.duration].filter(Boolean).join(' · ')}
                                                        </div>
                                                        {m.instructions && (
                                                            <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginTop: 3, fontStyle: 'italic' }}>
                                                                {m.instructions}
                                                            </div>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ──── LAB (Investigations) View ──── */}
                    {activeFilter === 'lab' && (
                        <div>
                            <h3 style={{ ...sectionLabel, fontSize: '0.85rem', marginBottom: 16 }}>
                                <Beaker size={16} color="#f59e0b" /> All Labs & Investigations ({investigations?.length || 0})
                            </h3>
                            {(investigations || []).length === 0 ? (
                                <EmptyState icon={Beaker} title="No investigations" subtitle="No lab tests or investigations have been ordered for this patient yet." />
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    {[...(investigations || [])].sort((a, b) => new Date(b.visitDate || b.requestedAt) - new Date(a.visitDate || a.requestedAt)).map((inv, i) => (
                                        <div key={i} style={{
                                            padding: '14px 18px', borderRadius: 12,
                                            backgroundColor: 'var(--bg-page)', border: '1px solid var(--border)',
                                            display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
                                        }}>
                                            <div style={{ flex: 1 }}>
                                                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 3 }}>
                                                    {inv.name}
                                                </div>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                                                    {inv.type} · {fmtDate(inv.visitDate || inv.requestedAt, { month: 'short', day: 'numeric' })}
                                                </div>
                                                {inv.resultNotes && (
                                                    <div style={{
                                                        fontSize: '0.78rem', color: 'var(--text-primary)', lineHeight: 1.5,
                                                        padding: '8px 12px', marginTop: 6, borderRadius: 8,
                                                        backgroundColor: 'rgba(34,197,94,0.04)', border: '1px solid rgba(34,197,94,0.12)',
                                                        whiteSpace: 'pre-wrap',
                                                    }}>
                                                        {inv.resultNotes}
                                                    </div>
                                                )}
                                                {inv.resultUrl && (
                                                    <a href={inv.resultUrl} target="_blank" rel="noreferrer" style={{
                                                        display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 6,
                                                        fontSize: '0.75rem', color: '#3b82f6', textDecoration: 'none', fontWeight: 600,
                                                    }}>
                                                        <Eye size={12} /> View Result
                                                    </a>
                                                )}
                                            </div>
                                            <StatusBadge status={inv.status} />
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ──── IMAGES View ──── */}
                    {activeFilter === 'images' && (
                        <div>
                            <h3 style={{ ...sectionLabel, fontSize: '0.85rem', marginBottom: 16 }}>
                                <ImageIcon size={16} color="#a855f7" /> Images & Radiology ({allImages.length})
                            </h3>
                            {allImages.length === 0 ? (
                                <EmptyState icon={ImageIcon} title="No images" subtitle="No imaging records or radiology files found for this patient." />
                            ) : (
                                <div style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                                    gap: '12px',
                                }}>
                                    {allImages.map((img, i) => (
                                        <div key={i} style={{
                                            padding: '14px', borderRadius: 12,
                                            backgroundColor: 'var(--bg-page)', border: '1px solid var(--border)',
                                            transition: 'border-color 150ms', cursor: 'pointer',
                                        }}
                                            onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(168,85,247,0.4)'}
                                            onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
                                            onClick={() => img.fileUrl && window.open(img.fileUrl.startsWith('http') ? img.fileUrl : `${api.defaults.baseURL?.replace('/api', '')}${img.fileUrl}`, '_blank')}
                                        >
                                            {/* Thumbnail area */}
                                            <div style={{
                                                width: '100%', height: 100, borderRadius: 8, marginBottom: 10,
                                                backgroundColor: 'rgba(168,85,247,0.06)',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                overflow: 'hidden',
                                            }}>
                                                {img.fileType?.startsWith('image/') ? (
                                                    <img
                                                        src={img.fileUrl?.startsWith('http') ? img.fileUrl : `${api.defaults.baseURL?.replace('/api', '')}${img.fileUrl}`}
                                                        alt={img.title}
                                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                    />
                                                ) : (
                                                    <ImageIcon size={28} color="#a855f7" style={{ opacity: 0.4 }} />
                                                )}
                                            </div>
                                            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                {img.title || img.name || 'Image'}
                                            </div>
                                            <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>
                                                {img.type && <span>{img.type} · </span>}
                                                {fmtDate(img.createdAt || img.visitDate || img.requestedAt, { month: 'short', day: 'numeric' })}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Remove Patient Confirmation Modal */}
            {showRemovePatient && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 9999, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                    <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: 16, padding: 28, maxWidth: 420, width: '90%', border: '1px solid var(--border)', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                            <div style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: 'rgba(239,68,68,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <Trash2 size={20} color="#ef4444" />
                            </div>
                            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>Remove Patient?</h3>
                        </div>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', lineHeight: 1.6, margin: '0 0 20px' }}>
                            This will <strong style={{ color: '#ef4444' }}>remove this patient</strong> from your patient list. Their records will remain but you will no longer have access.
                        </p>
                        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                            <button onClick={() => setShowRemovePatient(false)} style={{ padding: '10px 20px', borderRadius: 9, border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
                            <button onClick={handleRemovePatient} disabled={removingPatient} style={{ padding: '10px 24px', borderRadius: 9, border: 'none', backgroundColor: '#ef4444', color: '#fff', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Trash2 size={14} /> {removingPatient ? 'Removing...' : 'Remove Patient'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <style>{`
                @keyframes spin {
                    to { transform: rotate(360deg); }
                }
            `}</style>
        </div>
    );
};

// ── Shared Components ──

const sectionLabel = {
    fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)',
    textTransform: 'uppercase', letterSpacing: '0.5px',
    marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6,
};

const StatusBadge = ({ status }) => {
    const colors = {
        COMPLETED: '#22c55e', SIGNED: '#22c55e', DISPENSED: '#22c55e',
        IN_PROGRESS: '#3b82f6', DRAFT: '#9ca3af',
        REQUESTED: '#f59e0b', PENDING: '#f59e0b',
        CANCELLED: '#ef4444', DENIED: '#ef4444',
        SENT: '#14b8a6', CONFIRMED: '#14b8a6',
        ARCHIVED: '#6b7280',
    };
    const color = colors[status] || '#9ca3af';
    return (
        <span style={{
            fontSize: '0.65rem', fontWeight: 700, padding: '2px 8px', borderRadius: 8,
            backgroundColor: `${color}15`, color, textTransform: 'uppercase', letterSpacing: '0.3px',
        }}>{status}</span>
    );
};

const EmptyState = ({ icon: Icon, title, subtitle }) => (
    <div style={{ textAlign: 'center', padding: '4rem 1rem', color: 'var(--text-dim)' }}>
        <Icon size={40} style={{ opacity: 0.3, marginBottom: 12 }} />
        <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>{title}</div>
        <div style={{ fontSize: '0.8rem' }}>{subtitle}</div>
    </div>
);

const RxCard = ({ rx }) => {
    const meds = Array.isArray(rx.medications) ? rx.medications : (typeof rx.medications === 'object' && rx.medications ? [rx.medications] : []);
    return (
        <div style={{ padding: '10px 14px', borderRadius: 10, backgroundColor: 'rgba(59,130,246,0.04)', border: '1px solid rgba(59,130,246,0.12)' }}>
            {meds.map((m, i) => (
                <div key={i} style={{ marginBottom: i < meds.length - 1 ? 6 : 0 }}>
                    <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)' }}>{m.drugName || m.name || rx.medication || 'Medication'}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>{[m.dosage, m.frequency, m.duration].filter(Boolean).join(' · ')}</div>
                </div>
            ))}
            {meds.length === 0 && <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)' }}>{rx.medication || rx.drugName || rx.name || 'Prescription'}</div>}
        </div>
    );
};

const InvCard = ({ inv }) => (
    <div style={{
        padding: '10px 14px', borderRadius: 10,
        backgroundColor: 'rgba(245,158,11,0.04)', border: '1px solid rgba(245,158,11,0.12)',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    }}>
        <div>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>{inv.name}</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{inv.type}</div>
        </div>
        <StatusBadge status={inv.status} />
    </div>
);

export default PatientFilePage;
