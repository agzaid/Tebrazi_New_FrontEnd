import { compressImage } from '../../utils/compressImage';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Search, UserPlus, Check, X, Clock, Mail, Phone, Trash2,
    Stethoscope, Shield, ClipboardList, Users,
    MapPin, Link2, Copy, Upload, Camera, FileText, Paperclip, Loader2, Edit3,
    ChevronDown
} from 'lucide-react';
import patientApi from '../patientApi';
import toast from '../../utils/toast';
import LoadingSpinner from '../../components/LoadingSpinner';
import ConfirmModal from '../../components/ConfirmModal';
import { VAULT_CATEGORIES, DEFAULT_VAULT_CATEGORY } from '../vaultCategories';

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box',
};

const emptyDoctorForm = { name: '', specialty: '', clinicName: '', phone: '', email: '', notes: '' };
const todayStr = () => new Date().toISOString().split('T')[0];
const emptyVisitForm = () => ({
    doctorName: '', date: todayStr(), visitType: 'General', subprofileId: '',
    documentType: DEFAULT_VAULT_CATEGORY, reason: '', notes: '',
});

/**
 * CareTeamPage — the patient's doctors.
 *
 * Connected Tebrazi physicians (`/care-team`), doctors the patient tracks themselves
 * (`/external-doctors`), self-logged visits (`/external-visits`) and family-member
 * sharing (`/care-team/assign-subprofile`).
 */
const CareTeamPage = () => {
    const navigate = useNavigate();
    const { t } = useTranslation();

    const [connections, setConnections] = useState([]);
    const [pending, setPending] = useState([]);
    const [externalDoctors, setExternalDoctors] = useState([]);
    const [family, setFamily] = useState([]);
    const [subprofileConnections, setSubprofileConnections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Find a doctor
    const [showSearch, setShowSearch] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [searching, setSearching] = useState(false);
    const [searchDone, setSearchDone] = useState(false);
    const searchSeq = useRef(0);

    // Invite
    const [inviteEmail, setInviteEmail] = useState('');
    const [inviteSending, setInviteSending] = useState(false);
    const [inviteLink, setInviteLink] = useState('');
    const [linkCopied, setLinkCopied] = useState(false);

    // External doctor CRUD
    const [showDoctorForm, setShowDoctorForm] = useState(false);
    const [editingDoctorId, setEditingDoctorId] = useState(null);
    const [doctorForm, setDoctorForm] = useState(emptyDoctorForm);
    const [doctorSaving, setDoctorSaving] = useState(false);

    // Log visit
    const [showLogVisit, setShowLogVisit] = useState(false);
    const [visitForm, setVisitForm] = useState(emptyVisitForm);
    const [visitFiles, setVisitFiles] = useState([]);
    const [visitSaving, setVisitSaving] = useState(false);
    const [doctorPickerOpen, setDoctorPickerOpen] = useState(false);
    const [documentTypeTouched, setDocumentTypeTouched] = useState(false);
    const doctorPickerRef = useRef(null);

    // Filters / UI
    const [specialtyFilter, setSpecialtyFilter] = useState('');
    const [doctorFilter, setDoctorFilter] = useState('');
    const [shareOpenFor, setShareOpenFor] = useState(null);
    const [confirmModal, setConfirmModal] = useState({ isOpen: false, title: '', message: '', confirmLabel: 'Remove', onConfirm: () => { } });

    const closeConfirm = () => setConfirmModal(p => ({ ...p, isOpen: false }));

    const fetchCareTeam = useCallback(async () => {
        const [accepted, pend, ext, fam] = await Promise.allSettled([
            patientApi.get('/care-team', { params: { status: 'ACCEPTED' } }),
            patientApi.get('/care-team', { params: { status: 'PENDING' } }),
            patientApi.get('/external-doctors'),
            patientApi.get('/family'),
        ]);

        if (accepted.status === 'fulfilled') {
            const all = accepted.value.data || [];
            setConnections(all.filter(c => !c.subprofileId));
            setSubprofileConnections(all.filter(c => c.subprofileId));
        }
        if (pend.status === 'fulfilled') setPending(pend.value.data || []);
        if (ext.status === 'fulfilled') setExternalDoctors(ext.value.data || []);
        if (fam.status === 'fulfilled') setFamily((fam.value.data || []).filter(m => m.relation !== 'SELF'));

        if (accepted.status === 'rejected' && pend.status === 'rejected') {
            setError(t('careTeam.loadFailed', 'Failed to load your care team'));
        } else {
            setError('');
        }
        setLoading(false);
    }, [t]);

    useEffect(() => { fetchCareTeam(); }, [fetchCareTeam]);

    // ── Find a doctor ────────────────────────────────────────────────────────
    /**
     * Runs one search. `seq` guards against out-of-order replies: typing "car" then "cardio"
     * starts two requests, and the slower first one must not overwrite the newer results.
     */
    const runSearch = useCallback(async (raw) => {
        const q = (raw ?? '').trim();
        if (q.length < 2) { setSearchResults([]); setSearchDone(false); return; }

        const seq = ++searchSeq.current;
        setSearching(true);
        try {
            const res = await patientApi.get('/care-team/search', { params: { q } });
            if (seq !== searchSeq.current) return;
            setSearchResults(res.data || []);
            setSearchDone(true);
        } catch (err) {
            if (seq !== searchSeq.current) return;
            setError(err.response?.data?.error || t('careTeam.searchFailed', 'Doctor search failed'));
        } finally {
            if (seq === searchSeq.current) setSearching(false);
        }
    }, [t]);

    // Search as you type. The box previously stayed silent until Enter was pressed, which reads
    // as a dead field — the whole panel is one input and one button.
    useEffect(() => {
        if (!showSearch) return undefined;
        if (searchQuery.trim().length < 2) { setSearchResults([]); setSearchDone(false); return undefined; }
        const id = setTimeout(() => runSearch(searchQuery), 350);
        return () => clearTimeout(id);
    }, [searchQuery, showSearch, runSearch]);

    const handleSearch = () => runSearch(searchQuery);

    /**
     * Doctors the patient ALREADY has, matched against the same query.
     *
     * The search endpoint only knows registered Tebrazi users, so a manually added doctor —
     * the common case, since "Add Doctor" exists precisely for doctors who are not on Tebrazi —
     * could never come back from it. Typing a name the patient can plainly see in their own
     * list returned "No doctors found", which reads as a broken search box.
     */
    const localDoctorMatches = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (q.length < 2) return [];

        const strip = (n = '') => n.replace(/^dr\.?\s*/i, '').trim().toLowerCase();
        const alreadyListed = new Set(searchResults.map(r => strip(r.displayName)));

        const manual = externalDoctors.map(d => ({
            key: `manual-${d.id}`,
            name: d.name,
            specialty: d.specialty,
            clinicName: d.clinicName,
            email: d.email,
            badge: t('careTeam.savedByYou', 'Saved by you'),
        }));

        const connected = connections
            .filter(c => c.physicianUser?.displayName)
            .map(c => ({
                key: `conn-${c.id}`,
                name: `Dr. ${c.physicianUser.displayName}`,
                specialty: c.physicianUser.physicianProfile?.specialty,
                clinicName: null,
                email: null,
                badge: t('careTeam.connected', 'Connected'),
            }));

        return [...manual, ...connected].filter(d =>
            !alreadyListed.has(strip(d.name))
            && [d.name, d.specialty, d.clinicName, d.email]
                .some(v => v && v.toLowerCase().includes(q))
        );
    }, [externalDoctors, connections, searchQuery, searchResults, t]);

    const handleRequest = async (email) => {
        try {
            await patientApi.post('/care-team/request', { targetEmail: email });
            setSearchResults(prev => prev.map(d => d.email === email ? { ...d, connectionStatus: 'PENDING' } : d));
            toast.success(t('careTeam.requestSent', 'Connection request sent'));
            fetchCareTeam();
        } catch (err) {
            toast.error(err.response?.data?.error || t('careTeam.requestFailed', 'Failed to send request'));
        }
    };

    const handleInviteEmail = async () => {
        if (!inviteEmail.trim()) return;
        setInviteSending(true);
        try {
            await patientApi.post('/care-team/invite-email', { email: inviteEmail.trim() });
            toast.success(t('careTeam.inviteSent', 'Invitation sent'));
            setInviteEmail('');
        } catch (err) {
            toast.error(err.response?.data?.error || t('careTeam.inviteFailed', 'Failed to send invite'));
        } finally {
            setInviteSending(false);
        }
    };

    const handleCopyInviteLink = async () => {
        try {
            let url = inviteLink;
            if (!url) {
                const res = await patientApi.get('/care-team/invite-link');
                url = res.data?.inviteUrl || '';
                setInviteLink(url);
            }
            if (!url) return;
            await navigator.clipboard.writeText(url);
            setLinkCopied(true);
            setTimeout(() => setLinkCopied(false), 2000);
        } catch (err) {
            toast.error(err.response?.data?.error || t('careTeam.linkFailed', 'Failed to get invite link'));
        }
    };

    // ── External doctors ─────────────────────────────────────────────────────
    const openDoctorForm = (doc = null) => {
        if (doc) {
            setEditingDoctorId(doc.id);
            setDoctorForm({
                name: doc.name || '', specialty: doc.specialty || '', clinicName: doc.clinicName || '',
                phone: doc.phone || '', email: doc.email || '', notes: doc.notes || '',
            });
        } else {
            setEditingDoctorId(null);
            setDoctorForm(emptyDoctorForm);
        }
        setShowDoctorForm(true);
    };

    const handleSaveDoctor = async () => {
        if (!doctorForm.name.trim()) return;
        setDoctorSaving(true);
        const body = {
            name: doctorForm.name.trim(),
            specialty: doctorForm.specialty.trim() || null,
            clinicName: doctorForm.clinicName.trim() || null,
            phone: doctorForm.phone.trim() || null,
            email: doctorForm.email.trim() || null,
            notes: doctorForm.notes.trim() || null,
        };
        try {
            if (editingDoctorId) await patientApi.put(`/external-doctors/${editingDoctorId}`, body);
            else await patientApi.post('/external-doctors', body);
            toast.success(editingDoctorId
                ? t('careTeam.doctorUpdated', 'Doctor updated')
                : t('careTeam.doctorAdded', 'Doctor added to your care team'));
            setShowDoctorForm(false);
            setEditingDoctorId(null);
            setDoctorForm(emptyDoctorForm);
            fetchCareTeam();
        } catch (err) {
            setError(err.response?.data?.error || t('careTeam.doctorSaveFailed', 'Failed to save doctor'));
        } finally {
            setDoctorSaving(false);
        }
    };

    const handleDeleteDoctor = (doc) => {
        setConfirmModal({
            isOpen: true,
            title: t('careTeam.removeDoctor', 'Remove Doctor'),
            message: t('careTeam.removeDoctorMsg', `Remove ${doc.name} from your care team?`),
            confirmLabel: t('common.remove', 'Remove'),
            onConfirm: async () => {
                closeConfirm();
                try {
                    await patientApi.delete(`/external-doctors/${doc.id}`);
                    toast.success(t('careTeam.doctorRemoved', 'Doctor removed'));
                    fetchCareTeam();
                } catch (err) {
                    toast.error(err.response?.data?.error || t('careTeam.doctorRemoveFailed', 'Failed to remove doctor'));
                }
            },
        });
    };

    // ── Log a visit ──────────────────────────────────────────────────────────
    const openLogVisit = (doctorName = '') => {
        setVisitForm({ ...emptyVisitForm(), doctorName });
        setVisitFiles([]);
        setDoctorPickerOpen(false);
        setDocumentTypeTouched(false);
        setShowLogVisit(true);
    };

    /**
     * Every doctor the patient already knows about, for the visit form's picker.
     *
     * A native `<datalist>` was used here and it never opened on click — Chromium only reveals
     * datalist options once the field has focus AND text has been typed, so a patient with no
     * saved doctors saw a dead field that looked like a broken dropdown. This list feeds a real
     * one, and the field still accepts a free-text name.
     */
    const doctorOptions = useMemo(() => {
        const names = [
            ...connections.map(c => (c.physicianUser?.displayName ? `Dr. ${c.physicianUser.displayName}` : null)),
            ...externalDoctors.map(d => d.name),
        ].filter(Boolean);
        return [...new Set(names.filter(n => n.trim()))];
    }, [connections, externalDoctors]);

    const doctorQuery = visitForm.doctorName.trim().toLowerCase();
    const doctorMatches = doctorQuery
        ? doctorOptions.filter(n => n.toLowerCase().includes(doctorQuery))
        : doctorOptions;

    // Close the picker on an outside click; without this it stays open under the next field.
    useEffect(() => {
        if (!doctorPickerOpen) return undefined;
        const onDown = (e) => {
            if (doctorPickerRef.current && !doctorPickerRef.current.contains(e.target)) {
                setDoctorPickerOpen(false);
            }
        };
        document.addEventListener('mousedown', onDown);
        return () => document.removeEventListener('mousedown', onDown);
    }, [doctorPickerOpen]);

    const handleVisitFileAdd = async (e) => {
        const picked = Array.from(e.target.files || []);
        e.target.value = '';
        if (picked.length === 0) return;
        // Shrink photos to WebP before they are previewed or uploaded: a raw camera shot is
        // several MB, which made both the preview and the upload crawl.
        const files = await Promise.all(picked.map(compressImage));
        setVisitFiles(prev => [...prev, ...files.map(f => ({
            id: `${Date.now()}-${f.name}-${Math.random()}`,
            file: f,
            name: f.name,
            isImage: f.type.startsWith('image/'),
            preview: f.type.startsWith('image/') ? URL.createObjectURL(f) : null,
        }))]);
        // One type covers the whole visit, chosen up front. Until the patient changes it, follow
        // the first file's own nature: filing a photo of a rash as a "Report" is exactly the
        // silent misfiling that makes it unfindable in the vault later.
        if (!documentTypeTouched) {
            setVisitForm(p => ({
                ...p,
                documentType: files[0].type.startsWith('image/') ? 'IMAGING' : DEFAULT_VAULT_CATEGORY,
            }));
        }
    };

    const handleSaveVisit = async () => {
        if (!visitForm.doctorName.trim() || !visitForm.date) return;
        setVisitSaving(true);
        const memberId = visitForm.subprofileId || null;
        try {
            const results = await Promise.allSettled(visitFiles.map(vf => {
                const fd = new FormData();
                fd.append('file', vf.file);
                fd.append('title', `${visitForm.doctorName} — ${vf.name}`);
                fd.append('category', visitForm.documentType);
                fd.append('description', `From visit on ${visitForm.date}${visitForm.reason ? ` · ${visitForm.reason}` : ''}`);
                fd.append('documentDate', visitForm.date);
                // The documents belong to whoever the visit was logged for — leaving them on
                // the account holder would split one visit across two people in the vault.
                if (memberId) fd.append('subprofileId', memberId);
                return patientApi.post('/vault/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            }));
            // One bad file must not lose the visit.
            const uploaded = results.filter(r => r.status === 'fulfilled').length;

            await patientApi.post('/external-visits', {
                subprofileId: memberId,
                doctorName: visitForm.doctorName.trim(),
                visitDate: visitForm.date,
                chiefComplaint: visitForm.reason.trim() || null,
                notes: [
                    visitForm.notes.trim(),
                    visitForm.visitType !== 'General' ? `Visit type: ${visitForm.visitType}` : '',
                    uploaded > 0 ? `${uploaded} file(s) saved to Health Vault` : '',
                ].filter(Boolean).join('\n') || null,
            });

            setShowLogVisit(false);
            setVisitFiles([]);
            setVisitForm(emptyVisitForm());
            toast.success(uploaded > 0
                ? t('careTeam.visitLoggedFiles', `Visit logged · ${uploaded} file(s) saved to Health Vault`)
                : t('careTeam.visitLogged', 'Visit logged — check My Visits'));
        } catch (err) {
            setError(err.response?.data?.error || t('careTeam.visitFailed', 'Failed to save visit'));
        } finally {
            setVisitSaving(false);
        }
    };

    // ── Family sharing ───────────────────────────────────────────────────────
    const sharedMembersFor = (physicianUserId) =>
        subprofileConnections.filter(c => c.physicianUserId === physicianUserId);

    const handleShareMember = async (physicianUserId, subprofileId, memberName) => {
        try {
            await patientApi.post('/care-team/assign-subprofile', { physicianUserId, subprofileId });
            toast.success(t('careTeam.shared', `${memberName} shared with this doctor`));
            setShareOpenFor(null);
            fetchCareTeam();
        } catch (err) {
            toast.error(err.response?.data?.error || t('careTeam.shareFailed', 'Failed to share family member'));
        }
    };

    const handleRevokeMember = (subprofileId, physicianUserId, memberName) => {
        setConfirmModal({
            isOpen: true,
            title: t('careTeam.revokeAccess', 'Remove Access'),
            message: t('careTeam.revokeMsg', `Remove access to ${memberName}? The doctor will no longer be able to start new visits for them.`),
            confirmLabel: t('common.remove', 'Remove'),
            onConfirm: async () => {
                closeConfirm();
                try {
                    await patientApi.delete(`/care-team/unassign-subprofile/${subprofileId}/${physicianUserId}`);
                    toast.success(t('careTeam.revoked', `Access to ${memberName} revoked`));
                    fetchCareTeam();
                } catch (err) {
                    toast.error(err.response?.data?.error || t('careTeam.revokeFailed', 'Failed to revoke access'));
                }
            },
        });
    };

    // ── Derived ──────────────────────────────────────────────────────────────
    const specialties = [...new Set(connections.map(c => c.physicianUser?.physicianProfile?.specialty || 'General'))];
    const q = doctorFilter.toLowerCase().trim();
    const visibleConnections = connections
        .filter(c => !specialtyFilter || (c.physicianUser?.physicianProfile?.specialty || 'General') === specialtyFilter)
        .filter(c => {
            if (!q) return true;
            const u = c.physicianUser || {};
            return [u.displayName, u.email, u.phone, u.physicianProfile?.specialty]
                .some(v => (v || '').toLowerCase().includes(q));
        });

    if (loading) return <LoadingSpinner message={t('careTeam.loading', 'Loading your care team...')} />;

    return (
        <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', gap: 12, flexWrap: 'wrap' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 4px 0' }}>
                        {t('careTeam.title', 'My Care Team')}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        {t('careTeam.subtitle', 'Doctors and care providers you are connected with')}
                    </p>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button onClick={() => openLogVisit()} style={{
                        display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px',
                        borderRadius: '8px', border: '1px solid rgba(34,197,94,0.4)',
                        backgroundColor: showLogVisit ? 'rgba(34,197,94,0.12)' : 'rgba(34,197,94,0.08)',
                        color: '#22c55e', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer',
                    }}>
                        <ClipboardList size={16} /> {t('careTeam.logVisit', 'Log Visit')}
                    </button>
                    <button onClick={() => setShowSearch(s => !s)} style={{
                        display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px',
                        borderRadius: '8px', border: '1px solid var(--border)',
                        backgroundColor: showSearch ? 'rgba(224,170,62,0.12)' : 'transparent',
                        color: showSearch ? 'var(--primary, #E0AA3E)' : 'var(--text-main)',
                        fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer',
                    }}>
                        <Search size={16} /> {t('careTeam.findDoctor', 'Find a Doctor')}
                    </button>
                    <button onClick={() => openDoctorForm()} style={{
                        display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px',
                        borderRadius: '8px', border: 'none',
                        backgroundColor: 'var(--primary, #E0AA3E)', color: '#000',
                        fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer',
                    }}>
                        <UserPlus size={16} /> {t('careTeam.addDoctor', 'Add Doctor')}
                    </button>
                </div>
            </div>

            {error && (
                <div style={{
                    padding: '12px 16px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                    color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                }}>
                    <span>{error}</span>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <button onClick={() => { setError(''); setLoading(true); fetchCareTeam(); }} style={{
                            padding: '6px 16px', background: 'var(--primary, #E0AA3E)', color: '#000',
                            border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600,
                        }}>{t('common.tryAgain', 'Try Again')}</button>
                        <button onClick={() => setError('')} style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer', fontSize: '1.1rem' }}>×</button>
                    </div>
                </div>
            )}

            {/* Stats */}
            {(connections.length > 0 || externalDoctors.length > 0) && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px', marginBottom: '20px' }}>
                    {[
                        { label: t('careTeam.myDoctors', 'My Doctors'), value: connections.length + externalDoctors.length, icon: Stethoscope, color: 'var(--primary, #E0AA3E)' },
                        { label: t('careTeam.specialties', 'Specialties'), value: [...new Set([...specialties, ...externalDoctors.map(d => d.specialty).filter(Boolean)])].length, icon: Shield, color: '#3b82f6' },
                        { label: t('careTeam.pending', 'Pending'), value: pending.length, icon: Clock, color: '#f59e0b' },
                    ].map(s => (
                        <div key={s.label} style={{
                            display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 14px',
                            borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)',
                        }}>
                            <div style={{ width: 34, height: 34, borderRadius: 9, background: 'rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <s.icon size={16} style={{ color: s.color }} />
                            </div>
                            <div>
                                <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main)' }}>{s.value}</div>
                                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{s.label}</div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Find a doctor */}
            {showSearch && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border)', padding: '20px', marginBottom: '20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)' }}>
                            <Search size={16} color="var(--primary, #E0AA3E)" /> {t('careTeam.findDoctor', 'Find a Doctor')}
                        </span>
                        <button onClick={() => { setShowSearch(false); setSearchResults([]); setSearchDone(false); setSearchQuery(''); }}
                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.2rem', lineHeight: 1 }}>×</button>
                    </div>

                    <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && handleSearch()}
                            placeholder={t('careTeam.searchPlaceholder', 'Doctor name, specialty or email...')}
                            autoFocus
                            style={inputStyle}
                        />
                        <button onClick={handleSearch} disabled={searching || searchQuery.trim().length < 2} style={{
                            padding: '10px 20px', borderRadius: '8px', border: 'none',
                            background: 'var(--primary, #E0AA3E)', color: '#000', fontWeight: 700, fontSize: '0.88rem',
                            cursor: searching || searchQuery.trim().length < 2 ? 'not-allowed' : 'pointer',
                            opacity: searching || searchQuery.trim().length < 2 ? 0.6 : 1,
                            display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap',
                        }}>
                            <Search size={15} /> {searching ? t('common.searching', 'Searching...') : t('common.search', 'Search')}
                        </button>
                    </div>

                    {localDoctorMatches.length > 0 && (
                        <div style={{ marginBottom: 14 }}>
                            <div style={{
                                fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)',
                                textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6,
                            }}>{t('careTeam.alreadyInYourList', 'Already in your list')}</div>
                            <div style={{ display: 'grid', gap: '8px' }}>
                                {localDoctorMatches.map(d => (
                                    <div key={d.key} style={{
                                        display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 14px',
                                        borderRadius: '12px', border: '1px dashed var(--border)',
                                        backgroundColor: 'var(--bg-page, rgba(0,0,0,0.15))',
                                    }}>
                                        <div style={{
                                            width: 38, height: 38, borderRadius: '50%', flexShrink: 0,
                                            background: 'rgba(34,197,94,0.12)', display: 'flex', alignItems: 'center',
                                            justifyContent: 'center', fontSize: '0.9rem', fontWeight: 800, color: '#22c55e',
                                        }}>{d.name?.replace(/^dr\.?\s*/i, '').charAt(0)?.toUpperCase() || '?'}</div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>{d.name}</div>
                                            {d.specialty && <div style={{ fontSize: '0.76rem', color: '#3b82f6', fontWeight: 600 }}>{d.specialty}</div>}
                                            {d.clinicName && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{d.clinicName}</div>}
                                        </div>
                                        <span style={{
                                            flexShrink: 0, padding: '5px 12px', borderRadius: 8, fontSize: '0.72rem', fontWeight: 700,
                                            background: 'rgba(34,197,94,0.1)', color: '#22c55e',
                                        }}>{d.badge}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {searchDone && !searching && searchResults.length === 0 && localDoctorMatches.length === 0 && (
                        <div style={{ textAlign: 'center', padding: '24px 16px', borderRadius: '10px', border: '1px dashed var(--border)' }}>
                            <Stethoscope size={32} color="var(--text-muted)" style={{ marginBottom: 10 }} />
                            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)' }}>{t('careTeam.noDoctors', 'No doctors found')}</div>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{t('careTeam.noDoctorsHint', 'Try a different name or specialty')}</div>
                        </div>
                    )}

                    {searchResults.length > 0 && (
                        <div style={{ display: 'grid', gap: '10px', marginBottom: 16 }}>
                            {searchResults.map(doc => (
                                <div key={doc.id || doc.email} style={{
                                    display: 'flex', alignItems: 'center', gap: '14px', padding: '14px 16px',
                                    borderRadius: '12px', backgroundColor: 'var(--bg-page, rgba(0,0,0,0.15))', border: '1px solid var(--border)',
                                }}>
                                    <div style={{
                                        width: 46, height: 46, borderRadius: '50%', flexShrink: 0,
                                        background: 'rgba(224,170,62,0.12)', display: 'flex', alignItems: 'center',
                                        justifyContent: 'center', fontSize: '1.05rem', fontWeight: 800, color: 'var(--primary, #E0AA3E)',
                                    }}>{doc.displayName?.charAt(0)?.toUpperCase() || '?'}</div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <span style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)' }}>Dr. {doc.displayName}</span>
                                            {doc.verified && (
                                                <span style={{ fontSize: '0.6rem', padding: '1px 7px', borderRadius: 8, background: 'rgba(34,197,94,0.1)', color: '#22c55e', fontWeight: 700 }}>✓ {t('common.verified', 'Verified')}</span>
                                            )}
                                        </div>
                                        {doc.specialty && <div style={{ fontSize: '0.78rem', color: '#3b82f6', fontWeight: 600, marginTop: 2 }}>{doc.specialty}</div>}
                                        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>
                                            {doc.email && <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Mail size={11} /> {doc.email}</span>}
                                            {doc.clinicName && <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><MapPin size={11} /> {doc.clinicName}</span>}
                                        </div>
                                    </div>
                                    <div style={{ flexShrink: 0 }}>
                                        {doc.connectionStatus === 'ACCEPTED' ? (
                                            <span style={{ padding: '6px 14px', borderRadius: 8, fontSize: '0.78rem', fontWeight: 700, background: 'rgba(34,197,94,0.1)', color: '#22c55e', display: 'flex', alignItems: 'center', gap: 4 }}>
                                                <Check size={13} /> {t('careTeam.connected', 'Connected')}
                                            </span>
                                        ) : doc.connectionStatus === 'PENDING' ? (
                                            <span style={{ padding: '6px 14px', borderRadius: 8, fontSize: '0.78rem', fontWeight: 600, background: 'rgba(245,158,11,0.1)', color: '#f59e0b' }}>
                                                {t('careTeam.pendingEllipsis', 'Pending...')}
                                            </span>
                                        ) : (
                                            <button onClick={() => handleRequest(doc.email)} style={{
                                                padding: '8px 16px', borderRadius: 8, border: 'none',
                                                background: 'var(--primary, #E0AA3E)', color: '#000',
                                                fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer',
                                                display: 'flex', alignItems: 'center', gap: 5,
                                            }}>
                                                <UserPlus size={13} /> {t('careTeam.connect', 'Connect')}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Invite */}
                    <div style={{ borderTop: '1px dashed var(--border)', paddingTop: 14 }}>
                        <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
                            {t('careTeam.inviteTitle', "Doctor not on Tebrazi? Invite them")}
                        </div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <input
                                type="email"
                                value={inviteEmail}
                                onChange={e => setInviteEmail(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && handleInviteEmail()}
                                placeholder={t('careTeam.invitePlaceholder', "doctor@example.com")}
                                style={{ ...inputStyle, flex: '1 1 200px', width: 'auto' }}
                            />
                            <button onClick={handleInviteEmail} disabled={inviteSending || !inviteEmail.trim()} style={{
                                padding: '10px 18px', borderRadius: 8, border: '1px solid var(--border)',
                                background: 'transparent', color: 'var(--text-main)', fontWeight: 600, fontSize: '0.85rem',
                                cursor: inviteSending || !inviteEmail.trim() ? 'not-allowed' : 'pointer',
                                opacity: inviteSending || !inviteEmail.trim() ? 0.6 : 1,
                                display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap',
                            }}>
                                <Mail size={14} /> {inviteSending ? t('common.sending', 'Sending...') : t('careTeam.sendInvite', 'Send Invite')}
                            </button>
                            <button onClick={handleCopyInviteLink} style={{
                                padding: '10px 18px', borderRadius: 8, border: '1px solid var(--border)',
                                background: 'transparent', color: linkCopied ? '#22c55e' : 'var(--text-muted)',
                                fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer',
                                display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap',
                            }}>
                                {linkCopied ? <Check size={14} /> : <Link2 size={14} />}
                                {linkCopied ? t('careTeam.linkCopied', 'Link copied') : t('careTeam.copyLink', 'Copy invite link')}
                            </button>
                        </div>
                        {inviteLink && (
                            <div style={{ marginTop: 8, fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6, wordBreak: 'break-all' }}>
                                <Copy size={11} /> {inviteLink}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Add / edit external doctor */}
            {showDoctorForm && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid rgba(224,170,62,0.3)', padding: '22px', marginBottom: '20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)' }}>
                            <Stethoscope size={16} color="var(--primary, #E0AA3E)" />
                            {editingDoctorId ? t('careTeam.editDoctor', 'Edit Doctor') : t('careTeam.addDoctorTitle', 'Add Doctor to My Care Team')}
                        </span>
                        <button onClick={() => { setShowDoctorForm(false); setEditingDoctorId(null); }}
                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.3rem', lineHeight: 1 }}>×</button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '12px' }}>
                        {[
                            { key: 'name', label: t('careTeam.doctorName', 'Doctor Name *'), placeholder: 'e.g. Dr. Mohamed Ali', autoFocus: true },
                            { key: 'specialty', label: t('careTeam.specialty', 'Specialty'), placeholder: 'e.g. Cardiology' },
                            { key: 'clinicName', label: t('careTeam.clinic', 'Clinic / Location'), placeholder: 'e.g. Nasr City Medical Center' },
                            { key: 'phone', label: t('careTeam.phone', 'Phone Number'), placeholder: 'e.g. +20 100 000 0000' },
                            { key: 'email', label: t('careTeam.email', 'Email'), placeholder: 'e.g. doctor@example.com' },
                        ].map(f => (
                            <div key={f.key}>
                                <label style={{ display: 'block', marginBottom: 5, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{f.label}</label>
                                <input
                                    type="text"
                                    value={doctorForm[f.key]}
                                    onChange={e => setDoctorForm(p => ({ ...p, [f.key]: e.target.value }))}
                                    placeholder={f.placeholder}
                                    autoFocus={f.autoFocus}
                                    style={{ ...inputStyle, borderColor: f.key === 'name' && doctorForm.name ? 'var(--primary, #E0AA3E)' : 'var(--border)' }}
                                />
                            </div>
                        ))}
                    </div>

                    <div style={{ marginBottom: '18px' }}>
                        <label style={{ display: 'block', marginBottom: 5, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{t('careTeam.notes', 'Notes')}</label>
                        <textarea
                            value={doctorForm.notes}
                            onChange={e => setDoctorForm(p => ({ ...p, notes: e.target.value }))}
                            placeholder={t('careTeam.notesPlaceholder', 'e.g. Next appointment in 3 months, referral needed...')}
                            rows={2}
                            style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }}
                        />
                    </div>

                    <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                        <button onClick={() => { setShowDoctorForm(false); setEditingDoctorId(null); }} style={{
                            padding: '10px 20px', borderRadius: 8, border: '1px solid var(--border)',
                            background: 'none', color: 'var(--text-main)', fontWeight: 600, cursor: 'pointer',
                        }}>{t('common.cancel', 'Cancel')}</button>
                        <button onClick={handleSaveDoctor} disabled={doctorSaving || !doctorForm.name.trim()} style={{
                            padding: '10px 24px', borderRadius: 8, border: 'none',
                            background: 'var(--primary, #E0AA3E)', color: '#000', fontWeight: 700, fontSize: '0.9rem',
                            cursor: doctorSaving || !doctorForm.name.trim() ? 'not-allowed' : 'pointer',
                            opacity: doctorSaving || !doctorForm.name.trim() ? 0.6 : 1,
                            display: 'flex', alignItems: 'center', gap: 6,
                        }}>
                            {doctorSaving ? <Loader2 size={15} /> : <Check size={15} />}
                            {editingDoctorId ? t('common.saveChanges', 'Save Changes') : t('careTeam.addToTeam', 'Add to My Care Team')}
                        </button>
                    </div>
                </div>
            )}

            {/* Log visit */}
            {showLogVisit && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid rgba(34,197,94,0.3)', padding: '22px', marginBottom: '20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)' }}>
                            <ClipboardList size={16} color="#22c55e" /> {t('careTeam.logVisitTitle', 'Log a Visit')}
                        </span>
                        <button onClick={() => setShowLogVisit(false)}
                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.3rem', lineHeight: 1 }}>×</button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', marginBottom: '12px' }}>
                        <div ref={doctorPickerRef} style={{ position: 'relative' }}>
                            <label style={{ display: 'block', marginBottom: 5, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{t('careTeam.doctorName', 'Doctor Name *')}</label>
                            <input
                                type="text"
                                value={visitForm.doctorName}
                                onChange={e => { setVisitForm(p => ({ ...p, doctorName: e.target.value })); setDoctorPickerOpen(true); }}
                                onFocus={() => setDoctorPickerOpen(true)}
                                onKeyDown={e => { if (e.key === 'Escape') setDoctorPickerOpen(false); }}
                                placeholder="e.g. Dr. Mohamed Ali"
                                autoFocus
                                autoComplete="off"
                                style={{ ...inputStyle, paddingRight: 32, borderColor: visitForm.doctorName ? '#22c55e' : 'var(--border)' }}
                            />
                            <button
                                type="button"
                                tabIndex={-1}
                                aria-label={t('careTeam.pickDoctor', 'Choose a saved doctor')}
                                onClick={() => setDoctorPickerOpen(o => !o)}
                                style={{
                                    position: 'absolute', right: 6, top: 27, width: 24, height: 28,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                                    color: 'var(--text-muted)',
                                }}
                            >
                                <ChevronDown size={15} style={{ transform: doctorPickerOpen ? 'rotate(180deg)' : 'none', transition: 'transform 120ms ease' }} />
                            </button>

                            {doctorPickerOpen && (
                                <div style={{
                                    position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 40, marginTop: 4,
                                    backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8,
                                    boxShadow: '0 12px 28px rgba(0,0,0,0.45)', overflow: 'hidden', maxHeight: 208, overflowY: 'auto',
                                }}>
                                    {doctorMatches.length > 0 ? doctorMatches.map(name => (
                                        <button
                                            key={name}
                                            type="button"
                                            onMouseDown={e => e.preventDefault()}
                                            onClick={() => { setVisitForm(p => ({ ...p, doctorName: name })); setDoctorPickerOpen(false); }}
                                            style={{
                                                display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left',
                                                padding: '9px 12px', background: 'none', border: 'none', cursor: 'pointer',
                                                color: 'var(--text-main)', fontSize: '0.84rem',
                                            }}
                                            onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.08)'; }}
                                            onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                                        >
                                            <Stethoscope size={13} color="var(--primary, #E0AA3E)" style={{ flexShrink: 0 }} />
                                            {name}
                                        </button>
                                    )) : (
                                        <div style={{ padding: '10px 12px', fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                                            {doctorOptions.length === 0
                                                ? t('careTeam.noSavedDoctors', 'No saved doctors yet — type the name, it will be kept with the visit.')
                                                : t('careTeam.noDoctorMatch', 'No doctor matches that name.')}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: 5, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{t('careTeam.visitDate', 'Visit Date *')}</label>
                            <input
                                type="date"
                                value={visitForm.date}
                                max={todayStr()}
                                onChange={e => setVisitForm(p => ({ ...p, date: e.target.value }))}
                                style={{ ...inputStyle, borderColor: visitForm.date ? '#22c55e' : 'var(--border)' }}
                            />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: 5, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{t('careTeam.visitType', 'Visit Type')}</label>
                            <select value={visitForm.visitType} onChange={e => setVisitForm(p => ({ ...p, visitType: e.target.value }))} style={inputStyle}>
                                <option value="General">General Checkup</option>
                                <option value="Follow-up">Follow-up</option>
                                <option value="Emergency">Emergency</option>
                                <option value="Specialist">Specialist Consultation</option>
                                <option value="Lab">Lab / Tests</option>
                                <option value="Procedure">Procedure</option>
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: 5, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{t('careTeam.forMember', 'For Family Member')}</label>
                            <select
                                value={visitForm.subprofileId}
                                onChange={e => setVisitForm(p => ({ ...p, subprofileId: e.target.value }))}
                                style={inputStyle}
                            >
                                <option value="">{t('careTeam.selfDefault', 'Self (default)')}</option>
                                {family.map(m => (
                                    <option key={m.id} value={m.id}>{m.name} ({m.relation})</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: 5, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{t('careTeam.documentType', 'Document Type')}</label>
                            <select
                                value={visitForm.documentType}
                                onChange={e => {
                                    setDocumentTypeTouched(true);
                                    setVisitForm(p => ({ ...p, documentType: e.target.value }));
                                }}
                                title={t('careTeam.documentTypeHint', 'Applies to the files attached below')}
                                style={inputStyle}
                            >
                                {VAULT_CATEGORIES.map(c => (
                                    <option key={c.value} value={c.value}>{c.label}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: 5, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{t('careTeam.reason', 'Reason for Visit')}</label>
                            <input
                                type="text"
                                value={visitForm.reason}
                                onChange={e => setVisitForm(p => ({ ...p, reason: e.target.value }))}
                                placeholder={t('careTeam.reasonPlaceholder', 'e.g. Routine checkup, back pain')}
                                style={inputStyle}
                            />
                        </div>
                    </div>

                    <div style={{ marginBottom: '18px' }}>
                        <label style={{ display: 'block', marginBottom: 5, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{t('careTeam.notes', 'Notes')}</label>
                        <textarea
                            value={visitForm.notes}
                            onChange={e => setVisitForm(p => ({ ...p, notes: e.target.value }))}
                            placeholder={t('careTeam.visitNotesPlaceholder', 'e.g. Doctor recommended blood tests, prescribed new medication...')}
                            rows={2}
                            style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }}
                        />
                    </div>

                    {/* Attachments */}
                    <div style={{ marginBottom: '18px' }}>
                        <label style={{ display: 'block', marginBottom: 8, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                            <Paperclip size={13} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                            {t('careTeam.attach', 'Attach Documents / Photos')}
                        </label>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: visitFiles.length > 0 ? 12 : 0 }}>
                            <label style={{
                                display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8,
                                border: '1px dashed rgba(34,197,94,0.4)', backgroundColor: 'rgba(34,197,94,0.04)',
                                color: '#22c55e', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer', userSelect: 'none',
                            }}>
                                <Upload size={14} /> {t('careTeam.uploadDoc', 'Upload Document')}
                                <input type="file" multiple accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png,.webp,.gif" onChange={handleVisitFileAdd} style={{ display: 'none' }} />
                            </label>
                            <label style={{
                                display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8,
                                border: '1px dashed rgba(59,130,246,0.4)', backgroundColor: 'rgba(59,130,246,0.04)',
                                color: '#3b82f6', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer', userSelect: 'none',
                            }}>
                                <Camera size={14} /> {t('careTeam.capture', 'Capture Image')}
                                <input type="file" accept="image/*" capture="environment" onChange={handleVisitFileAdd} style={{ display: 'none' }} />
                            </label>
                        </div>

                        {visitFiles.length > 0 && (
                            <>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '12px' }}>
                                    {visitFiles.map(vf => (
                                        <div key={vf.id} style={{
                                            position: 'relative', display: 'flex', alignItems: 'center', gap: 10,
                                            padding: '8px 10px', paddingRight: 26, borderRadius: 10,
                                            border: '1px solid var(--border)', backgroundColor: 'var(--bg-surface)',
                                        }}>
                                            {vf.isImage ? (
                                                <img src={vf.preview} alt={vf.name} style={{
                                                    width: 40, height: 40, borderRadius: 6, objectFit: 'cover', display: 'block', flexShrink: 0,
                                                }} />
                                            ) : (
                                                <div style={{
                                                    width: 40, height: 40, borderRadius: 6, flexShrink: 0,
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    backgroundColor: 'rgba(224,170,62,0.1)',
                                                }}>
                                                    <FileText size={18} color="var(--primary, #E0AA3E)" />
                                                </div>
                                            )}
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{
                                                    fontSize: '0.74rem', color: 'var(--text-main)', lineHeight: 1.25,
                                                    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                                                }} title={vf.name}>{vf.name}</div>
                                                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 2 }}>
                                                    {VAULT_CATEGORIES.find(c => c.value === visitForm.documentType)?.label || visitForm.documentType}
                                                </div>
                                            </div>
                                            <button onClick={() => setVisitFiles(prev => prev.filter(f => f.id !== vf.id))} title={t('common.remove', 'Remove')} style={{
                                                position: 'absolute', top: 5, right: 5, width: 18, height: 18, borderRadius: '50%',
                                                background: 'rgba(255,255,255,0.06)', border: 'none', color: 'var(--text-muted)', cursor: 'pointer',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0,
                                            }}><X size={10} /></button>
                                        </div>
                                    ))}
                                </div>
                                <p style={{ margin: '8px 0 0', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                    {t('careTeam.filesToVault', `${visitFiles.length} file(s) will be saved to your Health Vault`)}
                                    {' · '}
                                    {t('careTeam.filesTypeHint', 'stored as')}{' '}
                                    <strong style={{ color: 'var(--text-main)' }}>
                                        {VAULT_CATEGORIES.find(c => c.value === visitForm.documentType)?.label || visitForm.documentType}
                                    </strong>
                                </p>
                            </>
                        )}
                    </div>

                    <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                        <button onClick={() => setShowLogVisit(false)} style={{
                            padding: '10px 20px', borderRadius: 8, border: '1px solid var(--border)',
                            background: 'none', color: 'var(--text-main)', fontWeight: 600, cursor: 'pointer',
                        }}>{t('common.cancel', 'Cancel')}</button>
                        <button onClick={handleSaveVisit} disabled={visitSaving || !visitForm.doctorName.trim() || !visitForm.date} style={{
                            padding: '10px 24px', borderRadius: 8, border: 'none',
                            background: '#22c55e', color: '#fff', fontWeight: 700, fontSize: '0.9rem',
                            cursor: visitSaving || !visitForm.doctorName.trim() || !visitForm.date ? 'not-allowed' : 'pointer',
                            opacity: visitSaving || !visitForm.doctorName.trim() || !visitForm.date ? 0.6 : 1,
                            display: 'flex', alignItems: 'center', gap: 6,
                        }}>
                            {visitSaving ? <Loader2 size={15} /> : <Check size={15} />}
                            {visitSaving ? t('common.saving', 'Saving…') : t('careTeam.saveVisit', 'Save Visit')}
                        </button>
                    </div>
                </div>
            )}

            {/* My own doctors (external) */}
            {externalDoctors.length > 0 && (
                <div style={{ marginBottom: '24px' }}>
                    <h3 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Stethoscope size={14} /> {t('careTeam.myDoctors', 'My Doctors')}
                    </h3>
                    <div style={{ display: 'grid', gap: '10px' }}>
                        {externalDoctors.map(doc => (
                            <div key={doc.id} style={{
                                display: 'flex', alignItems: 'center', gap: '14px', padding: '16px 18px',
                                borderRadius: '14px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', flexWrap: 'wrap',
                            }}>
                                <div style={{
                                    width: 48, height: 48, borderRadius: '50%', flexShrink: 0,
                                    background: 'rgba(224,170,62,0.12)', display: 'flex', alignItems: 'center',
                                    justifyContent: 'center', fontSize: '1.1rem', fontWeight: 800, color: 'var(--primary, #E0AA3E)',
                                }}>{doc.name?.charAt(0)?.toUpperCase() || '?'}</div>

                                <div style={{ flex: 1, minWidth: 160 }}>
                                    <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: 3 }}>
                                        {/^dr\.?\s/i.test(doc.name || '') ? doc.name : `Dr. ${doc.name}`}
                                    </div>
                                    {doc.specialty && <div style={{ fontSize: '0.78rem', color: '#3b82f6', fontWeight: 600, marginBottom: 4 }}>{doc.specialty}</div>}
                                    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                        {doc.phone && <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Phone size={11} /> {doc.phone}</span>}
                                        {doc.email && <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Mail size={11} /> {doc.email}</span>}
                                        {doc.clinicName && <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><MapPin size={11} /> {doc.clinicName}</span>}
                                    </div>
                                    {doc.notes && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 4, fontStyle: 'italic' }}>{doc.notes}</div>}
                                </div>

                                <div style={{ display: 'flex', gap: 6, flexShrink: 0, flexWrap: 'wrap' }}>
                                    <button onClick={() => openLogVisit(doc.name)} style={{
                                        padding: '6px 12px', borderRadius: 7, border: '1px solid rgba(34,197,94,0.3)',
                                        background: 'rgba(34,197,94,0.06)', color: '#22c55e', fontSize: '0.78rem',
                                        fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
                                    }}><ClipboardList size={12} /> {t('careTeam.logVisit', 'Log Visit')}</button>
                                    <button onClick={() => openDoctorForm(doc)} style={{
                                        padding: '6px 12px', borderRadius: 7, border: '1px solid var(--border)',
                                        background: 'none', color: 'var(--text-muted)', fontSize: '0.78rem',
                                        fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
                                    }}><Edit3 size={12} /> {t('common.edit', 'Edit')}</button>
                                    <button onClick={() => handleDeleteDoctor(doc)} style={{
                                        padding: '6px 12px', borderRadius: 7, border: '1px solid rgba(239,68,68,0.2)',
                                        background: 'none', color: '#ef4444', fontSize: '0.78rem',
                                        fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
                                    }}><Trash2 size={12} /> {t('common.remove', 'Remove')}</button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Pending requests — informational; the doctor answers them */}
            {pending.length > 0 && (
                <div style={{ marginBottom: '24px' }}>
                    <h3 style={{ fontSize: '0.9rem', fontWeight: 600, color: '#f59e0b', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Clock size={16} /> {t('careTeam.pending', 'Pending')} ({pending.length})
                    </h3>
                    <div style={{ display: 'grid', gap: '8px' }}>
                        {pending.map(conn => (
                            <div key={conn.id} style={{
                                display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px',
                                borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid rgba(245,158,11,0.2)',
                            }}>
                                <div style={{
                                    width: 40, height: 40, borderRadius: '50%', backgroundColor: 'rgba(245,158,11,0.1)',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontSize: '0.9rem', fontWeight: 700, color: '#f59e0b',
                                }}>{conn.physicianUser?.displayName?.charAt(0)?.toUpperCase() || '?'}</div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)' }}>Dr. {conn.physicianUser?.displayName}</div>
                                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{conn.physicianUser?.email}</div>
                                </div>
                                <span style={{ fontSize: '0.75rem', color: '#f59e0b', fontWeight: 500 }}>
                                    {t('careTeam.awaitingDoctor', 'Awaiting the doctor’s response')}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <ConfirmModal
                isOpen={confirmModal.isOpen}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmLabel={confirmModal.confirmLabel}
                onConfirm={confirmModal.onConfirm}
                onCancel={closeConfirm}
            />
        </div>
    );
};

export default CareTeamPage;
