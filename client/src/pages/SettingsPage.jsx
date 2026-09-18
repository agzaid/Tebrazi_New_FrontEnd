import { useState, useEffect, useCallback } from 'react';
import {
    getOrganization as fetchOrg,
    updateOrganization,
    getOrganizationMembers,
    inviteMember,
    getInvitations as fetchInvitations,
    revokeInvitation,
    updateMemberRole,
    removeMember as removeOrgMember,
    getSubscription as fetchSubscription
} from '../services/organizationService';
import toast from '../utils/toast';
import ConfirmModal from '../components/ConfirmModal';
import api from '../services/api';
import {
    User, Mail, Globe, Moon, Sun, Bell, Shield, Key,
    Building2, Users, CreditCard, Crown, Copy, Check,
    UserPlus, Trash2, ChevronDown, Zap, Download, AlertTriangle, Camera
} from 'lucide-react';
import './SettingsPage.css';

const PHYSICIAN_TABS = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'appearance', label: 'Appearance', icon: Globe },
    { id: 'organization', label: 'Organization', icon: Building2 },
    { id: 'team', label: 'Team', icon: Users },
    { id: 'subscription', label: 'Subscription', icon: CreditCard },
    { id: 'privacy', label: 'Data & Privacy', icon: Shield }
];

const PATIENT_TABS = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'appearance', label: 'Appearance', icon: Globe },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'privacy', label: 'Privacy', icon: Shield },
    { id: 'health-data', label: 'Health Data', icon: Download },
];

const ROLE_LABELS = { OWNER: 'Owner', ADMIN: 'Admin', MEMBER: 'Member', VIEWER: 'Viewer' };

function SettingsPage() {
    const [activeTab, setActiveTab] = useState('profile');

    // ─── Profile State ───
    const [settings, setSettings] = useState({
        displayName: '',
        email: '',
        language: 'en',
        theme: 'dark',
        notifications: true,
        twoFactor: false
    });

    // ─── Organization State ───
    const [org, setOrg] = useState(null);
    const [orgForm, setOrgForm] = useState({ name: '' });
    const [orgLoading, setOrgLoading] = useState(false);
    const [userRole, setUserRole] = useState(null);

    // ─── Team State ───
    const [members, setMembers] = useState([]);
    const [invitations, setInvitations] = useState([]);
    const [inviteForm, setInviteForm] = useState({ email: '', role: 'MEMBER' });
    const [inviteLink, setInviteLink] = useState(null);
    const [linkCopied, setLinkCopied] = useState(false);
    const [teamLoading, setTeamLoading] = useState(false);
    const [removeMemberTarget, setRemoveMemberTarget] = useState(null);

    // ─── Subscription State ───
    const [subscription, setSubscription] = useState(null);
    const [usage, setUsage] = useState(null);

    // ─── Privacy State (M5/M6) ───
    const [deleteConfirm, setDeleteConfirm] = useState('');
    const [exporting, setExporting] = useState(false);
    const [deleting, setDeleting] = useState(false);

    // ─── PJ3: Notification Preferences ───
    const [notifPrefs, setNotifPrefs] = useState(() => {
        try { return JSON.parse(localStorage.getItem('tebrazi_notif_prefs') || '{}'); }
        catch { return {}; }
    });

    // ─── PJ4: Accessibility ───
    const [fontSize, setFontSize] = useState(() => localStorage.getItem('tebrazi_font_size') || 'medium');
    const [highContrast, setHighContrast] = useState(() => localStorage.getItem('tebrazi_high_contrast') === 'true');

    // ─── Profile Picture ───
    const [profilePicUrl, setProfilePicUrl] = useState(null);
    const [uploadingPic, setUploadingPic] = useState(false);

    // ─── Join Clinic (Staff PIN) ───
    const [joinPin, setJoinPin] = useState('');
    const [joiningClinic, setJoiningClinic] = useState(false);
    const [joinError, setJoinError] = useState('');
    const [joinSuccess, setJoinSuccess] = useState('');

    const handleJoinClinic = async () => {
        if (joinPin.length !== 4) return;
        setJoiningClinic(true);
        setJoinError('');
        setJoinSuccess('');
        try {
            const res = await api.post('/clinics/join-by-pin', { pin: joinPin });
            setJoinSuccess(res.data.message || `Joined ${res.data.clinicName}!`);
            setJoinPin('');
        } catch (err) {
            setJoinError(err.response?.data?.error || 'Failed to join clinic');
        } finally {
            setJoiningClinic(false);
        }
    };

    // ─── Determine user type ───
    const [userType] = useState(() => {
        try { return JSON.parse(localStorage.getItem('user'))?.userType || 'PATIENT'; } catch { return 'PATIENT'; }
    });
    const isPatient = userType === 'PATIENT';
    const TABS = isPatient ? PATIENT_TABS : PHYSICIAN_TABS;

    // ─── Load Profile ───
    useEffect(() => {
        const user = localStorage.getItem('user');
        const theme = localStorage.getItem('theme') || 'dark';
        const language = localStorage.getItem('language') || 'en';
        if (user) {
            const userData = JSON.parse(user);
            setSettings(prev => ({
                ...prev,
                displayName: userData.displayName || userData.name || '',
                email: userData.email || '',
                theme,
                language
            }));
            setProfilePicUrl(userData.profilePictureUrl || null);
        }
    }, []);

    // ─── Load Organization Data ───
    const loadOrganization = useCallback(async () => {
        try {
            const res = await fetchOrg();
            setOrg(res.data);
            setOrgForm({ name: res.data.name });
            setUserRole(res.data.userRole);
        } catch (err) {
            console.error('Failed to load organization:', err);
        }
    }, []);

    const loadMembers = useCallback(async () => {
        try {
            const res = await getOrganizationMembers();
            setMembers(res.data);
        } catch (err) {
            console.error('Failed to load members:', err);
        }
    }, []);

    const loadInvitations = useCallback(async () => {
        try {
            const res = await fetchInvitations();
            setInvitations(res.data);
        } catch (err) {
            console.error('Failed to load invitations:', err);
        }
    }, []);

    const loadSubscription = useCallback(async () => {
        try {
            const res = await fetchSubscription();
            setSubscription(res.data.subscription);
            setUsage(res.data.usage);
        } catch (err) {
            console.error('Failed to load subscription:', err);
        }
    }, []);

    // Load data when tab changes
    useEffect(() => {
        if (activeTab === 'organization') loadOrganization();
        if (activeTab === 'team') { loadMembers(); loadInvitations(); }
        if (activeTab === 'subscription') loadSubscription();
    }, [activeTab, loadOrganization, loadMembers, loadInvitations, loadSubscription]);

    // ─── Handlers ───
    const isAdmin = userRole === 'OWNER' || userRole === 'ADMIN';
    const isOwner = userRole === 'OWNER';

    const handleSaveProfile = () => {
        localStorage.setItem('theme', settings.theme);
        localStorage.setItem('language', settings.language);
        document.documentElement.setAttribute('data-theme', settings.theme);
        toast.success('Settings saved successfully!');
    };

    const handleProfilePicUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) { toast.error('Image must be under 5MB'); return; }
        if (!/\.(jpg|jpeg|png|webp|gif)$/i.test(file.name)) { toast.error('Only image files allowed'); return; }

        setUploadingPic(true);
        try {
            const formData = new FormData();
            formData.append('profilePicture', file);
            const res = await api.post('/auth/profile-picture', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            const newUrl = res.data.profilePictureUrl;
            setProfilePicUrl(newUrl);
            // Update localStorage user
            const u = JSON.parse(localStorage.getItem('user') || '{}');
            u.profilePictureUrl = newUrl;
            localStorage.setItem('user', JSON.stringify(u));
            toast.success('Profile picture updated!');
        } catch (err) {
            toast.error(err.response?.data?.error || 'Failed to upload');
        } finally { setUploadingPic(false); }
    };

    const handleRemoveProfilePic = async () => {
        try {
            await api.delete('/auth/profile-picture');
            setProfilePicUrl(null);
            const u = JSON.parse(localStorage.getItem('user') || '{}');
            delete u.profilePictureUrl;
            localStorage.setItem('user', JSON.stringify(u));
            toast.success('Profile picture removed');
        } catch { toast.error('Failed to remove'); }
    };

    const handleThemeToggle = () => {
        const newTheme = settings.theme === 'dark' ? 'light' : 'dark';
        setSettings(prev => ({ ...prev, theme: newTheme }));
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
    };

    const handleSaveOrg = async () => {
        setOrgLoading(true);
        try {
            await updateOrganization({ name: orgForm.name });
            await loadOrganization();
            toast.success('Organization updated!');
        } catch (err) {
            toast.error(err.response?.data?.error || 'Failed to update');
        } finally {
            setOrgLoading(false);
        }
    };

    const handleInvite = async () => {
        if (!inviteForm.email) return;
        setTeamLoading(true);
        try {
            const res = await inviteMember(inviteForm.email, inviteForm.role);
            setInviteLink(res.data.inviteLink);
            setInviteForm({ email: '', role: 'MEMBER' });
            loadInvitations();
        } catch (err) {
            toast.error(err.response?.data?.error || err.response?.data?.message || 'Failed to invite');
        } finally {
            setTeamLoading(false);
        }
    };

    const handleCopyLink = () => {
        if (inviteLink) {
            navigator.clipboard.writeText(inviteLink);
            setLinkCopied(true);
            setTimeout(() => setLinkCopied(false), 2000);
        }
    };

    const handleChangeRole = async (memberId, newRole) => {
        try {
            await updateMemberRole(memberId, newRole);
            loadMembers();
        } catch (err) {
            toast.error(err.response?.data?.error || 'Failed to change role');
        }
    };

    const handleRemoveMember = (memberId, name) => {
        setRemoveMemberTarget({ id: memberId, name });
    };

    const confirmRemoveMember = async () => {
        if (!removeMemberTarget) return;
        const { id } = removeMemberTarget;
        setRemoveMemberTarget(null);
        try {
            await removeOrgMember(id);
            loadMembers();
        } catch (err) {
            toast.error(err.response?.data?.error || 'Failed to remove member');
        }
    };

    const handleRevokeInvite = async (inviteId) => {
        try {
            await revokeInvitation(inviteId);
            loadInvitations();
        } catch (err) {
            toast.error(err.response?.data?.error || 'Failed to revoke invitation');
        }
    };

    const getInitials = (name) => {
        if (!name) return '?';
        return name.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase();
    };

    const formatStorage = (bytes) => {
        if (bytes < 0) return 'Unlimited';
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
        return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
    };

    const getUsageBarClass = (pct) => {
        if (pct >= 90) return 'usage-bar-fill danger';
        if (pct >= 70) return 'usage-bar-fill warning';
        return 'usage-bar-fill';
    };

    // ─── Toggle Component ───
    const Toggle = ({ checked, onChange }) => (
        <label style={{ position: 'relative', display: 'inline-block', width: '48px', height: '24px' }}>
            <input type="checkbox" checked={checked} onChange={onChange} style={{ opacity: 0, width: 0, height: 0 }} />
            <span style={{
                position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0,
                backgroundColor: checked ? '#E0AA3E' : 'var(--border)',
                transition: '0.3s', borderRadius: '24px'
            }}>
                <span style={{
                    position: 'absolute', height: '18px', width: '18px',
                    left: checked ? '26px' : '3px', bottom: '3px',
                    backgroundColor: 'white', transition: '0.3s', borderRadius: '50%'
                }} />
            </span>
        </label>
    );

    // ─── RENDER ───
    return (
        <div className="settings-page">
            <h1>Settings</h1>
            <p className="settings-subtitle">Manage your account, organization, and subscription</p>

            {/* Tab Bar */}
            <div className="settings-tabs">
                {TABS.map(tab => {
                    const Icon = tab.icon;
                    return (
                        <button
                            key={tab.id}
                            className={`settings-tab ${activeTab === tab.id ? 'active' : ''}`}
                            onClick={() => setActiveTab(tab.id)}
                        >
                            <Icon size={16} />
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* ═══════════════ PROFILE TAB ═══════════════ */}
            {activeTab === 'profile' && (
                <>
                    <div className="settings-section">
                        <h2><User size={20} /> Profile Information</h2>

                        {/* Profile Picture */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '20px', marginBottom: '24px', paddingBottom: '20px', borderBottom: '1px solid var(--border)' }}>
                            <div style={{ position: 'relative' }}>
                                {profilePicUrl ? (
                                    <img
                                        src={profilePicUrl}
                                        alt="Profile"
                                        style={{ width: 80, height: 80, borderRadius: '50%', objectFit: 'cover', border: '3px solid rgba(224,170,62,0.3)' }}
                                    />
                                ) : (
                                    <div style={{
                                        width: 80, height: 80, borderRadius: '50%',
                                        background: 'linear-gradient(135deg, rgba(224,170,62,0.15), rgba(224,170,62,0.05))',
                                        border: '3px solid rgba(224,170,62,0.2)',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        fontSize: '1.5rem', fontWeight: 700, color: '#E0AA3E'
                                    }}>
                                        {(settings.displayName || '?').charAt(0).toUpperCase()}
                                    </div>
                                )}
                                <label htmlFor="profilePicInput" style={{
                                    position: 'absolute', bottom: -2, right: -2,
                                    width: 28, height: 28, borderRadius: '50%',
                                    backgroundColor: '#E0AA3E', color: '#000',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    cursor: uploadingPic ? 'wait' : 'pointer',
                                    border: '2px solid var(--bg-surface)',
                                    boxShadow: '0 2px 6px rgba(0,0,0,0.3)'
                                }}>
                                    <Camera size={14} />
                                </label>
                                <input
                                    id="profilePicInput"
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp,image/gif"
                                    onChange={handleProfilePicUpload}
                                    style={{ display: 'none' }}
                                    disabled={uploadingPic}
                                />
                            </div>
                            <div>
                                <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>
                                    Profile Picture
                                </div>
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                                    JPG, PNG, WebP or GIF. Max 5MB.
                                </div>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    <label htmlFor="profilePicInput" style={{
                                        padding: '5px 14px', borderRadius: '6px',
                                        border: '1px solid rgba(224,170,62,0.3)',
                                        background: 'rgba(224,170,62,0.08)',
                                        color: '#E0AA3E', fontSize: '0.78rem', fontWeight: 600,
                                        cursor: uploadingPic ? 'wait' : 'pointer'
                                    }}>
                                        {uploadingPic ? 'Uploading...' : 'Upload Photo'}
                                    </label>
                                    {profilePicUrl && (
                                        <button onClick={handleRemoveProfilePic} style={{
                                            padding: '5px 14px', borderRadius: '6px',
                                            border: '1px solid rgba(220,38,38,0.2)',
                                            background: 'rgba(220,38,38,0.06)',
                                            color: '#ef4444', fontSize: '0.78rem', fontWeight: 600,
                                            cursor: 'pointer'
                                        }}>
                                            Remove
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                        <div className="settings-field">
                            <label className="settings-label">Display Name</label>
                            <input
                                className="settings-input"
                                type="text"
                                value={settings.displayName}
                                onChange={(e) => setSettings(prev => ({ ...prev, displayName: e.target.value }))}
                            />
                        </div>
                        <div className="settings-field">
                            <label className="settings-label"><Mail size={14} style={{ marginRight: 4 }} />Email</label>
                            <input
                                className="settings-input"
                                type="email"
                                value={settings.email}
                                onChange={(e) => setSettings(prev => ({ ...prev, email: e.target.value }))}
                            />
                        </div>
                    </div>

                    <div className="settings-section">
                        <h2><Bell size={20} /> Notifications</h2>
                        <div className="settings-toggle-row">
                            <div className="settings-toggle-info">
                                <h3>Push Notifications</h3>
                                <p>Receive notifications about important updates</p>
                            </div>
                            <Toggle
                                checked={settings.notifications}
                                onChange={(e) => setSettings(prev => ({ ...prev, notifications: e.target.checked }))}
                            />
                        </div>
                    </div>

                    <div className="settings-section">
                        <h2><Shield size={20} /> Security</h2>
                        <div className="settings-toggle-row">
                            <div className="settings-toggle-info">
                                <h3>Two-Factor Authentication</h3>
                                <p>Add an extra layer of security to your account</p>
                            </div>
                            <Toggle
                                checked={settings.twoFactor}
                                onChange={(e) => setSettings(prev => ({ ...prev, twoFactor: e.target.checked }))}
                            />
                        </div>
                        <button className="settings-btn-outline" style={{ marginTop: '1rem' }}>
                            <Key size={16} /> Change Password
                        </button>
                    </div>

                    {/* Join a Clinic — for staff onboarding via PIN */}
                    {isPatient && (
                        <div className="settings-section">
                            <h2><Building2 size={20} /> Join a Clinic</h2>
                            <p style={{ fontSize: '0.82rem', color: 'var(--text-dim)', marginBottom: '16px' }}>
                                If a physician gave you a 4-digit staff PIN, enter it below to join their clinic.
                            </p>
                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                <input
                                    className="settings-input"
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={4}
                                    placeholder="Enter 4-digit PIN"
                                    value={joinPin}
                                    onChange={e => { if (/^\d{0,4}$/.test(e.target.value)) setJoinPin(e.target.value); setJoinError(''); }}
                                    style={{ maxWidth: '160px', textAlign: 'center', fontSize: '1.2rem', fontWeight: '700', letterSpacing: '0.3em', fontFamily: 'monospace' }}
                                />
                                <button
                                    className="settings-btn-gold"
                                    onClick={handleJoinClinic}
                                    disabled={joiningClinic || joinPin.length !== 4}
                                    style={{ opacity: joinPin.length === 4 && !joiningClinic ? 1 : 0.5 }}
                                >
                                    {joiningClinic ? 'Joining...' : 'Join'}
                                </button>
                            </div>
                            {joinError && (
                                <div style={{ marginTop: '8px', fontSize: '0.8rem', color: '#ef4444' }}>{joinError}</div>
                            )}
                            {joinSuccess && (
                                <div style={{ marginTop: '8px', fontSize: '0.82rem', color: '#22c55e', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <Check size={14} /> {joinSuccess}
                                </div>
                            )}
                        </div>
                    )}

                    <div className="settings-footer">
                        <button className="settings-btn-outline">Cancel</button>
                        <button className="settings-btn-gold" onClick={handleSaveProfile}>Save Changes</button>
                    </div>
                </>
            )}

            {/* ═══════════════ APPEARANCE TAB ═══════════════ */}
            {activeTab === 'appearance' && (
                <div className="settings-section">
                    <h2>{settings.theme === 'dark' ? <Moon size={20} /> : <Sun size={20} />} Appearance</h2>

                    <div className="settings-toggle-row">
                        <div className="settings-toggle-info">
                            <h3>Theme</h3>
                            <p>Choose your preferred color scheme</p>
                        </div>
                        <button className="settings-btn-outline" onClick={handleThemeToggle}>
                            {settings.theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                            {settings.theme === 'dark' ? 'Light' : 'Dark'}
                        </button>
                    </div>

                    <div className="settings-field" style={{ marginTop: '1rem' }}>
                        <label className="settings-label"><Globe size={14} style={{ marginRight: 4 }} />Language</label>
                        <select
                            className="settings-input"
                            value={settings.language}
                            onChange={(e) => setSettings(prev => ({ ...prev, language: e.target.value }))}
                        >
                            <option value="en">English</option>
                            <option value="ar">العربية (Arabic)</option>
                            <option value="fr">Français (French)</option>
                            <option value="de">Deutsch (German)</option>
                            <option value="sw">Kiswahili (Swahili)</option>
                        </select>
                    </div>

                    {/* PJ4: Font Size */}
                    <div className="settings-toggle-row" style={{ marginTop: '1rem' }}>
                        <div className="settings-toggle-info">
                            <h3>Font Size</h3>
                            <p>Adjust text size for readability</p>
                        </div>
                        <div style={{ display: 'flex', gap: '4px' }}>
                            {['small', 'medium', 'large'].map(s => (
                                <button key={s} onClick={() => {
                                    setFontSize(s);
                                    localStorage.setItem('tebrazi_font_size', s);
                                    document.documentElement.style.fontSize = s === 'small' ? '14px' : s === 'large' ? '18px' : '16px';
                                }} style={{
                                    padding: '4px 12px', borderRadius: '6px', border: 'none',
                                    backgroundColor: fontSize === s ? 'rgba(224,170,62,0.15)' : 'transparent',
                                    color: fontSize === s ? '#E0AA3E' : 'var(--text-muted)',
                                    fontSize: s === 'small' ? '0.7rem' : s === 'large' ? '1rem' : '0.85rem',
                                    fontWeight: '600', cursor: 'pointer', textTransform: 'capitalize'
                                }}>{s}</button>
                            ))}
                        </div>
                    </div>

                    {/* PJ4: High Contrast */}
                    <div className="settings-toggle-row" style={{ marginTop: '0.5rem' }}>
                        <div className="settings-toggle-info">
                            <h3>High Contrast</h3>
                            <p>Increase contrast for better visibility</p>
                        </div>
                        <Toggle
                            checked={highContrast}
                            onChange={(e) => {
                                setHighContrast(e.target.checked);
                                localStorage.setItem('tebrazi_high_contrast', e.target.checked);
                                document.documentElement.style.filter = e.target.checked ? 'contrast(1.15)' : 'none';
                            }}
                        />
                    </div>
                </div>
            )}

            {/* ═══════════════ ORGANIZATION TAB ═══════════════ */}
            {activeTab === 'organization' && (
                <div className="settings-section">
                    <h2><Building2 size={20} /> Organization Details</h2>

                    {org ? (
                        <>
                            <div className="settings-field">
                                <label className="settings-label">Organization Name</label>
                                <input
                                    className="settings-input"
                                    type="text"
                                    value={orgForm.name}
                                    onChange={(e) => setOrgForm({ name: e.target.value })}
                                    disabled={!isAdmin}
                                />
                            </div>
                            <div className="settings-field">
                                <label className="settings-label">Slug (URL identifier)</label>
                                <input className="settings-input" type="text" value={org.slug || ''} disabled />
                            </div>
                            <div className="settings-field">
                                <label className="settings-label">Your Role</label>
                                <span className={`role-badge ${(userRole || '').toLowerCase()}`}>
                                    {ROLE_LABELS[userRole] || userRole}
                                </span>
                            </div>
                            <div className="settings-field">
                                <label className="settings-label">Members</label>
                                <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{org.memberCount}</span>
                            </div>

                            {isAdmin && (
                                <div className="settings-footer" style={{ marginTop: '1rem' }}>
                                    <button
                                        className="settings-btn-gold"
                                        onClick={handleSaveOrg}
                                        disabled={orgLoading}
                                    >
                                        {orgLoading ? 'Saving...' : 'Save Organization'}
                                    </button>
                                </div>
                            )}
                        </>
                    ) : (
                        <p style={{ color: 'var(--text-muted)' }}>Loading organization...</p>
                    )}
                </div>
            )}

            {/* ═══════════════ TEAM TAB ═══════════════ */}
            {activeTab === 'team' && (
                <>
                    {/* Invite Section */}
                    {isAdmin && (
                        <div className="settings-section">
                            <h2><UserPlus size={20} /> Invite Member</h2>
                            <div className="invite-row">
                                <div className="settings-field">
                                    <label className="settings-label">Email Address</label>
                                    <input
                                        className="settings-input"
                                        type="email"
                                        value={inviteForm.email}
                                        onChange={(e) => setInviteForm(prev => ({ ...prev, email: e.target.value }))}
                                        placeholder="colleague@example.com"
                                    />
                                </div>
                                <select
                                    value={inviteForm.role}
                                    onChange={(e) => setInviteForm(prev => ({ ...prev, role: e.target.value }))}
                                >
                                    <option value="ADMIN">Admin</option>
                                    <option value="MEMBER">Member</option>
                                    <option value="VIEWER">Viewer</option>
                                </select>
                                <button
                                    className="settings-btn-gold"
                                    onClick={handleInvite}
                                    disabled={teamLoading || !inviteForm.email}
                                >
                                    {teamLoading ? 'Sending...' : 'Send Invite'}
                                </button>
                            </div>

                            {inviteLink && (
                                <div className="invite-link-banner">
                                    <Check size={16} color="#22C55E" />
                                    <code>{inviteLink}</code>
                                    <button className="settings-btn-outline" onClick={handleCopyLink} style={{ padding: '0.375rem 0.75rem' }}>
                                        {linkCopied ? <Check size={14} /> : <Copy size={14} />}
                                        {linkCopied ? 'Copied!' : 'Copy'}
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Members List */}
                    <div className="settings-section">
                        <h2><Users size={20} /> Team Members ({members.length})</h2>
                        {members.map(m => (
                            <div key={m.id} className="member-card">
                                <div className="member-info">
                                    <div className="member-avatar">
                                        {getInitials(m.user.displayName)}
                                    </div>
                                    <div className="member-details">
                                        <div className="name">{m.user.displayName}</div>
                                        <div className="email">{m.user.email}</div>
                                    </div>
                                </div>
                                <div className="member-actions">
                                    {isOwner && m.role !== 'OWNER' ? (
                                        <div style={{ position: 'relative', display: 'inline-block' }}>
                                            <select
                                                value={m.role}
                                                onChange={(e) => handleChangeRole(m.id, e.target.value)}
                                                style={{
                                                    appearance: 'none',
                                                    padding: '0.25rem 1.5rem 0.25rem 0.5rem',
                                                    border: '1px solid var(--border)',
                                                    borderRadius: '6px',
                                                    background: 'var(--bg-surface)',
                                                    color: 'var(--text-primary)',
                                                    fontSize: '0.8rem',
                                                    fontWeight: 600,
                                                    cursor: 'pointer'
                                                }}
                                            >
                                                <option value="ADMIN">Admin</option>
                                                <option value="MEMBER">Member</option>
                                                <option value="VIEWER">Viewer</option>
                                            </select>
                                            <ChevronDown size={12} style={{
                                                position: 'absolute', right: 6, top: '50%',
                                                transform: 'translateY(-50%)', pointerEvents: 'none',
                                                color: 'var(--text-muted)'
                                            }} />
                                        </div>
                                    ) : (
                                        <span className={`role-badge ${m.role.toLowerCase()}`}>
                                            {m.role === 'OWNER' && <Crown size={10} style={{ marginRight: 3 }} />}
                                            {ROLE_LABELS[m.role]}
                                        </span>
                                    )}
                                    {isAdmin && m.role !== 'OWNER' && (
                                        <button
                                            className="settings-btn-danger"
                                            onClick={() => handleRemoveMember(m.id, m.user.displayName)}
                                            title="Remove member"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                        {members.length === 0 && (
                            <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '1rem' }}>
                                No team members found
                            </p>
                        )}
                    </div>

                    {/* Pending Invitations */}
                    {isAdmin && invitations.length > 0 && (
                        <div className="settings-section">
                            <h2><Mail size={20} /> Pending Invitations ({invitations.length})</h2>
                            {invitations.map(inv => (
                                <div key={inv.id} className="member-card">
                                    <div className="member-info">
                                        <div className="member-avatar" style={{ opacity: 0.5 }}>
                                            {getInitials(inv.email)}
                                        </div>
                                        <div className="member-details">
                                            <div className="name">{inv.email}</div>
                                            <div className="email">
                                                {inv.expired
                                                    ? '⚠️ Expired'
                                                    : `Expires ${new Date(inv.expiresAt).toLocaleDateString()}`}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="member-actions">
                                        <span className={`role-badge ${inv.role.toLowerCase()}`}>
                                            {ROLE_LABELS[inv.role]}
                                        </span>
                                        <button
                                            className="settings-btn-danger"
                                            onClick={() => handleRevokeInvite(inv.id)}
                                            title="Revoke invitation"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </>
            )}

            {/* ═══════════════ SUBSCRIPTION TAB ═══════════════ */}
            {activeTab === 'subscription' && (
                <>
                    {usage ? (
                        <>
                            {/* Plan Card */}
                            <div className="plan-card">
                                <div className="plan-header">
                                    <div>
                                        <div className="plan-name">{usage.planName} Plan</div>
                                        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                                            {subscription?.status === 'ACTIVE' ? '✓ Active' : subscription?.status || 'Active'}
                                        </div>
                                    </div>
                                    <div className="plan-price">
                                        {usage.price === null ? 'Custom' : usage.price === 0 ? 'Free' : (
                                            <>${usage.price}<span>/mo</span></>
                                        )}
                                    </div>
                                </div>
                                <ul className="features-list">
                                    {(usage.features || []).map((f, i) => <li key={i}>{f}</li>)}
                                </ul>
                            </div>

                            {/* Usage Stats */}
                            <div className="settings-section">
                                <h2><Zap size={20} /> Resource Usage</h2>
                                {Object.entries(usage.stats || {}).map(([key, stat]) => {
                                    const labels = {
                                        members: 'Team Members',
                                        dashboards: 'Dashboards',
                                        reports: 'Reports',
                                        storage: 'Storage',
                                        chatMessages: 'AI Messages'
                                    };
                                    const displayValue = key === 'storage'
                                        ? `${formatStorage(stat.current)} / ${stat.unlimited ? '∞' : formatStorage(stat.limit)}`
                                        : `${stat.current} / ${stat.unlimited ? '∞' : stat.limit}`;

                                    return (
                                        <div key={key} className="usage-item">
                                            <div className="usage-label">
                                                <span className="label">{labels[key] || key}</span>
                                                <span className="value">{displayValue}</span>
                                            </div>
                                            <div className="usage-bar">
                                                <div
                                                    className={getUsageBarClass(stat.percentage)}
                                                    style={{ width: stat.unlimited ? '0%' : `${Math.min(stat.percentage, 100)}%` }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Upgrade CTA */}
                            {usage.plan !== 'ENTERPRISE' && (
                                <div className="settings-section" style={{ textAlign: 'center' }}>
                                    <h2 style={{ justifyContent: 'center' }}>
                                        <Zap size={20} /> Upgrade Your Plan
                                    </h2>
                                    <p style={{ color: 'var(--text-muted)', marginBottom: '1rem', fontSize: '0.9rem' }}>
                                        Need more resources? Upgrade to unlock higher limits and premium features.
                                    </p>
                                    <button
                                        className="settings-btn-gold"
                                        onClick={() => alert('Stripe integration coming soon! Contact support to upgrade.')}
                                    >
                                        <Zap size={16} />
                                        Upgrade Plan
                                    </button>
                                </div>
                            )}
                        </>
                    ) : (
                        <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem' }}>
                            Loading subscription info...
                        </p>
                    )}
                </>
            )}

            {/* ═══════════════ DATA & PRIVACY TAB (M5/M6) ═══════════════ */}
            {activeTab === 'privacy' && (
                <>
                    {/* Data Export (M5) */}
                    <div className="settings-section">
                        <h2><Download size={20} /> Export Your Data</h2>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '1rem' }}>
                            Download all your data as a JSON file. This includes your profile, visits, prescriptions, appointments, connections, and notifications.
                        </p>
                        <button
                            className="settings-btn-gold"
                            disabled={exporting}
                            onClick={async () => {
                                setExporting(true);
                                try {
                                    const token = localStorage.getItem('token');
                                    const response = await fetch('/api/auth/export-data', {
                                        headers: { Authorization: `Bearer ${token}` }
                                    });
                                    const blob = await response.blob();
                                    const url = URL.createObjectURL(blob);
                                    const a = document.createElement('a');
                                    a.href = url;
                                    a.download = `tebrazi-data-export-${new Date().toISOString().split('T')[0]}.json`;
                                    a.click();
                                    URL.revokeObjectURL(url);
                                } catch { alert('Failed to export data'); }
                                finally { setExporting(false); }
                            }}
                        >
                            <Download size={16} />
                            {exporting ? 'Generating...' : 'Download My Data'}
                        </button>
                    </div>

                    {/* Account Deletion (M6) */}
                    <div className="settings-section" style={{ borderColor: 'rgba(220,38,38,0.3)' }}>
                        <h2 style={{ color: '#ef4444' }}><AlertTriangle size={20} /> Danger Zone</h2>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '0.5rem' }}>
                            Permanently deactivate your account. This action cannot be easily undone.
                        </p>
                        <p style={{ color: '#fca5a5', fontSize: '0.82rem', marginBottom: '1rem' }}>
                            Type <strong>DELETE MY ACCOUNT</strong> below to confirm.
                        </p>
                        <div className="settings-field">
                            <input
                                className="settings-input"
                                type="text"
                                value={deleteConfirm}
                                onChange={(e) => setDeleteConfirm(e.target.value)}
                                placeholder='Type "DELETE MY ACCOUNT"'
                                style={{ borderColor: deleteConfirm === 'DELETE MY ACCOUNT' ? '#ef4444' : undefined }}
                            />
                        </div>
                        <button
                            className="settings-btn-danger"
                            disabled={deleteConfirm !== 'DELETE MY ACCOUNT' || deleting}
                            style={{ marginTop: '0.5rem', opacity: deleteConfirm !== 'DELETE MY ACCOUNT' ? 0.4 : 1 }}
                            onClick={async () => {
                                if (!confirm('Are you absolutely sure? This will deactivate your account.')) return;
                                setDeleting(true);
                                try {
                                    const token = localStorage.getItem('token');
                                    await fetch('/api/auth/delete-account', {
                                        method: 'DELETE',
                                        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ confirmation: 'DELETE MY ACCOUNT' })
                                    });
                                    localStorage.clear();
                                    window.location.href = '/login';
                                } catch { alert('Failed to delete account'); setDeleting(false); }
                            }}
                        >
                            <Trash2 size={16} />
                            {deleting ? 'Deleting...' : 'Delete My Account'}
                        </button>
                    </div>
                </>
            )}

            {/* ═══════════════ PJ3: PATIENT NOTIFICATION PREFERENCES ═══════════════ */}
            {activeTab === 'notifications' && (
                <div className="settings-section">
                    <h2><Bell size={20} /> Notification Preferences</h2>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1rem' }}>
                        Control which notifications you receive. Changes are saved automatically.
                    </p>
                    {[
                        { key: 'appointments', label: 'Appointments', desc: 'Booking confirmations, reminders, cancellations', icon: '📅' },
                        { key: 'prescriptions', label: 'Prescriptions', desc: 'New prescriptions from your doctor', icon: '💊' },
                        { key: 'messages', label: 'Messages', desc: 'New messages from doctors', icon: '💬' },
                        { key: 'reminders', label: 'Reminders', desc: 'Medication and follow-up reminders', icon: '⏰' },
                        { key: 'visits', label: 'Visit Summaries', desc: 'When visit notes become available', icon: '📋' },
                        { key: 'family', label: 'Family Alerts', desc: 'Health alerts for managed family members', icon: '👨‍👩‍👧' },
                    ].map(n => (
                        <div key={n.key} className="settings-toggle-row">
                            <div className="settings-toggle-info">
                                <h3>{n.icon} {n.label}</h3>
                                <p>{n.desc}</p>
                            </div>
                            <Toggle
                                checked={notifPrefs[n.key] !== false}
                                onChange={(e) => {
                                    const updated = { ...notifPrefs, [n.key]: e.target.checked };
                                    setNotifPrefs(updated);
                                    localStorage.setItem('tebrazi_notif_prefs', JSON.stringify(updated));
                                }}
                            />
                        </div>
                    ))}
                </div>
            )}

            {/* ═══════════════ PJ2: PATIENT PRIVACY CONTROLS ═══════════════ */}
            {activeTab === 'privacy' && isPatient && (
                <>
                    <div className="settings-section">
                        <h2><Shield size={20} /> Record Visibility</h2>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1rem' }}>
                            Control what connected doctors can see in your health profile.
                        </p>
                        {[
                            { key: 'medications', label: 'Current Medications', desc: 'Allow doctors to view your medication list', icon: '💊' },
                            { key: 'allergies', label: 'Allergies', desc: 'Share your allergy information', icon: '⚠️' },
                            { key: 'conditions', label: 'Conditions', desc: 'Share your medical conditions', icon: '🩺' },
                            { key: 'labResults', label: 'Lab Results', desc: 'Allow access to uploaded lab results', icon: '🧪' },
                            { key: 'familyHistory', label: 'Family Health History', desc: 'Share family member health data', icon: '👨‍👩‍👧' },
                        ].map(p => (
                            <div key={p.key} className="settings-toggle-row">
                                <div className="settings-toggle-info">
                                    <h3>{p.icon} {p.label}</h3>
                                    <p>{p.desc}</p>
                                </div>
                                <Toggle
                                    checked={(() => { try { return JSON.parse(localStorage.getItem('tebrazi_privacy') || '{}')[p.key] !== false; } catch { return true; } })()}
                                    onChange={(e) => {
                                        try {
                                            const priv = JSON.parse(localStorage.getItem('tebrazi_privacy') || '{}');
                                            priv[p.key] = e.target.checked;
                                            localStorage.setItem('tebrazi_privacy', JSON.stringify(priv));
                                        } catch { }
                                    }}
                                />
                            </div>
                        ))}
                    </div>

                    {/* Account deletion for patients too */}
                    <div className="settings-section" style={{ borderColor: 'rgba(220,38,38,0.3)' }}>
                        <h2 style={{ color: '#ef4444' }}><AlertTriangle size={20} /> Danger Zone</h2>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '0.5rem' }}>
                            Permanently deactivate your account. This action cannot be easily undone.
                        </p>
                        <p style={{ color: '#fca5a5', fontSize: '0.82rem', marginBottom: '1rem' }}>
                            Type <strong>DELETE MY ACCOUNT</strong> below to confirm.
                        </p>
                        <div className="settings-field">
                            <input
                                className="settings-input"
                                type="text"
                                value={deleteConfirm}
                                onChange={(e) => setDeleteConfirm(e.target.value)}
                                placeholder='Type "DELETE MY ACCOUNT"'
                                style={{ borderColor: deleteConfirm === 'DELETE MY ACCOUNT' ? '#ef4444' : undefined }}
                            />
                        </div>
                        <button
                            className="settings-btn-danger"
                            disabled={deleteConfirm !== 'DELETE MY ACCOUNT' || deleting}
                            style={{ marginTop: '0.5rem', opacity: deleteConfirm !== 'DELETE MY ACCOUNT' ? 0.4 : 1 }}
                            onClick={async () => {
                                if (!confirm('Are you absolutely sure? This will deactivate your account.')) return;
                                setDeleting(true);
                                try {
                                    const token = localStorage.getItem('token');
                                    await fetch('/api/auth/delete-account', {
                                        method: 'DELETE',
                                        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ confirmation: 'DELETE MY ACCOUNT' })
                                    });
                                    localStorage.clear();
                                    window.location.href = '/login';
                                } catch { alert('Failed to delete account'); setDeleting(false); }
                            }}
                        >
                            <Trash2 size={16} />
                            {deleting ? 'Deleting...' : 'Delete My Account'}
                        </button>
                    </div>
                </>
            )}

            {/* ═══════════════ PJ5: PATIENT HEALTH DATA EXPORT ═══════════════ */}
            {activeTab === 'health-data' && (
                <div className="settings-section">
                    <h2><Download size={20} /> Export Health Data</h2>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '1rem' }}>
                        Download a complete copy of your health records as a structured JSON file.
                        This includes your profile, medications, allergies, conditions, visit summaries,
                        prescriptions, and family member data.
                    </p>
                    <div style={{
                        padding: '14px', borderRadius: '10px', marginBottom: '16px',
                        backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border)'
                    }}>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-primary)', fontWeight: '600', marginBottom: '6px' }}>Included Data:</div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            <div>✓ Personal Profile</div>
                            <div>✓ Medications</div>
                            <div>✓ Allergies</div>
                            <div>✓ Conditions</div>
                            <div>✓ Visit Summaries</div>
                            <div>✓ Prescriptions</div>
                            <div>✓ Appointment History</div>
                            <div>✓ Family Members</div>
                        </div>
                    </div>
                    <button
                        className="settings-btn-gold"
                        disabled={exporting}
                        onClick={async () => {
                            setExporting(true);
                            try {
                                const token = localStorage.getItem('token');
                                const response = await fetch('/api/patients/health-export', {
                                    headers: { Authorization: `Bearer ${token}` }
                                });
                                if (!response.ok) throw new Error('Export failed');
                                const data = await response.json();
                                const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = `tebrazi-health-export-${new Date().toISOString().split('T')[0]}.json`;
                                a.click();
                                URL.revokeObjectURL(url);
                            } catch { alert('Failed to export health data. Please try again.'); }
                            finally { setExporting(false); }
                        }}
                    >
                        <Download size={16} />
                        {exporting ? 'Generating...' : 'Download My Health Data'}
                    </button>
                </div>
            )}

            <ConfirmModal
                isOpen={!!removeMemberTarget}
                title={`Remove ${removeMemberTarget?.name}?`}
                message="This member will lose access to the organization immediately. This action cannot be undone."
                confirmLabel="Remove Member"
                onConfirm={confirmRemoveMember}
                onCancel={() => setRemoveMemberTarget(null)}
            />
        </div>
    );
}

export default SettingsPage;
