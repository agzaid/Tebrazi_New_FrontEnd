import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Heart, Plus, Check, Baby,
    Syringe, Droplets, TrendingUp,
    Edit3, ChevronDown, ChevronUp, Sparkles, Trash2
} from 'lucide-react';
import patientApi from '../patientApi';
import LoadingSpinner from '../../components/LoadingSpinner';
import CalendarPicker from '../../components/CalendarPicker';
import toast from '../../utils/toast';
import {
    ageLabel, addMonths, encodeMeta, buildMilestones, suggestedItems,
} from '../babyVaccines';

const FLOW_OPTIONS = ['LIGHT', 'MEDIUM', 'HEAVY'];
const MOOD_OPTIONS = ['HAPPY', 'NEUTRAL', 'SAD', 'IRRITABLE', 'ANXIOUS'];
const MOOD_EMOJI = { HAPPY: '😊', NEUTRAL: '😐', SAD: '😢', IRRITABLE: '😤', ANXIOUS: '😰' };
const SYMPTOM_OPTIONS = ['Cramps', 'Headache', 'Bloating', 'Fatigue', 'Nausea', 'Backache', 'Breast tenderness'];


// Pregnancy week data
const PREGNANCY_WEEKS = {
    4: { size: '🌱 Poppy seed', ms: 'Embryo implants' }, 6: { size: '🫐 Lentil', ms: 'Heart beating' },
    8: { size: '🫒 Raspberry', ms: 'Fingers forming' }, 10: { size: '🫒 Olive', ms: 'Bones hardening' },
    12: { size: '🍋 Lime', ms: 'Reflexes developing' }, 14: { size: '🍑 Peach', ms: 'Facial expressions' },
    16: { size: '🥑 Avocado', ms: 'Can hear sounds' }, 18: { size: '🫑 Bell pepper', ms: 'Baby starts kicking' },
    20: { size: '🍌 Banana', ms: 'Halfway — anatomy scan' }, 22: { size: '🥥 Coconut', ms: 'Sleep cycles begin' },
    24: { size: '🌽 Corn', ms: 'Lungs producing surfactant' }, 28: { size: '🍆 Eggplant', ms: 'Can dream (REM)' },
    32: { size: '🍈 Squash', ms: 'Practicing breathing' }, 36: { size: '🥬 Lettuce', ms: 'Lungs nearly mature' },
    38: { size: '🎃 Pumpkin', ms: 'Full term!' }, 40: { size: '🍉 Watermelon', ms: 'Due date — ready!' },
};
const getTrimester = (w) => w <= 13 ? '1st Trimester' : w <= 26 ? '2nd Trimester' : '3rd Trimester';
const getWeekData = (w) => {
    const ks = Object.keys(PREGNANCY_WEEKS).map(Number).sort((a, b) => a - b);
    let b = ks[0];
    for (const k of ks) { if (k <= w) b = k; else break; }
    return PREGNANCY_WEEKS[b] || { size: '👶', ms: '' };
};

// Antenatal Care Card — WHO-based standard visit schedule
const ANTENATAL_SCHEDULE = [
    { week: 8, label: 'Booking Visit', checks: ['Weight', 'BP', 'BMI', 'Urine test'], tests: ['Blood type & Rh', 'CBC', 'Hepatitis B/C', 'HIV', 'Rubella', 'Syphilis'], scan: 'Dating ultrasound', milestone: true },
    { week: 12, label: '1st Trimester Screening', checks: ['Weight', 'BP', 'Fundal height'], tests: ['NT scan (nuchal translucency)', 'PAPP-A', 'Free β-hCG'], scan: 'NT ultrasound', milestone: true },
    { week: 16, label: 'Routine Check', checks: ['Weight', 'BP', 'Fundal height', 'Fetal heart rate'], tests: ['Quad screen (optional)'], scan: null, milestone: false },
    { week: 20, label: 'Anatomy Scan', checks: ['Weight', 'BP', 'Fundal height', 'Fetal heart rate'], tests: [], scan: 'Anatomy ultrasound (detailed)', milestone: true },
    { week: 24, label: 'Routine Check', checks: ['Weight', 'BP', 'Fundal height', 'Fetal heart rate', 'Urine protein'], tests: ['Anti-D (if Rh negative)'], scan: null, milestone: false },
    { week: 28, label: 'Glucose Screening', checks: ['Weight', 'BP', 'Fundal height', 'Fetal heart rate'], tests: ['GTT (glucose tolerance)', 'CBC repeat', 'Anti-D injection'], scan: null, milestone: true },
    { week: 30, label: 'Routine Check', checks: ['Weight', 'BP', 'Fundal height', 'Fetal heart rate', 'Fetal position'], tests: [], scan: null, milestone: false },
    { week: 32, label: 'Growth Check', checks: ['Weight', 'BP', 'Fundal height', 'Fetal heart rate', 'Fetal position'], tests: [], scan: 'Growth ultrasound', milestone: false },
    { week: 34, label: 'Routine Check', checks: ['Weight', 'BP', 'Fundal height', 'Fetal heart rate', 'Fetal position'], tests: [], scan: null, milestone: false },
    { week: 36, label: 'GBS Screening', checks: ['Weight', 'BP', 'Fundal height', 'Fetal heart rate', 'Cervical check'], tests: ['GBS swab', 'CBC repeat'], scan: null, milestone: true },
    { week: 38, label: 'Pre-delivery Check', checks: ['Weight', 'BP', 'Fundal height', 'Fetal heart rate', 'Cervical check', 'Fetal position'], tests: ['NST (non-stress test)'], scan: null, milestone: false },
    { week: 40, label: 'Due Date Visit', checks: ['Weight', 'BP', 'Fundal height', 'Fetal heart rate', 'Cervical check', 'Fetal position'], tests: ['NST', 'AFI (amniotic fluid)'], scan: 'Biophysical profile', milestone: true },
];

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box'
};

const WomensHealthPage = () => {
    const { t } = useTranslation();
    const [tab, setTab] = useState('cycle'); // cycle | pregnancy | baby

    // Cycle state
    const [cycles, setCycles] = useState([]);
    const [showCycleForm, setShowCycleForm] = useState(false);
    const [cycleForm, setCycleForm] = useState({ startDate: '', endDate: '', flowIntensity: 'MEDIUM', symptoms: [], mood: 'NEUTRAL', notes: '' });

    // Pregnancy state
    const [pregnancies, setPregnancies] = useState([]);
    const [showPregForm, setShowPregForm] = useState(false);
    const [pregForm, setPregForm] = useState({ dueDate: '', lastPeriodDate: '', notes: '' });

    // Baby state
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

    // Pregnancy weekly journal
    const [showWeeklyLog, setShowWeeklyLog] = useState(null);
    const [weeklyForm, setWeeklyForm] = useState({ weight: '', bloodPressure: '', symptoms: '', mood: 'NEUTRAL', notes: '' });

    // Edit cycle
    const [editingCycle, setEditingCycle] = useState(null);

    // Antenatal
    const [expandedVisit, setExpandedVisit] = useState(null);
    const [visitValues, setVisitValues] = useState({});
    const [showAllAntenatal, setShowAllAntenatal] = useState(false);

    // Delete confirmations
    const [confirmDeleteCycle, setConfirmDeleteCycle] = useState(null);
    const [confirmDeletePreg, setConfirmDeletePreg] = useState(null);
    const [confirmDeleteBaby, setConfirmDeleteBaby] = useState(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const fetchAll = useCallback(async () => {
        try {
            const [c, p, b] = await Promise.all([
                patientApi.get('/womens-health/cycles'),
                patientApi.get('/womens-health/pregnancy'),
                patientApi.get('/womens-health/babies')
            ]);
            setCycles(c.data || []);
            setPregnancies(p.data || []);
            setBabies(b.data || []);
        } catch { setError('Failed to load'); }
        finally { setLoading(false); }
    }, []);

    useEffect(() => { fetchAll(); }, [fetchAll]);

    // ── Cycle handlers ──────────────────
    const handleLogCycle = async () => {
        if (!cycleForm.startDate) { setError('Start date required'); return; }
        try {
            await patientApi.post('/womens-health/cycles', { ...cycleForm });
            setShowCycleForm(false);
            setCycleForm({ startDate: '', endDate: '', flowIntensity: 'MEDIUM', symptoms: [], mood: 'NEUTRAL', notes: '' });
            toast.success('Cycle logged');
            fetchAll();
        } catch (err) { setError(err.response?.data?.error || 'Failed'); }
    };

    const handleEditCycle = async () => {
        if (!editingCycle) return;
        try {
            await patientApi.put(`/womens-health/cycles/${editingCycle}`, cycleForm);
            setEditingCycle(null);
            setShowCycleForm(false);
            setCycleForm({ startDate: '', endDate: '', flowIntensity: 'MEDIUM', symptoms: [], mood: 'NEUTRAL', notes: '' });
            toast.success('Cycle updated');
            fetchAll();
        } catch (err) { setError(err.response?.data?.error || 'Failed to update'); }
    };

    const handleDeleteCycle = async (id) => {
        if (confirmDeleteCycle !== id) { setConfirmDeleteCycle(id); return; }
        setConfirmDeleteCycle(null);
        try { await patientApi.delete(`/womens-health/cycles/${id}`); fetchAll(); }
        catch { setError('Failed to delete'); }
    };

    const startEditCycle = (c) => {
        setEditingCycle(c.id);
        setCycleForm({
            startDate: c.startDate ? new Date(c.startDate).toISOString().split('T')[0] : '',
            endDate: c.endDate ? new Date(c.endDate).toISOString().split('T')[0] : '',
            flowIntensity: c.flowIntensity || 'MEDIUM',
            symptoms: c.symptoms || [],
            mood: c.mood || 'NEUTRAL',
            notes: c.notes || ''
        });
        setShowCycleForm(true);
    };

    // ── Pregnancy handlers ──────────────────
    const handleCreatePregnancy = async () => {
        if (!pregForm.dueDate) { setError('Due date required'); return; }
        try {
            await patientApi.post('/womens-health/pregnancy', pregForm);
            setShowPregForm(false);
            setPregForm({ dueDate: '', lastPeriodDate: '', notes: '' });
            toast.success('Pregnancy tracking started');
            fetchAll();
        } catch (err) { setError(err.response?.data?.error || 'Failed'); }
    };

    const handleDeletePregnancy = async (id) => {
        if (confirmDeletePreg !== id) { setConfirmDeletePreg(id); return; }
        setConfirmDeletePreg(null);
        try { await patientApi.delete(`/womens-health/pregnancy/${id}`); fetchAll(); }
        catch { setError('Failed to delete pregnancy'); }
    };

    // ── Baby handlers ──────────────────
    const handleCreateBaby = async () => {
        if (!babyForm.name || !babyForm.dateOfBirth) { setError('Name and DOB required'); return; }
        try {
            await patientApi.post('/womens-health/babies', babyForm);
            setShowBabyForm(false);
            setBabyForm({ name: '', dateOfBirth: '', gender: '', birthWeight: '', birthHeight: '' });
            toast.success('Baby profile added');
            fetchAll();
        } catch (err) { setError(err.response?.data?.error || 'Failed'); }
    };

    const handleDeleteBaby = async (id) => {
        if (confirmDeleteBaby !== id) { setConfirmDeleteBaby(id); return; }
        setConfirmDeleteBaby(null);
        try { await patientApi.delete(`/womens-health/babies/${id}`); fetchAll(); }
        catch { setError('Failed to delete baby profile'); }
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

    const getPregnancyWeek = (dueDate) => {
        const now = new Date();
        const due = new Date(dueDate);
        const conception = new Date(due);
        conception.setDate(conception.getDate() - 280);
        const weeks = Math.floor((now - conception) / (7 * 24 * 60 * 60 * 1000));
        return Math.max(0, Math.min(42, weeks));
    };

    const getBabyAge = (dob) => {
        const now = new Date();
        const birth = new Date(dob);
        const months = (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth());
        if (months < 1) {
            const days = Math.floor((now - birth) / (24 * 60 * 60 * 1000));
            return `${days}d`;
        }
        return months < 12 ? `${months}mo` : `${Math.floor(months / 12)}y ${months % 12}mo`;
    };

    // ── Weekly journal ──────────────────
    const handleLogWeekly = async (pregId) => {
        try {
            await patientApi.put(`/womens-health/pregnancy/${pregId}`, {
                weeklyLog: {
                    ...weeklyForm,
                    week: getPregnancyWeek(pregnancies.find(p => p.id === pregId)?.dueDate),
                    date: new Date().toISOString()
                }
            });
            setShowWeeklyLog(null);
            setWeeklyForm({ weight: '', bloodPressure: '', symptoms: '', mood: 'NEUTRAL', notes: '' });
            fetchAll();
        } catch (err) { setError(err.response?.data?.error || 'Failed'); }
    };

    // ── Antenatal card ──────────────────
    const handleToggleAntenatal = async (pregId, visitWeek) => {
        const preg = pregnancies.find(p => p.id === pregId);
        if (!preg) return;
        const logs = Array.isArray(preg.weeklyLogs) ? preg.weeklyLogs : [];
        const tracker = logs.filter(l => l._type === 'antenatal').pop();
        const completed = tracker ? [...(tracker.completed || [])] : [];
        const visitData = tracker?.visitData || {};
        if (completed.includes(visitWeek)) {
            completed.splice(completed.indexOf(visitWeek), 1);
        } else {
            completed.push(visitWeek);
        }
        try {
            await patientApi.put(`/womens-health/pregnancy/${pregId}`, {
                weeklyLog: { _type: 'antenatal', completed, visitData, lastUpdated: new Date().toISOString() }
            });
            fetchAll();
        } catch (err) { setError(err.response?.data?.error || 'Failed'); }
    };

    const handleSaveVisitData = async (pregId, visitWeek) => {
        const preg = pregnancies.find(p => p.id === pregId);
        if (!preg) return;
        const logs = Array.isArray(preg.weeklyLogs) ? preg.weeklyLogs : [];
        const tracker = logs.filter(l => l._type === 'antenatal').pop();
        const completed = [...(tracker?.completed || [])];
        const existingData = tracker?.visitData || {};
        const newVisitData = { ...existingData, [visitWeek]: { ...visitValues, savedAt: new Date().toISOString() } };
        if (!completed.includes(visitWeek)) completed.push(visitWeek);
        try {
            await patientApi.put(`/womens-health/pregnancy/${pregId}`, {
                weeklyLog: { _type: 'antenatal', completed, visitData: newVisitData, lastUpdated: new Date().toISOString() }
            });
            setExpandedVisit(null);
            setVisitValues({});
            fetchAll();
        } catch (err) { setError(err.response?.data?.error || 'Failed'); }
    };

    const expandVisitForEdit = (pregId, visitWeek, visit) => {
        const preg = pregnancies.find(p => p.id === pregId);
        const tracker = (preg?.weeklyLogs || []).filter(l => l._type === 'antenatal').pop();
        const existing = tracker?.visitData?.[visitWeek] || {};
        const initial = {};
        [...visit.checks, ...visit.tests].forEach(f => { initial[f] = existing[f] || ''; });
        if (visit.scan) initial[visit.scan] = existing[visit.scan] || '';
        setVisitValues(initial);
        setExpandedVisit({ pregId, week: visitWeek });
    };

    const getAntenatalCompleted = (preg) => {
        const logs = Array.isArray(preg.weeklyLogs) ? preg.weeklyLogs : [];
        return logs.filter(l => l._type === 'antenatal').pop()?.completed || [];
    };

    const getAntenatalVisitData = (preg) => {
        const logs = Array.isArray(preg.weeklyLogs) ? preg.weeklyLogs : [];
        return logs.filter(l => l._type === 'antenatal').pop()?.visitData || {};
    };

    const handleRecordBirth = async (pregId) => {
        try {
            await patientApi.put(`/womens-health/pregnancy/${pregId}`, { isActive: false, birthOutcome: 'Live Birth' });
            toast.success('Birth recorded');
            fetchAll();
        } catch (err) { setError(err.response?.data?.error || 'Failed'); }
    };

    if (loading) return <LoadingSpinner message="Loading health data..." />;

    const tabs = [
        { id: 'cycle', label: 'Period Tracker', icon: Droplets, color: '#ec4899' },
        { id: 'pregnancy', label: 'Pregnancy', icon: Heart, color: '#f472b6' },
        { id: 'baby', label: 'Baby & Vaccines', icon: Baby, color: '#a78bfa' }
    ];

    return (
        <div style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ marginBottom: '2rem' }}>
                <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px' }}>
                    {t('womensHealth.title', "Women's Health")}
                </h1>
                <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                    {t('womensHealth.subtitle', 'Period tracking, pregnancy monitoring, and baby care')}
                </p>
            </div>

            {error && (
                <div style={{ padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px', color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem' }}>
                    {error}<button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button>
                </div>
            )}

            {/* Tab Bar */}
            <div style={{ display: 'flex', gap: '4px', marginBottom: '24px', backgroundColor: 'var(--bg-surface)', borderRadius: '10px', padding: '4px', border: '1px solid var(--border)' }}>
                {tabs.map(tb => (
                    <button key={tb.id} onClick={() => setTab(tb.id)} style={{
                        flex: 1, padding: '10px 16px', borderRadius: '8px', border: 'none',
                        backgroundColor: tab === tb.id ? 'rgba(236,72,153,0.1)' : 'transparent',
                        color: tab === tb.id ? tb.color : 'var(--text-muted)',
                        fontWeight: '600', fontSize: '0.85rem', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                        transition: 'all 150ms ease'
                    }}><tb.icon size={16} /> {tb.label}</button>
                ))}
            </div>

            {/* ============================ CYCLE TAB ============================ */}
            {tab === 'cycle' && (
                <div>
                    {/* Cycle Statistics Summary */}
                    {cycles.length >= 2 && (() => {
                        const withLength = cycles.filter(c => c.cycleLength && c.cycleLength > 0);
                        if (withLength.length < 2) return null;
                        const avgCycle = Math.round(withLength.reduce((s, c) => s + c.cycleLength, 0) / withLength.length);
                        const avgPeriod = Math.round(withLength.filter(c => c.periodLength).reduce((s, c) => s + c.periodLength, 0) / (withLength.filter(c => c.periodLength).length || 1));
                        const shortest = Math.min(...withLength.map(c => c.cycleLength));
                        const longest = Math.max(...withLength.map(c => c.cycleLength));
                        return (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px', marginBottom: '16px' }}>
                                {[
                                    { label: 'Avg Cycle', value: `${avgCycle}d`, color: '#ec4899' },
                                    { label: 'Avg Period', value: `${avgPeriod}d`, color: '#f472b6' },
                                    { label: 'Shortest', value: `${shortest}d`, color: '#3b82f6' },
                                    { label: 'Longest', value: `${longest}d`, color: '#a855f7' },
                                ].map((s, i) => (
                                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 14px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                                        <div style={{ fontSize: '1.15rem', fontWeight: '700', color: s.color }}>{s.value}</div>
                                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{s.label}</div>
                                    </div>
                                ))}
                            </div>
                        );
                    })()}

                    {/* Period Prediction + Fertility Window */}
                    {cycles.length >= 2 && (() => {
                        const recent = cycles.filter(c => c.cycleLength && c.cycleLength > 0).slice(0, 6);
                        if (recent.length < 2) return null;
                        const avgCycle = Math.round(recent.reduce((s, c) => s + c.cycleLength, 0) / recent.length);
                        const lastStart = new Date(cycles[0].startDate);
                        const nextDate = new Date(lastStart); nextDate.setDate(nextDate.getDate() + avgCycle);
                        const daysUntil = Math.ceil((nextDate - new Date()) / (1000 * 60 * 60 * 24));
                        const ovulationDate = new Date(nextDate); ovulationDate.setDate(ovulationDate.getDate() - 14);
                        const fertileStart = new Date(ovulationDate); fertileStart.setDate(fertileStart.getDate() - 5);
                        const fertileEnd = new Date(ovulationDate); fertileEnd.setDate(fertileEnd.getDate() + 1);
                        const daysToOvulation = Math.ceil((ovulationDate - new Date()) / (1000 * 60 * 60 * 24));
                        return (
                            <div style={{ padding: '16px 20px', borderRadius: '12px', border: '1px solid rgba(236,72,153,0.2)', background: 'linear-gradient(135deg, rgba(236,72,153,0.06), rgba(236,72,153,0.02))', marginBottom: '16px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '10px' }}>
                                    <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'rgba(236,72,153,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                        <Sparkles size={20} color="#ec4899" />
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                            {daysUntil > 0 ? `Next period expected in ${daysUntil} days` : daysUntil === 0 ? 'Period expected today' : `Period is ${Math.abs(daysUntil)} days late`}
                                        </div>
                                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>
                                            ~{nextDate.toLocaleDateString()} · Avg cycle: {avgCycle}d
                                        </div>
                                    </div>
                                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: daysUntil <= 3 ? '#ec4899' : 'var(--text-dim)' }}>
                                        {daysUntil > 0 ? daysUntil : 0}<span style={{ fontSize: '0.6rem', fontWeight: 600 }}>d</span>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', gap: '12px', padding: '10px 14px', borderRadius: '8px', background: 'rgba(168,85,247,0.06)', border: '1px solid rgba(168,85,247,0.12)' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <span style={{ fontSize: '0.72rem' }}>🥚</span>
                                        <div>
                                            <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#a855f7' }}>
                                                {daysToOvulation > 0 ? `Ovulation in ${daysToOvulation} days` : daysToOvulation === 0 ? 'Ovulation today' : `Ovulation was ${Math.abs(daysToOvulation)} days ago`}
                                            </div>
                                            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                                                Fertile window: {fertileStart.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} — {fertileEnd.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })()}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)' }}>Cycle History</h3>
                        <button onClick={() => { setEditingCycle(null); setCycleForm({ startDate: '', endDate: '', flowIntensity: 'MEDIUM', symptoms: [], mood: 'NEUTRAL', notes: '' }); setShowCycleForm(!showCycleForm); }} style={{
                            display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px',
                            borderRadius: '8px', border: 'none', backgroundColor: '#ec4899', color: '#fff',
                            fontWeight: '600', fontSize: '0.85rem', cursor: 'pointer'
                        }}><Plus size={16} /> Log Period</button>
                    </div>

                    {showCycleForm && (
                        <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '20px', marginBottom: '16px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                                <div>
                                    <CalendarPicker label="Start Date" required value={cycleForm.startDate} onChange={v => setCycleForm(p => ({ ...p, startDate: v }))} accentColor="#ec4899" />
                                </div>
                                <div>
                                    <CalendarPicker label="End Date" value={cycleForm.endDate} onChange={v => setCycleForm(p => ({ ...p, endDate: v }))} accentColor="#ec4899" />
                                </div>
                                <div>
                                    <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Flow</label>
                                    <div style={{ display: 'flex', gap: '6px' }}>
                                        {FLOW_OPTIONS.map(f => (
                                            <button key={f} onClick={() => setCycleForm(p => ({ ...p, flowIntensity: f }))} style={{
                                                flex: 1, padding: '8px', borderRadius: '6px', fontSize: '0.72rem', fontWeight: '600',
                                                border: cycleForm.flowIntensity === f ? '2px solid #ec4899' : '1px solid var(--border)',
                                                backgroundColor: cycleForm.flowIntensity === f ? 'rgba(236,72,153,0.1)' : 'transparent',
                                                color: cycleForm.flowIntensity === f ? '#ec4899' : 'var(--text-muted)', cursor: 'pointer'
                                            }}>{f}</button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            <div style={{ marginBottom: '12px' }}>
                                <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Mood</label>
                                <div style={{ display: 'flex', gap: '6px' }}>
                                    {MOOD_OPTIONS.map(m => (
                                        <button key={m} onClick={() => setCycleForm(p => ({ ...p, mood: m }))} style={{
                                            padding: '6px 12px', borderRadius: '8px', fontSize: '0.78rem',
                                            border: cycleForm.mood === m ? '2px solid #ec4899' : '1px solid var(--border)',
                                            backgroundColor: cycleForm.mood === m ? 'rgba(236,72,153,0.1)' : 'transparent',
                                            color: cycleForm.mood === m ? '#ec4899' : 'var(--text-muted)', cursor: 'pointer'
                                        }}>{MOOD_EMOJI[m]} {m}</button>
                                    ))}
                                </div>
                            </div>
                            <div style={{ marginBottom: '12px' }}>
                                <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Symptoms</label>
                                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                    {SYMPTOM_OPTIONS.map(s => {
                                        const active = cycleForm.symptoms.includes(s);
                                        return (
                                            <button key={s} onClick={() => {
                                                setCycleForm(p => ({
                                                    ...p,
                                                    symptoms: active ? p.symptoms.filter(x => x !== s) : [...p.symptoms, s]
                                                }));
                                            }} style={{
                                                padding: '5px 12px', borderRadius: '16px', fontSize: '0.75rem', fontWeight: '600',
                                                border: active ? '2px solid #ec4899' : '1px solid var(--border)',
                                                backgroundColor: active ? 'rgba(236,72,153,0.1)' : 'transparent',
                                                color: active ? '#ec4899' : 'var(--text-muted)', cursor: 'pointer'
                                            }}>{s}</button>
                                        );
                                    })}
                                </div>
                            </div>
                            <div style={{ marginBottom: '12px' }}>
                                <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Notes</label>
                                <input value={cycleForm.notes} onChange={e => setCycleForm(p => ({ ...p, notes: e.target.value }))} style={inputStyle} placeholder="Optional notes" />
                            </div>
                            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                                <button onClick={() => { setShowCycleForm(false); setEditingCycle(null); }} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                                <button onClick={editingCycle ? handleEditCycle : handleLogCycle} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#ec4899', color: '#fff', fontWeight: '600', cursor: 'pointer' }}>{editingCycle ? 'Update' : 'Log'}</button>
                            </div>
                        </div>
                    )}

                    {cycles.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '3rem', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
                            <Droplets size={40} color="#ec4899" style={{ marginBottom: '12px', opacity: 0.5 }} />
                            <p style={{ color: 'var(--text-muted)', margin: 0 }}>No cycles logged yet</p>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {cycles.map(c => (
                                <div key={c.id} style={{
                                    display: 'flex', alignItems: 'center', gap: '14px', padding: '14px 16px',
                                    backgroundColor: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border)'
                                }}>
                                    <div style={{
                                        width: '40px', height: '40px', borderRadius: '50%',
                                        background: 'linear-gradient(135deg, rgba(236,72,153,0.15), rgba(236,72,153,0.05))',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                    }}>
                                        <Droplets size={18} color="#ec4899" />
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                            {new Date(c.startDate).toLocaleDateString()} {c.endDate && <span style={{ color: 'var(--text-dim)' }}>→ {new Date(c.endDate).toLocaleDateString()}</span>}
                                            {c.periodLength && <span style={{ color: 'var(--text-muted)', fontWeight: '400', marginLeft: '8px' }}>({c.periodLength}d)</span>}
                                        </div>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                                            {c.flowIntensity && <span>💧 {c.flowIntensity}</span>}
                                            {c.mood && <span>{MOOD_EMOJI[c.mood] || ''} {c.mood}</span>}
                                            {c.cycleLength && <span>📅 Cycle: {c.cycleLength}d</span>}
                                            {Array.isArray(c.symptoms) && c.symptoms.length > 0 && <span>🤒 {c.symptoms.join(', ')}</span>}
                                        </div>
                                    </div>
                                    <button onClick={() => startEditCycle(c)} title="Edit" style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '4px' }}><Edit3 size={13} /></button>
                                    {confirmDeleteCycle === c.id ? (
                                        <div style={{ display: 'flex', gap: 4 }}>
                                            <button onClick={() => handleDeleteCycle(c.id)} style={{ padding: '3px 10px', borderRadius: 6, border: 'none', background: '#ef4444', color: '#fff', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer' }}>Delete</button>
                                            <button onClick={() => setConfirmDeleteCycle(null)} style={{ padding: '3px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.7rem', cursor: 'pointer' }}>Cancel</button>
                                        </div>
                                    ) : (
                                        <button onClick={() => handleDeleteCycle(c.id)} title="Delete" style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '4px' }}><Trash2 size={13} /></button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* ============================ PREGNANCY TAB ============================ */}
            {tab === 'pregnancy' && (
                <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)' }}>Pregnancy Tracker</h3>
                        <button onClick={() => setShowPregForm(!showPregForm)} style={{
                            display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px',
                            borderRadius: '8px', border: 'none', backgroundColor: '#f472b6', color: '#fff',
                            fontWeight: '600', fontSize: '0.85rem', cursor: 'pointer'
                        }}><Plus size={16} /> New Pregnancy</button>
                    </div>

                    {showPregForm && (
                        <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '20px', marginBottom: '16px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                                <div>
                                    <CalendarPicker label="Last Period Date" required value={pregForm.lastPeriodDate} onChange={v => {
                                        const due = new Date(v);
                                        due.setDate(due.getDate() + 280);
                                        setPregForm(p => ({ ...p, lastPeriodDate: v, dueDate: due.toISOString().split('T')[0] }));
                                    }} accentColor="#f472b6" />
                                </div>
                                <div>
                                    <CalendarPicker label={pregForm.dueDate ? 'Estimated Due Date (auto-calculated)' : 'Estimated Due Date'} value={pregForm.dueDate} onChange={v => setPregForm(p => ({ ...p, dueDate: v }))} accentColor="#f472b6" />
                                </div>
                            </div>
                            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                                <button onClick={() => setShowPregForm(false)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                                <button onClick={handleCreatePregnancy} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#f472b6', color: '#fff', fontWeight: '600', cursor: 'pointer' }}>Start Tracking</button>
                            </div>
                        </div>
                    )}

                    {pregnancies.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '3rem', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
                            <Heart size={40} color="#f472b6" style={{ marginBottom: '12px', opacity: 0.5 }} />
                            <p style={{ color: 'var(--text-muted)', margin: 0 }}>No pregnancies tracked</p>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            {pregnancies.map(p => {
                                const week = getPregnancyWeek(p.dueDate);
                                const progress = p.isActive ? Math.min((week / 40) * 100, 100) : 100;
                                return (
                                    <div key={p.id} style={{
                                        padding: '20px', backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                                        border: '1px solid var(--border)'
                                    }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                                            <div>
                                                <span style={{ fontSize: '0.72rem', fontWeight: '600', color: p.isActive ? '#f472b6' : 'var(--text-dim)', textTransform: 'uppercase' }}>
                                                    {p.isActive ? `Week ${week} of 40` : `Completed — ${p.birthOutcome || ''}`}
                                                </span>
                                                <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)', marginTop: '2px' }}>
                                                    Due: {new Date(p.dueDate).toLocaleDateString()}
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                {p.isActive && (
                                                    <div style={{ fontSize: '2rem', fontWeight: '800', color: '#f472b6' }}>
                                                        {week}<span style={{ fontSize: '0.7rem', fontWeight: '600', color: 'var(--text-dim)' }}>/40w</span>
                                                    </div>
                                                )}
                                                {p.isActive && (
                                                    <button onClick={() => handleRecordBirth(p.id)} style={{
                                                        padding: '6px 14px', borderRadius: '8px', border: '1px solid rgba(34,197,94,0.3)',
                                                        background: 'none', color: '#22c55e', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                                        display: 'flex', alignItems: 'center', gap: '4px'
                                                    }}><Baby size={13} /> Record Birth</button>
                                                )}
                                                {confirmDeletePreg === p.id ? (
                                                    <div style={{ display: 'flex', gap: 4 }}>
                                                        <button onClick={() => handleDeletePregnancy(p.id)} style={{ padding: '4px 10px', borderRadius: 6, border: 'none', background: '#ef4444', color: '#fff', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer' }}>Delete</button>
                                                        <button onClick={() => setConfirmDeletePreg(null)} style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.7rem', cursor: 'pointer' }}>Cancel</button>
                                                    </div>
                                                ) : (
                                                    <button onClick={() => handleDeletePregnancy(p.id)} title="Delete" style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '4px' }}><Trash2 size={14} /></button>
                                                )}
                                            </div>
                                        </div>
                                        {/* Progress bar */}
                                        <div style={{ width: '100%', height: '6px', backgroundColor: 'rgba(244,114,182,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                                            <div style={{ width: `${p.isActive ? progress : 100}%`, height: '100%', backgroundColor: p.isActive ? '#f472b6' : '#22c55e', borderRadius: '3px', transition: 'width 300ms ease' }} />
                                        </div>

                                        {/* Trimester + Baby Size */}
                                        {p.isActive && week > 0 && (() => {
                                            const wd = getWeekData(week);
                                            return (
                                                <div style={{ display: 'flex', gap: '12px', marginTop: '12px', flexWrap: 'wrap' }}>
                                                    <div style={{ padding: '6px 12px', borderRadius: '8px', background: 'rgba(244,114,182,0.08)', border: '1px solid rgba(244,114,182,0.15)', fontSize: '0.75rem', fontWeight: 600, color: '#f472b6' }}>
                                                        {getTrimester(week)}
                                                    </div>
                                                    <div style={{ padding: '6px 12px', borderRadius: '8px', background: 'rgba(167,139,250,0.08)', border: '1px solid rgba(167,139,250,0.15)', fontSize: '0.75rem', color: 'var(--text-primary)' }}>
                                                        {wd.size}
                                                    </div>
                                                    <div style={{ padding: '6px 12px', borderRadius: '8px', background: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.12)', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                                        💡 {wd.ms}
                                                    </div>
                                                </div>
                                            );
                                        })()}

                                        {/* Completed Pregnancy Summary */}
                                        {!p.isActive && (() => {
                                            const journalLogs = Array.isArray(p.weeklyLogs) ? p.weeklyLogs.filter(l => !l._type) : [];
                                            const antenatalTracker = Array.isArray(p.weeklyLogs) ? p.weeklyLogs.filter(l => l._type === 'antenatal').pop() : null;
                                            const completedVisits = antenatalTracker?.completed?.length || 0;
                                            return (
                                                <div style={{ marginTop: '12px', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                                                    <div style={{ padding: '6px 12px', borderRadius: '8px', background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.15)', fontSize: '0.75rem', fontWeight: 600, color: '#22c55e' }}>
                                                        ✓ Completed
                                                    </div>
                                                    {p.lastPeriodDate && (
                                                        <div style={{ padding: '6px 12px', borderRadius: '8px', background: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.12)', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                                            LMP: {new Date(p.lastPeriodDate).toLocaleDateString()}
                                                        </div>
                                                    )}
                                                    {completedVisits > 0 && (
                                                        <div style={{ padding: '6px 12px', borderRadius: '8px', background: 'rgba(244,114,182,0.06)', border: '1px solid rgba(244,114,182,0.12)', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                                            📋 {completedVisits}/{ANTENATAL_SCHEDULE.length} antenatal visits
                                                        </div>
                                                    )}
                                                    {journalLogs.length > 0 && (
                                                        <div style={{ padding: '6px 12px', borderRadius: '8px', background: 'rgba(167,139,250,0.06)', border: '1px solid rgba(167,139,250,0.12)', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                                            📝 {journalLogs.length} journal entries
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })()}

                                        {/* Weekly Journal */}
                                        {(() => {
                                            const hasLogs = Array.isArray(p.weeklyLogs) && p.weeklyLogs.filter(l => !l._type).length > 0;
                                            if (!p.isActive && !hasLogs) return null;
                                            return (
                                                <div style={{ marginTop: '14px', borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Weekly Journal</span>
                                                        {p.isActive && (
                                                            <button onClick={() => setShowWeeklyLog(showWeeklyLog === p.id ? null : p.id)} style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid rgba(244,114,182,0.3)', background: 'none', color: '#f472b6', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' }}>
                                                                {showWeeklyLog === p.id ? 'Cancel' : '+ Log This Week'}
                                                            </button>
                                                        )}
                                                    </div>
                                                    {p.isActive && showWeeklyLog === p.id && (
                                                        <div style={{ background: 'rgba(244,114,182,0.04)', borderRadius: '8px', padding: '12px', marginBottom: '8px', border: '1px solid rgba(244,114,182,0.1)' }}>
                                                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                                                                <input value={weeklyForm.weight} onChange={e => setWeeklyForm(f => ({ ...f, weight: e.target.value }))} placeholder="Weight (kg)" style={inputStyle} />
                                                                <input value={weeklyForm.bloodPressure} onChange={e => setWeeklyForm(f => ({ ...f, bloodPressure: e.target.value }))} placeholder="BP (e.g. 120/80)" style={inputStyle} />
                                                                <input value={weeklyForm.symptoms} onChange={e => setWeeklyForm(f => ({ ...f, symptoms: e.target.value }))} placeholder="Symptoms" style={inputStyle} />
                                                            </div>
                                                            <div style={{ display: 'flex', gap: '8px' }}>
                                                                <div style={{ display: 'flex', gap: '4px' }}>
                                                                    {MOOD_OPTIONS.map(m => (
                                                                        <button key={m} onClick={() => setWeeklyForm(f => ({ ...f, mood: m }))} style={{
                                                                            padding: '4px 8px', borderRadius: '6px', fontSize: '0.75rem', cursor: 'pointer',
                                                                            border: weeklyForm.mood === m ? '2px solid #f472b6' : '1px solid var(--border)',
                                                                            backgroundColor: weeklyForm.mood === m ? 'rgba(244,114,182,0.1)' : 'transparent',
                                                                            color: weeklyForm.mood === m ? '#f472b6' : 'var(--text-muted)'
                                                                        }}>{MOOD_EMOJI[m]}</button>
                                                                    ))}
                                                                </div>
                                                                <input value={weeklyForm.notes} onChange={e => setWeeklyForm(f => ({ ...f, notes: e.target.value }))} placeholder="Notes..." style={{ ...inputStyle, flex: 1 }} />
                                                                <button onClick={() => handleLogWeekly(p.id)} style={{ padding: '8px 14px', borderRadius: '8px', border: 'none', background: '#f472b6', color: '#fff', fontWeight: 600, fontSize: '0.78rem', cursor: 'pointer', whiteSpace: 'nowrap' }}>Save</button>
                                                            </div>
                                                        </div>
                                                    )}
                                                    {Array.isArray(p.weeklyLogs) && p.weeklyLogs.filter(l => !l._type).length > 0 && (
                                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                                            {p.weeklyLogs.filter(l => !l._type).slice().reverse().slice(0, p.isActive ? 5 : 50).map((log, i) => (
                                                                <div key={i} style={{ display: 'flex', gap: '8px', alignItems: 'center', padding: '6px 10px', borderRadius: '6px', background: 'rgba(244,114,182,0.03)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                                                    <span style={{ fontWeight: 600, color: '#f472b6', minWidth: '40px' }}>W{log.week}</span>
                                                                    {log.weight && <span>⚖️ {log.weight}kg</span>}
                                                                    {log.bloodPressure && <span>🩺 {log.bloodPressure}</span>}
                                                                    {log.symptoms && <span>🤒 {log.symptoms}</span>}
                                                                    {log.notes && <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>📝 {log.notes}</span>}
                                                                    <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}>{log.date ? new Date(log.date).toLocaleDateString() : ''}</span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })()}

                                        {/* ═══ ANTENATAL CARE CARD ═══ */}
                                        {(() => {
                                            const completed = getAntenatalCompleted(p);
                                            const allVisitData = getAntenatalVisitData(p);
                                            const lmp = p.lastPeriodDate ? new Date(p.lastPeriodDate) : null;
                                            const completedCount = completed.length;
                                            const totalVisits = ANTENATAL_SCHEDULE.length;
                                            if (!p.isActive && completedCount === 0) return null;

                                            const nextVisit = p.isActive ? ANTENATAL_SCHEDULE.find(v => !completed.includes(v.week) && week <= v.week + 2) : null;
                                            const currentVisit = p.isActive ? ANTENATAL_SCHEDULE.find(v => week >= v.week && week < (ANTENATAL_SCHEDULE[ANTENATAL_SCHEDULE.indexOf(v) + 1]?.week || 42)) : null;

                                            return (
                                                <div style={{ marginTop: '16px', borderTop: '1px solid var(--border)', paddingTop: '14px' }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>📋 Antenatal Care Card</span>
                                                            <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{completedCount}/{totalVisits} visits completed</span>
                                                            <div style={{ width: '80px', height: '5px', borderRadius: '3px', background: 'rgba(244,114,182,0.1)', overflow: 'hidden' }}>
                                                                <div style={{ width: `${(completedCount / totalVisits) * 100}%`, height: '100%', background: '#22c55e', borderRadius: '3px', transition: 'width 300ms' }} />
                                                            </div>
                                                        </div>
                                                        <button onClick={() => setShowAllAntenatal(!showAllAntenatal)} style={{
                                                            padding: '4px 12px', borderRadius: '6px', border: '1px solid var(--border)',
                                                            background: 'none', color: showAllAntenatal ? '#f472b6' : 'var(--text-muted)',
                                                            fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer',
                                                            display: 'flex', alignItems: 'center', gap: '4px'
                                                        }}>
                                                            {showAllAntenatal ? <><ChevronUp size={12} /> Hide Schedule</> : <><ChevronDown size={12} /> Show All Visits</>}
                                                        </button>
                                                    </div>

                                                    {!showAllAntenatal && !p.isActive && completedCount > 0 && (
                                                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', padding: '8px 14px', borderRadius: '8px', background: 'rgba(34,197,94,0.04)', border: '1px solid rgba(34,197,94,0.1)' }}>
                                                            ✓ {completedCount} visits completed during this pregnancy. <span onClick={() => setShowAllAntenatal(true)} style={{ color: '#f472b6', cursor: 'pointer', fontWeight: 600 }}>View details →</span>
                                                        </div>
                                                    )}
                                                    {!showAllAntenatal && p.isActive && (nextVisit || currentVisit) && (() => {
                                                        const visit = nextVisit || currentVisit;
                                                        const isDone = completed.includes(visit.week);
                                                        const isCurrent = week >= visit.week && week < (ANTENATAL_SCHEDULE[ANTENATAL_SCHEDULE.indexOf(visit) + 1]?.week || 42);
                                                        const visitDate = lmp ? new Date(new Date(lmp).getTime() + visit.week * 7 * 24 * 60 * 60 * 1000) : null;
                                                        return (
                                                            <div style={{
                                                                borderRadius: '10px', padding: '12px 16px',
                                                                border: `1px solid ${isCurrent ? 'rgba(244,114,182,0.3)' : 'var(--border)'}`,
                                                                background: isCurrent ? 'rgba(244,114,182,0.04)' : 'transparent',
                                                                display: 'flex', alignItems: 'center', gap: '12px'
                                                            }}>
                                                                <button onClick={() => handleToggleAntenatal(p.id, visit.week)} style={{
                                                                    width: 22, height: 22, borderRadius: '6px', flexShrink: 0,
                                                                    border: isDone ? '2px solid #22c55e' : '2px solid var(--border)',
                                                                    background: isDone ? 'rgba(34,197,94,0.15)' : 'transparent',
                                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                                    cursor: 'pointer', padding: 0, color: '#22c55e'
                                                                }}>
                                                                    {isDone && <Check size={13} />}
                                                                </button>
                                                                <div style={{ flex: 1 }}>
                                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#f472b6' }}>Week {visit.week}</span>
                                                                        <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)' }}>{visit.label}</span>
                                                                        {visit.milestone && <span style={{ fontSize: '0.58rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(245,158,11,0.1)', color: '#f59e0b', fontWeight: 700 }}>Key</span>}
                                                                        {isCurrent && <span style={{ fontSize: '0.58rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(244,114,182,0.15)', color: '#f472b6', fontWeight: 700 }}>Current</span>}
                                                                    </div>
                                                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                                                                        {visit.checks.slice(0, 3).join(' · ')}{visit.tests.length > 0 ? ` · ${visit.tests[0]}` : ''}{visit.scan ? ` · 📸 ${visit.scan}` : ''}
                                                                    </div>
                                                                </div>
                                                                {visitDate && <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>{visitDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>}
                                                                <button onClick={() => expandVisitForEdit(p.id, visit.week, visit)} style={{
                                                                    padding: '4px 10px', borderRadius: '6px', border: '1px solid rgba(244,114,182,0.3)',
                                                                    background: 'none', color: '#f472b6', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer'
                                                                }}>Fill</button>
                                                            </div>
                                                        );
                                                    })()}

                                                    {/* Full Schedule */}
                                                    {showAllAntenatal && (
                                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                                            {ANTENATAL_SCHEDULE.map((visit, vi) => {
                                                                const isDone = completed.includes(visit.week);
                                                                const isCurrent = week >= visit.week && week < (ANTENATAL_SCHEDULE[vi + 1]?.week || 42);
                                                                const isPast = week > visit.week && !isDone;
                                                                const visitDate = lmp ? new Date(new Date(lmp).getTime() + visit.week * 7 * 24 * 60 * 60 * 1000) : null;
                                                                const isExpanded = expandedVisit?.pregId === p.id && expandedVisit?.week === visit.week;
                                                                const savedData = allVisitData[visit.week] || {};
                                                                const hasSavedData = Object.keys(savedData).filter(k => k !== 'savedAt' && savedData[k]).length > 0;
                                                                const allFields = [...visit.checks, ...visit.tests, ...(visit.scan ? [visit.scan] : [])];

                                                                return (
                                                                    <div key={visit.week} style={{
                                                                        borderRadius: '10px',
                                                                        border: `1px solid ${isDone ? 'rgba(34,197,94,0.2)' : isCurrent ? 'rgba(244,114,182,0.3)' : 'var(--border)'}`,
                                                                        background: isDone ? 'rgba(34,197,94,0.04)' : isCurrent ? 'rgba(244,114,182,0.04)' : 'transparent',
                                                                        opacity: (!isDone && !isCurrent && week < visit.week) ? 0.6 : 1,
                                                                        transition: 'all 150ms ease', overflow: 'hidden'
                                                                    }}>
                                                                        <div style={{ display: 'flex', gap: '10px', padding: '10px 14px', alignItems: 'center' }}>
                                                                            <button onClick={() => handleToggleAntenatal(p.id, visit.week)} style={{
                                                                                width: 22, height: 22, borderRadius: '6px', flexShrink: 0,
                                                                                border: isDone ? '2px solid #22c55e' : '2px solid var(--border)',
                                                                                background: isDone ? 'rgba(34,197,94,0.15)' : 'transparent',
                                                                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                                                cursor: 'pointer', padding: 0, color: '#22c55e'
                                                                            }}>
                                                                                {isDone && <Check size={13} />}
                                                                            </button>
                                                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px' }}>
                                                                                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: isDone ? '#22c55e' : isCurrent ? '#f472b6' : 'var(--text-primary)' }}>Week {visit.week}</span>
                                                                                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>{visit.label}</span>
                                                                                    {visit.milestone && <span style={{ fontSize: '0.58rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(245,158,11,0.1)', color: '#f59e0b', fontWeight: 700, textTransform: 'uppercase' }}>Key</span>}
                                                                                    {isCurrent && <span style={{ fontSize: '0.58rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(244,114,182,0.15)', color: '#f472b6', fontWeight: 700 }}>Current</span>}
                                                                                    {isPast && !isDone && <span style={{ fontSize: '0.58rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(239,68,68,0.1)', color: '#ef4444', fontWeight: 700 }}>Overdue</span>}
                                                                                </div>
                                                                                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                                                                                    {allFields.map((f, fi) => {
                                                                                        const val = savedData[f];
                                                                                        const isCheck = visit.checks.includes(f);
                                                                                        const isTest = visit.tests.includes(f);
                                                                                        return (
                                                                                            <span key={fi} style={{
                                                                                                fontSize: '0.65rem', padding: '2px 7px', borderRadius: '4px', cursor: 'pointer',
                                                                                                background: val ? 'rgba(34,197,94,0.08)' : isCheck ? 'rgba(59,130,246,0.06)' : isTest ? 'rgba(167,139,250,0.08)' : 'rgba(244,114,182,0.08)',
                                                                                                color: val ? '#22c55e' : isCheck ? 'var(--text-muted)' : isTest ? '#a78bfa' : '#f472b6',
                                                                                                border: `1px solid ${val ? 'rgba(34,197,94,0.2)' : isCheck ? 'rgba(59,130,246,0.1)' : isTest ? 'rgba(167,139,250,0.12)' : 'rgba(244,114,182,0.12)'}`,
                                                                                                fontWeight: val ? 600 : 400
                                                                                            }} onClick={() => expandVisitForEdit(p.id, visit.week, visit)}>
                                                                                                {isTest && !val ? '🧪 ' : ''}{f === visit.scan && !val ? '📸 ' : ''}{val ? `✓ ${f}: ${val}` : f}
                                                                                            </span>
                                                                                        );
                                                                                    })}
                                                                                </div>
                                                                            </div>
                                                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px', flexShrink: 0 }}>
                                                                                {visitDate && <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}>{visitDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>}
                                                                                <button onClick={() => isExpanded ? setExpandedVisit(null) : expandVisitForEdit(p.id, visit.week, visit)} style={{
                                                                                    padding: '2px 8px', borderRadius: '4px', border: '1px solid var(--border)',
                                                                                    background: 'none', color: isExpanded ? '#f472b6' : 'var(--text-dim)',
                                                                                    fontSize: '0.62rem', fontWeight: 600, cursor: 'pointer'
                                                                                }}>{isExpanded ? 'Close' : hasSavedData ? 'Edit' : 'Fill'}</button>
                                                                            </div>
                                                                        </div>
                                                                        {/* Expanded Edit Form */}
                                                                        {isExpanded && (
                                                                            <div style={{ padding: '0 14px 14px', borderTop: '1px solid var(--border)' }}>
                                                                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '8px', paddingTop: '10px' }}>
                                                                                    {allFields.map((f, fi) => (
                                                                                        <div key={fi}>
                                                                                            <label style={{ display: 'block', fontSize: '0.65rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '2px' }}>{f}</label>
                                                                                            <input
                                                                                                value={visitValues[f] || ''}
                                                                                                onChange={e => setVisitValues(v => ({ ...v, [f]: e.target.value }))}
                                                                                                placeholder={f === 'Weight' ? 'e.g. 72 kg' : f === 'BP' ? 'e.g. 120/80' : f === 'Fundal height' ? 'e.g. 28 cm' : f === 'Fetal heart rate' ? 'e.g. 145 bpm' : 'Result / Notes'}
                                                                                                style={{ ...inputStyle, padding: '6px 10px', fontSize: '0.78rem' }}
                                                                                            />
                                                                                        </div>
                                                                                    ))}
                                                                                </div>
                                                                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
                                                                                    <button onClick={() => setExpandedVisit(null)} style={{ padding: '5px 14px', borderRadius: '6px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
                                                                                    <button onClick={() => handleSaveVisitData(p.id, visit.week)} style={{ padding: '5px 14px', borderRadius: '6px', border: 'none', background: '#22c55e', color: '#fff', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}>Save Visit Data</button>
                                                                                </div>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* ============================ BABY TAB ============================ */}
            {tab === 'baby' && (
                <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)' }}>Baby Profiles</h3>
                        <button onClick={() => setShowBabyForm(!showBabyForm)} style={{
                            display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px',
                            borderRadius: '8px', border: 'none', backgroundColor: '#a78bfa', color: '#fff',
                            fontWeight: '600', fontSize: '0.85rem', cursor: 'pointer'
                        }}><Plus size={16} /> Add Baby</button>
                    </div>

                    {showBabyForm && (
                        <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '20px', marginBottom: '16px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Name *</label>
                                    <input value={babyForm.name} onChange={e => setBabyForm(p => ({ ...p, name: e.target.value }))} style={inputStyle} placeholder="Baby's name" />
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
                            <p style={{ color: 'var(--text-muted)', margin: 0 }}>No babies added yet</p>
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
                                                        {getBabyAge(baby.dateOfBirth)} old · Born {new Date(baby.dateOfBirth).toLocaleDateString()}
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
            )}
        </div>
    );
};

export default WomensHealthPage;
