import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    FileText, Plus, Calendar, Clock, CheckCircle,
    AlertCircle, User, Stethoscope, ChevronRight, Filter, LayoutTemplate,
    Search, X, FlaskConical, ClipboardList, PlayCircle, BookOpen, Users,
    Globe, Trash2, Edit3, Save, Pill
} from 'lucide-react';
import api from '../services/api';
import toast from '../utils/toast';
import LoadingSpinner from '../components/LoadingSpinner';
import VisitTemplatePicker from '../components/VisitTemplatePicker';
import ConfirmModal from '../components/ConfirmModal';

const STATUS_CONFIG = {
    IN_PROGRESS: { label: 'In Progress', color: '#f59e0b', icon: Clock },
    COMPLETED: { label: 'Completed', color: '#22c55e', icon: CheckCircle },
    CANCELLED: { label: 'Cancelled', color: '#ef4444', icon: AlertCircle }
};

const VisitsPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [visits, setVisits] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [deleteVisitId, setDeleteVisitId] = useState(null);
    const [deletingVisit, setDeletingVisit] = useState(false);

    // New visit form
    const [showNew, setShowNew] = useState(false);
    const [clinics, setClinics] = useState([]);
    const [patients, setPatients] = useState([]);
    const [clinicPatients, setClinicPatients] = useState([]);
    const [newVisitMode, setNewVisitMode] = useState('app'); // 'app' | 'clinic'
    const [cpSearch, setCpSearch] = useState('');
    const [cpDropOpen, setCpDropOpen] = useState(false);
    const [newVisit, setNewVisit] = useState({ clinicId: '', patientUserId: '', clinicPatientId: '', chiefComplaint: '', subprofileId: '' });
    const [creating, setCreating] = useState(false);
    const [visitSubprofiles, setVisitSubprofiles] = useState([]);

    // Phase 4 — Template support
    const [showTemplatePicker, setShowTemplatePicker] = useState(false);
    const [selectedTemplate, setSelectedTemplate] = useState(null);

    // A1: Search
    const [searchQuery, setSearchQuery] = useState('');

    // B1: Clinic filter
    const [clinicFilter, setClinicFilter] = useState(null);

    // B5: Sort
    const [sortBy, setSortBy] = useState('newest');

    // C1: Patient tab (Completed only — no In Progress for patients)
    const [patientTab, setPatientTab] = useState('completed');
    // C3: Expanded row for prescription peek
    const [expandedRow, setExpandedRow] = useState(null);
    // C5: Patient view mode
    const [patientView, setPatientView] = useState('list'); // 'list' | 'timeline'

    // M1.6: Family member filter
    const [familyFilter, setFamilyFilter] = useState('ALL'); // 'ALL' | 'SELF' | subprofileId

    // A5: New visit patient search
    const [patientSearch, setPatientSearch] = useState('');
    const [patientDropOpen, setPatientDropOpen] = useState(false);

    // External visits (patient self-documented)
    const [externalVisits, setExternalVisits] = useState([]);
    const [showExternal, setShowExternal] = useState(false);
    const [confirmModal, setConfirmModal] = useState({ isOpen: false, title: '', message: '', onConfirm: () => {} });
    const [extCreating, setExtCreating] = useState(false);
    const [editingExternalId, setEditingExternalId] = useState(null); // null = create, string = edit
    const [extForm, setExtForm] = useState({
        doctorName: '', clinicName: '', specialty: '', visitDate: new Date().toISOString().split('T')[0],
        chiefComplaint: '', diagnosis: '', notes: '', followUpDate: '', followUpNotes: '', subprofileId: '',
        medications: []
    });
    const [extMedInput, setExtMedInput] = useState({ drugName: '', dosage: '', frequency: '', duration: '' });
    // Family subprofiles for external visit form
    const [familySubprofiles, setFamilySubprofiles] = useState([]);

    const userType = JSON.parse(localStorage.getItem('user') || '{}').userType;
    const isPhysician = userType === 'PHYSICIAN';

    // Read ?patient= param set by PatientFilePage quick actions
    const [searchParams] = useSearchParams();
    const location = useLocation();
    useEffect(() => {
        const patientParam = searchParams.get('patient');
        if (patientParam) setSearchQuery(decodeURIComponent(patientParam));
    }, [searchParams]);

    // Read ?logFor= param to auto-open and pre-fill external visit form
    useEffect(() => {
        const logFor = searchParams.get('logFor');
        if (logFor && !isPhysician) {
            setExtForm(prev => ({
                ...prev,
                doctorName: decodeURIComponent(logFor),
                specialty: decodeURIComponent(searchParams.get('specialty') || ''),
                clinicName: decodeURIComponent(searchParams.get('clinic') || ''),
            }));
            setEditingExternalId(null);
            setShowExternal(true);
            window.history.replaceState({}, '', location.pathname);
        }
    }, [searchParams, isPhysician]);

    // Read ?editId= param to load an existing external visit for editing
    useEffect(() => {
        const editId = searchParams.get('editId');
        if (editId && !isPhysician) {
            api.get('/patients/external-visits').then(res => {
                const ev = (res.data || []).find(v => v.id === editId);
                if (ev) {
                    setExtForm({
                        doctorName: ev.doctorName || '',
                        clinicName: ev.clinicName || '',
                        specialty: ev.specialty || '',
                        visitDate: ev.visitDate ? new Date(ev.visitDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
                        chiefComplaint: ev.chiefComplaint || '',
                        diagnosis: ev.diagnosis || '',
                        notes: ev.notes || '',
                        followUpDate: ev.followUpDate ? new Date(ev.followUpDate).toISOString().split('T')[0] : '',
                        followUpNotes: ev.followUpNotes || '',
                        subprofileId: ev.subprofileId || '',
                        medications: ev.medications || [],
                    });
                    setEditingExternalId(editId);
                    setShowExternal(true);
                }
            }).catch(() => {});
            window.history.replaceState({}, '', location.pathname);
        }
    }, [searchParams, isPhysician]);

    // Handle navigate(..., { state: { openNewVisit, clinicPatientId, clinicPatientName } })
    // sent from PatientFilePage "Start Visit" button
    useEffect(() => {
        const st = location.state;
        if (!st?.openNewVisit || !isPhysician) return;
        setShowNew(true);
        setNewVisitMode('clinic');
        if (st.clinicPatientId) {
            setNewVisit(p => ({ ...p, clinicPatientId: st.clinicPatientId }));
            setCpSearch(st.clinicPatientName || '');
        }
        // clear the state so navigating back doesn't re-trigger
        window.history.replaceState({}, '');
    }, [location.state, isPhysician]);

    const fetchVisits = useCallback(async () => {
        try {
            const url = statusFilter ? `/visits?status=${statusFilter}` : '/visits';
            const res = await api.get(url);
            const body = res.data;
            setVisits(Array.isArray(body) ? body : Array.isArray(body.data) ? body.data : []);
        } catch { setError('Failed to load visits'); }
        finally { setLoading(false); }
    }, [statusFilter]);

    useEffect(() => { fetchVisits(); }, [fetchVisits]);

    // Fetch external visits for patients
    useEffect(() => {
        if (!isPhysician) {
            api.get('/patients/external-visits')
                .then(res => setExternalVisits(res.data || []))
                .catch(() => {});
            // Fetch family subprofiles for the external visit form
            api.get('/patients/family')
                .then(res => setFamilySubprofiles(Array.isArray(res.data) ? res.data : []))
                .catch(() => {});
        }
    }, [isPhysician]);

    const loadNewVisitData = async () => {
        // Fetch independently so one failure doesn't block the others
        api.get('/clinics').then(r => setClinics(r.data || [])).catch(() => setClinics([]));
        api.get('/connections?status=ACCEPTED').then(r => {
            // Deduplicate connections by patient user ID
            const seen = new Set();
            const uniquePatients = [];
            (r.data || []).forEach(c => {
                const uid = c.patientUser?.id || c.patientUserId;
                if (uid && !seen.has(uid)) {
                    seen.add(uid);
                    uniquePatients.push({
                        id: uid,
                        name: c.patientUser?.displayName || 'Unknown',
                        email: c.patientUser?.email,
                        subprofileId: c.subprofileId,
                        subprofileName: c.subprofile?.name
                    });
                }
            });
            setPatients(uniquePatients);
        }).catch(() => setPatients([]));
        api.get('/connections/clinic-patients').then(r => setClinicPatients(r.data || [])).catch(() => setClinicPatients([]));
    };

    const handleShowNew = () => {
        setShowNew(true);
        setNewVisitMode('app');
        setNewVisit({ clinicId: '', patientUserId: '', clinicPatientId: '', chiefComplaint: '' });
        setPatientSearch('');
        setCpSearch('');
        loadNewVisitData();
    };

    const handleCreate = async () => {
        const hasPatient = newVisitMode === 'app' ? !!newVisit.patientUserId : !!newVisit.clinicPatientId;
        if (!newVisit.clinicId || !hasPatient) {
            setError('Select a clinic and patient');
            return;
        }
        setCreating(true);
        try {
            const payload = {
                clinicId: newVisit.clinicId,
                chiefComplaint: newVisit.chiefComplaint,
                subprofileId: newVisit.subprofileId || undefined,
                ...(newVisitMode === 'app'
                    ? { patientUserId: newVisit.patientUserId }
                    : { clinicPatientId: newVisit.clinicPatientId }
                )
            };
            const res = await api.post('/visits', payload);
            // Phase 4 — If a template was selected, apply it to the new visit
            if (selectedTemplate) {
                await api.put(`/visits/${res.data.id}`, {
                    chiefComplaint: selectedTemplate.chiefComplaint || newVisit.chiefComplaint,
                    subjective: selectedTemplate.subjective || '',
                    objective: selectedTemplate.objective || '',
                    assessment: selectedTemplate.assessment || '',
                    plan: selectedTemplate.plan || ''
                });
                api.put(`/templates/visits/${selectedTemplate.id}/use`).catch(() => {});
            }
            navigate(`/visits/${res.data.id}`);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to create visit');
            setCreating(false);
        }
    };

    // Safe string extractor for diagnosis (can be string, array of strings, or array of objects)
    const getDiagString = (d) => {
        if (!d) return '';
        if (Array.isArray(d)) return d.map(item => typeof item === 'object' ? (item.description || item.code || '') : String(item)).join(', ');
        if (typeof d === 'object') return d.description || d.code || '';
        return String(d);
    };

    // A1: Compute filtered + sorted visits
    const filteredVisits = visits
        .filter(v => {
            const q = searchQuery.toLowerCase();
            const diagStr = getDiagString(v.diagnosis).toLowerCase();
            const matchesSearch = !q || (
                (v.chiefComplaint || '').toLowerCase().includes(q) ||
                (v.patientUser?.displayName || '').toLowerCase().includes(q) ||
                diagStr.includes(q) ||
                (v.clinic?.name || '').toLowerCase().includes(q)
            );
            const matchesClinic = !clinicFilter || v.clinic?.id === clinicFilter;
            // C1: Patient tab filter
            const matchesPatientTab = isPhysician || patientTab === 'all' || v.status === 'COMPLETED';
            // M1.6: Family member filter
            const matchesFamily = familyFilter === 'ALL' || 
                (familyFilter === 'SELF' && !v.subprofileId) ||
                v.subprofileId === familyFilter;
            return matchesSearch && matchesClinic && matchesPatientTab && matchesFamily;
        })
        .sort((a, b) => {
            if (sortBy === 'newest') return new Date(b.visitDate) - new Date(a.visitDate);
            if (sortBy === 'oldest') return new Date(a.visitDate) - new Date(b.visitDate);
            if (sortBy === 'patient') return (a.patientUser?.displayName || '').localeCompare(b.patientUser?.displayName || '');
            return 0;
        });

    // B1: Unique clinics from visits
    const uniqueClinics = [...new Map(visits.map(v => [v.clinic?.id, v.clinic]).filter(([id]) => id)).values()];

    // B4: Group filtered visits by date bucket
    const groupVisits = (list) => {
        const today = new Date(); today.setHours(0,0,0,0);
        const weekAgo = new Date(today); weekAgo.setDate(today.getDate() - 7);
        const monthAgo = new Date(today); monthAgo.setDate(today.getDate() - 30);
        const groups = { Today: [], 'This Week': [], 'This Month': [], Older: [] };
        list.forEach(v => {
            const d = new Date(v.visitDate); d.setHours(0,0,0,0);
            if (d >= today) groups['Today'].push(v);
            else if (d >= weekAgo) groups['This Week'].push(v);
            else if (d >= monthAgo) groups['This Month'].push(v);
            else groups['Older'].push(v);
        });
        return Object.entries(groups).filter(([, items]) => items.length > 0);
    };

    const groupedVisits = isPhysician ? groupVisits(filteredVisits) : null;

    // A2: Compute stats
    const stats = {
        total: visits.length,
        inProgress: visits.filter(v => v.status === 'IN_PROGRESS').length,
        completed: visits.filter(v => v.status === 'COMPLETED').length,
        followUpDue: visits.filter(v => v.followUpDate && new Date(v.followUpDate) <= new Date()).length,
    };

    // A4: SOAP completeness check
    const soapComplete = (v) => {
        const fields = [v.subjective, v.objective, v.assessment, v.plan];
        const filled = fields.filter(Boolean).length;
        return { filled, total: 4, pct: Math.round((filled / 4) * 100) };
    };

    const handleDeleteVisit = async () => {
        if (!deleteVisitId) return;
        setDeletingVisit(true);
        try {
            await api.delete(`/visits/${deleteVisitId}`);
            setDeleteVisitId(null);
            fetchVisits();
        } catch (err) {
            setError(err?.response?.data?.error || 'Failed to delete visit');
        } finally { setDeletingVisit(false); }
    };

    // B4: renderVisitRow — shared between flat and grouped lists
    const renderVisitRow = (visit) => {
        const st = STATUS_CONFIG[visit.status] || STATUS_CONFIG.IN_PROGRESS;
        const StatusIcon = st.icon;
        const soap = isPhysician ? soapComplete(visit) : null;
    const isInProgress = visit.status === 'IN_PROGRESS';
        const hasFollowUp = visit.followUpDate && new Date(visit.followUpDate) <= new Date();
        // C2: Follow-up countdown for patient
        const followUpCountdown = (() => {
            if (!visit.followUpDate) return null;
            const diff = Math.ceil((new Date(visit.followUpDate) - new Date()) / 86400000);
            if (diff < 0) return { label: 'Overdue', color: '#ef4444' };
            if (diff === 0) return { label: 'Today', color: '#f59e0b' };
            return { label: `in ${diff} day${diff > 1 ? 's' : ''}`, color: '#3b82f6' };
        })();
        const isExpanded = expandedRow === visit.id;
        return (
            <div key={visit.id} onClick={() => navigate(`/visits/${visit.id}`)} style={{
                display: 'flex', alignItems: 'center', gap: '16px',
                padding: '16px 20px', borderRadius: '10px',
                backgroundColor: 'var(--bg-surface)', border: `1px solid ${isInProgress ? 'rgba(245,158,11,0.25)' : 'var(--border)'}`,
                cursor: 'pointer', transition: 'border-color 150ms ease'
            }}
                onMouseEnter={(e) => e.currentTarget.style.borderColor = st.color + '44'}
                onMouseLeave={(e) => e.currentTarget.style.borderColor = isInProgress ? 'rgba(245,158,11,0.25)' : 'var(--border)'}
            >
                <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: `linear-gradient(135deg, ${st.color}18, ${st.color}08)`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <StatusIcon size={20} color={st.color} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)', marginBottom: 2 }}>
                        {visit.status === 'COMPLETED' && getDiagString(visit.diagnosis)
                            ? <>{getDiagString(visit.diagnosis)} <span style={{ fontWeight: 400, color: 'var(--text-dim)', fontSize: '0.8rem' }}>({visit.chiefComplaint || 'visit'})</span></>
                            : visit.chiefComplaint || 'Visit'
                        }
                        {visit.clinic && <span style={{ fontWeight: '400', color: 'var(--text-muted)' }}> · {visit.clinic.name}</span>}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', gap: '12px', marginTop: '2px', flexWrap: 'wrap', alignItems: 'center' }}>
                        {isPhysician && visit.patientUser && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><User size={12} /> {visit.patientUser.displayName}
                                {visit.subprofile && <span style={{ fontSize: '0.68rem', fontWeight: 600, padding: '1px 6px', borderRadius: 4, backgroundColor: 'rgba(168,85,247,0.1)', color: '#a855f7', marginLeft: 3 }}>→ {visit.subprofile.name}</span>}
                            </span>
                        )}
                        {!isPhysician && visit.physician && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><Stethoscope size={12} /> Dr. {visit.physician.user?.displayName}</span>
                        )}
                        <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><Calendar size={12} /> {new Date(visit.visitDate).toLocaleDateString()}</span>
                        {visit._count && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                                <ClipboardList size={11} /> {visit._count.prescriptions} Rx
                                {visit._count.investigations > 0 && <> · <FlaskConical size={11} /> {visit._count.investigations} Labs</>}
                            </span>
                        )}
                        {hasFollowUp && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: 3, color: '#ef4444', fontWeight: 700 }}>
                                <AlertCircle size={11} /> Follow-up overdue
                            </span>
                        )}
                        {isPhysician && soap && soap.filled < soap.total && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                <div style={{ width: 48, height: 4, borderRadius: 4, backgroundColor: 'var(--border)', overflow: 'hidden' }}>
                                    <div style={{ width: `${soap.pct}%`, height: '100%', backgroundColor: soap.pct === 100 ? '#22c55e' : '#f59e0b', borderRadius: 4 }} />
                                </div>
                                <span style={{ color: soap.pct === 100 ? '#22c55e' : '#f59e0b', fontSize: '0.7rem', fontWeight: 600 }}>SOAP {soap.pct}%</span>
                            </span>
                        )}
                {/* C2: Follow-up countdown — patient only */}
                        {!isPhysician && followUpCountdown && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: 3, color: followUpCountdown.color, fontWeight: 700, fontSize: '0.72rem' }}>
                                <Clock size={11} /> Follow-up {followUpCountdown.label}
                            </span>
                        )}
                    </div>
                    {/* C3: Prescription peek — expand/collapse for patient */}
                    {!isPhysician && isExpanded && visit.prescriptions?.length > 0 && (
                        <div style={{ marginTop: 8, padding: '8px 12px', borderRadius: 8, backgroundColor: 'rgba(224,170,62,0.06)', border: '1px solid rgba(224,170,62,0.15)' }}>
                            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#E0AA3E', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Prescriptions</div>
                            {visit.prescriptions.map((rx, i) => (
                                <div key={i} style={{ fontSize: '0.8rem', color: 'var(--text-primary)', padding: '3px 0', borderBottom: i < visit.prescriptions.length - 1 ? '1px solid var(--border)' : 'none' }}>
                                    <strong>{rx.medicationName}</strong> {rx.dosage && `· ${rx.dosage}`} {rx.frequency && `· ${rx.frequency}`}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
                {isPhysician && isInProgress && (
                    <button onClick={e => { e.stopPropagation(); navigate(`/visits/${visit.id}`); }} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '7px 14px', borderRadius: 8, border: 'none', backgroundColor: 'rgba(245,158,11,0.15)', color: '#f59e0b', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}>
                        <PlayCircle size={14} /> Resume
                    </button>
                )}
                {/* C4: Print visit summary — patient completed visits */}
                {!isPhysician && visit.status === 'COMPLETED' && (
                    <button onClick={e => { e.stopPropagation(); navigate(`/visits/${visit.id}`); }} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '5px 10px', borderRadius: 7, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' }}>
                        <FileText size={11} /> View Summary
                    </button>
                )}
                {/* C3: Expand toggle for patient */}
                {!isPhysician && visit._count?.prescriptions > 0 && (
                    <button onClick={e => { e.stopPropagation(); setExpandedRow(isExpanded ? null : visit.id); }} style={{ display: 'flex', alignItems: 'center', gap: 3, padding: '4px 8px', borderRadius: 6, border: '1px solid rgba(224,170,62,0.25)', background: 'none', color: '#E0AA3E', fontSize: '0.7rem', fontWeight: 600, cursor: 'pointer' }}>
                        {isExpanded ? '▲ Hide Rx' : '▼ Show Rx'}
                    </button>
                )}
                {isPhysician && (
                    <button onClick={e => { e.stopPropagation(); setDeleteVisitId(visit.id); }} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 8px', borderRadius: 6, border: '1px solid rgba(239,68,68,0.2)', background: 'none', color: '#ef4444', fontSize: '0.7rem', fontWeight: 600, cursor: 'pointer', opacity: 0.7, transition: 'opacity 0.15s' }}
                        onMouseEnter={e => e.currentTarget.style.opacity = '1'}
                        onMouseLeave={e => e.currentTarget.style.opacity = '0.7'}
                    >
                        <Trash2 size={11} /> Delete
                    </button>
                )}
                <span style={{ fontSize: '0.7rem', fontWeight: '600', padding: '4px 10px', borderRadius: '12px', backgroundColor: `${st.color}15`, color: st.color }}>{st.label}</span>
                </div>
                <ChevronRight size={18} color="var(--text-dim)" style={{ flexShrink: 0 }} />
            </div>
        );
    };

    if (loading) return <LoadingSpinner message="Loading visits..." />;

    return (
        <div style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px 0' }}>
                        {isPhysician ? t('visits.title', 'Clinical Visits') : t('visits.inbox', 'Visit History')}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        {isPhysician
                            ? t('visits.physSubtitle', 'Document and manage patient visits')
                            : t('visits.patSubtitle', 'View your visit summaries and log external visits')}
                    </p>
                </div>
                {/* C1: Patient tab bar — hide when form is open */}
                {!isPhysician && !showExternal && (
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        {[{ key: 'completed', label: 'Completed' }, { key: 'all', label: 'All' }].map(tab => (
                            <button key={tab.key} onClick={() => setPatientTab(tab.key)} style={{ padding: '6px 16px', borderRadius: 20, border: patientTab === tab.key ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer', backgroundColor: patientTab === tab.key ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)', color: patientTab === tab.key ? '#E0AA3E' : 'var(--text-muted)' }}>{tab.label}</button>
                        ))}
                        {/* C5: Timeline toggle */}
                        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                            {[{ key: 'list', icon: '≡', tip: 'List' }, { key: 'timeline', icon: '⋮', tip: 'Timeline' }].map(v => (
                                <button key={v.key} onClick={() => setPatientView(v.key)} title={v.tip} style={{ width: 32, height: 32, borderRadius: 8, border: patientView === v.key ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)', backgroundColor: patientView === v.key ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)', color: patientView === v.key ? '#E0AA3E' : 'var(--text-muted)', cursor: 'pointer', fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{v.icon}</button>
                            ))}
                        </div>
                    </div>
                )}
                {/* M1.6: Family member filter — hide when form is open */}
                {!isPhysician && !showExternal && (() => {
                    const familyMembers = [...new Map(
                        visits.filter(v => v.subprofile).map(v => [v.subprofileId, v.subprofile])
                    ).values()];
                    if (familyMembers.length === 0) return null;
                    return (
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                            <Users size={14} color="var(--text-dim)" />
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)', fontWeight: 600 }}>Filter:</span>
                            {[
                                { key: 'ALL', label: 'Everyone' },
                                { key: 'SELF', label: 'Self' },
                                ...familyMembers.map(sp => ({ key: sp.id, label: `${sp.name} (${sp.relation})` }))
                            ].map(opt => (
                                <button key={opt.key} onClick={() => setFamilyFilter(opt.key)} style={{
                                    padding: '4px 12px', borderRadius: 16, fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                    border: familyFilter === opt.key ? '1px solid rgba(168,85,247,0.3)' : '1px solid var(--border)',
                                    backgroundColor: familyFilter === opt.key ? 'rgba(168,85,247,0.1)' : 'var(--bg-surface)',
                                    color: familyFilter === opt.key ? '#a855f7' : 'var(--text-muted)'
                                }}>{opt.label}</button>
                            ))}
                        </div>
                    );
                })()}
                {isPhysician ? (
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button onClick={handleShowNew} style={{
                            display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px',
                            borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000',
                            fontSize: '0.9rem', fontWeight: '600', cursor: 'pointer'
                        }}>
                            <Plus size={18} /> {t('visits.newVisit', 'New Visit')}
                        </button>
                    </div>
                ) : !showExternal && (
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button onClick={() => setShowExternal(true)} style={{
                            display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px',
                            borderRadius: '8px', border: '1px solid var(--border)',
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-primary)',
                            fontSize: '0.82rem', fontWeight: '600', cursor: 'pointer'
                        }}>
                            <Globe size={15} /> Log External Visit
                        </button>
                    </div>
                )}
            </div>

            {error && (
                <div style={{
                    padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                    color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                }}>
                    <span>{error}</span>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <button onClick={() => { setError(''); fetchVisits(); }} style={{
                            padding: '6px 16px', background: 'var(--primary, #667eea)', color: '#fff',
                            border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '0.82rem', fontWeight: '600'
                        }}>Try Again</button>
                        <button onClick={() => setError('')} style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer', fontSize: '1.1rem' }}>×</button>
                    </div>
                </div>
            )}

            {/* A2: Stats Bar — physician only */}
            {isPhysician && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px,1fr))', gap: 10, marginBottom: 18 }}>
                    {[
                        { label: 'Total Visits',  value: stats.total,      color: '#E0AA3E' },
                        { label: 'In Progress',   value: stats.inProgress,  color: '#f59e0b' },
                        { label: 'Completed',     value: stats.completed,   color: '#22c55e' },
                        { label: 'Follow-up Due', value: stats.followUpDue, color: '#ef4444' },
                    ].map((s, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 10, backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                            <div style={{ width: 30, height: 30, borderRadius: 8, background: `${s.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <FileText size={14} color={s.color} />
                            </div>
                            <div>
                                <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>{s.value}</div>
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{s.label}</div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* A1: Search bar */}
            {isPhysician && (
                <div style={{ position: 'relative', marginBottom: 14 }}>
                    <Search size={15} color="var(--text-dim)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        placeholder="Search by patient name, complaint, diagnosis, clinic..."
                        style={{ width: '100%', padding: '10px 36px', borderRadius: 9, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }}
                        onFocus={e => e.target.style.borderColor = '#E0AA3E'}
                        onBlur={e => e.target.style.borderColor = 'var(--border)'}
                    />
                    {searchQuery && (
                        <button onClick={() => setSearchQuery('')} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', display: 'flex' }}><X size={14} /></button>
                    )}
                </div>
            )}

            {/* External Visit Form — Patient only */}
            {!isPhysician && showExternal && (
                <div style={{
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid rgba(224,170,62,0.25)', padding: '24px', marginBottom: '20px'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                        <Globe size={18} color={editingExternalId ? '#3b82f6' : '#E0AA3E'} />
                        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-primary)' }}>{editingExternalId ? 'Edit External Visit' : 'Log External Visit'}</h3>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>{editingExternalId ? 'Update the details of your self-logged visit' : 'Document a visit to a doctor who is not on Tebrazi'}</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Doctor Name *</label>
                            <input value={extForm.doctorName} onChange={e => setExtForm(p => ({ ...p, doctorName: e.target.value }))}
                                placeholder="e.g. Dr. Mohamed Ali"
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Clinic / Hospital</label>
                            <input value={extForm.clinicName} onChange={e => setExtForm(p => ({ ...p, clinicName: e.target.value }))}
                                placeholder="e.g. Cairo General Hospital"
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Specialty</label>
                            <input value={extForm.specialty} onChange={e => setExtForm(p => ({ ...p, specialty: e.target.value }))}
                                placeholder="e.g. Cardiology"
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }} />
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Visit Date</label>
                            <input type="date" value={extForm.visitDate} onChange={e => setExtForm(p => ({ ...p, visitDate: e.target.value }))}
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Chief Complaint</label>
                            <input value={extForm.chiefComplaint} onChange={e => setExtForm(p => ({ ...p, chiefComplaint: e.target.value }))}
                                placeholder="e.g. Chest pain, follow-up"
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }} />
                        </div>
                    </div>

                    {/* Family member selector */}
                    {familySubprofiles.length > 0 && (
                        <div style={{ marginBottom: '12px' }}>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>This visit is for</label>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                <button type="button" onClick={() => setExtForm(p => ({ ...p, subprofileId: '' }))} style={{
                                    padding: '6px 14px', borderRadius: 8, fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer',
                                    border: !extForm.subprofileId ? '1px solid rgba(224,170,62,0.4)' : '1px solid var(--border)',
                                    backgroundColor: !extForm.subprofileId ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)',
                                    color: !extForm.subprofileId ? '#E0AA3E' : 'var(--text-muted)'
                                }}>Myself</button>
                                {familySubprofiles.map(sp => (
                                    <button type="button" key={sp.id} onClick={() => setExtForm(p => ({ ...p, subprofileId: sp.id }))} style={{
                                        padding: '6px 14px', borderRadius: 8, fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer',
                                        border: extForm.subprofileId === sp.id ? '1px solid rgba(168,85,247,0.4)' : '1px solid var(--border)',
                                        backgroundColor: extForm.subprofileId === sp.id ? 'rgba(168,85,247,0.1)' : 'var(--bg-surface)',
                                        color: extForm.subprofileId === sp.id ? '#a855f7' : 'var(--text-muted)',
                                        display: 'flex', alignItems: 'center', gap: 5
                                    }}>
                                        <Users size={12} /> {sp.name} ({sp.relation})
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Diagnosis</label>
                            <input value={extForm.diagnosis} onChange={e => setExtForm(p => ({ ...p, diagnosis: e.target.value }))}
                                placeholder="What did the doctor diagnose?"
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Follow-up Date</label>
                            {/* Quick-select buttons */}
                            <div style={{ display: 'flex', gap: '4px', marginBottom: '6px', flexWrap: 'wrap' }}>
                                {[
                                    { label: '1w', days: 7 },
                                    { label: '2w', days: 14 },
                                    { label: '1m', days: 30 },
                                    { label: '3m', days: 90 },
                                    { label: '6m', days: 180 },
                                ].map(q => {
                                    const d = new Date(); d.setDate(d.getDate() + q.days);
                                    const val = d.toISOString().split('T')[0];
                                    return (
                                        <button key={q.label} type="button" onClick={() => setExtForm(p => ({ ...p, followUpDate: val }))}
                                            style={{
                                                padding: '3px 10px', borderRadius: '12px', fontSize: '0.7rem', fontWeight: '600',
                                                border: extForm.followUpDate === val ? '1px solid rgba(224,170,62,0.5)' : '1px solid var(--border)',
                                                background: extForm.followUpDate === val ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)',
                                                color: extForm.followUpDate === val ? '#E0AA3E' : 'var(--text-muted)',
                                                cursor: 'pointer'
                                            }}>
                                            {q.label}
                                        </button>
                                    );
                                })}
                                {extForm.followUpDate && (
                                    <button type="button" onClick={() => setExtForm(p => ({ ...p, followUpDate: '' }))}
                                        style={{
                                            padding: '3px 8px', borderRadius: '12px', fontSize: '0.7rem', fontWeight: '600',
                                            border: '1px solid rgba(239,68,68,0.2)', background: 'none',
                                            color: '#ef4444', cursor: 'pointer'
                                        }}>✕</button>
                                )}
                            </div>
                            <input type="date" value={extForm.followUpDate} onChange={e => setExtForm(p => ({ ...p, followUpDate: e.target.value }))}
                                min={new Date().toISOString().split('T')[0]}
                                style={{
                                    width: '100%', padding: '10px 12px', borderRadius: '8px',
                                    border: extForm.followUpDate ? '1px solid rgba(224,170,62,0.4)' : '1px solid var(--border)',
                                    backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)',
                                    fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box',
                                    colorScheme: 'dark'
                                }} />
                            {extForm.followUpDate && (
                                <div style={{ fontSize: '0.72rem', color: '#E0AA3E', marginTop: '4px', fontWeight: '500' }}>
                                    📅 {new Date(extForm.followUpDate + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                                </div>
                            )}
                        </div>
                    </div>

                    <div style={{ marginBottom: '12px' }}>
                        <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Notes</label>
                        <textarea value={extForm.notes} onChange={e => setExtForm(p => ({ ...p, notes: e.target.value }))}
                            placeholder="Doctor's instructions, findings, or anything you want to remember..."
                            rows={3}
                            style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit' }} />
                    </div>

                    {/* Medications mini-form */}
                    <div style={{ marginBottom: '12px', padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-page)', border: '1px solid var(--border)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                            <Pill size={14} color="#E0AA3E" />
                            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>Prescribed Medications</span>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>({extForm.medications.length})</span>
                        </div>
                        {extForm.medications.length > 0 && (
                            <div style={{ display: 'grid', gap: 4, marginBottom: 8 }}>
                                {extForm.medications.map((med, i) => (
                                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderRadius: 6, backgroundColor: 'rgba(224,170,62,0.04)', border: '1px solid rgba(224,170,62,0.1)', fontSize: '0.82rem' }}>
                                        <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{med.drugName}</span>
                                        {med.dosage && <span style={{ color: 'var(--text-muted)' }}>{med.dosage}</span>}
                                        {med.frequency && <span style={{ color: 'var(--text-dim)' }}>· {med.frequency}</span>}
                                        {med.duration && <span style={{ color: 'var(--text-dim)' }}>· {med.duration}</span>}
                                        <button onClick={() => setExtForm(p => ({ ...p, medications: p.medications.filter((_, j) => j !== i) }))} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 2 }}><X size={12} /></button>
                                    </div>
                                ))}
                            </div>
                        )}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 100px 120px 100px auto', gap: 6, alignItems: 'end' }}>
                            <input value={extMedInput.drugName} onChange={e => setExtMedInput(p => ({ ...p, drugName: e.target.value }))}
                                placeholder="Drug name" style={{ padding: '7px 10px', borderRadius: 6, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }} />
                            <input value={extMedInput.dosage} onChange={e => setExtMedInput(p => ({ ...p, dosage: e.target.value }))}
                                placeholder="Dosage" style={{ padding: '7px 10px', borderRadius: 6, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }} />
                            <input value={extMedInput.frequency} onChange={e => setExtMedInput(p => ({ ...p, frequency: e.target.value }))}
                                placeholder="Frequency" style={{ padding: '7px 10px', borderRadius: 6, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }} />
                            <input value={extMedInput.duration} onChange={e => setExtMedInput(p => ({ ...p, duration: e.target.value }))}
                                placeholder="Duration" style={{ padding: '7px 10px', borderRadius: 6, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }} />
                            <button onClick={() => {
                                if (!extMedInput.drugName.trim()) return;
                                setExtForm(p => ({ ...p, medications: [...p.medications, { ...extMedInput }] }));
                                setExtMedInput({ drugName: '', dosage: '', frequency: '', duration: '' });
                            }} style={{ padding: '7px 12px', borderRadius: 6, border: 'none', backgroundColor: 'rgba(224,170,62,0.15)', color: '#E0AA3E', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap' }}>
                                <Plus size={12} /> Add
                            </button>
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                        <button onClick={() => { setShowExternal(false); setEditingExternalId(null); setExtForm({ doctorName: '', clinicName: '', specialty: '', visitDate: new Date().toISOString().split('T')[0], chiefComplaint: '', diagnosis: '', notes: '', followUpDate: '', followUpNotes: '', subprofileId: '', medications: [] }); }} style={{
                            padding: '10px 20px', borderRadius: '8px', border: '1px solid var(--border)',
                            background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer'
                        }}>Cancel</button>
                        <button onClick={async () => {
                            if (!extForm.doctorName.trim()) { setError('Doctor name is required'); return; }
                            setExtCreating(true);
                            try {
                                const payload = {
                                    ...extForm,
                                    visitDate: extForm.visitDate || undefined,
                                    followUpDate: extForm.followUpDate || undefined,
                                    subprofileId: extForm.subprofileId || undefined,
                                    medications: extForm.medications.length > 0 ? extForm.medications : undefined
                                };
                                if (editingExternalId) {
                                    await api.put(`/patients/external-visits/${editingExternalId}`, payload);
                                    toast.success(`Visit with ${extForm.doctorName} updated!`);
                                } else {
                                    await api.post('/patients/external-visits', payload);
                                    toast.success(`Visit with ${extForm.doctorName} saved successfully!`);
                                }
                                setShowExternal(false);
                                setEditingExternalId(null);
                                setExtForm({ doctorName: '', clinicName: '', specialty: '', visitDate: new Date().toISOString().split('T')[0], chiefComplaint: '', diagnosis: '', notes: '', followUpDate: '', followUpNotes: '', subprofileId: '', medications: [] });
                                navigate('/visit-inbox');
                            } catch (err) { setError(err.response?.data?.error || 'Failed to save visit'); }
                            finally { setExtCreating(false); }
                        }} disabled={extCreating} style={{
                            padding: '10px 20px', borderRadius: '8px', border: 'none',
                            backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600',
                            cursor: extCreating ? 'not-allowed' : 'pointer', opacity: extCreating ? 0.7 : 1,
                            display: 'flex', alignItems: 'center', gap: 6
                        }}><Save size={14} /> {extCreating ? 'Saving...' : editingExternalId ? 'Update Visit' : 'Save Visit Record'}</button>
                    </div>
                </div>
            )}

            {/* New Visit Form — Physician only */}
            {showNew && isPhysician && (
                <div style={{
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)', padding: '24px', marginBottom: '20px'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-primary)' }}>Start New Visit</h3>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Clinic *</label>
                            <select value={newVisit.clinicId} onChange={(e) => setNewVisit(p => ({ ...p, clinicId: e.target.value }))}
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.9rem', appearance: 'auto', boxSizing: 'border-box' }}>
                                <option value="">Select clinic</option>
                                {clinics.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                        </div>
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                                <label style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Patient *</label>
                                {/* Phase A: App / Clinic Patient toggle */}
                                <div style={{ display: 'flex', borderRadius: 6, border: '1px solid var(--border)', overflow: 'hidden', fontSize: '0.7rem' }}>
                                    {['app', 'clinic'].map(m => (
                                        <button key={m} onClick={() => { setNewVisitMode(m); setNewVisit(p => ({ ...p, patientUserId: '', clinicPatientId: '' })); setPatientSearch(''); setCpSearch(''); }}
                                            style={{ padding: '3px 10px', border: 'none', fontWeight: 600, cursor: 'pointer', backgroundColor: newVisitMode === m ? 'rgba(224,170,62,0.15)' : 'transparent', color: newVisitMode === m ? '#E0AA3E' : 'var(--text-muted)' }}>
                                            {m === 'app' ? 'App User' : 'Clinic Patient'}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            {newVisitMode === 'app' ? (
                                <div style={{ position: 'relative' }}>
                                    <input type="text" value={patientSearch}
                                        onChange={e => { setPatientSearch(e.target.value); setPatientDropOpen(true); setNewVisit(p => ({ ...p, patientUserId: '' })); }}
                                        onFocus={() => setPatientDropOpen(true)}
                                        placeholder="Search app user..."
                                        style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.9rem', boxSizing: 'border-box', paddingRight: newVisit.patientUserId ? 32 : 12 }}
                                        autoComplete="off" />
                                    {newVisit.patientUserId && <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: '#22c55e', fontWeight: 700, fontSize: '0.8rem' }}>✓</span>}
                                    {patientDropOpen && patientSearch.length > 0 && (
                                        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100, backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8, marginTop: 4, maxHeight: 180, overflowY: 'auto', boxShadow: '0 8px 24px rgba(0,0,0,0.3)' }}>
                                            {patients.filter(p => p.name.toLowerCase().includes(patientSearch.toLowerCase())).slice(0, 8).map(p => (
                                                <div key={p.id} onClick={async () => { setNewVisit(prev => ({ ...prev, patientUserId: p.id, subprofileId: '' })); setPatientSearch(p.name); setPatientDropOpen(false); try { const spRes = await api.get(`/patients/${p.id}/family-members`); setVisitSubprofiles(spRes.data || []); } catch { setVisitSubprofiles([]); } }}
                                                    style={{ padding: '10px 14px', cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text-primary)', borderBottom: '1px solid var(--border)' }}
                                                    onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.06)'}
                                                    onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
                                                    {p.name}
                                                    {p.email && <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginLeft: 8 }}>{p.email}</span>}
                                                </div>
                                            ))}
                                            {patients.filter(p => p.name.toLowerCase().includes(patientSearch.toLowerCase())).length === 0 && <div style={{ padding: '10px 14px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>No patients found</div>}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                /* Phase A: Clinic patient search */
                                <div style={{ position: 'relative' }}>
                                    <input type="text" value={cpSearch}
                                        onChange={e => { setCpSearch(e.target.value); setCpDropOpen(true); setNewVisit(p => ({ ...p, clinicPatientId: '' })); }}
                                        onFocus={() => setCpDropOpen(true)}
                                        placeholder="Search clinic patient..."
                                        style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.9rem', boxSizing: 'border-box', paddingRight: newVisit.clinicPatientId ? 32 : 12 }}
                                        autoComplete="off" />
                                    {newVisit.clinicPatientId && <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: '#22c55e', fontWeight: 700, fontSize: '0.8rem' }}>✓</span>}
                                    {cpDropOpen && cpSearch.length > 0 && (
                                        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100, backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8, marginTop: 4, maxHeight: 180, overflowY: 'auto', boxShadow: '0 8px 24px rgba(0,0,0,0.3)' }}>
                                            {clinicPatients.filter(cp => (cp.name || '').toLowerCase().includes(cpSearch.toLowerCase())).slice(0, 8).map(cp => (
                                                <div key={cp.id} onClick={() => { setNewVisit(p => ({ ...p, clinicPatientId: cp.id })); setCpSearch(cp.name); setCpDropOpen(false); }}
                                                    style={{ padding: '10px 14px', cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text-primary)', borderBottom: '1px solid var(--border)' }}
                                                    onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.06)'}
                                                    onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
                                                    {cp.name}
                                                    {cp.phone && <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginLeft: 8 }}>{cp.phone}</span>}
                                                    {!cp.linkedUserId && <span style={{ fontSize: '0.62rem', color: '#f59e0b', marginLeft: 6, fontWeight: 600 }}>no app</span>}
                                                </div>
                                            ))}
                                            {clinicPatients.filter(cp => (cp.name || '').toLowerCase().includes(cpSearch.toLowerCase())).length === 0 && <div style={{ padding: '10px 14px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>No clinic patients found</div>}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                    {/* Family member selector — shown when patient has subprofiles */}
                    {newVisitMode === 'app' && newVisit.patientUserId && visitSubprofiles.length > 0 && (
                        <div style={{ marginBottom: '12px' }}>
                            <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.78rem', fontWeight: '600', color: '#a855f7' }}>👨‍👧 Who is this visit for?</label>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                <button type="button" onClick={() => setNewVisit(p => ({ ...p, subprofileId: '' }))} style={{
                                    padding: '7px 16px', borderRadius: 8, fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
                                    border: !newVisit.subprofileId ? '1.5px solid rgba(224,170,62,0.5)' : '1px solid var(--border)',
                                    backgroundColor: !newVisit.subprofileId ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)',
                                    color: !newVisit.subprofileId ? '#E0AA3E' : 'var(--text-muted)'
                                }}>{patientSearch || 'The patient'} (self)</button>
                                {visitSubprofiles.map(sp => (
                                    <button type="button" key={sp.id} onClick={() => setNewVisit(p => ({ ...p, subprofileId: sp.id }))} style={{
                                        padding: '7px 16px', borderRadius: 8, fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
                                        border: newVisit.subprofileId === sp.id ? '1.5px solid rgba(168,85,247,0.5)' : '1px solid var(--border)',
                                        backgroundColor: newVisit.subprofileId === sp.id ? 'rgba(168,85,247,0.1)' : 'var(--bg-surface)',
                                        color: newVisit.subprofileId === sp.id ? '#a855f7' : 'var(--text-muted)',
                                        display: 'flex', alignItems: 'center', gap: 5
                                    }}>{sp.name} ({sp.relation})</button>
                                ))}
                            </div>
                        </div>
                    )}
                    <div style={{ marginBottom: '12px' }}>
                        <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Chief Complaint</label>
                        <input value={newVisit.chiefComplaint} onChange={(e) => setNewVisit(p => ({ ...p, chiefComplaint: e.target.value }))}
                            placeholder="e.g. Chest pain, headache, follow-up"
                            style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }}
                            onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                            onBlur={(e) => e.target.style.borderColor = 'var(--border)'} />
                        {/* Phase 4 — Template link */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                            <button onClick={() => setShowTemplatePicker(true)} type="button" style={{
                                background: 'none', border: 'none', color: '#E0AA3E',
                                fontSize: '0.8rem', cursor: 'pointer', padding: '2px 0',
                                display: 'flex', alignItems: 'center', gap: '4px', fontWeight: '600'
                            }}>
                                <LayoutTemplate size={14} /> Load from template
                            </button>
                            {selectedTemplate && (
                                <span style={{
                                    fontSize: '0.75rem', color: 'var(--text-muted)',
                                    display: 'flex', alignItems: 'center', gap: '4px'
                                }}>
                                    Using: <strong>{selectedTemplate.name}</strong>
                                    <button onClick={() => setSelectedTemplate(null)} style={{
                                        background: 'none', border: 'none', color: 'var(--text-dim)',
                                        cursor: 'pointer', padding: 0, fontSize: '0.85rem'
                                    }}>×</button>
                                </span>
                            )}
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                        <button onClick={() => setShowNew(false)} style={{
                            padding: '10px 20px', borderRadius: '8px', border: '1px solid var(--border)',
                            background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer'
                        }}>Cancel</button>
                        <button onClick={handleCreate} disabled={creating} style={{
                            padding: '10px 20px', borderRadius: '8px', border: 'none',
                            backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600',
                            cursor: creating ? 'not-allowed' : 'pointer',
                            opacity: creating ? 0.7 : 1
                        }}>{creating ? 'Creating...' : 'Start Visit'}</button>
                    </div>
                </div>
            )}

            {/* Filter + B1 Clinic + B5 Sort */}
            {isPhysician && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14, alignItems: 'center' }}>
                    {/* Status pills */}
                    <div style={{ display: 'flex', gap: 6 }}>
                        {['', 'IN_PROGRESS', 'COMPLETED'].map(s => (
                            <button key={s} onClick={() => setStatusFilter(s)} style={{
                                padding: '5px 14px', borderRadius: '20px', border: statusFilter === s ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)', fontSize: '0.78rem', fontWeight: '600',
                                backgroundColor: statusFilter === s ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)',
                                color: statusFilter === s ? '#E0AA3E' : 'var(--text-muted)', cursor: 'pointer'
                            }}>{s === '' ? 'All' : STATUS_CONFIG[s]?.label || s}</button>
                        ))}
                    </div>

                    {/* B1: Clinic pills */}
                    {uniqueClinics.length > 1 && (
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>Clinic:</span>
                            <button onClick={() => setClinicFilter(null)} style={{ padding: '5px 12px', borderRadius: 20, border: clinicFilter === null ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', backgroundColor: clinicFilter === null ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)', color: clinicFilter === null ? '#E0AA3E' : 'var(--text-muted)' }}>All</button>
                            {uniqueClinics.map(c => (
                                <button key={c.id} onClick={() => setClinicFilter(prev => prev === c.id ? null : c.id)} style={{ padding: '5px 12px', borderRadius: 20, border: clinicFilter === c.id ? '1px solid rgba(59,130,246,0.3)' : '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', backgroundColor: clinicFilter === c.id ? 'rgba(59,130,246,0.1)' : 'var(--bg-surface)', color: clinicFilter === c.id ? '#3b82f6' : 'var(--text-muted)' }}>{c.name}</button>
                            ))}
                        </div>
                    )}

                    {/* B5: Sort control */}
                    <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>Sort:</span>
                        {[{ key: 'newest', label: 'Newest' }, { key: 'oldest', label: 'Oldest' }, { key: 'patient', label: 'Patient' }].map(s => (
                            <button key={s.key} onClick={() => setSortBy(s.key)} style={{ padding: '5px 12px', borderRadius: 20, border: sortBy === s.key ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', backgroundColor: sortBy === s.key ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)', color: sortBy === s.key ? '#E0AA3E' : 'var(--text-muted)' }}>{s.label}</button>
                        ))}
                    </div>
                </div>
            )}


            {/* Empty */}
            {filteredVisits.length === 0 && (!isPhysician ? externalVisits.length === 0 : true) && (
                <div style={{ textAlign: 'center', padding: '4rem 2rem', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
                    <FileText size={48} color="var(--text-dim)" style={{ marginBottom: '16px' }} />
                    <h3 style={{ color: 'var(--text-primary)', margin: '0 0 8px 0' }}>
                        {searchQuery ? 'No visits match your search' : isPhysician ? 'No visits yet' : 'No visit records'}
                    </h3>
                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>
                        {searchQuery ? 'Try a different patient name, complaint, or diagnosis' : isPhysician ? 'Start documenting by creating a new visit' : 'Visit summaries from your doctors will appear here'}
                    </p>
                </div>
            )}

            {/* B4/C5: Grouped list (physician) or patient view */}
            {isPhysician && groupedVisits ? (
                groupedVisits.map(([groupLabel, groupItems]) => (
                    <div key={groupLabel} style={{ marginBottom: 8 }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '6px 4px', marginBottom: 6 }}>
                            {groupLabel} <span style={{ fontWeight: 400, color: 'var(--text-dim)' }}>({groupItems.length})</span>
                        </div>
                        <div style={{ display: 'grid', gap: '8px' }}>
                            {groupItems.map(visit => renderVisitRow(visit))}
                        </div>
                    </div>
                ))
            ) : patientView === 'timeline' ? (
                /* C5: Timeline view for patients */
                <div style={{ position: 'relative', paddingLeft: 28 }}>
                    <div style={{ position: 'absolute', left: 10, top: 0, bottom: 0, width: 2, backgroundColor: 'var(--border)', borderRadius: 2 }} />
                    {filteredVisits.map((visit, i) => {
                        const st = STATUS_CONFIG[visit.status] || STATUS_CONFIG.IN_PROGRESS;
                        return (
                            <div key={visit.id} style={{ position: 'relative', marginBottom: 20 }}>
                                <div style={{ position: 'absolute', left: -22, top: 16, width: 12, height: 12, borderRadius: '50%', backgroundColor: st.color, border: '2px solid var(--bg-page)', boxShadow: `0 0 0 3px ${st.color}30` }} />
                                {renderVisitRow(visit)}
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div style={{ display: 'grid', gap: '10px' }}>
                    {filteredVisits.map(visit => renderVisitRow(visit))}
                </div>
            )}
            {/* External Visits — Patient only */}
            {!isPhysician && externalVisits.length > 0 && (
                <div style={{ marginTop: 24 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                        <Globe size={16} color="#0ea5e9" />
                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>External Visits</span>
                        <span style={{ fontSize: '0.7rem', fontWeight: 500, color: 'var(--text-dim)' }}>({externalVisits.length} self-documented)</span>
                    </div>
                    <div style={{ display: 'grid', gap: '10px' }}>
                        {externalVisits.map(ev => {
                            const meds = Array.isArray(ev.medications) ? ev.medications : [];
                            const followUp = ev.followUpDate ? (() => {
                                const diff = Math.ceil((new Date(ev.followUpDate) - new Date()) / 86400000);
                                if (diff < 0) return { label: 'Overdue', color: '#ef4444' };
                                if (diff === 0) return { label: 'Today', color: '#f59e0b' };
                                return { label: `in ${diff}d`, color: '#3b82f6' };
                            })() : null;
                            return (
                                <div key={ev.id} style={{
                                    display: 'flex', alignItems: 'center', gap: '16px',
                                    padding: '16px 20px', borderRadius: '10px',
                                    backgroundColor: 'var(--bg-surface)', border: '1px solid rgba(14,165,233,0.2)',
                                    cursor: 'default'
                                }}>
                                    <div style={{ width: 42, height: 42, borderRadius: 10, background: 'linear-gradient(135deg, rgba(14,165,233,0.15), rgba(14,165,233,0.05))', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                        <Globe size={20} color="#0ea5e9" />
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)', marginBottom: 2 }}>
                                            {ev.diagnosis || ev.chiefComplaint || 'External Visit'}
                                            <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}> · {ev.clinicName || 'External clinic'}</span>
                                            <span style={{ marginLeft: 8, fontSize: '0.6rem', fontWeight: 700, padding: '2px 8px', borderRadius: 8, backgroundColor: 'rgba(14,165,233,0.1)', color: '#0ea5e9' }}>External</span>
                                        </div>
                                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', gap: '12px', marginTop: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                                            <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Stethoscope size={12} /> Dr. {ev.doctorName}</span>
                                            {ev.specialty && <span style={{ color: 'var(--text-dim)' }}>· {ev.specialty}</span>}
                                            <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Calendar size={12} /> {new Date(ev.visitDate).toLocaleDateString()}</span>
                                            {meds.length > 0 && <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Pill size={11} /> {meds.length} med{meds.length > 1 ? 's' : ''}</span>}
                                            {followUp && (
                                                <span style={{ display: 'flex', alignItems: 'center', gap: 3, color: followUp.color, fontWeight: 700, fontSize: '0.72rem' }}>
                                                    <Clock size={11} /> Follow-up {followUp.label}
                                                </span>
                                            )}
                                        </div>
                                        {ev.notes && (
                                            <div style={{ marginTop: 6, fontSize: '0.78rem', color: 'var(--text-dim)', fontStyle: 'italic', maxHeight: 40, overflow: 'hidden' }}>
                                                {ev.notes}
                                            </div>
                                        )}
                                        {meds.length > 0 && (
                                            <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                                {meds.map((m, i) => (
                                                    <span key={i} style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: 6, backgroundColor: 'rgba(224,170,62,0.06)', border: '1px solid rgba(224,170,62,0.12)', color: 'var(--text-primary)', fontWeight: 500 }}>
                                                        {m.drugName} {m.dosage && `· ${m.dosage}`}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
                                        <span style={{ fontSize: '0.7rem', fontWeight: '600', padding: '4px 10px', borderRadius: '12px', backgroundColor: 'rgba(14,165,233,0.1)', color: '#0ea5e9' }}>Self-documented</span>
                                        <button onClick={() => {
                                            setConfirmModal({
                                                isOpen: true,
                                                title: 'Delete External Visit',
                                                message: 'Delete this external visit record?',
                                                onConfirm: async () => {
                                                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                                                    try {
                                                        await api.delete(`/patients/external-visits/${ev.id}`);
                                                        setExternalVisits(prev => prev.filter(v => v.id !== ev.id));
                                                    } catch { setError('Failed to delete'); }
                                                }
                                            });
                                        }} style={{ display: 'flex', alignItems: 'center', gap: 3, padding: '4px 8px', borderRadius: 6, border: '1px solid rgba(239,68,68,0.2)', background: 'none', color: '#ef4444', fontSize: '0.7rem', fontWeight: 600, cursor: 'pointer' }}>
                                            <Trash2 size={11} /> Delete
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
            {/* Phase 4 — Template Picker Modal */}
            <ConfirmModal
                isOpen={confirmModal.isOpen}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmLabel="Delete"
                onConfirm={confirmModal.onConfirm}
                onCancel={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
            />
            <ConfirmModal
                isOpen={!!deleteVisitId}
                title="Delete Visit"
                message="This will permanently delete this visit and all associated prescriptions and investigations. This action cannot be undone."
                confirmLabel="Delete"
                onConfirm={handleDeleteVisit}
                onCancel={() => setDeleteVisitId(null)}
            />
            <VisitTemplatePicker
                isOpen={showTemplatePicker}
                onClose={() => setShowTemplatePicker(false)}
                onSelect={(template) => {
                    setSelectedTemplate(template);
                    if (template.chiefComplaint) {
                        setNewVisit(p => ({ ...p, chiefComplaint: template.chiefComplaint }));
                    }
                    setShowTemplatePicker(false);
                }}
            />
        </div>
    );
};

export default VisitsPage;
