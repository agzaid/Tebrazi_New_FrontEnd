import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
    AlertTriangle, Shield, Pill, Check, ChevronDown, ChevronUp,
    Heart, Activity, Eye, Stethoscope, Calendar, Info, CheckCircle,
    Bell, Search, Clock, UserCog, ExternalLink
} from 'lucide-react';
import patientApi from '../patientApi';
import LoadingSpinner from '../../components/LoadingSpinner';
import CalendarPicker from '../../components/CalendarPicker';
import toast from '../../utils/toast';

/**
 * HealthAlertsPage — drug interaction alerts (self + family) and the preventive
 * screening schedule derived from the patient's age and gender.
 *
 * Acknowledgements and screening completion dates are a personal annotation layer:
 * they live in localStorage, exactly as in the original tab — the server has no
 * route for them.
 */

// ─── Screening Recommendations by Age/Gender ───────────────────────────────
const SCREENING_DB = [
    { id: 'bp', name: 'Blood Pressure Check', minAge: 18, freq: 'Annually', icon: Activity, color: '#ef4444', gender: 'ALL', desc: 'Essential for cardiovascular health monitoring', specialty: 'Family Medicine' },
    { id: 'cholesterol', name: 'Cholesterol Panel', minAge: 20, freq: 'Every 5 years', icon: Heart, color: '#f59e0b', gender: 'ALL', desc: 'Lipid profile to assess heart disease risk', specialty: 'Cardiology' },
    { id: 'diabetes', name: 'Diabetes Screening (HbA1c)', minAge: 35, freq: 'Every 3 years', icon: Activity, color: '#3b82f6', gender: 'ALL', desc: 'Fasting glucose or HbA1c test', specialty: 'Endocrinology' },
    { id: 'eye', name: 'Eye Exam', minAge: 40, freq: 'Every 2 years', icon: Eye, color: '#a855f7', gender: 'ALL', desc: 'Check for glaucoma, cataracts, and vision changes', specialty: 'Ophthalmology' },
    { id: 'mammogram', name: 'Mammogram', minAge: 40, freq: 'Every 1-2 years', icon: Heart, color: '#ec4899', gender: 'FEMALE', desc: 'Breast cancer screening — consult your doctor for timing', specialty: 'Radiology' },
    { id: 'pap', name: 'Pap Smear / HPV Test', minAge: 21, freq: 'Every 3 years', icon: Shield, color: '#ec4899', gender: 'FEMALE', desc: 'Cervical cancer screening', specialty: 'OB/GYN' },
    { id: 'colon', name: 'Colonoscopy', minAge: 45, freq: 'Every 10 years', icon: Stethoscope, color: '#22c55e', gender: 'ALL', desc: 'Colorectal cancer screening', specialty: 'Gastroenterology' },
    { id: 'bone', name: 'Bone Density (DEXA)', minAge: 50, freq: 'Every 2 years', icon: Activity, color: '#64748b', gender: 'FEMALE', desc: 'Osteoporosis screening for women over 50', specialty: 'Rheumatology' },
    { id: 'dental', name: 'Dental Checkup', minAge: 3, freq: 'Every 6 months', icon: Check, color: '#0ea5e9', gender: 'ALL', desc: 'Routine dental exam and cleaning', specialty: 'Dentistry' },
    { id: 'skin', name: 'Skin Cancer Check', minAge: 30, freq: 'Annually', icon: Eye, color: '#f97316', gender: 'ALL', desc: 'Full-body skin exam by a dermatologist', specialty: 'Dermatology' },
];

const SEVERITY_CONFIG = {
    SEVERE: { label: 'Severe', color: '#ef4444', bg: 'rgba(239,68,68,0.08)' },
    MODERATE: { label: 'Moderate', color: '#f59e0b', bg: 'rgba(245,158,11,0.08)' },
    MILD: { label: 'Mild', color: '#22c55e', bg: 'rgba(34,197,94,0.08)' },
};

const SEVERITY_MAP = { HIGH: 'SEVERE', MODERATE: 'MODERATE', LOW: 'MILD' };

/** Next due date from a screening's completion date and frequency. */
function calcNextDue(completedDate, freq) {
    if (!completedDate) return null;
    const d = new Date(completedDate);
    const f = freq.toLowerCase();
    if (f.includes('6 month')) d.setMonth(d.getMonth() + 6);
    else if (f.includes('annual') || f.includes('every 1')) d.setFullYear(d.getFullYear() + 1);
    else if (f.includes('2 year') || f.includes('1-2')) d.setFullYear(d.getFullYear() + 2);
    else if (f.includes('3 year')) d.setFullYear(d.getFullYear() + 3);
    else if (f.includes('5 year')) d.setFullYear(d.getFullYear() + 5);
    else if (f.includes('10 year')) d.setFullYear(d.getFullYear() + 10);
    return d;
}

function isOverdue(completedDate, freq) {
    const next = calcNextDue(completedDate, freq);
    return next ? next < new Date() : false;
}

const HealthAlertsPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [interactions, setInteractions] = useState([]);
    const [screenings, setScreenings] = useState([]);
    const [profileComplete, setProfileComplete] = useState(true);
    const [dismissed, setDismissed] = useState(() => {
        try { return JSON.parse(localStorage.getItem('tebrazi_dismissed') || '{}'); } catch { return {}; }
    });
    const [expandedInt, setExpandedInt] = useState(null);
    const [tab, setTab] = useState(null); // null = auto-detect on load
    // Screening actions
    const [expandedScreening, setExpandedScreening] = useState(null);
    const [reminderDate, setReminderDate] = useState('');
    const [settingReminder, setSettingReminder] = useState(false);
    const [doneDate, setDoneDate] = useState('');

    const [fetchError, setFetchError] = useState(false);

    useEffect(() => {
        let cancelled = false;

        const loadData = async () => {
            try {
                const [interactionRes, familyRes, profileRes] = await Promise.all([
                    patientApi.post('/drug-interactions', { medications: [] }),
                    patientApi.get('/family'),
                    patientApi.get('/profile')
                ]);

                const family = familyRes.data || [];
                const backendInteractions = interactionRes.data?.interactions || [];
                const drugsChecked = interactionRes.data?.drugsChecked || [];

                const allInteractions = backendInteractions.map((int, i) => ({
                    id: `self-${int.drug1}-${int.drug2}-${i}`,
                    member: 'You',
                    relation: 'SELF',
                    drug1: int.drug1,
                    drug2: int.drug2,
                    severity: SEVERITY_MAP[int.severity] || int.severity,
                    description: int.description,
                    recommendation: int.recommendation,
                    drugsChecked,
                }));

                // Family members are screened against their own medication lists
                for (const member of family.filter(m => m.relation !== 'SELF')) {
                    const meds = (member.medications || []).map(m => m.drugName).filter(Boolean);
                    if (meds.length < 2) continue;
                    try {
                        const famRes = await patientApi.post('/drug-interactions', { medications: meds, subprofileId: member.id });
                        (famRes.data?.interactions || []).forEach((int, i) => {
                            allInteractions.push({
                                id: `${member.id}-${int.drug1}-${int.drug2}-${i}`,
                                member: member.name,
                                relation: member.relation,
                                drug1: int.drug1,
                                drug2: int.drug2,
                                severity: SEVERITY_MAP[int.severity] || int.severity,
                                description: int.description,
                                recommendation: int.recommendation,
                            });
                        });
                    } catch { /* one member failing must not blank the page */ }
                }

                if (cancelled) return;
                setInteractions(allInteractions);

                // ── Screening recommendations ──
                const profile = profileRes.data;
                const dateOfBirth = profile?.dateOfBirth;
                const gender = profile?.gender || 'ALL';
                const age = dateOfBirth
                    ? Math.floor((Date.now() - new Date(dateOfBirth)) / 31557600000)
                    : 30;

                setProfileComplete(!!(dateOfBirth && profile?.gender));

                const applicable = SCREENING_DB.filter(s =>
                    age >= s.minAge && (s.gender === 'ALL' || s.gender === gender)
                );
                setScreenings(applicable);

                // Smart default tab: show screenings when nothing is wrong
                setTab(allInteractions.length > 0 ? 'interactions' : 'screenings');
            } catch {
                if (!cancelled) { setFetchError(true); setTab('screenings'); }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        loadData();
        return () => { cancelled = true; };
    }, []);

    const handleDismiss = (id, customDate) => {
        const dateStr = customDate || new Date().toISOString();
        const updated = { ...dismissed, [id]: dateStr };
        setDismissed(updated);
        localStorage.setItem('tebrazi_dismissed', JSON.stringify(updated));
        setExpandedScreening(null);
        setDoneDate('');
    };

    const handleUndismiss = (id) => {
        const updated = { ...dismissed };
        delete updated[id];
        setDismissed(updated);
        localStorage.setItem('tebrazi_dismissed', JSON.stringify(updated));
    };

    const handleSetReminder = async (screening) => {
        if (!reminderDate) { toast.error('Please select a reminder date'); return; }
        setSettingReminder(true);
        try {
            await patientApi.post('/reminders', {
                title: `🩺 ${screening.name}`,
                description: `${screening.desc}\nRecommended frequency: ${screening.freq}\nSpecialty: ${screening.specialty}`,
                type: 'HEALTH',
                remindAt: new Date(reminderDate).toISOString(),
            });
            toast.success(`Reminder set for ${screening.name}`);
            setReminderDate('');
            setExpandedScreening(null);
        } catch (err) {
            toast.error(err.response?.data?.error || 'Failed to set reminder');
        } finally { setSettingReminder(false); }
    };

    const activeInteractions = interactions.filter(i => !dismissed[i.id]);
    const dismissedInteractions = interactions.filter(i => dismissed[i.id]);
    const activeScreenings = screenings.filter(s => !dismissed[s.id]);
    const completedScreenings = screenings.filter(s => dismissed[s.id] && !isOverdue(dismissed[s.id], s.freq));
    const overdueScreenings = screenings.filter(s => dismissed[s.id] && isOverdue(dismissed[s.id], s.freq));

    if (loading) return <LoadingSpinner message="Analyzing your health data..." />;

    return (
        <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ marginBottom: '20px' }}>
                <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Shield size={28} style={{ color: 'var(--primary, #E0AA3E)' }} />
                    {t('healthAlerts.title', 'Health Alerts & Screenings')}
                </h1>
                <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                    {t('healthAlerts.subtitle', 'Drug interaction monitoring and preventive screening recommendations')}
                </p>
            </div>

            {fetchError && (
                <div style={{ background: '#7f1d1d', border: '1px solid #ef4444', borderRadius: '8px', padding: '12px', marginBottom: '16px', color: '#fca5a5' }}>
                    ⚠️ Could not check drug interactions. Do not assume your medications are safe to combine.
                </div>
            )}

            {/* Profile Incomplete Prompt */}
            {!profileComplete && (
                <div style={{
                    display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px',
                    padding: '12px 16px', borderRadius: '10px',
                    backgroundColor: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.2)'
                }}>
                    <UserCog size={20} style={{ color: '#f59e0b', flexShrink: 0 }} />
                    <div style={{ flex: 1 }}>
                        <div style={{ fontSize: '0.85rem', fontWeight: '600', color: '#f59e0b' }}>Complete Your Profile</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                            Add your date of birth and gender in your Health Profile for more accurate screening recommendations.
                        </div>
                    </div>
                    <button onClick={() => navigate('/health-profile')} style={{
                        padding: '6px 14px', borderRadius: '8px', border: '1px solid rgba(245,158,11,0.3)',
                        background: 'none', color: '#f59e0b', fontSize: '0.75rem', fontWeight: 600,
                        cursor: 'pointer', whiteSpace: 'nowrap'
                    }}>Update Profile</button>
                </div>
            )}

            {/* Summary Stats */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px', marginBottom: '20px' }}>
                {[
                    { label: 'Active Alerts', value: activeInteractions.length, icon: AlertTriangle, color: activeInteractions.length > 0 ? '#ef4444' : '#22c55e' },
                    { label: 'Due Screenings', value: activeScreenings.length + overdueScreenings.length, icon: Calendar, color: overdueScreenings.length > 0 ? '#ef4444' : '#3b82f6' },
                    { label: 'Overdue', value: overdueScreenings.length, icon: Clock, color: overdueScreenings.length > 0 ? '#ef4444' : '#22c55e' },
                    { label: 'Up to Date', value: completedScreenings.length, icon: CheckCircle, color: '#22c55e' },
                ].map((s, i) => (
                    <div key={i} style={{
                        display: 'flex', alignItems: 'center', gap: '10px',
                        padding: '14px 16px', borderRadius: '10px',
                        backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)'
                    }}>
                        <div style={{
                            width: '36px', height: '36px', borderRadius: '10px',
                            background: `${s.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                            <s.icon size={18} style={{ color: s.color }} />
                        </div>
                        <div>
                            <div style={{ fontSize: '1.3rem', fontWeight: '700', color: 'var(--text-primary)' }}>{s.value}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{s.label}</div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Tab Switcher */}
            <div style={{ display: 'flex', gap: '4px', marginBottom: '20px', backgroundColor: 'var(--bg-surface)', borderRadius: '10px', padding: '4px', border: '1px solid var(--border)' }}>
                {[
                    { key: 'interactions', label: `Drug Interactions (${interactions.length})`, icon: Pill },
                    { key: 'screenings', label: `Screenings (${screenings.length})`, icon: Shield },
                ].map(tb => (
                    <button key={tb.key} onClick={() => setTab(tb.key)} style={{
                        flex: 1, padding: '10px 16px', borderRadius: '8px', border: 'none',
                        backgroundColor: tab === tb.key ? 'rgba(224,170,62,0.12)' : 'transparent',
                        color: tab === tb.key ? '#E0AA3E' : 'var(--text-muted)',
                        fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                    }}>
                        <tb.icon size={15} /> {tb.label}
                    </button>
                ))}
            </div>

            {/* ═══ Drug Interactions Tab ═══ */}
            {tab === 'interactions' && (
                <div>
                    {activeInteractions.length === 0 && dismissedInteractions.length === 0 && (
                        <div style={{
                            textAlign: 'center', padding: '3rem 2rem', backgroundColor: 'var(--bg-surface)',
                            borderRadius: '12px', border: '1px solid var(--border)'
                        }}>
                            <CheckCircle size={48} color="#22c55e" style={{ marginBottom: '12px' }} />
                            <h3 style={{ color: 'var(--text-primary)', margin: '0 0 6px' }}>No Interactions Detected</h3>
                            <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.85rem' }}>
                                Your current medications have no known interactions in our database.
                            </p>
                        </div>
                    )}

                    {activeInteractions.map(int => {
                        const sev = SEVERITY_CONFIG[int.severity] || { bg: 'rgba(150,150,150,0.1)', color: '#888', label: int.severity || 'Unknown' };
                        const isExpanded = expandedInt === int.id;
                        return (
                            <div key={int.id} style={{
                                backgroundColor: sev.bg, borderRadius: '12px',
                                border: `1px solid ${sev.color}30`, marginBottom: '10px',
                                overflow: 'hidden'
                            }}>
                                <div onClick={() => setExpandedInt(isExpanded ? null : int.id)} style={{
                                    display: 'flex', alignItems: 'center', gap: '12px',
                                    padding: '14px 18px', cursor: 'pointer'
                                }}>
                                    <AlertTriangle size={20} style={{ color: sev.color, flexShrink: 0 }} />
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                            {int.drug1.charAt(0).toUpperCase() + int.drug1.slice(1)} + {int.drug2.charAt(0).toUpperCase() + int.drug2.slice(1)}
                                        </div>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                                            {int.member} ({int.relation})
                                        </div>
                                    </div>
                                    <span style={{
                                        fontSize: '0.7rem', fontWeight: '700', padding: '3px 10px', borderRadius: '10px',
                                        backgroundColor: `${sev.color}20`, color: sev.color
                                    }}>{sev.label}</span>
                                    {isExpanded ? <ChevronUp size={16} color="var(--text-muted)" /> : <ChevronDown size={16} color="var(--text-muted)" />}
                                </div>

                                {isExpanded && (
                                    <div style={{ padding: '0 18px 16px', borderTop: `1px solid ${sev.color}20` }}>
                                        <p style={{ fontSize: '0.85rem', color: 'var(--text-primary)', lineHeight: '1.5', margin: '12px 0' }}>
                                            {int.description}
                                        </p>
                                        {int.recommendation && (
                                            <div style={{
                                                display: 'flex', alignItems: 'flex-start', gap: '6px', padding: '8px 12px',
                                                borderRadius: '8px', backgroundColor: 'rgba(59,130,246,0.06)',
                                                border: '1px solid rgba(59,130,246,0.12)', marginBottom: '10px'
                                            }}>
                                                <Info size={13} color="#3b82f6" style={{ flexShrink: 0, marginTop: '2px' }} />
                                                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                                                    {int.recommendation}
                                                </span>
                                            </div>
                                        )}
                                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                            <button onClick={() => handleDismiss(int.id)} style={{
                                                display: 'flex', alignItems: 'center', gap: '5px', padding: '6px 14px',
                                                borderRadius: '6px', border: 'none', backgroundColor: 'var(--bg-surface)',
                                                color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer'
                                            }}><Check size={13} /> Acknowledge</button>
                                            <button onClick={() => navigate('/health-profile')} style={{
                                                display: 'flex', alignItems: 'center', gap: '5px', padding: '6px 14px',
                                                borderRadius: '6px', border: '1px solid var(--border)', backgroundColor: 'transparent',
                                                color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer'
                                            }}><Pill size={13} /> View Medications</button>
                                            <button onClick={() => navigate('/health-chat')} style={{
                                                display: 'flex', alignItems: 'center', gap: '5px', padding: '6px 14px',
                                                borderRadius: '6px', border: 'none', backgroundColor: '#E0AA3E',
                                                color: '#000', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer'
                                            }}><Info size={13} /> Ask Health Assistant</button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {dismissedInteractions.length > 0 && (
                        <div style={{ marginTop: '20px' }}>
                            <h3 style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-dim)', marginBottom: '10px' }}>
                                Acknowledged ({dismissedInteractions.length})
                            </h3>
                            {dismissedInteractions.map(int => (
                                <div key={int.id} style={{
                                    display: 'flex', alignItems: 'center', gap: '10px',
                                    padding: '10px 16px', borderRadius: '8px',
                                    backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)',
                                    marginBottom: '6px', opacity: 0.6
                                }}>
                                    <Check size={14} color="#22c55e" />
                                    <span style={{ flex: 1, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                                        {int.drug1} + {int.drug2} ({int.member})
                                    </span>
                                    <button onClick={() => handleUndismiss(int.id)} style={{
                                        background: 'none', border: 'none', color: 'var(--text-dim)',
                                        fontSize: '0.72rem', cursor: 'pointer'
                                    }}>Undo</button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* ═══ Screenings Tab ═══ */}
            {tab === 'screenings' && (
                <div>
                    {activeScreenings.length === 0 && completedScreenings.length === 0 && overdueScreenings.length === 0 && (
                        <div style={{
                            textAlign: 'center', padding: '3rem 2rem', backgroundColor: 'var(--bg-surface)',
                            borderRadius: '12px', border: '1px solid var(--border)'
                        }}>
                            <Shield size={48} color="var(--text-dim)" style={{ marginBottom: '12px' }} />
                            <h3 style={{ color: 'var(--text-primary)', margin: '0 0 6px' }}>No Screenings Available</h3>
                            <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.85rem' }}>
                                Screening recommendations will appear based on your age and gender.
                            </p>
                        </div>
                    )}

                    {/* Overdue Screenings */}
                    {overdueScreenings.length > 0 && (
                        <div style={{ marginBottom: '24px' }}>
                            <h3 style={{ fontSize: '0.85rem', fontWeight: '600', color: '#ef4444', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <AlertTriangle size={14} /> Overdue Screenings ({overdueScreenings.length})
                            </h3>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {overdueScreenings.map(s => {
                                    const Icon = s.icon;
                                    const completedDate = dismissed[s.id];
                                    const nextDue = calcNextDue(completedDate, s.freq);
                                    const daysOverdue = nextDue ? Math.floor((Date.now() - nextDue) / 86400000) : 0;
                                    return (
                                        <div key={s.id} style={{
                                            display: 'flex', alignItems: 'center', gap: '14px',
                                            padding: '14px 18px', borderRadius: '12px',
                                            backgroundColor: 'rgba(239,68,68,0.04)', border: '1px solid rgba(239,68,68,0.2)'
                                        }}>
                                            <div style={{
                                                width: '40px', height: '40px', borderRadius: '10px',
                                                background: 'rgba(239,68,68,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                            }}>
                                                <Icon size={20} style={{ color: '#ef4444' }} />
                                            </div>
                                            <div style={{ flex: 1 }}>
                                                <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>{s.name}</div>
                                                <div style={{ fontSize: '0.72rem', color: '#ef4444', fontWeight: '600', marginTop: '2px' }}>
                                                    Overdue by {daysOverdue} days · Was due {nextDue?.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', gap: '6px' }}>
                                                <button onClick={() => handleUndismiss(s.id)} style={{
                                                    padding: '5px 12px', borderRadius: '6px', border: '1px solid rgba(239,68,68,0.3)',
                                                    background: 'none', color: '#ef4444', fontSize: '0.72rem', fontWeight: '600', cursor: 'pointer'
                                                }}>Reschedule</button>
                                                <button onClick={() => handleDismiss(s.id)} style={{
                                                    padding: '5px 12px', borderRadius: '6px', border: 'none',
                                                    backgroundColor: '#22c55e', color: '#fff',
                                                    fontSize: '0.72rem', fontWeight: '600', cursor: 'pointer'
                                                }}>Done Today</button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Active / Due Screenings */}
                    {activeScreenings.length > 0 && (
                        <div style={{ marginBottom: '24px' }}>
                            <h3 style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <Calendar size={14} /> Recommended Screenings
                            </h3>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                {activeScreenings.map(s => {
                                    const Icon = s.icon;
                                    const isExpanded = expandedScreening === s.id;
                                    return (
                                        <div key={s.id} style={{
                                            borderRadius: '12px', overflow: 'hidden',
                                            backgroundColor: 'var(--bg-surface)', border: `1px solid ${isExpanded ? s.color + '44' : 'var(--border)'}`,
                                            transition: 'border-color 0.15s ease'
                                        }}>
                                            {/* Main row */}
                                            <div onClick={() => { setExpandedScreening(isExpanded ? null : s.id); setReminderDate(''); setDoneDate(''); }}
                                                style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '16px 18px', cursor: 'pointer' }}
                                                onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--bg-hover)'}
                                                onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
                                                <div style={{
                                                    width: '40px', height: '40px', borderRadius: '10px',
                                                    background: `${s.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                                }}>
                                                    <Icon size={20} style={{ color: s.color }} />
                                                </div>
                                                <div style={{ flex: 1 }}>
                                                    <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>{s.name}</div>
                                                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>{s.desc}</div>
                                                    <div style={{ fontSize: '0.72rem', color: s.color, fontWeight: '600', marginTop: '4px', display: 'flex', alignItems: 'center', gap: 6 }}>
                                                        <Clock size={11} /> {s.freq} · {s.specialty}
                                                    </div>
                                                </div>
                                                {isExpanded ? <ChevronUp size={16} color="var(--text-muted)" /> : <ChevronDown size={16} color="var(--text-muted)" />}
                                            </div>

                                            {/* Expanded action panel */}
                                            {isExpanded && (
                                                <div style={{ padding: '0 18px 16px', borderTop: `1px solid ${s.color}20` }}>
                                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '12px' }}>
                                                        {/* Set Reminder */}
                                                        <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'rgba(224,170,62,0.06)', border: '1px solid rgba(224,170,62,0.15)' }}>
                                                            <div style={{ fontSize: '0.75rem', fontWeight: '700', color: '#E0AA3E', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                                                <Bell size={13} /> Set Reminder
                                                            </div>
                                                            <div style={{ marginBottom: 6 }}>
                                                                <CalendarPicker
                                                                    value={reminderDate}
                                                                    onChange={setReminderDate}
                                                                    accentColor="#E0AA3E"
                                                                    placeholder="Remind me on"
                                                                />
                                                            </div>
                                                            <button onClick={() => handleSetReminder(s)} disabled={settingReminder || !reminderDate} style={{
                                                                width: '100%', padding: '6px', borderRadius: '6px', border: 'none',
                                                                backgroundColor: reminderDate ? '#E0AA3E' : 'var(--border)',
                                                                color: reminderDate ? '#000' : 'var(--text-dim)',
                                                                fontSize: '0.72rem', fontWeight: '600', cursor: reminderDate ? 'pointer' : 'default'
                                                            }}>{settingReminder ? 'Setting...' : 'Create Reminder'}</button>
                                                        </div>

                                                        {/* Find a Doctor */}
                                                        <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: `${s.color}08`, border: `1px solid ${s.color}15` }}>
                                                            <div style={{ fontSize: '0.75rem', fontWeight: '700', color: s.color, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                                                <Search size={13} /> Find a Doctor
                                                            </div>
                                                            <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', margin: '0 0 8px' }}>
                                                                Look for a <strong>{s.specialty}</strong> specialist
                                                            </p>
                                                            <button onClick={() => navigate('/connections')} style={{
                                                                width: '100%', padding: '6px', borderRadius: '6px', border: `1px solid ${s.color}30`,
                                                                backgroundColor: 'transparent', color: s.color,
                                                                fontSize: '0.72rem', fontWeight: '600', cursor: 'pointer',
                                                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px'
                                                            }}><ExternalLink size={11} /> My Care Team</button>
                                                        </div>

                                                        {/* Book an appointment */}
                                                        <button onClick={() => navigate('/appointments')} style={{
                                                            padding: '12px', borderRadius: '10px', backgroundColor: 'rgba(59,130,246,0.06)',
                                                            border: '1px solid rgba(59,130,246,0.15)', cursor: 'pointer', textAlign: 'left'
                                                        }}>
                                                            <div style={{ fontSize: '0.75rem', fontWeight: '700', color: '#3b82f6', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                                                <Calendar size={13} /> Book an Appointment
                                                            </div>
                                                            <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)', margin: '4px 0 0' }}>
                                                                Schedule this screening with your doctor
                                                            </p>
                                                        </button>

                                                        {/* Ask Health AI */}
                                                        <button onClick={() => navigate('/health-chat')} style={{
                                                            padding: '12px', borderRadius: '10px', backgroundColor: 'rgba(168,85,247,0.06)',
                                                            border: '1px solid rgba(168,85,247,0.15)', cursor: 'pointer', textAlign: 'left'
                                                        }}>
                                                            <div style={{ fontSize: '0.75rem', fontWeight: '700', color: '#a855f7', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                                                <Info size={13} /> Ask Health AI
                                                            </div>
                                                            <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)', margin: '4px 0 0' }}>
                                                                Learn more about this screening
                                                            </p>
                                                        </button>
                                                    </div>

                                                    {/* Mark as Done */}
                                                    <div style={{ marginTop: '12px', padding: '10px 12px', borderRadius: '8px', backgroundColor: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.15)', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                                        <span style={{ fontSize: '0.75rem', fontWeight: '600', color: '#22c55e', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                            <CheckCircle size={13} /> Mark as Done
                                                        </span>
                                                        <div style={{ minWidth: 170 }}>
                                                            <CalendarPicker
                                                                value={doneDate}
                                                                onChange={setDoneDate}
                                                                accentColor="#22c55e"
                                                                placeholder="Completion date"
                                                            />
                                                        </div>
                                                        <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}>or</span>
                                                        <button onClick={() => handleDismiss(s.id, doneDate ? new Date(doneDate).toISOString() : undefined)} style={{
                                                            padding: '5px 12px', borderRadius: '6px', border: 'none',
                                                            backgroundColor: '#22c55e', color: '#fff',
                                                            fontSize: '0.72rem', fontWeight: '600', cursor: 'pointer'
                                                        }}>{doneDate ? 'Done on date' : 'Done today'}</button>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Up to date */}
                    {completedScreenings.length > 0 && (
                        <div>
                            <h3 style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-dim)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <CheckCircle size={14} /> Up to Date ({completedScreenings.length})
                            </h3>
                            {completedScreenings.map(s => {
                                const completedDate = dismissed[s.id];
                                const completedStr = completedDate ? new Date(completedDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
                                const nextDue = calcNextDue(completedDate, s.freq);
                                const nextDueStr = nextDue ? nextDue.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '';
                                return (
                                    <div key={s.id} style={{
                                        display: 'flex', alignItems: 'center', gap: '10px',
                                        padding: '10px 16px', borderRadius: '8px',
                                        backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)',
                                        marginBottom: '6px', opacity: 0.7
                                    }}>
                                        <CheckCircle size={14} color="#22c55e" />
                                        <div style={{ flex: 1 }}>
                                            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{s.name}</span>
                                            {completedStr && <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginLeft: 8 }}>Done: {completedStr}</span>}
                                            {nextDueStr && <span style={{ fontSize: '0.68rem', color: '#3b82f6', marginLeft: 6, fontWeight: 600 }}>Next due: {nextDueStr}</span>}
                                        </div>
                                        <button onClick={() => handleUndismiss(s.id)} style={{
                                            background: 'none', border: 'none', color: 'var(--text-dim)',
                                            fontSize: '0.72rem', cursor: 'pointer'
                                        }}>Undo</button>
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

export default HealthAlertsPage;
