import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    ArrowLeft, FileText, Stethoscope, User, Calendar,
    CheckCircle, Clock, Edit3, Save, Wand2, Send,
    ClipboardList, Activity, BookOpen, Target,
    LayoutTemplate, Hash, Printer, Heart, Thermometer, Wind, Weight,
    Eye, EyeOff, Lock, Shield, MessageCircle,
    Lightbulb, Sparkles, X, AlertTriangle, ChevronDown, ChevronUp, Trash2
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import VerifiedBadge from '../components/VerifiedBadge';
import ICDCodePicker from '../components/ICDCodePicker';
import InvestigationPanel from '../components/InvestigationPanel';
import PrescriptionPanel from '../components/PrescriptionPanel';
import VoiceRecorder from '../components/VoiceRecorder';
import VisitTemplatePicker from '../components/VisitTemplatePicker';
import SpecialtyExamCard from '../components/SpecialtyExamCard';

const textareaStyle = {
    width: '100%', minHeight: '120px', padding: '12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none',
    resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box',
    lineHeight: '1.6'
};

const soapSections = [
    { key: 'subjective', label: 'Subjective', icon: ClipboardList, color: '#3b82f6', hint: 'Patient\'s symptoms, history, complaints' },
    { key: 'objective', label: 'Objective', icon: Activity, color: '#22c55e', hint: 'Examination findings, vitals, test results' },
    { key: 'assessment', label: 'Assessment', icon: BookOpen, color: '#f59e0b', hint: 'Diagnosis, clinical impression' },
    { key: 'plan', label: 'Plan', icon: Target, color: '#a855f7', hint: 'Treatment plan, follow-up, medications' },
];

const VisitDetailPage = () => {
    const { t } = useTranslation();
    const { id } = useParams();
    const navigate = useNavigate();
    const [visit, setVisit] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [generating, setGenerating] = useState(false);
    const [enhancing, setEnhancing] = useState(false);
    const [aiProvider, setAiProvider] = useState(null);
    const [aiModel, setAiModel] = useState(null);

    // Editable fields
    const [rawNotes, setRawNotes] = useState('');
    const [chiefComplaint, setChiefComplaint] = useState('');
    const [soap, setSoap] = useState({ subjective: '', objective: '', assessment: '', plan: '' });
    const [followUpDate, setFollowUpDate] = useState('');
    const [followUpNotes, setFollowUpNotes] = useState('');

    // Phase 4 — Diagnosis codes (D8)
    const [diagnosisCodes, setDiagnosisCodes] = useState([]);

    // Phase 4 — Template pickers (D9)
    const [showTemplatePicker, setShowTemplatePicker] = useState(false);
    const [showSaveAsTemplate, setShowSaveAsTemplate] = useState(false);

    // Phase B — Autosave
    const [savedAt, setSavedAt] = useState(null);
    const [saveError, setSaveError] = useState(false);
    const autoSaveTimerRef = useRef(null);
    const isFirstRender = useRef(true);

    // Phase C — Complete confirmation modal
    const [showCompleteModal, setShowCompleteModal] = useState(false);

    // M1.7 — Selective note sharing
    const [shareSelections, setShareSelections] = useState({
        subjective: true, objective: true, assessment: true, plan: true
    });

    // Phase D — Vitals
    const [vitals, setVitals] = useState({ sys: '', dia: '', hr: '', temp: '', spo2: '', weight: '', height: '' });
    const [vitalsExpanded, setVitalsExpanded] = useState(false);

    // Specialty-specific exam data
    const [specialtyData, setSpecialtyData] = useState({});
    const [requestedSpecialty, setRequestedSpecialty] = useState(null);
    const [activeSpecialtyTemplate, setActiveSpecialtyTemplate] = useState(null); // key of currently loaded template

    // M2.2 — Post-visit patient feedback
    const [patientFeedback, setPatientFeedback] = useState('');
    const [feedbackSaving, setFeedbackSaving] = useState(false);
    const [feedbackSaved, setFeedbackSaved] = useState(false);

    // Phase 3 — Clinical Decision Support
    const [cdsSuggestions, setCdsSuggestions] = useState(() => {
        try {
            const cached = localStorage.getItem(`tebrazi_cds_${id}`);
            if (cached) {
                const parsed = JSON.parse(cached);
                // Only use cache if less than 1 hour old
                if (parsed.savedAt && (Date.now() - new Date(parsed.savedAt).getTime()) < 3600000) {
                    return parsed.suggestions || [];
                }
            }
        } catch {}
        return [];
    });
    const [cdsLoading, setCdsLoading] = useState(false);
    const [cdsProvider, setCdsProvider] = useState(() => {
        try {
            const cached = localStorage.getItem(`tebrazi_cds_${id}`);
            if (cached) {
                const parsed = JSON.parse(cached);
                if (parsed.savedAt && (Date.now() - new Date(parsed.savedAt).getTime()) < 3600000) {
                    return parsed.provider || null;
                }
            }
        } catch {}
        return null;
    });
    const [cdsExpanded, setCdsExpanded] = useState(true);
    const [dismissedCds, setDismissedCds] = useState([]);

    // Phase 3 — ICD-10 Auto-Coder
    const [suggestedCodes, setSuggestedCodes] = useState([]);
    const [codesLoading, setCodesLoading] = useState(false);
    const [codesProvider, setCodesProvider] = useState(null);

    const fetchVisit = useCallback(async () => {
        try {
            const res = await api.get(`/visits/${id}`);
            const v = res.data;
            setVisit(v);
            // Phase D: parse ##VITALS## block out of rawNotes
            const rawFull = v.rawNotes || '';
            const vitalMatch = rawFull.match(/##VITALS##(.+?)##END_VITALS##\n?/s);
            if (vitalMatch) {
                try { setVitals(JSON.parse(vitalMatch[1])); } catch {}
            }
            setRawNotes(rawFull.replace(/##VITALS##.+?##END_VITALS##\n?/s, ''));
            setChiefComplaint(v.chiefComplaint || '');
            setSoap({ subjective: v.subjective || '', objective: v.objective || '', assessment: v.assessment || '', plan: v.plan || '' });
            setFollowUpDate(v.followUpDate ? v.followUpDate.slice(0, 10) : '');
            setFollowUpNotes(v.followUpNotes || '');
            // M2.2: load patient feedback
            setPatientFeedback(v.patientFeedback || '');
            setFeedbackSaved(!!v.patientFeedback);
            setDiagnosisCodes(v.diagnosisCodes || []);
            setSpecialtyData(v.specialtyData || {});
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load visit');
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => { fetchVisit(); }, [fetchVisit]);

    // Phase B: autoSave helper
    const autoSave = useCallback(async (notes, cc, soapData, vitalsData, fuDate, fuNotes, codes, specData) => {
        try {
            // If visit is completed, only send follow-up fields
            if (visit?.status === 'COMPLETED') {
                await api.put(`/visits/${id}`, {
                    followUpDate: fuDate || null,
                    followUpNotes: fuNotes
                });
            } else {
                const hasVitals = Object.values(vitalsData).some(v => v !== '');
                const fullNotes = hasVitals
                    ? `##VITALS##${JSON.stringify(vitalsData)}##END_VITALS##\n${notes}`
                    : notes;
                const hasSpecData = specData && Object.values(specData).some(v => v !== '' && v !== null && v !== undefined);
                await api.put(`/visits/${id}`, {
                    rawNotes: fullNotes,
                    chiefComplaint: cc,
                    followUpDate: fuDate || null,
                    followUpNotes: fuNotes,
                    diagnosisCodes: codes,
                    ...(hasSpecData ? { specialtyData: specData } : {}),
                    ...soapData
                });
            }
            setSavedAt(new Date());
            setSaveError(false);
        } catch { setSaveError(true); }
    }, [id, visit?.status]);

    // Phase B: debounce effect — 3s after any content change
    // Watches ALL editable fields including followUpDate, followUpNotes, diagnosisCodes
    useEffect(() => {
        if (isFirstRender.current) { isFirstRender.current = false; return; }
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = setTimeout(() => {
            autoSave(rawNotes, chiefComplaint, soap, vitals, followUpDate, followUpNotes, diagnosisCodes, specialtyData);
        }, 3000);
        return () => clearTimeout(autoSaveTimerRef.current);
    }, [rawNotes, chiefComplaint, soap, vitals, followUpDate, followUpNotes, diagnosisCodes, specialtyData, autoSave]);

    const handleSave = async () => {
        setSaving(true);
        clearTimeout(autoSaveTimerRef.current); // cancel pending autosave
        try {
            const hasVitals = Object.values(vitals).some(v => v !== '');
            const fullNotes = hasVitals
                ? `##VITALS##${JSON.stringify(vitals)}##END_VITALS##\n${rawNotes}`
                : rawNotes;
            const hasSpecData = specialtyData && Object.values(specialtyData).some(v => v !== '' && v !== null && v !== undefined);
            await api.put(`/visits/${id}`, {
                rawNotes: fullNotes, chiefComplaint, followUpDate, followUpNotes,
                diagnosisCodes,
                ...(hasSpecData ? { specialtyData } : {}),
                ...soap
            });
            setSavedAt(new Date());
            setSaveError(false);
            setError('');
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to save');
        } finally {
            setSaving(false);
        }
    };

    const handleGenerateSOAP = async (enhance = false) => {
        // Save ALL visit data first (including specialtyData so server sees it)
        const hasVitals = Object.values(vitals).some(v => v !== '');
        const fullNotes = hasVitals
            ? `##VITALS##${JSON.stringify(vitals)}##END_VITALS##\n${rawNotes}`
            : rawNotes;
        const hasSpecData = specialtyData && Object.values(specialtyData).some(v => v !== '' && v !== null && v !== undefined);
        await api.put(`/visits/${id}`, {
            rawNotes: fullNotes, chiefComplaint,
            ...(hasSpecData ? { specialtyData } : {}),
        });
        if (enhance) { setEnhancing(true); } else { setGenerating(true); }
        setAiProvider(null);
        setAiModel(null);
        try {
            // Send the CURRENTLY LOADED template key (from SpecialtyExamCard)
            const res = await api.post(`/visits/${id}/generate-soap`, {
                enhance,
                specialtyKey: activeSpecialtyTemplate || specialtyData?.__templateKey || null
            });
            setSoap({
                subjective: res.data.subjective || '',
                objective: res.data.objective || '',
                assessment: res.data.assessment || '',
                plan: res.data.plan || ''
            });
            setAiProvider(res.data.aiProvider || null);
            setAiModel(res.data.aiModel || null);

            // Auto-populate specialty exam data from dictation
            if (res.data.specialtyData && typeof res.data.specialtyData === 'object') {
                setSpecialtyData(res.data.specialtyData);
                console.log('[VisitDetail] AI populated specialty fields:', Object.keys(res.data.specialtyData).filter(k => k !== '__templateKey').length);
                // Only auto-load template if user doesn't already have one loaded
                if (res.data.specialtyKey && !activeSpecialtyTemplate) {
                    setRequestedSpecialty(res.data.specialtyKey);
                }
            }
        } catch (err) {
            const errMsg = err.response?.data?.message || err.response?.data?.error || 'Failed to generate SOAP';
            setError(errMsg);
        } finally {
            setGenerating(false);
            setEnhancing(false);
        }
    };

    // Phase 1D: Handle voice transcript
    const handleTranscript = useCallback((data) => {
        if (data.transcript) {
            setRawNotes(prev => {
                const updated = prev ? prev + '\n\n' + data.transcript : data.transcript;
                // Immediately save — don't wait for debounce (prevents data loss on refresh)
                clearTimeout(autoSaveTimerRef.current);
                autoSave(updated, chiefComplaint, soap, vitals, followUpDate, followUpNotes, diagnosisCodes, specialtyData);
                return updated;
            });
        }
    }, [autoSave, chiefComplaint, soap, vitals, followUpDate, followUpNotes, diagnosisCodes, specialtyData]);

    // Phase C: open modal instead of window.confirm
    const handleComplete = () => setShowCompleteModal(true);

    // Delete visit
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const handleDeleteVisit = async () => {
        setDeleting(true);
        try {
            await api.delete(`/visits/${id}`);
            navigate('/visit-inbox', { replace: true });
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to delete visit');
            setShowDeleteModal(false);
        } finally { setDeleting(false); }
    };

    const confirmComplete = async () => {
        setShowCompleteModal(false);
        try {
            await handleSave();
            // M1.7: Send selected sharing sections
            const sharedSections = Object.entries(shareSelections)
                .filter(([, v]) => v)
                .map(([k]) => k);
            await api.put(`/visits/${id}/complete`, { sharedSections });
            fetchVisit();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to complete');
        }
    };

    // Phase 4 — Apply template (D9)
    const handleApplyTemplate = (template) => {
        if (template.chiefComplaint) setChiefComplaint(template.chiefComplaint);
        setSoap({
            subjective: template.subjective || '',
            objective: template.objective || '',
            assessment: template.assessment || '',
            plan: template.plan || ''
        });
        setShowTemplatePicker(false);
        // Increment usage count (fire and forget)
        api.put(`/templates/visits/${template.id}/use`).catch(() => {});
    };

    // Phase 3 — Fetch CDS suggestions
    const handleGetCDS = async () => {
        setCdsLoading(true);
        setCdsProvider(null);
        try {
            const res = await api.post('/clinical-support/suggestions', {
                visitId: id,
                currentSoap: {
                    chiefComplaint,
                    subjective: soap.subjective,
                    objective: soap.objective,
                    assessment: soap.assessment,
                    plan: soap.plan,
                    rawNotes,
                },
            }, { timeout: 90000 });
            setCdsSuggestions(res.data.suggestions || []);
            setCdsProvider(res.data.aiProvider || null);
            setDismissedCds([]);
            setCdsExpanded(true);
            // G6: Persist suggestions so they survive page refresh
            try {
                localStorage.setItem(`tebrazi_cds_${id}`, JSON.stringify({
                    suggestions: res.data.suggestions || [],
                    provider: res.data.aiProvider || null,
                    savedAt: new Date().toISOString(),
                }));
            } catch {}
        } catch (err) {
            if (err.code === 'ECONNABORTED') {
                setError('Analysis timed out. Try again with simpler notes.');
            } else {
                setError(err.response?.data?.error || 'Failed to get CDS suggestions');
            }
        } finally {
            setCdsLoading(false);
        }
    };

    const handleDismissCds = (index) => {
        setDismissedCds(prev => [...prev, index]);
    };

    // Phase 3 — Fetch ICD-10 suggestions
    const handleSuggestCodes = async () => {
        setCodesLoading(true);
        setCodesProvider(null);
        try {
            const res = await api.post(`/visits/${id}/suggest-codes`);
            setSuggestedCodes(res.data.suggestedCodes || []);
            setCodesProvider(res.data.aiProvider || null);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to suggest codes');
        } finally {
            setCodesLoading(false);
        }
    };

    const handleAcceptCode = (code) => {
        const already = diagnosisCodes.some(c => c.code === code.code);
        if (!already) {
            setDiagnosisCodes(prev => [...prev, { code: code.code, description: code.description }]);
        }
    };

    if (loading) return <LoadingSpinner message="Loading visit details..." />;
    if (!visit) return <div style={{ padding: '2rem', color: 'var(--text-muted)' }}>{error || 'Visit not found'}</div>;

    const isPhysician = visit.isPhysician;
    const isCompleted = visit.status === 'COMPLETED';

    return (
        <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
            {/* Back */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '16px' }}>
                <button onClick={() => navigate('/visits')} style={{
                    display: 'flex', alignItems: 'center', gap: '6px', background: 'none',
                    border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0,
                    fontSize: '0.85rem'
                }}><ArrowLeft size={16} /> Back to Visits</button>
                {visit.isPhysician && (visit.clinicPatientId || visit.patientUserId) && (
                    <button onClick={() => navigate(`/patients/${visit.clinicPatientId || visit.patientUserId}`)} style={{
                        display: 'flex', alignItems: 'center', gap: '6px', background: 'none',
                        border: 'none', color: '#3b82f6', cursor: 'pointer', padding: 0,
                        fontSize: '0.85rem', fontWeight: 600
                    }}><User size={14} /> Patient File →</button>
                )}
            </div>

            {/* Header & Status */}
            <div style={{
                backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                border: '1px solid var(--border)', padding: '24px', marginBottom: '20px'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                    <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                        {chiefComplaint || 'Clinical Visit'}
                    </h1>
                    <span style={{
                        padding: '6px 14px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: '600',
                        backgroundColor: isCompleted ? 'rgba(34,197,94,0.12)' : 'rgba(245,158,11,0.12)',
                        color: isCompleted ? '#22c55e' : '#f59e0b',
                        display: 'flex', alignItems: 'center', gap: '4px'
                    }}>
                        {isCompleted ? <CheckCircle size={14} /> : <Clock size={14} />}
                        {isCompleted ? 'Completed' : 'In Progress'}
                    </span>
                </div>

                <div style={{ display: 'flex', gap: '20px', fontSize: '0.8rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Stethoscope size={14} /> Dr. {visit.physician?.user?.displayName}
                        <VerifiedBadge verified={visit.physician?.verified} />
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <User size={14} /> {visit.patientUser?.displayName}
                        {visit.subprofile && (
                            <span style={{
                                fontSize: '0.7rem', fontWeight: 600,
                                padding: '2px 8px', borderRadius: 6,
                                backgroundColor: 'rgba(168,85,247,0.1)',
                                border: '1px solid rgba(168,85,247,0.25)',
                                color: '#a855f7', marginLeft: 4
                            }}>→ for {visit.subprofile.name} ({visit.subprofile.relation})</span>
                        )}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Calendar size={14} /> {new Date(visit.visitDate).toLocaleDateString()}
                    </span>
                    {visit.clinic && (
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <FileText size={14} /> {visit.clinic.name}
                        </span>
                    )}
                </div>
            </div>

            {error && (
                <div style={{
                    padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                    color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem'
                }}>{error}<button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button></div>
            )}

            {/* Raw Notes (physician editable) */}
            {isPhysician && (
                <div style={{
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)', padding: '24px', marginBottom: '20px'
                }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                        <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Edit3 size={18} color="#E0AA3E" /> Raw Notes
                            {/* Phase B: autosave indicator */}
                            {!isCompleted && savedAt && !saveError && (
                                <span style={{ fontSize: '0.68rem', color: '#22c55e', fontWeight: 600, marginLeft: 4 }}>
                                    ✓ Autosaved · {savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                            )}
                            {!isCompleted && saveError && (
                                <span style={{ fontSize: '0.68rem', color: '#f59e0b', fontWeight: 600, marginLeft: 4 }}>⚠ Unsaved</span>
                            )}
                        </h2>
                        {!isCompleted && (
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                {/* Phase 4 — Template buttons */}
                                <button onClick={() => setShowTemplatePicker(true)} style={{
                                    display: 'flex', alignItems: 'center', gap: '5px', padding: '7px 14px',
                                    borderRadius: '8px', border: '1px solid var(--border)',
                                    backgroundColor: 'transparent', color: 'var(--text-primary)',
                                    fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer'
                                }}>
                                    <LayoutTemplate size={14} /> Load Template
                                </button>
                                <button onClick={() => setShowSaveAsTemplate(true)} style={{
                                    display: 'flex', alignItems: 'center', gap: '5px', padding: '7px 14px',
                                    borderRadius: '8px', border: '1px solid var(--border)',
                                    backgroundColor: 'transparent', color: 'var(--text-primary)',
                                    fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer'
                                }}>
                                    <Save size={14} /> Save as Template
                                </button>
                                <button onClick={() => handleGenerateSOAP(false)} disabled={generating || enhancing || !rawNotes.trim()} style={{
                                    display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px',
                                    borderRadius: '8px', border: 'none',
                                    backgroundColor: generating ? '#888' : 'linear-gradient(135deg, #8b5cf6, #a855f7)',
                                    background: 'linear-gradient(135deg, #8b5cf6, #a855f7)',
                                    color: '#fff', fontSize: '0.8rem', fontWeight: '600',
                                    cursor: generating || enhancing || !rawNotes.trim() ? 'not-allowed' : 'pointer',
                                    opacity: generating || enhancing || !rawNotes.trim() ? 0.5 : 1
                                }}>
                                    <Wand2 size={14} /> {generating ? '✨ Generating...' : '✨ Generate SOAP'}
                                </button>
                                <button onClick={() => handleGenerateSOAP(true)} disabled={generating || enhancing || !rawNotes.trim()} title="Uses GPT-4o for more detailed, clinic-grade SOAP notes" style={{
                                    display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px',
                                    borderRadius: '8px', border: '1px solid rgba(16,185,129,0.3)',
                                    background: enhancing ? 'rgba(16,185,129,0.15)' : 'rgba(16,185,129,0.06)',
                                    color: '#10b981', fontSize: '0.78rem', fontWeight: '600',
                                    cursor: generating || enhancing || !rawNotes.trim() ? 'not-allowed' : 'pointer',
                                    opacity: generating || enhancing || !rawNotes.trim() ? 0.5 : 1
                                }}>
                                    <Sparkles size={13} /> {enhancing ? 'Enhancing...' : 'Enhance (GPT-4o)'}
                                </button>
                                {aiProvider && aiProvider !== 'template' && (
                                    <span style={{ fontSize: '0.65rem', color: '#22c55e', fontWeight: 600, alignSelf: 'center', display: 'flex', alignItems: 'center', gap: 4 }}>
                                        ✓ {aiModel || aiProvider}
                                    </span>
                                )}
                            </div>
                        )}
                    </div>

                    {!isCompleted ? (
                        <>
                            <div style={{ marginBottom: '12px' }}>
                                <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.75rem', color: 'var(--text-dim)' }}>Chief Complaint</label>
                                <input value={chiefComplaint} onChange={(e) => setChiefComplaint(e.target.value)}
                                    placeholder="Primary reason for visit"
                                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }}
                                    onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                    onBlur={(e) => e.target.style.borderColor = 'var(--border)'} />
                            </div>
                            {/* Phase 1D — Voice Recorder (Medical Scribe) */}
                            <div style={{ marginBottom: '12px' }}>
                                <VoiceRecorder visitId={id} onTranscript={handleTranscript} language={t('lang', 'en') === 'ar' ? 'ar' : undefined} />
                            </div>
                            <textarea value={rawNotes} onChange={(e) => setRawNotes(e.target.value)}
                                placeholder="Type your clinical notes here... These will be structured into SOAP format."
                                style={{ ...textareaStyle, minHeight: '160px' }}
                                onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                onBlur={(e) => e.target.style.borderColor = 'var(--border)'} />
                        </>
                    ) : (
                        <div style={{ padding: '12px', backgroundColor: 'var(--bg-page)', borderRadius: '8px', fontSize: '0.9rem', color: 'var(--text-primary)', whiteSpace: 'pre-wrap', lineHeight: '1.6' }}>
                            {rawNotes || '(No raw notes)'}
                        </div>
                    )}
                </div>
            )}

            {/* Phase D — Vitals Section (Collapsible) */}
            {(() => {
                const hasVitalsData = Object.values(vitals).some(v => v !== '');
                const vitalsFields = [
                    { key: 'sys',    label: 'Systolic BP',  unit: 'mmHg', color: '#ef4444', placeholder: '120' },
                    { key: 'dia',    label: 'Diastolic BP', unit: 'mmHg', color: '#f97316', placeholder: '80' },
                    { key: 'hr',     label: 'Heart Rate',   unit: 'bpm',  color: '#ec4899', placeholder: '72' },
                    { key: 'temp',   label: 'Temperature',  unit: '°C',   color: '#f59e0b', placeholder: '37.0' },
                    { key: 'spo2',   label: 'SpO₂',         unit: '%',    color: '#3b82f6', placeholder: '98' },
                    { key: 'weight', label: 'Weight',       unit: 'kg',   color: '#8b5cf6', placeholder: '70' },
                    { key: 'height', label: 'Height',       unit: 'cm',   color: '#64748b', placeholder: '170' },
                ];
                const filledCount = Object.values(vitals).filter(v => v !== '').length;

                // Collapsed state — show "Add Vitals" button
                if (!vitalsExpanded && !hasVitalsData) {
                    return isPhysician && !isCompleted ? (
                        <button
                            onClick={() => setVitalsExpanded(true)}
                            style={{
                                display: 'flex', alignItems: 'center', gap: '8px',
                                padding: '14px 20px', borderRadius: '12px',
                                border: '1px dashed var(--border)',
                                backgroundColor: 'transparent',
                                color: 'var(--text-muted)', cursor: 'pointer',
                                width: '100%', marginBottom: '20px',
                                fontSize: '0.88rem', fontWeight: 600,
                                transition: 'all 150ms ease'
                            }}
                            onMouseEnter={e => {
                                e.currentTarget.style.borderColor = '#ef4444';
                                e.currentTarget.style.backgroundColor = 'rgba(239,68,68,0.04)';
                                e.currentTarget.style.color = '#ef4444';
                            }}
                            onMouseLeave={e => {
                                e.currentTarget.style.borderColor = 'var(--border)';
                                e.currentTarget.style.backgroundColor = 'transparent';
                                e.currentTarget.style.color = 'var(--text-muted)';
                            }}
                        >
                            <Heart size={18} /> Add Vitals
                        </button>
                    ) : null;
                }

                // Expanded / has data — show full vitals card
                return (
                    <div style={{
                        backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                        border: '1px solid var(--border)', padding: '24px', marginBottom: '20px'
                    }}>
                        <div style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                            marginBottom: '16px'
                        }}>
                            <h2 style={{
                                margin: 0, fontSize: '1.05rem', fontWeight: '600',
                                color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px'
                            }}>
                                <Heart size={18} color="#ef4444" /> Vitals
                                {hasVitalsData && (
                                    <span style={{
                                        fontSize: '0.62rem', padding: '2px 8px', borderRadius: '10px',
                                        backgroundColor: 'rgba(239,68,68,0.1)', color: '#ef4444',
                                        fontWeight: 700
                                    }}>{filledCount}/{vitalsFields.length}</span>
                                )}
                            </h2>
                            {isPhysician && !isCompleted && !hasVitalsData && (
                                <button
                                    onClick={() => { setVitalsExpanded(false); }}
                                    style={{
                                        padding: '4px 10px', borderRadius: '6px', border: 'none',
                                        backgroundColor: 'rgba(255,255,255,0.05)',
                                        color: 'var(--text-dim)', cursor: 'pointer',
                                        fontSize: '0.75rem', fontWeight: 600
                                    }}
                                >✕ Close</button>
                            )}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px,1fr))', gap: '12px' }}>
                            {vitalsFields.map(({ key, label, unit, color, placeholder }) => (
                                <div key={key}>
                                    <label style={{ display: 'block', marginBottom: 4, fontSize: '0.7rem', fontWeight: 700, color, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</label>
                                    {isPhysician && !isCompleted ? (
                                        <div style={{ position: 'relative' }}>
                                            <input
                                                type="number" value={vitals[key]}
                                                onChange={e => setVitals(p => ({ ...p, [key]: e.target.value }))}
                                                placeholder={placeholder}
                                                style={{ width: '100%', padding: '8px 10px', paddingRight: 36, borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.9rem', boxSizing: 'border-box', outline: 'none' }}
                                                onFocus={e => e.target.style.borderColor = color}
                                                onBlur={e => e.target.style.borderColor = 'var(--border)'}
                                            />
                                            <span style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 600 }}>{unit}</span>
                                        </div>
                                    ) : (
                                        <div style={{ padding: '8px 10px', borderRadius: 8, backgroundColor: 'var(--bg-page)', fontSize: '0.9rem', color: vitals[key] ? 'var(--text-primary)' : 'var(--text-dim)', borderLeft: `3px solid ${color}` }}>
                                            {vitals[key] ? `${vitals[key]} ${unit}` : '—'}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                );
            })()}

            {/* Specialty Exam */}
            <SpecialtyExamCard
                specialtyData={specialtyData}
                onChange={setSpecialtyData}
                isCompleted={isCompleted}
                isPhysician={isPhysician}
                requestedSpecialty={requestedSpecialty}
                onRequestedSpecialtyHandled={() => setRequestedSpecialty(null)}
                onTemplateChange={setActiveSpecialtyTemplate}
            />

            {/* SOAP Notes */}
            <div style={{
                backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                border: '1px solid var(--border)', padding: '24px', marginBottom: '20px'
            }}>
                <h2 style={{ margin: '0 0 16px 0', fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {isPhysician ? 'SOAP Note' : '📋 Visit Summary'}
                    {!isPhysician && visit.sharedSections && (
                        <span style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: 6, backgroundColor: 'rgba(139,92,246,0.1)', color: '#8b5cf6', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Shield size={11} /> Shared by your doctor
                        </span>
                    )}
                </h2>

                {/* Patient-friendly descriptions */}
                {!isPhysician && (
                    <p style={{ margin: '0 0 16px', fontSize: '0.82rem', color: 'var(--text-dim)', lineHeight: '1.5' }}>
                        Here's a summary of your visit. If you have questions, use the feedback section below or message your doctor.
                    </p>
                )}

                {soapSections.map(section => {
                    // M1.7: Patient view — check if this section is shared
                    const sharedArr = visit.sharedSections;
                    const isHidden = !isPhysician && Array.isArray(sharedArr) && !sharedArr.includes(section.key);

                    // Patient-friendly labels
                    const patientLabels = {
                        subjective: { label: 'Your Symptoms', icon: '💬' },
                        objective: { label: 'Examination Findings', icon: '🩺' },
                        assessment: { label: 'Diagnosis', icon: '📊' },
                        plan: { label: 'Your Treatment Plan', icon: '💊' },
                    };

                    const sectionContent = soap[section.key];
                    const isEmpty = !sectionContent || sectionContent === '(Not documented)' || sectionContent.trim() === '—';

                    // For patients: skip hidden sections entirely (no lock icon)
                    if (!isPhysician && isHidden) return null;

                    // For patients: skip empty sections (no "(Not documented)" shown)
                    if (!isPhysician && isEmpty) return null;

                    // Patient view
                    if (!isPhysician) {
                        const friendly = patientLabels[section.key];
                        return (
                            <div key={section.key} style={{ marginBottom: '16px' }}>
                                <label style={{
                                    display: 'flex', alignItems: 'center', gap: '8px',
                                    marginBottom: '8px', fontSize: '0.9rem', fontWeight: '600',
                                    color: section.color
                                }}>
                                    <span style={{ fontSize: '1rem' }}>{friendly.icon}</span>
                                    {friendly.label}
                                </label>
                                <div style={{
                                    padding: '14px 16px', backgroundColor: 'var(--bg-page)', borderRadius: '10px',
                                    fontSize: '0.9rem', color: 'var(--text-primary)', whiteSpace: 'pre-wrap',
                                    lineHeight: '1.7', borderLeft: `3px solid ${section.color}`,
                                }}>
                                    {(() => {
                                        // Humanize: convert third-person clinical language to second-person
                                        // Process compound phrases FIRST to avoid "You was" errors
                                        let text = sectionContent;
                                        // "Patient was/is/has" → "You were/are/have"
                                        text = text.replace(/\bThe patient was\b/gi, 'You were');
                                        text = text.replace(/\bPatient was\b/gi, 'You were');
                                        text = text.replace(/\bThe patient is\b/gi, 'You are');
                                        text = text.replace(/\bPatient is\b/gi, 'You are');
                                        text = text.replace(/\bThe patient has\b/gi, 'You have');
                                        text = text.replace(/\bPatient has\b/gi, 'You have');
                                        text = text.replace(/\bThe patient reports\b/gi, 'You reported');
                                        text = text.replace(/\bPatient reports\b/gi, 'You reported');
                                        text = text.replace(/\bThe patient denies\b/gi, 'You denied');
                                        text = text.replace(/\bPatient denies\b/gi, 'You denied');
                                        text = text.replace(/\bThe patient presents\b/gi, 'You presented');
                                        text = text.replace(/\bPatient presents\b/gi, 'You presented');
                                        text = text.replace(/\bThe patient also\b/gi, 'You also');
                                        text = text.replace(/\bPatient also\b/gi, 'You also');
                                        // He/She compound
                                        text = text.replace(/\bHe was\b/g, 'You were');
                                        text = text.replace(/\bShe was\b/g, 'You were');
                                        text = text.replace(/\bhe was\b/g, 'you were');
                                        text = text.replace(/\bshe was\b/g, 'you were');
                                        text = text.replace(/\bHe is\b/g, 'You are');
                                        text = text.replace(/\bShe is\b/g, 'You are');
                                        text = text.replace(/\bhe is\b/g, 'you are');
                                        text = text.replace(/\bshe is\b/g, 'you are');
                                        text = text.replace(/\bHe has\b/g, 'You have');
                                        text = text.replace(/\bShe has\b/g, 'You have');
                                        text = text.replace(/\bhe has\b/g, 'you have');
                                        text = text.replace(/\bshe has\b/g, 'you have');
                                        // Remaining standalone "Patient"/"patient" (after compounds are handled)
                                        text = text.replace(/\bThe patient\b/gi, 'You');
                                        text = text.replace(/\bPatient\b/g, 'You');
                                        text = text.replace(/\bpatient\b/g, 'you');
                                        return text;
                                    })()}
                                </div>
                            </div>
                        );
                    }

                    // Physician view (unchanged)
                    return (
                        <div key={section.key} style={{ marginBottom: '16px' }}>
                            <label style={{
                                display: 'flex', alignItems: 'center', gap: '6px',
                                marginBottom: '6px', fontSize: '0.82rem', fontWeight: '700',
                                color: section.color, textTransform: 'uppercase', letterSpacing: '0.5px'
                            }}>
                                <section.icon size={15} />
                                {section.label}
                            </label>
                            {!isCompleted ? (
                                <textarea
                                    value={soap[section.key]}
                                    onChange={(e) => setSoap(p => ({ ...p, [section.key]: e.target.value }))}
                                    placeholder={section.hint}
                                    style={textareaStyle}
                                    onFocus={(e) => e.target.style.borderColor = section.color}
                                    onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                                />
                            ) : (
                                <div style={{
                                    padding: '12px', backgroundColor: 'var(--bg-page)', borderRadius: '8px',
                                    fontSize: '0.9rem', color: 'var(--text-primary)', whiteSpace: 'pre-wrap',
                                    lineHeight: '1.6', borderLeft: `3px solid ${section.color}`,
                                    minHeight: '40px'
                                }}>
                                    {soap[section.key] || '—'}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Razi — Patient-Specific Clinical Intelligence */}
            {isPhysician && !isCompleted && (
                <div style={{
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)', padding: '24px', marginBottom: '20px',
                    position: 'relative', overflow: 'hidden'
                }}>
                    {/* Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: cdsSuggestions.length > 0 && cdsExpanded ? '16px' : 0 }}>
                        <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Lightbulb size={18} color="#f59e0b" /> Razi
                            {cdsSuggestions.filter((_, i) => !dismissedCds.includes(i)).length > 0 && (
                                <span style={{
                                    fontSize: '0.65rem', padding: '2px 8px', borderRadius: 10,
                                    backgroundColor: 'rgba(245,158,11,0.12)', color: '#f59e0b',
                                    fontWeight: 700, marginLeft: 2
                                }}>{cdsSuggestions.filter((_, i) => !dismissedCds.includes(i)).length}</span>
                            )}
                            {cdsProvider && (
                                <span style={{ fontSize: '0.6rem', color: '#22c55e', fontWeight: 600 }}>✨ {cdsProvider}</span>
                            )}
                        </h2>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {cdsSuggestions.length > 0 && (
                                <button onClick={() => setCdsExpanded(!cdsExpanded)} style={{
                                    display: 'flex', alignItems: 'center', gap: '4px', padding: '4px 8px',
                                    borderRadius: '6px', border: 'none', background: 'none',
                                    color: 'var(--text-muted)', fontSize: '0.75rem', cursor: 'pointer'
                                }}>
                                    {cdsExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                </button>
                            )}
                            <button
                                onClick={handleGetCDS}
                                disabled={cdsLoading || (!soap.subjective && !soap.assessment && !rawNotes.trim())}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 14px',
                                    borderRadius: '8px', border: 'none',
                                    background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                                    color: '#fff', fontSize: '0.78rem', fontWeight: '600',
                                    cursor: cdsLoading ? 'not-allowed' : 'pointer',
                                    opacity: cdsLoading || (!soap.subjective && !soap.assessment && !rawNotes.trim()) ? 0.5 : 1,
                                    transition: 'all 150ms ease'
                                }}
                            >
                                <Sparkles size={13} /> {cdsLoading ? 'Analyzing...' : cdsSuggestions.length > 0 ? 'Refresh' : 'Ask Razi'}
                            </button>
                        </div>
                    </div>

                    {/* Loading state */}
                    {cdsLoading && (
                        <div style={{ textAlign: 'center', padding: '24px 0' }}>
                            <div style={{
                                width: '32px', height: '32px', margin: '0 auto 8px',
                                border: '3px solid rgba(245,158,11,0.2)', borderTopColor: '#f59e0b',
                                borderRadius: '50%', animation: 'spin 1s linear infinite'
                            }} />
                            <div style={{ fontSize: '0.82rem', color: '#f59e0b', fontWeight: 600 }}>Razi is analyzing clinical data & evidence...</div>
                        </div>
                    )}

                    {/* Suggestion Cards */}
                    {!cdsLoading && cdsExpanded && cdsSuggestions.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            {cdsSuggestions.map((s, i) => {
                                if (dismissedCds.includes(i)) return null;
                                const urgencyColors = {
                                    HIGH: { bg: 'rgba(239,68,68,0.06)', border: 'rgba(239,68,68,0.25)', text: '#ef4444', badge: '#ef4444' },
                                    MODERATE: { bg: 'rgba(245,158,11,0.06)', border: 'rgba(245,158,11,0.25)', text: '#d97706', badge: '#f59e0b' },
                                    LOW: { bg: 'rgba(34,197,94,0.06)', border: 'rgba(34,197,94,0.25)', text: '#16a34a', badge: '#22c55e' },
                                };
                                const typeIcons = {
                                    SCREENING_DUE: '🔬', DRUG_ALERT: '💊', DIFFERENTIAL: '🔍',
                                    GUIDELINE: '📋', FOLLOW_UP: '📅'
                                };
                                const c = urgencyColors[s.urgency] || urgencyColors.MODERATE;
                                return (
                                    <div key={i} style={{
                                        padding: '14px 16px', borderRadius: '10px',
                                        backgroundColor: c.bg, border: `1px solid ${c.border}`,
                                        position: 'relative', transition: 'all 200ms ease'
                                    }}>
                                        <button onClick={() => handleDismissCds(i)} style={{
                                            position: 'absolute', top: '8px', right: '8px',
                                            background: 'none', border: 'none', color: 'var(--text-dim)',
                                            cursor: 'pointer', padding: '2px', lineHeight: 1
                                        }}><X size={14} /></button>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                                            <span style={{ fontSize: '0.95rem' }}>{typeIcons[s.type] || '💡'}</span>
                                            <span style={{
                                                fontSize: '0.65rem', padding: '2px 7px', borderRadius: '6px',
                                                backgroundColor: `${c.badge}18`, color: c.badge,
                                                fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em'
                                            }}>{s.urgency}</span>
                                            <span style={{
                                                fontSize: '0.62rem', padding: '2px 6px', borderRadius: '6px',
                                                backgroundColor: 'rgba(139,92,246,0.08)', color: '#8b5cf6',
                                                fontWeight: 600
                                            }}>{s.type?.replace('_', ' ')}</span>
                                        </div>
                                        <div style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--text-primary)', marginBottom: '4px' }}>
                                            {s.title}
                                        </div>
                                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: '1.5', marginBottom: s.evidence ? '6px' : 0 }}>
                                            {s.description}
                                        </div>
                                        {s.evidence && (
                                            <div style={{ marginTop: '6px', padding: '8px 12px', borderRadius: '8px', backgroundColor: 'rgba(139,92,246,0.04)', border: '1px solid rgba(139,92,246,0.12)' }}>
                                                <div style={{ fontSize: '0.75rem', color: '#8b5cf6', fontWeight: 600, lineHeight: '1.5', marginBottom: s.evidenceDetail ? '4px' : 0 }}>
                                                    {s.citationUrl ? (
                                                        <a href={s.citationUrl} target="_blank" rel="noopener noreferrer"
                                                            onClick={(e) => e.stopPropagation()}
                                                            style={{ color: '#8b5cf6', textDecoration: 'none', display: 'inline' }}>
                                                            📖 {s.evidence}
                                                            <span style={{
                                                                display: 'inline-flex', alignItems: 'center', gap: '3px',
                                                                marginLeft: '8px', padding: '2px 8px', borderRadius: '6px',
                                                                backgroundColor: 'rgba(59,130,246,0.1)', color: '#3b82f6',
                                                                fontSize: '0.68rem', fontWeight: 600, verticalAlign: 'middle',
                                                                textDecoration: 'none'
                                                            }}>
                                                                🔗 View Source
                                                            </span>
                                                        </a>
                                                    ) : (
                                                        <span>📖 {s.evidence}</span>
                                                    )}
                                                </div>
                                                {s.evidenceDetail && (
                                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontStyle: 'italic', lineHeight: '1.5' }}>
                                                        {s.evidenceDetail}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Empty state — after fetch with no results */}
                    {!cdsLoading && cdsSuggestions.length === 0 && cdsProvider && (
                        <div style={{ textAlign: 'center', padding: '16px 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                            ✅ No additional suggestions. Documentation looks comprehensive.
                        </div>
                    )}

                    <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
                </div>
            )}

            {/* Phase 4 — Diagnosis Codes (ICD-10) (D8) */}
            <div style={{
                backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                border: '1px solid var(--border)', padding: '24px', marginBottom: '20px'
            }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h2 style={{
                        margin: 0, fontSize: '1.05rem', fontWeight: '600',
                        color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px'
                    }}>
                        <Hash size={18} color="#3b82f6" /> Diagnosis Codes (ICD-10)
                        {codesProvider && (
                            <span style={{ fontSize: '0.6rem', color: '#22c55e', fontWeight: 600 }}>✨ {codesProvider}</span>
                        )}
                    </h2>
                    {isPhysician && !isCompleted && (
                        <button
                            onClick={handleSuggestCodes}
                            disabled={codesLoading || (!soap.assessment && !soap.subjective)}
                            style={{
                                display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 14px',
                                borderRadius: '8px', border: 'none',
                                background: 'linear-gradient(135deg, #3b82f6, #2563eb)',
                                color: '#fff', fontSize: '0.78rem', fontWeight: '600',
                                cursor: codesLoading ? 'not-allowed' : 'pointer',
                                opacity: codesLoading || (!soap.assessment && !soap.subjective) ? 0.5 : 1,
                            }}
                        >
                            <Sparkles size={13} /> {codesLoading ? 'Suggesting...' : '✨ Suggest Codes'}
                        </button>
                    )}
                </div>
                <ICDCodePicker
                    value={diagnosisCodes}
                    onChange={setDiagnosisCodes}
                    readOnly={!isPhysician || isCompleted}
                />

                {/* AI Suggested Codes */}
                {codesLoading && (
                    <div style={{ textAlign: 'center', padding: '16px 0' }}>
                        <div style={{
                            width: '24px', height: '24px', margin: '0 auto 6px',
                            border: '2px solid rgba(59,130,246,0.2)', borderTopColor: '#3b82f6',
                            borderRadius: '50%', animation: 'spin 1s linear infinite'
                        }} />
                        <div style={{ fontSize: '0.78rem', color: '#3b82f6', fontWeight: 600 }}>AI is analyzing SOAP notes...</div>
                    </div>
                )}
                {!codesLoading && suggestedCodes.length > 0 && (
                    <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', fontWeight: 600, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Sparkles size={12} color="#3b82f6" /> AI Suggested Codes — click to add
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                            {suggestedCodes.map((code, i) => {
                                const isAdded = diagnosisCodes.some(c => c.code === code.code);
                                const confidenceColor = code.confidence >= 0.85 ? '#22c55e' : code.confidence >= 0.65 ? '#f59e0b' : '#64748b';
                                return (
                                    <button
                                        key={i}
                                        onClick={() => !isAdded && handleAcceptCode(code)}
                                        disabled={isAdded}
                                        style={{
                                            display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
                                            padding: '8px 12px', borderRadius: '8px',
                                            border: `1px solid ${isAdded ? 'rgba(34,197,94,0.3)' : 'rgba(59,130,246,0.25)'}`,
                                            backgroundColor: isAdded ? 'rgba(34,197,94,0.05)' : 'rgba(59,130,246,0.04)',
                                            cursor: isAdded ? 'default' : 'pointer',
                                            transition: 'all 150ms ease', textAlign: 'left',
                                            opacity: isAdded ? 0.7 : 1,
                                            maxWidth: '240px'
                                        }}
                                        onMouseEnter={(e) => !isAdded && (e.currentTarget.style.borderColor = '#3b82f6')}
                                        onMouseLeave={(e) => !isAdded && (e.currentTarget.style.borderColor = 'rgba(59,130,246,0.25)')}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%' }}>
                                            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: isAdded ? '#22c55e' : '#3b82f6' }}>
                                                {isAdded ? '✓' : ''} {code.code}
                                            </span>
                                            {/* Confidence bar */}
                                            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '4px', justifyContent: 'flex-end' }}>
                                                <div style={{
                                                    width: '40px', height: '4px', borderRadius: '2px',
                                                    backgroundColor: 'rgba(100,116,139,0.15)', overflow: 'hidden'
                                                }}>
                                                    <div style={{
                                                        width: `${Math.round(code.confidence * 100)}%`, height: '100%',
                                                        borderRadius: '2px', backgroundColor: confidenceColor,
                                                        transition: 'width 300ms ease'
                                                    }} />
                                                </div>
                                                <span style={{ fontSize: '0.6rem', color: confidenceColor, fontWeight: 700 }}>
                                                    {Math.round(code.confidence * 100)}%
                                                </span>
                                            </div>
                                        </div>
                                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px', lineHeight: '1.3' }}>
                                            {code.description}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>

            {/* Phase 4 — Investigations (F6) */}
            <InvestigationPanel
                visitId={visit.id}
                investigations={visit.investigations || []}
                isPhysician={isPhysician}
                isCompleted={isCompleted}
                onRefresh={fetchVisit}
                subprofileId={visit.subprofileId}
            />

            {/* Phase 5 — Prescriptions (E6, E8, E9) */}
            <PrescriptionPanel
                visitId={visit.id}
                prescriptions={visit.prescriptions || []}
                isPhysician={isPhysician}
                isCompleted={isCompleted}
                onRefresh={fetchVisit}
                subprofileId={visit.subprofileId}
                planText={soap.plan}
            />

            {/* Follow-up */}
            <div style={{
                backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                border: followUpDate && !isPhysician ? (() => {
                    const d = Math.ceil((new Date(followUpDate) - Date.now()) / 86400000);
                    return `1px solid ${d < 0 ? 'rgba(239,68,68,0.3)' : d <= 7 ? 'rgba(245,158,11,0.3)' : 'var(--border)'}`;
                })() : '1px solid var(--border)',
                padding: '24px', marginBottom: '20px'
            }}>
                <h2 style={{ margin: '0 0 12px 0', fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Calendar size={18} color={followUpDate ? '#f59e0b' : 'var(--text-dim)'} /> Follow-up
                    {/* M2.5: Urgency badge for patient view */}
                    {followUpDate && !isPhysician && (() => {
                        const d = Math.ceil((new Date(followUpDate) - Date.now()) / 86400000);
                        const isOverdue = d < 0;
                        const color = isOverdue ? '#ef4444' : d <= 7 ? '#f59e0b' : '#22c55e';
                        return (
                            <span style={{ fontSize: '0.7rem', padding: '2px 10px', borderRadius: 12, backgroundColor: `${color}15`, color, fontWeight: 700, marginLeft: 4 }}>
                                {isOverdue ? `${Math.abs(d)}d OVERDUE` : d === 0 ? 'TODAY' : d === 1 ? 'TOMORROW' : `in ${d} days`}
                            </span>
                        );
                    })()}
                </h2>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '12px' }}>
                    <div>
                        <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.75rem', color: 'var(--text-dim)' }}>Follow-up Date</label>
                        {isPhysician ? (
                            <div>
                                <div style={{ position: 'relative' }}>
                                    <input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)}
                                        min={new Date().toISOString().split('T')[0]}
                                        style={{
                                            width: '100%', padding: '10px 12px', borderRadius: '8px',
                                            border: followUpDate ? '1px solid rgba(224,170,62,0.4)' : '1px solid var(--border)',
                                            backgroundColor: followUpDate ? 'rgba(224,170,62,0.06)' : 'var(--bg-input)',
                                            color: 'var(--text-primary)', fontSize: '0.9rem', boxSizing: 'border-box',
                                            cursor: 'pointer', colorScheme: 'dark'
                                        }} />
                                    {followUpDate && (
                                        <button onClick={() => setFollowUpDate('')} style={{
                                            position: 'absolute', right: '36px', top: '50%', transform: 'translateY(-50%)',
                                            background: 'none', border: 'none', color: 'var(--text-dim)',
                                            cursor: 'pointer', padding: '2px', fontSize: '0.8rem', lineHeight: 1
                                        }}>✕</button>
                                    )}
                                </div>
                                {/* Quick-select buttons */}
                                <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                                    {[
                                        { label: '1 Week', days: 7 },
                                        { label: '2 Weeks', days: 14 },
                                        { label: '1 Month', days: 30 },
                                        { label: '3 Months', days: 90 },
                                    ].map(opt => {
                                        const d = new Date(); d.setDate(d.getDate() + opt.days);
                                        const val = d.toISOString().split('T')[0];
                                        const isSelected = followUpDate === val;
                                        return (
                                            <button key={opt.days} onClick={() => setFollowUpDate(val)} style={{
                                                padding: '4px 10px', borderRadius: '6px', fontSize: '0.7rem', fontWeight: 600,
                                                border: isSelected ? '1px solid rgba(224,170,62,0.4)' : '1px solid var(--border)',
                                                backgroundColor: isSelected ? 'rgba(224,170,62,0.1)' : 'transparent',
                                                color: isSelected ? '#E0AA3E' : 'var(--text-muted)',
                                                cursor: 'pointer', transition: 'all 150ms ease'
                                            }}>{opt.label}</button>
                                        );
                                    })}
                                </div>
                                {followUpDate && (
                                    <div style={{ marginTop: '6px', fontSize: '0.72rem', color: '#E0AA3E', fontWeight: 600 }}>
                                        📅 {new Date(followUpDate + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div style={{ padding: '10px 0', fontSize: '0.9rem', color: followUpDate ? 'var(--text-primary)' : 'var(--text-dim)', fontWeight: followUpDate ? 600 : 400 }}>
                                {followUpDate ? new Date(followUpDate).toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' }) : '—'}
                            </div>
                        )}
                    </div>
                    <div>
                        <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.75rem', color: 'var(--text-dim)' }}>Notes</label>
                        {isPhysician ? (
                            <input value={followUpNotes} onChange={(e) => setFollowUpNotes(e.target.value)}
                                placeholder="Follow-up instructions"
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }} />
                        ) : (
                            <div style={{ padding: '10px 0', fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                                {followUpNotes || '—'}
                            </div>
                        )}
                    </div>
                </div>
                {/* M4.2: Book Follow-up CTA for patients */}
                {!isPhysician && isCompleted && followUpDate && (
                    <button
                        onClick={() => navigate('/appointments')}
                        style={{
                            marginTop: '12px', width: '100%', padding: '10px 18px', borderRadius: '8px',
                            border: '1px solid rgba(224,170,62,0.3)', backgroundColor: 'rgba(224,170,62,0.06)',
                            color: '#E0AA3E', fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                            transition: 'all 150ms ease'
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.12)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.06)'; }}
                    >
                        <Calendar size={16} /> Book Follow-up Appointment
                    </button>
                )}
            </div>

            {/* M2.2: Patient Post-Visit Notes/Questions */}
            {isCompleted && (
                <div style={{
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: `1px solid ${patientFeedback ? 'rgba(139,92,246,0.2)' : 'var(--border)'}`,
                    padding: '24px', marginBottom: '20px'
                }}>
                    <h2 style={{ margin: '0 0 12px', fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <MessageCircle size={18} color="#8b5cf6" />
                        {isPhysician ? 'Patient Notes' : 'Your Notes & Questions'}
                        {visit.patientFeedbackAt && (
                            <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)', fontWeight: 400 }}>
                                · {new Date(visit.patientFeedbackAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                            </span>
                        )}
                    </h2>

                    {!isPhysician ? (
                        <>
                            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '0 0 10px' }}>
                                Leave notes or questions about this visit for your physician to review.
                            </p>
                            <textarea
                                value={patientFeedback}
                                onChange={(e) => { setPatientFeedback(e.target.value); setFeedbackSaved(false); }}
                                placeholder="e.g. I have a question about the dosage of my new medication..."
                                style={{
                                    ...textareaStyle, minHeight: '80px',
                                    borderColor: feedbackSaved ? 'rgba(34,197,94,0.3)' : 'var(--border)'
                                }}
                            />
                            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px', gap: '8px', alignItems: 'center' }}>
                                {feedbackSaved && <span style={{ fontSize: '0.75rem', color: '#22c55e', fontWeight: 500 }}>✓ Saved</span>}
                                <button
                                    onClick={async () => {
                                        setFeedbackSaving(true);
                                        try {
                                            await api.put(`/visits/${id}/patient-feedback`, { feedback: patientFeedback });
                                            setFeedbackSaved(true);
                                        } catch (err) {
                                            setError(err.response?.data?.error || 'Failed to save feedback');
                                        } finally { setFeedbackSaving(false); }
                                    }}
                                    disabled={feedbackSaving || !patientFeedback.trim()}
                                    style={{
                                        padding: '8px 18px', borderRadius: '8px', border: 'none',
                                        backgroundColor: '#8b5cf6', color: '#fff', fontSize: '0.82rem',
                                        fontWeight: '600', cursor: feedbackSaving ? 'wait' : 'pointer',
                                        display: 'flex', alignItems: 'center', gap: '6px',
                                        opacity: (!patientFeedback.trim() || feedbackSaving) ? 0.5 : 1
                                    }}
                                >
                                    <Send size={13} /> {feedbackSaving ? 'Saving...' : 'Save Note'}
                                </button>
                            </div>
                        </>
                    ) : (
                        patientFeedback ? (
                            <div style={{
                                padding: '14px', backgroundColor: 'rgba(139,92,246,0.04)',
                                borderRadius: '8px', borderLeft: '3px solid #8b5cf6',
                                fontSize: '0.9rem', color: 'var(--text-primary)',
                                whiteSpace: 'pre-wrap', lineHeight: '1.6'
                            }}>
                                {patientFeedback}
                            </div>
                        ) : (
                            <div style={{ fontSize: '0.85rem', color: 'var(--text-dim)', fontStyle: 'italic' }}>
                                No patient feedback yet
                            </div>
                        )
                    )}
                </div>
            )}

            {/* Actions (physician only, not completed) */}
            {isPhysician && !isCompleted && (
                <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                    <button onClick={() => setShowDeleteModal(true)} style={{
                        padding: '12px 20px', borderRadius: '8px', border: '1px solid rgba(239,68,68,0.25)',
                        backgroundColor: 'rgba(239,68,68,0.04)', color: '#ef4444',
                        fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: '6px', marginRight: 'auto'
                    }}>
                        <Trash2 size={15} /> Delete
                    </button>
                    <button onClick={handleSave} disabled={saving} style={{
                        padding: '12px 24px', borderRadius: '8px', border: '1px solid var(--border)',
                        backgroundColor: 'transparent', color: 'var(--text-primary)',
                        fontSize: '0.9rem', fontWeight: '600', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: '6px'
                    }}>
                        <Save size={16} /> {saving ? 'Saving...' : 'Save Draft'}
                    </button>
                    <button onClick={handleComplete} style={{
                        padding: '12px 24px', borderRadius: '8px', border: 'none',
                        backgroundColor: '#22c55e', color: '#fff',
                        fontSize: '0.9rem', fontWeight: '600', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: '6px'
                    }}>
                        <Send size={16} /> Complete & Share
                    </button>
                </div>
            )}

            {/* Phase E — Print button for completed visits */}
            {isCompleted && isPhysician && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBottom: 16 }}>
                    <button onClick={() => setShowDeleteModal(true)} style={{
                        display: 'flex', alignItems: 'center', gap: 6, padding: '10px 20px',
                        borderRadius: 8, border: '1px solid rgba(239,68,68,0.2)', background: 'rgba(239,68,68,0.04)',
                        color: '#ef4444', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer', marginRight: 'auto'
                    }}>
                        <Trash2 size={15} /> Delete Visit
                    </button>
                    <button onClick={() => window.print()} style={{
                        display: 'flex', alignItems: 'center', gap: 6, padding: '10px 20px',
                        borderRadius: 8, border: '1px solid var(--border)', background: 'none',
                        color: 'var(--text-muted)', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer'
                    }}>
                        <Printer size={15} /> Print Summary
                    </button>
                </div>
            )}
            {isCompleted && !isPhysician && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
                    <button onClick={() => window.print()} style={{
                        display: 'flex', alignItems: 'center', gap: 6, padding: '10px 20px',
                        borderRadius: 8, border: '1px solid var(--border)', background: 'none',
                        color: 'var(--text-muted)', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer'
                    }}>
                        <Printer size={15} /> Print Summary
                    </button>
                </div>
            )}

            {/* Phase 4 — Template Pickers (D9) */}
            <VisitTemplatePicker
                isOpen={showTemplatePicker}
                onClose={() => setShowTemplatePicker(false)}
                onSelect={handleApplyTemplate}
                onSelectSpecialty={(key) => {
                    setRequestedSpecialty(key);
                    setShowTemplatePicker(false);
                }}
            />
            <VisitTemplatePicker
                isOpen={showSaveAsTemplate}
                onClose={() => setShowSaveAsTemplate(false)}
                mode="save"
                visitData={{ chiefComplaint, ...soap }}
                onSaved={() => setShowSaveAsTemplate(false)}
            />

            {/* Phase C — Complete Confirmation Modal */}
            {showCompleteModal && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 1200, backgroundColor: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                    <div style={{ width: '100%', maxWidth: 460, backgroundColor: 'var(--bg-surface)', borderRadius: 16, border: '1px solid var(--border)', padding: '28px 24px', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                            <CheckCircle size={22} color="#22c55e" />
                            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>Complete &amp; Share Visit?</h3>
                        </div>
                        <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '0 0 18px' }}>This will finalize the visit and share the summary with the patient. Review the checklist below.</p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
                            {[
                                { label: 'Chief Complaint', ok: !!chiefComplaint.trim() },
                                { label: `SOAP Note (${[soap.subjective, soap.objective, soap.assessment, soap.plan].filter(Boolean).length}/4 sections)`, ok: [soap.subjective, soap.objective, soap.assessment, soap.plan].filter(Boolean).length >= 2 },
                                { label: `ICD-10 Codes (${diagnosisCodes.length} entered)`, ok: diagnosisCodes.length > 0 },
                                { label: `Follow-up Date${followUpDate ? ' – ' + new Date(followUpDate).toLocaleDateString() : ' (not set)'}`, ok: true, optional: true },
                            ].map((item, i) => (
                                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 9, backgroundColor: item.ok ? 'rgba(34,197,94,0.06)' : 'rgba(245,158,11,0.06)', border: `1px solid ${item.ok ? 'rgba(34,197,94,0.2)' : 'rgba(245,158,11,0.2)'}` }}>
                                    <span style={{ fontSize: '1rem' }}>{item.ok ? '✅' : item.optional ? 'ℹ️' : '⚠️'}</span>
                                    <span style={{ fontSize: '0.85rem', color: 'var(--text-primary)', fontWeight: item.ok ? 400 : 600 }}>{item.label}</span>
                                </div>
                            ))}
                        </div>

                        {/* M1.7: Section Sharing Controls */}
                        <div style={{ marginBottom: 20 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                                <Shield size={16} color="#8b5cf6" />
                                <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>Share with Patient</span>
                                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Select which sections the patient can see</span>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                {soapSections.map(section => {
                                    const isOn = shareSelections[section.key];
                                    const hasContent = !!soap[section.key];
                                    return (
                                        <button
                                            key={section.key}
                                            onClick={() => setShareSelections(p => ({ ...p, [section.key]: !p[section.key] }))}
                                            disabled={!hasContent}
                                            style={{
                                                display: 'flex', alignItems: 'center', gap: 8,
                                                padding: '10px 14px', borderRadius: 9,
                                                border: `1px solid ${isOn ? section.color + '44' : 'var(--border)'}`,
                                                backgroundColor: isOn ? section.color + '08' : 'var(--bg-page)',
                                                cursor: hasContent ? 'pointer' : 'not-allowed',
                                                opacity: hasContent ? 1 : 0.4,
                                                transition: 'all 150ms ease'
                                            }}
                                        >
                                            {isOn ? <Eye size={15} color={section.color} /> : <EyeOff size={15} color="var(--text-dim)" />}
                                            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: isOn ? section.color : 'var(--text-dim)' }}>
                                                {section.label}
                                            </span>
                                            <span style={{
                                                marginLeft: 'auto', fontSize: '0.62rem', padding: '2px 6px',
                                                borderRadius: 4, fontWeight: 700,
                                                backgroundColor: isOn ? 'rgba(34,197,94,0.12)' : 'rgba(100,116,139,0.1)',
                                                color: isOn ? '#22c55e' : 'var(--text-dim)'
                                            }}>
                                                {isOn ? 'VISIBLE' : 'HIDDEN'}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                            <button onClick={() => setShowCompleteModal(false)} style={{ padding: '10px 20px', borderRadius: 9, border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: 600, cursor: 'pointer' }}>Go Back</button>
                            <button onClick={confirmComplete} style={{ padding: '10px 24px', borderRadius: 9, border: 'none', backgroundColor: '#22c55e', color: '#fff', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Send size={14} /> Complete &amp; Share
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {showDeleteModal && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
                    <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: 16, padding: 28, maxWidth: 420, width: '90%', border: '1px solid var(--border)', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                            <div style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: 'rgba(239,68,68,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <Trash2 size={20} color="#ef4444" />
                            </div>
                            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>Delete Visit?</h3>
                        </div>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', lineHeight: 1.6, margin: '0 0 20px' }}>
                            This will <strong style={{ color: '#ef4444' }}>permanently delete</strong> this visit and all associated prescriptions and investigations. This action cannot be undone.
                        </p>
                        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                            <button onClick={() => setShowDeleteModal(false)} style={{ padding: '10px 20px', borderRadius: 9, border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
                            <button onClick={handleDeleteVisit} disabled={deleting} style={{ padding: '10px 24px', borderRadius: 9, border: 'none', backgroundColor: '#ef4444', color: '#fff', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Trash2 size={14} /> {deleting ? 'Deleting...' : 'Delete Permanently'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Phase E — Hidden Print Area */}
            <div id="visit-print-area" className="visit-print-area">
                <style>{`
                    @media print {
                        /* Hide everything except the print area */
                        body * { visibility: hidden; }
                        .visit-print-area, .visit-print-area * { visibility: visible !important; }
                        .visit-print-area {
                            display: block !important;
                            position: absolute;
                            left: 0; top: 0;
                            width: 100%;
                            font-family: Georgia, 'Times New Roman', serif;
                            color: #000 !important;
                            background: #fff !important;
                            padding: 24px 40px;
                            box-sizing: border-box;
                        }
                        .visit-print-area h1 {
                            font-size: 1.4rem;
                            border-bottom: 2px solid #000;
                            padding-bottom: 8px;
                            margin-bottom: 12px;
                            color: #000 !important;
                        }
                        .visit-print-area h2 {
                            font-size: 1rem;
                            font-weight: bold;
                            margin: 16px 0 6px;
                            border-left: 4px solid #333;
                            padding-left: 8px;
                            color: #000 !important;
                        }
                        .visit-print-area .print-row {
                            display: flex;
                            gap: 20px;
                            margin-bottom: 6px;
                            font-size: 0.88rem;
                            color: #000 !important;
                        }
                        .visit-print-area .print-section {
                            margin-bottom: 14px;
                            font-size: 0.88rem;
                            line-height: 1.6;
                            white-space: pre-wrap;
                            background: #f5f5f5 !important;
                            padding: 10px;
                            border-radius: 4px;
                            color: #000 !important;
                            -webkit-print-color-adjust: exact;
                            print-color-adjust: exact;
                        }
                        .visit-print-area .print-vitals {
                            display: grid;
                            grid-template-columns: repeat(4, 1fr);
                            gap: 8px;
                            margin-bottom: 14px;
                        }
                        .visit-print-area .print-vital-item {
                            background: #f0f0f0 !important;
                            padding: 8px;
                            border-radius: 4px;
                            font-size: 0.82rem;
                            color: #000 !important;
                            -webkit-print-color-adjust: exact;
                            print-color-adjust: exact;
                        }
                        .visit-print-area .print-footer {
                            margin-top: 24px;
                            padding-top: 10px;
                            border-top: 1px solid #ccc;
                            font-size: 0.75rem;
                            color: #666 !important;
                            text-align: center;
                        }
                    }
                    /* Hide on screen */
                    .visit-print-area { display: none; }
                `}</style>
                <h1>Visit Summary — Tebrazi Health</h1>
                <div className="print-row"><strong>Physician:</strong> Dr. {visit?.physician?.user?.displayName}</div>
                <div className="print-row"><strong>Clinic:</strong> {visit?.clinic?.name} &nbsp;|&nbsp; <strong>Date:</strong> {visit && new Date(visit.visitDate).toLocaleDateString()}</div>
                <div className="print-row"><strong>Patient:</strong> {visit?.patientUser?.displayName}{visit?.subprofile && <span> — <strong>for</strong> {visit.subprofile.name} ({visit.subprofile.relation})</span>}</div>
                <hr />
                <h2>Chief Complaint</h2>
                <div className="print-section">{chiefComplaint || '—'}</div>
                {Object.values(vitals).some(v => v !== '') && (
                    <><h2>Vitals</h2>
                    <div className="print-vitals">
                        {[['Systolic BP', vitals.sys, 'mmHg'], ['Diastolic BP', vitals.dia, 'mmHg'], ['Heart Rate', vitals.hr, 'bpm'], ['Temperature', vitals.temp, '°C'], ['SpO₂', vitals.spo2, '%'], ['Weight', vitals.weight, 'kg'], ['Height', vitals.height, 'cm']].filter(([, v]) => v).map(([l, v, u]) => (
                            <div key={l} className="print-vital-item"><strong>{l}</strong><br />{v} {u}</div>
                        ))}
                    </div></>
                )}
                <h2>SOAP Note</h2>
                {[['Subjective', soap.subjective], ['Objective', soap.objective], ['Assessment', soap.assessment], ['Plan', soap.plan]].map(([l, v]) => v ? <div key={l}><strong>{l}:</strong><div className="print-section">{v}</div></div> : null)}
                {diagnosisCodes.length > 0 && (<><h2>ICD-10 Codes</h2><div className="print-section">{diagnosisCodes.map(c => `${c.code} – ${c.description}`).join('\n')}</div></>)}
                {followUpDate && (<><h2>Follow-up</h2><div className="print-section">{new Date(followUpDate).toLocaleDateString()}{followUpNotes ? ' – ' + followUpNotes : ''}</div></>)}
                <div className="print-footer">Generated by Tebrazi Health Platform · {new Date().toLocaleDateString()}</div>
            </div>
        </div>
    );
};

export default VisitDetailPage;
