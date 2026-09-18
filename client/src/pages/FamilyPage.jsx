import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
    Users, Plus, Edit3, Trash2, Heart, X, Check,
    Baby, User, UserCircle, UserCheck,
    ChevronDown, ChevronUp, AlertTriangle, Pill,
    Stethoscope, FileText, Activity, Droplets,
    Save, Upload, Clock, FolderOpen
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none',
    boxSizing: 'border-box'
};

const RELATION_LABELS = {
    SELF: 'Self', SPOUSE: 'Spouse', CHILD: 'Child',
    PARENT: 'Parent', SIBLING: 'Sibling', OTHER: 'Other'
};

const RELATION_ICONS = {
    SELF: User, SPOUSE: Heart, CHILD: Baby,
    PARENT: UserCircle, SIBLING: Users, OTHER: UserCheck
};

const RELATION_COLORS = {
    SELF: '#E0AA3E', SPOUSE: '#ec4899', CHILD: '#22c55e',
    PARENT: '#3b82f6', SIBLING: '#a855f7', OTHER: '#64748b'
};

const FamilyPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [members, setMembers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showAdd, setShowAdd] = useState(false);
    const [error, setError] = useState('');
    const [expandedMember, setExpandedMember] = useState(null);
    const [form, setForm] = useState({
        name: '', dateOfBirth: '', gender: '', relation: 'CHILD', bloodType: ''
    });

    // PD4: Per-member doctor connections
    const [myDoctors, setMyDoctors] = useState([]);  // parent-level accepted Tebrazi connections
    const [myExternalDoctors, setMyExternalDoctors] = useState([]);  // global external doctors (from My Doctors page)
    const [subDoctorMap, setSubDoctorMap] = useState({});  // { subprofileId: [connections] }
    const [extDoctorMap, setExtDoctorMap] = useState({});  // { subprofileId: [external doctors] }
    const [addingDoctor, setAddingDoctor] = useState(null);  // subprofileId being assigned to
    const [addingExternal, setAddingExternal] = useState(null);  // shows inline form for new external doctor
    const [extForm, setExtForm] = useState({ name: '', specialty: '' });
    // PD5: Consolidated medications state
    const [showConsolidated, setShowConsolidated] = useState(false);
    // Inline confirm remove
    const [confirmRemoveMemberId, setConfirmRemoveMemberId] = useState(null);
    // F1: Inline edit
    const [editingMemberId, setEditingMemberId] = useState(null);
    const [editForm, setEditForm] = useState({});
    // F2: Inline health data add
    const [addingHealth, setAddingHealth] = useState(null); // { memberId, type: 'allergy'|'condition'|'medication' }
    const [healthForm, setHealthForm] = useState({});

    const fetchFamily = useCallback(async () => {
        try {
            const res = await api.get('/patients/family');
            setMembers(res.data);
        } catch {
            setError('Failed to load family');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchFamily(); }, [fetchFamily]);

    // PD4: Fetch Tebrazi connections — split into parent-level vs subprofile-level
    const refreshDoctorConnections = useCallback(async () => {
        try {
            const res = await api.get('/connections?status=ACCEPTED');
            const all = res.data || [];
            setMyDoctors(all.filter(c => !c.subprofileId));
            const map = {};
            all.filter(c => c.subprofileId).forEach(c => {
                if (!map[c.subprofileId]) map[c.subprofileId] = [];
                map[c.subprofileId].push(c);
            });
            setSubDoctorMap(map);
        } catch { }
    }, []);

    // Fetch ALL external doctors — split into global (no subprofileId) vs assigned
    const refreshExternalDoctors = useCallback(async () => {
        try {
            const res = await api.get('/patients/external-doctors');
            const all = res.data || [];
            setMyExternalDoctors(all.filter(d => !d.subprofileId));  // global ones from My Doctors page
            const map = {};
            all.filter(d => d.subprofileId).forEach(d => {
                if (!map[d.subprofileId]) map[d.subprofileId] = [];
                map[d.subprofileId].push(d);
            });
            setExtDoctorMap(map);
        } catch { }
    }, []);

    useEffect(() => { refreshDoctorConnections(); refreshExternalDoctors(); }, [refreshDoctorConnections, refreshExternalDoctors, members]);

    // Assign a Tebrazi doctor to a subprofile
    const handleAssignDoctor = async (subprofileId, physicianUserId) => {
        try {
            await api.post('/connections/assign-subprofile', { physicianUserId, subprofileId });
            setAddingDoctor(null);
            refreshDoctorConnections();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to assign doctor');
        }
    };

    const handleUnassignDoctor = async (subprofileId, physicianUserId) => {
        try {
            await api.delete(`/connections/unassign-subprofile/${subprofileId}/${physicianUserId}`);
            refreshDoctorConnections();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to unassign doctor');
        }
    };

    // Assign an external doctor (from My Doctors) to a subprofile — creates a copy with subprofileId
    const handleAssignExternal = async (subprofileId, extDoc) => {
        try {
            await api.post('/patients/external-doctors', {
                name: extDoc.name,
                specialty: extDoc.specialty,
                clinicName: extDoc.clinicName,
                phone: extDoc.phone,
                email: extDoc.email,
                subprofileId
            });
            setAddingDoctor(null);
            refreshExternalDoctors();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to assign doctor');
        }
    };

    // Add a brand-new external doctor and assign to subprofile
    const handleAddNewExternal = async (subprofileId) => {
        if (!extForm.name?.trim()) return;
        try {
            await api.post('/patients/external-doctors', {
                name: extForm.name.trim(),
                specialty: extForm.specialty?.trim() || null,
                subprofileId
            });
            setAddingExternal(null);
            setAddingDoctor(null);
            setExtForm({ name: '', specialty: '' });
            refreshExternalDoctors();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to add doctor');
        }
    };

    const handleRemoveExternal = async (id) => {
        try {
            await api.delete(`/patients/external-doctors/${id}`);
            refreshExternalDoctors();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to remove doctor');
        }
    };

    const handleAdd = async () => {
        if (!form.name || !form.relation) {
            setError('Name and relation are required');
            return;
        }
        try {
            await api.post('/patients/family', form);
            setShowAdd(false);
            setForm({ name: '', dateOfBirth: '', gender: '', relation: 'CHILD', bloodType: '' });
            fetchFamily();
        } catch (err) {
            const detail = err.response?.data?.detail || '';
            setError(err.response?.data?.error || 'Failed to add family member' + (detail ? `: ${detail}` : ''));
        }
    };

    const handleRemove = async (id, name) => {
        if (confirmRemoveMemberId !== id) { setConfirmRemoveMemberId(id); return; }
        setConfirmRemoveMemberId(null);
        try {
            await api.delete(`/patients/family/${id}`);
            fetchFamily();
        } catch {
            setError('Failed to remove member');
        }
    };

    // F1: Save inline edit
    const handleEditSave = async (id) => {
        try {
            await api.put(`/patients/family/${id}`, editForm);
            setEditingMemberId(null);
            fetchFamily();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to update member');
        }
    };

    // F2: Add health data inline
    const handleAddHealth = async (memberId, type) => {
        try {
            if (type === 'allergy') {
                if (!healthForm.allergen) return;
                await api.post(`/patients/allergies?subprofileId=${memberId}`, {
                    allergen: healthForm.allergen,
                    severity: healthForm.severity || null,
                    subprofileId: memberId
                });
            } else if (type === 'condition') {
                if (!healthForm.condition) return;
                await api.post(`/patients/conditions?subprofileId=${memberId}`, {
                    condition: healthForm.condition,
                    subprofileId: memberId
                });
            } else if (type === 'medication') {
                if (!healthForm.drugName) return;
                await api.post(`/patients/medications?subprofileId=${memberId}`, {
                    drugName: healthForm.drugName,
                    dosage: healthForm.dosage || null,
                    frequency: healthForm.frequency || null,
                    subprofileId: memberId
                });
            }
            setAddingHealth(null);
            setHealthForm({});
            fetchFamily();
        } catch (err) {
            setError(err.response?.data?.error || `Failed to add ${type}`);
        }
    };

    // F2: Remove health data
    const handleRemoveHealth = async (type, itemId) => {
        try {
            await api.delete(`/patients/${type}/${itemId}`);
            fetchFamily();
        } catch {
            setError(`Failed to remove ${type.slice(0, -1)}`);
        }
    };

    if (loading) return <LoadingSpinner message="Loading family..." />;

    return (
        <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <Users size={28} style={{ color: '#E0AA3E' }} />
                        {t('family.title', 'Family Health Hub')}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        {t('family.subtitle', 'Manage health profiles for your entire family')}
                    </p>
                </div>
                <button onClick={() => setShowAdd(!showAdd)} style={{
                    display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px',
                    borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000',
                    fontSize: '0.9rem', fontWeight: '600', cursor: 'pointer'
                }}>
                    <Plus size={18} /> {t('family.addMember', 'Add Member')}
                </button>
            </div>

            {/* PD1: Family Overview Stats */}
            {members.length > 0 && (
                <div style={{
                    display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                    gap: '12px', marginBottom: '20px'
                }}>
                    {[
                        { label: 'Members', value: members.length, icon: Users, color: '#E0AA3E' },
                        { label: 'Allergies', value: members.reduce((a, m) => a + (m.allergies?.length || 0), 0), icon: AlertTriangle, color: '#ef4444' },
                        { label: 'Conditions', value: members.reduce((a, m) => a + (m.conditions?.length || 0), 0), icon: Heart, color: '#f59e0b' },
                        { label: 'Medications', value: members.reduce((a, m) => a + (m.medications?.length || 0), 0), icon: Pill, color: '#22c55e' },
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

            {/* PD5: Consolidated Family Medications */}
            {members.length > 0 && (() => {
                const allMeds = members.flatMap(m =>
                    (m.medications || []).map(med => ({ ...med, memberName: m.name, memberRelation: m.relation }))
                );
                if (allMeds.length === 0) return null;
                return (
                    <div style={{
                        backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                        border: '1px solid var(--border)', padding: '16px 20px', marginBottom: '20px'
                    }}>
                        <div
                            onClick={() => setShowConsolidated(!showConsolidated)}
                            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
                        >
                            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Pill size={18} color="#22c55e" /> All Family Medications
                                <span style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: '10px', backgroundColor: 'rgba(34,197,94,0.1)', color: '#22c55e', fontWeight: '700' }}>
                                    {allMeds.length}
                                </span>
                            </h3>
                            {showConsolidated ? <ChevronUp size={16} color="var(--text-muted)" /> : <ChevronDown size={16} color="var(--text-muted)" />}
                        </div>
                        {showConsolidated && (
                            <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                {allMeds.map((med, i) => {
                                    const mColor = RELATION_COLORS[med.memberRelation] || '#64748b';
                                    return (
                                        <div key={i} style={{
                                            display: 'flex', alignItems: 'center', gap: '10px',
                                            padding: '8px 12px', borderRadius: '8px',
                                            backgroundColor: 'var(--bg-page)', border: '1px solid var(--border)'
                                        }}>
                                            <Pill size={14} color="#22c55e" style={{ flexShrink: 0 }} />
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)' }}>{med.drugName}</div>
                                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                                    {[med.dosage, med.frequency].filter(Boolean).join(' • ') || 'As prescribed'}
                                                </div>
                                            </div>
                                            <span style={{
                                                fontSize: '0.68rem', padding: '2px 8px', borderRadius: '10px',
                                                backgroundColor: `${mColor}12`, color: mColor, fontWeight: '600'
                                            }}>{med.memberName}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                );
            })()}

            {error && (
                <div style={{
                    padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                    color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem'
                }}>{error}<button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button></div>
            )}

            {/* Add Form */}
            {showAdd && (
                <div style={{
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)', padding: '24px', marginBottom: '20px'
                }}>
                    <h3 style={{ margin: '0 0 16px 0', fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                        {t('family.newMember', 'New Family Member')}
                    </h3>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Name *</label>
                            <input value={form.name} onChange={(e) => setForm(p => ({ ...p, name: e.target.value }))} style={inputStyle} placeholder="Full name" />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Relation *</label>
                            <select value={form.relation} onChange={(e) => setForm(p => ({ ...p, relation: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                {Object.entries(RELATION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Date of Birth</label>
                            <input type="date" value={form.dateOfBirth} onChange={(e) => setForm(p => ({ ...p, dateOfBirth: e.target.value }))} style={inputStyle} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Gender</label>
                            <select value={form.gender} onChange={(e) => setForm(p => ({ ...p, gender: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                <option value="">—</option><option value="MALE">Male</option><option value="FEMALE">Female</option>
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Blood Type</label>
                            <select value={form.bloodType} onChange={(e) => setForm(p => ({ ...p, bloodType: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                <option value="">—</option>
                                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(b => <option key={b} value={b}>{b}</option>)}
                            </select>
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                        <button onClick={() => setShowAdd(false)} style={{
                            padding: '10px 20px', borderRadius: '8px', border: '1px solid var(--border)',
                            background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer'
                        }}>Cancel</button>
                        <button onClick={handleAdd} style={{
                            padding: '10px 20px', borderRadius: '8px', border: 'none',
                            backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', gap: '6px'
                        }}><Check size={16} /> Add Member</button>
                    </div>
                </div>
            )}

            {/* Empty State */}
            {members.length === 0 && !showAdd && (
                <div style={{
                    textAlign: 'center', padding: '4rem 2rem',
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)'
                }}>
                    <Users size={48} color="var(--text-dim)" style={{ marginBottom: '16px' }} />
                    <h3 style={{ color: 'var(--text-primary)', margin: '0 0 8px 0' }}>
                        {t('family.noMembers', 'No family members yet')}
                    </h3>
                    <p style={{ color: 'var(--text-muted)', margin: '0 0 24px 0' }}>
                        {t('family.addFirst', 'Add family members to track their health records')}
                    </p>
                </div>
            )}

            {/* Family Member Cards — Expandable Hub */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {members.map(member => {
                    const Icon = RELATION_ICONS[member.relation] || User;
                    const color = RELATION_COLORS[member.relation] || '#64748b';
                    const isExpanded = expandedMember === member.id;
                    const age = member.dateOfBirth ? Math.floor((Date.now() - new Date(member.dateOfBirth)) / 31557600000) : null;

                    return (
                        <div key={member.id} style={{
                            backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                            border: `1px solid ${isExpanded ? color + '44' : 'var(--border)'}`,
                            overflow: 'hidden', transition: 'border-color 150ms ease'
                        }}>
                            {/* Card Header — always visible */}
                            <div
                                onClick={() => setExpandedMember(isExpanded ? null : member.id)}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: '12px',
                                    padding: '16px 20px', cursor: 'pointer'
                                }}
                            >
                                <div style={{
                                    width: '44px', height: '44px', borderRadius: '12px',
                                    background: `linear-gradient(135deg, ${color}20, ${color}08)`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                }}>
                                    <Icon size={22} color={color} />
                                </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    {editingMemberId === member.id ? (
                                        /* F1: Edit mode */
                                        <div onClick={e => e.stopPropagation()} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                                            <input value={editForm.name || ''} onChange={e => setEditForm(p => ({ ...p, name: e.target.value }))} style={{ ...inputStyle, width: 140, padding: '6px 10px', fontSize: '0.85rem' }} placeholder="Name" />
                                            <input type="date" value={editForm.dateOfBirth || ''} onChange={e => setEditForm(p => ({ ...p, dateOfBirth: e.target.value }))} style={{ ...inputStyle, width: 130, padding: '6px 10px', fontSize: '0.82rem' }} />
                                            <select value={editForm.gender || ''} onChange={e => setEditForm(p => ({ ...p, gender: e.target.value }))} style={{ ...inputStyle, width: 90, padding: '6px 8px', fontSize: '0.82rem', appearance: 'auto' }}>
                                                <option value="">—</option><option value="MALE">Male</option><option value="FEMALE">Female</option>
                                            </select>
                                            <select value={editForm.bloodType || ''} onChange={e => setEditForm(p => ({ ...p, bloodType: e.target.value }))} style={{ ...inputStyle, width: 70, padding: '6px 8px', fontSize: '0.82rem', appearance: 'auto' }}>
                                                <option value="">—</option>
                                                {['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(b => <option key={b} value={b}>{b}</option>)}
                                            </select>
                                            <button onClick={() => handleEditSave(member.id)} style={{ padding: '5px 12px', borderRadius: 6, border: 'none', background: '#22c55e', color: '#fff', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}><Save size={12} /> Save</button>
                                            <button onClick={() => setEditingMemberId(null)} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.72rem', cursor: 'pointer' }}>Cancel</button>
                                        </div>
                                    ) : (
                                        <>
                                            <div style={{ fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                                {member.name}
                                            </div>
                                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', gap: '10px', marginTop: '2px' }}>
                                                <span style={{ color, fontWeight: '500' }}>{RELATION_LABELS[member.relation]}</span>
                                                {age !== null && <span>Age {age}</span>}
                                                {member.gender && <span>{member.gender}</span>}
                                                {member.bloodType && <span><Droplets size={11} style={{ verticalAlign: 'middle' }} /> {member.bloodType}</span>}
                                            </div>
                                        </>
                                    )}
                                </div>

                                {/* Health Badges */}
                                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                                    {member.allergies?.length > 0 && (
                                        <span style={{ fontSize: '0.7rem', padding: '3px 8px', borderRadius: '12px', backgroundColor: 'rgba(239,68,68,0.1)', color: '#ef4444' }}>
                                            {member.allergies.length} allerg{member.allergies.length === 1 ? 'y' : 'ies'}
                                        </span>
                                    )}
                                    {member.medications?.length > 0 && (
                                        <span style={{ fontSize: '0.7rem', padding: '3px 8px', borderRadius: '12px', backgroundColor: 'rgba(34,197,94,0.1)', color: '#22c55e' }}>
                                            {member.medications.length} med{member.medications.length === 1 ? '' : 's'}
                                        </span>
                                    )}
                                    {member._count?.visits > 0 && (
                                        <span style={{ fontSize: '0.7rem', padding: '3px 8px', borderRadius: '12px', backgroundColor: 'rgba(59,130,246,0.1)', color: '#3b82f6' }}>
                                            {member._count.visits} visit{member._count.visits === 1 ? '' : 's'}
                                        </span>
                                    )}
                                </div>

                                {/* F1: Edit button */}
                                {editingMemberId !== member.id && (
                                    <button onClick={(e) => { e.stopPropagation(); setEditingMemberId(member.id); setEditForm({ name: member.name, dateOfBirth: member.dateOfBirth ? new Date(member.dateOfBirth).toISOString().split('T')[0] : '', gender: member.gender || '', bloodType: member.bloodType || '', relation: member.relation }); }} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '4px', flexShrink: 0 }} title="Edit"><Edit3 size={14} /></button>
                                )}

                                {isExpanded ? <ChevronUp size={18} color="var(--text-muted)" /> : <ChevronDown size={18} color="var(--text-muted)" />}

                                {member.relation !== 'SELF' && (
                                    confirmRemoveMemberId === member.id ? (
                                        <div style={{ display: 'flex', gap: 4 }} onClick={e => e.stopPropagation()}>
                                            <button onClick={(e) => { e.stopPropagation(); handleRemove(member.id, member.name); }} style={{ padding: '3px 10px', borderRadius: 6, border: 'none', background: '#ef4444', color: '#fff', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer' }}>Remove</button>
                                            <button onClick={(e) => { e.stopPropagation(); setConfirmRemoveMemberId(null); }} style={{ padding: '3px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.7rem', cursor: 'pointer' }}>Cancel</button>
                                        </div>
                                    ) : (
                                        <button onClick={(e) => { e.stopPropagation(); handleRemove(member.id, member.name); }} style={{
                                            background: 'none', border: 'none', color: 'var(--text-dim)',
                                            cursor: 'pointer', padding: '4px', flexShrink: 0
                                        }} title="Remove"><Trash2 size={14} /></button>
                                    )
                                )}
                            </div>

                            {/* PD2: Expanded Detail Panel */}
                            {isExpanded && (
                                <div style={{
                                    padding: '0 20px 20px',
                                    borderTop: '1px solid var(--border)',
                                }}>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginTop: '16px' }}>
                                        {/* Allergies with F2 add/remove */}
                                        <div>
                                            <h4 style={{ margin: '0 0 8px', fontSize: '0.82rem', fontWeight: '600', color: '#ef4444', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <AlertTriangle size={14} /> Allergies
                                                <button onClick={() => { setAddingHealth({ memberId: member.id, type: 'allergy' }); setHealthForm({}); }} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 0 }}><Plus size={14} /></button>
                                            </h4>
                                            {addingHealth?.memberId === member.id && addingHealth?.type === 'allergy' && (
                                                <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                                                    <input value={healthForm.allergen || ''} onChange={e => setHealthForm(p => ({ ...p, allergen: e.target.value }))} onKeyDown={e => e.key === 'Enter' && handleAddHealth(member.id, 'allergy')} style={{ ...inputStyle, padding: '5px 8px', fontSize: '0.8rem', flex: 1 }} placeholder="Allergen name" autoFocus />
                                                    <select value={healthForm.severity || ''} onChange={e => setHealthForm(p => ({ ...p, severity: e.target.value }))} style={{ ...inputStyle, width: 80, padding: '5px 6px', fontSize: '0.78rem', appearance: 'auto' }}>
                                                        <option value="">—</option><option value="MILD">Mild</option><option value="MODERATE">Moderate</option><option value="SEVERE">Severe</option>
                                                    </select>
                                                    <button onClick={() => handleAddHealth(member.id, 'allergy')} style={{ padding: '4px 8px', borderRadius: 5, border: 'none', background: '#ef4444', color: '#fff', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer' }}>Add</button>
                                                    <button onClick={() => setAddingHealth(null)} style={{ padding: '4px 6px', borderRadius: 5, border: '1px solid var(--border)', background: 'none', color: 'var(--text-dim)', fontSize: '0.7rem', cursor: 'pointer' }}>✕</button>
                                                </div>
                                            )}
                                            {(member.allergies || []).length > 0 ? member.allergies.map(a => (
                                                <div key={a.id} style={{ fontSize: '0.82rem', color: 'var(--text-primary)', padding: '3px 0', display: 'flex', alignItems: 'center', gap: 4 }}>
                                                    • {a.allergen} {a.severity && <span style={{ color: a.severity === 'SEVERE' ? '#ef4444' : 'var(--text-muted)', fontSize: '0.72rem' }}>({a.severity})</span>}
                                                    <button onClick={() => handleRemoveHealth('allergies', a.id)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 0, opacity: 0.5 }}><X size={11} /></button>
                                                </div>
                                            )) : <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>No allergies recorded</div>}
                                        </div>

                                        {/* Conditions with F2 add/remove */}
                                        <div>
                                            <h4 style={{ margin: '0 0 8px', fontSize: '0.82rem', fontWeight: '600', color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <Heart size={14} /> Conditions
                                                <button onClick={() => { setAddingHealth({ memberId: member.id, type: 'condition' }); setHealthForm({}); }} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#f59e0b', cursor: 'pointer', padding: 0 }}><Plus size={14} /></button>
                                            </h4>
                                            {addingHealth?.memberId === member.id && addingHealth?.type === 'condition' && (
                                                <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                                                    <input value={healthForm.condition || ''} onChange={e => setHealthForm(p => ({ ...p, condition: e.target.value }))} onKeyDown={e => e.key === 'Enter' && handleAddHealth(member.id, 'condition')} style={{ ...inputStyle, padding: '5px 8px', fontSize: '0.8rem', flex: 1 }} placeholder="Condition name" autoFocus />
                                                    <button onClick={() => handleAddHealth(member.id, 'condition')} style={{ padding: '4px 8px', borderRadius: 5, border: 'none', background: '#f59e0b', color: '#000', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer' }}>Add</button>
                                                    <button onClick={() => setAddingHealth(null)} style={{ padding: '4px 6px', borderRadius: 5, border: '1px solid var(--border)', background: 'none', color: 'var(--text-dim)', fontSize: '0.7rem', cursor: 'pointer' }}>✕</button>
                                                </div>
                                            )}
                                            {(member.conditions || []).length > 0 ? member.conditions.map(c => (
                                                <div key={c.id} style={{ fontSize: '0.82rem', color: 'var(--text-primary)', padding: '3px 0', display: 'flex', alignItems: 'center', gap: 4 }}>
                                                    • {c.condition} {c.diagnosedDate && <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>({new Date(c.diagnosedDate).getFullYear()})</span>}
                                                    <button onClick={() => handleRemoveHealth('conditions', c.id)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 0, opacity: 0.5 }}><X size={11} /></button>
                                                </div>
                                            )) : <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>No conditions recorded</div>}
                                        </div>

                                        {/* Medications with F2 add/remove */}
                                        <div>
                                            <h4 style={{ margin: '0 0 8px', fontSize: '0.82rem', fontWeight: '600', color: '#22c55e', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <Pill size={14} /> Medications
                                                <button onClick={() => { setAddingHealth({ memberId: member.id, type: 'medication' }); setHealthForm({}); }} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#22c55e', cursor: 'pointer', padding: 0 }}><Plus size={14} /></button>
                                            </h4>
                                            {addingHealth?.memberId === member.id && addingHealth?.type === 'medication' && (
                                                <div style={{ display: 'flex', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
                                                    <input value={healthForm.drugName || ''} onChange={e => setHealthForm(p => ({ ...p, drugName: e.target.value }))} onKeyDown={e => e.key === 'Enter' && handleAddHealth(member.id, 'medication')} style={{ ...inputStyle, padding: '5px 8px', fontSize: '0.8rem', flex: 1, minWidth: 100 }} placeholder="Drug name" autoFocus />
                                                    <input value={healthForm.dosage || ''} onChange={e => setHealthForm(p => ({ ...p, dosage: e.target.value }))} style={{ ...inputStyle, padding: '5px 8px', fontSize: '0.8rem', width: 80 }} placeholder="Dosage" />
                                                    <input value={healthForm.frequency || ''} onChange={e => setHealthForm(p => ({ ...p, frequency: e.target.value }))} style={{ ...inputStyle, padding: '5px 8px', fontSize: '0.8rem', width: 90 }} placeholder="Frequency" />
                                                    <button onClick={() => handleAddHealth(member.id, 'medication')} style={{ padding: '4px 8px', borderRadius: 5, border: 'none', background: '#22c55e', color: '#fff', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer' }}>Add</button>
                                                    <button onClick={() => setAddingHealth(null)} style={{ padding: '4px 6px', borderRadius: 5, border: '1px solid var(--border)', background: 'none', color: 'var(--text-dim)', fontSize: '0.7rem', cursor: 'pointer' }}>✕</button>
                                                </div>
                                            )}
                                            {(member.medications || []).length > 0 ? member.medications.map(m => (
                                                <div key={m.id} style={{ fontSize: '0.82rem', color: 'var(--text-primary)', padding: '3px 0', display: 'flex', alignItems: 'center', gap: 4 }}>
                                                    • {m.drugName} {m.dosage && <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>{m.dosage}</span>}
                                                    <button onClick={() => handleRemoveHealth('medications', m.id)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 0, opacity: 0.5 }}><X size={11} /></button>
                                                </div>
                                            )) : <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>No medications</div>}
                                        </div>

                                        {/* F3: Quick Actions — fixed deep links */}
                                        <div>
                                            <h4 style={{ margin: '0 0 8px', fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <Activity size={14} /> Quick Actions
                                            </h4>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                                {member._count?.visits > 0 && (
                                                    <button onClick={() => navigate(`/visit-inbox?member=${encodeURIComponent(member.name)}`)} style={{
                                                        display: 'flex', alignItems: 'center', gap: '6px',
                                                        padding: '6px 12px', borderRadius: '6px',
                                                        border: '1px solid var(--border)', background: 'none',
                                                        color: 'var(--text-primary)', fontSize: '0.78rem',
                                                        cursor: 'pointer', fontWeight: '500', textAlign: 'left'
                                                    }}>
                                                        <FileText size={13} style={{ color: '#3b82f6' }} />
                                                        View {member._count.visits} Visit{member._count.visits > 1 ? 's' : ''}
                                                    </button>
                                                )}
                                                <button onClick={() => navigate(`/health-timeline?member=${encodeURIComponent(member.name)}`)} style={{
                                                    display: 'flex', alignItems: 'center', gap: '6px',
                                                    padding: '6px 12px', borderRadius: '6px',
                                                    border: '1px solid var(--border)', background: 'none',
                                                    color: 'var(--text-primary)', fontSize: '0.78rem',
                                                    cursor: 'pointer', fontWeight: '500', textAlign: 'left'
                                                }}>
                                                    <Clock size={13} style={{ color: '#a855f7' }} />
                                                    View Timeline
                                                </button>
                                                <button onClick={() => navigate('/health-vault')} style={{
                                                    display: 'flex', alignItems: 'center', gap: '6px',
                                                    padding: '6px 12px', borderRadius: '6px',
                                                    border: '1px solid var(--border)', background: 'none',
                                                    color: 'var(--text-primary)', fontSize: '0.78rem',
                                                    cursor: 'pointer', fontWeight: '500', textAlign: 'left'
                                                }}>
                                                    <FolderOpen size={13} style={{ color: '#06b6d4' }} />
                                                    Health Vault
                                                </button>
                                                <button onClick={() => navigate('/my-doctors')} style={{
                                                    display: 'flex', alignItems: 'center', gap: '6px',
                                                    padding: '6px 12px', borderRadius: '6px',
                                                    border: '1px solid var(--border)', background: 'none',
                                                    color: 'var(--text-primary)', fontSize: '0.78rem',
                                                    cursor: 'pointer', fontWeight: '500', textAlign: 'left'
                                                }}>
                                                    <Stethoscope size={13} style={{ color: '#E0AA3E' }} />
                                                    My Doctors
                                                </button>
                                            </div>
                                        </div>

                                        {/* PD4: Connected Doctors — unified Tebrazi + External */}
                                        <div style={{ gridColumn: '1 / -1' }}>
                                            <h4 style={{ margin: '0 0 8px', fontSize: '0.82rem', fontWeight: '600', color: '#E0AA3E', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <Stethoscope size={14} /> Connected Doctors
                                                <button onClick={() => setAddingDoctor(addingDoctor === member.id ? null : member.id)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#E0AA3E', cursor: 'pointer', padding: 0 }} title="Assign a doctor"><Plus size={14} /></button>
                                            </h4>

                                            {/* Unified dropdown — ALL my doctors */}
                                            {addingDoctor === member.id && (() => {
                                                const assignedTebraziIds = (subDoctorMap[member.id] || []).map(c => c.physicianUserId);
                                                const availableTebrazi = myDoctors.filter(d => !assignedTebraziIds.includes(d.physicianUserId));
                                                const assignedExtNames = (extDoctorMap[member.id] || []).map(d => d.name.toLowerCase());
                                                const availableExt = myExternalDoctors.filter(d => !assignedExtNames.includes(d.name.toLowerCase()));
                                                const hasAny = availableTebrazi.length > 0 || availableExt.length > 0;

                                                return (
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '8px' }}>
                                                        {/* Tebrazi doctors */}
                                                        {availableTebrazi.map(doc => (
                                                            <button key={doc.id} onClick={() => handleAssignDoctor(member.id, doc.physicianUserId)} style={{
                                                                display: 'flex', alignItems: 'center', gap: '8px',
                                                                padding: '6px 10px', borderRadius: '6px',
                                                                border: '1px solid var(--border)', background: 'rgba(224,170,62,0.04)',
                                                                color: 'var(--text-primary)', fontSize: '0.8rem',
                                                                cursor: 'pointer', textAlign: 'left'
                                                            }}>
                                                                <Stethoscope size={13} style={{ color: '#E0AA3E', flexShrink: 0 }} />
                                                                <span style={{ fontWeight: 500 }}>Dr. {doc.physicianUser?.displayName}</span>
                                                                <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                                                                    {doc.physicianUser?.physicianProfile?.specialty}
                                                                </span>
                                                                <Plus size={12} style={{ marginLeft: 'auto', color: '#22c55e' }} />
                                                            </button>
                                                        ))}
                                                        {/* External doctors (from My Doctors page) */}
                                                        {availableExt.map(doc => (
                                                            <button key={doc.id} onClick={() => handleAssignExternal(member.id, doc)} style={{
                                                                display: 'flex', alignItems: 'center', gap: '8px',
                                                                padding: '6px 10px', borderRadius: '6px',
                                                                border: '1px solid var(--border)', background: 'rgba(6,182,212,0.04)',
                                                                color: 'var(--text-primary)', fontSize: '0.8rem',
                                                                cursor: 'pointer', textAlign: 'left'
                                                            }}>
                                                                <Stethoscope size={13} style={{ color: '#06b6d4', flexShrink: 0 }} />
                                                                <span style={{ fontWeight: 500 }}>Dr. {doc.name}</span>
                                                                <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                                                                    {doc.specialty || 'General'}
                                                                </span>
                                                                <span style={{ fontSize: '0.65rem', color: '#06b6d4', marginLeft: 2 }}>external</span>
                                                                <Plus size={12} style={{ marginLeft: 'auto', color: '#22c55e' }} />
                                                            </button>
                                                        ))}
                                                        {!hasAny && (
                                                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                                                                All your doctors are already assigned.
                                                            </div>
                                                        )}

                                                        {/* Divider */}
                                                        <div style={{ borderTop: '1px dashed var(--border)', margin: '4px 0' }} />

                                                        {/* Add NEW external doctor inline */}
                                                        {addingExternal !== member.id ? (
                                                            <button onClick={() => { setAddingExternal(member.id); setExtForm({ name: '', specialty: '' }); }} style={{
                                                                display: 'flex', alignItems: 'center', gap: '8px',
                                                                padding: '6px 10px', borderRadius: '6px',
                                                                border: '1px dashed var(--border)', background: 'none',
                                                                color: 'var(--text-muted)', fontSize: '0.8rem',
                                                                cursor: 'pointer', textAlign: 'left'
                                                            }}>
                                                                <Plus size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                                                                <span>Add a new doctor (not on Tebrazi)</span>
                                                            </button>
                                                        ) : (
                                                            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                                                                <input placeholder="Doctor name" value={extForm.name} onChange={e => setExtForm({ ...extForm, name: e.target.value })} style={{
                                                                    flex: 1, minWidth: '120px', padding: '5px 8px', borderRadius: '6px', border: '1px solid var(--border)',
                                                                    background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.78rem', outline: 'none'
                                                                }} autoFocus />
                                                                <input placeholder="Specialty" value={extForm.specialty} onChange={e => setExtForm({ ...extForm, specialty: e.target.value })} style={{
                                                                    flex: 1, minWidth: '100px', padding: '5px 8px', borderRadius: '6px', border: '1px solid var(--border)',
                                                                    background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.78rem', outline: 'none'
                                                                }} />
                                                                <button onClick={() => handleAddNewExternal(member.id)} disabled={!extForm.name?.trim()} style={{
                                                                    padding: '5px 10px', borderRadius: '6px', border: 'none',
                                                                    background: extForm.name?.trim() ? '#E0AA3E' : 'var(--border)',
                                                                    color: extForm.name?.trim() ? '#000' : 'var(--text-dim)',
                                                                    fontSize: '0.75rem', fontWeight: 600,
                                                                    cursor: extForm.name?.trim() ? 'pointer' : 'default'
                                                                }}>Add</button>
                                                                <button onClick={() => setAddingExternal(null)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 0 }}><X size={12} /></button>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })()}

                                            {/* Assigned Tebrazi doctors */}
                                            {(subDoctorMap[member.id] || []).map(conn => (
                                                <div key={conn.id} style={{ fontSize: '0.82rem', color: 'var(--text-primary)', padding: '3px 0', display: 'flex', alignItems: 'center', gap: 4 }}>
                                                    • Dr. {conn.physicianUser?.displayName} <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>({conn.physicianUser?.physicianProfile?.specialty})</span>
                                                    <button onClick={() => handleUnassignDoctor(member.id, conn.physicianUserId)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 0, opacity: 0.5 }}><X size={11} /></button>
                                                </div>
                                            ))}

                                            {/* Assigned External doctors */}
                                            {(extDoctorMap[member.id] || []).map(doc => (
                                                <div key={doc.id} style={{ fontSize: '0.82rem', color: 'var(--text-primary)', padding: '3px 0', display: 'flex', alignItems: 'center', gap: 4 }}>
                                                    • Dr. {doc.name} <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>({doc.specialty || 'General'})</span>
                                                    <span style={{ fontSize: '0.65rem', color: '#06b6d4', marginLeft: 2 }}>external</span>
                                                    <button onClick={() => handleRemoveExternal(doc.id)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 0, opacity: 0.5 }}><X size={11} /></button>
                                                </div>
                                            ))}

                                            {(subDoctorMap[member.id] || []).length === 0 && (extDoctorMap[member.id] || []).length === 0 && (
                                                <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>No doctors connected</div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default FamilyPage;
