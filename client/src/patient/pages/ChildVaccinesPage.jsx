import React, { useState, useEffect, useCallback } from 'react';
import {
    Plus, Check, Baby, Syringe, TrendingUp,
    Edit3, Sparkles, Trash2
} from 'lucide-react';
import patientApi from '../patientApi';
import LoadingSpinner from '../../components/LoadingSpinner';
import CalendarPicker from '../../components/CalendarPicker';
import toast from '../../utils/toast';
import {
    ageLabel, addMonths, encodeMeta, buildMilestones, suggestedItems,
} from '../babyVaccines';

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box'
};

/**
 * Child Vaccines — vaccination cards and growth logs for any baby or child.
 * Profiles are the caller's own baby_profiles rows (served by the womens-health API).
 */
const ChildVaccinesPage = () => {
    // Child profiles
    const [babies, setBabies] = useState([]);
    const [showBabyForm, setShowBabyForm] = useState(false);
    const [babyForm, setBabyForm] = useState({ name: '', dateOfBirth: '', gender: '', birthWeight: '', birthHeight: '' });

    // Vaccination
    const [showVaxForm, setShowVaxForm] = useState(null);
    const [vaxForm, setVaxForm] = useState({ vaccineName: '', doseNumber: 1, months: '' });
    const [vaxOpen, setVaxOpen] = useState({}); // `${babyId}:${age}` -> true/false; unset = open only for the current milestone
    const [vaxFieldValues, setVaxFieldValues] = useState({}); // record id -> { givenDate, facility }
    const [editVax, setEditVax] = useState(null); // { id, vaccineName, givenDate, facility, isGiven }
    const [inlineVax, setInlineVax] = useState({ key: null, name: '' }); // key = `${babyId}:${age}`

    // Baby growth logging
    const [showGrowthForm, setShowGrowthForm] = useState(null);
    const [growthForm, setGrowthForm] = useState({ date: new Date().toISOString().split('T')[0], weight: '', height: '', headCircumference: '' });
    const [confirmDeleteBaby, setConfirmDeleteBaby] = useState(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const fetchAll = useCallback(async () => {
        try {
            const res = await patientApi.get('/womens-health/babies');
            setBabies(res.data || []);
        } catch { setError('Failed to load'); }
        finally { setLoading(false); }
    }, []);

    useEffect(() => { fetchAll(); }, [fetchAll]);

    // ── Baby handlers ──────────────────
    const handleCreateBaby = async () => {
        if (!babyForm.name || !babyForm.dateOfBirth) { setError('Name and DOB required'); return; }
        try {
            await patientApi.post('/womens-health/babies', babyForm);
            setShowBabyForm(false);
            setBabyForm({ name: '', dateOfBirth: '', gender: '', birthWeight: '', birthHeight: '' });
            toast.success('Child profile added');
            fetchAll();
        } catch (err) { setError(err.response?.data?.error || 'Failed'); }
    };

    const handleDeleteBaby = async (id) => {
        if (confirmDeleteBaby !== id) { setConfirmDeleteBaby(id); return; }
        setConfirmDeleteBaby(null);
        try { await patientApi.delete(`/womens-health/babies/${id}`); fetchAll(); }
        catch { setError('Failed to delete child profile'); }
    };

    // ── Vaccination handlers ──────────────────
    const runVax = async (fn, failMsg) => {
        try { await fn(); await fetchAll(); }
        catch (err) { setError(err.response?.data?.error || failMsg); }
    };

    const postVaccine = (baby, vaccineName, doseNumber, age, months) =>
        patientApi.post('/womens-health/vaccinations', {
            babyProfileId: baby.id,
            vaccineName,
            doseNumber,
            scheduledDate: addMonths(baby.dateOfBirth, months).toISOString(),
            notes: encodeMeta(age, months, false),
        });

    const handleAddVax = async () => {
        const name = vaxForm.vaccineName.trim();
        if (!name) { setError('Vaccine name required'); return; }
        const baby = babies.find(b => b.id === showVaxForm);
        if (!baby) return;
        const months = Math.max(0, parseInt(vaxForm.months, 10) || 0);
        // Reuse the label of an existing milestone at the same month.
        const age = buildMilestones(baby).find(m => m.months === months)?.age || ageLabel(months);
        await runVax(async () => {
            await postVaccine(baby, name, vaxForm.doseNumber, age, months);
            setShowVaxForm(null);
            setVaxForm({ vaccineName: '', doseNumber: 1, months: '' });
        }, 'Failed to add vaccine');
    };

    const handleAddVaxToMilestone = async (baby, ms) => {
        const name = inlineVax.name.trim();
        if (!name) return;
        await runVax(async () => {
            await postVaccine(baby, name, 1, ms.age, ms.months);
            setInlineVax({ key: null, name: '' });
        }, 'Failed to add vaccine');
    };

    const handleMarkVaxGiven = (record) => {
        const values = vaxFieldValues[record.id] || {};
        return runVax(() => patientApi.put(`/womens-health/vaccinations/${record.id}`, {
            givenDate: values.givenDate || new Date().toISOString(),
            facility: values.facility || '',
        }), 'Failed to record vaccination');
    };

    const handleUndoVaxGiven = (record) =>
        runVax(() => patientApi.put(`/womens-health/vaccinations/${record.id}`, { clearGiven: true }), 'Failed to update vaccine');

    const handleSaveVaxEdit = async () => {
        if (!editVax?.vaccineName.trim()) { setError('Vaccine name required'); return; }
        const body = { vaccineName: editVax.vaccineName.trim() };
        if (editVax.isGiven) {
            body.givenDate = editVax.givenDate || new Date().toISOString();
            body.facility = editVax.facility || '';
        }
        await runVax(async () => {
            await patientApi.put(`/womens-health/vaccinations/${editVax.id}`, body);
            setEditVax(null);
        }, 'Failed to update vaccine');
    };

    const handleRemoveVax = (record) => {
        if (record.isGiven && !window.confirm(`"${record.vaccineName}" is marked as given. Remove it from the card?`)) return;
        return runVax(() => patientApi.delete(`/womens-health/vaccinations/${record.id}`), 'Failed to remove vaccine');
    };

    const handleRemoveMilestone = (ms) => {
        if (!window.confirm(`Remove "${ms.age}" and its ${ms.vaccines.length} vaccine(s) from the card?`)) return;
        return runVax(
            () => Promise.all(ms.vaccines.map(v => patientApi.delete(`/womens-health/vaccinations/${v.id}`))),
            'Failed to remove month',
        );
    };

    const handleSuggestSchedule = (baby) => {
        const items = suggestedItems(baby);
        if (items.length === 0) { toast.success('Suggested schedule is already on the card'); return; }
        return runVax(
            () => patientApi.post('/womens-health/vaccinations/bulk', { babyProfileId: baby.id, items }),
            'Failed to add suggested schedule',
        );
    };

    // ── Growth log ──────────────────
    const handleLogGrowth = async (babyId) => {
        if (!growthForm.weight && !growthForm.height) { setError('Enter weight or height'); return; }
        try {
            await patientApi.put(`/womens-health/babies/${babyId}`, {
                growthLog: { ...growthForm, date: growthForm.date || new Date().toISOString().split('T')[0] }
            });
            setShowGrowthForm(null);
            setGrowthForm({ date: new Date().toISOString().split('T')[0], weight: '', height: '', headCircumference: '' });
            fetchAll();
        } catch (err) { setError(err.response?.data?.error || 'Failed'); }
    };

    const getAge = (dob) => {
        const now = new Date();
        const birth = new Date(dob);
        const months = (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth());
        if (months < 1) {
            const days = Math.floor((now - birth) / (24 * 60 * 60 * 1000));
            return `${days}d`;
        }
        return months < 12 ? `${months}mo` : `${Math.floor(months / 12)}y ${months % 12}mo`;
    };

    if (loading) return <LoadingSpinner message="Loading vaccination data..." />;

    return (
        <div style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto' }}>
            <div style={{ marginBottom: '2rem' }}>
                <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px' }}>Child Vaccines</h1>
                <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                    Vaccination cards and growth tracking for babies and children
                </p>
            </div>

            {error && (
                <div style={{ padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px', color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem' }}>
                    {error}<button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button>
                </div>
            )}

            <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)' }}>Children</h3>
                    <button onClick={() => setShowBabyForm(!showBabyForm)} style={{
                        display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px',
                        borderRadius: '8px', border: 'none', backgroundColor: '#a78bfa', color: '#fff',
                        fontWeight: '600', fontSize: '0.85rem', cursor: 'pointer'
                    }}><Plus size={16} /> Add Child</button>
                </div>

                {showBabyForm && (
                    <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '20px', marginBottom: '16px' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Name *</label>
                                <input value={babyForm.name} onChange={e => setBabyForm(p => ({ ...p, name: e.target.value }))} style={inputStyle} placeholder="Child's name" />
                            </div>
                            <div>
                                <CalendarPicker label="DOB" required value={babyForm.dateOfBirth} onChange={v => setBabyForm(p => ({ ...p, dateOfBirth: v }))} accentColor="#a78bfa" />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Gender</label>
                                <select value={babyForm.gender} onChange={e => setBabyForm(p => ({ ...p, gender: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                    <option value="">—</option>
                                    <option value="MALE">Male</option>
                                    <option value="FEMALE">Female</option>
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Weight (kg)</label>
                                <input type="number" step="0.1" value={babyForm.birthWeight} onChange={e => setBabyForm(p => ({ ...p, birthWeight: e.target.value }))} style={inputStyle} />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Height (cm)</label>
                                <input type="number" step="0.1" value={babyForm.birthHeight} onChange={e => setBabyForm(p => ({ ...p, birthHeight: e.target.value }))} style={inputStyle} />
                            </div>
                        </div>
                        <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                            <button onClick={() => setShowBabyForm(false)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                            <button onClick={handleCreateBaby} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#a78bfa', color: '#fff', fontWeight: '600', cursor: 'pointer' }}>Add</button>
                        </div>
                    </div>
                )}

                {babies.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '3rem', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
                        <Baby size={40} color="#a78bfa" style={{ marginBottom: '12px', opacity: 0.5 }} />
                        <p style={{ color: 'var(--text-muted)', margin: 0 }}>No children added yet</p>
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {babies.map(baby => {
                            const milestones = buildMilestones(baby);
                            const requiredVax = milestones.flatMap(m => m.vaccines).filter(v => !v.optional);
                            const dob = new Date(baby.dateOfBirth);
                            const babyAgeMonths = (new Date().getFullYear() - dob.getFullYear()) * 12 + (new Date().getMonth() - dob.getMonth());
                            const totalVax = requiredVax.length;
                            const givenCount = requiredVax.filter(v => v.isGiven).length;

                            return (
                                <div key={baby.id} style={{
                                    padding: '20px', backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                                    border: '1px solid var(--border)'
                                }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                            <div style={{
                                                width: '44px', height: '44px', borderRadius: '50%',
                                                background: 'linear-gradient(135deg, rgba(167,139,250,0.2), rgba(167,139,250,0.05))',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center'
                                            }}>
                                                <Baby size={22} color="#a78bfa" />
                                            </div>
                                            <div>
                                                <div style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)' }}>{baby.name}</div>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                                    {getAge(baby.dateOfBirth)} old · Born {new Date(baby.dateOfBirth).toLocaleDateString()}
                                                    {baby.birthWeight && ` · ${baby.birthWeight}kg`}
                                                    {baby.birthHeight && ` · ${baby.birthHeight}cm`}
                                                </div>
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', gap: '6px' }}>
                                            <button onClick={() => setShowVaxForm(showVaxForm === baby.id ? null : baby.id)} style={{
                                                display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 12px',
                                                borderRadius: '6px', border: '1px solid var(--border)', background: 'none',
                                                color: 'var(--text-primary)', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer'
                                            }}><Syringe size={14} /> Add Vaccine</button>
                                            <button onClick={() => setShowGrowthForm(showGrowthForm === baby.id ? null : baby.id)} style={{
                                                display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 12px',
                                                borderRadius: '6px', border: '1px solid rgba(34,197,94,0.3)', background: 'none',
                                                color: '#22c55e', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer'
                                            }}><TrendingUp size={14} /> Log Growth</button>
                                            {confirmDeleteBaby === baby.id ? (
                                                <div style={{ display: 'flex', gap: 4 }}>
                                                    <button onClick={() => handleDeleteBaby(baby.id)} style={{ padding: '4px 10px', borderRadius: 6, border: 'none', background: '#ef4444', color: '#fff', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer' }}>Delete</button>
                                                    <button onClick={() => setConfirmDeleteBaby(null)} style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.7rem', cursor: 'pointer' }}>Cancel</button>
                                                </div>
                                            ) : (
                                                <button onClick={() => handleDeleteBaby(baby.id)} title="Delete" style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '4px' }}><Trash2 size={14} /></button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Vaccination Form */}
                                    {showVaxForm === baby.id && (
                                        <div style={{ backgroundColor: 'rgba(167,139,250,0.04)', borderRadius: '8px', padding: '12px', marginBottom: '12px', border: '1px solid rgba(167,139,250,0.1)' }}>
                                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 100px 1fr', gap: '8px', marginBottom: '8px' }}>
                                                <input value={vaxForm.vaccineName} onChange={e => setVaxForm(p => ({ ...p, vaccineName: e.target.value }))} style={inputStyle} placeholder="Vaccine name" />
                                                <input type="number" value={vaxForm.doseNumber} onChange={e => setVaxForm(p => ({ ...p, doseNumber: parseInt(e.target.value, 10) || 1 }))} style={inputStyle} placeholder="Dose #" min={1} />
                                                <input type="number" value={vaxForm.months} onChange={e => setVaxForm(p => ({ ...p, months: e.target.value }))} style={inputStyle} placeholder="Age in months (0 = birth)" min={0} />
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                                                <button onClick={() => setShowVaxForm(null)} style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontSize: '0.78rem', cursor: 'pointer' }}>Cancel</button>
                                                <button onClick={handleAddVax} style={{ padding: '6px 12px', borderRadius: '6px', border: 'none', backgroundColor: '#a78bfa', color: '#fff', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer' }}>Add</button>
                                            </div>
                                        </div>
                                    )}

                                    {/* Growth Log Form */}
                                    {showGrowthForm === baby.id && (
                                        <div style={{ backgroundColor: 'rgba(34,197,94,0.04)', borderRadius: '8px', padding: '12px', marginBottom: '12px', border: '1px solid rgba(34,197,94,0.1)' }}>
                                            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px', textTransform: 'uppercase' }}>Log Growth Measurement</div>
                                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                                                <CalendarPicker value={growthForm.date} onChange={v => setGrowthForm(f => ({ ...f, date: v }))} accentColor="#22c55e" placeholder="Date" />
                                                <input value={growthForm.weight} onChange={e => setGrowthForm(f => ({ ...f, weight: e.target.value }))} placeholder="Weight (kg)" style={inputStyle} />
                                                <input value={growthForm.height} onChange={e => setGrowthForm(f => ({ ...f, height: e.target.value }))} placeholder="Height (cm)" style={inputStyle} />
                                                <input value={growthForm.headCircumference} onChange={e => setGrowthForm(f => ({ ...f, headCircumference: e.target.value }))} placeholder="Head (cm)" style={inputStyle} />
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                                                <button onClick={() => setShowGrowthForm(null)} style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontSize: '0.78rem', cursor: 'pointer' }}>Cancel</button>
                                                <button onClick={() => handleLogGrowth(baby.id)} style={{ padding: '6px 12px', borderRadius: '6px', border: 'none', backgroundColor: '#22c55e', color: '#fff', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer' }}>Save</button>
                                            </div>
                                        </div>
                                    )}

                                    {/* ═══ VACCINATION CARD ═══ */}
                                    <div style={{ marginTop: '12px', borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: 8, flexWrap: 'wrap' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>💉 Vaccination Card</span>
                                                {totalVax > 0 && (
                                                    <>
                                                        <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{givenCount}/{totalVax} given</span>
                                                        <div style={{ width: '80px', height: '5px', borderRadius: '3px', background: 'rgba(167,139,250,0.1)', overflow: 'hidden' }}>
                                                            <div style={{ width: `${(givenCount / totalVax) * 100}%`, height: '100%', background: '#22c55e', borderRadius: '3px', transition: 'width 300ms' }} />
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                            {milestones.length > 0 && suggestedItems(baby).length > 0 && (
                                                <button onClick={() => handleSuggestSchedule(baby)} style={{
                                                    display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 6,
                                                    border: '1px solid rgba(167,139,250,0.3)', background: 'none', color: '#a78bfa',
                                                    fontSize: '0.68rem', fontWeight: 600, cursor: 'pointer'
                                                }}><Sparkles size={12} /> Add suggested schedule</button>
                                            )}
                                        </div>

                                        {milestones.length === 0 && (
                                            <div style={{ textAlign: 'center', padding: '20px 12px', borderRadius: 10, border: '1px dashed var(--border)' }}>
                                                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>Your vaccination card is empty</div>
                                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: 12 }}>
                                                    Use “Add Vaccine” to build it month by month, or start from the suggested schedule and edit it.
                                                </div>
                                                <button onClick={() => handleSuggestSchedule(baby)} style={{
                                                    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: 'none',
                                                    background: '#a78bfa', color: '#fff', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer'
                                                }}><Sparkles size={13} /> Use suggested schedule</button>
                                            </div>
                                        )}

                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                            {milestones.map((ms, mi) => {
                                                const dueDate = addMonths(dob, ms.months);
                                                const isCurrent = ms.months !== Number.MAX_SAFE_INTEGER && babyAgeMonths >= ms.months && (mi === milestones.length - 1 || babyAgeMonths < milestones[mi + 1].months);
                                                const allGiven = ms.vaccines.every(v => v.isGiven);
                                                const someGiven = ms.vaccines.some(v => v.isGiven);
                                                const isPast = babyAgeMonths > ms.months + 2 && !allGiven && !ms.optional;
                                                const isFuture = babyAgeMonths < ms.months;
                                                const inlineKey = `${baby.id}:${ms.age}`;
                                                const isExpanded = vaxOpen[inlineKey] ?? isCurrent;
                                                const hasDate = ms.months !== Number.MAX_SAFE_INTEGER;

                                                const showCompact = !isExpanded && (allGiven || isFuture);

                                                if (showCompact) {
                                                    return (
                                                        <div key={ms.age} onClick={() => { setVaxOpen(o => ({ ...o, [inlineKey]: true })); setVaxFieldValues({}); }} style={{
                                                            display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 14px',
                                                            borderRadius: '8px', cursor: 'pointer',
                                                            borderWidth: '1px',
                                                            borderStyle: ms.optional ? 'dashed' : 'solid',
                                                            borderColor: allGiven ? 'rgba(34,197,94,0.15)' : 'var(--border)',
                                                            background: allGiven ? 'rgba(34,197,94,0.03)' : 'transparent',
                                                            opacity: isFuture ? 0.5 : 1
                                                        }}>
                                                            <div style={{
                                                                width: 18, height: 18, borderRadius: '5px', flexShrink: 0,
                                                                border: allGiven ? '2px solid #22c55e' : '2px solid var(--border)',
                                                                background: allGiven ? 'rgba(34,197,94,0.15)' : 'transparent',
                                                                display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#22c55e'
                                                            }}>
                                                                {allGiven && <Check size={11} />}
                                                            </div>
                                                            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: allGiven ? '#22c55e' : 'var(--text-muted)', flex: 1 }}>
                                                                {ms.age} — {ms.vaccines.length} vaccine{ms.vaccines.length === 1 ? '' : 's'}
                                                            </span>
                                                            {ms.optional && <span style={{ fontSize: '0.58rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(245,158,11,0.1)', color: '#f59e0b', fontWeight: 600 }}>Recommended</span>}
                                                            <span style={{ fontSize: '0.62rem', color: 'var(--text-dim)' }}>{allGiven ? '✓ Complete' : hasDate ? dueDate.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : ''}</span>
                                                        </div>
                                                    );
                                                }

                                                return (
                                                    <div key={ms.age} style={{
                                                        borderRadius: '10px', overflow: 'hidden',
                                                        borderWidth: '1px',
                                                        borderStyle: ms.optional ? 'dashed' : 'solid',
                                                        borderColor: allGiven ? 'rgba(34,197,94,0.2)' : isCurrent ? 'rgba(167,139,250,0.3)' : 'var(--border)',
                                                        background: allGiven ? 'rgba(34,197,94,0.04)' : isCurrent ? 'rgba(167,139,250,0.04)' : 'transparent',
                                                        transition: 'all 150ms ease'
                                                    }}>
                                                        <div style={{ display: 'flex', gap: '10px', padding: '10px 14px', alignItems: 'center' }}>
                                                            <div style={{
                                                                width: 22, height: 22, borderRadius: '6px', flexShrink: 0,
                                                                border: allGiven ? '2px solid #22c55e' : someGiven ? '2px solid #f59e0b' : '2px solid var(--border)',
                                                                background: allGiven ? 'rgba(34,197,94,0.15)' : 'transparent',
                                                                display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#22c55e'
                                                            }}>
                                                                {allGiven && <Check size={13} />}
                                                                {someGiven && !allGiven && <span style={{ fontSize: '0.6rem', color: '#f59e0b', fontWeight: 700 }}>½</span>}
                                                            </div>
                                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px' }}>
                                                                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: allGiven ? '#22c55e' : isCurrent ? '#a78bfa' : 'var(--text-primary)' }}>{ms.age}</span>
                                                                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{ms.vaccines.length} vaccine{ms.vaccines.length === 1 ? '' : 's'}</span>
                                                                    {ms.optional && <span style={{ fontSize: '0.58rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(245,158,11,0.1)', color: '#f59e0b', fontWeight: 600 }}>Recommended</span>}
                                                                    {isCurrent && !ms.optional && !allGiven && <span style={{ fontSize: '0.58rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(167,139,250,0.15)', color: '#a78bfa', fontWeight: 700 }}>Due Now</span>}
                                                                    {isPast && <span style={{ fontSize: '0.58rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(239,68,68,0.1)', color: '#ef4444', fontWeight: 700 }}>Overdue</span>}
                                                                </div>
                                                            </div>
                                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px', flexShrink: 0 }}>
                                                                {hasDate && <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}>{dueDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>}
                                                                <button onClick={() => { setVaxOpen(o => ({ ...o, [inlineKey]: !isExpanded })); setVaxFieldValues({}); setEditVax(null); }} style={{
                                                                    padding: '2px 8px', borderRadius: '4px', border: '1px solid var(--border)',
                                                                    background: 'none', color: isExpanded ? '#a78bfa' : 'var(--text-dim)',
                                                                    fontSize: '0.62rem', fontWeight: 600, cursor: 'pointer'
                                                                }}>{isExpanded ? 'Close' : allGiven ? 'View' : 'Fill'}</button>
                                                            </div>
                                                        </div>

                                                        {/* Expanded: per-vaccine rows */}
                                                        {isExpanded && (
                                                            <div style={{ padding: '0 14px 14px', borderTop: '1px solid var(--border)' }}>
                                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: '10px' }}>
                                                                    {ms.vaccines.map(v => {
                                                                        const isGiven = v.isGiven;
                                                                        const isEditing = editVax?.id === v.id;
                                                                        const fieldStyle = { ...inputStyle, padding: '4px 8px', fontSize: '0.72rem', flex: 1 };
                                                                        const iconBtn = { background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex', color: 'var(--text-dim)' };
                                                                        return (
                                                                            <div key={v.id} style={{ display: 'flex', gap: '8px', alignItems: 'center', padding: '6px 10px', borderRadius: '6px', flexWrap: 'wrap', background: isGiven ? 'rgba(34,197,94,0.04)' : 'rgba(167,139,250,0.03)', border: `1px solid ${isGiven ? 'rgba(34,197,94,0.1)' : 'rgba(167,139,250,0.08)'}` }}>
                                                                                <Syringe size={12} color={isGiven ? '#22c55e' : '#a78bfa'} style={{ flexShrink: 0 }} />
                                                                                {isEditing ? (
                                                                                    <>
                                                                                        <input value={editVax.vaccineName} onChange={e => setEditVax(p => ({ ...p, vaccineName: e.target.value }))} style={fieldStyle} placeholder="Vaccine name" />
                                                                                        {editVax.isGiven && (
                                                                                            <>
                                                                                                <input type="date" value={editVax.givenDate} onChange={e => setEditVax(p => ({ ...p, givenDate: e.target.value }))} style={fieldStyle} />
                                                                                                <input value={editVax.facility} onChange={e => setEditVax(p => ({ ...p, facility: e.target.value }))} placeholder="Facility" style={fieldStyle} />
                                                                                            </>
                                                                                        )}
                                                                                        <button onClick={handleSaveVaxEdit} style={{ padding: '4px 10px', borderRadius: '4px', border: 'none', background: '#a78bfa', color: '#fff', fontSize: '0.68rem', fontWeight: 600, cursor: 'pointer' }}>Save</button>
                                                                                        <button onClick={() => setEditVax(null)} style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.68rem', cursor: 'pointer' }}>Cancel</button>
                                                                                    </>
                                                                                ) : (
                                                                                    <>
                                                                                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: isGiven ? '#22c55e' : 'var(--text-primary)', minWidth: '140px' }}>{isGiven ? '✓ ' : ''}{v.vaccineName}{v.optional ? ' (optional)' : ''}</span>
                                                                                        {isGiven ? (
                                                                                            <>
                                                                                                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', flex: 1 }}>Given {v.givenDate ? new Date(v.givenDate).toLocaleDateString() : ''}{v.facility ? ` · ${v.facility}` : ''}</span>
                                                                                                <button onClick={() => handleUndoVaxGiven(v)} style={{ padding: '2px 8px', borderRadius: '4px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-dim)', fontSize: '0.62rem', cursor: 'pointer' }}>Undo</button>
                                                                                            </>
                                                                                        ) : (
                                                                                            <div style={{ display: 'flex', gap: '6px', flex: 1 }}>
                                                                                                <input type="date" value={vaxFieldValues[v.id]?.givenDate || ''} onChange={e => setVaxFieldValues(f => ({ ...f, [v.id]: { ...(f[v.id] || {}), givenDate: e.target.value } }))} style={fieldStyle} />
                                                                                                <input value={vaxFieldValues[v.id]?.facility || ''} onChange={e => setVaxFieldValues(f => ({ ...f, [v.id]: { ...(f[v.id] || {}), facility: e.target.value } }))} placeholder="Facility" style={fieldStyle} />
                                                                                                <button onClick={() => handleMarkVaxGiven(v)} style={{ padding: '4px 10px', borderRadius: '4px', border: 'none', background: '#22c55e', color: '#fff', fontSize: '0.68rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>✓ Mark Given</button>
                                                                                            </div>
                                                                                        )}
                                                                                        <button title="Edit" onClick={() => setEditVax({ id: v.id, vaccineName: v.vaccineName, isGiven, givenDate: v.givenDate ? v.givenDate.slice(0, 10) : '', facility: v.facility || '' })} style={iconBtn}><Edit3 size={13} /></button>
                                                                                        <button title="Remove" onClick={() => handleRemoveVax(v)} style={iconBtn}><Trash2 size={13} /></button>
                                                                                    </>
                                                                                )}
                                                                            </div>
                                                                        );
                                                                    })}

                                                                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', paddingTop: 4 }}>
                                                                        <input
                                                                            value={inlineVax.key === inlineKey ? inlineVax.name : ''}
                                                                            onChange={e => setInlineVax({ key: inlineKey, name: e.target.value })}
                                                                            onKeyDown={e => { if (e.key === 'Enter') handleAddVaxToMilestone(baby, ms); }}
                                                                            placeholder={`Add a vaccine to ${ms.age}`}
                                                                            style={{ ...inputStyle, padding: '5px 8px', fontSize: '0.72rem', flex: 1 }}
                                                                        />
                                                                        <button onClick={() => handleAddVaxToMilestone(baby, ms)} disabled={inlineVax.key !== inlineKey || !inlineVax.name.trim()} style={{
                                                                            display: 'flex', alignItems: 'center', gap: 4, padding: '5px 10px', borderRadius: 4, border: 'none',
                                                                            background: '#a78bfa', color: '#fff', fontSize: '0.68rem', fontWeight: 600, cursor: 'pointer',
                                                                            opacity: inlineVax.key !== inlineKey || !inlineVax.name.trim() ? 0.5 : 1
                                                                        }}><Plus size={12} /> Add</button>
                                                                        <button onClick={() => handleRemoveMilestone(ms)} style={{
                                                                            display: 'flex', alignItems: 'center', gap: 4, padding: '5px 10px', borderRadius: 4,
                                                                            border: '1px solid rgba(239,68,68,0.3)', background: 'none', color: '#ef4444',
                                                                            fontSize: '0.68rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap'
                                                                        }}><Trash2 size={12} /> Remove month</button>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Growth Timeline */}
                                    {Array.isArray(baby.growthLogs) && baby.growthLogs.length > 0 && (
                                        <div style={{ marginTop: '8px' }}>
                                            <div style={{ fontSize: '0.72rem', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px', textTransform: 'uppercase' }}>Growth Log</div>
                                            {baby.growthLogs.slice().reverse().map((g, i) => (
                                                <div key={i} style={{
                                                    display: 'flex', gap: '10px', alignItems: 'center', padding: '6px 10px',
                                                    borderRadius: '6px', marginBottom: '3px',
                                                    background: 'rgba(34,197,94,0.04)', border: '1px solid rgba(34,197,94,0.08)'
                                                }}>
                                                    <TrendingUp size={12} color="#22c55e" />
                                                    <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-primary)', minWidth: '70px' }}>{g.date ? new Date(g.date).toLocaleDateString() : '—'}</span>
                                                    {g.weight && <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>⚖️ {g.weight}kg</span>}
                                                    {g.height && <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>📏 {g.height}cm</span>}
                                                    {g.headCircumference && <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>🧠 {g.headCircumference}cm</span>}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};

export default ChildVaccinesPage;
