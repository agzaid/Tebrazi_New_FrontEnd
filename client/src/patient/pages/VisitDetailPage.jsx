import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    ArrowLeft, FileText, Stethoscope, User, Calendar, CheckCircle, Clock,
    Send, Hash, Printer, Heart, Shield, MessageCircle, Pill, FlaskConical, Download,
} from 'lucide-react';
import patientApi from '../patientApi';
import toast from '../../utils/toast';
import LoadingSpinner from '../../components/LoadingSpinner';

const SOAP_SECTIONS = [
    { key: 'subjective', label: 'Your Symptoms', icon: '💬', color: '#3b82f6' },
    { key: 'objective', label: 'Examination Findings', icon: '🩺', color: '#22c55e' },
    { key: 'assessment', label: 'Diagnosis', icon: '📊', color: '#f59e0b' },
    { key: 'plan', label: 'Your Treatment Plan', icon: '💊', color: '#a855f7' },
];

const VITALS_FIELDS = [
    { key: 'sys', label: 'Systolic BP', unit: 'mmHg', color: '#ef4444' },
    { key: 'dia', label: 'Diastolic BP', unit: 'mmHg', color: '#f97316' },
    { key: 'hr', label: 'Heart Rate', unit: 'bpm', color: '#ec4899' },
    { key: 'temp', label: 'Temperature', unit: '°C', color: '#f59e0b' },
    { key: 'spo2', label: 'SpO₂', unit: '%', color: '#3b82f6' },
    { key: 'weight', label: 'Weight', unit: 'kg', color: '#8b5cf6' },
    { key: 'height', label: 'Height', unit: 'cm', color: '#64748b' },
];

/** Rewrites clinical third-person prose into second person for the patient. */
const humanize = (text) => {
    if (!text) return '';
    return text
        .replace(/\bThe patient was\b/gi, 'You were')
        .replace(/\bPatient was\b/gi, 'You were')
        .replace(/\bThe patient is\b/gi, 'You are')
        .replace(/\bPatient is\b/gi, 'You are')
        .replace(/\bThe patient has\b/gi, 'You have')
        .replace(/\bPatient has\b/gi, 'You have')
        .replace(/\bThe patient reports\b/gi, 'You reported')
        .replace(/\bPatient reports\b/gi, 'You reported')
        .replace(/\bThe patient denies\b/gi, 'You denied')
        .replace(/\bPatient denies\b/gi, 'You denied')
        .replace(/\bThe patient presents\b/gi, 'You presented')
        .replace(/\bPatient presents\b/gi, 'You presented')
        .replace(/\bThe patient also\b/gi, 'You also')
        .replace(/\bPatient also\b/gi, 'You also')
        .replace(/\b(He|She) was\b/g, 'You were')
        .replace(/\b(he|she) was\b/g, 'you were')
        .replace(/\b(He|She) is\b/g, 'You are')
        .replace(/\b(he|she) is\b/g, 'you are')
        .replace(/\b(He|She) has\b/g, 'You have')
        .replace(/\b(he|she) has\b/g, 'you have')
        .replace(/\bThe patient\b/gi, 'You')
        .replace(/\bPatient\b/g, 'You')
        .replace(/\bpatient\b/g, 'you');
};

const card = {
    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
    border: '1px solid var(--border)', padding: '24px', marginBottom: '20px',
};

/**
 * VisitDetailPage — one visit, as the patient sees it.
 *
 * Everything is read-only except the patient's own notes & questions, which are
 * saved with `PUT /visits/{id}/feedback`. Sections the doctor chose not to share
 * are not rendered at all.
 */
const VisitDetailPage = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { t } = useTranslation();

    const [visit, setVisit] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [vitals, setVitals] = useState({});
    const [soap, setSoap] = useState({ subjective: '', objective: '', assessment: '', plan: '' });
    const [feedback, setFeedback] = useState('');
    const [feedbackSaving, setFeedbackSaving] = useState(false);
    const [feedbackSaved, setFeedbackSaved] = useState(false);
    const [downloadingRx, setDownloadingRx] = useState(null);

    const fetchVisit = useCallback(async () => {
        try {
            const res = await patientApi.get(`/visits/${id}`);
            const v = res.data;
            setVisit(v);

            const match = (v.rawNotes || '').match(/##VITALS##(.+?)##END_VITALS##/s);
            if (match) {
                try { setVitals(JSON.parse(match[1])); } catch { setVitals({}); }
            }
            setSoap({
                subjective: v.subjective || '', objective: v.objective || '',
                assessment: v.assessment || '', plan: v.plan || '',
            });
            setFeedback(v.patientFeedback || '');
            setFeedbackSaved(!!v.patientFeedback);
            setError('');
        } catch (err) {
            setError(err.response?.data?.error || t('visitDetail.loadFailed', 'Failed to load this visit'));
        } finally {
            setLoading(false);
        }
    }, [id, t]);

    useEffect(() => { fetchVisit(); }, [fetchVisit]);

    const handleSaveFeedback = async () => {
        setFeedbackSaving(true);
        try {
            await patientApi.put(`/visits/${id}/feedback`, { feedback });
            setFeedbackSaved(true);
            toast.success(t('visitDetail.noteSaved', 'Your note was saved'));
        } catch (err) {
            setError(err.response?.data?.error || t('visitDetail.noteFailed', 'Failed to save your note'));
        } finally {
            setFeedbackSaving(false);
        }
    };

    const handleOpenRx = async (rxId) => {
        setDownloadingRx(rxId);
        try {
            const res = await patientApi.get(`/prescriptions/${rxId}/pdf`, { responseType: 'text' });
            const win = window.open('', '_blank');
            if (win) {
                win.document.write(res.data);
                win.document.close();
            } else {
                const blob = new Blob([res.data], { type: 'text/html' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `prescription-${rxId}.html`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
        } catch (err) {
            toast.error(err.response?.data?.error || t('visitDetail.rxFailed', 'Failed to open the prescription'));
        } finally {
            setDownloadingRx(null);
        }
    };

    if (loading) return <LoadingSpinner message={t('visitDetail.loading', 'Loading visit details...')} />;

    if (!visit) {
        return (
            <div style={{ padding: '2rem', maxWidth: 900, margin: '0 auto' }}>
                <button onClick={() => navigate('/visit-inbox')} style={{
                    display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none',
                    color: 'var(--text-muted)', cursor: 'pointer', padding: 0, fontSize: '0.85rem', marginBottom: 16,
                }}><ArrowLeft size={16} /> {t('visitDetail.back', 'Back to My Visits')}</button>
                <div style={{ ...card, textAlign: 'center' }}>
                    <FileText size={44} color="var(--text-muted)" style={{ marginBottom: 12 }} />
                    <h3 style={{ color: 'var(--text-main)', margin: '0 0 8px' }}>{t('visitDetail.notFound', 'Visit not found')}</h3>
                    <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.88rem' }}>{error}</p>
                </div>
            </div>
        );
    }

    const isCompleted = visit.status === 'COMPLETED';
    const shared = Array.isArray(visit.sharedSections) ? visit.sharedSections : null;
    const hasVitals = VITALS_FIELDS.some(f => vitals[f.key] !== undefined && vitals[f.key] !== '' && vitals[f.key] !== null);
    const diagnosisCodes = Array.isArray(visit.diagnosisCodes) ? visit.diagnosisCodes : [];
    const prescriptions = visit.prescriptions || [];
    const investigations = visit.investigations || [];
    const followUpDate = visit.followUpDate ? visit.followUpDate.slice(0, 10) : '';

    const visibleSections = SOAP_SECTIONS.filter(section => {
        if (shared && !shared.includes(section.key)) return false;
        const content = soap[section.key];
        return content && content !== '(Not documented)' && content.trim() !== '—';
    });

    return (
        <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16, flexWrap: 'wrap' }}>
                <button onClick={() => navigate('/visit-inbox')} style={{
                    display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none',
                    color: 'var(--text-muted)', cursor: 'pointer', padding: 0, fontSize: '0.85rem',
                }}><ArrowLeft size={16} /> {t('visitDetail.back', 'Back to My Visits')}</button>
                {isCompleted && (
                    <button onClick={() => window.print()} style={{
                        marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px',
                        borderRadius: 8, border: '1px solid var(--border)', background: 'none',
                        color: 'var(--text-muted)', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
                    }}><Printer size={14} /> {t('visitDetail.print', 'Print')}</button>
                )}
            </div>

            {/* Header */}
            <div style={card}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 12, flexWrap: 'wrap' }}>
                    <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-main)' }}>
                        {visit.chiefComplaint || t('visitDetail.clinicalVisit', 'Clinical Visit')}
                    </h1>
                    <span style={{
                        padding: '6px 14px', borderRadius: 20, fontSize: '0.8rem', fontWeight: 600,
                        backgroundColor: isCompleted ? 'rgba(34,197,94,0.12)' : 'rgba(245,158,11,0.12)',
                        color: isCompleted ? '#22c55e' : '#f59e0b',
                        display: 'flex', alignItems: 'center', gap: 4,
                    }}>
                        {isCompleted ? <CheckCircle size={14} /> : <Clock size={14} />}
                        {isCompleted ? t('visitDetail.completed', 'Completed') : t('visitDetail.inProgress', 'In Progress')}
                    </span>
                </div>
                <div style={{ display: 'flex', gap: 20, fontSize: '0.8rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Stethoscope size={14} /> Dr. {visit.physician?.user?.displayName}
                    </span>
                    {visit.subprofile && (
                        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <User size={14} />
                            <span style={{
                                fontSize: '0.7rem', fontWeight: 600, padding: '2px 8px', borderRadius: 6,
                                backgroundColor: 'rgba(168,85,247,0.1)', border: '1px solid rgba(168,85,247,0.25)', color: '#a855f7',
                            }}>{t('visitDetail.for', 'for')} {visit.subprofile.name} ({visit.subprofile.relation})</span>
                        </span>
                    )}
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Calendar size={14} /> {new Date(visit.visitDate).toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' })}
                    </span>
                    {visit.clinic?.name && (
                        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><FileText size={14} /> {visit.clinic.name}</span>
                    )}
                </div>
            </div>

            {error && (
                <div style={{
                    padding: '12px 16px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: 8,
                    color: '#fca5a5', marginBottom: 16, fontSize: '0.9rem',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
                }}>
                    <span>{error}</span>
                    <button onClick={() => setError('')} style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer', fontSize: '1.1rem' }}>×</button>
                </div>
            )}

            {/* Vitals */}
            {hasVitals && (
                <div style={card}>
                    <h2 style={{ margin: '0 0 16px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Heart size={18} color="#ef4444" /> {t('visitDetail.vitals', 'Vitals')}
                    </h2>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 12 }}>
                        {VITALS_FIELDS.filter(f => vitals[f.key] !== undefined && vitals[f.key] !== '' && vitals[f.key] !== null).map(f => (
                            <div key={f.key}>
                                <label style={{ display: 'block', marginBottom: 4, fontSize: '0.7rem', fontWeight: 700, color: f.color, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                    {f.label}
                                </label>
                                <div style={{
                                    padding: '8px 10px', borderRadius: 8, backgroundColor: 'var(--bg-input)',
                                    fontSize: '0.9rem', color: 'var(--text-main)', borderLeft: `3px solid ${f.color}`,
                                }}>{vitals[f.key]} {f.unit}</div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Visit summary */}
            <div style={card}>
                <h2 style={{ margin: '0 0 12px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    📋 {t('visitDetail.summary', 'Visit Summary')}
                    {shared && (
                        <span style={{
                            fontSize: '0.68rem', padding: '2px 8px', borderRadius: 6,
                            backgroundColor: 'rgba(139,92,246,0.1)', color: '#8b5cf6', fontWeight: 600,
                            display: 'inline-flex', alignItems: 'center', gap: 4,
                        }}><Shield size={11} /> {t('visitDetail.sharedByDoctor', 'Shared by your doctor')}</span>
                    )}
                </h2>
                <p style={{ margin: '0 0 16px', fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {t('visitDetail.summaryHint', "Here's a summary of your visit. If you have questions, leave a note below for your doctor.")}
                </p>

                {visibleSections.length === 0 ? (
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                        {t('visitDetail.noSummary', 'Your doctor has not shared a written summary for this visit yet.')}
                    </div>
                ) : visibleSections.map(section => (
                    <div key={section.key} style={{ marginBottom: 16 }}>
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8,
                            fontSize: '0.9rem', fontWeight: 600, color: section.color,
                        }}>
                            <span style={{ fontSize: '1rem' }}>{section.icon}</span>
                            {t(`visitDetail.section.${section.key}`, section.label)}
                        </div>
                        <div style={{
                            padding: '14px 16px', backgroundColor: 'var(--bg-input)', borderRadius: 10,
                            fontSize: '0.9rem', color: 'var(--text-main)', whiteSpace: 'pre-wrap',
                            lineHeight: 1.7, borderLeft: `3px solid ${section.color}`,
                        }}>{humanize(soap[section.key])}</div>
                    </div>
                ))}
            </div>

            {/* Diagnosis codes */}
            {diagnosisCodes.length > 0 && (
                <div style={card}>
                    <h2 style={{ margin: '0 0 12px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Hash size={18} color="#3b82f6" /> {t('visitDetail.diagnosisCodes', 'Diagnosis Codes (ICD-10)')}
                    </h2>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {diagnosisCodes.map((c, i) => (
                            <span key={c.code || i} style={{
                                display: 'flex', flexDirection: 'column', padding: '8px 12px', borderRadius: 8,
                                border: '1px solid rgba(59,130,246,0.25)', backgroundColor: 'rgba(59,130,246,0.04)', maxWidth: 260,
                            }}>
                                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#3b82f6' }}>{c.code}</span>
                                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.3 }}>{c.description}</span>
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {/* Investigations */}
            {investigations.length > 0 && (
                <div style={card}>
                    <h2 style={{ margin: '0 0 12px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <FlaskConical size={18} color="#a855f7" /> {t('visitDetail.investigations', 'Tests & Investigations')}
                    </h2>
                    <div style={{ display: 'grid', gap: 8 }}>
                        {investigations.map((inv, i) => (
                            <div key={inv.id || i} style={{
                                padding: '10px 14px', borderRadius: 8, backgroundColor: 'var(--bg-input)',
                                border: '1px solid var(--border)',
                            }}>
                                <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-main)' }}>
                                    {inv.testName || inv.name}
                                    {inv.status && (
                                        <span style={{ marginLeft: 8, fontSize: '0.65rem', fontWeight: 700, padding: '2px 8px', borderRadius: 8, backgroundColor: 'rgba(168,85,247,0.1)', color: '#a855f7' }}>
                                            {inv.status}
                                        </span>
                                    )}
                                </div>
                                {(inv.notes || inv.result) && (
                                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 3, whiteSpace: 'pre-wrap' }}>
                                        {inv.result || inv.notes}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Prescriptions */}
            {prescriptions.length > 0 && (
                <div style={card}>
                    <h2 style={{ margin: '0 0 12px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Pill size={18} color="#22c55e" /> {t('visitDetail.prescriptions', 'Prescriptions')}
                    </h2>
                    <div style={{ display: 'grid', gap: 10 }}>
                        {prescriptions.map(rx => {
                            const meds = Array.isArray(rx.medications) ? rx.medications : [];
                            return (
                                <div key={rx.id} style={{ padding: '12px 14px', borderRadius: 10, backgroundColor: 'var(--bg-input)', border: '1px solid var(--border)' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: meds.length ? 8 : 0, flexWrap: 'wrap' }}>
                                        <span style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-main)' }}>
                                            {meds.length} {t('visitDetail.medications', 'medication(s)')}
                                            {rx.status && <span style={{ marginLeft: 8, fontSize: '0.68rem', fontWeight: 700, padding: '2px 8px', borderRadius: 8, backgroundColor: 'rgba(34,197,94,0.1)', color: '#22c55e' }}>{rx.status}</span>}
                                        </span>
                                        <button onClick={() => handleOpenRx(rx.id)} disabled={downloadingRx === rx.id} style={{
                                            display: 'flex', alignItems: 'center', gap: 5, padding: '5px 12px', borderRadius: 7,
                                            border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)',
                                            fontSize: '0.74rem', fontWeight: 600, cursor: downloadingRx === rx.id ? 'wait' : 'pointer',
                                        }}><Download size={12} /> {downloadingRx === rx.id ? t('common.opening', 'Opening...') : t('visitDetail.rxPdf', 'Prescription PDF')}</button>
                                    </div>
                                    {meds.length > 0 && (
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                            {meds.map((m, i) => (
                                                <span key={i} style={{
                                                    display: 'flex', alignItems: 'center', gap: 5, padding: '5px 12px', borderRadius: 8,
                                                    backgroundColor: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.15)',
                                                    fontSize: '0.78rem', color: 'var(--text-main)',
                                                    textDecoration: m.stoppedAt ? 'line-through' : 'none', opacity: m.stoppedAt ? 0.6 : 1,
                                                }}>
                                                    <Pill size={11} color="#22c55e" />
                                                    <strong>{m.drugName}</strong>
                                                    {m.dosage && <span style={{ color: 'var(--text-muted)' }}>{m.dosage}</span>}
                                                    {m.frequency && <span style={{ color: 'var(--text-muted)' }}>· {m.frequency}</span>}
                                                    {m.duration && <span style={{ color: 'var(--text-muted)' }}>· {m.duration}</span>}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Follow-up */}
            {(followUpDate || visit.followUpNotes) && (() => {
                const days = followUpDate ? Math.ceil((new Date(followUpDate) - Date.now()) / 86400000) : null;
                const color = days === null ? 'var(--border)' : days < 0 ? '#ef4444' : days <= 7 ? '#f59e0b' : '#22c55e';
                return (
                    <div style={{ ...card, border: `1px solid ${days === null ? 'var(--border)' : `${color}55`}` }}>
                        <h2 style={{ margin: '0 0 12px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <Calendar size={18} color={followUpDate ? '#f59e0b' : 'var(--text-muted)'} /> {t('visitDetail.followUp', 'Follow-up')}
                            {days !== null && (
                                <span style={{ fontSize: '0.7rem', padding: '2px 10px', borderRadius: 12, backgroundColor: `${color}26`, color, fontWeight: 700 }}>
                                    {days < 0 ? `${Math.abs(days)}d OVERDUE` : days === 0 ? 'TODAY' : days === 1 ? 'TOMORROW' : `in ${days} days`}
                                </span>
                            )}
                        </h2>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                            <div>
                                <div style={{ marginBottom: 4, fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('visitDetail.followUpDate', 'Follow-up date')}</div>
                                <div style={{ fontSize: '0.9rem', color: 'var(--text-main)', fontWeight: 600 }}>
                                    {followUpDate ? new Date(followUpDate).toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' }) : '—'}
                                </div>
                            </div>
                            <div>
                                <div style={{ marginBottom: 4, fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('visitDetail.notes', 'Notes')}</div>
                                <div style={{ fontSize: '0.9rem', color: 'var(--text-main)' }}>{visit.followUpNotes || '—'}</div>
                            </div>
                        </div>
                        {isCompleted && followUpDate && (
                            <button onClick={() => navigate('/appointments')} style={{
                                marginTop: 12, width: '100%', padding: '10px 18px', borderRadius: 8,
                                border: '1px solid rgba(224,170,62,0.3)', backgroundColor: 'rgba(224,170,62,0.06)',
                                color: 'var(--primary, #E0AA3E)', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                            }}><Calendar size={16} /> {t('visitDetail.bookFollowUp', 'Book Follow-up Appointment')}</button>
                        )}
                    </div>
                );
            })()}

            {/* Patient notes & questions */}
            {isCompleted && (
                <div style={{ ...card, border: `1px solid ${feedback ? 'rgba(139,92,246,0.2)' : 'var(--border)'}` }}>
                    <h2 style={{ margin: '0 0 12px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <MessageCircle size={18} color="#8b5cf6" /> {t('visitDetail.yourNotes', 'Your Notes & Questions')}
                        {visit.patientFeedbackAt && (
                            <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                                · {new Date(visit.patientFeedbackAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                            </span>
                        )}
                    </h2>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '0 0 10px' }}>
                        {t('visitDetail.notesHint', 'Leave notes or questions about this visit for your physician to review.')}
                    </p>
                    <textarea
                        value={feedback}
                        onChange={e => { setFeedback(e.target.value); setFeedbackSaved(false); }}
                        placeholder={t('visitDetail.notesPlaceholder', 'e.g. I have a question about the dosage of my new medication...')}
                        rows={4}
                        style={{
                            width: '100%', padding: 12, borderRadius: 8,
                            border: `1px solid ${feedbackSaved ? 'rgba(34,197,94,0.3)' : 'var(--border)'}`,
                            backgroundColor: 'var(--bg-input)', color: 'var(--text-main)',
                            fontSize: '0.9rem', outline: 'none', resize: 'vertical',
                            fontFamily: 'inherit', boxSizing: 'border-box', lineHeight: 1.6,
                        }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8, gap: 8, alignItems: 'center' }}>
                        {feedbackSaved && <span style={{ fontSize: '0.75rem', color: '#22c55e', fontWeight: 500 }}>✓ {t('common.saved', 'Saved')}</span>}
                        <button
                            onClick={handleSaveFeedback}
                            disabled={feedbackSaving || !feedback.trim()}
                            style={{
                                padding: '8px 18px', borderRadius: 8, border: 'none', backgroundColor: '#8b5cf6',
                                color: '#fff', fontSize: '0.82rem', fontWeight: 600,
                                cursor: feedbackSaving ? 'wait' : 'pointer',
                                display: 'flex', alignItems: 'center', gap: 6,
                                opacity: !feedback.trim() || feedbackSaving ? 0.5 : 1,
                            }}
                        >
                            <Send size={13} /> {feedbackSaving ? t('common.saving', 'Saving...') : t('visitDetail.saveNote', 'Save Note')}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default VisitDetailPage;
