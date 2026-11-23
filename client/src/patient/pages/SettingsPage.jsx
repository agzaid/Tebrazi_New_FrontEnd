import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
    User, Mail, Globe, Moon, Sun, Shield, Building2, Download,
    Camera, Check, Loader2, Type, Contrast,
} from 'lucide-react';
import patientApi from '../patientApi';
import toast from '../../utils/toast';
import LoadingSpinner from '../../components/LoadingSpinner';

const TABS = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'appearance', label: 'Appearance', icon: Globe },
    { id: 'clinic', label: 'Clinic Access', icon: Building2 },
    { id: 'data', label: 'My Data', icon: Download },
];

const LANGUAGES = [
    { code: 'en', name: 'English' },
    { code: 'ar', name: 'العربية (Arabic)' },
    { code: 'fr', name: 'Français (French)' },
    { code: 'de', name: 'Deutsch (German)' },
    { code: 'sw', name: 'Kiswahili (Swahili)' },
];

const FONT_SIZES = { small: '14px', medium: '16px', large: '18px' };

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box',
};

const section = {
    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
    border: '1px solid var(--border)', padding: '24px', marginBottom: '20px',
};

const heading = {
    margin: '0 0 18px', fontSize: '1.05rem', fontWeight: 600,
    color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 8,
};

const downloadJson = (data, filename) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * SettingsPage — the patient's account.
 *
 * Profile and photo live on `/me`, exports on `/me/export` and `/health-export`,
 * and a clinic PIN is redeemed through `/join-clinic`. Appearance settings are
 * applied to the document and remembered locally.
 */
const SettingsPage = () => {
    const { t, i18n } = useTranslation();

    const [activeTab, setActiveTab] = useState('profile');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [profile, setProfile] = useState({ displayName: '', email: '', phone: '' });
    const [profilePicUrl, setProfilePicUrl] = useState(null);
    const [savingProfile, setSavingProfile] = useState(false);
    const [uploadingPic, setUploadingPic] = useState(false);

    const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');
    const [language, setLanguage] = useState(() => localStorage.getItem('language') || i18n.language || 'en');
    const [fontSize, setFontSize] = useState(() => localStorage.getItem('tebrazi_font_size') || 'medium');
    const [highContrast, setHighContrast] = useState(() => localStorage.getItem('tebrazi_high_contrast') === 'true');

    const [context, setContext] = useState(null);
    const [joinPin, setJoinPin] = useState('');
    const [joiningClinic, setJoiningClinic] = useState(false);

    const [exporting, setExporting] = useState(null);

    const loadProfile = useCallback(async () => {
        try {
            const res = await patientApi.get('/me');
            const me = res.data || {};
            setProfile({
                displayName: me.displayName || '',
                email: me.email || '',
                phone: me.phone || '',
            });
            setProfilePicUrl(me.profilePictureUrl || null);
            setError('');
        } catch (err) {
            setError(err.response?.data?.error || t('settings.loadFailed', 'Failed to load your profile'));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => { loadProfile(); }, [loadProfile]);

    useEffect(() => {
        if (activeTab !== 'clinic' || context) return;
        patientApi.get('/context')
            .then(res => setContext(res.data))
            .catch(() => setContext(null));
    }, [activeTab, context]);

    // ── Profile ──────────────────────────────────────────────────────────────
    const handleSaveProfile = async () => {
        setSavingProfile(true);
        try {
            await patientApi.put('/me', {
                displayName: profile.displayName.trim(),
                email: profile.email.trim(),
                phone: profile.phone.trim() || null,
            });
            // Keep the cached user object in step so the header updates too.
            try {
                const u = JSON.parse(localStorage.getItem('user') || '{}');
                u.displayName = profile.displayName.trim();
                u.email = profile.email.trim();
                localStorage.setItem('user', JSON.stringify(u));
            } catch { /* cache is best-effort */ }
            toast.success(t('settings.profileSaved', 'Profile saved'));
        } catch (err) {
            setError(err.response?.data?.error || t('settings.profileFailed', 'Failed to save your profile'));
        } finally {
            setSavingProfile(false);
        }
    };

    const handleProfilePicUpload = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) {
            toast.error(t('settings.picTooBig', 'Image must be under 5MB'));
            return;
        }
        setUploadingPic(true);
        try {
            const fd = new FormData();
            fd.append('profilePicture', file);
            const res = await patientApi.post('/me/photo', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            const url = res.data?.profilePictureUrl || null;
            setProfilePicUrl(url);
            try {
                const u = JSON.parse(localStorage.getItem('user') || '{}');
                u.profilePictureUrl = url;
                localStorage.setItem('user', JSON.stringify(u));
            } catch { /* cache is best-effort */ }
            toast.success(t('settings.picUploaded', 'Profile picture updated'));
        } catch (err) {
            toast.error(err.response?.data?.error || t('settings.picFailed', 'Failed to upload picture'));
        } finally {
            setUploadingPic(false);
        }
    };

    const handleRemoveProfilePic = async () => {
        try {
            await patientApi.delete('/me/photo');
            setProfilePicUrl(null);
            try {
                const u = JSON.parse(localStorage.getItem('user') || '{}');
                delete u.profilePictureUrl;
                localStorage.setItem('user', JSON.stringify(u));
            } catch { /* cache is best-effort */ }
            toast.success(t('settings.picRemoved', 'Profile picture removed'));
        } catch (err) {
            toast.error(err.response?.data?.error || t('settings.picRemoveFailed', 'Failed to remove picture'));
        }
    };

    // ── Appearance ───────────────────────────────────────────────────────────
    const handleThemeToggle = () => {
        const next = theme === 'dark' ? 'light' : 'dark';
        setTheme(next);
        localStorage.setItem('theme', next);
        document.documentElement.setAttribute('data-theme', next);
    };

    const handleLanguageChange = (code) => {
        setLanguage(code);
        localStorage.setItem('language', code);
        i18n.changeLanguage(code);
        document.documentElement.lang = code;
        document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    };

    const handleFontSize = (size) => {
        setFontSize(size);
        localStorage.setItem('tebrazi_font_size', size);
        document.documentElement.style.fontSize = FONT_SIZES[size];
    };

    const handleContrast = (on) => {
        setHighContrast(on);
        localStorage.setItem('tebrazi_high_contrast', String(on));
        document.documentElement.style.filter = on ? 'contrast(1.15)' : 'none';
    };

    // ── Clinic ───────────────────────────────────────────────────────────────
    const handleJoinClinic = async () => {
        if (joinPin.trim().length !== 4) return;
        setJoiningClinic(true);
        try {
            const res = await patientApi.post('/join-clinic', { pin: joinPin.trim() });
            toast.success(res.data?.message || t('settings.joined', `Joined ${res.data?.clinicName || 'the clinic'}`));
            setJoinPin('');
            const ctx = await patientApi.get('/context').catch(() => null);
            if (ctx) setContext(ctx.data);
        } catch (err) {
            setError(err.response?.data?.error || t('settings.joinFailed', 'Could not join with that PIN'));
        } finally {
            setJoiningClinic(false);
        }
    };

    // ── Exports ──────────────────────────────────────────────────────────────
    const runExport = async (kind) => {
        setExporting(kind);
        try {
            const path = kind === 'account' ? '/me/export' : '/health-export';
            const name = kind === 'account' ? 'tebrazi-data-export' : 'tebrazi-health-export';
            const res = await patientApi.get(path);
            downloadJson(res.data, `${name}-${new Date().toISOString().split('T')[0]}.json`);
            toast.success(t('settings.exported', 'Export downloaded'));
        } catch (err) {
            setError(err.response?.data?.error || t('settings.exportFailed', 'Failed to generate the export'));
        } finally {
            setExporting(null);
        }
    };

    if (loading) return <LoadingSpinner message={t('settings.loading', 'Loading your settings...')} />;

    return (
        <div style={{ padding: '2rem', maxWidth: '820px', margin: '0 auto' }}>
            <div style={{ marginBottom: '1.5rem' }}>
                <h1 style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 4px' }}>
                    {t('settings.title', 'Settings')}
                </h1>
                <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                    {t('patientSettings.subtitle', 'Your account, how the app looks, and your data')}
                </p>
            </div>

            {/* Tabs */}
            <div style={{ display: 'flex', gap: 4, marginBottom: 20, flexWrap: 'wrap' }}>
                {TABS.map(tab => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                        <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
                            display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 8,
                            border: `1px solid ${active ? 'rgba(224,170,62,0.3)' : 'var(--border)'}`,
                            backgroundColor: active ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)',
                            color: active ? 'var(--primary, #E0AA3E)' : 'var(--text-muted)',
                            fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer',
                        }}>
                            <Icon size={15} /> {t(`settings.tab.${tab.id}`, tab.label)}
                        </button>
                    );
                })}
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

            {/* ── Profile ── */}
            {activeTab === 'profile' && (
                <div style={section}>
                    <h2 style={heading}><User size={20} /> {t('settings.profileInfo', 'Profile Information')}</h2>

                    <div style={{
                        display: 'flex', alignItems: 'center', gap: 20, marginBottom: 24,
                        paddingBottom: 20, borderBottom: '1px solid var(--border)', flexWrap: 'wrap',
                    }}>
                        <div style={{ position: 'relative' }}>
                            {profilePicUrl ? (
                                <img src={profilePicUrl} alt={t('settings.profilePicture', 'Profile Picture')}
                                    style={{ width: 80, height: 80, borderRadius: '50%', objectFit: 'cover', border: '3px solid rgba(224,170,62,0.3)' }} />
                            ) : (
                                <div style={{
                                    width: 80, height: 80, borderRadius: '50%', background: 'rgba(224,170,62,0.12)',
                                    border: '3px solid rgba(224,170,62,0.2)', display: 'flex', alignItems: 'center',
                                    justifyContent: 'center', fontSize: '1.5rem', fontWeight: 700, color: 'var(--primary, #E0AA3E)',
                                }}>{(profile.displayName || '?').charAt(0).toUpperCase()}</div>
                            )}
                            <label htmlFor="patient-profile-pic" style={{
                                position: 'absolute', bottom: -2, right: -2, width: 28, height: 28, borderRadius: '50%',
                                backgroundColor: 'var(--primary, #E0AA3E)', color: '#000',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                cursor: uploadingPic ? 'wait' : 'pointer', border: '2px solid var(--bg-surface)',
                            }}>
                                {uploadingPic ? <Loader2 size={14} /> : <Camera size={14} />}
                            </label>
                            <input
                                id="patient-profile-pic"
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif"
                                onChange={handleProfilePicUpload}
                                style={{ display: 'none' }}
                                disabled={uploadingPic}
                            />
                        </div>
                        <div>
                            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: 4 }}>
                                {t('settings.profilePicture', 'Profile Picture')}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 8 }}>
                                {t('settings.picHint', 'JPG, PNG, WebP or GIF. Max 5MB.')}
                            </div>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                <label htmlFor="patient-profile-pic" style={{
                                    padding: '5px 14px', borderRadius: 6, border: '1px solid rgba(224,170,62,0.3)',
                                    background: 'rgba(224,170,62,0.08)', color: 'var(--primary, #E0AA3E)',
                                    fontSize: '0.78rem', fontWeight: 600, cursor: uploadingPic ? 'wait' : 'pointer',
                                }}>{uploadingPic ? t('settings.uploading', 'Uploading...') : t('settings.uploadPhoto', 'Upload Photo')}</label>
                                {profilePicUrl && (
                                    <button onClick={handleRemoveProfilePic} style={{
                                        padding: '5px 14px', borderRadius: 6, border: '1px solid rgba(220,38,38,0.2)',
                                        background: 'rgba(220,38,38,0.06)', color: '#ef4444',
                                        fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer',
                                    }}>{t('common.remove', 'Remove')}</button>
                                )}
                            </div>
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginBottom: 20 }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: 5, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                                {t('settings.displayName', 'Display Name')}
                            </label>
                            <input type="text" value={profile.displayName} onChange={e => setProfile(p => ({ ...p, displayName: e.target.value }))} style={inputStyle} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: 5, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                                <Mail size={13} style={{ marginRight: 4, verticalAlign: 'middle' }} />{t('settings.email', 'Email')}
                            </label>
                            <input type="email" value={profile.email} onChange={e => setProfile(p => ({ ...p, email: e.target.value }))} style={inputStyle} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: 5, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                                {t('settings.phone', 'Phone')}
                            </label>
                            <input type="tel" value={profile.phone} onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))} style={inputStyle} placeholder="+20 100 000 0000" />
                        </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button onClick={handleSaveProfile} disabled={savingProfile || !profile.displayName.trim()} style={{
                            padding: '10px 24px', borderRadius: 8, border: 'none',
                            backgroundColor: 'var(--primary, #E0AA3E)', color: '#000', fontWeight: 700, fontSize: '0.9rem',
                            cursor: savingProfile ? 'wait' : 'pointer',
                            opacity: savingProfile || !profile.displayName.trim() ? 0.6 : 1,
                            display: 'flex', alignItems: 'center', gap: 6,
                        }}>
                            <Check size={15} /> {savingProfile ? t('common.saving', 'Saving...') : t('common.saveChanges', 'Save Changes')}
                        </button>
                    </div>
                </div>
            )}

            {/* ── Appearance ── */}
            {activeTab === 'appearance' && (
                <div style={section}>
                    <h2 style={heading}>
                        {theme === 'dark' ? <Moon size={20} /> : <Sun size={20} />} {t('settings.appearance', 'Appearance')}
                    </h2>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingBottom: 14, borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
                        <div>
                            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)' }}>{t('settings.theme', 'Theme')}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{t('settings.themeHint', 'Choose your preferred colour scheme')}</div>
                        </div>
                        <button onClick={handleThemeToggle} style={{
                            display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 8,
                            border: '1px solid var(--border)', background: 'none', color: 'var(--text-main)',
                            fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer',
                        }}>
                            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                            {theme === 'dark' ? t('settings.light', 'Light') : t('settings.dark', 'Dark')}
                        </button>
                    </div>

                    <div style={{ padding: '14px 0', borderBottom: '1px solid var(--border)' }}>
                        <label style={{ display: 'block', marginBottom: 6, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                            <Globe size={13} style={{ marginRight: 4, verticalAlign: 'middle' }} />{t('settings.language', 'Language')}
                        </label>
                        <select value={language} onChange={e => handleLanguageChange(e.target.value)} style={inputStyle}>
                            {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.name}</option>)}
                        </select>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '14px 0', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
                        <div>
                            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Type size={15} /> {t('settings.fontSize', 'Font Size')}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{t('settings.fontSizeHint', 'Adjust text size for readability')}</div>
                        </div>
                        <div style={{ display: 'flex', gap: 4 }}>
                            {Object.keys(FONT_SIZES).map(s => (
                                <button key={s} onClick={() => handleFontSize(s)} style={{
                                    padding: '4px 12px', borderRadius: 6, border: 'none', cursor: 'pointer',
                                    backgroundColor: fontSize === s ? 'rgba(224,170,62,0.15)' : 'transparent',
                                    color: fontSize === s ? 'var(--primary, #E0AA3E)' : 'var(--text-muted)',
                                    fontSize: s === 'small' ? '0.7rem' : s === 'large' ? '1rem' : '0.85rem',
                                    fontWeight: 600, textTransform: 'capitalize',
                                }}>{s}</button>
                            ))}
                        </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingTop: 14, flexWrap: 'wrap' }}>
                        <div>
                            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Contrast size={15} /> {t('settings.highContrast', 'High Contrast')}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{t('settings.highContrastHint', 'Increase contrast for better visibility')}</div>
                        </div>
                        <button onClick={() => handleContrast(!highContrast)} style={{
                            width: 48, height: 26, borderRadius: 13, border: 'none', cursor: 'pointer', padding: 3,
                            backgroundColor: highContrast ? 'var(--primary, #E0AA3E)' : 'var(--border)',
                            display: 'flex', justifyContent: highContrast ? 'flex-end' : 'flex-start', alignItems: 'center',
                        }} aria-pressed={highContrast} aria-label={t('settings.highContrast', 'High Contrast')}>
                            <span style={{ width: 20, height: 20, borderRadius: '50%', backgroundColor: '#fff', display: 'block' }} />
                        </button>
                    </div>
                </div>
            )}

            {/* ── Clinic access ── */}
            {activeTab === 'clinic' && (
                <div style={section}>
                    <h2 style={heading}><Building2 size={20} /> {t('settings.clinicAccess', 'Clinic Access')}</h2>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: '0 0 16px' }}>
                        {t('settings.clinicHint', 'Got a 4-digit PIN from a clinic? Enter it here to link your account.')}
                    </p>

                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 16 }}>
                        <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={joinPin}
                            onChange={e => setJoinPin(e.target.value.replace(/\D/g, ''))}
                            onKeyDown={e => e.key === 'Enter' && handleJoinClinic()}
                            placeholder="0000"
                            style={{
                                ...inputStyle, width: 120, textAlign: 'center',
                                fontSize: '1.3rem', fontWeight: 700, letterSpacing: '0.4em',
                            }}
                        />
                        <button onClick={handleJoinClinic} disabled={joiningClinic || joinPin.length !== 4} style={{
                            padding: '10px 22px', borderRadius: 8, border: 'none',
                            backgroundColor: 'var(--primary, #E0AA3E)', color: '#000', fontWeight: 700, fontSize: '0.88rem',
                            cursor: joiningClinic || joinPin.length !== 4 ? 'not-allowed' : 'pointer',
                            opacity: joiningClinic || joinPin.length !== 4 ? 0.6 : 1,
                        }}>{joiningClinic ? t('settings.joining', 'Joining...') : t('settings.joinClinic', 'Join Clinic')}</button>
                    </div>

                    {context && (
                        <div style={{ padding: 14, borderRadius: 10, backgroundColor: 'var(--bg-input)', border: '1px solid var(--border)' }}>
                            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: 6 }}>
                                {t('settings.yourContext', 'Your clinic access')}
                            </div>
                            {(context.contexts || context.clinics || []).length > 0 ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                    {(context.contexts || context.clinics).map((c, i) => (
                                        <div key={c.id || i} style={{ fontSize: '0.82rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <Building2 size={13} style={{ color: 'var(--primary, #E0AA3E)' }} />
                                            {c.name || c.clinicName}
                                            {c.role && <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>({c.role})</span>}
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                    {t('settings.noClinics', 'You are not linked to any clinic yet.')}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* ── My data ── */}
            {activeTab === 'data' && (
                <>
                    <div style={section}>
                        <h2 style={heading}><Shield size={20} /> {t('settings.healthExport', 'Export Health Data')}</h2>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: '0 0 16px' }}>
                            {t('settings.healthExportHint', 'Download a complete copy of your health record as a structured JSON file.')}
                        </p>
                        <div style={{ padding: 14, borderRadius: 10, marginBottom: 16, backgroundColor: 'var(--bg-input)', border: '1px solid var(--border)' }}>
                            <div style={{ fontSize: '0.82rem', color: 'var(--text-main)', fontWeight: 600, marginBottom: 6 }}>
                                {t('settings.included', 'Included data')}
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 4, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                {[
                                    t('settings.dataProfile', 'Personal profile'),
                                    t('settings.dataMeds', 'Medications'),
                                    t('settings.dataAllergies', 'Allergies'),
                                    t('settings.dataConditions', 'Conditions'),
                                    t('settings.dataVisits', 'Visit summaries'),
                                    t('settings.dataRx', 'Prescriptions'),
                                    t('settings.dataAppointments', 'Appointment history'),
                                    t('settings.dataFamily', 'Family members'),
                                ].map(item => <div key={item}>✓ {item}</div>)}
                            </div>
                        </div>
                        <button onClick={() => runExport('health')} disabled={exporting === 'health'} style={{
                            padding: '10px 22px', borderRadius: 8, border: 'none',
                            backgroundColor: 'var(--primary, #E0AA3E)', color: '#000', fontWeight: 700, fontSize: '0.88rem',
                            cursor: exporting === 'health' ? 'wait' : 'pointer', opacity: exporting === 'health' ? 0.7 : 1,
                            display: 'flex', alignItems: 'center', gap: 6,
                        }}>
                            <Download size={16} /> {exporting === 'health' ? t('settings.generating', 'Generating...') : t('settings.downloadHealth', 'Download My Health Data')}
                        </button>
                    </div>

                    <div style={section}>
                        <h2 style={heading}><Download size={20} /> {t('settings.accountExport', 'Export Account Data')}</h2>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: '0 0 16px' }}>
                            {t('settings.accountExportHint', 'Everything tied to your account — profile, visits, prescriptions, appointments, connections and notifications.')}
                        </p>
                        <button onClick={() => runExport('account')} disabled={exporting === 'account'} style={{
                            padding: '10px 22px', borderRadius: 8, border: '1px solid var(--border)',
                            background: 'none', color: 'var(--text-main)', fontWeight: 600, fontSize: '0.88rem',
                            cursor: exporting === 'account' ? 'wait' : 'pointer', opacity: exporting === 'account' ? 0.7 : 1,
                            display: 'flex', alignItems: 'center', gap: 6,
                        }}>
                            <Download size={16} /> {exporting === 'account' ? t('settings.generating', 'Generating...') : t('settings.downloadAccount', 'Download My Data')}
                        </button>
                    </div>
                </>
            )}
        </div>
    );
};

export default SettingsPage;
