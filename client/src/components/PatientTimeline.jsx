import React, { useState, useEffect } from 'react';
import {
    X, Calendar, Clock, FileText, ChevronRight, ChevronLeft,
    Stethoscope, Pill, AlertCircle, CheckCircle2, Loader2
} from 'lucide-react';
import api from '../services/api';

/**
 * PatientTimeline — Side panel showing a patient's visit history.
 * When you click a visit, it slides to a detail view showing the SOAP note.
 *
 * Props:
 *   - patient: { id, displayName, phone, email }
 *   - onClose: () => void
 */
const PatientTimeline = ({ patient, onClose }) => {
    const [visits, setVisits] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedVisit, setSelectedVisit] = useState(null);
    const [loadingVisit, setLoadingVisit] = useState(false);

    // Fetch visit history for this patient
    useEffect(() => {
        if (!patient?.id) return;
        setLoading(true);
        api.get(`/visits/patient/${patient.id}`)
            .then(r => setVisits(r.data || []))
            .catch(() => setVisits([]))
            .finally(() => setLoading(false));
    }, [patient?.id]);

    const handleSelectVisit = async (v) => {
        setSelectedVisit(v);
        setLoadingVisit(true);
        try {
            const res = await api.get(`/visits/${v.id}`);
            setSelectedVisit(res.data);
        } catch {
            // Keep the list-level data
        } finally {
            setLoadingVisit(false);
        }
    };

    const formatDate = (d) => {
        if (!d) return '';
        return new Date(d).toLocaleDateString('en-US', {
            weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'
        });
    };

    const formatTime = (d) => {
        if (!d) return '';
        return new Date(d).toLocaleTimeString('en-US', {
            hour: '2-digit', minute: '2-digit', hour12: true
        });
    };

    const statusColor = (status) => {
        switch (status) {
            case 'COMPLETED': return { bg: 'rgba(34,197,94,0.1)', color: '#22c55e', label: 'Completed' };
            case 'IN_PROGRESS': return { bg: 'rgba(59,130,246,0.1)', color: '#3b82f6', label: 'In Progress' };
            case 'CANCELLED': return { bg: 'rgba(239,68,68,0.1)', color: '#ef4444', label: 'Cancelled' };
            default: return { bg: 'rgba(156,163,175,0.1)', color: '#9ca3af', label: status || 'Unknown' };
        }
    };

    return (
        <>
        {/* Backdrop */}
        <div
            onClick={onClose}
            style={{
                position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                backgroundColor: 'rgba(0,0,0,0.4)', zIndex: 999,
                animation: 'fadeIn 200ms ease',
            }}
        />
        <div style={{
            position: 'fixed', top: 0, right: 0, bottom: 0,
            width: '480px', maxWidth: '100vw',
            backgroundColor: 'var(--bg-surface)',
            borderLeft: '1px solid var(--border)',
            boxShadow: '-8px 0 32px rgba(0,0,0,0.3)',
            zIndex: 1000, display: 'flex', flexDirection: 'column',
            animation: 'slideInRight 200ms ease',
        }}>
            {/* Header */}
            <div style={{
                padding: '18px 20px', borderBottom: '1px solid var(--border)',
                display: 'flex', alignItems: 'center', gap: 12,
            }}>
                {selectedVisit ? (
                    <button onClick={() => setSelectedVisit(null)} style={{
                        background: 'none', border: 'none', color: 'var(--text-muted)',
                        cursor: 'pointer', padding: 4, display: 'flex',
                    }}>
                        <ChevronLeft size={20} />
                    </button>
                ) : null}
                <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {selectedVisit ? 'Visit Details' : patient?.displayName}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {selectedVisit
                            ? formatDate(selectedVisit.visitDate)
                            : `${visits.length} visit${visits.length !== 1 ? 's' : ''}`
                        }
                    </div>
                </div>
                <button onClick={onClose} style={{
                    background: 'none', border: 'none', color: 'var(--text-muted)',
                    cursor: 'pointer', padding: 4, display: 'flex',
                }}>
                    <X size={20} />
                </button>
            </div>

            {/* Content */}
            <div style={{ flex: 1, overflow: 'auto', padding: '16px 20px' }}>
                {loading || loadingVisit ? (
                    <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem 0' }}>
                        <Loader2 size={28} color="#E0AA3E" style={{ animation: 'spin 1s linear infinite' }} />
                    </div>
                ) : selectedVisit ? (
                    /* ── Visit Detail View ── */
                    <div>
                        {/* Status + Chief Complaint */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                            {(() => {
                                const s = statusColor(selectedVisit.status);
                                return <span style={{
                                    fontSize: '0.72rem', fontWeight: 700, padding: '3px 10px',
                                    borderRadius: 12, backgroundColor: s.bg, color: s.color,
                                }}>{s.label}</span>;
                            })()}
                            {selectedVisit.chiefComplaint && (
                                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                                    {selectedVisit.chiefComplaint}
                                </span>
                            )}
                        </div>

                        {/* Diagnosis */}
                        {(() => {
                            const dxs = toDiagnosisArray(selectedVisit.diagnosis);
                            if (dxs.length === 0) return null;
                            return (
                                <div style={{ marginBottom: 18 }}>
                                    <div style={sectionLabel}>Diagnosis</div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                        {dxs.map((d, i) => (
                                            <span key={i} style={{
                                                fontSize: '0.78rem', padding: '4px 10px', borderRadius: 8,
                                                backgroundColor: 'rgba(224,170,62,0.08)', border: '1px solid rgba(224,170,62,0.2)',
                                                color: '#E0AA3E', fontWeight: 600,
                                            }}>{d}</span>
                                        ))}
                                    </div>
                                </div>
                            );
                        })()}

                        {/* SOAP Sections */}
                        {[
                            { key: 'subjective', label: 'Subjective', icon: '🗣️' },
                            { key: 'objective', label: 'Objective', icon: '🔍' },
                            { key: 'assessment', label: 'Assessment', icon: '📋' },
                            { key: 'plan', label: 'Plan', icon: '📝' },
                        ].map(section => {
                            const content = selectedVisit[section.key];
                            if (!content) return null;
                            return (
                                <div key={section.key} style={{ marginBottom: 18 }}>
                                    <div style={sectionLabel}>{section.icon} {section.label}</div>
                                    <div style={{
                                        fontSize: '0.82rem', color: 'var(--text-primary)',
                                        lineHeight: 1.65, padding: '10px 14px', borderRadius: 10,
                                        backgroundColor: 'var(--bg-page)', border: '1px solid var(--border)',
                                        whiteSpace: 'pre-wrap',
                                    }}>{content}</div>
                                </div>
                            );
                        })}

                        {/* Prescriptions */}
                        {selectedVisit.prescriptions?.length > 0 && (
                            <div style={{ marginBottom: 18 }}>
                                <div style={sectionLabel}><Pill size={14} /> Prescriptions</div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    {selectedVisit.prescriptions.map((rx, i) => (
                                        <div key={i} style={{
                                            padding: '10px 14px', borderRadius: 10,
                                            backgroundColor: 'rgba(168,85,247,0.05)',
                                            border: '1px solid rgba(168,85,247,0.15)',
                                        }}>
                                            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                                {rx.medication}
                                            </div>
                                            <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: 2 }}>
                                                {[rx.dosage, rx.frequency, rx.duration].filter(Boolean).join(' · ')}
                                            </div>
                                            {rx.instructions && (
                                                <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginTop: 3, fontStyle: 'italic' }}>
                                                    {rx.instructions}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Follow-up */}
                        {selectedVisit.followUpDate && (
                            <div style={{
                                padding: '10px 14px', borderRadius: 10,
                                backgroundColor: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.15)',
                            }}>
                                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#3b82f6', marginBottom: 3 }}>
                                    Follow-up
                                </div>
                                <div style={{ fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                                    {formatDate(selectedVisit.followUpDate)}
                                </div>
                                {selectedVisit.followUpNotes && (
                                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 3 }}>
                                        {selectedVisit.followUpNotes}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                ) : visits.length === 0 ? (
                    /* ── Empty State ── */
                    <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
                        <FileText size={40} color="var(--text-dim)" style={{ marginBottom: 12 }} />
                        <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>
                            No visits yet
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                            Start a visit from the patient's chart to see their timeline here.
                        </div>
                    </div>
                ) : (
                    /* ── Visit Timeline ── */
                    <div style={{ position: 'relative' }}>
                        {/* Timeline line */}
                        <div style={{
                            position: 'absolute', left: 15, top: 8, bottom: 8,
                            width: 2, backgroundColor: 'rgba(224,170,62,0.15)', borderRadius: 1,
                        }} />

                        {visits.map((visit, i) => {
                            const s = statusColor(visit.status);
                            const isLast = i === visits.length - 1;
                            return (
                                <div
                                    key={visit.id}
                                    onClick={() => openVisit(visit)}
                                    style={{
                                        display: 'flex', gap: 14, cursor: 'pointer',
                                        padding: '12px 14px', marginLeft: 0, marginBottom: isLast ? 0 : 4,
                                        borderRadius: 10, transition: 'all 150ms',
                                        position: 'relative',
                                    }}
                                    onMouseEnter={e => {
                                        e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.04)';
                                    }}
                                    onMouseLeave={e => {
                                        e.currentTarget.style.backgroundColor = 'transparent';
                                    }}
                                >
                                    {/* Timeline dot */}
                                    <div style={{
                                        width: 10, height: 10, borderRadius: '50%',
                                        backgroundColor: s.color, border: '2px solid var(--bg-surface)',
                                        flexShrink: 0, marginTop: 5, zIndex: 1,
                                    }} />

                                    {/* Visit info */}
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                                {formatDate(visit.visitDate)}
                                            </div>
                                            <span style={{
                                                fontSize: '0.65rem', fontWeight: 700, padding: '2px 8px',
                                                borderRadius: 10, backgroundColor: s.bg, color: s.color,
                                            }}>{s.label}</span>
                                        </div>

                                        {visit.chiefComplaint && (
                                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 3 }}>
                                                {visit.chiefComplaint}
                                            </div>
                                        )}

                                        {(() => {
                                            const dxs = toDiagnosisArray(visit.diagnosis);
                                            if (dxs.length === 0) return null;
                                            return (
                                                <div style={{ display: 'flex', gap: 4, marginTop: 5, flexWrap: 'wrap' }}>
                                                    {dxs.slice(0, 3).map((d, di) => (
                                                        <span key={di} style={{
                                                            fontSize: '0.68rem', padding: '2px 7px', borderRadius: 6,
                                                            backgroundColor: 'rgba(224,170,62,0.06)', color: '#E0AA3E', fontWeight: 600,
                                                        }}>{d}</span>
                                                    ))}
                                                    {dxs.length > 3 && (
                                                        <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>
                                                            +{dxs.length - 3} more
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })()}

                                        <div style={{
                                            display: 'flex', alignItems: 'center', gap: 4,
                                            marginTop: 5, fontSize: '0.7rem', color: 'var(--text-dim)',
                                        }}>
                                            <ChevronRight size={12} /> View details
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            <style>{`
                @keyframes slideInRight {
                    from { transform: translateX(100%); }
                    to { transform: translateX(0); }
                }
                @keyframes fadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                @keyframes spin {
                    to { transform: rotate(360deg); }
                }
            `}</style>
        </div>
        </>
    );
};

const sectionLabel = {
    fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)',
    textTransform: 'uppercase', letterSpacing: '0.5px',
    marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6,
};

export default PatientTimeline;
