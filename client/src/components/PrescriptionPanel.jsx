import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Pill, Plus, FileSignature, Send, FileDown, Star, Shield, Trash2, AlertTriangle, CheckCircle, Clock, RefreshCw, ThumbsUp, ThumbsDown, Mic, MicOff, Loader2, ShieldCheck } from 'lucide-react';
import api from '../services/api';
import DrugSearchInput from './DrugSearchInput';
import RxFavoritePicker from './RxFavoritePicker';
import { RxFavoriteSaveButton } from './RxFavoritePicker';

const STATUS_CONFIG = {
    DRAFT:     { label: 'Draft',  color: '#64748b', icon: Clock },
    SIGNED:    { label: 'Signed', color: '#3b82f6', icon: FileSignature },
    CONFIRMED: { label: 'Signed', color: '#3b82f6', icon: FileSignature },
    SENT:      { label: 'Sent',   color: '#22c55e', icon: Send }
};

const SEVERITY_COLORS = { HIGH: '#ef4444', MODERATE: '#f59e0b', LOW: '#3b82f6' };

const emptyMed = () => ({ drugName: '', dosage: '', frequency: '', duration: '', instructions: '', forms: [] });

const PrescriptionPanel = ({ visitId, prescriptions = [], isPhysician, isCompleted, onRefresh, subprofileId, planText = '' }) => {
    const [showNew, setShowNew] = useState(false);
    const [showFavorites, setShowFavorites] = useState(false);
    const [medications, setMedications] = useState([emptyMed()]);
    const [rxNotes, setRxNotes] = useState('');
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState('');
    const [interactions, setInteractions] = useState(null);
    const [autoChecking, setAutoChecking] = useState(false);
    const autoCheckTimerRef = useRef(null);
    const lastCheckedDrugsRef = useRef('');

    // Voice dictation state
    const [rxRecording, setRxRecording] = useState(false);
    const [rxProcessing, setRxProcessing] = useState(false);
    const [rxRecordDuration, setRxRecordDuration] = useState(0);
    const [rxTranscript, setRxTranscript] = useState('');
    const [rxDictError, setRxDictError] = useState('');
    const rxRecorderRef = useRef(null);
    const rxChunksRef = useRef([]);
    const rxTimerRef = useRef(null);
    const rxStreamRef = useRef(null);

    const startRxRecording = useCallback(async () => {
        setRxDictError('');
        setRxTranscript('');
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, sampleRate: 16000 }
            });
            rxStreamRef.current = stream;
            const recorder = new MediaRecorder(stream, {
                mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm'
            });
            rxRecorderRef.current = recorder;
            rxChunksRef.current = [];

            recorder.ondataavailable = (e) => { if (e.data.size > 0) rxChunksRef.current.push(e.data); };

            recorder.onstop = async () => {
                rxStreamRef.current?.getTracks().forEach(t => t.stop());
                clearInterval(rxTimerRef.current);
                if (rxChunksRef.current.length === 0) { setRxDictError('No audio recorded'); return; }

                const blob = new Blob(rxChunksRef.current, { type: 'audio/webm' });
                setRxProcessing(true);
                try {
                    const formData = new FormData();
                    formData.append('audio', blob, 'rx_dictation.webm');
                    formData.append('language', 'en');

                    const res = await api.post('/prescriptions/transcribe-rx', formData, {
                        headers: { 'Content-Type': 'multipart/form-data' },
                        timeout: 60000,
                    });

                    setRxTranscript(res.data.transcript);

                    if (res.data.medications && res.data.medications.length > 0) {
                        // Replace empty rows with parsed medications
                        const parsed = res.data.medications.map(m => ({
                            drugName: m.drugName || '',
                            dosage: m.dosage || '',
                            frequency: m.frequency || '',
                            duration: m.duration || '',
                            instructions: m.instructions || '',
                            forms: [],
                        }));
                        setMedications(parsed);
                    } else if (res.data.parseError) {
                        setRxDictError(res.data.parseError);
                    }
                } catch (err) {
                    setRxDictError(err.response?.data?.error || 'Prescription dictation failed');
                } finally {
                    setRxProcessing(false);
                }
            };

            recorder.start(1000);
            setRxRecording(true);
            setRxRecordDuration(0);
            rxTimerRef.current = setInterval(() => setRxRecordDuration(d => d + 1), 1000);
        } catch (err) {
            if (err.name === 'NotAllowedError') setRxDictError('Microphone access denied.');
            else setRxDictError('Failed to access microphone: ' + err.message);
        }
    }, []);

    const stopRxRecording = useCallback(() => {
        if (rxRecorderRef.current && rxRecording) {
            rxRecorderRef.current.stop();
            setRxRecording(false);
        }
    }, [rxRecording]);

    // Physicians can always add prescriptions — even after visit is completed
    const canEdit = isPhysician;

    const updateMed = (idx, field, value) => {
        setMedications(prev => prev.map((m, i) => i === idx ? { ...m, [field]: value } : m));
    };

    const handleDrugChange = (idx, data) => {
        setMedications(prev => prev.map((m, i) =>
            i === idx ? { ...m, drugName: data.drugName, forms: data.forms || m.forms } : m
        ));
    };

    const addMedRow = () => setMedications(prev => [...prev, emptyMed()]);

    const removeMedRow = (idx) => {
        if (medications.length <= 1) return;
        setMedications(prev => prev.filter((_, i) => i !== idx));
    };

    const addFromFavorite = (fav) => {
        setMedications(prev => [...prev.filter(m => m.drugName), { ...emptyMed(), ...fav }]);
        setShowFavorites(false);
    };

    // ── Auto-trigger drug interaction check when medications change ──
    useEffect(() => {
        if (!showNew) return; // only when prescription form is open
        const drugNames = medications.filter(m => m.drugName.trim()).map(m => m.drugName.trim()).sort();
        const key = drugNames.join('|');

        // Skip if same drugs already checked or less than 2 drugs
        if (key === lastCheckedDrugsRef.current || drugNames.length < 2) {
            if (drugNames.length < 2) setInteractions(null);
            return;
        }

        // Debounce 1 second after last medication change
        clearTimeout(autoCheckTimerRef.current);
        autoCheckTimerRef.current = setTimeout(async () => {
            lastCheckedDrugsRef.current = key;
            setAutoChecking(true);
            try {
                const res = await api.post('/prescriptions/check-interactions', {
                    medications: drugNames, subprofileId, visitId
                });
                setInteractions(res.data);
            } catch {
                // Silent fail for auto-check — user can still use manual button
            } finally {
                setAutoChecking(false);
            }
        }, 1000);

        return () => clearTimeout(autoCheckTimerRef.current);
    }, [medications, showNew, subprofileId, visitId]);

    const handleCreate = async (sendNow = false) => {
        const validMeds = medications.filter(m => m.drugName.trim());
        if (validMeds.length === 0) { setError('Add at least one medication'); return; }
        setCreating(true); setError('');
        try {
            const res = await api.post('/prescriptions', {
                visitId,
                medications: validMeds.map(m => ({
                    drugName: m.drugName, dosage: m.dosage,
                    frequency: m.frequency, duration: m.duration, instructions: m.instructions
                })),
                notes: rxNotes || null
            });
            // If "Save & Send" — immediately dispatch to patient
            if (sendNow && res.data?.id) {
                try { await api.put(`/prescriptions/${res.data.id}/send`); } catch { /* non-fatal */ }
            }
            setMedications([emptyMed()]); setRxNotes(''); setShowNew(false); setInteractions(null); lastCheckedDrugsRef.current = '';
            onRefresh();
        } catch (err) { setError(err.response?.data?.error || 'Failed to create prescription'); }
        finally { setCreating(false); }
    };

    const handleSign = async (id) => {
        try { await api.put(`/prescriptions/${id}/sign`); onRefresh(); }
        catch (err) { setError(err.response?.data?.error || 'Failed to sign'); }
    };

    const handleSend = async (id) => {
        try { await api.put(`/prescriptions/${id}/send`); onRefresh(); }
        catch (err) { setError(err.response?.data?.error || 'Failed to send'); }
    };

    const handlePDF = async (id) => {
        try {
            const res = await api.get(`/prescriptions/${id}/pdf`, { responseType: 'text' });
            const w = window.open('', '_blank');
            w.document.write(res.data);
            w.document.close();
        } catch { setError('Failed to generate PDF'); }
    };

    const handleCheckInteractions = async () => {
        const drugs = medications.filter(m => m.drugName.trim()).map(m => m.drugName);
        if (drugs.length < 1) { setError('Add at least 1 medication to check interactions'); return; }
        try {
            const res = await api.post('/prescriptions/check-interactions', { medications: drugs, subprofileId, visitId });
            setInteractions(res.data);
        } catch { setError('Failed to check interactions'); }
    };

    // M3.4: Refill request (patient)
    const [refillLoading, setRefillLoading] = useState(null);
    const handleRefillRequest = async (rxId) => {
        setRefillLoading(rxId);
        try {
            await api.post(`/prescriptions/${rxId}/refill-request`, {});
            onRefresh();
        } catch (err) { setError(err.response?.data?.error || 'Failed to request refill'); }
        finally { setRefillLoading(null); }
    };

    // M3.4: Refill response (physician)
    const handleRefillRespond = async (rxId, action) => {
        setRefillLoading(rxId);
        try {
            await api.put(`/prescriptions/${rxId}/refill-respond`, { action });
            onRefresh();
        } catch (err) { setError(err.response?.data?.error || 'Failed to respond'); }
        finally { setRefillLoading(null); }
    };

    const inputStyle = {
        width: '100%', padding: '8px 10px', borderRadius: '8px',
        border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
        color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box'
    };

    return (
        <div style={{
            backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
            border: '1px solid var(--border)', padding: '24px', marginBottom: '20px'
        }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h2 style={{
                    margin: 0, fontSize: '1.05rem', fontWeight: '600',
                    color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px'
                }}>
                    <Pill size={18} color="#E0AA3E" /> Prescriptions
                    {prescriptions.length > 0 && (
                        <span style={{
                            fontSize: '0.7rem', fontWeight: '700', padding: '2px 8px',
                            borderRadius: '10px', backgroundColor: 'rgba(224,170,62,0.12)', color: '#E0AA3E'
                        }}>{prescriptions.length}</span>
                    )}
                </h2>
                {canEdit && (
                    <div style={{ display: 'flex', gap: '6px' }}>
                        {/* Import from Plan button — only show if plan has medication-like lines */}
                        {planText && planText.trim().length > 3 && !showNew && (() => {
                            const lines = planText.split('\n').filter(l => l.trim().match(/^[-•*]\s*.{3,}/));
                            if (lines.length === 0) return null;
                            return (
                                <button onClick={() => {
                                    const parsed = lines.map(line => {
                                        let text = line.replace(/^[-•*]\s*/, '').trim();
                                        const med = { drugName: '', dosage: '', frequency: '', duration: '', instructions: '', forms: [] };
                                        // Try to extract duration: "for X days/weeks/months"
                                        const durMatch = text.match(/\bfor\s+(\d+\s*(?:days?|weeks?|months?|d|w|m))\b/i);
                                        if (durMatch) { med.duration = durMatch[1]; text = text.replace(durMatch[0], '').trim(); }
                                        // Try to extract frequency: "once/twice/three times a day", "BID", "TID", etc.
                                        const freqPatterns = /(\b(?:once|twice|thrice|three times|four times)\s+(?:a\s+)?(?:day|daily)\b|\b(?:BID|TID|QID|OD|BD|TDS|QDS|PRN|HS|AC|PC)\b|\b(?:every\s+\d+\s*(?:hours?|hrs?))\b|\b(?:once|twice)\s+daily\b)/i;
                                        const freqMatch = text.match(freqPatterns);
                                        if (freqMatch) { med.frequency = freqMatch[1]; text = text.replace(freqMatch[0], '').trim(); }
                                        // Try to extract dosage: number + unit (mg, mcg, ml, g, IU, units)
                                        const doseMatch = text.match(/(\d+(?:\.\d+)?\s*(?:mg|mcg|µg|ml|mL|g|IU|units?|%|tab(?:let)?s?|cap(?:sule)?s?))/i);
                                        if (doseMatch) { med.dosage = doseMatch[1].trim(); text = text.replace(doseMatch[0], '').trim(); }
                                        // Clean up remaining text as drug name
                                        med.drugName = text.replace(/\s+/g, ' ').replace(/[,;]+$/, '').trim();
                                        return med;
                                    }).filter(m => m.drugName);
                                    if (parsed.length > 0) {
                                        setMedications(parsed);
                                        setShowNew(true);
                                    }
                                }} style={{
                                    display: 'flex', alignItems: 'center', gap: '5px', padding: '6px 14px',
                                    borderRadius: '8px', border: '1px solid rgba(168,85,247,0.3)',
                                    backgroundColor: 'rgba(168,85,247,0.06)', color: '#a855f7',
                                    fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer'
                                }}>
                                    <FileSignature size={14} /> Import from Plan ({lines.length})
                                </button>
                            );
                        })()}
                        <button onClick={() => setShowNew(!showNew)} style={{
                            display: 'flex', alignItems: 'center', gap: '5px', padding: '6px 14px',
                            borderRadius: '8px', border: 'none',
                            backgroundColor: '#E0AA3E', color: '#000',
                            fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer'
                        }}>
                            <Plus size={14} /> New Prescription
                        </button>
                    </div>
                )}
            </div>

            {error && (
                <div style={{
                    padding: '8px 12px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                    color: '#fca5a5', marginBottom: '12px', fontSize: '0.82rem'
                }}>
                    {error}
                    <button onClick={() => setError('')} style={{
                        float: 'right', background: 'none', border: 'none',
                        color: '#fca5a5', cursor: 'pointer', padding: 0
                    }}>×</button>
                </div>
            )}

            {/* Favorites Picker */}
            <RxFavoritePicker isOpen={showFavorites} onClose={() => setShowFavorites(false)} onSelect={addFromFavorite} />

            {/* New Prescription Form */}
            {showNew && canEdit && (
                <div style={{
                    padding: '16px', backgroundColor: 'var(--bg-page)', borderRadius: '10px',
                    border: '1px solid var(--border)', marginBottom: '16px'
                }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                        <h3 style={{ margin: 0, fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                            New Prescription
                        </h3>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            {/* Voice Dictation Button */}
                            {!rxRecording && !rxProcessing && (
                                <button onClick={startRxRecording} style={{
                                    display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 12px',
                                    borderRadius: '6px', border: '1px solid rgba(224,170,62,0.3)',
                                    backgroundColor: 'rgba(224,170,62,0.06)', color: '#E0AA3E',
                                    fontSize: '0.75rem', fontWeight: '600', cursor: 'pointer'
                                }}>
                                    <Mic size={12} /> Dictate
                                </button>
                            )}
                            {rxRecording && (
                                <button onClick={stopRxRecording} style={{
                                    display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 12px',
                                    borderRadius: '6px', border: '1px solid rgba(239,68,68,0.3)',
                                    backgroundColor: 'rgba(239,68,68,0.08)', color: '#ef4444',
                                    fontSize: '0.75rem', fontWeight: '600', cursor: 'pointer',
                                    animation: 'pulse 1.5s ease-in-out infinite'
                                }}>
                                    <MicOff size={12} /> Stop ({Math.floor(rxRecordDuration/60)}:{(rxRecordDuration%60).toString().padStart(2,'0')})
                                </button>
                            )}
                            {rxProcessing && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', color: '#E0AA3E', fontSize: '0.75rem', fontWeight: 600 }}>
                                    <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> Parsing Rx...
                                </div>
                            )}
                            <button onClick={() => setShowFavorites(true)} style={{
                                display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 12px',
                                borderRadius: '6px', border: '1px solid var(--border)',
                                backgroundColor: 'transparent', color: '#E0AA3E',
                                fontSize: '0.75rem', fontWeight: '600', cursor: 'pointer'
                            }}>
                                <Star size={12} fill="#E0AA3E" /> Favorites
                            </button>
                            <button onClick={handleCheckInteractions} disabled={autoChecking} style={{
                                display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 12px',
                                borderRadius: '6px', border: '1px solid rgba(139,92,246,0.3)',
                                backgroundColor: 'transparent', color: '#a855f7',
                                fontSize: '0.75rem', fontWeight: '600', cursor: autoChecking ? 'not-allowed' : 'pointer',
                                opacity: autoChecking ? 0.5 : 1
                            }}>
                                <Shield size={12} /> Re-check Interactions
                            </button>
                        </div>
                    </div>

                    {/* Voice Dictation Transcript + Errors */}
                    {rxDictError && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 8, background: 'rgba(239,68,68,0.08)', color: '#ef4444', fontSize: '0.78rem', marginBottom: 12 }}>
                            <AlertTriangle size={14} /> {rxDictError}
                            <button onClick={() => setRxDictError('')} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 0 }}>×</button>
                        </div>
                    )}
                    {rxTranscript && (
                        <div style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.2)', marginBottom: 12 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, fontSize: '0.72rem', color: '#22c55e', fontWeight: 600 }}>
                                <Mic size={12} /> Dictation Transcript
                                <button onClick={() => setRxTranscript('')} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 0, fontSize: '0.8rem' }}>×</button>
                            </div>
                            <div style={{ fontSize: '0.82rem', color: 'var(--text-primary)', lineHeight: 1.5, fontStyle: 'italic' }}>
                                "{rxTranscript}"
                            </div>
                        </div>
                    )}

                    {/* Auto-checking indicator */}
                    {autoChecking && (
                        <div style={{
                            padding: '8px 12px', backgroundColor: 'rgba(168,85,247,0.06)',
                            border: '1px solid rgba(168,85,247,0.15)', borderRadius: '8px',
                            color: '#a855f7', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '8px',
                            marginBottom: '12px'
                        }}>
                            <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                            <span style={{ fontWeight: 600 }}>Checking drug interactions...</span>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginLeft: 'auto' }}>
                                {medications.filter(m => m.drugName.trim()).length} drugs
                            </span>
                        </div>
                    )}

                    {/* Interaction Results */}
                    {interactions && !autoChecking && (
                        <div style={{ marginBottom: '12px' }}>
                            {interactions.interactions.length === 0 ? (
                                <div style={{
                                    padding: '8px 12px', backgroundColor: 'rgba(34,197,94,0.08)',
                                    border: '1px solid rgba(34,197,94,0.2)', borderRadius: '8px',
                                    color: '#22c55e', fontSize: '0.82rem',
                                    display: 'flex', alignItems: 'center', gap: '6px'
                                }}>
                                    <ShieldCheck size={14} />
                                    <span style={{ fontWeight: 600 }}>No interactions found</span>
                                    <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginLeft: 'auto' }}>
                                        {interactions.drugsChecked?.length || 0} drugs checked
                                    </span>
                                </div>
                            ) : (
                                <div style={{ display: 'grid', gap: '6px' }}>
                                    <div style={{
                                        display: 'flex', alignItems: 'center', gap: 6,
                                        padding: '6px 12px', borderRadius: '8px',
                                        backgroundColor: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.15)',
                                        color: '#ef4444', fontSize: '0.75rem', fontWeight: 600
                                    }}>
                                        <AlertTriangle size={13} />
                                        {interactions.interactions.length} interaction{interactions.interactions.length !== 1 ? 's' : ''} detected
                                        <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginLeft: 'auto', fontWeight: 500 }}>
                                            Auto-checked · {interactions.drugsChecked?.length || 0} drugs
                                        </span>
                                    </div>
                                    {interactions.interactions.map((ix, i) => (
                                        <div key={i} style={{
                                            padding: '8px 12px', borderRadius: '8px',
                                            backgroundColor: `${SEVERITY_COLORS[ix.severity]}08`,
                                            border: `1px solid ${SEVERITY_COLORS[ix.severity]}30`,
                                            display: 'flex', alignItems: 'start', gap: '8px', fontSize: '0.82rem'
                                        }}>
                                            <AlertTriangle size={14} color={SEVERITY_COLORS[ix.severity]} style={{ flexShrink: 0, marginTop: '2px' }} />
                                            <div>
                                                <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{ix.drug1} + {ix.drug2}</span>
                                                <span style={{ marginLeft: '6px', fontSize: '0.65rem', padding: '1px 6px', borderRadius: '8px', backgroundColor: `${SEVERITY_COLORS[ix.severity]}20`, color: SEVERITY_COLORS[ix.severity] }}>{ix.severity}</span>
                                                <div style={{ color: 'var(--text-muted)', marginTop: '2px' }}>{ix.description}</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Medication Rows */}
                    {medications.map((med, idx) => (
                        <div key={idx} style={{
                            display: 'grid', gridTemplateColumns: '1fr 140px 130px 100px auto',
                            gap: '8px', marginBottom: '8px', alignItems: 'start'
                        }}>
                            <div>
                                {idx === 0 && <label style={{ display: 'block', marginBottom: '3px', fontSize: '0.68rem', fontWeight: '600', color: 'var(--text-dim)' }}>Drug Name</label>}
                                <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                                    <DrugSearchInput
                                        value={med.drugName}
                                        onChange={(data) => handleDrugChange(idx, data)}
                                        placeholder="Search drug..."
                                        autoFocus={idx === medications.length - 1 && idx > 0}
                                    />
                                    <RxFavoriteSaveButton medication={med} />
                                </div>
                            </div>
                            <div>
                                {idx === 0 && <label style={{ display: 'block', marginBottom: '3px', fontSize: '0.68rem', fontWeight: '600', color: 'var(--text-dim)' }}>Dosage</label>}
                                {med.forms && med.forms.length > 0 ? (
                                    <select value={med.dosage} onChange={(e) => updateMed(idx, 'dosage', e.target.value)} style={{ ...inputStyle, appearance: 'auto' }}>
                                        <option value="">Select...</option>
                                        {med.forms.map(f => <option key={f} value={f}>{f}</option>)}
                                    </select>
                                ) : (
                                    <input value={med.dosage} onChange={(e) => updateMed(idx, 'dosage', e.target.value)} placeholder="e.g. 500mg" style={inputStyle} />
                                )}
                            </div>
                            <div>
                                {idx === 0 && <label style={{ display: 'block', marginBottom: '3px', fontSize: '0.68rem', fontWeight: '600', color: 'var(--text-dim)' }}>Frequency</label>}
                                <input value={med.frequency} onChange={(e) => updateMed(idx, 'frequency', e.target.value)} placeholder="e.g. Twice daily" style={inputStyle} />
                            </div>
                            <div>
                                {idx === 0 && <label style={{ display: 'block', marginBottom: '3px', fontSize: '0.68rem', fontWeight: '600', color: 'var(--text-dim)' }}>Duration</label>}
                                <input value={med.duration} onChange={(e) => updateMed(idx, 'duration', e.target.value)} placeholder="e.g. 30 days" style={inputStyle} />
                            </div>
                            <div style={{ paddingTop: idx === 0 ? '18px' : 0 }}>
                                {medications.length > 1 && (
                                    <button onClick={() => removeMedRow(idx)} style={{
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        width: '28px', height: '28px', borderRadius: '6px',
                                        border: 'none', backgroundColor: 'rgba(239,68,68,0.08)',
                                        color: '#ef4444', cursor: 'pointer'
                                    }}><Trash2 size={13} /></button>
                                )}
                            </div>
                        </div>
                    ))}

                    {/* Notes + Actions */}
                    <div style={{ marginTop: '8px', marginBottom: '12px' }}>
                        <input value={rxNotes} onChange={(e) => setRxNotes(e.target.value)} placeholder="Prescription notes (optional)" style={{ ...inputStyle, width: '100%' }} />
                    </div>
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'space-between' }}>
                        <button onClick={addMedRow} style={{
                            display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 12px',
                            borderRadius: '6px', border: '1px solid var(--border)',
                            backgroundColor: 'transparent', color: 'var(--text-primary)',
                            fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer'
                        }}><Plus size={13} /> Add Medication</button>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <button onClick={() => { setShowNew(false); setMedications([emptyMed()]); setInteractions(null); lastCheckedDrugsRef.current = ''; }} style={{
                                padding: '7px 16px', borderRadius: '8px', border: '1px solid var(--border)',
                                backgroundColor: 'transparent', color: 'var(--text-primary)',
                                fontSize: '0.82rem', fontWeight: '600', cursor: 'pointer'
                            }}>Cancel</button>
                            <button onClick={() => handleCreate(false)} disabled={creating} style={{
                                padding: '7px 16px', borderRadius: '8px', border: '1px solid var(--border)',
                                backgroundColor: 'transparent', color: 'var(--text-primary)',
                                fontSize: '0.82rem', fontWeight: '600',
                                cursor: creating ? 'not-allowed' : 'pointer', opacity: creating ? 0.7 : 1
                            }}>Save Only</button>
                            <button onClick={() => handleCreate(true)} disabled={creating} style={{
                                padding: '7px 16px', borderRadius: '8px', border: 'none',
                                backgroundColor: '#22c55e', color: '#fff',
                                fontSize: '0.82rem', fontWeight: '600',
                                cursor: creating ? 'not-allowed' : 'pointer', opacity: creating ? 0.7 : 1,
                                display: 'flex', alignItems: 'center', gap: '5px'
                            }}><Send size={13} />{creating ? 'Sending...' : 'Save & Send'}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Existing Prescriptions List */}
            {prescriptions.length === 0 && !showNew ? (
                <div style={{ textAlign: 'center', padding: '24px 16px', fontSize: '0.85rem', color: 'var(--text-dim)' }}>
                    <Pill size={32} style={{ marginBottom: '8px', opacity: 0.3 }} />
                    <div>No prescriptions for this visit</div>
                </div>
            ) : (
                <div style={{ display: 'grid', gap: '8px' }}>
                    {prescriptions.map(rx => {
                        const st = STATUS_CONFIG[rx.status] || STATUS_CONFIG.DRAFT;
                        const meds = Array.isArray(rx.medications) ? rx.medications : [];
                        return (
                            <div key={rx.id} style={{
                                padding: '14px', borderRadius: '8px',
                                backgroundColor: 'var(--bg-page)', border: '1px solid var(--border)'
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <span style={{
                                            fontSize: '0.7rem', fontWeight: '600', padding: '3px 8px',
                                            borderRadius: '10px', backgroundColor: `${st.color}12`, color: st.color
                                        }}>{st.label}</span>
                                        <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                                            {meds.length} med{meds.length !== 1 ? 's' : ''} · {new Date(rx.createdAt).toLocaleDateString()}
                                        </span>
                                    </div>
                                    <div style={{ display: 'flex', gap: '6px' }}>
                                        {canEdit && rx.status === 'DRAFT' && (
                                            <button onClick={() => handleSign(rx.id)} style={{
                                                padding: '4px 10px', borderRadius: '6px', border: 'none',
                                                backgroundColor: '#3b82f6', color: '#fff',
                                                fontSize: '0.72rem', fontWeight: '600', cursor: 'pointer',
                                                display: 'flex', alignItems: 'center', gap: '3px'
                                            }}><FileSignature size={11} /> Sign</button>
                                        )}
                                        {canEdit && (rx.status === 'SIGNED' || rx.status === 'CONFIRMED') && (
                                            <button onClick={() => handleSend(rx.id)} style={{
                                                padding: '4px 10px', borderRadius: '6px', border: 'none',
                                                backgroundColor: '#22c55e', color: '#fff',
                                                fontSize: '0.72rem', fontWeight: '600', cursor: 'pointer',
                                                display: 'flex', alignItems: 'center', gap: '3px'
                                            }}><Send size={11} /> Send</button>
                                        )}
                                        {(rx.status === 'CONFIRMED' || rx.status === 'SENT') && (
                                            <button onClick={() => handlePDF(rx.id)} style={{
                                                padding: '4px 10px', borderRadius: '6px',
                                                border: '1px solid var(--border)', backgroundColor: 'transparent',
                                                color: 'var(--text-primary)', fontSize: '0.72rem', fontWeight: '600',
                                                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px'
                                            }}><FileDown size={11} /> PDF</button>
                                        )}
                                    </div>
                                </div>
                                {/* Medication list */}
                                <div style={{ display: 'grid', gap: '4px' }}>
                                    {meds.map((m, i) => (
                                        <div key={i} style={{ display: 'flex', gap: '8px', alignItems: 'baseline', fontSize: '0.82rem' }}>
                                            <span style={{ color: 'var(--text-dim)', fontWeight: '600', minWidth: '18px' }}>{i + 1}.</span>
                                            <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{m.drugName}</span>
                                            {m.dosage && <span style={{ fontSize: '0.72rem', padding: '1px 6px', borderRadius: '4px', backgroundColor: 'rgba(224,170,62,0.08)', color: '#E0AA3E' }}>{m.dosage}</span>}
                                            <span style={{ color: 'var(--text-muted)' }}>
                                                {[m.frequency, m.duration].filter(Boolean).join(' · ')}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                                {rx.notes && <div style={{ marginTop: '6px', fontSize: '0.78rem', color: 'var(--text-dim)', fontStyle: 'italic' }}>Note: {rx.notes}</div>}

                                {/* M3.4: Refill Status Badge */}
                                {rx.refillStatus && (
                                    <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                        <span style={{
                                            fontSize: '0.68rem', fontWeight: 700, padding: '2px 8px', borderRadius: 8,
                                            backgroundColor: rx.refillStatus === 'PENDING' ? 'rgba(245,158,11,0.1)' : rx.refillStatus === 'APPROVED' ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
                                            color: rx.refillStatus === 'PENDING' ? '#f59e0b' : rx.refillStatus === 'APPROVED' ? '#22c55e' : '#ef4444',
                                            display: 'inline-flex', alignItems: 'center', gap: 4
                                        }}>
                                            <RefreshCw size={10} /> Refill {rx.refillStatus.toLowerCase()}
                                        </span>
                                        {rx.refillRequestedAt && (
                                            <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}>
                                                Requested {new Date(rx.refillRequestedAt).toLocaleDateString()}
                                            </span>
                                        )}
                                        {rx.refillNotes && (
                                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                                                — {rx.refillNotes}
                                            </span>
                                        )}
                                    </div>
                                )}

                                {/* M3.4: Patient — Request Refill Button */}
                                {!isPhysician && ['SENT', 'DISPENSED', 'CONFIRMED'].includes(rx.status) && rx.refillStatus !== 'PENDING' && (
                                    <button
                                        onClick={() => handleRefillRequest(rx.id)}
                                        disabled={refillLoading === rx.id}
                                        style={{
                                            marginTop: '8px', display: 'flex', alignItems: 'center', gap: 6,
                                            padding: '6px 14px', borderRadius: 8,
                                            border: '1px solid rgba(168,85,247,0.25)', backgroundColor: 'rgba(168,85,247,0.06)',
                                            color: '#a855f7', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer'
                                        }}
                                    >
                                        <RefreshCw size={13} /> {refillLoading === rx.id ? 'Requesting...' : 'Request Refill'}
                                    </button>
                                )}

                                {/* M3.4: Physician — Approve/Deny Refill */}
                                {isPhysician && rx.refillStatus === 'PENDING' && (
                                    <div style={{ marginTop: '8px', display: 'flex', gap: 6 }}>
                                        <button
                                            onClick={() => handleRefillRespond(rx.id, 'APPROVED')}
                                            disabled={refillLoading === rx.id}
                                            style={{
                                                display: 'flex', alignItems: 'center', gap: 4,
                                                padding: '5px 12px', borderRadius: 6, border: 'none',
                                                backgroundColor: '#22c55e', color: '#fff',
                                                fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer'
                                            }}
                                        >
                                            <ThumbsUp size={12} /> Approve Refill
                                        </button>
                                        <button
                                            onClick={() => handleRefillRespond(rx.id, 'DENIED')}
                                            disabled={refillLoading === rx.id}
                                            style={{
                                                display: 'flex', alignItems: 'center', gap: 4,
                                                padding: '5px 12px', borderRadius: 6,
                                                border: '1px solid rgba(239,68,68,0.3)', backgroundColor: 'transparent',
                                                color: '#ef4444', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer'
                                            }}
                                        >
                                            <ThumbsDown size={12} /> Deny
                                        </button>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
            <style>{`
                @keyframes spin { to { transform: rotate(360deg); } }
                @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.5; } }
            `}</style>
        </div>
    );
};

export default PrescriptionPanel;
