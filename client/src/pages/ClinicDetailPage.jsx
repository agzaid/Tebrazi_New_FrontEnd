import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    ArrowLeft, Building2, Users, Calendar, MapPin,
    Phone, Mail, Clock, Settings, Plus, Trash2,
    Stethoscope, Activity, Edit3, UserPlus, Save,
    X, CheckCircle, AlertCircle, Send, DollarSign
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import StaffPermissionMatrix from '../components/StaffPermissionMatrix';

const ClinicDetailPage = () => {
    const { t } = useTranslation();
    const { id } = useParams();
    const navigate = useNavigate();
    const [clinic, setClinic] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [activeTab, setActiveTab] = useState('overview');

    // Staff invite state
    const [showInvite, setShowInvite] = useState(false);
    const [inviteEmail, setInviteEmail] = useState('');
    const [inviteRole, setInviteRole] = useState('RECEPTIONIST');
    const [inviteMessage, setInviteMessage] = useState('');
    const [inviting, setInviting] = useState(false);
    const [inviteResult, setInviteResult] = useState(null);
    const [inviteMethod, setInviteMethod] = useState('pin'); // 'pin' | 'qr' | 'email'

    // Staff PIN state
    const [staffPin, setStaffPin] = useState(null);
    const [generatingPin, setGeneratingPin] = useState(false);

    // QR state
    const [qrCode, setQrCode] = useState(null);
    const [qrJoinUrl, setQrJoinUrl] = useState(null);
    const [generatingQR, setGeneratingQR] = useState(false);

    // A4: Pending invitations
    const [pendingInvites, setPendingInvites] = useState([]);
    const [loadingInvites, setLoadingInvites] = useState(false);
    const [revokingId, setRevokingId] = useState(null);
    const [confirmRemoveStaffId, setConfirmRemoveStaffId] = useState(null);

    // C1: Mini-dashboard
    const [todayCount, setTodayCount] = useState(null);

    // B1: Settings form state
    const [settingsForm, setSettingsForm] = useState(null);
    const [savingSettings, setSavingSettings] = useState(false);
    const [settingsSaved, setSettingsSaved] = useState(false);

    // Structured Working Hours state
    const [schedule, setSchedule] = useState([]);
    const [savingSchedule, setSavingSchedule] = useState(false);
    const [scheduleSaved, setScheduleSaved] = useState(false);
    
    const [selectedDays, setSelectedDays] = useState([]);
    const [startTime, setStartTime] = useState('09:00');
    const [endTime, setEndTime] = useState('17:00');
    const [slotDuration, setSlotDuration] = useState(15);

    // C1: Fetch today's appointments for this clinic
    useEffect(() => {
        api.get('/appointments/today')
            .then(r => {
                const count = (r.data || []).filter(a => a.clinicId === id).length;
                setTodayCount(count);
            })
            .catch(() => setTodayCount(0));
    }, [id]);

    const fetchClinic = useCallback(async () => {
        try {
            const response = await api.get(`/clinics/${id}`);
            setClinic(response.data);
            
            let parsedSchedule = [];
            try {
                parsedSchedule = response.data.workingHours ? JSON.parse(response.data.workingHours) : [];
            } catch(e) {}
            
            const sch = Array.isArray(parsedSchedule) ? parsedSchedule : [];
            setSchedule(sch);
            
            if (sch.length > 0) {
                setSelectedDays(sch.map(s => s.dayOfWeek));
                setStartTime(sch[0].startTime || '09:00');
                setEndTime(sch[0].endTime || '17:00');
                setSlotDuration(sch[0].slotDuration || 15);
            } else {
                setSelectedDays([]);
                setStartTime('09:00');
                setEndTime('17:00');
                setSlotDuration(15);
            }

            setSettingsForm({
                name: response.data.name || '',
                specialty: response.data.specialty || '',
                address: response.data.address || '',
                city: response.data.city || '',
                country: response.data.country || '',
                phone: response.data.phone || '',
                email: response.data.email || '',
                consultationFee: response.data.consultationFee ?? 300,
                followUpFee: response.data.followUpFee ?? 200,
            });
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load clinic');
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => { fetchClinic(); }, [fetchClinic]);

    // A4: Fetch pending invitations when on staff tab
    const fetchPendingInvites = useCallback(async () => {
        setLoadingInvites(true);
        try {
            const res = await api.get(`/clinics/${id}/invites`);
            setPendingInvites((res.data || []).filter(i => i.status === 'PENDING'));
        } catch {}
        finally { setLoadingInvites(false); }
    }, [id]);

    useEffect(() => {
        if (activeTab === 'staff') fetchPendingInvites();
    }, [activeTab, fetchPendingInvites]);

    // A1 BUG FIX: was /clinics/${id}/staff — correct endpoint is /clinics/${id}/invite
    const handleInviteStaff = async () => {
        if (!inviteEmail) return;
        setInviting(true);
        setInviteResult(null);
        try {
            const res = await api.post(`/clinics/${id}/invite`, {
                email: inviteEmail,
                role: inviteRole,
                message: inviteMessage || undefined,
            });
            setInviteResult({ type: res.data.type, message: res.data.message });
            setInviteEmail('');
            setInviteMessage('');
            fetchClinic();
            fetchPendingInvites();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to add staff');
        } finally {
            setInviting(false);
        }
    };

    // Staff PIN generation
    const handleGenerateStaffPin = async () => {
        setGeneratingPin(true);
        try {
            const res = await api.post(`/clinics/${id}/generate-staff-pin`, { role: inviteRole });
            setStaffPin(res.data);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to generate PIN');
        } finally {
            setGeneratingPin(false);
        }
    };

    // QR code generation
    const handleGenerateQR = async () => {
        setGeneratingQR(true);
        try {
            const res = await api.get(`/clinics/${id}/staff-qr`);
            setQrCode(res.data.qrCode);
            setQrJoinUrl(res.data.joinUrl);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to generate QR code');
        } finally {
            setGeneratingQR(false);
        }
    };

    const handleRemoveStaff = async (staffId) => {
        if (confirmRemoveStaffId !== staffId) { setConfirmRemoveStaffId(staffId); return; }
        setConfirmRemoveStaffId(null);
        try {
            await api.delete(`/clinics/${id}/staff/${staffId}`);
            fetchClinic();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to remove staff');
        }
    };

    // A4: Revoke invitation
    const handleRevokeInvite = async (inviteId) => {
        setRevokingId(inviteId);
        try {
            await api.delete(`/clinics/${id}/invites/${inviteId}`);
            setPendingInvites(prev => prev.filter(i => i.id !== inviteId));
        } catch {
            setError('Failed to revoke invitation');
        } finally {
            setRevokingId(null);
        }
    };

    // B1: Save settings
    const handleSaveSettings = async () => {
        setSavingSettings(true);
        setSettingsSaved(false);
        try {
            await api.put(`/clinics/${id}`, settingsForm);
            setSettingsSaved(true);
            fetchClinic();
            setTimeout(() => setSettingsSaved(false), 3000);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to save settings');
        } finally {
            setSavingSettings(false);
        }
    };

    // B1: Save structured schedule
    const handleSaveSchedule = async () => {
        setSavingSchedule(true);
        setScheduleSaved(false);
        try {
            const newSchedule = selectedDays.map(dayOfWeek => ({
                dayOfWeek,
                startTime,
                endTime,
                slotDuration: Number(slotDuration)
            }));
            
            await api.post('/appointments/slots/sync-from-hours', {
                clinicId: id,
                schedule: newSchedule
            });
            setScheduleSaved(true);
            fetchClinic();
            setTimeout(() => setScheduleSaved(false), 3000);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to save schedule');
        } finally {
            setSavingSchedule(false);
        }
    };

    if (loading) return <LoadingSpinner message="Loading clinic..." />;

    if (!clinic) {
        return (
            <div style={{ padding: '2rem', textAlign: 'center' }}>
                <p style={{ color: 'var(--text-muted)' }}>{error || 'Clinic not found'}</p>
                <button onClick={() => navigate('/clinics')} style={{ marginTop: '1rem', padding: '10px 20px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer' }}>
                    Back to Clinics
                </button>
            </div>
        );
    }

    const tabStyle = (tab) => ({
        padding: '10px 20px', borderRadius: '8px', border: 'none',
        backgroundColor: activeTab === tab ? 'rgba(224,170,62,0.12)' : 'transparent',
        color: activeTab === tab ? '#E0AA3E' : 'var(--text-muted)',
        fontSize: '0.875rem', fontWeight: '600', cursor: 'pointer', transition: 'all 150ms ease'
    });

    const inputStyle = {
        width: '100%', padding: '10px 12px', borderRadius: '8px',
        border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
        color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box'
    };

    const isOwner = clinic.physician?.userId === JSON.parse(localStorage.getItem('user') || '{}').id;

    // Time-format helper
    const fmtDate = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const fmtExpiry = (d) => {
        const days = Math.ceil((new Date(d) - Date.now()) / 86400000);
        return days > 0 ? `Expires in ${days}d` : 'Expired';
    };

    return (
        <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
            {/* Back */}
            <button onClick={() => navigate('/clinics')} style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0, marginBottom: '16px', fontSize: '0.85rem' }}>
                <ArrowLeft size={16} /> {t('clinics.backToList', 'Back to Clinics')}
            </button>

            {/* Header Card */}
            <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '24px', marginBottom: '20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ width: '56px', height: '56px', borderRadius: '14px', background: 'linear-gradient(135deg, rgba(224,170,62,0.15), rgba(224,170,62,0.05))', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Stethoscope size={28} color="#E0AA3E" />
                    </div>
                    <div style={{ flex: 1 }}>
                        <h1 style={{ margin: '0 0 4px 0', fontSize: '1.5rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                            {clinic.name}
                        </h1>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '0.8rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                            {clinic.specialty && <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Activity size={13} /> {clinic.specialty}</span>}
                            {clinic.city && <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><MapPin size={13} /> {clinic.city}{clinic.country ? `, ${clinic.country}` : ''}</span>}
                            {clinic.phone && <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Phone size={13} /> {clinic.phone}</span>}
                        </div>
                    </div>
                    {/* Plan badge */}
                    <span style={{ fontSize: '0.65rem', padding: '4px 10px', borderRadius: 20, backgroundColor: 'rgba(224,170,62,0.1)', color: '#E0AA3E', fontWeight: 800, letterSpacing: '0.05em', border: '1px solid rgba(224,170,62,0.2)' }}>
                        FREE PLAN
                    </span>
                </div>
            </div>

            {/* Tabs */}
            <div style={{ display: 'flex', gap: '4px', marginBottom: '20px', backgroundColor: 'var(--bg-surface)', borderRadius: '10px', padding: '4px', border: '1px solid var(--border)' }}>
                <button style={tabStyle('overview')} onClick={() => setActiveTab('overview')}>{t('clinics.overview', 'Overview')}</button>
                <button style={tabStyle('staff')} onClick={() => setActiveTab('staff')}>
                    {t('clinics.staff', 'Staff')} ({clinic.staffMembers?.length || 0})
                    {pendingInvites.length > 0 && <span style={{ marginLeft: 5, fontSize: '0.6rem', padding: '1px 5px', borderRadius: 8, backgroundColor: '#f59e0b', color: '#000', fontWeight: 800 }}>{pendingInvites.length}</span>}
                </button>
                {isOwner && <button style={tabStyle('settings')} onClick={() => setActiveTab('settings')}>{t('clinics.settings', 'Settings')}</button>}
            </div>

            {/* Error */}
            {error && (
                <div style={{ padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px', color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem' }}>
                    {error}
                    <button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button>
                </div>
            )}

            {/* ===== OVERVIEW TAB ===== */}
            {activeTab === 'overview' && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '24px' }}>
                    {/* C1: Mini-dashboard tiles */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 20 }}>
                {[
                    { label: "Today's Appointments", value: todayCount === null ? '—' : todayCount, color: '#E0AA3E', icon: Calendar },
                    { label: 'Total Visits', value: clinic._count?.visits ?? 0, color: '#22c55e', icon: Activity },
                    { label: 'Active Staff', value: clinic.staffMembers?.length ?? 0, color: '#3b82f6', icon: Users },
                ].map(s => (
                    <div key={s.label} style={{ padding: '14px 16px', borderRadius: 10, background: `${s.color}08`, border: `1px solid ${s.color}20`, display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ width: 36, height: 36, borderRadius: 9, background: `${s.color}12`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <s.icon size={16} color={s.color} />
                        </div>
                        <div>
                            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, marginTop: 2 }}>{s.label}</div>
                        </div>
                    </div>
                ))}
            </div>

            <h3 style={{ margin: '0 0 16px 0', color: 'var(--text-primary)', fontSize: '1.05rem' }}>{t('clinics.details', 'Clinic Details')}</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 24px' }}>
                        {[
                            { label: 'Physician', value: clinic.physician?.user?.displayName, icon: Stethoscope },
                            { label: 'Specialty', value: clinic.specialty || '—', icon: Activity },
                            { label: 'Address', value: clinic.address || '—', icon: MapPin },
                            { label: 'City', value: `${clinic.city || '—'}${clinic.country ? `, ${clinic.country}` : ''}`, icon: MapPin },
                            { label: 'Phone', value: clinic.phone || '—', icon: Phone },
                            { label: 'Email', value: clinic.email || '—', icon: Mail },
                            { label: 'Working Hours', value: !clinic.workingHours ? '—' : (typeof clinic.workingHours === 'string' ? clinic.workingHours : Object.entries(clinic.workingHours).filter(([,v]) => v).map(([d,v]) => `${d.charAt(0).toUpperCase() + d.slice(1)}: ${v}`).join(' · ') || '—'), icon: Clock },
                            { label: 'Total Visits', value: clinic._count?.visits || 0, icon: Calendar },
                        ].map((item, i) => (
                            <div key={i} style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--bg-page)', border: '1px solid var(--border-subtle, var(--border))' }}>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                    <item.icon size={12} /> {item.label}
                                </div>
                                <div style={{ fontSize: '0.9rem', color: 'var(--text-primary)', fontWeight: '500' }}>{item.value}</div>
                            </div>
                        ))}
                    </div>

                    {/* Consultation Fees card */}
                    <div style={{ marginTop: '16px', padding: '16px 20px', borderRadius: '10px', background: 'rgba(34,197,94,0.04)', border: '1px solid rgba(34,197,94,0.15)' }}>
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#22c55e', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <DollarSign size={14} /> Consultation Fees
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                            <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--bg-page)', border: '1px solid var(--border-subtle, var(--border))' }}>
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>Initial Consultation</div>
                                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#E0AA3E' }}>EGP {clinic.consultationFee ?? 300}</div>
                            </div>
                            <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--bg-page)', border: '1px solid var(--border-subtle, var(--border))' }}>
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>Follow-up Visit</div>
                                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#E0AA3E' }}>EGP {clinic.followUpFee ?? 200}</div>
                            </div>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginTop: '8px' }}>Edit in <button onClick={() => setActiveTab('settings')} style={{ background: 'none', border: 'none', color: '#E0AA3E', cursor: 'pointer', fontWeight: 600, padding: 0, fontSize: 'inherit' }}>Settings</button></div>
                    </div>
                </div>
            )}

            {/* ===== STAFF TAB ===== */}
            {activeTab === 'staff' && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '24px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                        <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.05rem' }}>{t('clinics.staffMembers', 'Staff Members')}</h3>
                        {isOwner && (
                            <button onClick={() => { setShowInvite(!showInvite); setInviteResult(null); }} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer' }}>
                                <UserPlus size={16} /> {t('clinics.addStaff', 'Add Staff')}
                            </button>
                        )}
                    </div>

                    {/* Invite Panel — PIN / QR / Email */}
                    {showInvite && (
                        <div style={{ padding: '20px', borderRadius: '12px', backgroundColor: 'var(--bg-page)', border: '1px solid var(--border)', marginBottom: '16px' }}>
                            {/* Invite method tabs */}
                            <div style={{ display: 'flex', gap: '4px', marginBottom: '16px', backgroundColor: 'var(--bg-surface)', borderRadius: '8px', padding: '3px', border: '1px solid var(--border)' }}>
                                {[
                                    { key: 'pin', label: '🔢 PIN Code', color: '#E0AA3E' },
                                    { key: 'qr', label: '📱 QR Code', color: '#3b82f6' },
                                    { key: 'email', label: '📧 Email', color: '#8b5cf6' },
                                ].map(tab => (
                                    <button key={tab.key} onClick={() => setInviteMethod(tab.key)} style={{
                                        flex: 1, padding: '8px 12px', borderRadius: '6px', border: 'none',
                                        backgroundColor: inviteMethod === tab.key ? `${tab.color}18` : 'transparent',
                                        color: inviteMethod === tab.key ? tab.color : 'var(--text-dim)',
                                        fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer',
                                        transition: 'all 150ms ease',
                                        borderBottom: inviteMethod === tab.key ? `2px solid ${tab.color}` : '2px solid transparent'
                                    }}>{tab.label}</button>
                                ))}
                            </div>

                            {/* Role selector — shared across all methods */}
                            <div style={{ marginBottom: '14px' }}>
                                <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px', fontWeight: 600 }}>Staff Role</label>
                                <select value={inviteRole} onChange={e => setInviteRole(e.target.value)} style={{ ...inputStyle, appearance: 'auto', maxWidth: '200px' }}>
                                    <option value="RECEPTIONIST">Receptionist</option>
                                    <option value="NURSE">Nurse</option>
                                    <option value="ASSISTANT">Assistant</option>
                                </select>
                            </div>

                            {/* ─── PIN Tab ─── */}
                            {inviteMethod === 'pin' && (
                                <div style={{ textAlign: 'center' }}>
                                    {!staffPin ? (
                                        <div>
                                            <p style={{ fontSize: '0.82rem', color: 'var(--text-dim)', margin: '0 0 14px 0' }}>
                                                Generate a 4-digit code for your staff to enter on their device.
                                            </p>
                                            <button onClick={handleGenerateStaffPin} disabled={generatingPin} style={{
                                                padding: '12px 28px', borderRadius: '10px', border: 'none',
                                                background: 'linear-gradient(135deg, #E0AA3E, #F5C451)',
                                                color: '#000', fontWeight: '700', fontSize: '0.95rem',
                                                cursor: generatingPin ? 'wait' : 'pointer',
                                                opacity: generatingPin ? 0.7 : 1
                                            }}>
                                                {generatingPin ? '⏳ Generating...' : '🔢 Generate Staff PIN'}
                                            </button>
                                        </div>
                                    ) : (
                                        <div>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700, marginBottom: '8px' }}>
                                                Staff PIN — {staffPin.role}
                                            </div>
                                            <div style={{
                                                display: 'flex', justifyContent: 'center', gap: '10px', marginBottom: '12px'
                                            }}>
                                                {staffPin.pin.split('').map((digit, i) => (
                                                    <div key={i} style={{
                                                        width: '56px', height: '64px', borderRadius: '12px',
                                                        background: 'linear-gradient(135deg, rgba(224,170,62,0.12), rgba(224,170,62,0.04))',
                                                        border: '2px solid rgba(224,170,62,0.3)',
                                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                        fontSize: '1.8rem', fontWeight: '800', color: '#E0AA3E',
                                                        fontFamily: 'monospace'
                                                    }}>{digit}</div>
                                                ))}
                                            </div>
                                            <div style={{ fontSize: '0.78rem', color: '#f59e0b', marginBottom: '8px' }}>
                                                ⏱ Expires in {Math.max(0, Math.ceil((new Date(staffPin.expiresAt) - Date.now()) / 1000))}s
                                            </div>
                                            <p style={{ fontSize: '0.78rem', color: 'var(--text-dim)', margin: '0 0 14px 0' }}>
                                                Ask your staff to go to <strong style={{ color: 'var(--text-primary)' }}>Settings → Profile → Join a Clinic</strong> and enter this code.
                                            </p>
                                            <button onClick={handleGenerateStaffPin} style={{
                                                padding: '8px 16px', borderRadius: '8px',
                                                border: '1px solid rgba(224,170,62,0.3)', background: 'none',
                                                color: '#E0AA3E', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer'
                                            }}>🔄 Generate New PIN</button>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* ─── QR Tab ─── */}
                            {inviteMethod === 'qr' && (
                                <div style={{ textAlign: 'center' }}>
                                    {!qrCode ? (
                                        <div>
                                            <p style={{ fontSize: '0.82rem', color: 'var(--text-dim)', margin: '0 0 14px 0' }}>
                                                Generate a QR code for your staff to scan with their phone.
                                            </p>
                                            <button onClick={handleGenerateQR} disabled={generatingQR} style={{
                                                padding: '12px 28px', borderRadius: '10px', border: 'none',
                                                background: 'linear-gradient(135deg, #3b82f6, #60a5fa)',
                                                color: '#fff', fontWeight: '700', fontSize: '0.95rem',
                                                cursor: generatingQR ? 'wait' : 'pointer',
                                                opacity: generatingQR ? 0.7 : 1
                                            }}>
                                                {generatingQR ? '⏳ Generating...' : '📱 Generate QR Code'}
                                            </button>
                                        </div>
                                    ) : (
                                        <div>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700, marginBottom: '10px' }}>
                                                Scan to Join Clinic
                                            </div>
                                            <div style={{
                                                display: 'inline-block', padding: '16px', borderRadius: '16px',
                                                backgroundColor: '#1a1a2e', border: '2px solid rgba(224,170,62,0.2)',
                                                marginBottom: '12px'
                                            }}>
                                                <img src={qrCode} alt="Staff QR Code" style={{ width: '200px', height: '200px', display: 'block' }} />
                                            </div>
                                            <p style={{ fontSize: '0.78rem', color: 'var(--text-dim)', margin: '0 0 10px 0' }}>
                                                Staff scans this QR → logs in → automatically joins your clinic.
                                            </p>
                                            {qrJoinUrl && (
                                                <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', wordBreak: 'break-all', padding: '8px 12px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                                                    {qrJoinUrl}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* ─── Email Tab ─── */}
                            {inviteMethod === 'email' && (
                                <div>
                                    <div style={{ marginBottom: 10 }}>
                                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px', fontWeight: 600 }}>Email</label>
                                        <input type="email" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} placeholder="staff@example.com" style={inputStyle} onFocus={e => e.target.style.borderColor = '#E0AA3E'} onBlur={e => e.target.style.borderColor = 'var(--border)'} />
                                    </div>
                                    <div style={{ marginBottom: 10 }}>
                                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px', fontWeight: 600 }}>Personal message (optional)</label>
                                        <input value={inviteMessage} onChange={e => setInviteMessage(e.target.value)} placeholder="Looking forward to working with you!" style={inputStyle} onFocus={e => e.target.style.borderColor = '#E0AA3E'} onBlur={e => e.target.style.borderColor = 'var(--border)'} />
                                    </div>
                                    <button onClick={handleInviteStaff} disabled={inviting || !inviteEmail} style={{
                                        padding: '9px 20px', borderRadius: '8px', border: 'none',
                                        backgroundColor: inviteEmail ? '#8b5cf6' : 'var(--border)',
                                        color: inviteEmail ? '#fff' : 'var(--text-dim)',
                                        fontWeight: '600', cursor: inviteEmail ? 'pointer' : 'default',
                                        display: 'flex', alignItems: 'center', gap: 6
                                    }}>
                                        <Send size={14} /> {inviting ? 'Sending...' : 'Send Email Invite'}
                                    </button>
                                </div>
                            )}

                            {/* Result message */}
                            {inviteResult && (
                                <div style={{ marginTop: 12, padding: '10px 14px', borderRadius: 8, backgroundColor: inviteResult.type === 'DIRECT_ADD' ? 'rgba(34,197,94,0.08)' : 'rgba(59,130,246,0.08)', border: `1px solid ${inviteResult.type === 'DIRECT_ADD' ? 'rgba(34,197,94,0.2)' : 'rgba(59,130,246,0.2)'}`, fontSize: '0.82rem', color: inviteResult.type === 'DIRECT_ADD' ? '#22c55e' : '#3b82f6', display: 'flex', alignItems: 'center', gap: 7 }}>
                                    <CheckCircle size={14} /> {inviteResult.message}
                                </div>
                            )}

                            {/* Close button */}
                            <div style={{ marginTop: '12px', textAlign: 'right' }}>
                                <button onClick={() => { setShowInvite(false); setInviteResult(null); setStaffPin(null); setQrCode(null); }} style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.8rem' }}>Close</button>
                            </div>
                        </div>
                    )}

                    {/* Staff List & Permissions */}
                    <StaffPermissionMatrix
                        clinicId={clinic.id}
                        staffMembers={clinic.staffMembers}
                        isOwner={isOwner}
                        fetchClinic={fetchClinic}
                        handleRemoveStaff={handleRemoveStaff}
                    />

                    {/* A4: Pending Invitations */}
                    {isOwner && (
                        <div style={{ marginTop: 24 }}>
                            <h4 style={{ margin: '0 0 12px 0', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Send size={13} /> Pending Invitations {pendingInvites.length > 0 && <span style={{ fontSize: '0.6rem', padding: '1px 6px', borderRadius: 8, backgroundColor: '#f59e0b', color: '#000', fontWeight: 800 }}>{pendingInvites.length}</span>}
                            </h4>
                            {loadingInvites ? (
                                <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)', padding: '8px 0' }}>Loading invitations...</div>
                            ) : pendingInvites.length === 0 ? (
                                <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)', padding: '10px 14px', borderRadius: 8, border: '1px dashed var(--border)', textAlign: 'center' }}>No pending invitations</div>
                            ) : (
                                <div style={{ display: 'grid', gap: 8 }}>
                                    {pendingInvites.map(inv => (
                                        <div key={inv.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 8, backgroundColor: 'var(--bg-page)', border: '1px solid rgba(245,158,11,0.15)' }}>
                                            <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'rgba(245,158,11,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                <Send size={14} color="#f59e0b" />
                                            </div>
                                            <div style={{ flex: 1 }}>
                                                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>{inv.email}</div>
                                                <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', display: 'flex', gap: 8, marginTop: 2 }}>
                                                    <span style={{ textTransform: 'capitalize' }}>{inv.role?.toLowerCase()}</span>
                                                    <span>·</span>
                                                    <span>{fmtDate(inv.createdAt)}</span>
                                                    <span>·</span>
                                                    <span style={{ color: '#f59e0b' }}>{fmtExpiry(inv.expiresAt)}</span>
                                                </div>
                                            </div>
                                            <button onClick={() => handleRevokeInvite(inv.id)} disabled={revokingId === inv.id} title="Revoke invitation" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', padding: 4, opacity: revokingId === inv.id ? 0.5 : 1 }}
                                                onMouseEnter={e => e.currentTarget.style.color = '#ef4444'}
                                                onMouseLeave={e => e.currentTarget.style.color = 'var(--text-dim)'}>
                                                <X size={15} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* ===== SETTINGS TAB (B1) ===== */}
            {activeTab === 'settings' && isOwner && settingsForm && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '24px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                        <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Settings size={18} color="#E0AA3E" /> Clinic Settings
                        </h3>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            {settingsSaved && (
                                <span style={{ fontSize: '0.78rem', color: '#22c55e', display: 'flex', alignItems: 'center', gap: 4 }}>
                                    <CheckCircle size={13} /> Saved
                                </span>
                            )}
                            <button onClick={handleSaveSettings} disabled={savingSettings} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 20px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: savingSettings ? 'not-allowed' : 'pointer', opacity: savingSettings ? 0.7 : 1 }}>
                                <Save size={15} /> {savingSettings ? 'Saving...' : 'Save Changes'}
                            </button>
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                        {[
                            { label: 'Clinic Name', key: 'name', icon: Building2, required: true, fullWidth: true },
                            { label: 'Specialty', key: 'specialty', icon: Activity },
                            { label: 'Phone', key: 'phone', icon: Phone },
                            { label: 'Email', key: 'email', icon: Mail, type: 'email' },
                            { label: 'Address', key: 'address', icon: MapPin },
                            { label: 'City', key: 'city', icon: MapPin },
                            { label: 'Country', key: 'country', icon: MapPin },
                        ].map(field => (
                            <div key={field.key} style={{ gridColumn: field.fullWidth ? 'span 2' : undefined }}>
                                <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                                    <field.icon size={12} /> {field.label}{field.required && <span style={{ color: '#ef4444' }}>*</span>}
                                </label>
                                <input
                                    type={field.type || 'text'}
                                    value={settingsForm[field.key]}
                                    placeholder={field.placeholder || ''}
                                    onChange={e => setSettingsForm(prev => ({ ...prev, [field.key]: e.target.value }))}
                                    style={inputStyle}
                                    onFocus={e => e.target.style.borderColor = '#E0AA3E'}
                                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                                />
                            </div>
                        ))}
                    </div>

                    {/* ── Structured Working Hours Section ── */}
                    <div style={{ marginTop: '24px', borderTop: '1px solid var(--border)', paddingTop: '20px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                            <div>
                                <h4 style={{ margin: '0 0 4px 0', fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <Clock size={16} color="#E0AA3E" /> Working Hours & Appointments
                                </h4>
                                <p style={{ fontSize: '0.78rem', color: 'var(--text-dim)', margin: 0 }}>
                                    Configure your schedule to automatically generate bookable slots.
                                </p>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                {scheduleSaved && (
                                    <span style={{ fontSize: '0.78rem', color: '#22c55e', display: 'flex', alignItems: 'center', gap: 4 }}>
                                        <CheckCircle size={13} /> Saved
                                    </span>
                                )}
                                <button onClick={handleSaveSchedule} disabled={savingSchedule} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 16px', borderRadius: '8px', border: '1px solid #E0AA3E', backgroundColor: 'transparent', color: '#E0AA3E', fontWeight: '600', cursor: savingSchedule ? 'not-allowed' : 'pointer', opacity: savingSchedule ? 0.7 : 1 }}>
                                    {savingSchedule ? 'Saving...' : 'Save Schedule'}
                                </button>
                            </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                            {/* Days Selection */}
                            <div>
                                <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8, display: 'block' }}>Active Days</label>
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, idx) => {
                                        const isSelected = selectedDays.includes(idx);
                                        return (
                                            <button
                                                key={idx}
                                                onClick={() => setSelectedDays(prev => isSelected ? prev.filter(d => d !== idx) : [...prev, idx].sort())}
                                                style={{
                                                    padding: '6px 12px',
                                                    borderRadius: '6px',
                                                    border: `1px solid ${isSelected ? '#E0AA3E' : 'var(--border)'}`,
                                                    backgroundColor: isSelected ? 'rgba(224,170,62,0.1)' : 'var(--bg-input)',
                                                    color: isSelected ? '#E0AA3E' : 'var(--text-primary)',
                                                    cursor: 'pointer',
                                                    fontSize: '0.85rem',
                                                    fontWeight: 500,
                                                    transition: 'all 0.2s'
                                                }}
                                            >
                                                {day}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Time & Duration */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
                                <div>
                                    <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6, display: 'block' }}>Start Time</label>
                                    <input
                                        type="time"
                                        value={startTime}
                                        onChange={e => setStartTime(e.target.value)}
                                        style={inputStyle}
                                    />
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6, display: 'block' }}>End Time</label>
                                    <input
                                        type="time"
                                        value={endTime}
                                        onChange={e => setEndTime(e.target.value)}
                                        style={inputStyle}
                                    />
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6, display: 'block' }}>Slot Duration</label>
                                    <select
                                        value={slotDuration}
                                        onChange={e => setSlotDuration(e.target.value)}
                                        style={inputStyle}
                                    >
                                        {[5, 10, 15, 20, 30, 45, 60].map(min => (
                                            <option key={min} value={min}>{min} minutes</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Preview */}
                            <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border)', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                                {selectedDays.length === 0 ? (
                                    <span>Select days to preview schedule</span>
                                ) : (
                                    <span>
                                        Will generate slots for <strong style={{ color: '#E0AA3E' }}>{selectedDays.length} days</strong> every week, from <strong style={{ color: 'var(--text-primary)' }}>{startTime}</strong> to <strong style={{ color: 'var(--text-primary)' }}>{endTime}</strong> ({slotDuration}m each).
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* ── Consultation Fees Section ── */}
                    <div style={{ marginTop: '24px', borderTop: '1px solid var(--border)', paddingTop: '20px' }}>
                        <h4 style={{ margin: '0 0 14px 0', fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
                            <DollarSign size={16} color="#22c55e" /> Consultation Fees
                        </h4>
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-dim)', margin: '0 0 14px 0' }}>
                            Set the default fees charged when a patient checks in. The receptionist will see these amounts automatically.
                        </p>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                            <div>
                                <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                                    <DollarSign size={12} /> Initial Consultation (EGP)
                                </label>
                                <input
                                    type="number" min="0" step="10"
                                    value={settingsForm.consultationFee}
                                    onChange={e => setSettingsForm(prev => ({ ...prev, consultationFee: e.target.value }))}
                                    placeholder="300"
                                    style={inputStyle}
                                    onFocus={e => e.target.style.borderColor = '#22c55e'}
                                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                                />
                            </div>
                            <div>
                                <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                                    <DollarSign size={12} /> Follow-up Visit (EGP)
                                </label>
                                <input
                                    type="number" min="0" step="10"
                                    value={settingsForm.followUpFee}
                                    onChange={e => setSettingsForm(prev => ({ ...prev, followUpFee: e.target.value }))}
                                    placeholder="200"
                                    style={inputStyle}
                                    onFocus={e => e.target.style.borderColor = '#22c55e'}
                                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                                />
                            </div>
                        </div>
                    </div>

                    <div style={{ marginTop: 20, padding: '12px 16px', borderRadius: 8, backgroundColor: 'rgba(239,68,68,0.04)', border: '1px solid rgba(239,68,68,0.1)' }}>
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#ef4444', marginBottom: 6 }}>Danger Zone</div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Deactivate this clinic and hide it from all staff.</span>
                            <button style={{ padding: '7px 14px', borderRadius: 7, border: '1px solid rgba(239,68,68,0.3)', background: 'none', color: '#ef4444', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}>
                                Deactivate Clinic
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ClinicDetailPage;
