import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
    Users, Plus, Edit3, Trash2, Heart, X, Check, Baby, User, UserCircle, UserCheck,
    ChevronDown, ChevronUp, AlertTriangle, Pill, Stethoscope, FileText, Activity,
    Droplets, Save, Clock, FolderOpen,
} from 'lucide-react';
import patientApi from '../patientApi';
import toast from '../../utils/toast';
import LoadingSpinner from '../../components/LoadingSpinner';
import ConfirmModal from '../../components/ConfirmModal';

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box',
};

const RELATION_LABELS = { SELF: 'Self', SPOUSE: 'Spouse', CHILD: 'Child', PARENT: 'Parent', SIBLING: 'Sibling', OTHER: 'Other' };
const RELATION_ICONS = { SELF: User, SPOUSE: Heart, CHILD: Baby, PARENT: UserCircle, SIBLING: Users, OTHER: UserCheck };
const RELATION_COLORS = { SELF: '#E0AA3E', SPOUSE: '#ec4899', CHILD: '#22c55e', PARENT: '#3b82f6', SIBLING: '#a855f7', OTHER: '#64748b' };

const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const emptyMemberForm = { name: '', dateOfBirth: '', gender: '', relation: 'CHILD', bloodType: '' };

/**
 * FamilyHubPage — health profiles for the people the patient manages.
 *
 * Members come from `/family`; each one carries allergies, conditions and
 * medications (written with `?subprofileId=`), plus the doctors — Tebrazi
 * connections and self-tracked ones — assigned to them.
 */
const FamilyHubPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();

    const [members, setMembers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [showAdd, setShowAdd] = useState(false);
    const [form, setForm] = useState(emptyMemberForm);
    const [saving, setSaving] = useState(false);

    const [expandedMember, setExpandedMember] = useState(null);
    const [editingMemberId, setEditingMemberId] = useState(null);
    const [editForm, setEditForm] = useState({});
    const [showConsolidated, setShowConsolidated] = useState(false);

    const [addingHealth, setAddingHealth] = useState(null); // { memberId, type }
    const [healthForm, setHealthForm] = useState({});

    const [parentDoctors, setParentDoctors] = useState([]);
    const [subDoctorMap, setSubDoctorMap] = useState({});
    const [globalExternal, setGlobalExternal] = useState([]);
    const [extDoctorMap, setExtDoctorMap] = useState({});
    const [addingDoctorFor, setAddingDoctorFor] = useState(null);
    const [addingExternalFor, setAddingExternalFor] = useState(null);
    const [extForm, setExtForm] = useState({ name: '', specialty: '' });

    const [confirmModal, setConfirmModal] = useState({ isOpen: false, title: '', message: '', onConfirm: () => { } });
    const closeConfirm = () => setConfirmModal(p => ({ ...p, isOpen: false }));

    const fetchFamily = useCallback(async () => {
        try {
            const res = await patientApi.get('/family');
            setMembers(res.data || []);
            setError('');
        } catch (err) {
            setError(err.response?.data?.error || t('family.loadFailed', 'Failed to load your family'));
        } finally {
            setLoading(false);
        }
    }, [t]);

    const refreshConnections = useCallback(async () => {
        try {
            const res = await patientApi.get('/care-team', { params: { status: 'ACCEPTED' } });
            const all = res.data || [];
            setParentDoctors(all.filter(c => !c.subprofileId));
            const map = {};
            all.filter(c => c.subprofileId).forEach(c => {
                (map[c.subprofileId] ||= []).push(c);
            });
            setSubDoctorMap(map);
        } catch { /* the panel degrades to "no doctors connected" */ }
    }, []);

    const refreshExternalDoctors = useCallback(async () => {
        try {
            const res = await patientApi.get('/external-doctors');
            const all = res.data || [];
            setGlobalExternal(all.filter(d => !d.subprofileId));
            const map = {};
            all.filter(d => d.subprofileId).forEach(d => {
                (map[d.subprofileId] ||= []).push(d);
            });
            setExtDoctorMap(map);
        } catch { /* same */ }
    }, []);

    useEffect(() => { fetchFamily(); }, [fetchFamily]);
    useEffect(() => { refreshConnections(); refreshExternalDoctors(); }, [refreshConnections, refreshExternalDoctors]);

    // ── Members ──────────────────────────────────────────────────────────────
    const handleAdd = async () => {
        if (!form.name.trim() || !form.relation) {
            setError(t('family.nameRequired', 'Name and relation are required'));
            return;
        }
        setSaving(true);
        try {
            await patientApi.post('/family', {
                name: form.name.trim(),
                relation: form.relation,
                dateOfBirth: form.dateOfBirth || null,
                gender: form.gender || null,
                bloodType: form.bloodType || null,
            });
            toast.success(t('family.memberAdded', 'Family member added'));
            setShowAdd(false);
            setForm(emptyMemberForm);
            fetchFamily();
        } catch (err) {
            setError(err.response?.data?.error || t('family.addFailed', 'Failed to add family member'));
        } finally {
            setSaving(false);
        }
    };

    const handleEditSave = async (id) => {
        try {
            await patientApi.put(`/family/${id}`, {
                name: editForm.name,
                relation: editForm.relation,
                dateOfBirth: editForm.dateOfBirth || null,
                gender: editForm.gender || null,
                bloodType: editForm.bloodType || null,
            });
            toast.success(t('family.memberUpdated', 'Family member updated'));
            setEditingMemberId(null);
            fetchFamily();
        } catch (err) {
            setError(err.response?.data?.error || t('family.updateFailed', 'Failed to update member'));
        }
    };

    const handleRemoveMember = (member) => {
        setConfirmModal({
            isOpen: true,
            title: t('family.removeTitle', 'Remove Family Member'),
            message: t('family.removeMsg', `Remove ${member.name}? Their health records will no longer be shown.`),
            onConfirm: async () => {
                closeConfirm();
                try {
                    await patientApi.delete(`/family/${member.id}`);
                    toast.success(t('family.memberRemoved', 'Family member removed'));
                    fetchFamily();
                } catch (err) {
                    toast.error(err.response?.data?.error || t('family.removeFailed', 'Failed to remove member'));
                }
            },
        });
    };

    // ── Per-member health data ───────────────────────────────────────────────
    const handleAddHealth = async (memberId, type) => {
        try {
            if (type === 'allergy') {
                if (!healthForm.allergen?.trim()) return;
                await patientApi.post(`/allergies?subprofileId=${memberId}`, {
                    allergen: healthForm.allergen.trim(),
                    severity: healthForm.severity || null,
                    subprofileId: memberId,
                });
            } else if (type === 'condition') {
                if (!healthForm.condition?.trim()) return;
                await patientApi.post(`/conditions?subprofileId=${memberId}`, {
                    condition: healthForm.condition.trim(),
                    subprofileId: memberId,
                });
            } else {
                if (!healthForm.drugName?.trim()) return;
                await patientApi.post(`/medications?subprofileId=${memberId}`, {
                    drugName: healthForm.drugName.trim(),
                    dosage: healthForm.dosage?.trim() || null,
                    frequency: healthForm.frequency?.trim() || null,
                    subprofileId: memberId,
                });
            }
            setAddingHealth(null);
            setHealthForm({});
            fetchFamily();
        } catch (err) {
            setError(err.response?.data?.error || t('family.healthAddFailed', `Failed to add ${type}`));
        }
    };

    const handleRemoveHealth = async (collection, itemId) => {
        try {
            await patientApi.delete(`/${collection}/${itemId}`);
            fetchFamily();
        } catch (err) {
            setError(err.response?.data?.error || t('family.healthRemoveFailed', 'Failed to remove entry'));
        }
    };

    // ── Per-member doctors ───────────────────────────────────────────────────
    const handleAssignDoctor = async (subprofileId, physicianUserId) => {
        try {
            await patientApi.post('/care-team/assign-subprofile', { physicianUserId, subprofileId });
            setAddingDoctorFor(null);
            toast.success(t('family.doctorAssigned', 'Doctor assigned'));
            refreshConnections();
        } catch (err) {
            setError(err.response?.data?.error || t('family.assignFailed', 'Failed to assign doctor'));
        }
    };

    const handleUnassignDoctor = async (subprofileId, physicianUserId) => {
        try {
            await patientApi.delete(`/care-team/unassign-subprofile/${subprofileId}/${physicianUserId}`);
            refreshConnections();
        } catch (err) {
            setError(err.response?.data?.error || t('family.unassignFailed', 'Failed to unassign doctor'));
        }
    };

    const handleAssignExternal = async (subprofileId, doc) => {
        try {
            await patientApi.post('/external-doctors', {
                name: doc.name,
                specialty: doc.specialty || null,
                clinicName: doc.clinicName || null,
                phone: doc.phone || null,
                email: doc.email || null,
                subprofileId,
            });
            setAddingDoctorFor(null);
            toast.success(t('family.doctorAssigned', 'Doctor assigned'));
            refreshExternalDoctors();
        } catch (err) {
            setError(err.response?.data?.error || t('family.assignFailed', 'Failed to assign doctor'));
        }
    };

    const handleAddNewExternal = async (subprofileId) => {
        if (!extForm.name.trim()) return;
        try {
            await patientApi.post('/external-doctors', {
                name: extForm.name.trim(),
                specialty: extForm.specialty.trim() || null,
                subprofileId,
            });
            setAddingExternalFor(null);
            setAddingDoctorFor(null);
            setExtForm({ name: '', specialty: '' });
            toast.success(t('family.doctorAdded', 'Doctor added'));
            refreshExternalDoctors();
        } catch (err) {
            setError(err.response?.data?.error || t('family.doctorAddFailed', 'Failed to add doctor'));
        }
    };

    const handleRemoveExternal = async (id) => {
        try {
            await patientApi.delete(`/external-doctors/${id}`);
            refreshExternalDoctors();
        } catch (err) {
            setError(err.response?.data?.error || t('family.doctorRemoveFailed', 'Failed to remove doctor'));
        }
    };

    if (loading) return <LoadingSpinner message={t('family.loading', 'Loading your family...')} />;

    const allMeds = members.flatMap(m => (m.medications || []).map(med => ({ ...med, memberName: m.name, memberRelation: m.relation })));

    return (
        <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, gap: 12, flexWrap: 'wrap' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Users size={28} style={{ color: 'var(--primary, #E0AA3E)' }} />
                        {t('family.title', 'My Family')}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        {t('family.subtitle', 'Manage health profiles for your family members')}
                    </p>
                </div>
                <button onClick={() => setShowAdd(s => !s)} style={{
                    display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px', borderRadius: 8,
                    border: 'none', backgroundColor: 'var(--primary, #E0AA3E)', color: '#000',
                    fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer',
                }}>
                    {showAdd ? <X size={18} /> : <Plus size={18} />} {showAdd ? t('common.cancel', 'Cancel') : t('family.addMember', 'Add Member')}
                </button>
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

            {/* Stats */}
            {members.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12, marginBottom: 20 }}>
                    {[
                        { label: t('family.members', 'Members'), value: members.length, icon: Users, color: 'var(--primary, #E0AA3E)' },
                        { label: t('family.allergies', 'Allergies'), value: members.reduce((a, m) => a + (m.allergies?.length || 0), 0), icon: AlertTriangle, color: '#ef4444' },
                        { label: t('family.conditions', 'Conditions'), value: members.reduce((a, m) => a + (m.conditions?.length || 0), 0), icon: Heart, color: '#f59e0b' },
                        { label: t('family.medications', 'Medications'), value: allMeds.length, icon: Pill, color: '#22c55e' },
                    ].map(s => (
                        <div key={s.label} style={{
                            display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderRadius: 10,
                            backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)',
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

            {/* Consolidated medications */}
            {allMeds.length > 0 && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: 12, border: '1px solid var(--border)', padding: '16px 20px', marginBottom: 20 }}>
                    <div onClick={() => setShowConsolidated(s => !s)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Pill size={18} color="#22c55e" /> {t('family.allMeds', 'All Family Medications')}
                            <span style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: 10, backgroundColor: 'rgba(34,197,94,0.1)', color: '#22c55e', fontWeight: 700 }}>
                                {allMeds.length}
                            </span>
                        </h3>
                        {showConsolidated ? <ChevronUp size={16} color="var(--text-muted)" /> : <ChevronDown size={16} color="var(--text-muted)" />}
                    </div>
                    {showConsolidated && (
                        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {allMeds.map((med, i) => {
                                const mColor = RELATION_COLORS[med.memberRelation] || '#64748b';
                                return (
                                    <div key={med.id || i} style={{
                                        display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderRadius: 8,
                                        backgroundColor: 'var(--bg-input)', border: '1px solid var(--border)',
                                    }}>
                                        <Pill size={14} color="#22c55e" style={{ flexShrink: 0 }} />
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)' }}>{med.drugName}</div>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                                {[med.dosage, med.frequency].filter(Boolean).join(' • ') || t('family.asPrescribed', 'As prescribed')}
                                            </div>
                                        </div>
                                        <span style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: 10, backgroundColor: `${mColor}1f`, color: mColor, fontWeight: 600 }}>
                                            {med.memberName}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* Add member */}
            {showAdd && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: 12, border: '1px solid var(--border)', padding: 24, marginBottom: 20 }}>
                    <h3 style={{ margin: '0 0 16px 0', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)' }}>
                        {t('family.newMember', 'New Family Member')}
                    </h3>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 12 }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: 4, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{t('family.name', 'Name *')}</label>
                            <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} style={inputStyle} placeholder={t('family.fullName', 'Full name')} autoFocus />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: 4, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{t('family.relation', 'Relation *')}</label>
                            <select value={form.relation} onChange={e => setForm(p => ({ ...p, relation: e.target.value }))} style={inputStyle}>
                                {Object.entries(RELATION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: 4, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{t('family.dob', 'Date of Birth')}</label>
                            <input type="date" value={form.dateOfBirth} onChange={e => setForm(p => ({ ...p, dateOfBirth: e.target.value }))} style={inputStyle} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: 4, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{t('family.gender', 'Gender')}</label>
                            <select value={form.gender} onChange={e => setForm(p => ({ ...p, gender: e.target.value }))} style={inputStyle}>
                                <option value="">—</option><option value="MALE">Male</option><option value="FEMALE">Female</option>
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: 4, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{t('family.bloodType', 'Blood Type')}</label>
                            <select value={form.bloodType} onChange={e => setForm(p => ({ ...p, bloodType: e.target.value }))} style={inputStyle}>
                                <option value="">—</option>
                                {BLOOD_TYPES.map(b => <option key={b} value={b}>{b}</option>)}
                            </select>
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
                        <button onClick={() => { setShowAdd(false); setForm(emptyMemberForm); }} style={{
                            padding: '10px 20px', borderRadius: 8, border: '1px solid var(--border)',
                            background: 'none', color: 'var(--text-main)', fontWeight: 600, cursor: 'pointer',
                        }}>{t('common.cancel', 'Cancel')}</button>
                        <button onClick={handleAdd} disabled={saving || !form.name.trim()} style={{
                            padding: '10px 20px', borderRadius: 8, border: 'none',
                            backgroundColor: 'var(--primary, #E0AA3E)', color: '#000', fontWeight: 700, cursor: saving ? 'wait' : 'pointer',
                            opacity: saving || !form.name.trim() ? 0.6 : 1,
                            display: 'flex', alignItems: 'center', gap: 6,
                        }}><Check size={16} /> {saving ? t('common.saving', 'Saving...') : t('family.addMember', 'Add Member')}</button>
                    </div>
                </div>
            )}

            {/* Empty */}
            {members.length === 0 && !showAdd && (
                <div style={{ textAlign: 'center', padding: '4rem 2rem', backgroundColor: 'var(--bg-surface)', borderRadius: 12, border: '1px solid var(--border)' }}>
                    <Users size={48} color="var(--text-muted)" style={{ marginBottom: 16 }} />
                    <h3 style={{ color: 'var(--text-main)', margin: '0 0 8px 0' }}>{t('family.noMembers', 'No family members yet')}</h3>
                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>{t('family.addFirst', 'Add family members to track their health records')}</p>
                </div>
            )}

            {/* Member cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {members.map(member => {
                    const Icon = RELATION_ICONS[member.relation] || User;
                    const color = RELATION_COLORS[member.relation] || '#64748b';
                    const isExpanded = expandedMember === member.id;
                    const age = member.dateOfBirth ? Math.floor((Date.now() - new Date(member.dateOfBirth)) / 31557600000) : null;
                    const assignedTebrazi = subDoctorMap[member.id] || [];
                    const assignedExternal = extDoctorMap[member.id] || [];

                    return (
                        <div key={member.id} style={{
                            backgroundColor: 'var(--bg-surface)', borderRadius: 12,
                            border: `1px solid ${isExpanded ? `${color}55` : 'var(--border)'}`, overflow: 'hidden',
                        }}>
                            {/* Header row */}
                            <div
                                onClick={() => setExpandedMember(isExpanded ? null : member.id)}
                                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '16px 20px', cursor: 'pointer', flexWrap: 'wrap' }}
                            >
                                <div style={{
                                    width: 44, height: 44, borderRadius: 12, flexShrink: 0,
                                    background: `${color}26`, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                }}>
                                    <Icon size={22} color={color} />
                                </div>

                                <div style={{ flex: 1, minWidth: 140 }}>
                                    {editingMemberId === member.id ? (
                                        <div onClick={e => e.stopPropagation()} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                                            <input value={editForm.name || ''} onChange={e => setEditForm(p => ({ ...p, name: e.target.value }))} style={{ ...inputStyle, width: 140, padding: '6px 10px', fontSize: '0.85rem' }} placeholder={t('family.name', 'Name')} />
                                            <input type="date" value={editForm.dateOfBirth || ''} onChange={e => setEditForm(p => ({ ...p, dateOfBirth: e.target.value }))} style={{ ...inputStyle, width: 140, padding: '6px 10px', fontSize: '0.82rem' }} />
                                            <select value={editForm.gender || ''} onChange={e => setEditForm(p => ({ ...p, gender: e.target.value }))} style={{ ...inputStyle, width: 100, padding: '6px 8px', fontSize: '0.82rem' }}>
                                                <option value="">—</option><option value="MALE">Male</option><option value="FEMALE">Female</option>
                                            </select>
                                            <select value={editForm.bloodType || ''} onChange={e => setEditForm(p => ({ ...p, bloodType: e.target.value }))} style={{ ...inputStyle, width: 80, padding: '6px 8px', fontSize: '0.82rem' }}>
                                                <option value="">—</option>
                                                {BLOOD_TYPES.map(b => <option key={b} value={b}>{b}</option>)}
                                            </select>
                                            <button onClick={() => handleEditSave(member.id)} style={{
                                                padding: '5px 12px', borderRadius: 6, border: 'none', background: '#22c55e',
                                                color: '#fff', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer',
                                                display: 'flex', alignItems: 'center', gap: 4,
                                            }}><Save size={12} /> {t('common.save', 'Save')}</button>
                                            <button onClick={() => setEditingMemberId(null)} style={{
                                                padding: '5px 10px', borderRadius: 6, border: '1px solid var(--border)',
                                                background: 'none', color: 'var(--text-muted)', fontSize: '0.72rem', cursor: 'pointer',
                                            }}>{t('common.cancel', 'Cancel')}</button>
                                        </div>
                                    ) : (
                                        <>
                                            <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-main)' }}>{member.name}</div>
                                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', gap: 10, marginTop: 2, flexWrap: 'wrap' }}>
                                                <span style={{ color, fontWeight: 500 }}>{RELATION_LABELS[member.relation] || member.relation}</span>
                                                {age !== null && <span>{t('family.age', 'Age')} {age}</span>}
                                                {member.gender && <span>{member.gender}</span>}
                                                {member.bloodType && <span><Droplets size={11} style={{ verticalAlign: 'middle' }} /> {member.bloodType}</span>}
                                            </div>
                                        </>
                                    )}
                                </div>

                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                                    {member.allergies?.length > 0 && (
                                        <span style={{ fontSize: '0.7rem', padding: '3px 8px', borderRadius: 12, backgroundColor: 'rgba(239,68,68,0.1)', color: '#ef4444' }}>
                                            {member.allergies.length} {t('family.allergiesShort', 'allergies')}
                                        </span>
                                    )}
                                    {member.medications?.length > 0 && (
                                        <span style={{ fontSize: '0.7rem', padding: '3px 8px', borderRadius: 12, backgroundColor: 'rgba(34,197,94,0.1)', color: '#22c55e' }}>
                                            {member.medications.length} {t('family.medsShort', 'meds')}
                                        </span>
                                    )}
                                    {member._count?.visits > 0 && (
                                        <span style={{ fontSize: '0.7rem', padding: '3px 8px', borderRadius: 12, backgroundColor: 'rgba(59,130,246,0.1)', color: '#3b82f6' }}>
                                            {member._count.visits} {t('family.visitsShort', 'visits')}
                                        </span>
                                    )}
                                </div>

                                {editingMemberId !== member.id && (
                                    <button
                                        onClick={e => {
                                            e.stopPropagation();
                                            setEditingMemberId(member.id);
                                            setEditForm({
                                                name: member.name,
                                                dateOfBirth: member.dateOfBirth ? new Date(member.dateOfBirth).toISOString().split('T')[0] : '',
                                                gender: member.gender || '',
                                                bloodType: member.bloodType || '',
                                                relation: member.relation,
                                            });
                                        }}
                                        title={t('common.edit', 'Edit')}
                                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4, flexShrink: 0 }}
                                    ><Edit3 size={14} /></button>
                                )}

                                {isExpanded ? <ChevronUp size={18} color="var(--text-muted)" /> : <ChevronDown size={18} color="var(--text-muted)" />}

                                {member.relation !== 'SELF' && (
                                    <button onClick={e => { e.stopPropagation(); handleRemoveMember(member); }} title={t('common.remove', 'Remove')}
                                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4, flexShrink: 0 }}>
                                        <Trash2 size={14} />
                                    </button>
                                )}
                            </div>

                            {/* Expanded */}
                            {isExpanded && (
                                <div style={{ padding: '0 20px 20px', borderTop: '1px solid var(--border)' }}>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, marginTop: 16 }}>
                                        {/* Allergies */}
                                        <div>
                                            <h4 style={{ margin: '0 0 8px', fontSize: '0.82rem', fontWeight: 600, color: '#ef4444', display: 'flex', alignItems: 'center', gap: 6 }}>
                                                <AlertTriangle size={14} /> {t('family.allergies', 'Allergies')}
                                                <button onClick={() => { setAddingHealth({ memberId: member.id, type: 'allergy' }); setHealthForm({}); }}
                                                    style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 0 }}><Plus size={14} /></button>
                                            </h4>
                                            {addingHealth?.memberId === member.id && addingHealth.type === 'allergy' && (
                                                <div style={{ display: 'flex', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
                                                    <input value={healthForm.allergen || ''} onChange={e => setHealthForm(p => ({ ...p, allergen: e.target.value }))}
                                                        onKeyDown={e => e.key === 'Enter' && handleAddHealth(member.id, 'allergy')}
                                                        style={{ ...inputStyle, padding: '5px 8px', fontSize: '0.8rem', flex: '1 1 110px', width: 'auto' }}
                                                        placeholder={t('family.allergen', 'Allergen name')} autoFocus />
                                                    <select value={healthForm.severity || ''} onChange={e => setHealthForm(p => ({ ...p, severity: e.target.value }))}
                                                        style={{ ...inputStyle, width: 90, padding: '5px 6px', fontSize: '0.78rem' }}>
                                                        <option value="">—</option><option value="MILD">Mild</option><option value="MODERATE">Moderate</option><option value="SEVERE">Severe</option>
                                                    </select>
                                                    <button onClick={() => handleAddHealth(member.id, 'allergy')} style={{ padding: '4px 10px', borderRadius: 5, border: 'none', background: '#ef4444', color: '#fff', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer' }}>{t('common.add', 'Add')}</button>
                                                    <button onClick={() => setAddingHealth(null)} style={{ padding: '4px 8px', borderRadius: 5, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.7rem', cursor: 'pointer' }}>✕</button>
                                                </div>
                                            )}
                                            {(member.allergies || []).length > 0 ? member.allergies.map(a => (
                                                <div key={a.id} style={{ fontSize: '0.82rem', color: 'var(--text-main)', padding: '3px 0', display: 'flex', alignItems: 'center', gap: 4 }}>
                                                    • {a.allergen}
                                                    {a.severity && <span style={{ color: a.severity === 'SEVERE' ? '#ef4444' : 'var(--text-muted)', fontSize: '0.72rem' }}>({a.severity})</span>}
                                                    <button onClick={() => handleRemoveHealth('allergies', a.id)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}><X size={11} /></button>
                                                </div>
                                            )) : <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{t('family.noAllergies', 'No allergies recorded')}</div>}
                                        </div>

                                        {/* Conditions */}
                                        <div>
                                            <h4 style={{ margin: '0 0 8px', fontSize: '0.82rem', fontWeight: 600, color: '#f59e0b', display: 'flex', alignItems: 'center', gap: 6 }}>
                                                <Heart size={14} /> {t('family.conditions', 'Conditions')}
                                                <button onClick={() => { setAddingHealth({ memberId: member.id, type: 'condition' }); setHealthForm({}); }}
                                                    style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#f59e0b', cursor: 'pointer', padding: 0 }}><Plus size={14} /></button>
                                            </h4>
                                            {addingHealth?.memberId === member.id && addingHealth.type === 'condition' && (
                                                <div style={{ display: 'flex', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
                                                    <input value={healthForm.condition || ''} onChange={e => setHealthForm(p => ({ ...p, condition: e.target.value }))}
                                                        onKeyDown={e => e.key === 'Enter' && handleAddHealth(member.id, 'condition')}
                                                        style={{ ...inputStyle, padding: '5px 8px', fontSize: '0.8rem', flex: '1 1 120px', width: 'auto' }}
                                                        placeholder={t('family.conditionName', 'Condition name')} autoFocus />
                                                    <button onClick={() => handleAddHealth(member.id, 'condition')} style={{ padding: '4px 10px', borderRadius: 5, border: 'none', background: '#f59e0b', color: '#000', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer' }}>{t('common.add', 'Add')}</button>
                                                    <button onClick={() => setAddingHealth(null)} style={{ padding: '4px 8px', borderRadius: 5, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.7rem', cursor: 'pointer' }}>✕</button>
                                                </div>
                                            )}
                                            {(member.conditions || []).length > 0 ? member.conditions.map(c => (
                                                <div key={c.id} style={{ fontSize: '0.82rem', color: 'var(--text-main)', padding: '3px 0', display: 'flex', alignItems: 'center', gap: 4 }}>
                                                    • {c.condition}
                                                    {c.diagnosedDate && <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>({new Date(c.diagnosedDate).getFullYear()})</span>}
                                                    <button onClick={() => handleRemoveHealth('conditions', c.id)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}><X size={11} /></button>
                                                </div>
                                            )) : <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{t('family.noConditions', 'No conditions recorded')}</div>}
                                        </div>

                                        {/* Medications */}
                                        <div>
                                            <h4 style={{ margin: '0 0 8px', fontSize: '0.82rem', fontWeight: 600, color: '#22c55e', display: 'flex', alignItems: 'center', gap: 6 }}>
                                                <Pill size={14} /> {t('family.medications', 'Medications')}
                                                <button onClick={() => { setAddingHealth({ memberId: member.id, type: 'medication' }); setHealthForm({}); }}
                                                    style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#22c55e', cursor: 'pointer', padding: 0 }}><Plus size={14} /></button>
                                            </h4>
                                            {addingHealth?.memberId === member.id && addingHealth.type === 'medication' && (
                                                <div style={{ display: 'flex', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
                                                    <input value={healthForm.drugName || ''} onChange={e => setHealthForm(p => ({ ...p, drugName: e.target.value }))}
                                                        onKeyDown={e => e.key === 'Enter' && handleAddHealth(member.id, 'medication')}
                                                        style={{ ...inputStyle, padding: '5px 8px', fontSize: '0.8rem', flex: '1 1 100px', width: 'auto' }}
                                                        placeholder={t('family.drugName', 'Drug name')} autoFocus />
                                                    <input value={healthForm.dosage || ''} onChange={e => setHealthForm(p => ({ ...p, dosage: e.target.value }))}
                                                        style={{ ...inputStyle, padding: '5px 8px', fontSize: '0.8rem', width: 90 }} placeholder={t('family.dosage', 'Dosage')} />
                                                    <input value={healthForm.frequency || ''} onChange={e => setHealthForm(p => ({ ...p, frequency: e.target.value }))}
                                                        style={{ ...inputStyle, padding: '5px 8px', fontSize: '0.8rem', width: 100 }} placeholder={t('family.frequency', 'Frequency')} />
                                                    <button onClick={() => handleAddHealth(member.id, 'medication')} style={{ padding: '4px 10px', borderRadius: 5, border: 'none', background: '#22c55e', color: '#fff', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer' }}>{t('common.add', 'Add')}</button>
                                                    <button onClick={() => setAddingHealth(null)} style={{ padding: '4px 8px', borderRadius: 5, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.7rem', cursor: 'pointer' }}>✕</button>
                                                </div>
                                            )}
                                            {(member.medications || []).length > 0 ? member.medications.map(m => (
                                                <div key={m.id} style={{ fontSize: '0.82rem', color: 'var(--text-main)', padding: '3px 0', display: 'flex', alignItems: 'center', gap: 4 }}>
                                                    • {m.drugName}
                                                    {m.dosage && <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>{m.dosage}</span>}
                                                    <button onClick={() => handleRemoveHealth('medications', m.id)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}><X size={11} /></button>
                                                </div>
                                            )) : <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{t('family.noMeds', 'No medications')}</div>}
                                        </div>

                                        {/* Quick actions */}
                                        <div>
                                            <h4 style={{ margin: '0 0 8px', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                                                <Activity size={14} /> {t('family.quickActions', 'Quick Actions')}
                                            </h4>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                                {member._count?.visits > 0 && (
                                                    <button onClick={() => navigate(`/visit-inbox?member=${encodeURIComponent(member.name)}`)} style={{
                                                        display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 6,
                                                        border: '1px solid var(--border)', background: 'none', color: 'var(--text-main)',
                                                        fontSize: '0.78rem', cursor: 'pointer', fontWeight: 500, textAlign: 'left',
                                                    }}><FileText size={13} style={{ color: '#3b82f6' }} /> {t('family.viewVisits', 'View')} {member._count.visits} {t('family.visitsShort', 'visits')}</button>
                                                )}
                                                <button onClick={() => navigate(`/health-timeline?member=${encodeURIComponent(member.name)}`)} style={{
                                                    display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 6,
                                                    border: '1px solid var(--border)', background: 'none', color: 'var(--text-main)',
                                                    fontSize: '0.78rem', cursor: 'pointer', fontWeight: 500, textAlign: 'left',
                                                }}><Clock size={13} style={{ color: '#a855f7' }} /> {t('family.viewTimeline', 'View Timeline')}</button>
                                                <button onClick={() => navigate('/health-vault')} style={{
                                                    display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 6,
                                                    border: '1px solid var(--border)', background: 'none', color: 'var(--text-main)',
                                                    fontSize: '0.78rem', cursor: 'pointer', fontWeight: 500, textAlign: 'left',
                                                }}><FolderOpen size={13} style={{ color: '#06b6d4' }} /> {t('family.healthVault', 'Health Vault')}</button>
                                                <button onClick={() => navigate('/connections')} style={{
                                                    display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 6,
                                                    border: '1px solid var(--border)', background: 'none', color: 'var(--text-main)',
                                                    fontSize: '0.78rem', cursor: 'pointer', fontWeight: 500, textAlign: 'left',
                                                }}><Stethoscope size={13} style={{ color: 'var(--primary, #E0AA3E)' }} /> {t('family.myCareTeam', 'My Care Team')}</button>
                                            </div>
                                        </div>

                                        {/* Connected doctors */}
                                        <div style={{ gridColumn: '1 / -1' }}>
                                            <h4 style={{ margin: '0 0 8px', fontSize: '0.82rem', fontWeight: 600, color: 'var(--primary, #E0AA3E)', display: 'flex', alignItems: 'center', gap: 6 }}>
                                                <Stethoscope size={14} /> {t('family.connectedDoctors', 'Connected Doctors')}
                                                <button onClick={() => setAddingDoctorFor(addingDoctorFor === member.id ? null : member.id)}
                                                    title={t('family.assignDoctor', 'Assign a doctor')}
                                                    style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--primary, #E0AA3E)', cursor: 'pointer', padding: 0 }}><Plus size={14} /></button>
                                            </h4>

                                            {addingDoctorFor === member.id && (() => {
                                                const assignedIds = assignedTebrazi.map(c => c.physicianUserId);
                                                const availableTebrazi = parentDoctors.filter(d => !assignedIds.includes(d.physicianUserId));
                                                const assignedNames = assignedExternal.map(d => (d.name || '').toLowerCase());
                                                const availableExt = globalExternal.filter(d => !assignedNames.includes((d.name || '').toLowerCase()));

                                                return (
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
                                                        {availableTebrazi.map(doc => (
                                                            <button key={doc.id} onClick={() => handleAssignDoctor(member.id, doc.physicianUserId)} style={{
                                                                display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderRadius: 6,
                                                                border: '1px solid var(--border)', background: 'rgba(224,170,62,0.04)',
                                                                color: 'var(--text-main)', fontSize: '0.8rem', cursor: 'pointer', textAlign: 'left',
                                                            }}>
                                                                <Stethoscope size={13} style={{ color: 'var(--primary, #E0AA3E)', flexShrink: 0 }} />
                                                                <span style={{ fontWeight: 500 }}>Dr. {doc.physicianUser?.displayName}</span>
                                                                <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>{doc.physicianUser?.physicianProfile?.specialty}</span>
                                                                <Plus size={12} style={{ marginLeft: 'auto', color: '#22c55e' }} />
                                                            </button>
                                                        ))}
                                                        {availableExt.map(doc => (
                                                            <button key={doc.id} onClick={() => handleAssignExternal(member.id, doc)} style={{
                                                                display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderRadius: 6,
                                                                border: '1px solid var(--border)', background: 'rgba(6,182,212,0.04)',
                                                                color: 'var(--text-main)', fontSize: '0.8rem', cursor: 'pointer', textAlign: 'left',
                                                            }}>
                                                                <Stethoscope size={13} style={{ color: '#06b6d4', flexShrink: 0 }} />
                                                                <span style={{ fontWeight: 500 }}>Dr. {doc.name}</span>
                                                                <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>{doc.specialty || 'General'}</span>
                                                                <span style={{ fontSize: '0.65rem', color: '#06b6d4' }}>external</span>
                                                                <Plus size={12} style={{ marginLeft: 'auto', color: '#22c55e' }} />
                                                            </button>
                                                        ))}
                                                        {availableTebrazi.length === 0 && availableExt.length === 0 && (
                                                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                                                                {t('family.noAvailableDoctors', 'No more doctors to assign. Add one from My Care Team.')}
                                                            </div>
                                                        )}

                                                        <div style={{ borderTop: '1px dashed var(--border)', margin: '4px 0' }} />

                                                        {addingExternalFor !== member.id ? (
                                                            <button onClick={() => { setAddingExternalFor(member.id); setExtForm({ name: '', specialty: '' }); }} style={{
                                                                display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderRadius: 6,
                                                                border: '1px dashed var(--border)', background: 'none', color: 'var(--text-muted)',
                                                                fontSize: '0.8rem', cursor: 'pointer', textAlign: 'left',
                                                            }}>
                                                                <Plus size={13} style={{ flexShrink: 0 }} />
                                                                <span>{t('family.addNewDoctor', 'Add a new doctor (not on Tebrazi)')}</span>
                                                            </button>
                                                        ) : (
                                                            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                                                                <input placeholder={t('family.doctorName', 'Doctor name')} value={extForm.name}
                                                                    onChange={e => setExtForm(p => ({ ...p, name: e.target.value }))}
                                                                    style={{ ...inputStyle, flex: '1 1 120px', width: 'auto', padding: '5px 8px', fontSize: '0.78rem' }} autoFocus />
                                                                <input placeholder={t('family.specialty', 'Specialty')} value={extForm.specialty}
                                                                    onChange={e => setExtForm(p => ({ ...p, specialty: e.target.value }))}
                                                                    style={{ ...inputStyle, flex: '1 1 100px', width: 'auto', padding: '5px 8px', fontSize: '0.78rem' }} />
                                                                <button onClick={() => handleAddNewExternal(member.id)} disabled={!extForm.name.trim()} style={{
                                                                    padding: '5px 12px', borderRadius: 6, border: 'none',
                                                                    background: extForm.name.trim() ? 'var(--primary, #E0AA3E)' : 'var(--border)',
                                                                    color: extForm.name.trim() ? '#000' : 'var(--text-muted)',
                                                                    fontSize: '0.75rem', fontWeight: 600,
                                                                    cursor: extForm.name.trim() ? 'pointer' : 'default',
                                                                }}>{t('common.add', 'Add')}</button>
                                                                <button onClick={() => setAddingExternalFor(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}><X size={12} /></button>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })()}

                                            {assignedTebrazi.map(conn => (
                                                <div key={conn.id} style={{ fontSize: '0.82rem', color: 'var(--text-main)', padding: '3px 0', display: 'flex', alignItems: 'center', gap: 4 }}>
                                                    • Dr. {conn.physicianUser?.displayName}
                                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>({conn.physicianUser?.physicianProfile?.specialty || 'General'})</span>
                                                    <button onClick={() => handleUnassignDoctor(member.id, conn.physicianUserId)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}><X size={11} /></button>
                                                </div>
                                            ))}
                                            {assignedExternal.map(doc => (
                                                <div key={doc.id} style={{ fontSize: '0.82rem', color: 'var(--text-main)', padding: '3px 0', display: 'flex', alignItems: 'center', gap: 4 }}>
                                                    • Dr. {doc.name}
                                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>({doc.specialty || 'General'})</span>
                                                    <span style={{ fontSize: '0.65rem', color: '#06b6d4' }}>external</span>
                                                    <button onClick={() => handleRemoveExternal(doc.id)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}><X size={11} /></button>
                                                </div>
                                            ))}
                                            {assignedTebrazi.length === 0 && assignedExternal.length === 0 && (
                                                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{t('family.noDoctors', 'No doctors connected')}</div>
                                            )}
                                        </div>
                                    </div>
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
                onCancel={closeConfirm}
            />
        </div>
    );
};

export default FamilyHubPage;
