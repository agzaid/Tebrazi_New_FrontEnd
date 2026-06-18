import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Users, Search, UserPlus, Check, X, Clock,
    Mail, Phone, MoreHorizontal, Trash2, Pin, Tag as TagIcon, FilterX,
    Stethoscope, Shield, Calendar, ClipboardList, MessageSquare, Pill,
    Heart, AlertCircle, ArrowUpDown, LayoutList, LayoutGrid, ChevronRight, MapPin, Building2,
    Globe, Save, Edit3, FilePlus
} from 'lucide-react';
import api from '../services/api';
import toast from '../utils/toast';
import LoadingSpinner from '../components/LoadingSpinner';
import VerifiedBadge from '../components/VerifiedBadge';
import PatientNoteDrawer from '../components/PatientNoteDrawer';
import { useUserContext } from '../contexts/UserContextProvider';
import ConfirmModal from '../components/ConfirmModal';

const ConnectionsPage = () => {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const { activeContext, isPersonalMode, isClinicMode } = useUserContext();
    const [connections, setConnections] = useState([]);
    const [pending, setPending] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Search + invite
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [searching, setSearching] = useState(false);
    const [showSearch, setShowSearch] = useState(false);

    // Notes and tags (physician only)
    const [notesSummary, setNotesSummary] = useState({ notes: {}, tags: {} });
    const [drawerPatient, setDrawerPatient] = useState(null);
    const [filterTag, setFilterTag] = useState('');
    const [specialtyFilter, setSpecialtyFilter] = useState('');
    const [clinicalSummaries, setClinicalSummaries] = useState({});
    const [sortBy, setSortBy] = useState('name');
    const [viewMode, setViewMode] = useState('list');
    const [clinicPatients, setClinicPatients] = useState([]);
    const [availability, setAvailability] = useState({});
    const [patientFilter, setPatientFilter] = useState(''); // inline search over existing patients

    const [inviteEmail, setInviteEmail] = useState('');
    const [inviteSending, setInviteSending] = useState(false);
    const [inviteSent, setInviteSent] = useState(false);
    const [inviteLink, setInviteLink] = useState('');
    const [linkCopied, setLinkCopied] = useState(false);
    const [showCreateForm, setShowCreateForm] = useState(false);
    const [newPatient, setNewPatient] = useState({ name: '', phone: '', email: '', dateOfBirth: '', gender: '', bloodType: '', nationalId: '', allergiesText: '', chronicText: '', notes: '' });
    const [creating, setCreating] = useState(false);
    const [createSuccess, setCreateSuccess] = useState('');
    const [confirmRemoveId, setConfirmRemoveId] = useState(null);
    const [confirmModal, setConfirmModal] = useState({ isOpen: false, title: '', message: '', onConfirm: () => {} });
    const [expandedDoc, setExpandedDoc] = useState(null); // M4.4: expanded doctor profile card
    const [hoveredId, setHoveredId] = useState(null);
    const [clinicDirectory, setClinicDirectory] = useState([]); // M4.1: clinic directory
    // D4: patient-side doctor search
    const [doctorFilter, setDoctorFilter] = useState('');
    // D1: last visit per doctor
    const [lastVisitMap, setLastVisitMap] = useState({});

    // Family member sharing (patient only)
    const [mySubprofiles, setMySubprofiles] = useState([]);
    const [showShareDropdown, setShowShareDropdown] = useState(null); // physicianUserId

    // External doctors (patient-managed, non-Tebrazi)
    const [externalDoctors, setExternalDoctors] = useState([]);
    const [showExtDocForm, setShowExtDocForm] = useState(false);
    const [extDocSaving, setExtDocSaving] = useState(false);
    const [editingExtDoc, setEditingExtDoc] = useState(null);
    const [extDocForm, setExtDocForm] = useState({ name: '', specialty: '', clinicName: '', phone: '', email: '', address: '', notes: '' });

    // PIN connection
    const [activePin, setActivePin] = useState(null);
    const [pinCountdown, setPinCountdown] = useState(0);
    const [pinGenerating, setPinGenerating] = useState(false);
    // Patient PIN entry
    const [patientPin, setPatientPin] = useState(['', '', '', '']);
    const [pinConnecting, setPinConnecting] = useState(false);
    const [pinSuccess, setPinSuccess] = useState(null);
    // QR code (local, base64)
    const [qrData, setQrData] = useState(null);

    const userType = JSON.parse(localStorage.getItem('user') || '{}').userType;
    // In Personal Health mode, physician should see patient view ("My Doctors")
    // In Clinic mode, receptionist should see physician's patient view ("My Patients")
    const isPhysician = (userType === 'PHYSICIAN' && !isPersonalMode) || isClinicMode;

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const calls = [
                api.get('/connections?status=ACCEPTED'),
                api.get('/connections?status=PENDING'),
            ];
            if (isPhysician) calls.push(api.get('/patient-notes/bulk/summary'));

            const [acceptedRes, pendingRes, notesRes] = await Promise.allSettled(calls);
            if (acceptedRes.status === 'fulfilled') setConnections(acceptedRes.value.data);
            if (pendingRes.status === 'fulfilled') setPending(pendingRes.value.data);
            if (notesRes?.status === 'fulfilled') setNotesSummary(notesRes.value.data);

            // Only show error if both main calls failed
            if (acceptedRes.status === 'rejected' && pendingRes.status === 'rejected') {
                setError('Failed to load connections');
            }
        } catch (err) {
            setError('Failed to load connections');
        } finally {
            setLoading(false);
        }
    }, [isPhysician]);

    // Keep a stable alias so existing callers (handleAccept, handleReject, etc.) still work
    const fetchConnections = fetchData;
    const fetchNotesSummary = fetchData;

    useEffect(() => { 
        fetchData(); 
    }, [fetchData]);

    // Fetch external doctors for patients
    useEffect(() => {
        if (isPhysician) return;
        api.get('/patients/external-doctors')
            .then(r => setExternalDoctors(r.data || []))
            .catch(() => {});
    }, [isPhysician]);

    // M4.1: Fetch clinic directory for patients
    useEffect(() => {
        if (isPhysician) return;
        api.get('/clinics/directory').then(r => setClinicDirectory(r.data || [])).catch(() => {});
    }, [isPhysician, connections]);

    // Fetch clinical summaries for physician view
    useEffect(() => {
        if (!isPhysician || connections.length === 0) return;
        api.get('/connections/patient-summaries').then(r => setClinicalSummaries(r.data || {})).catch(() => {});
    }, [connections, isPhysician]);

    // Fetch clinic patients (physician-owned charts)
    useEffect(() => {
        if (!isPhysician) return;
        api.get('/connections/clinic-patients').then(r => setClinicPatients(r.data || [])).catch(() => {});
    }, [isPhysician, connections]);

    // PE5: Fetch next available slot for each connected doctor (patient only)
    useEffect(() => {
        if (isPhysician || connections.length === 0) return;
        const fetchAvailability = async () => {
            const avail = {};
            for (const conn of connections.slice(0, 10)) {
                const docId = conn.physicianUserId;
                if (!docId) continue;
                try {
                    const today = new Date().toISOString().split('T')[0];
                    const res = await api.get(`/appointments?physicianId=${docId}&dateFrom=${today}&status=AVAILABLE&limit=1`);
                    const next = res.data?.[0];
                    if (next) {
                        avail[docId] = { date: next.appointmentDate, time: next.startTime };
                    }
                } catch { /* silent */ }
            }
            setAvailability(avail);
        };
        fetchAvailability();
    }, [connections, isPhysician]);


    // D1: Fetch last visit per connected doctor (patient only)
    useEffect(() => {
        if (isPhysician || connections.length === 0) return;
        api.get('/visits/inbox').then(r => {
            const map = {};
            (r.data || []).forEach(v => {
                const docId = v.physicianUserId || v.physician?.userId;
                if (docId && !map[docId]) map[docId] = v.visitDate;
            });
            setLastVisitMap(map);
        }).catch(() => {});
    }, [connections, isPhysician]);

    // Fetch patient's own family subprofiles (for sharing dropdown)
    useEffect(() => {
        if (isPhysician) return;
        const userId = JSON.parse(localStorage.getItem('user') || '{}').id;
        if (!userId) return;
        api.get(`/patients/${userId}/family-members`)
            .then(r => setMySubprofiles(r.data || []))
            .catch(() => {});
    }, [isPhysician]);

    // Family member sharing handlers
    const handleShareMember = async (physicianUserId, subprofileId, memberName) => {
        try {
            await api.post('/connections/assign-subprofile', { physicianUserId, subprofileId });
            toast.success(`${memberName} shared successfully`);
            setShowShareDropdown(null);
            fetchConnections();
        } catch (err) {
            toast.error(err.response?.data?.error || 'Failed to share family member');
        }
    };

    const handleRevokeMember = (subprofileId, physicianUserId, memberName) => {
        setConfirmModal({
            isOpen: true,
            title: 'Remove Access',
            message: `Remove access to ${memberName}? The doctor won't be able to start new visits for them.`,
            onConfirm: async () => {
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                try {
                    await api.delete(`/connections/unassign-subprofile/${subprofileId}/${physicianUserId}`);
                    toast.success(`Access to ${memberName} revoked`);
                    fetchConnections();
                } catch (err) {
                    toast.error(err.response?.data?.error || 'Failed to revoke access');
                }
            }
        });
    };

    const handleSearch = async (q) => {
        setSearchQuery(q);
        if (q.length < 2) { setSearchResults([]); return; }
        setSearching(true);
        try {
            const res = await api.get(`/connections/search?q=${encodeURIComponent(q)}`);
            setSearchResults(res.data);
        } catch { /* ignore */ }
        finally { setSearching(false); }
    };

    const handleRequest = async (email) => {
        try {
            await api.post('/connections/request', { targetEmail: email });
            setSearchResults(prev => prev.filter(u => u.email !== email));
            fetchConnections();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to send request');
        }
    };

    const handleInviteEmail = async () => {
        if (!inviteEmail) return;
        setInviteSending(true);
        try {
            await api.post('/connections/invite-email', { email: inviteEmail });
            setInviteSent(true);
            setInviteEmail('');
            setTimeout(() => setInviteSent(false), 4000);
        } catch (err) { setError(err.response?.data?.error || 'Failed to send invite'); }
        finally { setInviteSending(false); }
    };

    const fetchInviteLink = async () => {
        if (inviteLink) return;
        try {
            const res = await api.get('/connections/invite-link');
            setInviteLink(res.data.inviteUrl);
        } catch { /* silent */ }
    };

    const copyLink = () => {
        navigator.clipboard.writeText(inviteLink);
        setLinkCopied(true);
        setTimeout(() => setLinkCopied(false), 2000);
    };

    // ── PIN Handlers ─────────────────────────────────────────────────────────
    const handleGeneratePin = async () => {
        setPinGenerating(true);
        try {
            const res = await api.post('/connections/generate-pin', { clinicId: activeContext?.clinicId || undefined });
            setActivePin(res.data);
            setPinCountdown(res.data.expiresInSeconds || 300);
        } catch (err) { setError(err.response?.data?.error || 'Failed to generate PIN'); }
        finally { setPinGenerating(false); }
    };

    // Countdown timer for active PIN
    useEffect(() => {
        if (pinCountdown <= 0) { if (activePin) setActivePin(null); return; }
        const timer = setInterval(() => setPinCountdown(c => c - 1), 1000);
        return () => clearInterval(timer);
    }, [pinCountdown, activePin]);

    const handlePinInput = (index, value) => {
        if (!/^\d?$/.test(value)) return;
        const newPin = [...patientPin];
        newPin[index] = value;
        setPatientPin(newPin);
        // Auto-focus next input
        if (value && index < 3) {
            document.getElementById(`pin-input-${index + 1}`)?.focus();
        }
    };

    const handlePinKeyDown = (index, e) => {
        if (e.key === 'Backspace' && !patientPin[index] && index > 0) {
            document.getElementById(`pin-input-${index - 1}`)?.focus();
        }
    };

    const handleConnectByPin = async () => {
        const pin = patientPin.join('');
        if (pin.length !== 4) return setError('Please enter a 4-digit PIN');
        setPinConnecting(true);
        try {
            const res = await api.post('/connections/connect-by-pin', { pin });
            setPinSuccess(res.data);
            setPatientPin(['', '', '', '']);
            fetchConnections();
            setTimeout(() => setPinSuccess(null), 5000);
        } catch (err) { setError(err.response?.data?.error || 'Failed to connect'); }
        finally { setPinConnecting(false); }
    };

    const fetchQrCode = async () => {
        if (qrData) return;
        try {
            const res = await api.get('/connections/qr-code');
            setQrData(res.data);
        } catch { /* silent */ }
    };

    const handleCreatePatient = async () => {
        if (!newPatient.name) return setError('Patient name is required');
        setCreating(true);
        try {
            const payload = {
                ...newPatient,
                allergies: newPatient.allergiesText ? newPatient.allergiesText.split(',').map(s => s.trim()).filter(Boolean) : [],
                chronicConditions: newPatient.chronicText ? newPatient.chronicText.split(',').map(s => s.trim()).filter(Boolean) : [],
            };
            delete payload.allergiesText;
            delete payload.chronicText;
            const res = await api.post('/connections/clinic-patients', payload);
            setCreateSuccess(`✓ ${res.data.patient.name} added successfully!`);
            setNewPatient({ name: '', phone: '', email: '', dateOfBirth: '', gender: '', bloodType: '', nationalId: '', allergiesText: '', chronicText: '', notes: '' });
            setShowCreateForm(false);
            api.get('/connections/clinic-patients').then(r => setClinicPatients(r.data || [])).catch(() => {});
            setTimeout(() => setCreateSuccess(''), 4000);
        } catch (err) { setError(err.response?.data?.error || 'Failed to create patient file'); }
        finally { setCreating(false); }
    };

    const handleAccept = async (id) => {
        try {
            await api.put(`/connections/${id}/accept`);
            fetchConnections();
        } catch (err) { setError(err.response?.data?.error || 'Failed to accept'); }
    };

    const handleReject = async (id) => {
        try {
            await api.put(`/connections/${id}/reject`);
            fetchConnections();
        } catch (err) { setError(err.response?.data?.error || 'Failed to reject'); }
    };

    const handleRemove = async (id) => {
        if (confirmRemoveId !== id) { setConfirmRemoveId(id); return; }
        setConfirmRemoveId(null);
        try {
            await api.delete(`/connections/${id}`);
            fetchConnections();
        } catch (err) { setError(err.response?.data?.error || 'Failed to remove'); }
    };

    const saveExternalDoctor = async () => {
        if (!extDocForm.name.trim()) { setError('Doctor name is required'); return; }
        setExtDocSaving(true);
        try {
            if (editingExtDoc) {
                await api.put(`/patients/external-doctors/${editingExtDoc}`, extDocForm);
            } else {
                await api.post('/patients/external-doctors', extDocForm);
            }
            const res = await api.get('/patients/external-doctors');
            setExternalDoctors(res.data || []);
            setShowExtDocForm(false);
            setEditingExtDoc(null);
            setExtDocForm({ name: '', specialty: '', clinicName: '', phone: '', email: '', address: '', notes: '' });
        } catch (err) { setError(err.response?.data?.error || 'Failed to save doctor'); }
        finally { setExtDocSaving(false); }
    };

    const filteredConnections = (isPhysician && filterTag)
        ? connections.filter(conn => notesSummary.tags[conn.patientUserId]?.some(t => t.tag === filterTag))
        : (!isPhysician && specialtyFilter)
            ? connections.filter(conn => (conn.physicianUser?.physicianProfile?.specialty || 'General') === specialtyFilter)
            : connections;

    // Sort logic for physician view
    const sortedConnections = isPhysician ? [...filteredConnections].sort((a, b) => {
        if (sortBy === 'lastVisit') {
            const da = clinicalSummaries[a.patientUserId]?.lastVisitDate;
            const db = clinicalSummaries[b.patientUserId]?.lastVisitDate;
            return (db ? new Date(db) : 0) - (da ? new Date(da) : 0);
        }
        if (sortBy === 'date') return new Date(b.connectedAt || 0) - new Date(a.connectedAt || 0);
        const na = (a.patientUser?.displayName || '').toLowerCase();
        const nb = (b.patientUser?.displayName || '').toLowerCase();
        return na.localeCompare(nb);
    }) : filteredConnections;

    // Inline patient filter — applied after sort so results stay ordered
    const q = (isPhysician ? patientFilter : doctorFilter).toLowerCase().trim();
    // For patients: filter out subprofile-specific connections (shown inside expanded card)
    const baseConnections = !isPhysician
        ? sortedConnections.filter(conn => !conn.subprofileId)
        : sortedConnections;
    const displayConnections = q
        ? baseConnections.filter(conn => {
            const name = (conn.patientUser?.displayName || conn.physicianUser?.displayName || '').toLowerCase();
            const email = (conn.patientUser?.email || conn.physicianUser?.email || '').toLowerCase();
            const phone = (conn.patientUser?.phone || conn.physicianUser?.phone || '').toLowerCase();
            const specialty = (!isPhysician ? (conn.physicianUser?.physicianProfile?.specialty || '') : '').toLowerCase();
            return name.includes(q) || email.includes(q) || phone.includes(q) || specialty.includes(q);
          })
        : baseConnections;

    // Patient-only: get unique specialties from connected doctors
    const doctorSpecialties = !isPhysician
        ? [...new Set(connections.map(c => c.physicianUser?.physicianProfile?.specialty || 'General'))]
        : [];

    const uniqueTags = isPhysician
        ? Object.values(notesSummary.tags).flat().reduce((acc, t) => {
            if (!acc.find(x => x.tag === t.tag)) acc.push(t);
            return acc;
        }, [])
        : [];

    if (loading) return <LoadingSpinner message="Loading connections..." />;

    const title = isPhysician
        ? t('connections.myPatients', 'My Patients')
        : t('connections.myDoctors', 'My Doctors');
    const subtitle = isPhysician
        ? t('connections.physSubtitle', 'Patients connected to your practice')
        : t('connections.patSubtitle', 'Physicians you are connected with');

    return (
        <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px 0' }}>
                        {title}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>{subtitle}</p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => setShowSearch(!showSearch)} style={{
                        display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px',
                        borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000',
                        fontSize: '0.9rem', fontWeight: '600', cursor: 'pointer'
                    }}>
                        <UserPlus size={18} />
                        {isPhysician ? t('connections.addPatient', 'Add Patient') : t('connections.addDoctor', 'Add Doctor')}
                    </button>
                    {!isPhysician && (
                        <button onClick={() => { setShowExtDocForm(!showExtDocForm); setEditingExtDoc(null); setExtDocForm({ name: '', specialty: '', clinicName: '', phone: '', email: '', address: '', notes: '' }); }} style={{
                            display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px',
                            borderRadius: '8px',
                            border: showExtDocForm ? '1px solid rgba(14,165,233,0.4)' : '1px solid var(--border)',
                            backgroundColor: showExtDocForm ? 'rgba(14,165,233,0.08)' : 'var(--bg-surface)',
                            color: showExtDocForm ? '#0ea5e9' : 'var(--text-primary)',
                            fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer'
                        }}>
                            <Globe size={16} /> Add External
                        </button>
                    )}
                </div>
            </div>

            {/* Physician Stats Bar */}
            {isPhysician && connections.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px', marginBottom: '16px' }}>
                    {[
                        { label: 'Connected', value: connections.length, icon: Users, color: '#E0AA3E' },
                        { label: 'Clinic Files', value: clinicPatients.length, icon: ClipboardList, color: '#3b82f6' },
                        { label: 'Pending', value: pending.length, icon: Clock, color: '#f59e0b' },
                        { label: 'Pinned', value: Object.values(notesSummary.notes || {}).filter(n => n?.isPinned).length, icon: Pin, color: '#3b82f6' },
                        { label: 'Overdue F/U', value: Object.values(clinicalSummaries).filter(s => s?.hasOverdueFollowUp).length, icon: AlertCircle, color: '#ef4444' },
                    ].map((s, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 14px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                            <div style={{ width: '34px', height: '34px', borderRadius: '9px', background: `${s.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <s.icon size={16} style={{ color: s.color }} />
                            </div>
                            <div>
                                <div style={{ fontSize: '1.15rem', fontWeight: '700', color: 'var(--text-primary)' }}>{s.value}</div>
                                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{s.label}</div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Inline Patient Search — always visible for physicians with patients */}
            {isPhysician && connections.length > 0 && (
                <div style={{ position: 'relative', marginBottom: '14px' }}>
                    <Search
                        size={16}
                        color={patientFilter ? '#E0AA3E' : 'var(--text-muted)'}
                        style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                    />
                    <input
                        id="patient-list-search"
                        type="text"
                        value={patientFilter}
                        onChange={e => setPatientFilter(e.target.value)}
                        placeholder="Search patients by name, email, or phone..."
                        style={{
                            width: '100%',
                            padding: '11px 40px 11px 42px',
                            borderRadius: '10px',
                            border: `1px solid ${patientFilter ? '#E0AA3E' : 'var(--border)'}`,
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-primary)',
                            fontSize: '0.9rem',
                            outline: 'none',
                            boxSizing: 'border-box',
                            transition: 'border-color 150ms ease'
                        }}
                        onFocus={e => e.target.style.borderColor = '#E0AA3E'}
                        onBlur={e => e.target.style.borderColor = patientFilter ? '#E0AA3E' : 'var(--border)'}
                    />
                    {patientFilter && (
                        <button
                            onClick={() => setPatientFilter('')}
                            style={{
                                position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)',
                                background: 'none', border: 'none', cursor: 'pointer',
                                color: 'var(--text-muted)', display: 'flex', alignItems: 'center', padding: '2px'
                            }}
                            title="Clear search"
                        >
                            <X size={15} />
                        </button>
                    )}
                </div>
            )}

            {/* Physician Sort + View Controls */}
            {isPhysician && connections.length > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <ArrowUpDown size={14} color="var(--text-muted)" />
                        {[
                            { key: 'name', label: 'Name' },
                            { key: 'lastVisit', label: 'Last Visit' },
                            { key: 'date', label: 'Connected' },
                        ].map(s => (
                            <button key={s.key} onClick={() => setSortBy(s.key)} style={{
                                padding: '4px 12px', borderRadius: '14px', border: 'none', fontSize: '0.75rem', fontWeight: '600', cursor: 'pointer',
                                backgroundColor: sortBy === s.key ? 'rgba(224,170,62,0.12)' : 'transparent',
                                color: sortBy === s.key ? '#E0AA3E' : 'var(--text-muted)'
                            }}>{s.label}</button>
                        ))}
                    </div>
                    <div style={{ display: 'flex', gap: '4px' }}>
                        <button onClick={() => setViewMode('list')} style={{ padding: '6px', borderRadius: '6px', border: 'none', cursor: 'pointer', background: viewMode === 'list' ? 'rgba(224,170,62,0.12)' : 'transparent' }}>
                            <LayoutList size={16} color={viewMode === 'list' ? '#E0AA3E' : 'var(--text-muted)'} />
                        </button>
                        <button onClick={() => setViewMode('grid')} style={{ padding: '6px', borderRadius: '6px', border: 'none', cursor: 'pointer', background: viewMode === 'grid' ? 'rgba(224,170,62,0.12)' : 'transparent' }}>
                            <LayoutGrid size={16} color={viewMode === 'grid' ? '#E0AA3E' : 'var(--text-muted)'} />
                        </button>
                    </div>
                </div>
            )}

            {/* PE1: Patient Doctor Stats */}
            {!isPhysician && (connections.length > 0 || externalDoctors.length > 0) && (
                <div style={{
                    display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                    gap: '12px', marginBottom: '20px'
                }}>
                    {[
                        { label: 'My Doctors', value: connections.length, icon: Stethoscope, color: '#E0AA3E' },
                        { label: 'Specialties', value: doctorSpecialties.length, icon: Shield, color: '#3b82f6' },
                        { label: 'Pending', value: pending.length, icon: Clock, color: '#f59e0b' },
                        ...(externalDoctors.length > 0 ? [{ label: 'External', value: externalDoctors.length, icon: Globe, color: '#0ea5e9' }] : []),
                    ].map((s, i) => (
                        <div key={i} style={{
                            display: 'flex', alignItems: 'center', gap: '10px',
                            padding: '12px 14px', borderRadius: '10px',
                            backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)'
                        }}>
                            <div style={{
                                width: '34px', height: '34px', borderRadius: '9px',
                                background: `${s.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center'
                            }}>
                                <s.icon size={16} style={{ color: s.color }} />
                            </div>
                            <div>
                                <div style={{ fontSize: '1.15rem', fontWeight: '700', color: 'var(--text-primary)' }}>{s.value}</div>
                                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{s.label}</div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* External Doctor Form — Patient only */}
            {!isPhysician && showExtDocForm && (
                <div style={{
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid rgba(14,165,233,0.25)', padding: '24px', marginBottom: '20px'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                        <Globe size={18} color="#0ea5e9" />
                        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                            {editingExtDoc ? 'Edit External Doctor' : 'Add External Doctor'}
                        </h3>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>Add a doctor who is not on Tebrazi</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Doctor Name *</label>
                            <input value={extDocForm.name} onChange={e => setExtDocForm(p => ({ ...p, name: e.target.value }))}
                                placeholder="e.g. Dr. Mohamed Ali"
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Specialty</label>
                            <input value={extDocForm.specialty} onChange={e => setExtDocForm(p => ({ ...p, specialty: e.target.value }))}
                                placeholder="e.g. Cardiology"
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }} />
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Clinic / Hospital</label>
                            <input value={extDocForm.clinicName} onChange={e => setExtDocForm(p => ({ ...p, clinicName: e.target.value }))}
                                placeholder="e.g. Cairo General Hospital"
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Phone</label>
                            <input value={extDocForm.phone} onChange={e => setExtDocForm(p => ({ ...p, phone: e.target.value }))}
                                placeholder="e.g. +20 100 123 4567"
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Email</label>
                            <input value={extDocForm.email} onChange={e => setExtDocForm(p => ({ ...p, email: e.target.value }))}
                                placeholder="doctor@email.com"
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }} />
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Address</label>
                            <input value={extDocForm.address} onChange={e => setExtDocForm(p => ({ ...p, address: e.target.value }))}
                                placeholder="Clinic address"
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Notes</label>
                            <input value={extDocForm.notes} onChange={e => setExtDocForm(p => ({ ...p, notes: e.target.value }))}
                                placeholder="Any notes about this doctor..."
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box' }} />
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                        <button onClick={() => { setShowExtDocForm(false); setEditingExtDoc(null); setExtDocForm({ name: '', specialty: '', clinicName: '', phone: '', email: '', address: '', notes: '' }); }} style={{
                            padding: '10px 20px', borderRadius: '8px', border: '1px solid var(--border)',
                            background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer'
                        }}>Cancel</button>
                        <button onClick={saveExternalDoctor} disabled={extDocSaving} style={{
                            padding: '10px 20px', borderRadius: '8px', border: 'none',
                            backgroundColor: '#0ea5e9', color: '#fff', fontWeight: '600',
                            cursor: extDocSaving ? 'not-allowed' : 'pointer', opacity: extDocSaving ? 0.7 : 1,
                            display: 'flex', alignItems: 'center', gap: 6
                        }}><Save size={14} /> {extDocSaving ? 'Saving...' : editingExtDoc ? 'Update Doctor' : 'Save Doctor'}</button>
                    </div>
                </div>
            )}

            {/* Patient PIN Entry — connect to doctor by code */}
            {!isPhysician && (
                <div style={{
                    marginBottom: '20px', padding: '16px', borderRadius: '10px',
                    border: '1px solid rgba(224,170,62,0.25)', background: 'rgba(224,170,62,0.04)'
                }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-primary)', marginBottom: '10px' }}>
                        🔢 Connect to Your Doctor
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                        Ask your doctor for the 4-digit connection code
                    </div>

                    {pinSuccess ? (
                        <div style={{
                            textAlign: 'center', padding: '16px', borderRadius: '8px',
                            background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.25)'
                        }}>
                            <div style={{ fontSize: '2rem', marginBottom: '8px' }}>✅</div>
                            <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#22c55e', marginBottom: '4px' }}>
                                {pinSuccess.alreadyConnected ? 'Already Connected!' : 'Connected Successfully!'}
                            </div>
                            {pinSuccess.physician && (
                                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                                    Dr. {pinSuccess.physician.name} — {pinSuccess.physician.specialty}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'center' }}>
                            {[0, 1, 2, 3].map(i => (
                                <input
                                    key={i}
                                    id={`pin-input-${i}`}
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={1}
                                    value={patientPin[i]}
                                    onChange={(e) => handlePinInput(i, e.target.value)}
                                    onKeyDown={(e) => handlePinKeyDown(i, e)}
                                    style={{
                                        width: '52px', height: '56px', textAlign: 'center',
                                        fontSize: '1.5rem', fontWeight: '800', fontFamily: 'monospace',
                                        borderRadius: '10px', border: `2px solid ${patientPin[i] ? '#E0AA3E' : 'var(--border)'}`,
                                        backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)',
                                        outline: 'none', transition: 'border-color 150ms'
                                    }}
                                    onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                                    onBlur={(e) => { if (!patientPin[i]) e.target.style.borderColor = 'var(--border)'; }}
                                />
                            ))}
                            <button
                                onClick={handleConnectByPin}
                                disabled={pinConnecting || patientPin.join('').length !== 4}
                                style={{
                                    padding: '14px 20px', borderRadius: '10px', border: 'none',
                                    background: 'linear-gradient(135deg, #E0AA3E, #F5C451)', color: '#000',
                                    fontSize: '0.88rem', fontWeight: '700', cursor: 'pointer',
                                    opacity: (pinConnecting || patientPin.join('').length !== 4) ? 0.5 : 1,
                                    whiteSpace: 'nowrap'
                                }}
                            >
                                {pinConnecting ? '...' : 'Connect'}
                            </button>
                        </div>
                    )}
                </div>
            )}
            {/* PE3: Specialty Filter (patient only) */}
            {!isPhysician && doctorSpecialties.length > 1 && (
                <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
                    <button onClick={() => setSpecialtyFilter('')} style={{
                        padding: '6px 14px', borderRadius: '20px', border: 'none',
                        fontSize: '0.8rem', fontWeight: '600',
                        backgroundColor: !specialtyFilter ? 'rgba(224,170,62,0.12)' : 'var(--bg-surface)',
                        color: !specialtyFilter ? '#E0AA3E' : 'var(--text-muted)', cursor: 'pointer'
                    }}>All Specialties</button>
                    {doctorSpecialties.map(spec => (
                        <button key={spec} onClick={() => setSpecialtyFilter(specialtyFilter === spec ? '' : spec)} style={{
                            padding: '6px 14px', borderRadius: '20px', border: 'none',
                            fontSize: '0.8rem', fontWeight: '600',
                            backgroundColor: specialtyFilter === spec ? 'rgba(59,130,246,0.12)' : 'var(--bg-surface)',
                            color: specialtyFilter === spec ? '#3b82f6' : 'var(--text-muted)', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', gap: '4px'
                        }}><Stethoscope size={12} /> {spec}</button>
                    ))}
                </div>
            )}

            {/* D4: Patient-side doctor search */}
            {!isPhysician && connections.length > 2 && (
                <div style={{ position: 'relative', marginBottom: '14px' }}>
                    <Search size={16} color={doctorFilter ? '#E0AA3E' : 'var(--text-muted)'} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                    <input type="text" value={doctorFilter} onChange={e => setDoctorFilter(e.target.value)} placeholder="Search doctors by name, specialty..." style={{ width: '100%', padding: '11px 40px 11px 42px', borderRadius: '10px', border: `1px solid ${doctorFilter ? '#E0AA3E' : 'var(--border)'}`, backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }} />
                    {doctorFilter && <button onClick={() => setDoctorFilter('')} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', padding: '2px' }}><X size={15} /></button>}
                </div>
            )}

            {error && (
                <div style={{
                    padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                    color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                }}>
                    <span>{error}</span>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <button onClick={() => { setError(''); fetchData(); }} style={{
                            padding: '6px 16px', background: 'var(--primary, #667eea)', color: '#fff',
                            border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '0.82rem', fontWeight: '600'
                        }}>Try Again</button>
                        <button onClick={() => setError('')} style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer', fontSize: '1.1rem' }}>×</button>
                    </div>
                </div>
            )}

            {/* Search & Invite Panel */}
            {showSearch && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '20px', marginBottom: '20px' }}>
                    <div style={{ position: 'relative', marginBottom: '12px' }}>
                        <Search size={18} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                        <input
                            type="text" value={searchQuery} onChange={(e) => handleSearch(e.target.value)}
                            placeholder={isPhysician ? 'Search by name, email, or phone...' : 'Search doctors by name or email...'}
                            style={{ width: '100%', padding: '12px 14px 12px 40px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }}
                            onFocus={(e) => e.target.style.borderColor = '#E0AA3E'}
                            onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                            autoFocus
                        />
                    </div>
                    {searching && <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Searching...</div>}

                    {/* Search Results with status badges */}
                    {searchResults.map(user => (
                        <div key={user.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 12px', borderRadius: '8px', backgroundColor: 'var(--bg-page)', marginBottom: '6px' }}>
                            <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: 'rgba(224,170,62,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.85rem', fontWeight: '700', color: '#E0AA3E' }}>{user.displayName?.charAt(0) || '?'}</div>
                            <div style={{ flex: 1 }}>
                                <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>{user.displayName}</div>
                                <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', display: 'flex', gap: '8px' }}>
                                    <span>{user.email}</span>
                                    {user.phone && <span>· {user.phone}</span>}
                                </div>
                            </div>
                            {user.connectionStatus === 'ACCEPTED' ? (
                                <span style={{ padding: '4px 12px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: '600', background: 'rgba(34,197,94,0.12)', color: '#22c55e' }}>✓ Connected</span>
                            ) : user.connectionStatus === 'PENDING' ? (
                                <span style={{ padding: '4px 12px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: '600', background: 'rgba(245,158,11,0.12)', color: '#f59e0b' }}>Pending...</span>
                            ) : (
                                <button onClick={() => handleRequest(user.email)} style={{ padding: '6px 14px', borderRadius: '6px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer' }}>Connect</button>
                            )}
                        </div>
                    ))}

                    {/* No results → Invite options (physician only) */}
                    {searchQuery.length >= 2 && searchResults.length === 0 && !searching && (
                        <div style={{ textAlign: 'center', padding: '12px', color: 'var(--text-dim)', fontSize: '0.85rem', marginBottom: '12px' }}>
                            No users found matching "{searchQuery}"
                        </div>
                    )}

                    {/* Invite Section (always visible for physicians) */}
                    {isPhysician && (
                        <div style={{ borderTop: '1px solid var(--border)', marginTop: '16px', paddingTop: '16px' }}>
                            <div style={{ fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Connect a patient</div>

                            {/* PIN Generator — Primary method */}
                            <div style={{ marginBottom: '14px', padding: '16px', borderRadius: '10px', border: '1px solid rgba(224,170,62,0.25)', background: 'rgba(224,170,62,0.04)' }}>
                                {!activePin ? (
                                    <button onClick={handleGeneratePin} disabled={pinGenerating} style={{
                                        width: '100%', padding: '14px', borderRadius: '8px', border: 'none',
                                        background: 'linear-gradient(135deg, #E0AA3E, #F5C451)', color: '#000',
                                        fontSize: '0.95rem', fontWeight: '700', cursor: pinGenerating ? 'wait' : 'pointer',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                        opacity: pinGenerating ? 0.7 : 1
                                    }}>
                                        {pinGenerating ? '⏳ Generating...' : '🔢 Generate Patient PIN'}
                                    </button>
                                ) : (
                                    <>
                                        <div style={{ textAlign: 'center', marginBottom: '10px' }}>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Tell your patient to enter</div>
                                            <div style={{ fontSize: '3rem', fontWeight: '800', color: '#E0AA3E', letterSpacing: '12px', fontFamily: 'monospace' }}>
                                                {activePin.pin}
                                            </div>
                                            <div style={{
                                                display: 'inline-flex', alignItems: 'center', gap: '6px',
                                                padding: '4px 12px', borderRadius: '20px', marginTop: '8px',
                                                background: pinCountdown < 60 ? 'rgba(239,68,68,0.12)' : 'rgba(34,197,94,0.12)',
                                                color: pinCountdown < 60 ? '#ef4444' : '#22c55e',
                                                fontSize: '0.8rem', fontWeight: '600'
                                            }}>
                                                <Clock size={13} />
                                                {Math.floor(pinCountdown / 60)}:{String(pinCountdown % 60).padStart(2, '0')}
                                            </div>
                                        </div>
                                        <button onClick={handleGeneratePin} style={{
                                            width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid var(--border)',
                                            background: 'none', color: 'var(--text-muted)', fontSize: '0.78rem', cursor: 'pointer', marginTop: '6px'
                                        }}>
                                            🔄 Generate New PIN
                                        </button>
                                    </>
                                )}
                            </div>

                            {/* QR Code + Invite Link */}
                            <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                                <button onClick={fetchQrCode} style={{
                                    flex: 1, padding: '10px', borderRadius: '8px', border: '1px solid var(--border)', cursor: 'pointer',
                                    backgroundColor: 'var(--bg-page)', color: 'var(--text-primary)', fontSize: '0.82rem', fontWeight: '500',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                                }}>
                                    📱 {qrData ? 'QR Ready' : 'Show QR Code'}
                                </button>
                                <button onClick={fetchInviteLink} style={{
                                    flex: 1, padding: '10px', borderRadius: '8px', border: '1px solid var(--border)', cursor: 'pointer',
                                    backgroundColor: 'var(--bg-page)', color: 'var(--text-primary)', fontSize: '0.82rem', fontWeight: '500',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                                }}>
                                    🔗 {inviteLink ? 'Link Ready' : 'Invite Link'}
                                </button>
                            </div>

                            {/* QR Code display */}
                            {qrData && (
                                <div style={{ marginBottom: '12px', padding: '12px', borderRadius: '8px', background: 'var(--bg-page)', border: '1px solid var(--border)' }}>
                                    <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                                        <div style={{ width: 120, height: 120, borderRadius: 8, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 8, flexShrink: 0 }}>
                                            <img src={qrData.qrCode} alt="QR Code" style={{ width: 104, height: 104 }} />
                                        </div>
                                        <div>
                                            <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)', marginBottom: '4px' }}>Scan to connect</div>
                                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                                                Patients scan this QR code<br />to sign up and connect with you.<br />
                                                <span style={{ color: 'var(--text-dim)' }}>Print it for your clinic reception.</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Invite Link display */}
                            {inviteLink && (
                                <div style={{ marginBottom: '12px', padding: '10px', borderRadius: '8px', background: 'var(--bg-page)', border: '1px solid var(--border)' }}>
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                        <input readOnly value={inviteLink} style={{
                                            flex: 1, padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--border)',
                                            backgroundColor: 'var(--bg-input)', color: 'var(--text-muted)', fontSize: '0.78rem', outline: 'none', boxSizing: 'border-box'
                                        }} onClick={(e) => e.target.select()} />
                                        <button onClick={copyLink} style={{
                                            padding: '8px 14px', borderRadius: '6px', border: 'none', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer',
                                            backgroundColor: linkCopied ? '#22c55e' : '#E0AA3E', color: linkCopied ? '#fff' : '#000', whiteSpace: 'nowrap'
                                        }}>{linkCopied ? '✓ Copied!' : 'Copy'}</button>
                                    </div>
                                </div>
                            )}

                            {/* Email Invite — fallback */}
                            <div style={{ display: 'flex', gap: '8px' }}>
                                <div style={{ position: 'relative', flex: 1 }}>
                                    <Mail size={14} color="var(--text-dim)" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                                    <input type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)}
                                        placeholder="patient@email.com (optional)"
                                        onKeyDown={(e) => e.key === 'Enter' && handleInviteEmail()}
                                        style={{ width: '100%', padding: '10px 12px 10px 32px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box' }}
                                    />
                                </div>
                                <button onClick={handleInviteEmail} disabled={inviteSending || !inviteEmail} style={{
                                    padding: '10px 18px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontWeight: '600', fontSize: '0.82rem',
                                    backgroundColor: inviteSent ? '#22c55e' : '#E0AA3E', color: inviteSent ? '#fff' : '#000', opacity: inviteSending ? 0.6 : 1,
                                    whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '4px'
                                }}>
                                    {inviteSent ? '✓ Sent!' : inviteSending ? 'Sending...' : '📧 Send'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Success Toast */}
            {createSuccess && (
                <div style={{ padding: '12px 16px', borderRadius: '10px', background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.3)', color: '#22c55e', fontSize: '0.9rem', fontWeight: '600', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Check size={16} /> {createSuccess}
                </div>
            )}

            {/* Create New Patient (physician only) */}
            {isPhysician && (
                <div style={{ marginBottom: '20px' }}>
                    {!showCreateForm ? (
                        <button onClick={() => setShowCreateForm(true)} style={{
                            width: '100%', padding: '14px', borderRadius: '10px', cursor: 'pointer',
                            border: '2px dashed rgba(224,170,62,0.3)', background: 'rgba(224,170,62,0.04)',
                            color: '#E0AA3E', fontSize: '0.9rem', fontWeight: '600',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                        }}>
                            <UserPlus size={18} /> Create New Patient (not on Tebrazi)
                        </button>
                    ) : (
                        <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid rgba(224,170,62,0.3)', padding: '20px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                                <h3 style={{ fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <UserPlus size={18} color="#E0AA3E" /> Create New Patient
                                </h3>
                                <button onClick={() => setShowCreateForm(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.2rem' }}>×</button>
                            </div>
                            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '0 0 14px', lineHeight: 1.4 }}>
                                Create a local patient file for a walk-in patient who doesn't have a Tebrazi account.
                                You can link their chart to a Tebrazi account later if they join the platform.
                            </p>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                <div style={{ gridColumn: '1 / -1' }}>
                                    <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Full Name *</label>
                                    <input value={newPatient.name} onChange={(e) => setNewPatient(p => ({ ...p, name: e.target.value }))}
                                        placeholder="e.g. Ahmed Mohamed" style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box' }} />
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Phone</label>
                                    <input value={newPatient.phone} onChange={(e) => setNewPatient(p => ({ ...p, phone: e.target.value }))}
                                        placeholder="+20 1XX XXX XXXX" style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box' }} />
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Email</label>
                                    <input value={newPatient.email} onChange={(e) => setNewPatient(p => ({ ...p, email: e.target.value }))}
                                        placeholder="patient@email.com" type="email" style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box' }} />
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Date of Birth</label>
                                    <input value={newPatient.dateOfBirth} onChange={(e) => setNewPatient(p => ({ ...p, dateOfBirth: e.target.value }))}
                                        type="date" style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box' }} />
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Gender</label>
                                    <select value={newPatient.gender} onChange={(e) => setNewPatient(p => ({ ...p, gender: e.target.value }))}
                                        style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box' }}>
                                        <option value="">Select...</option>
                                        <option value="MALE">Male</option>
                                        <option value="FEMALE">Female</option>
                                    </select>
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Blood Type</label>
                                    <select value={newPatient.bloodType} onChange={(e) => setNewPatient(p => ({ ...p, bloodType: e.target.value }))}
                                        style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box' }}>
                                        <option value="">Unknown</option>
                                        {['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(bt => <option key={bt} value={bt}>{bt}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>National ID</label>
                                    <input value={newPatient.nationalId} onChange={(e) => setNewPatient(p => ({ ...p, nationalId: e.target.value }))}
                                        placeholder="e.g. 29012345678901" style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box' }} />
                                </div>
                                <div style={{ gridColumn: '1 / -1' }}>
                                    <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                                        Allergies <span style={{ color: '#ef4444', fontWeight: 600 }}>(comma-separated — important!)</span>
                                    </label>
                                    <input value={newPatient.allergiesText} onChange={(e) => setNewPatient(p => ({ ...p, allergiesText: e.target.value }))}
                                        placeholder="e.g. Penicillin, Sulfa, Aspirin" style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid rgba(239,68,68,0.4)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box' }} />
                                </div>
                                <div style={{ gridColumn: '1 / -1' }}>
                                    <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Chronic Conditions (comma-separated)</label>
                                    <input value={newPatient.chronicText} onChange={(e) => setNewPatient(p => ({ ...p, chronicText: e.target.value }))}
                                        placeholder="e.g. Diabetes Type 2, Hypertension" style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box' }} />
                                </div>
                                <div style={{ gridColumn: '1 / -1' }}>
                                    <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Clinical Notes (optional)</label>
                                    <textarea value={newPatient.notes} onChange={(e) => setNewPatient(p => ({ ...p, notes: e.target.value }))}
                                        placeholder="Any additional notes about this patient..." rows={2}
                                        style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit' }} />
                                </div>
                            </div>
                            <div style={{ display: 'flex', gap: '10px', marginTop: '16px', justifyContent: 'flex-end' }}>
                                <button onClick={() => setShowCreateForm(false)} style={{
                                    padding: '10px 20px', borderRadius: '8px', border: '1px solid var(--border)',
                                    background: 'none', color: 'var(--text-muted)', fontSize: '0.85rem', cursor: 'pointer'
                                }}>Cancel</button>
                                <button onClick={handleCreatePatient} disabled={creating} style={{
                                    padding: '10px 24px', borderRadius: '8px', border: 'none',
                                    backgroundColor: '#E0AA3E', color: '#000', fontSize: '0.85rem', fontWeight: '600',
                                    cursor: 'pointer', opacity: creating ? 0.6 : 1,
                                    display: 'flex', alignItems: 'center', gap: '6px'
                                }}>
                                    <UserPlus size={16} /> {creating ? 'Creating...' : 'Create & Connect'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Pending Requests */}
            {pending.length > 0 && (
                <div style={{ marginBottom: '24px' }}>
                    <h3 style={{
                        fontSize: '0.9rem', fontWeight: '600', color: '#f59e0b', marginBottom: '12px',
                        display: 'flex', alignItems: 'center', gap: '6px'
                    }}>
                        <Clock size={16} /> Pending ({pending.length})
                    </h3>
                    <div style={{ display: 'grid', gap: '8px' }}>
                        {pending.map(conn => {
                            const other = isPhysician ? conn.patientUser : conn.physicianUser;
                            const isMine = conn.initiatedBy === JSON.parse(localStorage.getItem('user') || '{}').id;
                            return (
                                <div key={conn.id} style={{
                                    display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px',
                                    borderRadius: '10px', backgroundColor: 'var(--bg-surface)',
                                    border: '1px solid rgba(245,158,11,0.2)'
                                }}>
                                    <div style={{
                                        width: '40px', height: '40px', borderRadius: '50%',
                                        backgroundColor: 'rgba(245,158,11,0.1)', display: 'flex',
                                        alignItems: 'center', justifyContent: 'center',
                                        fontSize: '0.9rem', fontWeight: '700', color: '#f59e0b'
                                    }}>{other?.displayName?.charAt(0) || '?'}</div>
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>{other?.displayName}</div>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                            {other?.email} · {isMine ? 'Sent by you' : 'Awaiting your response'}
                                        </div>
                                    </div>
                                    {!isMine ? (
                                        <div style={{ display: 'flex', gap: '6px' }}>
                                            <button onClick={() => handleAccept(conn.id)} style={{
                                                padding: '6px 14px', borderRadius: '6px', border: 'none',
                                                backgroundColor: '#22c55e', color: '#fff', fontSize: '0.8rem',
                                                fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px'
                                            }}><Check size={14} /> Accept</button>
                                            <button onClick={() => handleReject(conn.id)} style={{
                                                padding: '6px 14px', borderRadius: '6px', border: '1px solid var(--border)',
                                                backgroundColor: 'transparent', color: 'var(--text-muted)', fontSize: '0.8rem',
                                                fontWeight: '600', cursor: 'pointer'
                                            }}>Decline</button>
                                        </div>
                                    ) : (
                                        <span style={{ fontSize: '0.75rem', color: '#f59e0b', fontWeight: '500' }}>Pending...</span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
            {/* Clinic Patients (physician-owned charts, no app account) */}
            {isPhysician && clinicPatients.length > 0 && (
                <div style={{ marginBottom: '24px' }}>
                    <h3 style={{ fontSize: '0.9rem', fontWeight: '600', color: '#3b82f6', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <ClipboardList size={16} /> Clinic Patient Files ({clinicPatients.length})
                    </h3>
                    <div style={{ display: 'grid', gap: '8px', gridTemplateColumns: viewMode === 'grid' ? 'repeat(auto-fill, minmax(340px, 1fr))' : '1fr' }}>
                        {clinicPatients.map(cp => (
                            <div key={cp.id} style={{
                                padding: '14px 18px', borderRadius: '12px', backgroundColor: 'var(--bg-surface)',
                                border: '1px solid rgba(59,130,246,0.2)', transition: 'all 150ms ease', cursor: 'pointer'
                            }}
                                onClick={() => navigate(`/patients/${cp.id}`)}
                                onMouseEnter={(e) => e.currentTarget.style.borderColor = '#3b82f655'}
                                onMouseLeave={(e) => e.currentTarget.style.borderColor = 'rgba(59,130,246,0.2)'}
                            >
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
                                    <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: 'linear-gradient(135deg, rgba(59,130,246,0.12), rgba(59,130,246,0.04))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1rem', fontWeight: '700', color: '#3b82f6', flexShrink: 0 }}>{cp.name?.charAt(0) || '?'}</div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                            <span style={{ fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)' }}>{cp.name}</span>
                                            <span style={{ fontSize: '0.6rem', padding: '2px 8px', borderRadius: 8, background: 'rgba(59,130,246,0.1)', color: '#3b82f6', fontWeight: 700 }}>Local</span>
                                            {cp.linkedUserId && <span style={{ fontSize: '0.6rem', padding: '2px 8px', borderRadius: 8, background: 'rgba(34,197,94,0.1)', color: '#22c55e', fontWeight: 700 }}>Linked</span>}
                                        </div>
                                        <div style={{ display: 'flex', gap: '10px', marginTop: '4px', fontSize: '0.73rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                                            <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><ClipboardList size={11} color="#3b82f6" /> {cp._count?.visits || 0} visits</span>
                                            {cp.lastVisitDate && <span>Last: {new Date(cp.lastVisitDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>}
                                            {cp.dateOfBirth && <span>DOB: {new Date(cp.dateOfBirth).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>}
                                            {cp.gender && <span>{cp.gender}</span>}
                                        </div>
                                        <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', display: 'flex', gap: '10px', marginTop: '4px' }}>
                                            {cp.phone && <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><Phone size={11} /> {cp.phone}</span>}
                                            {cp.email && <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><Mail size={11} /> {cp.email}</span>}
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>
                                            {new Date(cp.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })}
                                        </span>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setConfirmModal({
                                                    isOpen: true,
                                                    title: 'Delete Patient File',
                                                    message: `Are you sure you want to delete "${cp.name}"? All visits, appointments, and notes for this patient will be permanently removed. This cannot be undone.`,
                                                    onConfirm: async () => {
                                                        setConfirmModal(prev => ({ ...prev, isOpen: false }));
                                                        try {
                                                            await api.delete(`/connections/clinic-patients/${cp.id}`);
                                                            toast.success(`${cp.name} deleted successfully`);
                                                            fetchData();
                                                        } catch (err) {
                                                            toast.error(err.response?.data?.error || 'Failed to delete patient');
                                                        }
                                                    }
                                                });
                                            }}
                                            style={{
                                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                width: '28px', height: '28px', borderRadius: '6px',
                                                border: '1px solid rgba(239,68,68,0.2)', backgroundColor: 'transparent',
                                                color: '#ef4444', cursor: 'pointer', transition: 'all 150ms ease',
                                                opacity: 0.6
                                            }}
                                            onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.backgroundColor = 'rgba(239,68,68,0.1)'; }}
                                            onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.6'; e.currentTarget.style.backgroundColor = 'transparent'; }}
                                            title="Delete patient file"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Connected List */}
            <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h3 style={{
                        fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-muted)', margin: 0,
                        display: 'flex', alignItems: 'center', gap: '6px'
                    }}>
                        <Users size={16} /> Connected ({connections.length})
                    </h3>
                </div>

                {isPhysician && uniqueTags.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px', alignItems: 'center' }}>
                        <TagIcon size={14} color="var(--text-dim)" />
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-dim)', marginRight: '4px' }}>Filter by:</span>
                        {uniqueTags.map(t => (
                            <button
                                key={t.tag}
                                onClick={() => setFilterTag(filterTag === t.tag ? '' : t.tag)}
                                style={{
                                    padding: '4px 10px', borderRadius: '16px', border: `1px solid ${t.color}40`,
                                    backgroundColor: filterTag === t.tag ? `${t.color}30` : `${t.color}10`,
                                    color: t.color, fontSize: '0.8rem', fontWeight: filterTag === t.tag ? '700' : '500',
                                    cursor: 'pointer', transition: 'all 0.2s'
                                }}
                            >
                                {t.tag}
                            </button>
                        ))}
                        {filterTag && (
                            <button
                                onClick={() => setFilterTag('')}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: '4px',
                                    padding: '4px 8px', borderRadius: '16px', border: '1px solid var(--border)',
                                    backgroundColor: 'transparent', color: 'var(--text-muted)',
                                    fontSize: '0.8rem', cursor: 'pointer'
                                }}
                            >
                                <FilterX size={14} /> Clear
                            </button>
                        )}
                    </div>
                )}

                {connections.length === 0 && pending.length === 0 && (
                    <div style={{
                        textAlign: 'center', padding: '4rem 2rem',
                        backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                        border: '1px solid var(--border)'
                    }}>
                        <Users size={48} color="var(--text-dim)" style={{ marginBottom: '16px' }} />
                        <h3 style={{ color: 'var(--text-primary)', margin: '0 0 8px 0' }}>
                            {isPhysician ? 'No patients yet' : 'No doctors yet'}
                        </h3>
                        <p style={{ color: 'var(--text-muted)', margin: 0 }}>
                            {isPhysician
                                ? 'Search and connect with your patients above'
                                : 'Connect with your healthcare providers above'}
                        </p>
                    </div>
                )}

                {/* No search results */}
                {connections.length > 0 && displayConnections.length === 0 && patientFilter && (
                    <div style={{
                        textAlign: 'center', padding: '2.5rem 2rem',
                        backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                        border: '1px dashed var(--border)', marginBottom: '8px'
                    }}>
                        <Search size={36} color="var(--text-dim)" style={{ marginBottom: '12px' }} />
                        <h3 style={{ color: 'var(--text-primary)', margin: '0 0 6px 0', fontSize: '1rem' }}>
                            No patients match "{patientFilter}"
                        </h3>
                        <p style={{ color: 'var(--text-muted)', margin: '0 0 14px 0', fontSize: '0.85rem' }}>
                            Try searching by a different name, email, or phone number.
                        </p>
                        <button
                            onClick={() => setPatientFilter('')}
                            style={{ padding: '8px 18px', borderRadius: '8px', border: 'none', background: '#E0AA3E', color: '#000', fontWeight: '600', fontSize: '0.85rem', cursor: 'pointer' }}
                        >
                            Clear Search
                        </button>
                    </div>
                )}

                <div style={{ display: 'grid', gap: isPhysician && viewMode === 'grid' ? '14px' : '8px', gridTemplateColumns: isPhysician && viewMode === 'grid' ? 'repeat(auto-fill, minmax(340px, 1fr))' : '1fr' }}>
                    {displayConnections.map(conn => {
                        const other = isPhysician ? conn.patientUser : conn.physicianUser;
                        const patientTags = isPhysician ? (notesSummary.tags[conn.patientUserId] || []) : [];
                        const isPinned = isPhysician ? notesSummary.notes[conn.patientUserId]?.isPinned : false;
                        const cs = isPhysician ? (clinicalSummaries[conn.patientUserId] || {}) : {};

                        return (
                            <div key={conn.id}
                                style={{
                                    padding: '16px 18px', borderRadius: '12px', backgroundColor: 'var(--bg-surface)',
                                    border: `1px solid ${cs.hasOverdueFollowUp ? 'rgba(239,68,68,0.3)' : hoveredId === conn.id ? 'rgba(224,170,62,0.35)' : 'var(--border)'}`,
                                    transition: 'all 150ms ease', cursor: isPhysician ? 'pointer' : 'default', position: 'relative'
                                }}
                                onClick={() => { if (isPhysician) navigate(`/patients/${conn.patientUserId}`); }}
                                onMouseEnter={() => setHoveredId(conn.id)}
                                onMouseLeave={() => setHoveredId(null)}
                            >
                                {isPhysician && cs.unreadMessages > 0 && (
                                    <div style={{ position: 'absolute', top: 12, right: 12, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#ef4444', color: '#fff', fontSize: '0.65rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px' }}>{cs.unreadMessages}</div>
                                )}
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
                                    <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: 'linear-gradient(135deg, rgba(224,170,62,0.12), rgba(224,170,62,0.04))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1rem', fontWeight: '700', color: '#E0AA3E', flexShrink: 0 }}>{other?.displayName?.charAt(0) || '?'}</div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                            <span style={{ fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)' }}>{other?.displayName}</span>
                                            {!isPhysician && <VerifiedBadge verified={other?.physicianProfile?.verified} />}
                                            {isPinned && <Pin size={13} color="#E0AA3E" fill="#E0AA3E" />}
                                            {cs.hasOverdueFollowUp && <span style={{ fontSize: '0.63rem', padding: '1px 6px', borderRadius: 8, background: 'rgba(239,68,68,0.12)', color: '#ef4444', fontWeight: 700 }}>F/U overdue</span>}
                                            {cs.familyCount > 0 && <span style={{ fontSize: '0.63rem', padding: '1px 6px', borderRadius: 8, background: 'rgba(168,85,247,0.1)', color: '#a855f7', fontWeight: 600 }}>{cs.familyCount} family</span>}
                                        </div>
                                        {isPhysician && (
                                            <div style={{ display: 'flex', gap: '10px', marginTop: '4px', fontSize: '0.73rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                                                {cs.conditionsCount > 0 && <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Heart size={11} color="#f59e0b" /> {cs.conditionsCount} cond.</span>}
                                                {cs.medsCount > 0 && <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Pill size={11} color="#22c55e" /> {cs.medsCount} meds</span>}
                                                <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><ClipboardList size={11} color="#3b82f6" /> {cs.visitCount || 0} visits</span>
                                                {cs.lastVisitDate ? <span>Last: {new Date(cs.lastVisitDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span> : <span style={{ color: 'var(--text-dim)' }}>Never seen</span>}
                                            </div>
                                        )}
                                        {patientTags.length > 0 && (
                                            <div style={{ display: 'flex', gap: '5px', margin: '5px 0 2px', flexWrap: 'wrap' }}>
                                                {patientTags.map(tg => <span key={tg.id} style={{ fontSize: '0.68rem', padding: '2px 6px', borderRadius: '10px', backgroundColor: `${tg.color}15`, color: tg.color, fontWeight: '600' }}>{tg.tag}</span>)}
                                            </div>
                                        )}
                                        {!isPhysician && other?.physicianProfile?.specialty && (
                                            <div style={{ fontSize: '0.75rem', color: '#3b82f6', fontWeight: '500', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '1px' }}><Stethoscope size={11} /> {other.physicianProfile.specialty}</div>
                                        )}
                                        {!isPhysician && (() => {
                                            const slot = availability[conn.physicianUserId];
                                            return slot ? <div style={{ fontSize: '0.7rem', color: '#22c55e', fontWeight: '500', marginTop: '2px' }}>Next: {new Date(slot.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} {slot.time}</div>
                                                : <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: '2px' }}>No upcoming slots</div>;
                                        })()}
                                        {/* D1: Last visit date per doctor */}
                                        {!isPhysician && lastVisitMap[conn.physicianUserId] && (
                                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '1px' }}>
                                                Last visit: {new Date(lastVisitMap[conn.physicianUserId]).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                            </div>
                                        )}
                                        <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', display: 'flex', gap: '10px', marginTop: '4px' }}>
                                            <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><Mail size={11} /> {other?.email}</span>
                                            {other?.phone && <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><Phone size={11} /> {other.phone}</span>}
                                        </div>
                                        {conn.subprofile && <div style={{ fontSize: '0.7rem', color: '#a78bfa', marginTop: '2px' }}>For: {conn.subprofile.name} ({conn.subprofile.relation})</div>}

                                        {/* M4.4: Patient-side action buttons — Book, Message, Expand Profile */}
                                        {!isPhysician && (
                                            <div style={{ display: 'flex', gap: '6px', marginTop: '10px', flexWrap: 'wrap' }}>
                                                <button onClick={(e) => { e.stopPropagation(); navigate(`/doctor/${conn.physicianUserId}/schedule`); }} style={{
                                                    display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 12px', borderRadius: '6px',
                                                    border: '1px solid rgba(224,170,62,0.25)', background: 'rgba(224,170,62,0.08)',
                                                    color: '#E0AA3E', fontSize: '0.72rem', fontWeight: '600', cursor: 'pointer'
                                                }}><Calendar size={12} /> Book Appointment</button>
                                                <button onClick={(e) => { e.stopPropagation(); navigate(`/visits?logFor=${encodeURIComponent(other?.displayName || '')}&specialty=${encodeURIComponent(other?.physicianProfile?.specialty || '')}`); }} style={{
                                                    display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 12px', borderRadius: '6px',
                                                    border: '1px solid rgba(34,197,94,0.25)', background: 'rgba(34,197,94,0.08)',
                                                    color: '#22c55e', fontSize: '0.72rem', fontWeight: '600', cursor: 'pointer'
                                                }}><FilePlus size={12} /> Log Visit</button>
                                                <button onClick={(e) => { e.stopPropagation(); navigate(`/messages?userId=${conn.physicianUserId}`); }} style={{
                                                    display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 12px', borderRadius: '6px',
                                                    border: '1px solid rgba(59,130,246,0.25)', background: 'rgba(59,130,246,0.08)',
                                                    color: '#3b82f6', fontSize: '0.72rem', fontWeight: '600', cursor: 'pointer'
                                                }}><MessageSquare size={12} /> Message</button>
                                                <button onClick={(e) => { e.stopPropagation(); navigate(`/doctor/${conn.physicianUserId}`); }} style={{
                                                    display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 12px', borderRadius: '6px',
                                                    border: '1px solid rgba(139,92,246,0.25)', background: 'rgba(139,92,246,0.04)',
                                                    color: '#8b5cf6', fontSize: '0.72rem', fontWeight: '600', cursor: 'pointer'
                                                }}><ChevronRight size={12} /> View Profile</button>
                                            </div>
                                        )}

                                        {/* M4.4: Expanded Doctor Profile Card */}
                                        {!isPhysician && expandedDoc === conn.id && other?.physicianProfile && (
                                            <div style={{
                                                marginTop: '12px', padding: '14px 16px', borderRadius: '10px',
                                                backgroundColor: 'var(--bg-page)', border: '1px solid var(--border)',
                                                animation: 'fadeIn 200ms ease'
                                            }}>
                                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: other.physicianProfile.bio ? '12px' : 0 }}>
                                                    {[
                                                        { label: 'Specialty', value: other.physicianProfile.specialty, icon: Stethoscope, color: '#3b82f6' },
                                                        { label: 'Experience', value: other.physicianProfile.yearsOfExperience ? `${other.physicianProfile.yearsOfExperience} years` : '—', icon: Calendar, color: '#22c55e' },
                                                        { label: 'License', value: other.physicianProfile.licenseNumber || '—', icon: Shield, color: '#f59e0b' },
                                                        { label: 'Connected Since', value: conn.connectedAt ? new Date(conn.connectedAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : '—', icon: Users, color: '#a855f7' },
                                                    ].map((item, i) => (
                                                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                            <item.icon size={13} color={item.color} />
                                                            <div>
                                                                <div style={{ fontSize: '0.62rem', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{item.label}</div>
                                                                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>{item.value}</div>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                                {other.physicianProfile.qualifications && (
                                                    <div style={{ marginBottom: '8px' }}>
                                                        <div style={{ fontSize: '0.62rem', color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '3px' }}>Qualifications</div>
                                                        <div style={{ fontSize: '0.8rem', color: 'var(--text-primary)' }}>{other.physicianProfile.qualifications}</div>
                                                    </div>
                                                )}
                                                {other.physicianProfile.bio && (
                                                    <div>
                                                        <div style={{ fontSize: '0.62rem', color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '3px' }}>About</div>
                                                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>{other.physicianProfile.bio}</div>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {/* Shared Family Members (patient only, always visible on card) */}
                                        {!isPhysician && mySubprofiles.length > 0 && (() => {
                                            const docId = conn.physicianUserId;
                                            // Find subprofile connections for this doctor
                                            const sharedConns = connections.filter(
                                                c => c.physicianUserId === docId && c.subprofileId && c.status === 'ACCEPTED'
                                            );
                                            const sharedIds = new Set(sharedConns.map(c => c.subprofileId));
                                            // Family members not yet shared with this doctor
                                            const unsharedMembers = mySubprofiles.filter(sp => !sharedIds.has(sp.id));

                                            return (
                                                <div style={{
                                                    marginTop: '10px', padding: '12px 14px', borderRadius: '10px',
                                                    backgroundColor: 'rgba(168,85,247,0.04)',
                                                    border: '1px solid rgba(168,85,247,0.15)',
                                                    animation: 'fadeIn 200ms ease'
                                                }}>
                                                    <div style={{
                                                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                                        marginBottom: sharedConns.length > 0 ? '10px' : '0'
                                                    }}>
                                                        <div style={{
                                                            display: 'flex', alignItems: 'center', gap: '6px',
                                                            fontSize: '0.78rem', fontWeight: '600', color: '#a855f7'
                                                        }}>
                                                            <Users size={14} /> Shared Family Members
                                                        </div>
                                                        {unsharedMembers.length > 0 && (
                                                            <div style={{ position: 'relative' }}>
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setShowShareDropdown(showShareDropdown === docId ? null : docId);
                                                                    }}
                                                                    style={{
                                                                        display: 'flex', alignItems: 'center', gap: '4px',
                                                                        padding: '4px 10px', borderRadius: '6px',
                                                                        border: '1px solid rgba(168,85,247,0.3)',
                                                                        background: showShareDropdown === docId ? 'rgba(168,85,247,0.1)' : 'none',
                                                                        color: '#a855f7', fontSize: '0.72rem',
                                                                        fontWeight: '600', cursor: 'pointer'
                                                                    }}
                                                                >
                                                                    <UserPlus size={12} /> Share
                                                                </button>
                                                                {showShareDropdown === docId && (
                                                                    <div style={{
                                                                        position: 'absolute', top: '100%', right: 0, marginTop: '4px',
                                                                        minWidth: '200px', backgroundColor: 'var(--bg-surface)',
                                                                        border: '1px solid var(--border)', borderRadius: '10px',
                                                                        boxShadow: '0 8px 24px rgba(0,0,0,0.35)', zIndex: 200,
                                                                        overflow: 'hidden'
                                                                    }}>
                                                                        <div style={{
                                                                            padding: '8px 12px', fontSize: '0.68rem', fontWeight: '600',
                                                                            color: 'var(--text-dim)', textTransform: 'uppercase',
                                                                            borderBottom: '1px solid var(--border)', letterSpacing: '0.5px'
                                                                        }}>
                                                                            Select family member
                                                                        </div>
                                                                        {unsharedMembers.map(sp => (
                                                                            <div
                                                                                key={sp.id}
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    handleShareMember(docId, sp.id, sp.name);
                                                                                }}
                                                                                style={{
                                                                                    padding: '10px 14px', cursor: 'pointer',
                                                                                    fontSize: '0.85rem', color: 'var(--text-primary)',
                                                                                    borderBottom: '1px solid var(--border)',
                                                                                    display: 'flex', alignItems: 'center', gap: '8px',
                                                                                    transition: 'background 100ms'
                                                                                }}
                                                                                onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(168,85,247,0.06)'}
                                                                                onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
                                                                            >
                                                                                <div style={{
                                                                                    width: '26px', height: '26px', borderRadius: '50%',
                                                                                    background: 'linear-gradient(135deg, rgba(168,85,247,0.15), rgba(168,85,247,0.05))',
                                                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                                                    fontSize: '0.7rem', fontWeight: '700', color: '#a855f7'
                                                                                }}>
                                                                                    {sp.name?.charAt(0) || '?'}
                                                                                </div>
                                                                                <div>
                                                                                    <div style={{ fontWeight: '600', fontSize: '0.82rem' }}>{sp.name}</div>
                                                                                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>{sp.relation?.toLowerCase()}</div>
                                                                                </div>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>

                                                    {sharedConns.length === 0 ? (
                                                        <div style={{
                                                            fontSize: '0.78rem', color: 'var(--text-muted)',
                                                            padding: '6px 0', fontStyle: 'italic'
                                                        }}>
                                                            Only treating you directly — no family members shared yet
                                                        </div>
                                                    ) : (
                                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                                            {sharedConns.map(sc => (
                                                                <div key={sc.id} style={{
                                                                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                                                    padding: '8px 10px', borderRadius: '8px',
                                                                    backgroundColor: 'rgba(168,85,247,0.06)',
                                                                    border: '1px solid rgba(168,85,247,0.1)'
                                                                }}>
                                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                        <div style={{
                                                                            width: '28px', height: '28px', borderRadius: '50%',
                                                                            background: 'linear-gradient(135deg, rgba(168,85,247,0.18), rgba(168,85,247,0.06))',
                                                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                                            fontSize: '0.72rem', fontWeight: '700', color: '#a855f7'
                                                                        }}>
                                                                            {sc.subprofile?.name?.charAt(0) || '?'}
                                                                        </div>
                                                                        <div>
                                                                            <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                                                                {sc.subprofile?.name}
                                                                            </div>
                                                                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                                                                                {sc.subprofile?.relation?.toLowerCase()}
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                    <button
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleRevokeMember(sc.subprofileId, docId, sc.subprofile?.name);
                                                                        }}
                                                                        style={{
                                                                            padding: '3px 8px', borderRadius: '5px',
                                                                            border: '1px solid rgba(239,68,68,0.2)',
                                                                            background: 'none', color: '#ef4444',
                                                                            fontSize: '0.68rem', fontWeight: '600',
                                                                            cursor: 'pointer', opacity: 0.7,
                                                                            transition: 'opacity 150ms'
                                                                        }}
                                                                        onMouseEnter={e => e.currentTarget.style.opacity = '1'}
                                                                        onMouseLeave={e => e.currentTarget.style.opacity = '0.7'}
                                                                    >
                                                                        Revoke
                                                                    </button>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })()}

                                        {isPhysician && (
                                            <div style={{ display: 'flex', gap: '6px', marginTop: '10px' }}>
                                                {[
                                                    ...(!isClinicMode ? [{ icon: ClipboardList, label: 'Visit', color: '#22c55e', path: '/visits' }] : []),
                                                    ...(!isClinicMode ? [{ icon: MessageSquare, label: 'Message', color: '#3b82f6', path: `/messages?userId=${conn.patientUserId}` }] : []),
                                                    { icon: Calendar, label: 'Appt', color: '#E0AA3E', path: '/appointments' },
                                                    ...(!isClinicMode ? [{ icon: Pill, label: 'Rx', color: '#a855f7', path: '/prescriptions' }] : []),
                                                ].map((qa, qi) => (
                                                    <button key={qi} onClick={(e) => { e.stopPropagation(); navigate(qa.path); }} style={{
                                                        display: 'flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '6px',
                                                        border: `1px solid ${qa.color}25`, background: `${qa.color}08`,
                                                        color: qa.color, fontSize: '0.7rem', fontWeight: '600', cursor: 'pointer'
                                                    }}><qa.icon size={12} /> {qa.label}</button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px', flexShrink: 0 }}>
                                        <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>{conn.connectedAt && new Date(conn.connectedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })}</div>
                                        {confirmRemoveId === conn.id ? (
                                            <div style={{ display: 'flex', gap: 4 }}>
                                                <button onClick={(e) => { e.stopPropagation(); handleRemove(conn.id); }} style={{ padding: '3px 10px', borderRadius: 6, border: 'none', background: '#ef4444', color: '#fff', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer' }}>Remove</button>
                                                <button onClick={(e) => { e.stopPropagation(); setConfirmRemoveId(null); }} style={{ padding: '3px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.7rem', cursor: 'pointer' }}>Cancel</button>
                                            </div>
                                        ) : (
                                            !isClinicMode && <button onClick={(e) => { e.stopPropagation(); handleRemove(conn.id); }} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '4px', opacity: 0.4 }} title="Disconnect"><Trash2 size={14} /></button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* External Doctors — Patient only */}
            {!isPhysician && externalDoctors.length > 0 && (
                <div style={{ marginTop: 24 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                        <Globe size={16} color="#0ea5e9" />
                        <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)' }}>External Doctors</span>
                        <span style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-dim)' }}>({externalDoctors.length} not on Tebrazi)</span>
                    </div>
                    <div style={{ display: 'grid', gap: '10px' }}>
                        {externalDoctors.map(doc => (
                            <div key={doc.id} style={{
                                display: 'flex', alignItems: 'center', gap: '16px',
                                padding: '16px 20px', borderRadius: '12px',
                                backgroundColor: 'var(--bg-surface)', border: '1px solid rgba(14,165,233,0.15)',
                                transition: 'border-color 150ms ease'
                            }}
                            onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(14,165,233,0.4)'}
                            onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(14,165,233,0.15)'}
                            >
                                {/* Avatar */}
                                <div style={{
                                    width: 46, height: 46, borderRadius: 12,
                                    background: 'linear-gradient(135deg, rgba(14,165,233,0.18), rgba(14,165,233,0.05))',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontSize: '1.1rem', fontWeight: 700, color: '#0ea5e9', flexShrink: 0
                                }}>
                                    {doc.name.charAt(0).toUpperCase()}
                                </div>

                                {/* Info */}
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                                        <span style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)' }}>{doc.name}</span>
                                        <span style={{ fontSize: '0.58rem', fontWeight: 700, padding: '2px 8px', borderRadius: 8, backgroundColor: 'rgba(14,165,233,0.1)', color: '#0ea5e9' }}>External</span>
                                    </div>
                                    {doc.specialty && (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 3 }}>
                                            <Stethoscope size={12} color="#0ea5e9" />
                                            <span style={{ fontSize: '0.8rem', color: '#0ea5e9', fontWeight: 500 }}>{doc.specialty}</span>
                                        </div>
                                    )}
                                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
                                        {doc.clinicName && <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Building2 size={11} /> {doc.clinicName}</span>}
                                        {doc.phone && <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Phone size={11} /> {doc.phone}</span>}
                                        {doc.email && <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Mail size={11} /> {doc.email}</span>}
                                        {doc.address && <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><MapPin size={11} /> {doc.address}</span>}
                                    </div>
                                    {doc.notes && (
                                        <div style={{ marginTop: 4, fontSize: '0.75rem', color: 'var(--text-dim)', fontStyle: 'italic' }}>
                                            {doc.notes}
                                        </div>
                                    )}
                                </div>

                                {/* Actions */}
                                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                                    <button onClick={() => navigate(`/visits?logFor=${encodeURIComponent(doc.name)}&specialty=${encodeURIComponent(doc.specialty || '')}&clinic=${encodeURIComponent(doc.clinicName || '')}`)} style={{
                                        display: 'flex', alignItems: 'center', gap: 3, padding: '5px 10px',
                                        borderRadius: 6, border: '1px solid rgba(34,197,94,0.25)',
                                        background: 'rgba(34,197,94,0.08)', color: '#22c55e', fontSize: '0.72rem',
                                        fontWeight: 600, cursor: 'pointer'
                                    }}>
                                        <FilePlus size={11} /> Log Visit
                                    </button>
                                    <button onClick={() => {
                                        setEditingExtDoc(doc.id);
                                        setExtDocForm({ name: doc.name, specialty: doc.specialty || '', clinicName: doc.clinicName || '', phone: doc.phone || '', email: doc.email || '', address: doc.address || '', notes: doc.notes || '' });
                                        setShowExtDocForm(true);
                                    }} style={{
                                        display: 'flex', alignItems: 'center', gap: 3, padding: '5px 10px',
                                        borderRadius: 6, border: '1px solid rgba(14,165,233,0.2)',
                                        background: 'none', color: '#0ea5e9', fontSize: '0.72rem',
                                        fontWeight: 600, cursor: 'pointer'
                                    }}>
                                        <Edit3 size={11} /> Edit
                                    </button>
                                    <button onClick={() => {
                                        setConfirmModal({
                                            isOpen: true,
                                            title: 'Remove External Doctor',
                                            message: `Remove ${doc.name} from your external doctors?`,
                                            onConfirm: async () => {
                                                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                                                try {
                                                    await api.delete(`/patients/external-doctors/${doc.id}`);
                                                    setExternalDoctors(prev => prev.filter(d => d.id !== doc.id));
                                                } catch { setError('Failed to delete'); }
                                            }
                                        });
                                    }} style={{
                                        display: 'flex', alignItems: 'center', gap: 3, padding: '5px 10px',
                                        borderRadius: 6, border: '1px solid rgba(239,68,68,0.2)',
                                        background: 'none', color: '#ef4444', fontSize: '0.72rem',
                                        fontWeight: 600, cursor: 'pointer'
                                    }}>
                                        <Trash2 size={11} /> Remove
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* M4.1: Clinic Directory for patients */}
            {!isPhysician && clinicDirectory.length > 0 && (
                <div style={{ marginTop: '32px' }}>
                    <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Building2 size={18} color="#E0AA3E" /> Clinic Directory
                        <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: 10, backgroundColor: 'rgba(224,170,62,0.12)', color: '#E0AA3E' }}>{clinicDirectory.length}</span>
                    </h2>
                    <div style={{ display: 'grid', gap: '12px', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
                        {clinicDirectory.map(clinic => (
                            <div key={clinic.id} style={{
                                padding: '16px', borderRadius: '10px',
                                backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)',
                                transition: 'border-color 150ms'
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                                    <div>
                                        <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>{clinic.name}</div>
                                        <div style={{ fontSize: '0.75rem', color: '#E0AA3E', fontWeight: 600 }}>{clinic.specialty}</div>
                                    </div>
                                    {clinic.verified && <Shield size={14} color="#22c55e" />}
                                </div>
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <Stethoscope size={12} color="var(--text-dim)" /> Dr. {clinic.physicianName}
                                    </div>
                                    {clinic.address && (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <MapPin size={12} color="var(--text-dim)" /> {clinic.address}{clinic.city ? `, ${clinic.city}` : ''}
                                        </div>
                                    )}
                                    {clinic.phone && (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <Phone size={12} color="var(--text-dim)" /> {clinic.phone}
                                        </div>
                                    )}
                                </div>
                                <button
                                    onClick={() => navigate(`/doctor/${clinic.physicianUserId}/schedule`)}
                                    style={{
                                        marginTop: '10px', width: '100%', padding: '7px', borderRadius: '6px',
                                        border: '1px solid rgba(224,170,62,0.2)', backgroundColor: 'rgba(224,170,62,0.05)',
                                        color: '#E0AA3E', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6
                                    }}
                                >
                                    <Calendar size={13} /> Book Appointment
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}
            
            {drawerPatient && (
                <PatientNoteDrawer
                    patientUserId={drawerPatient.userId}
                    patientName={drawerPatient.displayName}
                    patientEmail={drawerPatient.email}
                    onClose={() => { 
                        setDrawerPatient(null); 
                        fetchNotesSummary(); 
                    }}
                />
            )}
            <ConfirmModal
                isOpen={confirmModal.isOpen}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmLabel="Remove"
                onConfirm={confirmModal.onConfirm}
                onCancel={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
            />
        </div>
    );
};

export default ConnectionsPage;
