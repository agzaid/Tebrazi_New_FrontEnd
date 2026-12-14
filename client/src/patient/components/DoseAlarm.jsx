import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Pill, Check, AlarmClock, X } from 'lucide-react';
import patientApi from '../patientApi';
import toast from '../../utils/toast';

/** localStorage key the Pill Organiser's alarm switch writes; anything but "off" means on. */
export const ALARM_SETTING_KEY = 'pillAlarm';
export const ALARM_CHANGED_EVENT = 'pillalarm-change';
export const isAlarmEnabled = () => localStorage.getItem(ALARM_SETTING_KEY) !== 'off';

const FIRED_KEY = 'pillAlarmFired';
const TICK_MS = 5000;
const REFRESH_MS = 60000;
const RING_WINDOW_MS = 30 * 60 * 1000; // a dose older than this is "missed", not an alarm
const SNOOZE_MS = 10 * 60 * 1000;
const AUTO_SILENCE_MS = 60 * 1000;     // the sound stops by itself; the screen stays until answered

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const timeKey = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const clock = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
};
const slotLabel = (hhmm) => {
    const h = Number(hhmm.split(':')[0]);
    if (h >= 4 && h < 11) return 'Morning';
    if (h >= 11 && h < 16) return 'Noon';
    if (h >= 16 && h < 21) return 'Evening';
    return 'Bedtime';
};
const parseNotes = (notes) => { try { return notes ? JSON.parse(notes) : {}; } catch { return {}; } };

/** Which alarms already rang today, so a refresh does not ring the same dose again. */
const readFired = () => {
    try {
        const stored = JSON.parse(localStorage.getItem(FIRED_KEY) || '{}');
        return stored.day === dayKey(new Date()) ? new Set(stored.keys) : new Set();
    } catch { return new Set(); }
};
const writeFired = (set) => localStorage.setItem(FIRED_KEY, JSON.stringify({ day: dayKey(new Date()), keys: [...set] }));

/**
 * DoseAlarm — rings when a dose of the Pill Organiser comes due.
 *
 * Mounted once in the patient shell, so it works on every page. It keeps its own clock instead
 * of waiting for the server's notification: the alarm goes off at the minute the dose is due,
 * with a looping sound and a full-screen "I took them / Snooze / Skip" prompt, and a system
 * notification when the tab is in the background.
 *
 * It can only ring while the app is open in a browser tab — a closed browser has no way to be
 * woken by this page.
 */
const DoseAlarm = () => {
    const { t } = useTranslation();
    const [ringing, setRinging] = useState(null); // { key, time, doses: [...] }
    const [busy, setBusy] = useState(false);

    const reminders = useRef([]);
    const logs = useRef(new Set());       // `${reminderId}|${day}` answered today
    const family = useRef({});            // id -> name
    const fired = useRef(readFired());
    const snoozed = useRef(new Map());    // doseKey -> epoch ms to ring again
    const ringingRef = useRef(null);
    const audio = useRef({ ctx: null, beep: null, stop: null });

    ringingRef.current = ringing;

    // ── Sound ────────────────────────────────────────────────────────────────
    const stopSound = useCallback(() => {
        const a = audio.current;
        clearInterval(a.beep);
        clearTimeout(a.stop);
        a.beep = null;
        a.stop = null;
    }, []);

    const startSound = useCallback(() => {
        stopSound();
        try {
            const ctx = audio.current.ctx || new (window.AudioContext || window.webkitAudioContext)();
            audio.current.ctx = ctx;
            if (ctx.state === 'suspended') ctx.resume().catch(() => { });

            const beep = () => {
                // Two quick tones, repeated every second: unmistakably an alarm, not a UI blip.
                [0, 0.22].forEach(offset => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.type = 'square';
                    osc.frequency.value = offset === 0 ? 880 : 1175;
                    gain.gain.setValueAtTime(0.0001, ctx.currentTime + offset);
                    gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + offset + 0.02);
                    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + offset + 0.18);
                    osc.connect(gain).connect(ctx.destination);
                    osc.start(ctx.currentTime + offset);
                    osc.stop(ctx.currentTime + offset + 0.2);
                });
            };
            beep();
            audio.current.beep = setInterval(beep, 1000);
            audio.current.stop = setTimeout(stopSound, AUTO_SILENCE_MS);
        } catch { /* no audio available: the full-screen prompt still shows */ }
    }, [stopSound]);

    // Browsers only allow sound after the user has interacted with the page once.
    useEffect(() => {
        const unlock = () => {
            const a = audio.current;
            if (!a.ctx) {
                try { a.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
            }
            if (a.ctx.state === 'suspended') a.ctx.resume().catch(() => { });
        };
        window.addEventListener('pointerdown', unlock);
        window.addEventListener('keydown', unlock);
        return () => {
            window.removeEventListener('pointerdown', unlock);
            window.removeEventListener('keydown', unlock);
        };
    }, []);

    useEffect(() => () => {
        stopSound();
        audio.current.ctx?.close().catch(() => { });
    }, [stopSound]);

    // ── Data ─────────────────────────────────────────────────────────────────
    const refresh = useCallback(async () => {
        if (!isAlarmEnabled()) return;
        const today = dayKey(new Date());
        try {
            const [rem, dose, fam] = await Promise.all([
                patientApi.get('/reminders', { params: { type: 'MEDICATION', status: 'ACTIVE' } }),
                patientApi.get('/pill-organizer/doses', { params: { from: today, to: today } }),
                Object.keys(family.current).length ? Promise.resolve(null) : patientApi.get('/family'),
            ]);
            reminders.current = (rem.data || []).filter(r => r.drugName);
            logs.current = new Set((dose.data || []).map(l => `${l.reminderId}|${l.day}`));
            if (fam) family.current = Object.fromEntries((fam.data || []).map(m => [m.id, m.name]));
        } catch { /* keep the last good schedule; try again next minute */ }
    }, []);

    useEffect(() => {
        refresh();
        const timer = setInterval(refresh, REFRESH_MS);
        window.addEventListener('focus', refresh);
        window.addEventListener(ALARM_CHANGED_EVENT, refresh);
        return () => {
            clearInterval(timer);
            window.removeEventListener('focus', refresh);
            window.removeEventListener(ALARM_CHANGED_EVENT, refresh);
        };
    }, [refresh]);

    // ── Clock ────────────────────────────────────────────────────────────────
    const ring = useCallback((time, doses) => {
        setRinging({ time, doses });
        startSound();

        if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
            const names = doses.map(d => d.drug).join(', ');
            try { new Notification(`💊 ${slotLabel(time)} dose · ${clock(time)}`, { body: names, requireInteraction: true, tag: `dose-${time}` }); } catch { /* ignore */ }
        }
    }, [startSound]);

    useEffect(() => {
        const tick = () => {
            if (!isAlarmEnabled() || ringingRef.current) return;

            const now = new Date();
            const day = dayKey(now);
            const due = [];

            reminders.current.forEach(r => {
                const at = new Date(r.remindAt);
                const scheduled = new Date(now.getFullYear(), now.getMonth(), now.getDate(), at.getHours(), at.getMinutes());
                const doseKey = `${r.id}|${day}`;
                const age = now - scheduled;

                if (age < 0 || age > RING_WINDOW_MS) return;
                if (logs.current.has(doseKey)) return;                 // already taken / skipped
                if (day < dayKey(new Date(r.createdAt))) return;       // not started yet

                const snoozeUntil = snoozed.current.get(doseKey);
                if (snoozeUntil) {
                    if (now.getTime() < snoozeUntil) return;
                } else if (fired.current.has(doseKey)) {
                    return;                                           // rang already today
                }

                const meta = parseNotes(r.notes);
                due.push({
                    reminderId: r.id, day, doseKey, time: timeKey(at),
                    drug: r.drugName, dosage: r.dosage, pills: meta.pillsPerDose, form: meta.form, food: meta.food,
                    who: r.subprofileId ? family.current[r.subprofileId] : null,
                });
            });

            if (due.length === 0) return;

            // Ring the earliest time first, with every dose that shares it.
            const time = due.map(d => d.time).sort()[0];
            const group = due.filter(d => d.time === time);
            group.forEach(d => { fired.current.add(d.doseKey); snoozed.current.delete(d.doseKey); });
            writeFired(fired.current);
            ring(time, group);
        };

        tick();
        const timer = setInterval(tick, TICK_MS);
        return () => clearInterval(timer);
    }, [ring]);

    // ── Answers ──────────────────────────────────────────────────────────────
    const close = () => { stopSound(); setRinging(null); };

    const answer = async (status) => {
        if (!ringing) return;
        setBusy(true);
        try {
            await Promise.all(ringing.doses.map(d => patientApi.put('/pill-organizer/doses', {
                reminderId: d.reminderId, day: d.day, scheduledTime: d.time, status,
            })));
            ringing.doses.forEach(d => logs.current.add(d.doseKey));
            if (status === 'TAKEN') toast.success(t('alarm.logged', 'Logged — well done'));
            close();
        } catch (err) {
            toast.error(err.response?.data?.error || t('organizer.logFailed', 'Could not save that dose'));
        } finally {
            setBusy(false);
        }
    };

    const snooze = () => {
        ringing.doses.forEach(d => snoozed.current.set(d.doseKey, Date.now() + SNOOZE_MS));
        close();
    };

    if (!ringing) return null;

    const pills = ringing.doses.reduce((sum, d) => sum + (d.pills || 1), 0);

    return (
        <div role="alertdialog" aria-modal="true" style={{
            position: 'fixed', inset: 0, zIndex: 3000, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', padding: 24,
            background: 'linear-gradient(180deg, #0b3d36 0%, #062a25 100%)', color: '#fff',
        }}>
            <div style={{ width: '100%', maxWidth: 440 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.78rem', letterSpacing: '0.12em', fontWeight: 700, opacity: 0.8 }}>
                    <AlarmClock size={16} className="dose-alarm-ring" /> {t('alarm.reminder', 'REMINDER')}
                </div>
                <div style={{ fontSize: '4.5rem', fontWeight: 800, lineHeight: 1.05, margin: '8px 0 4px' }}>{clock(ringing.time)}</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 22 }}>
                    {slotLabel(ringing.time)} {t('alarm.dose', 'dose')} · {pills} {pills === 1 ? t('alarm.pill', 'pill') : t('alarm.pills', 'pills')}
                </div>

                <div style={{ backgroundColor: '#fff', color: '#0b3d36', borderRadius: 18, padding: '6px 18px', marginBottom: 26 }}>
                    {ringing.doses.map((d, i) => (
                        <div key={d.doseKey} style={{
                            display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0',
                            borderTop: i === 0 ? 'none' : '1px solid rgba(11,61,54,0.12)',
                        }}>
                            <span style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(15,157,138,0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <Pill size={18} color="#0f9d8a" />
                            </span>
                            <div>
                                <div style={{ fontWeight: 700 }}>{[d.drug, d.dosage].filter(Boolean).join(' ')}</div>
                                <div style={{ fontSize: '0.78rem', opacity: 0.7 }}>
                                    {[`${d.pills || 1} ${d.form || 'tablet'}`, d.food ? `${d.food.toLowerCase()} food` : null, d.who ? `for ${d.who}` : null].filter(Boolean).join(' · ')}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                <button disabled={busy} onClick={() => answer('TAKEN')} style={{
                    width: '100%', padding: '16px 0', borderRadius: 16, border: 'none', cursor: 'pointer',
                    backgroundColor: '#fff', color: '#0b3d36', fontWeight: 800, fontSize: '1.05rem',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                }}><Check size={20} /> {t('alarm.tookThem', 'I took them')}</button>

                <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
                    <button disabled={busy} onClick={snooze} style={secondaryButton}>{t('alarm.snooze', 'Snooze 10 min')}</button>
                    <button disabled={busy} onClick={() => answer('SKIPPED')} style={secondaryButton}>{t('alarm.skip', 'Skip this dose')}</button>
                </div>

                <button onClick={close} aria-label={t('common.close', 'Close')} style={{
                    position: 'absolute', top: 18, right: 18, background: 'none', border: 'none', color: '#fff', cursor: 'pointer', opacity: 0.7,
                }}><X size={22} /></button>
            </div>
        </div>
    );
};

const secondaryButton = {
    flex: 1, padding: '14px 0', borderRadius: 16, cursor: 'pointer', fontWeight: 700, fontSize: '0.92rem',
    border: '1.5px solid rgba(255,255,255,0.55)', backgroundColor: 'transparent', color: '#fff',
};

export default DoseAlarm;
