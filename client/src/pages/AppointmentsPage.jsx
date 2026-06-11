import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useLocation } from 'react-router-dom';
import {
    Calendar, Clock, Plus, X, Check, Building2,
    CheckCircle, XCircle, User, ChevronLeft, ChevronRight,
    Users, AlertCircle, Repeat, LayoutGrid, List, UserPlus, Video,
    Stethoscope, ArrowRightLeft, ClipboardList, Printer, Phone,
    Sparkles, TrendingUp, ChevronDown, ChevronUp, Info
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import { useUserContext } from '../contexts/UserContextProvider';
import ConfirmModal from '../components/ConfirmModal';
import AppointmentCalendar from '../components/AppointmentCalendar';
import AppointmentDrawer from '../components/AppointmentDrawer';
import PrintSchedule from '../components/PrintSchedule';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const STATUS_COLORS = {
    PENDING: { bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.3)', text: '#f59e0b' },
    CONFIRMED: { bg: 'rgba(59,130,246,0.1)', border: 'rgba(59,130,246,0.3)', text: '#3b82f6' },
    COMPLETED: { bg: 'rgba(34,197,94,0.1)', border: 'rgba(34,197,94,0.3)', text: '#22c55e' },
    CANCELLED: { bg: 'rgba(239,68,68,0.1)', border: 'rgba(239,68,68,0.3)', text: '#ef4444' },
    NO_SHOW: { bg: 'rgba(100,116,139,0.1)', border: 'rgba(100,116,139,0.3)', text: '#64748b' },
};

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box'
};

const AppointmentsPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [userType] = useState(() => {
        try { return JSON.parse(localStorage.getItem('user'))?.userType || 'PATIENT'; } catch { return 'PATIENT'; }
    });

    const isPhysician = userType === 'PHYSICIAN';

    // Context-aware filtering: clinic mode vs personal mode
    const { activeClinicId, isPersonalMode } = useUserContext();

    // Shared state
    const [appointments, setAppointments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Physician: slot management
    const [slots, setSlots] = useState([]);
    const [clinics, setClinics] = useState([]);
    const [showSlotForm, setShowSlotForm] = useState(false);
    const [slotForm, setSlotForm] = useState({ clinicId: '', daysOfWeek: [], startTime: '09:00', endTime: '17:00', slotDuration: 15 });
    const [showClearSlotsModal, setShowClearSlotsModal] = useState(false);
    const [expandedSlotDay, setExpandedSlotDay] = useState(null);

    // View mode
    const [viewMode, setViewMode] = useState('calendar');
    const [selectedDate, setSelectedDate] = useState(new Date());

    // Walk-in
    const [showWalkIn, setShowWalkIn] = useState(false);
    const [walkInForm, setWalkInForm] = useState(() => {
        const now = new Date();
        const h = String(now.getHours()).padStart(2, '0');
        const m = String(Math.ceil(now.getMinutes() / 5) * 5).padStart(2, '0');
        const eMin = now.getHours() * 60 + Math.ceil(now.getMinutes() / 5) * 5 + 15;
        const eh = String(Math.floor(eMin / 60)).padStart(2, '0');
        const em = String(eMin % 60).padStart(2, '0');
        return { clinicId: '', patientUserId: '', reason: '', appointmentDate: now.toISOString().split('T')[0], startTime: `${h}:${m}`, endTime: `${eh}:${em}` };
    });
    const [patients, setPatients] = useState([]);
    const [walkInSlots, setWalkInSlots] = useState([]);

    // Patient: booking
    const [doctors, setDoctors] = useState([]);
    const [showBooking, setShowBooking] = useState(false);
    const [bookForm, setBookForm] = useState({ physicianUserId: '', clinicId: '', date: '', startTime: '', endTime: '', reason: '', recurring: false, rule: 'WEEKLY', count: 4, subprofileId: '' });
    const [availableSlots, setAvailableSlots] = useState([]);
    const [familyMembers, setFamilyMembers] = useState([]);

    // Patient: view tabs
    const [patientTab, setPatientTab] = useState('upcoming');

    // A4: Appointment drawer
    const [drawerAppt, setDrawerAppt] = useState(null);

    // Deep-link: navigate('/appointments', { state: { openNew: true, patientName } })
    // Sent from PatientFilePage Follow-Up "Schedule" button
    const location = useLocation();
    useEffect(() => {
        const st = location.state;
        if (!st) return;
        if (st.openNew) {
            if (isPhysician) {
                setShowWalkIn(true);
                if (st.patientName) setWalkInForm(f => ({ ...f, reason: `Follow-up: ${st.patientName}` }));
            } else {
                setShowBooking(true);
            }
        }
        // From notification click: switch to list view to show the appointment
        if (st.highlightAppointment || st._t) {
            if (isPhysician) {
                setViewMode('list');
                setDateFilter('all');
                setStatusFilter(null);
            }
            fetchAppointments();
        }
        window.history.replaceState({}, '');
    }, [location.state, isPhysician]);

    // A2: Deep-link: consume ?doctorId= from URL (from My Doctors / Doctor Profile "Book Appointment")
    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const preDocId = params.get('doctorId');
        if (preDocId && !isPhysician) {
            // Auto-set today's date so slots load immediately
            const today = new Date().toISOString().split('T')[0];
            setBookForm(f => ({ ...f, physicianUserId: preDocId, date: today }));
            setShowBooking(true);
            // Fetch available slots for today
            (async () => {
                try {
                    const res = await api.get(`/appointments/available?physicianUserId=${preDocId}&date=${today}`);
                    setAvailableSlots(res.data);
                } catch { setAvailableSlots([]); }
            })();
            // Clean URL
            window.history.replaceState({}, '', location.pathname);
        }
    }, [location.search, isPhysician]);

    // A2: Date filter for physician list
    const [dateFilter, setDateFilter] = useState('today');

    // A5: Walk-in patient search
    const [walkInSearch, setWalkInSearch] = useState('');
    const [walkInDropdownOpen, setWalkInDropdownOpen] = useState(false);

    // B1: Cancel with reason modal
    const [cancelModal, setCancelModal] = useState({ open: false, apptId: null, reason: '' });

    // B1b: Reschedule modal
    const [rescheduleModal, setRescheduleModal] = useState({ open: false, appt: null, date: '', startTime: '', endTime: '' });
    const [rescheduleSlots, setRescheduleSlots] = useState([]);
    const [rescheduling, setRescheduling] = useState(false);

    // B2: Clinic filter
    const [clinicFilter, setClinicFilter] = useState(null);

    // Auto-sync clinic filter with context switcher
    useEffect(() => {
        if (isPhysician && activeClinicId) {
            setClinicFilter(activeClinicId);
        } else if (isPhysician && isPersonalMode) {
            setClinicFilter(null); // Personal mode = show all clinics
        }
    }, [activeClinicId, isPersonalMode, isPhysician]);

    // B3: Status filter
    const [statusFilter, setStatusFilter] = useState(null);

    // C1: Clinic patients for walk-in
    const [clinicPatients, setClinicPatients] = useState([]);
    const [walkInMode, setWalkInMode] = useState('app'); // 'app' | 'clinic'
    const [cpSearch, setCpSearch] = useState('');
    const [cpDropdownOpen, setCpDropdownOpen] = useState(false);

    // Phase 4: AI Schedule Insights
    const [scheduleInsights, setScheduleInsights] = useState(null);
    const [insightsLoading, setInsightsLoading] = useState(false);
    const [insightsExpanded, setInsightsExpanded] = useState(true);

    // B4: Next patient countdown — refreshed every 60s
    const [nowMinutes, setNowMinutes] = useState(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); });

    const fetchAppointments = useCallback(async () => {
        try {
            const params = {};
            // In clinic mode, filter to that clinic's appointments
            if (isPhysician && activeClinicId) params.clinicId = activeClinicId;
            const res = await api.get('/appointments', { params });
            setAppointments(res.data);
        } catch { setError('Failed to load appointments'); }
        finally { setLoading(false); }
    }, [isPhysician, activeClinicId]);

    const fetchPhysicianData = useCallback(async () => {
        try {
            const slotsParams = activeClinicId ? { clinicId: activeClinicId } : {};
            const [slotsRes, clinicsRes] = await Promise.all([
                api.get('/appointments/slots', { params: slotsParams }),
                api.get('/clinics')
            ]);
            setSlots(slotsRes.data);
            setClinics(clinicsRes.data);
        } catch { }
    }, [activeClinicId]);

    const fetchPatientData = useCallback(async () => {
        try {
            const res = await api.get('/connections');
            const accepted = (res.data || []).filter(c => c.status === 'ACCEPTED' && c.physicianUser);
            // Deduplicate by physician user ID (multiple connections per subprofile)
            const seen = new Set();
            const unique = accepted.filter(c => {
                const id = c.physicianUser?.id;
                if (!id || seen.has(id)) return false;
                seen.add(id);
                return true;
            });
            setDoctors(unique);
        } catch { }
    }, []);

    // -- Physician: Fetch patients for walk-in
    const fetchPatients = useCallback(async () => {
        try {
            const res = await api.get('/connections');
            const accepted = (res.data || []).filter(c => c.status === 'ACCEPTED' && c.patientUser);
            setPatients(accepted);
        } catch { }
    }, []);

    // C1: Fetch clinic patients
    const fetchClinicPatients = useCallback(async () => {
        try {
            const res = await api.get('/connections/clinic-patients');
            setClinicPatients(res.data || []);
        } catch {}
    }, []);

    useEffect(() => {
        fetchAppointments();
        if (isPhysician) { fetchPhysicianData(); fetchPatients(); fetchClinicPatients(); }
        else {
            fetchPatientData();
            // Fetch family members for "Who is this for?" selector
            api.get('/patients/family').then(r => setFamilyMembers((r.data || []).filter(m => m.relation !== 'SELF'))).catch(() => {});
        }
    }, [fetchAppointments, fetchPhysicianData, fetchPatientData, fetchPatients, fetchClinicPatients, isPhysician, activeClinicId]);

    // B4: Refresh "now" every 60s for countdown accuracy
    useEffect(() => {
        const tick = setInterval(() => {
            const d = new Date();
            setNowMinutes(d.getHours() * 60 + d.getMinutes());
        }, 60000);
        return () => clearInterval(tick);
    }, []);



    // -- Physician: Bulk Slot Creation (G1) — supports multiple days
    const handleCreateSlot = async () => {
        if (!slotForm.clinicId) { setError('Select a clinic'); return; }
        if (slotForm.daysOfWeek.length === 0) { setError('Select at least one day'); return; }
        try {
            await Promise.all(slotForm.daysOfWeek.map(day =>
                api.post('/appointments/slots/bulk', {
                    clinicId: slotForm.clinicId,
                    dayOfWeek: day,
                    startTime: slotForm.startTime,
                    endTime: slotForm.endTime,
                    slotDuration: parseInt(slotForm.slotDuration) || 15
                })
            ));
            setShowSlotForm(false);
            setSlotForm(p => ({ ...p, daysOfWeek: [] }));
            fetchPhysicianData();
        } catch (err) { setError(err.response?.data?.error || 'Failed to create slots'); }
    };

    const handleDeleteSlot = async (id) => {
        try {
            await api.delete(`/appointments/slots/${id}`);
            fetchPhysicianData();
        } catch { setError('Failed to delete slot'); }
    };

    const handleClearAllSlots = () => {
        setShowClearSlotsModal(true);
    };

    const confirmClearAllSlots = async () => {
        setShowClearSlotsModal(false);
        try {
            await Promise.all(slots.map(s => api.delete(`/appointments/slots/${s.id}`)));
            fetchPhysicianData();
        } catch { setError('Failed to clear slots'); }
    };

    // -- Patient: Fetch availability when date is selected
    const handleDateChange = async (date) => {
        setBookForm(p => ({ ...p, date, startTime: '', endTime: '' }));
        if (!bookForm.physicianUserId || !date) return;
        try {
            const params = `physicianUserId=${bookForm.physicianUserId}&date=${date}`;
            const res = await api.get(`/appointments/available?${params}`);
            setAvailableSlots(res.data);
        } catch { setAvailableSlots([]); }
    };

    const handleDoctorChange = async (physicianUserId) => {
        const today = new Date().toISOString().split('T')[0];
        setBookForm(p => ({ ...p, physicianUserId, date: today, startTime: '', endTime: '', clinicId: '' }));
        setAvailableSlots([]);
        // Auto-fetch today's slots
        if (physicianUserId) {
            try {
                const res = await api.get(`/appointments/available?physicianUserId=${physicianUserId}&date=${today}`);
                setAvailableSlots(res.data);
            } catch { setAvailableSlots([]); }
        }
    };

    // -- Patient: Book (G3 + G7 Recurring)
    const handleBook = async () => {
        if (!bookForm.clinicId || !bookForm.date || !bookForm.startTime) { setError('Select doctor, date, and time'); return; }
        try {
            if (bookForm.recurring && bookForm.rule) {
                await api.post('/appointments/recurring', {
                    clinicId: bookForm.clinicId,
                    physicianUserId: bookForm.physicianUserId,
                    startDate: bookForm.date,
                    startTime: bookForm.startTime,
                    endTime: bookForm.endTime,
                    reason: bookForm.reason,
                    rule: bookForm.rule,
                    count: parseInt(bookForm.count) || 4
                });
            } else {
                await api.post('/appointments', {
                    clinicId: bookForm.clinicId,
                    physicianUserId: bookForm.physicianUserId,
                    appointmentDate: bookForm.date,
                    startTime: bookForm.startTime,
                    endTime: bookForm.endTime,
                    reason: bookForm.reason,
                    subprofileId: bookForm.subprofileId || undefined
                });
            }
            setShowBooking(false);
            setBookForm({ physicianUserId: '', clinicId: '', date: '', startTime: '', endTime: '', reason: '', recurring: false, rule: 'WEEKLY', count: 4, subprofileId: '' });
            fetchAppointments();
        } catch (err) { setError(err.response?.data?.error || 'Booking failed'); }
    };

    // -- Actions
    const handleConfirm = async (id) => {
        try { await api.put(`/appointments/${id}/confirm`); fetchAppointments(); }
        catch { setError('Failed to confirm'); }
    };
    // B1: Cancel — opens modal instead of window.confirm
    const handleCancel = (id) => {
        setCancelModal({ open: true, apptId: id, reason: '' });
    };
    const confirmCancel = async () => {
        try {
            await api.put(`/appointments/${cancelModal.apptId}/cancel`, { reason: cancelModal.reason || 'Cancelled by user' });
            setCancelModal({ open: false, apptId: null, reason: '' });
            fetchAppointments();
        } catch { setError('Failed to cancel'); }
    };
    const handleComplete = async (id) => {
        try { await api.put(`/appointments/${id}/complete`); fetchAppointments(); }
        catch { setError('Failed to complete'); }
    };
    const handleNoShow = async (id) => {
        try { await api.put(`/appointments/${id}/no-show`); fetchAppointments(); }
        catch { setError('Failed to mark no-show'); }
    };
    const handleDelete = async (id) => {
        if (!window.confirm('Permanently delete this appointment? This cannot be undone.')) return;
        try { await api.delete(`/appointments/${id}`); fetchAppointments(); }
        catch { setError('Failed to delete appointment'); }
    };

    // Fetch walk-in slots when clinic or date change
    const fetchWalkInSlots = async (clinicId, date) => {
        if (!clinicId || !date) { setWalkInSlots([]); return; }
        try {
            const userId = JSON.parse(localStorage.getItem('user'))?.id;
            if (!userId) return;
            const res = await api.get(`/appointments/available?physicianUserId=${userId}&clinicId=${clinicId}&date=${date}`);
            setWalkInSlots(res.data || []);
        } catch { setWalkInSlots([]); }
    };

    const handleWalkIn = async () => {
        if (!walkInForm.clinicId || !walkInForm.patientUserId) { setError('Select clinic and patient'); return; }
        if (!walkInForm.startTime) { setError('Select a time slot or enter a start time'); return; }
        try {
            await api.post('/appointments/walk-in', walkInForm);
            setShowWalkIn(false);
            const now = new Date();
            const h = String(now.getHours()).padStart(2, '0');
            const m = String(Math.ceil(now.getMinutes() / 5) * 5).padStart(2, '0');
            const eMin = now.getHours() * 60 + Math.ceil(now.getMinutes() / 5) * 5 + 15;
            const eh = String(Math.floor(eMin / 60)).padStart(2, '0');
            const em = String(eMin % 60).padStart(2, '0');
            setWalkInForm({ clinicId: '', patientUserId: '', reason: '', appointmentDate: now.toISOString().split('T')[0], startTime: `${h}:${m}`, endTime: `${eh}:${em}` });
            setWalkInSlots([]);
            fetchAppointments();
        } catch (err) { setError(err.response?.data?.error || 'Walk-in failed'); }
    };
    const handleStartVideo = async (appt) => {
        try {
            await api.post('/telemedicine', {
                clinicId: appt.clinicId,
                patientUserId: appt.patientUserId,
                appointmentId: appt.id
            });
            navigate('/telemedicine');
        } catch (err) { setError(err.response?.data?.error || 'Failed to start video'); }
    };

    // B1b: Reschedule — cancel old + book new
    const handleRescheduleDate = async (date) => {
        setRescheduleModal(p => ({ ...p, date, startTime: '', endTime: '' }));
        const appt = rescheduleModal.appt;
        if (!appt || !date) return;
        try {
            const params = `physicianUserId=${appt.physician?.userId || appt.patientUserId}&date=${date}`;
            const res = await api.get(`/appointments/available?${params}`);
            setRescheduleSlots(res.data || []);
        } catch { setRescheduleSlots([]); }
    };

    const confirmReschedule = async () => {
        const { appt, date, startTime, endTime } = rescheduleModal;
        if (!date || !startTime) return;
        setRescheduling(true);
        try {
            await api.put(`/appointments/${appt.id}/cancel`, { reason: 'Rescheduled' });
            await api.post('/appointments', {
                clinicId: appt.clinicId,
                physicianUserId: appt.physician?.user?.id || appt.physicianUserId,
                appointmentDate: date, startTime, endTime: endTime || startTime,
                reason: appt.reason
            });
            setRescheduleModal({ open: false, appt: null, date: '', startTime: '', endTime: '' });
            setRescheduleSlots([]);
            fetchAppointments();
        } catch (err) { setError(err.response?.data?.error || 'Reschedule failed'); }
        finally { setRescheduling(false); }
    };

    // A3: Start Visit — CONFIRMED only
    const handleStartVisit = async (appt) => {
        try {
            const res = await api.post('/visits', {
                clinicId: appt.clinicId,
                patientUserId: appt.patientUserId,
                clinicPatientId: appt.clinicPatientId || undefined,
                appointmentId: appt.id,
                subprofileId: appt.subprofileId || appt.subprofile?.id || undefined,
                chiefComplaint: appt.reason || ''
            });
            navigate(`/visits/${res.data.id}`);
        } catch (err) { setError(err.response?.data?.error || 'Failed to start visit'); }
    };

    // C2: Book Again — pre-fills booking form with same doctor/clinic/reason
    const handleBookAgain = (appt) => {
        setBookForm(prev => ({
            ...prev,
            physicianUserId: appt.physicianUserId,
            clinicId: appt.clinicId,
            reason: appt.reason || ''
        }));
        setShowBooking(true);
    };

    // Phase 4: Fetch AI scheduling insights
    const handleAnalyzeSchedule = async () => {
        setInsightsLoading(true);
        try {
            const res = await api.get('/appointments/ai-optimize');
            setScheduleInsights(res.data);
            setInsightsExpanded(true);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to analyze schedule');
        } finally {
            setInsightsLoading(false);
        }
    };

    if (loading) return <LoadingSpinner message="Loading appointments..." />;

    return (
        <>
        <div style={{ padding: '2rem', maxWidth: '1100px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px' }}>
                        {t('appointments.title', 'Appointments')}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        {isPhysician
                            ? t('appointments.physSubtitle', 'Manage your schedule and availability')
                            : t('appointments.patSubtitle', 'Book and manage your appointments')}
                    </p>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    {isPhysician && (
                        <>
                            <div style={{ display: 'flex', borderRadius: '8px', border: '1px solid var(--border)', overflow: 'hidden', marginRight: '8px' }}>
                                <button onClick={() => setViewMode('calendar')} style={{ padding: '7px 12px', border: 'none', backgroundColor: viewMode === 'calendar' ? 'rgba(224,170,62,0.15)' : 'transparent', color: viewMode === 'calendar' ? '#E0AA3E' : 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', fontWeight: '600' }}><LayoutGrid size={14} /> Calendar</button>
                                <button onClick={() => setViewMode('list')} style={{ padding: '7px 12px', border: 'none', borderLeft: '1px solid var(--border)', backgroundColor: viewMode === 'list' ? 'rgba(224,170,62,0.15)' : 'transparent', color: viewMode === 'list' ? '#E0AA3E' : 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', fontWeight: '600' }}><List size={14} /> List</button>
                            </div>
                            <button onClick={() => setShowWalkIn(!showWalkIn)} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px', borderRadius: '8px', border: '1px solid rgba(168,85,247,0.3)', backgroundColor: 'transparent', color: '#a855f7', fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer' }}><UserPlus size={16} /> Walk-In</button>
                        </>
                    )}
                    <button onClick={() => isPhysician ? setShowSlotForm(!showSlotForm) : setShowBooking(!showBooking)} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontSize: '0.9rem', fontWeight: '600', cursor: 'pointer' }}>
                        <Plus size={18} /> {isPhysician ? 'Add Time Slots' : 'Book Appointment'}
                    </button>
                    {/* C3: Print Day button — physician list view */}
                    {isPhysician && viewMode === 'list' && (
                        <button onClick={() => window.print()} title="Print today's schedule" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'transparent', color: 'var(--text-muted)', fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer' }}>
                            <Printer size={16} /> Print Day
                        </button>
                    )}
                </div>
            </div>

            {error && (
                <div style={{ padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px', color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem' }}>
                    {error}<button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button>
                </div>
            )}

            {/* ========== PHYSICIAN: Bulk Slot Form (G1) ========== */}
            {isPhysician && showSlotForm && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '24px', marginBottom: '20px' }}>
                    <h3 style={{ margin: '0', fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-primary)' }}>Generate Time Slots</h3>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '10px 14px', borderRadius: 8, backgroundColor: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.15)', marginBottom: 16, marginTop: 10 }}>
                        <Info size={15} color="#3b82f6" style={{ marginTop: 2, flexShrink: 0 }} />
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                            <strong style={{ color: 'var(--text-primary)' }}>These are your recurring weekly hours.</strong> Select the days of the week you're available, set your working hours, and we'll generate repeating time slots. Patients will see these slots when booking on any matching date.
                        </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 120px', gap: '12px', marginBottom: '12px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Clinic *</label>
                            <select value={slotForm.clinicId} onChange={e => setSlotForm(p => ({ ...p, clinicId: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                <option value="">Select clinic</option>
                                {clinics.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Start *</label>
                            <input type="time" value={slotForm.startTime} onChange={e => setSlotForm(p => ({ ...p, startTime: e.target.value }))} style={{ ...inputStyle, colorScheme: 'dark' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>End *</label>
                            <input type="time" value={slotForm.endTime} onChange={e => setSlotForm(p => ({ ...p, endTime: e.target.value }))} style={{ ...inputStyle, colorScheme: 'dark' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Duration</label>
                            <select value={slotForm.slotDuration} onChange={e => setSlotForm(p => ({ ...p, slotDuration: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                {[5, 10, 15, 20, 30, 45, 60].map(d => <option key={d} value={d}>{d} min</option>)}
                            </select>
                        </div>
                    </div>

                    {/* Day toggle buttons */}
                    <div style={{ marginBottom: '12px' }}>
                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Days of the Week *</label>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            {DAYS.map((day, i) => {
                                const isSelected = slotForm.daysOfWeek.includes(i);
                                return (
                                    <button key={i} onClick={() => setSlotForm(p => ({
                                        ...p,
                                        daysOfWeek: isSelected
                                            ? p.daysOfWeek.filter(d => d !== i)
                                            : [...p.daysOfWeek, i].sort()
                                    }))} style={{
                                        padding: '7px 16px', borderRadius: '8px', fontSize: '0.82rem', fontWeight: 600,
                                        cursor: 'pointer', transition: 'all 120ms ease',
                                        border: isSelected ? '1.5px solid #E0AA3E' : '1px solid var(--border)',
                                        backgroundColor: isSelected ? 'rgba(224,170,62,0.12)' : 'var(--bg-surface)',
                                        color: isSelected ? '#E0AA3E' : 'var(--text-muted)'
                                    }}>
                                        {day.slice(0, 3)}
                                    </button>
                                );
                            })}
                            <button onClick={() => setSlotForm(p => ({
                                ...p,
                                daysOfWeek: p.daysOfWeek.length === 7 ? [] : [0,1,2,3,4,5,6]
                            }))} style={{
                                padding: '7px 14px', borderRadius: '8px', fontSize: '0.72rem', fontWeight: 600,
                                cursor: 'pointer', marginLeft: '4px',
                                border: slotForm.daysOfWeek.length === 7 ? '1.5px solid #3b82f6' : '1px solid var(--border)',
                                backgroundColor: slotForm.daysOfWeek.length === 7 ? 'rgba(59,130,246,0.1)' : 'transparent',
                                color: slotForm.daysOfWeek.length === 7 ? '#3b82f6' : 'var(--text-dim)'
                            }}>
                                {slotForm.daysOfWeek.length === 7 ? 'Clear All' : 'Select All'}
                            </button>
                        </div>
                    </div>

                    {/* Preview count + upcoming dates */}
                    {slotForm.startTime && slotForm.endTime && slotForm.daysOfWeek.length > 0 && (() => {
                        const [sH, sM] = slotForm.startTime.split(':').map(Number);
                        const [eH, eM] = slotForm.endTime.split(':').map(Number);
                        const dur = parseInt(slotForm.slotDuration) || 15;
                        const totalMin = (eH * 60 + eM) - (sH * 60 + sM);
                        const perDay = Math.floor(totalMin / dur);
                        const totalSlots = perDay * slotForm.daysOfWeek.length;
                        const dayNames = slotForm.daysOfWeek.map(d => DAYS[d].slice(0, 3)).join(', ');
                        // Show next 4 upcoming dates matching selected days
                        const upcomingDates = [];
                        const today = new Date();
                        for (let offset = 0; offset < 30 && upcomingDates.length < 4; offset++) {
                            const d = new Date(today);
                            d.setDate(d.getDate() + offset);
                            if (slotForm.daysOfWeek.includes(d.getDay())) {
                                upcomingDates.push(d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }));
                            }
                        }
                        return totalSlots > 0 ? (
                            <div style={{ marginBottom: '12px', padding: '10px 14px', borderRadius: '8px', backgroundColor: 'rgba(224,170,62,0.06)', border: '1px solid rgba(224,170,62,0.15)' }}>
                                <div style={{ fontSize: '0.82rem', color: '#E0AA3E', fontWeight: '600' }}>
                                    <Repeat size={13} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                                    {totalSlots} slot{totalSlots > 1 ? 's' : ''} per week ({perDay}/day × {slotForm.daysOfWeek.length} day{slotForm.daysOfWeek.length > 1 ? 's' : ''}, {dur}-min each)
                                </div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 500, marginTop: 4 }}>Every {dayNames}</div>
                                {upcomingDates.length > 0 && (
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: 4 }}>
                                        Upcoming: {upcomingDates.join(' → ')} → ...
                                    </div>
                                )}
                            </div>
                        ) : null;
                    })()}
                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                        <button onClick={() => setShowSlotForm(false)} style={{ padding: '10px 20px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                        <button onClick={handleCreateSlot} style={{ padding: '10px 20px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}><Check size={16} /> Generate Slots</button>
                    </div>
                </div>
            )}

            {/* ========== PHYSICIAN: Walk-In Form (G4) ========== */}
            {isPhysician && showWalkIn && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid rgba(168,85,247,0.3)', padding: '24px', marginBottom: '20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}><UserPlus size={18} color="#a855f7" /> Walk-In</h3>
                        {/* C1: Patient type toggle */}
                        <div style={{ display: 'flex', borderRadius: 8, border: '1px solid var(--border)', overflow: 'hidden', marginLeft: 'auto', fontSize: '0.75rem' }}>
                            {['app', 'clinic'].map(m => (
                                <button key={m} onClick={() => { setWalkInMode(m); setWalkInForm(p => ({ ...p, patientUserId: '' })); setWalkInSearch(''); setCpSearch(''); }}
                                    style={{ padding: '5px 12px', border: 'none', fontWeight: 600, cursor: 'pointer', backgroundColor: walkInMode === m ? 'rgba(168,85,247,0.15)' : 'transparent', color: walkInMode === m ? '#a855f7' : 'var(--text-muted)' }}>
                                    {m === 'app' ? 'App Patient' : 'Clinic Patient'}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Clinic *</label>
                            <select value={walkInForm.clinicId} onChange={e => { const v = e.target.value; setWalkInForm(p => ({ ...p, clinicId: v })); fetchWalkInSlots(v, walkInForm.appointmentDate); }} style={{ ...inputStyle, appearance: 'auto' }}>
                                <option value="">Select clinic</option>
                                {clinics.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Patient *</label>
                            {walkInMode === 'app' ? (
                                <div style={{ position: 'relative' }}>
                                    <input type="text" value={walkInSearch}
                                        onChange={e => { setWalkInSearch(e.target.value); setWalkInDropdownOpen(true); setWalkInForm(p => ({ ...p, patientUserId: '' })); }}
                                        onFocus={() => setWalkInDropdownOpen(true)}
                                        placeholder="Search app user..." style={{ ...inputStyle, paddingRight: walkInForm.patientUserId ? '32px' : '12px' }} autoComplete="off" />
                                    {walkInForm.patientUserId && <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', fontSize: '0.7rem', color: '#22c55e', fontWeight: 700 }}>✓</span>}
                                    {walkInDropdownOpen && walkInSearch.length > 0 && (
                                        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100, backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8, marginTop: 4, maxHeight: 180, overflowY: 'auto', boxShadow: '0 8px 24px rgba(0,0,0,0.3)' }}>
                                            {patients.filter(c => (c.patientUser?.displayName || '').toLowerCase().includes(walkInSearch.toLowerCase())).slice(0, 8).map(c => (
                                                <div key={c.patientUser?.id}
                                                    onClick={() => { setWalkInForm(p => ({ ...p, patientUserId: c.patientUser?.id })); setWalkInSearch(c.patientUser?.displayName || ''); setWalkInDropdownOpen(false); }}
                                                    style={{ padding: '10px 14px', cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text-primary)', borderBottom: '1px solid var(--border)' }}
                                                    onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.06)'}
                                                    onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
                                                    {c.patientUser?.displayName}
                                                    {c.patientUser?.phone && <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginLeft: 8 }}>{c.patientUser.phone}</span>}
                                                </div>
                                            ))}
                                            {patients.filter(c => (c.patientUser?.displayName || '').toLowerCase().includes(walkInSearch.toLowerCase())).length === 0 && <div style={{ padding: '10px 14px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>No patients found</div>}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                /* C1: Clinic patient search */
                                <div style={{ position: 'relative' }}>
                                    <input type="text" value={cpSearch}
                                        onChange={e => { setCpSearch(e.target.value); setCpDropdownOpen(true); setWalkInForm(p => ({ ...p, patientUserId: '' })); }}
                                        onFocus={() => setCpDropdownOpen(true)}
                                        placeholder="Search clinic patient..." style={{ ...inputStyle, paddingRight: walkInForm.patientUserId ? '32px' : '12px' }} autoComplete="off" />
                                    {walkInForm.patientUserId && <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', fontSize: '0.7rem', color: '#22c55e', fontWeight: 700 }}>✓</span>}
                                    {cpDropdownOpen && cpSearch.length > 0 && (
                                        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100, backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8, marginTop: 4, maxHeight: 180, overflowY: 'auto', boxShadow: '0 8px 24px rgba(0,0,0,0.3)' }}>
                                            {clinicPatients.filter(p => (p.name || '').toLowerCase().includes(cpSearch.toLowerCase())).slice(0, 8).map(cp => (
                                                <div key={cp.id}
                                                    onClick={() => { setWalkInForm(p => ({ ...p, patientUserId: cp.linkedUserId || cp.id })); setCpSearch(cp.name); setCpDropdownOpen(false); }}
                                                    style={{ padding: '10px 14px', cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text-primary)', borderBottom: '1px solid var(--border)' }}
                                                    onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.06)'}
                                                    onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
                                                    {cp.name}
                                                    {cp.phone && <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginLeft: 8 }}>{cp.phone}</span>}
                                                    {!cp.linkedUserId && <span style={{ fontSize: '0.62rem', color: '#f59e0b', marginLeft: 6 }}>no app</span>}
                                                </div>
                                            ))}
                                            {clinicPatients.filter(p => (p.name || '').toLowerCase().includes(cpSearch.toLowerCase())).length === 0 && <div style={{ padding: '10px 14px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>No clinic patients found</div>}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                    {/* Date / Time / Reason row */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '12px', marginBottom: '12px', position: 'relative', zIndex: 1 }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Date *</label>
                            <input type="date" value={walkInForm.appointmentDate} onChange={e => { const v = e.target.value; setWalkInForm(p => ({ ...p, appointmentDate: v, startTime: '', endTime: '' })); fetchWalkInSlots(walkInForm.clinicId, v); }} style={{ ...inputStyle, colorScheme: 'dark', cursor: 'pointer' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Start Time *</label>
                            <input type="time" value={walkInForm.startTime} onChange={e => {
                                const val = e.target.value;
                                // Auto-calculate end time = start + 15 min
                                const [h, m] = val.split(':').map(Number);
                                const eMin = h * 60 + m + 15;
                                const eh = String(Math.floor(eMin / 60) % 24).padStart(2, '0');
                                const em = String(eMin % 60).padStart(2, '0');
                                setWalkInForm(p => ({ ...p, startTime: val, endTime: `${eh}:${em}` }));
                            }} style={{ ...inputStyle, colorScheme: 'dark', cursor: 'pointer' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>End Time</label>
                            <input type="time" value={walkInForm.endTime} onChange={e => setWalkInForm(p => ({ ...p, endTime: e.target.value }))} style={{ ...inputStyle, colorScheme: 'dark', cursor: 'pointer' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Reason</label>
                            <input value={walkInForm.reason} onChange={e => setWalkInForm(p => ({ ...p, reason: e.target.value }))} style={inputStyle} placeholder="Walk-in reason" />
                        </div>
                    </div>

                    {/* Walk-in Slot Grid */}
                    {walkInSlots.length > 0 && (
                        <div style={{ marginBottom: '14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                                <Clock size={13} color="#a855f7" />
                                <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                                    Available Slots — {new Date(walkInForm.appointmentDate + 'T00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
                                </span>
                                <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginLeft: 'auto' }}>
                                    {walkInSlots.filter(s => !s.isBooked).length} of {walkInSlots.length} available
                                </span>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                {walkInSlots.map((slot, i) => {
                                    const isSelected = walkInForm.startTime === slot.startTime && walkInForm.endTime === slot.endTime;
                                    return (
                                        <button key={i}
                                            disabled={slot.isBooked}
                                            onClick={() => setWalkInForm(p => ({ ...p, startTime: slot.startTime, endTime: slot.endTime }))}
                                            style={{
                                                padding: '6px 12px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 600,
                                                cursor: slot.isBooked ? 'not-allowed' : 'pointer',
                                                border: isSelected ? '1.5px solid #a855f7' : '1px solid var(--border)',
                                                backgroundColor: slot.isBooked ? 'rgba(100,116,139,0.08)' : isSelected ? 'rgba(168,85,247,0.15)' : 'var(--bg-surface)',
                                                color: slot.isBooked ? 'var(--text-dim)' : isSelected ? '#a855f7' : 'var(--text-primary)',
                                                textDecoration: slot.isBooked ? 'line-through' : 'none',
                                                opacity: slot.isBooked ? 0.5 : 1,
                                                transition: 'all 120ms ease'
                                            }}
                                        >
                                            {slot.startTime}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                    {walkInForm.clinicId && walkInForm.appointmentDate && walkInSlots.length === 0 && (
                        <div style={{ marginBottom: 14, padding: '10px 14px', borderRadius: 8, backgroundColor: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.2)', fontSize: '0.78rem', color: '#f59e0b' }}>
                            No time slots configured for this day. You can still set the time manually above.
                        </div>
                    )}
                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                        <button onClick={() => setShowWalkIn(false)} style={{ padding: '10px 20px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                        <button onClick={handleWalkIn} style={{ padding: '10px 20px', borderRadius: '8px', border: 'none', backgroundColor: '#a855f7', color: '#fff', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}><Check size={16} /> Create Walk-In</button>
                    </div>
                </div>
            )}

            {/* B4: Next Patient Countdown Banner */}
            {isPhysician && viewMode === 'list' && (() => {
                const todayStr = new Date().toDateString();
                const upcoming = appointments
                    .filter(a => new Date(a.appointmentDate).toDateString() === todayStr && ['PENDING','CONFIRMED'].includes(a.status))
                    .sort((a, b) => a.startTime.localeCompare(b.startTime));
                const next = upcoming.find(a => {
                    const [h, m] = a.startTime.split(':').map(Number);
                    return (h * 60 + m) >= nowMinutes;
                });
                if (!next) return null;
                const [nh, nm] = next.startTime.split(':').map(Number);
                const diffMin = (nh * 60 + nm) - nowMinutes;
                const label = diffMin === 0 ? 'Now' : diffMin < 60 ? `in ${diffMin} min` : `in ${Math.floor(diffMin/60)}h ${diffMin%60}m`;
                const isUrgent = diffMin <= 15;
                return (
                    <div style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '12px 16px', borderRadius: 10, marginBottom: 14,
                        backgroundColor: isUrgent ? 'rgba(224,170,62,0.1)' : 'rgba(59,130,246,0.06)',
                        border: `1px solid ${isUrgent ? 'rgba(224,170,62,0.35)' : 'rgba(59,130,246,0.2)'}`,
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <Clock size={16} color={isUrgent ? '#E0AA3E' : '#3b82f6'} />
                            <div>
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 1 }}>Next patient</div>
                                <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                                    {next.patientUser?.displayName || 'Patient'}
                                    <span style={{ marginLeft: 8, fontSize: '0.78rem', fontWeight: 600, color: isUrgent ? '#E0AA3E' : '#3b82f6' }}>
                                        {next.startTime} &mdash; {label}
                                    </span>
                                </div>
                            </div>
                        </div>
                        {next.status === 'CONFIRMED' && (
                            <button
                                onClick={() => handleStartVisit(next)}
                                style={{ padding: '6px 14px', borderRadius: 8, border: 'none', backgroundColor: isUrgent ? '#E0AA3E' : 'rgba(34,197,94,0.12)', color: isUrgent ? '#000' : '#22c55e', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}
                            >
                                <ClipboardList size={13} /> Start Visit
                            </button>
                        )}
                    </div>
                );
            })()}

            {/* A1: Today's Schedule Summary — physician list view */}
            {isPhysician && viewMode === 'list' && (() => {
                const today = new Date().toDateString();
                const todayAppts = appointments.filter(a => new Date(a.appointmentDate).toDateString() === today);
                const stats = [
                    { label: 'Total Today',  value: todayAppts.length,                                                         color: '#E0AA3E', filterKey: null },
                    { label: 'Confirmed',    value: todayAppts.filter(a => a.status === 'CONFIRMED').length,                   color: '#3b82f6', filterKey: 'CONFIRMED' },
                    { label: 'Pending',      value: todayAppts.filter(a => a.status === 'PENDING').length,                     color: '#f59e0b', filterKey: 'PENDING' },
                    { label: 'No-Show',      value: todayAppts.filter(a => a.status === 'NO_SHOW').length,                     color: '#64748b', filterKey: 'NO_SHOW' },
                ];
                return (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px,1fr))', gap: 10, marginBottom: 16 }}>
                        {stats.map((s, i) => (
                            <div key={i}
                                onClick={() => s.filterKey && setDateFilter(prev => prev === s.filterKey ? 'today' : s.filterKey)}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: 10,
                                    padding: '10px 14px', borderRadius: 10,
                                    backgroundColor: 'var(--bg-surface)',
                                    border: `1px solid var(--border)`,
                                    cursor: s.filterKey ? 'pointer' : 'default'
                                }}
                            >
                                <div style={{ width: 30, height: 30, borderRadius: 8, background: `${s.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <Calendar size={14} color={s.color} />
                                </div>
                                <div>
                                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>{s.value}</div>
                                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{s.label}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                );
            })()}

            {/* A2: Date filter pills — physician list view */}
            {isPhysician && viewMode === 'list' && (
                <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
                    {[{ key: 'today', label: 'Today' }, { key: 'week', label: 'This Week' }, { key: 'all', label: 'All' }].map(f => (
                        <button key={f.key} onClick={() => setDateFilter(f.key)} style={{
                            padding: '5px 14px', borderRadius: 14, fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer',
                            backgroundColor: dateFilter === f.key ? 'rgba(224,170,62,0.12)' : 'var(--bg-surface)',
                            color: dateFilter === f.key ? '#E0AA3E' : 'var(--text-muted)',
                            border: dateFilter === f.key ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)'
                        }}>{f.label}</button>
                    ))}
                </div>
            )}

            {/* B2: Clinic filter pills — physician list view */}
            {isPhysician && viewMode === 'list' && (() => {
                const uniqueClinics = [...new Map(appointments.map(a => [a.clinic?.id, a.clinic]).filter(([id]) => id)).values()];
                if (uniqueClinics.length < 2) return null;
                return (
                    <div style={{ display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, marginRight: 2 }}>Clinic:</span>
                        <button onClick={() => setClinicFilter(null)} style={{ padding: '4px 12px', borderRadius: 12, border: clinicFilter === null ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', backgroundColor: clinicFilter === null ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)', color: clinicFilter === null ? '#E0AA3E' : 'var(--text-muted)' }}>All</button>
                        {uniqueClinics.map(c => (
                            <button key={c.id} onClick={() => setClinicFilter(prev => prev === c.id ? null : c.id)} style={{ padding: '4px 12px', borderRadius: 12, border: clinicFilter === c.id ? '1px solid rgba(59,130,246,0.3)' : '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', backgroundColor: clinicFilter === c.id ? 'rgba(59,130,246,0.1)' : 'var(--bg-surface)', color: clinicFilter === c.id ? '#3b82f6' : 'var(--text-muted)' }}>{c.name}</button>
                        ))}
                    </div>
                );
            })()}

            {/* B3: Status filter pills — physician list view */}
            {isPhysician && viewMode === 'list' && (
                <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, marginRight: 2 }}>Status:</span>
                    {[{ key: null, label: 'All', color: 'var(--text-muted)' }, { key: 'PENDING', label: 'Pending', color: '#f59e0b' }, { key: 'CONFIRMED', label: 'Confirmed', color: '#3b82f6' }, { key: 'COMPLETED', label: 'Completed', color: '#22c55e' }, { key: 'CANCELLED', label: 'Cancelled', color: '#ef4444' }].map(s => (
                        <button key={String(s.key)} onClick={() => setStatusFilter(s.key)} style={{ padding: '4px 12px', borderRadius: 12, border: statusFilter === s.key ? `1px solid ${s.color}44` : '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', backgroundColor: statusFilter === s.key ? `${s.color}12` : 'var(--bg-surface)', color: statusFilter === s.key ? s.color : 'var(--text-muted)' }}>{s.label}</button>
                    ))}
                </div>
            )}

            {/* Phase 4: AI Schedule Insights */}
            {isPhysician && viewMode === 'list' && (
                <div style={{
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)', padding: '20px', marginBottom: '18px',
                    position: 'relative'
                }}>
                    {/* Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: (scheduleInsights?.stats || insightsLoading) && insightsExpanded ? '16px' : 0 }}>
                        <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <TrendingUp size={17} color="#8b5cf6" /> AI Schedule Insights
                            {scheduleInsights?.insights?.length > 0 && (
                                <span style={{
                                    fontSize: '0.62rem', padding: '2px 7px', borderRadius: 10,
                                    backgroundColor: 'rgba(139,92,246,0.1)', color: '#8b5cf6',
                                    fontWeight: 700
                                }}>{scheduleInsights.insights.length}</span>
                            )}
                            {scheduleInsights?.aiProvider && (
                                <span style={{ fontSize: '0.58rem', color: '#22c55e', fontWeight: 600 }}>✨ {scheduleInsights.aiProvider}</span>
                            )}
                        </h3>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {scheduleInsights?.stats && (
                                <button onClick={() => setInsightsExpanded(!insightsExpanded)} style={{
                                    display: 'flex', alignItems: 'center', padding: '4px 8px',
                                    borderRadius: '6px', border: 'none', background: 'none',
                                    color: 'var(--text-muted)', cursor: 'pointer'
                                }}>
                                    {insightsExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                </button>
                            )}
                            <button
                                onClick={handleAnalyzeSchedule}
                                disabled={insightsLoading}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 14px',
                                    borderRadius: '8px', border: 'none',
                                    background: 'linear-gradient(135deg, #8b5cf6, #7c3aed)',
                                    color: '#fff', fontSize: '0.78rem', fontWeight: '600',
                                    cursor: insightsLoading ? 'not-allowed' : 'pointer',
                                    opacity: insightsLoading ? 0.6 : 1,
                                    transition: 'all 150ms ease'
                                }}
                            >
                                <Sparkles size={13} /> {insightsLoading ? 'Analyzing...' : scheduleInsights ? 'Refresh' : 'Analyze Schedule'}
                            </button>
                        </div>
                    </div>

                    {/* Loading */}
                    {insightsLoading && (
                        <div style={{ textAlign: 'center', padding: '20px 0' }}>
                            <div style={{
                                width: '28px', height: '28px', margin: '0 auto 8px',
                                border: '3px solid rgba(139,92,246,0.15)', borderTopColor: '#8b5cf6',
                                borderRadius: '50%', animation: 'spin 1s linear infinite'
                            }} />
                            <div style={{ fontSize: '0.8rem', color: '#8b5cf6', fontWeight: 600 }}>Analyzing 90 days of scheduling data...</div>
                            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
                        </div>
                    )}

                    {/* Stats Row */}
                    {!insightsLoading && insightsExpanded && scheduleInsights?.stats && (
                        <>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', marginBottom: scheduleInsights.insights?.length > 0 ? '14px' : 0 }}>
                                {[
                                    { label: 'No-Show Rate', value: `${Math.round((scheduleInsights.stats.noShowRate || 0) * 100)}%`, color: (scheduleInsights.stats.noShowRate || 0) > 0.15 ? '#ef4444' : (scheduleInsights.stats.noShowRate || 0) > 0.08 ? '#f59e0b' : '#22c55e', icon: '👻' },
                                    { label: 'Avg Visit', value: scheduleInsights.stats.avgVisitDurationMin ? `${scheduleInsights.stats.avgVisitDurationMin} min` : 'N/A', color: '#3b82f6', icon: '⏱️' },
                                    { label: 'Utilization', value: `${Math.round((scheduleInsights.stats.slotUtilization || 0) * 100)}%`, color: (scheduleInsights.stats.slotUtilization || 0) < 0.5 ? '#f59e0b' : '#22c55e', icon: '📈' },
                                    { label: 'Daily Avg', value: `${scheduleInsights.stats.avgDailyPatients || 0}`, color: '#8b5cf6', icon: '👥' },
                                ].map((m, i) => (
                                    <div key={i} style={{
                                        padding: '12px 14px', borderRadius: '10px',
                                        backgroundColor: `${m.color}08`, border: `1px solid ${m.color}20`,
                                        textAlign: 'center'
                                    }}>
                                        <div style={{ fontSize: '1rem', marginBottom: '2px' }}>{m.icon}</div>
                                        <div style={{ fontSize: '1.15rem', fontWeight: 700, color: m.color }}>{m.value}</div>
                                        <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em' }}>{m.label}</div>
                                    </div>
                                ))}
                            </div>

                            {/* Insight Cards */}
                            {scheduleInsights.insights?.length > 0 && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    {scheduleInsights.insights.map((ins, i) => {
                                        const impactColors = {
                                            HIGH: { bg: 'rgba(239,68,68,0.05)', border: 'rgba(239,68,68,0.2)', badge: '#ef4444' },
                                            MODERATE: { bg: 'rgba(245,158,11,0.05)', border: 'rgba(245,158,11,0.2)', badge: '#f59e0b' },
                                            LOW: { bg: 'rgba(34,197,94,0.05)', border: 'rgba(34,197,94,0.2)', badge: '#22c55e' },
                                        };
                                        const typeIcons = {
                                            NO_SHOW: '👻', SLOT_DURATION: '⏱️', PEAK_HOURS: '📊',
                                            UTILIZATION: '📈', CANCELLATION: '❌', THROUGHPUT: '🚀'
                                        };
                                        const c = impactColors[ins.impact] || impactColors.MODERATE;
                                        return (
                                            <div key={i} style={{
                                                padding: '12px 14px', borderRadius: '10px',
                                                backgroundColor: c.bg, border: `1px solid ${c.border}`,
                                            }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                                                    <span style={{ fontSize: '0.9rem' }}>{typeIcons[ins.type] || '💡'}</span>
                                                    <span style={{
                                                        fontSize: '0.62rem', padding: '2px 6px', borderRadius: '6px',
                                                        backgroundColor: `${c.badge}15`, color: c.badge,
                                                        fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.03em'
                                                    }}>{ins.impact}</span>
                                                    <span style={{
                                                        fontSize: '0.6rem', padding: '2px 6px', borderRadius: '6px',
                                                        backgroundColor: 'rgba(139,92,246,0.08)', color: '#8b5cf6',
                                                        fontWeight: 600
                                                    }}>{ins.type?.replace(/_/g, ' ')}</span>
                                                </div>
                                                <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)', marginBottom: '3px' }}>
                                                    {ins.title}
                                                </div>
                                                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                                                    {ins.description}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </>
                    )}

                    {/* Not enough data message */}
                    {!insightsLoading && scheduleInsights?.message && !scheduleInsights.stats && (
                        <div style={{ textAlign: 'center', padding: '12px 0', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                            📊 {scheduleInsights.message}
                        </div>
                    )}
                </div>
            )}

            {/* C4: Slot Grouped View by Day of Week — Collapsible */}
            {isPhysician && slots.length > 0 && (() => {
                const grouped = DAYS.reduce((acc, day, i) => {
                    const daySlots = slots.filter(s => s.dayOfWeek === i);
                    if (daySlots.length > 0) acc.push({ day, dayIndex: i, slots: daySlots });
                    return acc;
                }, []);
                return (
                    <div style={{ marginBottom: '24px' }}>
                        <h3 style={{ fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)', margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Clock size={18} color="#3b82f6" /> Your Availability
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 400 }}>({slots.length} total slots)</span>
                            <button
                                onClick={handleClearAllSlots}
                                style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4, padding: '4px 12px', borderRadius: 8, border: '1px solid rgba(239,68,68,0.3)', backgroundColor: 'rgba(239,68,68,0.07)', color: '#ef4444', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                            >
                                <X size={12} /> Clear All
                            </button>
                        </h3>

                        {/* Day cards row */}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: expandedSlotDay !== null ? 12 : 0 }}>
                            {grouped.map(({ day, dayIndex, slots: daySlots }) => {
                                const isExpanded = expandedSlotDay === dayIndex;
                                const timeRange = `${daySlots[0]?.startTime} – ${daySlots[daySlots.length - 1]?.endTime}`;
                                const clinicNames = [...new Set(daySlots.map(s => s.clinic?.name).filter(Boolean))];
                                // Calculate next upcoming date for this dayOfWeek
                                const today = new Date();
                                const todayDay = today.getDay();
                                const daysUntil = (dayIndex - todayDay + 7) % 7 || (todayDay === dayIndex ? 0 : 7);
                                const nextDate = new Date(today);
                                nextDate.setDate(today.getDate() + daysUntil);
                                const nextDateStr = nextDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                                return (
                                    <button key={day}
                                        onClick={() => setExpandedSlotDay(isExpanded ? null : dayIndex)}
                                        style={{
                                            padding: '10px 16px', borderRadius: 10,
                                            border: isExpanded ? '1.5px solid #3b82f6' : '1px solid var(--border)',
                                            backgroundColor: isExpanded ? 'rgba(59,130,246,0.08)' : 'var(--bg-surface)',
                                            cursor: 'pointer', textAlign: 'left', transition: 'all 150ms ease',
                                            minWidth: 130, flex: '0 0 auto'
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                            <span style={{ fontSize: '0.9rem', fontWeight: 700, color: isExpanded ? '#3b82f6' : 'var(--text-primary)' }}>{day.slice(0, 3)}</span>
                                            <span style={{ fontSize: '0.68rem', fontWeight: 600, color: '#3b82f6', backgroundColor: 'rgba(59,130,246,0.1)', padding: '1px 7px', borderRadius: 6 }}>{daySlots.length}</span>
                                        </div>
                                        <div style={{ fontSize: '0.72rem', color: '#E0AA3E', fontWeight: 600, marginTop: 3 }}>{nextDateStr}</div>
                                        <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginTop: 2 }}>{timeRange}</div>
                                        {clinicNames.length > 0 && (
                                            <div style={{ fontSize: '0.62rem', color: 'var(--text-dim)', marginTop: 2, opacity: 0.7 }}>
                                                {clinicNames.join(', ')}
                                            </div>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Expanded slots panel */}
                        {expandedSlotDay !== null && (() => {
                            const dayData = grouped.find(g => g.dayIndex === expandedSlotDay);
                            if (!dayData) return null;
                            return (
                                <div style={{
                                    backgroundColor: 'var(--bg-surface)', borderRadius: 10,
                                    border: '1px solid rgba(59,130,246,0.2)', padding: '12px 14px',
                                    animation: 'fadeIn 150ms ease'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                                        <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#3b82f6' }}>
                                            {dayData.day} — {dayData.slots.length} slot{dayData.slots.length > 1 ? 's' : ''}
                                        </span>
                                        <button onClick={() => setExpandedSlotDay(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', padding: 2 }}><X size={14} /></button>
                                    </div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                        {dayData.slots.map(s => (
                                            <div key={s.id} style={{
                                                display: 'flex', alignItems: 'center', gap: 6,
                                                padding: '5px 10px', backgroundColor: 'var(--bg-page)',
                                                borderRadius: 8, border: '1px solid var(--border)',
                                                fontSize: '0.78rem', color: 'var(--text-primary)'
                                            }}>
                                                <Clock size={11} color="var(--text-dim)" />
                                                {s.startTime} – {s.endTime}
                                                {s.clinic?.name && <span style={{ fontSize: '0.62rem', color: 'var(--text-dim)' }}>· {s.clinic.name}</span>}
                                                <button onClick={(e) => { e.stopPropagation(); handleDeleteSlot(s.id); }} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}><X size={12} /></button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })()}
                    </div>
                );
            })()}

            {/* ========== PATIENT: Booking Form ========== */}
            {!isPhysician && showBooking && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '24px', marginBottom: '20px' }}>
                    <h3 style={{ margin: '0 0 16px', fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-primary)' }}>Book Appointment</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Doctor *</label>
                            <select value={bookForm.physicianUserId} onChange={e => handleDoctorChange(e.target.value)} style={{ ...inputStyle, appearance: 'auto' }}>
                                <option value="">Select doctor</option>
                                {doctors.map(c => <option key={c.physicianUser?.id} value={c.physicianUser?.id}>{c.physicianUser?.displayName}</option>)}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Date *</label>
                            <input type="date" value={bookForm.date} onChange={e => handleDateChange(e.target.value)} style={{ ...inputStyle, colorScheme: 'dark', cursor: 'pointer' }} min={new Date().toISOString().split('T')[0]} />
                        </div>
                    </div>

                    {/* Available slot chips */}
                    {bookForm.date && availableSlots.length === 0 && bookForm.physicianUserId && (
                        <div style={{ marginBottom: '12px', padding: '12px 16px', borderRadius: '10px', backgroundColor: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.15)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Clock size={15} color="#f59e0b" />
                            <div>
                                <div style={{ fontSize: '0.82rem', fontWeight: '600', color: '#f59e0b' }}>No available slots on this date</div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>Try a different date. The doctor may not have availability on {new Date(bookForm.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' })}s.</div>
                            </div>
                        </div>
                    )}
                    {availableSlots.length > 0 && (
                        <div style={{ marginBottom: '12px' }}>
                            <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Available Slots</label>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                {availableSlots.map(s => (
                                    <button key={s.id} disabled={s.isBooked}
                                        onClick={() => setBookForm(p => ({ ...p, startTime: s.startTime, endTime: s.endTime, clinicId: s.clinicId }))}
                                        style={{
                                            padding: '6px 14px', borderRadius: '8px', fontSize: '0.8rem', fontWeight: '600',
                                            border: bookForm.startTime === s.startTime ? '2px solid #E0AA3E' : '1px solid var(--border)',
                                            backgroundColor: s.isBooked ? 'rgba(100,116,139,0.1)' : bookForm.startTime === s.startTime ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)',
                                            color: s.isBooked ? 'var(--text-dim)' : bookForm.startTime === s.startTime ? '#E0AA3E' : 'var(--text-primary)',
                                            cursor: s.isBooked ? 'not-allowed' : 'pointer',
                                            textDecoration: s.isBooked ? 'line-through' : 'none'
                                        }}
                                    >
                                        {s.startTime} – {s.endTime}
                                        {s.clinic?.name && <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', marginLeft: '6px' }}>· {s.clinic.name}</span>}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Who is this appointment for? — Family Member Selector */}
                    {familyMembers.length > 0 && (
                        <div style={{ marginBottom: '12px' }}>
                            <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Who is this appointment for?</label>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                <button type="button" onClick={() => setBookForm(p => ({ ...p, subprofileId: '' }))} style={{
                                    padding: '7px 16px', borderRadius: '8px', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
                                    border: !bookForm.subprofileId ? '1.5px solid #E0AA3E' : '1px solid var(--border)',
                                    backgroundColor: !bookForm.subprofileId ? 'rgba(224,170,62,0.12)' : 'var(--bg-surface)',
                                    color: !bookForm.subprofileId ? '#E0AA3E' : 'var(--text-muted)',
                                    display: 'flex', alignItems: 'center', gap: '5px'
                                }}><User size={13} /> Myself</button>
                                {familyMembers.map(fm => (
                                    <button type="button" key={fm.id} onClick={() => setBookForm(p => ({ ...p, subprofileId: fm.id }))} style={{
                                        padding: '7px 16px', borderRadius: '8px', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
                                        border: bookForm.subprofileId === fm.id ? '1.5px solid #a855f7' : '1px solid var(--border)',
                                        backgroundColor: bookForm.subprofileId === fm.id ? 'rgba(168,85,247,0.12)' : 'var(--bg-surface)',
                                        color: bookForm.subprofileId === fm.id ? '#a855f7' : 'var(--text-muted)',
                                        display: 'flex', alignItems: 'center', gap: '5px'
                                    }}><Users size={13} /> {fm.name} <span style={{ fontSize: '0.65rem', opacity: 0.7 }}>({fm.relation})</span></button>
                                ))}
                            </div>
                        </div>
                    )}

                    <div style={{ marginBottom: '12px' }}>
                        <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Reason (optional)</label>
                        <input value={bookForm.reason} onChange={e => setBookForm(p => ({ ...p, reason: e.target.value }))} style={inputStyle} placeholder="e.g. Follow-up, New symptoms..." />
                    </div>

                    {/* Recurring Option (G7) */}
                    <div style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            <input type="checkbox" checked={bookForm.recurring} onChange={e => setBookForm(p => ({ ...p, recurring: e.target.checked }))} />
                            <Repeat size={14} /> Recurring
                        </label>
                        {bookForm.recurring && (
                            <>
                                <select value={bookForm.rule} onChange={e => setBookForm(p => ({ ...p, rule: e.target.value }))} style={{ ...inputStyle, width: '130px', appearance: 'auto' }}>
                                    <option value="WEEKLY">Weekly</option>
                                    <option value="BIWEEKLY">Biweekly</option>
                                    <option value="MONTHLY">Monthly</option>
                                </select>
                                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>×</span>
                                <select value={bookForm.count} onChange={e => setBookForm(p => ({ ...p, count: e.target.value }))} style={{ ...inputStyle, width: '70px', appearance: 'auto' }}>
                                    {[2,3,4,6,8,12].map(n => <option key={n} value={n}>{n}</option>)}
                                </select>
                            </>
                        )}
                    </div>

                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                        <button onClick={() => setShowBooking(false)} style={{ padding: '10px 20px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                        <button onClick={handleBook} style={{ padding: '10px 20px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}><Check size={16} /> {bookForm.recurring ? `Book ${bookForm.count} Appointments` : 'Confirm Booking'}</button>
                    </div>
                </div>
            )}

            {/* ========== Calendar or List View ========== */}
            {isPhysician && viewMode === 'calendar' ? (
                <AppointmentCalendar
                    appointments={appointments}
                    isPhysician={isPhysician}
                    onConfirm={handleConfirm}
                    onComplete={handleComplete}
                    onCancel={handleCancel}
                    onNoShow={handleNoShow}
                    selectedDate={selectedDate}
                    onDateChange={setSelectedDate}
                    onApptClick={(appt) => setDrawerAppt(appt)}
                    onStartVisit={handleStartVisit}
                />
            ) : (
                <>

                {/* PH2: Patient Stats Bar */}
                {!isPhysician && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px', marginBottom: '20px' }}>
                        {[
                            { label: 'Upcoming', value: appointments.filter(a => ['PENDING','CONFIRMED'].includes(a.status) && new Date(a.appointmentDate) >= new Date(new Date().toDateString())).length, icon: Calendar, color: '#3b82f6' },
                            { label: 'Confirmed', value: appointments.filter(a => a.status === 'CONFIRMED').length, icon: CheckCircle, color: '#22c55e' },
                            { label: 'Past Visits', value: appointments.filter(a => a.status === 'COMPLETED').length, icon: Clock, color: 'var(--text-muted)' },
                        ].map((s, i) => (
                            <div key={i} style={{
                                display: 'flex', alignItems: 'center', gap: '10px',
                                padding: '12px 14px', borderRadius: '10px',
                                backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)'
                            }}>
                                <div style={{
                                    width: '34px', height: '34px', borderRadius: '9px',
                                    background: `${typeof s.color === 'string' && s.color.startsWith('#') ? s.color : '#64748b'}15`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center'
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

                {/* PH2: Upcoming / Past Tab Switcher */}
                {!isPhysician && (
                    <div style={{ display: 'flex', gap: '4px', marginBottom: '16px', backgroundColor: 'var(--bg-surface)', borderRadius: '10px', padding: '4px', border: '1px solid var(--border)' }}>
                        {[
                            { key: 'upcoming', label: 'Upcoming' },
                            { key: 'past', label: 'Past' },
                        ].map(t => (
                            <button key={t.key} onClick={() => setPatientTab(t.key)} style={{
                                flex: 1, padding: '8px 14px', borderRadius: '8px', border: 'none',
                                backgroundColor: patientTab === t.key ? 'rgba(224,170,62,0.12)' : 'transparent',
                                color: patientTab === t.key ? '#E0AA3E' : 'var(--text-muted)',
                                fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer'
                            }}>{t.label}</button>
                        ))}
                    </div>
                )}

                <h3 style={{ fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)', margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Calendar size={18} color="#E0AA3E" /> {isPhysician ? 'Upcoming Appointments' : patientTab === 'upcoming' ? 'Upcoming Appointments' : 'Past Appointments'}
                </h3>

                {(() => {
                    const today = new Date(new Date().toDateString());
                    const weekEnd = new Date(today); weekEnd.setDate(weekEnd.getDate() + 7);

                    const filtered = isPhysician ? appointments.filter(a => {
                        const d = new Date(a.appointmentDate);
                        if (dateFilter === 'today') return d.toDateString() === today.toDateString();
                        if (dateFilter === 'week')  return d >= today && d <= weekEnd;
                        return true;
                    }).filter(a => !clinicFilter || a.clinic?.id === clinicFilter
                    ).filter(a => !statusFilter || a.status === statusFilter
                    ) : appointments.filter(a => {
                        const d = new Date(a.appointmentDate);
                        if (patientTab === 'upcoming') return ['PENDING','CONFIRMED'].includes(a.status) && d >= today;
                        return a.status === 'COMPLETED' || a.status === 'CANCELLED' || d < today;
                    });

                    if (filtered.length === 0) return (
                        <div style={{ textAlign: 'center', padding: '3rem 2rem', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
                            <Calendar size={48} color="var(--text-dim)" style={{ marginBottom: '16px' }} />
                            <h3 style={{ color: 'var(--text-primary)', margin: '0 0 8px' }}>
                                {patientTab === 'upcoming' ? 'No upcoming appointments' : 'No past appointments'}
                            </h3>
                            <p style={{ color: 'var(--text-muted)', margin: 0 }}>{isPhysician ? 'Appointments from patients will appear here' : 'Book an appointment with your doctor'}</p>
                        </div>
                    );

                    return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {filtered.map(appt => {
                                const sc = STATUS_COLORS[appt.status] || STATUS_COLORS.PENDING;
                                const isWalkIn = appt.appointmentType === 'WALK_IN' || appt.notes === 'WALK_IN';
                                const isRecurring = !!appt.recurringGroupId;
                                const daysUntil = Math.ceil((new Date(appt.appointmentDate) - new Date()) / 86400000);

                                // C1: Appointment type config
                                const TYPE_CONFIG = {
                                    VIDEO:     { label: 'Video',     color: '#3b82f6', bg: 'rgba(59,130,246,0.1)' },
                                    PHONE:     { label: 'Phone',     color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)' },
                                    WALK_IN:   { label: 'Walk-in',   color: '#a855f7', bg: 'rgba(168,85,247,0.1)' },
                                    IN_PERSON: { label: 'In-Person', color: 'var(--text-muted)', bg: 'transparent' },
                                };
                                const typeConf = TYPE_CONFIG[appt.appointmentType] || TYPE_CONFIG.IN_PERSON;

                                return (
                                    <div key={appt.id}
                                        onClick={() => setDrawerAppt(appt)}
                                        style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '14px 16px', backgroundColor: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border)', cursor: 'pointer', transition: 'border-color 150ms' }}
                                        onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(224,170,62,0.3)'}
                                        onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
                                    >
                                        <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'linear-gradient(135deg, rgba(224,170,62,0.12), rgba(224,170,62,0.04))', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                            <div style={{ fontSize: '1.1rem', fontWeight: '800', color: '#E0AA3E', lineHeight: 1 }}>{new Date(appt.appointmentDate).getDate()}</div>
                                            <div style={{ fontSize: '0.55rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{new Date(appt.appointmentDate).toLocaleDateString('en-US', { month: 'short' })}</div>
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                {appt.startTime} – {appt.endTime}
                                                {isWalkIn && <span style={{ fontSize: '0.6rem', padding: '1px 6px', borderRadius: '4px', backgroundColor: 'rgba(168,85,247,0.12)', color: '#a855f7' }}>Walk-in</span>}
                                                {/* C1: Type badge — only show non-IN_PERSON */}
                                                {appt.appointmentType && appt.appointmentType !== 'IN_PERSON' && !isWalkIn && (
                                                    <span style={{ fontSize: '0.6rem', padding: '1px 6px', borderRadius: '4px', backgroundColor: typeConf.bg, color: typeConf.color, fontWeight: 700 }}>{typeConf.label}</span>
                                                )}
                                                {isRecurring && <Repeat size={12} color="#3b82f6" />}
                                                {appt.reason && <span style={{ fontWeight: '400', color: 'var(--text-muted)' }}>– {appt.reason}</span>}
                                            </div>
                                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                                {isPhysician
                                                    ? <><User size={12} style={{ verticalAlign: 'middle' }} />{appt.patientUser?.displayName || 'Patient'}</>
                                                    : <><Stethoscope size={12} />Dr. {appt.physician?.user?.displayName}</>
                                                }
                                                {appt.subprofile && (
                                                    <span style={{ fontSize: '0.65rem', fontWeight: 600, padding: '1px 7px', borderRadius: '4px', backgroundColor: 'rgba(168,85,247,0.1)', color: '#a855f7' }}>for {appt.subprofile.name}</span>
                                                )}
                                                <span style={{ color: 'var(--text-dim)' }}>·</span>
                                                <Building2 size={12} />{appt.clinic?.name}
                                                {/* PH4: Countdown */}
                                                {!isPhysician && daysUntil >= 0 && daysUntil <= 7 && appt.status !== 'COMPLETED' && appt.status !== 'CANCELLED' && (
                                                    <span style={{ fontSize: '0.68rem', fontWeight: '600', color: daysUntil === 0 ? '#22c55e' : '#f59e0b' }}>
                                                        {daysUntil === 0 ? '· Today!' : daysUntil === 1 ? '· Tomorrow' : `· in ${daysUntil} days`}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <span style={{ padding: '3px 10px', borderRadius: '12px', fontSize: '0.7rem', fontWeight: '700', backgroundColor: sc.bg, border: `1px solid ${sc.border}`, color: sc.text }}>{appt.status.replace('_', ' ')}</span>

                                        {/* A3: Start Visit — CONFIRMED physician only */}
                                        {isPhysician && appt.status === 'CONFIRMED' && (
                                            <button
                                                onClick={e => { e.stopPropagation(); handleStartVisit(appt); }}
                                                title="Start Visit"
                                                style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '5px 10px', borderRadius: 6, border: 'none', backgroundColor: 'rgba(34,197,94,0.12)', color: '#22c55e', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                                            >
                                                <ClipboardList size={13} /> Start Visit
                                            </button>
                                        )}

                                        {/* Physician actions */}
                                        {isPhysician && appt.status === 'PENDING' && (
                                            <button onClick={e => { e.stopPropagation(); handleConfirm(appt.id); }} title="Confirm" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#3b82f6', padding: '4px' }}><CheckCircle size={18} /></button>
                                        )}
                                        {isPhysician && appt.status === 'CONFIRMED' && (
                                            <button onClick={e => { e.stopPropagation(); handleComplete(appt.id); }} title="Complete" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#22c55e', padding: '4px' }}><CheckCircle size={18} /></button>
                                        )}
                                        {isPhysician && appt.status === 'CONFIRMED' && (
                                            <button onClick={e => { e.stopPropagation(); handleNoShow(appt.id); }} title="No Show" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', padding: '4px' }}><AlertCircle size={18} /></button>
                                        )}
                                        {isPhysician && appt.status === 'CONFIRMED' && (
                                            <button onClick={e => { e.stopPropagation(); handleStartVideo(appt); }} title="Start Video Call" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#3b82f6', padding: '4px' }}><Video size={18} /></button>
                                        )}

                                        {/* PH5: Patient Join Video button */}
                                        {!isPhysician && appt.status === 'CONFIRMED' && (
                                            <button onClick={e => { e.stopPropagation(); navigate('/telemedicine'); }} title="Join Video Call" style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 12px', borderRadius: '6px', border: 'none', backgroundColor: 'rgba(59,130,246,0.1)', color: '#3b82f6', fontSize: '0.72rem', fontWeight: '600', cursor: 'pointer' }}><Video size={13} /> Join</button>
                                        )}

                                        {/* C2: Book Again — patient only on COMPLETED appointments */}
                                        {!isPhysician && appt.status === 'COMPLETED' && (
                                            <button
                                                onClick={e => { e.stopPropagation(); handleBookAgain(appt); }}
                                                style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '5px 12px', borderRadius: 6, border: '1px solid rgba(224,170,62,0.3)', backgroundColor: 'rgba(224,170,62,0.07)', color: '#E0AA3E', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                                            >
                                                <Repeat size={11} /> Book Again
                                            </button>
                                        )}

                                        {/* PH3: Cancel / Reschedule for patient */}
                                        {(appt.status === 'PENDING' || appt.status === 'CONFIRMED') && (
                                            <>
                                                {!isPhysician && (
                                                    <button onClick={e => { e.stopPropagation(); setRescheduleModal({ open: true, appt, date: '', startTime: '', endTime: '' }); setRescheduleSlots([]); }} title="Reschedule" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#f59e0b', padding: '4px' }}><ArrowRightLeft size={16} /></button>
                                                )}
                                                <button onClick={e => { e.stopPropagation(); handleCancel(appt.id); }} title="Cancel" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', padding: '4px' }}><XCircle size={18} /></button>
                                            </>
                                        )}

                                        {/* Delete — available on cancelled/completed/no-show */}
                                        {['CANCELLED', 'COMPLETED', 'NO_SHOW'].includes(appt.status) && (
                                            <button onClick={e => { e.stopPropagation(); handleDelete(appt.id); }} title="Delete permanently" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', padding: '4px', opacity: 0.7 }}><X size={16} /></button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    );
                })()}
                </>
            )}
        </div>

        {/* C3: Hidden print schedule — activated by window.print() */}
        <PrintSchedule appointments={appointments} />

        {/* B1b: Reschedule Modal */}
        {rescheduleModal.open && (
            <div style={{ position: 'fixed', inset: 0, zIndex: 1100, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                <div style={{ width: '100%', maxWidth: 460, backgroundColor: 'var(--bg-surface)', borderRadius: 14, border: '1px solid var(--border)', padding: '28px 24px', boxShadow: '0 20px 60px rgba(0,0,0,0.5)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                        <Calendar size={20} color="#E0AA3E" />
                        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>Reschedule Appointment</h3>
                    </div>
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '0 0 16px' }}>Select a new date and time. The current appointment will be cancelled.</p>
                    <div style={{ marginBottom: 12 }}>
                        <label style={{ display: 'block', marginBottom: 4, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>New Date *</label>
                        <input type="date" value={rescheduleModal.date} onChange={e => handleRescheduleDate(e.target.value)} style={inputStyle} min={new Date().toISOString().split('T')[0]} />
                    </div>
                    {rescheduleSlots.length > 0 && (
                        <div style={{ marginBottom: 16 }}>
                            <label style={{ display: 'block', marginBottom: 6, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>Available Slots</label>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                {rescheduleSlots.filter(s => !s.isBooked).map(s => (
                                    <button key={s.id}
                                        onClick={() => setRescheduleModal(p => ({ ...p, startTime: s.startTime, endTime: s.endTime }))}
                                        style={{ padding: '6px 12px', borderRadius: 8, fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', border: rescheduleModal.startTime === s.startTime ? '2px solid #E0AA3E' : '1px solid var(--border)', backgroundColor: rescheduleModal.startTime === s.startTime ? 'rgba(224,170,62,0.1)' : 'var(--bg-page)', color: rescheduleModal.startTime === s.startTime ? '#E0AA3E' : 'var(--text-primary)' }}>
                                        {s.startTime}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                    <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                        <button onClick={() => setRescheduleModal({ open: false, appt: null, date: '', startTime: '', endTime: '' })} style={{ padding: '10px 20px', borderRadius: 9, border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
                        <button onClick={confirmReschedule} disabled={!rescheduleModal.startTime || rescheduling} style={{ padding: '10px 20px', borderRadius: 9, border: 'none', backgroundColor: rescheduleModal.startTime ? '#E0AA3E' : 'rgba(224,170,62,0.3)', color: '#000', fontWeight: 700, cursor: rescheduleModal.startTime ? 'pointer' : 'not-allowed' }}>{rescheduling ? 'Rescheduling...' : 'Confirm Reschedule'}</button>
                    </div>
                </div>
            </div>
        )}

        {/* B1: Cancel with Reason Modal */}

        {cancelModal.open && (
            <div style={{ position: 'fixed', inset: 0, zIndex: 1100, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                <div style={{ width: '100%', maxWidth: 420, backgroundColor: 'var(--bg-surface)', borderRadius: 14, border: '1px solid var(--border)', padding: '28px 24px', boxShadow: '0 20px 60px rgba(0,0,0,0.5)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                        <XCircle size={20} color="#ef4444" />
                        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>Cancel Appointment</h3>
                    </div>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '0 0 18px' }}>Please select a reason for cancellation.</p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                        {['Patient request', 'Emergency / urgent', 'Rescheduling', 'Physician unavailable', 'Other'].map(r => (
                            <label key={r} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 9, border: `1px solid ${cancelModal.reason === r ? 'rgba(239,68,68,0.4)' : 'var(--border)'}`, backgroundColor: cancelModal.reason === r ? 'rgba(239,68,68,0.07)' : 'var(--bg-page)', cursor: 'pointer', fontSize: '0.88rem', color: cancelModal.reason === r ? '#ef4444' : 'var(--text-primary)', fontWeight: cancelModal.reason === r ? 600 : 400 }}>
                                <input type="radio" name="cancelReason" value={r} checked={cancelModal.reason === r} onChange={() => setCancelModal(p => ({ ...p, reason: r }))} style={{ accentColor: '#ef4444' }} />
                                {r}
                            </label>
                        ))}
                    </div>
                    <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                        <button onClick={() => setCancelModal({ open: false, apptId: null, reason: '' })} style={{ padding: '10px 20px', borderRadius: 9, border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: 600, cursor: 'pointer' }}>Keep Appointment</button>
                        <button onClick={confirmCancel} disabled={!cancelModal.reason} style={{ padding: '10px 20px', borderRadius: 9, border: 'none', backgroundColor: cancelModal.reason ? '#ef4444' : 'rgba(239,68,68,0.3)', color: '#fff', fontWeight: 700, cursor: cancelModal.reason ? 'pointer' : 'not-allowed' }}>Confirm Cancel</button>
                    </div>
                </div>
            </div>
        )}

        {/* A4: Appointment Detail Drawer */}
        {drawerAppt && (
            <AppointmentDrawer
                appointment={drawerAppt}
                isPhysician={isPhysician}
                onClose={() => setDrawerAppt(null)}
                onConfirm={handleConfirm}
                onComplete={handleComplete}
                onNoShow={handleNoShow}
                onCancel={handleCancel}
                onDelete={handleDelete}
                onStartVisit={handleStartVisit}
                onStartVideo={handleStartVideo}
            />
        )}

        <ConfirmModal
            isOpen={showClearSlotsModal}
            title={`Clear All ${slots.length} Slots?`}
            message="All availability slots will be permanently deleted. You can re-add them using the 15-min interval generator. This action cannot be undone."
            confirmLabel="Clear All Slots"
            onConfirm={confirmClearAllSlots}
            onCancel={() => setShowClearSlotsModal(false)}
        />
        </>
    );
};

export default AppointmentsPage;
