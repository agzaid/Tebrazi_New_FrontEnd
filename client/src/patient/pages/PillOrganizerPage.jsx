import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Pill, Check, X, Plus, Minus, Users, CalendarCheck, LayoutGrid, PlusCircle,
    Sunrise, Sun, Sunset, Moon, Trash2, AlarmClock, Pencil, BellRing, BellOff,
} from 'lucide-react';
import patientApi from '../patientApi';
import toast from '../../utils/toast';
import LoadingSpinner from '../../components/LoadingSpinner';
import MedicationAttachmentTile from '../components/MedicationAttachmentTile';
import {
    ATTACHMENT_ACCEPT, attachmentKey, useMedicationAttachments, useObjectUrl,
} from '../medicationAttachments';
import { ALARM_SETTING_KEY, ALARM_CHANGED_EVENT, isAlarmEnabled } from '../components/DoseAlarm';

const TEAL = '#0f9d8a';
const TEAL_BG = 'rgba(15,157,138,0.12)';
const AMBER = '#f59e0b';
const AMBER_BG = 'rgba(245,158,11,0.12)';

/** The four times of day the organiser groups doses by. `time` is the default dose time. */
const SLOTS = [
    { id: 'morning', label: 'Morning', short: 'AM', time: '08:00', icon: Sunrise },
    { id: 'noon', label: 'Noon', short: 'Noon', time: '13:00', icon: Sun },
    { id: 'evening', label: 'Evening', short: 'PM', time: '20:00', icon: Sunset },
    { id: 'bedtime', label: 'Bedtime', short: 'Bed', time: '22:30', icon: Moon },
];
const SLOT_BY_ID = Object.fromEntries(SLOTS.map(s => [s.id, s]));

const FORMS = ['tablet', 'capsule', 'liquid', 'injection'];
const FOODS = [['BEFORE', 'Before'], ['WITH', 'With'], ['AFTER', 'After']];
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const pad = (n) => String(n).padStart(2, '0');
/** Local calendar day as yyyy-MM-dd — the key the server stores a dose answer under. */
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const timeKey = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const clock = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
};

const slotOf = (hhmm) => {
    const h = Number(hhmm.split(':')[0]);
    if (h >= 4 && h < 11) return 'morning';
    if (h >= 11 && h < 16) return 'noon';
    if (h >= 16 && h < 21) return 'evening';
    return 'bedtime';
};

const stepperButton = {
    width: 36, height: 36, padding: 0, borderRadius: '50%', border: `1.5px solid ${TEAL}`,
    background: 'none', color: TEAL, cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
};

const parseNotes = (notes) => {
    try { return notes ? JSON.parse(notes) : {}; } catch { return {}; }
};

/** Monday of the week containing `d`, at local midnight. */
const startOfWeek = (d) => {
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return start;
};

const card = {
    backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 16,
};
const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)',
    backgroundColor: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.9rem',
    outline: 'none', boxSizing: 'border-box',
};
const chip = (active) => ({
    padding: '8px 16px', borderRadius: 20, fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
    border: `1.5px solid ${active ? TEAL : 'var(--border)'}`,
    backgroundColor: active ? TEAL : 'transparent',
    color: active ? '#fff' : 'var(--text-main)',
});

const emptyForm = {
    drugName: '', strength: '', form: 'tablet', slots: { morning: false, noon: false, evening: false, bedtime: false },
    times: Object.fromEntries(SLOTS.map(s => [s.id, s.time])),
    food: 'WITH', pills: 1, subprofileId: '', existing: false,
    // A picture picked in this form is staged, not uploaded: the drug name it must be filed
    // under is not final until Save.
    photoFile: null, removePhoto: false,
};

/**
 * PillOrganizerPage — the patient's daily medication box.
 *
 * The schedule is the patient's ACTIVE medication reminders (`/reminders`); every dose of every
 * day is one of those reminders on one calendar day. What this page adds is the answer to each
 * dose — taken or skipped — kept by `/pill-organizer/doses`, which is what makes "Today", the
 * weekly box and the adherence figure possible.
 */
const PillOrganizerPage = () => {
    const { t } = useTranslation();

    const [view, setView] = useState('today'); // today | box | add
    const [reminders, setReminders] = useState([]);
    const [logs, setLogs] = useState([]);
    const [family, setFamily] = useState([]);
    // '' = me, otherwise a subprofile id. Remembered, so a refresh does not flip back to "Me"
    // and make a family member's medications look like they vanished.
    const [member, setMember] = useState(() => localStorage.getItem('pillOrganizerMember') || '');
    const [loading, setLoading] = useState(true);
    const [alarmOn, setAlarmOn] = useState(isAlarmEnabled);
    const [busy, setBusy] = useState(null);
    const [error, setError] = useState('');
    const [form, setForm] = useState(emptyForm);
    const [saving, setSaving] = useState(false);
    const [now, setNow] = useState(() => new Date());
    // Medicine photos/files: the rows and their object URLs live in the shared hook, so the
    // Prescriptions page shows exactly what this one shows.
    const attachments = useMedicationAttachments();
    const photoInput = useRef(null);
    const stagedPhotoInput = useRef(null);
    const pendingPhoto = useRef(null);

    const weekStart = useMemo(() => startOfWeek(now), [now]);
    const weekDays = useMemo(
        () => Array.from({ length: 7 }, (_, i) => new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i)),
        [weekStart],
    );
    const fromDay = dayKey(weekDays[0]);
    const toDay = dayKey(weekDays[6]);
    const today = dayKey(now);

    // A minute tick keeps "upcoming" turning into "missed" and the next-dose card current.
    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 60000);
        return () => clearInterval(timer);
    }, []);

    const load = useCallback(async () => {
        try {
            const [rem, dose, fam] = await Promise.all([
                patientApi.get('/reminders', { params: { type: 'MEDICATION', status: 'ACTIVE' } }),
                patientApi.get('/pill-organizer/doses', { params: { from: fromDay, to: toDay } }),
                patientApi.get('/family'),
            ]);
            setReminders((rem.data || []).filter(r => r.drugName));
            setLogs(dose.data || []);
            setFamily((fam.data || []).filter(m => m.relation !== 'SELF'));
            setError('');
        } catch (err) {
            setError(err.response?.data?.error || t('organizer.loadFailed', 'Failed to load your pill organiser'));
        } finally {
            setLoading(false);
        }
    }, [fromDay, toDay, t]);

    useEffect(() => { load(); }, [load]);

    // ── Medicine photos/files ────────────────────────────────────────────────
    // The rows and their object URLs come from the shared hook; these wrappers add this page's
    // toasts and error banner around it.
    const photoFor = attachments.find;
    const photoUrlFor = (drug, subprofileId) =>
        attachments.urlFor(attachments.find(drug, subprofileId));

    /** A photo or file picked for a row is uploaded at once — the drug is already known. */
    const uploadPhoto = async (file, drugName, subprofileId) => {
        try {
            const saved = await attachments.upload(file, drugName, subprofileId);
            toast.success(t('organizer.photoSaved', `Photo/file saved for ${saved.drugName}`));
            return saved;
        } catch (err) {
            setError(err.response?.data?.error
                || t('organizer.photoFailed', 'Could not upload the photo/file'));
            return null;
        }
    };

    const removePhoto = async (photo) => {
        if (!photo) return;
        try {
            await attachments.remove(photo);
            toast.success(t('organizer.photoRemoved', 'Photo/file removed'));
        } catch (err) {
            setError(err.response?.data?.error
                || t('organizer.photoRemoveFailed', 'Could not remove the photo/file'));
        }
    };

    /** Opens the file picker for one row, remembering which drug the chosen file belongs to. */
    const pickPhoto = (drugName, subprofileId) => {
        pendingPhoto.current = { drugName, subprofileId: subprofileId || '' };
        photoInput.current?.click();
    };

    const handlePhotoPick = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = ''; // choosing the same file again must still fire onChange
        const target = pendingPhoto.current;
        if (!file || !target) return;
        await uploadPhoto(file, target.drugName, target.subprofileId);
    };

    // The Add form stages its file: the drug name is typed there, not picked.
    const stagedUrl = useObjectUrl(form.photoFile);

    const handleStagedPhotoPick = (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setForm(f => ({ ...f, photoFile: file, removePhoto: false }));
    };

    const clearFormPhoto = () => {
        setForm(f => ({
            ...f,
            photoFile: null,
            // Only an already-stored file needs deleting on save.
            removePhoto: !f.photoFile && !!photoFor(f.drugName.trim(), f.subprofileId),
        }));
    };


    useEffect(() => { localStorage.setItem('pillOrganizerMember', member); }, [member]);

    // First load only: if the remembered person has nothing in the box but someone else does,
    // show that person instead of an empty page.
    const autoPicked = useRef(false);
    useEffect(() => {
        if (loading || autoPicked.current) return;
        autoPicked.current = true;
        if (reminders.length > 0 && !reminders.some(r => (r.subprofileId || '') === member)) {
            setMember(reminders[0].subprofileId || '');
        }
    }, [loading, reminders, member]);

    const logByDose = useMemo(() => {
        const map = new Map();
        logs.forEach(l => map.set(`${l.reminderId}|${l.day}`, l));
        return map;
    }, [logs]);

    // The doses of one day for the selected person: one entry per medication reminder.
    const dosesFor = useCallback((day) => {
        const key = dayKey(day);
        return reminders
            .filter(r => (r.subprofileId || '') === member && key >= dayKey(new Date(r.createdAt)))
            .map(r => {
                const at = new Date(r.remindAt);
                const time = timeKey(at);
                const log = logByDose.get(`${r.id}|${key}`);
                const scheduledAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), at.getHours(), at.getMinutes());
                const meta = parseNotes(r.notes);
                let status;
                if (log) status = log.status === 'TAKEN' ? 'taken' : 'skipped';
                else status = scheduledAt > now ? 'upcoming' : 'missed';
                return {
                    reminder: r, day: key, time, slot: slotOf(time), status,
                    drug: r.drugName, dosage: r.dosage, pills: meta.pillsPerDose, form: meta.form, food: meta.food,
                };
            })
            .sort((a, b) => a.time.localeCompare(b.time));
    }, [reminders, member, logByDose, now]);

    const todayDoses = useMemo(() => dosesFor(now), [dosesFor, now]);

    // Doses sharing a time-of-day slot are taken together, as in a physical organiser.
    const todaySlots = useMemo(() => {
        const bySlot = new Map();
        todayDoses.forEach(d => {
            const g = bySlot.get(d.slot) || { slot: d.slot, time: d.time, doses: [] };
            g.time = g.time < d.time ? g.time : d.time;
            g.doses.push(d);
            bySlot.set(d.slot, g);
        });
        return SLOTS.map(s => bySlot.get(s.id)).filter(Boolean);
    }, [todayDoses]);

    const slotState = (group) => {
        if (group.doses.every(d => d.status === 'taken')) return 'taken';
        if (group.doses.every(d => d.status === 'taken' || d.status === 'skipped')) return 'skipped';
        return group.doses.some(d => d.status === 'missed') ? 'overdue' : 'upcoming';
    };

    const nextSlot = todaySlots.find(g => ['overdue', 'upcoming'].includes(slotState(g)));
    const takenToday = todayDoses.filter(d => d.status === 'taken').length;

    const answer = async (doses, status) => {
        const key = doses.map(d => d.reminder.id).join(',');
        setBusy(key);
        try {
            const saved = await Promise.all(doses.map(d => status === null
                ? patientApi.delete('/pill-organizer/doses', { params: { reminderId: d.reminder.id, day: d.day } }).then(() => null)
                : patientApi.put('/pill-organizer/doses', {
                    reminderId: d.reminder.id, day: d.day, scheduledTime: d.time, status,
                }).then(res => res.data)));

            setLogs(prev => {
                const gone = new Set(doses.map(d => `${d.reminder.id}|${d.day}`));
                const kept = prev.filter(l => !gone.has(`${l.reminderId}|${l.day}`));
                return [...kept, ...saved.filter(Boolean)];
            });
        } catch (err) {
            setError(err.response?.data?.error || t('organizer.logFailed', 'Could not save that dose'));
        } finally {
            setBusy(null);
        }
    };

    // ── My box: the week grid ────────────────────────────────────────────────
    const weekGrid = useMemo(() => weekDays.map(day => dosesFor(day)), [weekDays, dosesFor]);
    const usedSlots = SLOTS.filter(s => weekGrid.some(doses => doses.some(d => d.slot === s.id)));

    const cellState = (doses) => {
        if (doses.length === 0) return 'none';
        if (doses.every(d => d.status === 'taken')) return 'taken';
        if (doses.some(d => d.status === 'missed' || d.status === 'skipped')) return 'missed';
        return 'upcoming';
    };

    const weekDoses = weekGrid.flat();
    const takenWeek = weekDoses.filter(d => d.status === 'taken').length;
    const missedWeek = weekDoses.filter(d => d.status === 'missed' || d.status === 'skipped').length;
    const adherence = takenWeek + missedWeek > 0 ? Math.round((takenWeek / (takenWeek + missedWeek)) * 100) : null;

    // The box's contents: one row per drug, with its dose times.
    const boxItems = useMemo(() => {
        const map = new Map();
        reminders.filter(r => (r.subprofileId || '') === member).forEach(r => {
            const item = map.get(r.drugName) || { drug: r.drugName, dosage: r.dosage, reminders: [], times: [] };
            item.reminders.push(r);
            item.times.push(timeKey(new Date(r.remindAt)));
            map.set(r.drugName, item);
        });
        map.forEach(i => i.times.sort());
        return [...map.values()];
    }, [reminders, member]);

    const removeFromBox = async (item) => {
        setBusy(item.drug);
        try {
            await Promise.all(item.reminders.map(r => patientApi.put(`/reminders/${r.id}/dismiss`)));
            toast.success(t('organizer.removed', `${item.drug} removed from the box`));
            await load();
        } catch (err) {
            setError(err.response?.data?.error || t('organizer.removeFailed', 'Failed to remove the medication'));
        } finally {
            setBusy(null);
        }
    };

    // ── Add medication ───────────────────────────────────────────────────────
    const chosenSlots = SLOTS.filter(s => form.slots[s.id]);

    // Every medication switched on from the Prescriptions bell, for everyone in the family.
    const addedMeds = useMemo(() => {
        const map = new Map();
        reminders.forEach(r => {
            const key = `${r.subprofileId || ''}|${r.drugName}`;
            const item = map.get(key) || { key, drug: r.drugName, dosage: r.dosage, subprofileId: r.subprofileId || '', reminders: [] };
            item.reminders.push(r);
            map.set(key, item);
        });
        return [...map.values()];
    }, [reminders]);

    /** Loads a bell-added medication into the form so its slots, times and details can be set. */
    const pickAdded = (item) => {
        const slots = { morning: false, noon: false, evening: false, bedtime: false };
        const times = { ...emptyForm.times };
        item.reminders.forEach(r => {
            const time = timeKey(new Date(r.remindAt));
            const slot = slotOf(time);
            slots[slot] = true;
            times[slot] = time;
        });
        const meta = parseNotes(item.reminders[0].notes);
        setForm({
            ...emptyForm, slots, times, existing: true,
            drugName: item.drug, strength: item.dosage || '', subprofileId: item.subprofileId,
            form: meta.form || 'tablet', food: meta.food || 'WITH', pills: meta.pillsPerDose || 1,
        });
    };
    const canSave = form.drugName.trim() && chosenSlots.length > 0 && !saving;
    const save = async () => {
        if (!canSave) return;
        setSaving(true);
        try {
            const dosage = form.strength.trim() || null;
            const subprofileId = form.subprofileId || null;
            const frequency = `${chosenSlots.length} time${chosenSlots.length === 1 ? '' : 's'} daily`;

            // A medication picked from the grid is already on the records; only its schedule changes.
            if (!form.existing) {
                await patientApi.post('/medications', {
                    drugName: form.drugName.trim(), dosage, frequency, subprofileId,
                });
            }

            await patientApi.post('/reminders/medication-schedule', {
                drugName: form.drugName.trim(),
                dosage: dosage || '',
                frequency,
                subprofileId,
                doseTimes: chosenSlots.map(s => form.times[s.id]),
                utcOffsetMinutes: new Date().getTimezoneOffset(),
                form: form.form,
                pillsPerDose: form.pills,
                food: form.food,
            });

            // The picture follows the medication it belongs to: the server files it under
            // (person, drug), and the drug name is only final here.
            const savedDrug = form.drugName.trim();
            const existingPhoto = photoFor(savedDrug, subprofileId);
            if (form.photoFile) await uploadPhoto(form.photoFile, savedDrug, subprofileId);
            else if (form.removePhoto && existingPhoto) await removePhoto(existingPhoto);

            toast.success(t('organizer.saved', `${form.drugName.trim()} added to your box`));
            setMember(form.subprofileId);
            setForm(emptyForm);
            setView('today');
            await load();
        } catch (err) {
            setError(err.response?.data?.error || t('organizer.saveFailed', 'Failed to save the medication'));
        } finally {
            setSaving(false);
        }
    };

    const formDrugName = form.drugName.trim();
    const formStoredPhoto = photoFor(formDrugName, form.subprofileId);
    const formPhotoPreview = stagedUrl || (form.removePhoto ? null : photoUrlFor(formDrugName, form.subprofileId));

    if (loading) return <LoadingSpinner message={t('organizer.loading', 'Loading your pill organiser...')} />;

    const memberName = member ? family.find(m => m.id === member)?.name : null;
    const toggleAlarm = () => {
        const next = !alarmOn;
        localStorage.setItem(ALARM_SETTING_KEY, next ? 'on' : 'off');
        setAlarmOn(next);
        window.dispatchEvent(new Event(ALARM_CHANGED_EVENT));
        // Browser pop-ups (for when this tab is in the background) need a one-off permission.
        if (next && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
        toast.info(next ? t('organizer.alarmEnabled', 'Alarm on — it will ring when a dose is due') : t('organizer.alarmDisabled', 'Alarm off'));
    };

    const doseLine = (d) => [
        d.drug, d.dosage, d.pills ? `× ${d.pills}` : null,
    ].filter(Boolean).join(' ');

    return (
        <div style={{ padding: '2rem', maxWidth: 720, margin: '0 auto' }}>
            <input ref={photoInput} type="file" accept={ATTACHMENT_ACCEPT}
                onChange={handlePhotoPick} style={{ display: 'none' }} />
            <input ref={stagedPhotoInput} type="file" accept={ATTACHMENT_ACCEPT}
                onChange={handleStagedPhotoPick} style={{ display: 'none' }} />
            <div style={{ marginBottom: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
                <div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        {now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
                    </div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-main)', margin: '2px 0 0' }}>
                        {t('organizer.title', 'Pill Organiser')}
                    </h1>
                </div>
                <button onClick={toggleAlarm} title={t('organizer.alarmHint', 'Rings with sound when a dose is due, while the app is open')} style={{
                    display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 20, cursor: 'pointer',
                    fontWeight: 700, fontSize: '0.8rem',
                    border: `1.5px solid ${alarmOn ? TEAL : 'var(--border)'}`,
                    backgroundColor: alarmOn ? TEAL_BG : 'transparent', color: alarmOn ? TEAL : 'var(--text-muted)',
                }}>
                    {alarmOn ? <BellRing size={15} /> : <BellOff size={15} />}
                    {alarmOn ? t('organizer.alarmOn', 'Alarm on') : t('organizer.alarmOff', 'Alarm off')}
                </button>
            </div>

            {/* Whose box */}
            {family.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
                    <Users size={14} color="var(--text-muted)" />
                    <button onClick={() => setMember('')} style={chip(member === '')}>{t('rx.self', 'Me')}</button>
                    {family.map(m => (
                        <button key={m.id} onClick={() => setMember(m.id)} style={chip(member === m.id)}>{m.name}</button>
                    ))}
                </div>
            )}

            {/* View switch */}
            <div style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 14, backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', marginBottom: 18 }}>
                {[['today', CalendarCheck, t('organizer.today', 'Today')],
                  ['box', LayoutGrid, t('organizer.myBox', 'My box')],
                  ['add', PlusCircle, t('organizer.add', 'Add')]].map(([id, Icon, label]) => (
                    <button key={id} onClick={() => setView(id)} style={{
                        flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                        padding: '9px 0', borderRadius: 10, border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem',
                        backgroundColor: view === id ? TEAL_BG : 'transparent', color: view === id ? TEAL : 'var(--text-muted)',
                    }}><Icon size={15} /> {label}</button>
                ))}
            </div>

            {error && (
                <div style={{ padding: 12, backgroundColor: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', borderRadius: 8, color: '#fca5a5', marginBottom: 16, fontSize: '0.9rem' }}>
                    {error}
                    <button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button>
                </div>
            )}

            {/* ═════════ TODAY ═════════ */}
            {view === 'today' && (
                todaySlots.length === 0 ? (
                    <div style={{ ...card, textAlign: 'center', padding: '3rem 1.5rem' }}>
                        <Pill size={44} color="var(--text-muted)" style={{ marginBottom: 12 }} />
                        <h3 style={{ color: 'var(--text-main)', margin: '0 0 6px' }}>
                            {memberName ? t('organizer.emptyFor', `Nothing scheduled for ${memberName}`) : t('organizer.empty', 'Your box is empty')}
                        </h3>
                        <p style={{ color: 'var(--text-muted)', margin: '0 0 16px', fontSize: '0.9rem' }}>
                            {t('organizer.emptyHint', 'Add a medication and choose when you take it.')}
                        </p>
                        <button onClick={() => { setForm(f => ({ ...f, subprofileId: member })); setView('add'); }} style={{ ...chip(true), padding: '10px 22px' }}>
                            {t('organizer.addMedication', 'Add medication')}
                        </button>
                    </div>
                ) : (
                    <>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                            <div style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: 'var(--border)', overflow: 'hidden', marginRight: 12 }}>
                                <div style={{ width: `${(takenToday / todayDoses.length) * 100}%`, height: '100%', backgroundColor: TEAL, transition: 'width 200ms' }} />
                            </div>
                            <span style={{ padding: '4px 12px', borderRadius: 14, backgroundColor: TEAL_BG, color: TEAL, fontSize: '0.78rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                {takenToday} {t('organizer.of', 'of')} {todayDoses.length} {t('organizer.taken', 'taken')}
                            </span>
                        </div>

                        {nextSlot ? (
                            <div style={{ borderRadius: 20, padding: 22, marginBottom: 20, background: 'linear-gradient(135deg, #0f766e, #115e59)', color: '#fff' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', letterSpacing: '0.08em', fontWeight: 700, opacity: 0.85 }}>
                                    <span>{slotState(nextSlot) === 'overdue' ? t('organizer.overdue', 'OVERDUE') : t('organizer.nextDose', 'NEXT DOSE')}</span>
                                    <span style={{ padding: '4px 12px', borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)' }}>{clock(nextSlot.time)}</span>
                                </div>
                                <div style={{ fontSize: '1.7rem', fontWeight: 800, margin: '10px 0' }}>{SLOT_BY_ID[nextSlot.slot].label}</div>
                                {nextSlot.doses.map(d => {
                                    const attachment = photoFor(d.drug, d.reminder.subprofileId);
                                    return (
                                    <div key={d.reminder.id} style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '6px 0', fontSize: '0.95rem' }}>
                                        <MedicationAttachmentTile
                                            attachment={attachment}
                                            url={attachments.urlFor(attachment)}
                                            size={30}
                                            busy={attachments.busy === attachmentKey(d.drug, d.reminder.subprofileId)}
                                            title={attachment
                                                ? t('organizer.photoOpen', 'Open the photo/file')
                                                : t('organizer.photoHint', 'Add or change the photo/file for this medicine')}
                                            onPick={() => pickPhoto(d.drug, d.reminder.subprofileId)}
                                            onOpen={() => attachments.open(attachment)}
                                        />
                                        <span>{doseLine(d)}</span>
                                        {d.food && <span style={{ opacity: 0.75, fontSize: '0.78rem' }}>· {FOODS.find(f => f[0] === d.food)?.[1].toLowerCase()} food</span>}
                                    </div>
                                    );
                                })}
                                <button disabled={busy !== null} onClick={() => answer(nextSlot.doses.filter(d => d.status !== 'taken'), 'TAKEN')} style={{
                                    width: '100%', marginTop: 16, padding: '13px 0', borderRadius: 14, border: 'none', cursor: 'pointer',
                                    backgroundColor: '#fff', color: '#0f766e', fontWeight: 800, fontSize: '0.95rem',
                                }}>{t('organizer.markTaken', 'Mark as taken')}</button>
                            </div>
                        ) : (
                            <div style={{ ...card, padding: 20, marginBottom: 20, textAlign: 'center', color: TEAL, fontWeight: 700 }}>
                                <Check size={20} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                                {t('organizer.allDone', 'All done for today')}
                            </div>
                        )}

                        <h3 style={{ color: 'var(--text-main)', fontSize: '1rem', margin: '0 0 10px' }}>{t('organizer.schedule', "Today's schedule")}</h3>
                        <div style={{ display: 'grid', gap: 10 }}>
                            {todaySlots.map(group => {
                                const state = slotState(group);
                                const slot = SLOT_BY_ID[group.slot];
                                const key = group.doses.map(d => d.reminder.id).join(',');
                                const SlotIcon = slot.icon;
                                return (
                                    <div key={group.slot} style={{ ...card, display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px',
                                        borderColor: state === 'overdue' ? 'rgba(245,158,11,0.5)' : 'var(--border)' }}>
                                        <div style={{ minWidth: 84 }}>
                                            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{clock(group.time)}</div>
                                            <div style={{ fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 5 }}><SlotIcon size={14} /> {slot.label}</div>
                                        </div>
                                        <div style={{ flex: 1, fontSize: '0.86rem', color: 'var(--text-main)' }}>
                                            {group.doses.map(d => {
                                                const attachment = photoFor(d.drug, d.reminder.subprofileId);
                                                return (
                                                <div key={d.reminder.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                                                    <MedicationAttachmentTile
                                                        attachment={attachment}
                                                        url={attachments.urlFor(attachment)}
                                                        size={26}
                                                        busy={attachments.busy === attachmentKey(d.drug, d.reminder.subprofileId)}
                                                        title={attachment
                                                            ? t('organizer.photoOpen', 'Open the photo/file')
                                                            : t('organizer.photoHint', 'Add or change the photo/file for this medicine')}
                                                        onPick={() => pickPhoto(d.drug, d.reminder.subprofileId)}
                                                        onOpen={() => attachments.open(attachment)}
                                                    />
                                                    <span>{doseLine(d)}</span>
                                                </div>
                                                );
                                            })}
                                            {state === 'skipped' && <div style={{ fontSize: '0.72rem', color: AMBER, marginTop: 2 }}>{t('organizer.skipped', 'Skipped')}</div>}
                                            {state === 'overdue' && <div style={{ fontSize: '0.72rem', color: AMBER, marginTop: 2 }}>{t('organizer.notTaken', 'Not marked yet')}</div>}
                                        </div>
                                        {(state === 'upcoming' || state === 'overdue') && (
                                            <button disabled={busy === key} onClick={() => answer(group.doses, 'SKIPPED')}
                                                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.74rem', cursor: 'pointer' }}>
                                                {t('organizer.skip', 'Skip')}
                                            </button>
                                        )}
                                        <button disabled={busy === key}
                                            onClick={() => state === 'taken' || state === 'skipped' ? answer(group.doses, null) : answer(group.doses, 'TAKEN')}
                                            title={state === 'taken' ? t('organizer.undo', 'Undo') : t('organizer.markTaken', 'Mark as taken')}
                                            style={{
                                                width: 38, height: 38, borderRadius: '50%', cursor: 'pointer', flexShrink: 0,
                                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                border: `2px solid ${state === 'taken' ? TEAL : state === 'skipped' || state === 'overdue' ? AMBER : TEAL}`,
                                                backgroundColor: state === 'taken' ? TEAL : 'transparent',
                                                color: state === 'taken' ? '#fff' : state === 'skipped' ? AMBER : TEAL,
                                            }}>
                                            {state === 'taken' && <Check size={18} />}
                                            {state === 'skipped' && <X size={16} />}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </>
                )
            )}

            {/* ═════════ MY BOX ═════════ */}
            {view === 'box' && (
                <>
                    <h3 style={{ color: 'var(--text-main)', fontSize: '1rem', margin: '0 0 10px' }}>{t('organizer.thisWeek', 'This week')}</h3>
                    {usedSlots.length === 0 ? (
                        <div style={{ ...card, padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
                            {t('organizer.emptyBox', 'Nothing in the box yet.')}
                        </div>
                    ) : (
                        <div style={{ ...card, padding: 18 }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '56px repeat(7, 1fr)', gap: '10px 4px', alignItems: 'center', justifyItems: 'center' }}>
                                <span />
                                {WEEKDAYS.map((w, i) => (
                                    <span key={i} style={{
                                        width: 26, height: 26, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        fontSize: '0.74rem', fontWeight: 700,
                                        backgroundColor: dayKey(weekDays[i]) === today ? TEAL : 'transparent',
                                        color: dayKey(weekDays[i]) === today ? '#fff' : 'var(--text-muted)',
                                    }}>{w}</span>
                                ))}
                                {usedSlots.map(slot => (
                                    <React.Fragment key={slot.id}>
                                        <span style={{ justifySelf: 'start', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-muted)' }}>{slot.short}</span>
                                        {weekGrid.map((doses, i) => {
                                            const state = cellState(doses.filter(d => d.slot === slot.id));
                                            const base = { width: 26, height: 26, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' };
                                            if (state === 'none') return <span key={i} style={{ width: 5, height: 5, borderRadius: '50%', backgroundColor: 'var(--border)' }} />;
                                            if (state === 'taken') return <span key={i} style={{ ...base, backgroundColor: TEAL, color: '#fff' }}><Check size={14} /></span>;
                                            if (state === 'missed') return <span key={i} style={{ ...base, border: `2px solid ${AMBER}`, backgroundColor: AMBER_BG, color: AMBER }}><X size={13} /></span>;
                                            return <span key={i} style={{ ...base, border: '2px solid var(--border)' }} />;
                                        })}
                                    </React.Fragment>
                                ))}
                            </div>
                            <div style={{ display: 'flex', gap: 16, justifyContent: 'center', marginTop: 16, fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                <span><b style={{ color: TEAL }}>●</b> {t('organizer.legendTaken', 'Taken')}</span>
                                <span><b style={{ color: AMBER }}>○</b> {t('organizer.legendMissed', 'Missed')}</span>
                                <span><b>○</b> {t('organizer.legendUpcoming', 'Upcoming')}</span>
                            </div>
                        </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, margin: '14px 0 20px' }}>
                        <div style={{ borderRadius: 16, padding: 18, backgroundColor: TEAL_BG }}>
                            <div style={{ fontSize: '1.9rem', fontWeight: 800, color: TEAL, lineHeight: 1 }}>{adherence === null ? '—' : `${adherence}%`}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>{t('organizer.onTime', 'of doses on time')}</div>
                        </div>
                        <div style={{ borderRadius: 16, padding: 18, backgroundColor: AMBER_BG }}>
                            <div style={{ fontSize: '1.9rem', fontWeight: 800, color: AMBER, lineHeight: 1 }}>{missedWeek}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>{t('organizer.missedWeek', 'missed this week')}</div>
                        </div>
                    </div>

                    {boxItems.length > 0 && (
                        <>
                            <h3 style={{ color: 'var(--text-main)', fontSize: '1rem', margin: '0 0 10px' }}>{t('organizer.inBox', 'In the box')}</h3>
                            <div style={{ display: 'grid', gap: 8 }}>
                                {boxItems.map(item => {
                                    const itemPhoto = photoFor(item.drug, member);
                                    return (
                                        <div key={item.drug} style={{ ...card, display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px' }}>
                                            <MedicationAttachmentTile
                                                attachment={itemPhoto}
                                                url={attachments.urlFor(itemPhoto)}
                                                size={44}
                                                busy={attachments.busy === attachmentKey(item.drug, member)}
                                                title={itemPhoto
                                                    ? t('organizer.photoOpen', 'Open the photo/file')
                                                    : t('organizer.photoHint', 'Add or change the photo/file for this medicine')}
                                                onPick={() => pickPhoto(item.drug, member)}
                                                onOpen={() => attachments.open(itemPhoto)}
                                                onRemove={itemPhoto ? () => removePhoto(itemPhoto) : undefined}
                                            />
                                            <div style={{ flex: 1 }}>
                                                <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.9rem' }}>
                                                    {item.drug} {item.dosage && <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>{item.dosage}</span>}
                                                </div>
                                                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                                                    <AlarmClock size={11} /> {item.times.map(clock).join(' · ')}
                                                </div>
                                            </div>
                                            <button disabled={busy === item.drug} onClick={() => removeFromBox(item)} title={t('organizer.removeFromBox', 'Remove from box')}
                                                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><Trash2 size={15} /></button>
                                        </div>
                                    );
                                })}
                            </div>
                        </>
                    )}
                </>
            )}

            {/* ═════════ ADD ═════════ */}
            {view === 'add' && (
                <div style={{ ...card, padding: 22 }}>
                    <h2 style={{ margin: '0 0 16px', fontSize: '1.25rem', color: 'var(--text-main)' }}>{t('organizer.addMedication', 'Add medication')}</h2>

                    {addedMeds.length > 0 && (
                        <div style={{ marginBottom: 20 }}>
                            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: 8 }}>
                                {t('organizer.fromPrescriptions', 'Added from Prescriptions — choose one to set it up')}
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 10 }}>
                                {addedMeds.map(item => {
                                    const selected = form.existing && form.drugName === item.drug && form.subprofileId === item.subprofileId;
                                    const who = item.subprofileId ? family.find(m => m.id === item.subprofileId)?.name : null;
                                    return (
                                        <button key={item.key} onClick={() => pickAdded(item)} style={{
                                            textAlign: 'left', padding: '12px 14px', borderRadius: 14, cursor: 'pointer',
                                            border: `1.5px solid ${selected ? TEAL : 'var(--border)'}`,
                                            backgroundColor: selected ? TEAL_BG : 'var(--bg-input)', color: 'var(--text-main)',
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.9rem' }}>
                                                <Pill size={14} color={TEAL} /> {item.drug}
                                                {selected && <Check size={14} color={TEAL} style={{ marginLeft: 'auto' }} />}
                                            </div>
                                            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 4 }}>
                                                {[item.dosage, who || t('rx.self', 'Me')].filter(Boolean).join(' · ')}
                                            </div>
                                            <div style={{ fontSize: '0.72rem', color: TEAL, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                                                <AlarmClock size={11} /> {item.reminders.map(r => clock(timeKey(new Date(r.remindAt)))).sort().join(' · ')}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10, marginBottom: 16 }}>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                            {t('organizer.name', 'Name')} *
                            <input value={form.drugName} readOnly={form.existing} onChange={e => setForm(f => ({ ...f, drugName: e.target.value }))}
                                placeholder="Atorvastatin" style={{ ...inputStyle, marginTop: 4 }} />
                        </label>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                            {t('organizer.strength', 'Strength')}
                            <input value={form.strength} onChange={e => setForm(f => ({ ...f, strength: e.target.value }))}
                                placeholder="20 mg" style={{ ...inputStyle, marginTop: 4 }} />
                        </label>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
                        <MedicationAttachmentTile
                            attachment={form.photoFile
                                ? { fileName: form.photoFile.name, mimeType: form.photoFile.type }
                                : (form.removePhoto ? null : formStoredPhoto)}
                            url={formPhotoPreview}
                            size={56}
                            busy={attachments.busy === attachmentKey(formDrugName, form.subprofileId)}
                            title={formPhotoPreview
                                ? t('organizer.photoOpen', 'Open the photo/file')
                                : t('organizer.photoHint', 'Add or change the photo/file for this medicine')}
                            onPick={() => stagedPhotoInput.current?.click()}
                            onOpen={() => formPhotoPreview && window.open(formPhotoPreview, '_blank', 'noopener,noreferrer')}
                            onRemove={form.photoFile || (formStoredPhoto && !form.removePhoto) ? clearFormPhoto : undefined}
                        />
                        <div>
                            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                                {t('organizer.photo', 'Photo or file')}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>
                                {t('organizer.photoFormHint', 'A picture (saved as WebP) or a PDF/DOC/TXT file. It is saved when you save the medication.')}
                            </div>
                        </div>
                    </div>

                    {family.length > 0 && (
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 16 }}>
                            {t('rx.forMember', 'For')}
                            <select value={form.subprofileId} disabled={form.existing} onChange={e => setForm(f => ({ ...f, subprofileId: e.target.value }))} style={{ ...inputStyle, marginTop: 4 }}>
                                <option value="">{t('rx.self', 'Me')}</option>
                                {family.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                            </select>
                        </label>
                    )}

                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: 8 }}>{t('organizer.form', 'Form')}</div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
                        {FORMS.map(f => <button key={f} onClick={() => setForm(p => ({ ...p, form: f }))} style={{ ...chip(form.form === f), textTransform: 'capitalize' }}>{f}</button>)}
                    </div>

                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: 8 }}>{t('organizer.whenTake', 'When do you take it?')}</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 18 }}>
                        {SLOTS.map(s => {
                            const on = form.slots[s.id];
                            return (
                                <div key={s.id} style={{
                                    borderRadius: 14, padding: '10px 14px', cursor: 'pointer',
                                    border: `1.5px solid ${on ? TEAL : 'var(--border)'}`, backgroundColor: on ? TEAL_BG : 'transparent',
                                }} onClick={() => setForm(p => ({ ...p, slots: { ...p.slots, [s.id]: !p.slots[s.id] } }))}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 700, color: 'var(--text-main)' }}>
                                        {s.label} {on && <Check size={15} color={TEAL} />}
                                    </div>
                                    <label onClick={e => e.stopPropagation()} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 6, padding: '4px 10px', borderRadius: 8, border: `1px solid ${on ? TEAL : 'var(--text-muted)'}`, backgroundColor: 'var(--bg-input)', cursor: 'pointer' }}>
                                        <input type="time" className="po-time" value={form.times[s.id]}
                                            onChange={e => setForm(p => ({ ...p, times: { ...p.times, [s.id]: e.target.value || s.time } }))}
                                            style={{ border: 'none', background: 'transparent', color: 'var(--text-main)', fontSize: '0.88rem', fontWeight: 600, outline: 'none', cursor: 'pointer' }} />
                                        <Pencil size={13} color={TEAL} />
                                    </label>
                                </div>
                            );
                        })}
                    </div>

                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: 8 }}>{t('organizer.food', 'With food?')}</div>
                    <div style={{ display: 'flex', padding: 4, borderRadius: 12, backgroundColor: 'var(--bg-input)', marginBottom: 18 }}>
                        {FOODS.map(([id, label]) => (
                            <button key={id} onClick={() => setForm(p => ({ ...p, food: id }))} style={{
                                flex: 1, padding: '9px 0', borderRadius: 9, border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.84rem',
                                backgroundColor: form.food === id ? 'var(--bg-surface)' : 'transparent', color: form.food === id ? 'var(--text-main)' : 'var(--text-muted)',
                            }}>{label}</button>
                        ))}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                        <span style={{ fontWeight: 700, color: 'var(--text-main)', fontSize: '0.9rem' }}>{t('organizer.pillsPerDose', 'Pills per dose')}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                            <button onClick={() => setForm(p => ({ ...p, pills: Math.max(1, p.pills - 1) }))} style={stepperButton}><Minus size={16} /></button>
                            <span style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--text-main)', minWidth: 16, textAlign: 'center' }}>{form.pills}</span>
                            <button onClick={() => setForm(p => ({ ...p, pills: Math.min(10, p.pills + 1) }))} style={stepperButton}><Plus size={16} /></button>
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: 10 }}>
                        <button onClick={save} disabled={!canSave} style={{
                            flex: 1, padding: '14px 0', borderRadius: 14, border: 'none', fontWeight: 800, fontSize: '0.95rem',
                            backgroundColor: TEAL, color: '#fff', cursor: canSave ? 'pointer' : 'not-allowed', opacity: canSave ? 1 : 0.5,
                        }}>{saving ? t('organizer.saving', 'Saving...') : t('organizer.saveToBox', 'Save to my box')}</button>
                        {form.drugName && (
                            <button onClick={() => setForm(emptyForm)} style={{ padding: '14px 18px', borderRadius: 14, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontWeight: 600 }}>
                                {t('common.cancel', 'Cancel')}
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default PillOrganizerPage;
