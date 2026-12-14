import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Clock, Stethoscope, Pill, FolderOpen, FileText,
    ChevronRight, Calendar, Filter, Activity, Download,
    Search, FlaskConical, X
} from 'lucide-react';
import patientApi from '../patientApi';
import LoadingSpinner from '../../components/LoadingSpinner';

/**
 * TimelinePage — the merged health history.
 *
 * Endpoints: GET /timeline, GET /vault/export.
 * Item shape: { id, type, date, title, subtitle, description, meta }.
 */

const TYPE_CONFIG = {
    VISIT:          { icon: Stethoscope,  color: '#3b82f6', label: 'Visits',          singular: 'Visit',          bg: 'rgba(59,130,246,0.08)' },
    EXTERNAL_VISIT: { icon: FileText,     color: '#f97316', label: 'External Visits', singular: 'External',       bg: 'rgba(249,115,22,0.08)' },
    DOCUMENT:       { icon: FolderOpen,   color: '#a855f7', label: 'Documents',       singular: 'Document',       bg: 'rgba(168,85,247,0.08)' },
    MEDICATION:     { icon: Pill,         color: '#22c55e', label: 'Medications',     singular: 'Medication',     bg: 'rgba(34,197,94,0.08)' },
    LAB:            { icon: FlaskConical, color: '#06b6d4', label: 'Labs',            singular: 'Lab',            bg: 'rgba(6,182,212,0.08)' },
};

const DATE_PRESETS = [
    { label: 'All Time', value: 'all' },
    { label: 'Last 30 Days', value: '30' },
    { label: 'Last 6 Months', value: '180' },
    { label: 'This Year', value: 'year' },
];

/**
 * The dependant an item belongs to, or null for the account holder.
 * `meta.subprofile` is the member's display name; medication rows carry `meta.forMember` instead.
 */
function memberOf(item) {
    const name = item.meta?.subprofile
        || (item.meta?.forMember && item.meta.forMember !== 'Self' ? item.meta.forMember : null);
    return name || null;
}

const normalizeName = (name = '') => name.replace(/\bdr\.?\s+/gi, '').trim().toLowerCase();


const TimelinePage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [timeline, setTimeline] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [typeFilter, setTypeFilter] = useState('ALL');
    const [exporting, setExporting] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [dateRange, setDateRange] = useState('all');
    const [memberFilter, setMemberFilter] = useState('ALL');
    const [specialtyFilter, setSpecialtyFilter] = useState('ALL');
    // Reference data for the two filters: every family member (not only those that already have
    // an event) and every doctor the patient knows, with their specialty.
    const [allMembers, setAllMembers] = useState([]);
    const [doctors, setDoctors] = useState([]);

    const fetchTimeline = useCallback(async () => {
        setLoading(true);
        try {
            const res = await patientApi.get('/timeline');
            setTimeline(Array.isArray(res.data) ? res.data : []);
            setError('');
        } catch {
            setError(t('timeline.loadFailed', 'Failed to load timeline'));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => { fetchTimeline(); }, [fetchTimeline]);

    useEffect(() => {
        let cancelled = false;
        Promise.allSettled([
            patientApi.get('/family'),
            patientApi.get('/care-team', { params: { status: 'ACCEPTED' } }),
            patientApi.get('/external-doctors'),
        ]).then(([fam, team, ext]) => {
            if (cancelled) return;
            if (fam.status === 'fulfilled') {
                setAllMembers((fam.value.data || []).filter(m => m.relation !== 'SELF' && m.name).map(m => m.name));
            }
            const known = [];
            if (team.status === 'fulfilled') {
                (team.value.data || []).forEach(c => known.push({
                    name: c.physicianUser?.displayName,
                    specialty: c.physicianUser?.physicianProfile?.specialty,
                }));
            }
            if (ext.status === 'fulfilled') {
                (ext.value.data || []).forEach(d => known.push({ name: d.name, specialty: d.specialty }));
            }
            setDoctors(known.filter(d => d.name && d.specialty).map(d => ({ key: normalizeName(d.name), specialty: d.specialty.trim() })));
        });
        return () => { cancelled = true; };
    }, []);

    const handleExport = async () => {
        setExporting(true);
        try {
            const res = await patientApi.get('/vault/export');
            const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `tebrazi-health-export-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);
            setError('');
        } catch {
            setError(t('timeline.exportFailed', 'Failed to export health data'));
        } finally {
            setExporting(false);
        }
    };

    const handleClick = (item) => {
        if (item.type === 'VISIT') navigate(`/visits/${item.id}`);
        else if (item.type === 'EXTERNAL_VISIT') navigate('/visit-inbox');
        else if (item.type === 'MEDICATION') navigate('/health-profile');
        else navigate('/health-vault');
    };

    const familyMembers = useMemo(() => {
        const names = new Set(allMembers);
        timeline.forEach(item => {
            const name = memberOf(item);
            if (name) names.add(name);
        });
        return Array.from(names);
    }, [timeline, allMembers]);

    // The timeline rows carry the doctor only as free text, so the specialty is resolved by
    // finding a known doctor's name in that text.
    const specialtyOf = useCallback((item) => {
        if (item.meta?.specialty) return item.meta.specialty;
        const text = normalizeName([item.title, item.subtitle, item.meta?.prescribedBy, item.meta?.doctorName].filter(Boolean).join(' | '));
        return doctors.find(d => text.includes(d.key))?.specialty || null;
    }, [doctors]);

    const specialties = useMemo(() => {
        const set = new Set();
        timeline.forEach(item => { const s = specialtyOf(item); if (s) set.add(s); });
        return Array.from(set).sort();
    }, [timeline, specialtyOf]);

    const stats = useMemo(() => {
        const counts = {};
        Object.keys(TYPE_CONFIG).forEach(k => { counts[k] = 0; });
        timeline.forEach(i => { if (counts[i.type] !== undefined) counts[i.type] += 1; });
        return counts;
    }, [timeline]);

    const filtered = useMemo(() => {
        let items = timeline;

        if (typeFilter !== 'ALL') items = items.filter(i => i.type === typeFilter);

        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            items = items.filter(i =>
                i.title?.toLowerCase().includes(q) ||
                i.subtitle?.toLowerCase().includes(q) ||
                i.description?.toLowerCase().includes(q)
            );
        }

        if (dateRange !== 'all') {
            const now = new Date();
            const cutoff = dateRange === 'year'
                ? new Date(now.getFullYear(), 0, 1)
                : new Date(now.getTime() - parseInt(dateRange, 10) * 86400000);
            items = items.filter(i => new Date(i.date) >= cutoff);
        }

        if (memberFilter === 'SELF') items = items.filter(i => !memberOf(i));
        else if (memberFilter !== 'ALL') items = items.filter(i => memberOf(i) === memberFilter);

        if (specialtyFilter !== 'ALL') items = items.filter(i => specialtyOf(i) === specialtyFilter);

        return items;
    }, [timeline, typeFilter, searchQuery, dateRange, memberFilter, specialtyFilter, specialtyOf]);

    const grouped = useMemo(() => {
        const groups = {};
        filtered.forEach(item => {
            const d = new Date(item.date);
            const valid = !isNaN(d);
            const key = valid ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : 'unknown';
            if (!groups[key]) {
                groups[key] = {
                    label: valid ? d.toLocaleDateString('en-US', { year: 'numeric', month: 'long' }) : t('timeline.undated', 'Undated'),
                    year: valid ? d.getFullYear() : null,
                    items: []
                };
            }
            groups[key].items.push(item);
        });
        return groups;
    }, [filtered, t]);

    const clearFilters = () => { setTypeFilter('ALL'); setSearchQuery(''); setDateRange('all'); setMemberFilter('ALL'); setSpecialtyFilter('ALL'); };

    if (loading) return <LoadingSpinner message={t('timeline.loading', 'Loading timeline...')} />;

    const hasActiveFilters = Boolean(searchQuery) || dateRange !== 'all' || memberFilter !== 'ALL' || specialtyFilter !== 'ALL' || typeFilter !== 'ALL';
    let lastYear = null;

    return (
        <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto', position: 'relative' }}>
            {/* Header */}
            <div style={{ marginBottom: '1.5rem' }}>
                <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-main)', margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Activity size={28} color="#E0AA3E" />
                    {t('timeline.title', 'Health Timeline')}
                </h1>
                <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                    {t('timeline.subtitle', 'Your complete health history in one place')}
                    {timeline.length > 0 && <span> · {timeline.length} {t('timeline.events', 'events')}</span>}
                </p>
            </div>

            {/* Export */}
            {timeline.length > 0 && (
                <button
                    onClick={handleExport}
                    disabled={exporting}
                    style={{
                        position: 'absolute', top: '2rem', right: '2rem',
                        display: 'flex', alignItems: 'center', gap: '6px',
                        padding: '8px 16px', borderRadius: '8px', border: '1px solid rgba(224,170,62,0.3)',
                        backgroundColor: 'rgba(224,170,62,0.06)', color: '#E0AA3E',
                        fontSize: '0.82rem', fontWeight: '600', cursor: exporting ? 'wait' : 'pointer'
                    }}
                >
                    <Download size={14} /> {exporting ? t('timeline.exporting', 'Exporting...') : t('timeline.exportAll', 'Export All Data')}
                </button>
            )}

            {/* Search */}
            {timeline.length > 0 && (
                <div style={{ position: 'relative', marginBottom: '12px' }}>
                    <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                    <input
                        type="text"
                        placeholder={t('timeline.searchPlaceholder', 'Search visits, documents, medications...')}
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        style={{
                            width: '100%', padding: '10px 36px', borderRadius: '10px',
                            border: '1px solid var(--border)', background: 'var(--bg-surface)',
                            color: 'var(--text-main)', fontSize: '0.85rem', outline: 'none',
                            boxSizing: 'border-box'
                        }}
                    />
                    {searchQuery && (
                        <button onClick={() => setSearchQuery('')} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}>
                            <X size={14} />
                        </button>
                    )}
                </div>
            )}

            {/* Type filters */}
            {timeline.length > 0 && (
                <div style={{ display: 'flex', gap: '10px', marginBottom: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <button
                        onClick={() => setTypeFilter('ALL')}
                        style={{
                            padding: '8px 16px', borderRadius: '20px', border: 'none', fontSize: '0.8rem',
                            fontWeight: '600', cursor: 'pointer', transition: 'all 150ms ease',
                            backgroundColor: typeFilter === 'ALL' ? 'rgba(224,170,62,0.12)' : 'var(--bg-surface)',
                            color: typeFilter === 'ALL' ? '#E0AA3E' : 'var(--text-muted)',
                            display: 'flex', alignItems: 'center', gap: '6px'
                        }}
                    >
                        <Filter size={13} /> {t('common.all', 'All')} ({timeline.length})
                    </button>
                    {Object.entries(TYPE_CONFIG).map(([key, cfg]) => (
                        stats[key] > 0 && (
                            <button
                                key={key}
                                onClick={() => setTypeFilter(typeFilter === key ? 'ALL' : key)}
                                style={{
                                    padding: '8px 16px', borderRadius: '20px', border: 'none', fontSize: '0.8rem',
                                    fontWeight: '600', cursor: 'pointer', transition: 'all 150ms ease',
                                    backgroundColor: typeFilter === key ? cfg.bg : 'var(--bg-surface)',
                                    color: typeFilter === key ? cfg.color : 'var(--text-muted)',
                                    display: 'flex', alignItems: 'center', gap: '6px'
                                }}
                            >
                                <cfg.icon size={13} /> {cfg.label} ({stats[key]})
                            </button>
                        )
                    ))}
                </div>
            )}

            {/* Date range + family member */}
            {timeline.length > 0 && (
                <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <select
                        value={dateRange}
                        onChange={e => setDateRange(e.target.value)}
                        style={{
                            padding: '7px 12px', borderRadius: '8px', fontSize: '0.78rem',
                            border: '1px solid var(--border)', background: 'var(--bg-surface)',
                            color: dateRange !== 'all' ? '#E0AA3E' : 'var(--text-muted)',
                            cursor: 'pointer', fontWeight: 600
                        }}
                    >
                        {DATE_PRESETS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                    </select>

                    {familyMembers.length > 0 && (
                        <select
                            value={memberFilter}
                            onChange={e => setMemberFilter(e.target.value)}
                            style={{
                                padding: '7px 12px', borderRadius: '8px', fontSize: '0.78rem',
                                border: '1px solid var(--border)', background: 'var(--bg-surface)',
                                color: memberFilter !== 'ALL' ? '#a855f7' : 'var(--text-muted)',
                                cursor: 'pointer', fontWeight: 600
                            }}
                        >
                            <option value="ALL">{t('timeline.allMembers', 'All Members')}</option>
                            <option value="SELF">{t('timeline.selfOnly', 'Self Only')}</option>
                            {familyMembers.map(name => <option key={name} value={name}>{name}</option>)}
                        </select>
                    )}

                    {specialties.length > 0 && (
                        <select
                            value={specialtyFilter}
                            onChange={e => setSpecialtyFilter(e.target.value)}
                            style={{
                                padding: '7px 12px', borderRadius: '8px', fontSize: '0.78rem',
                                border: '1px solid var(--border)', background: 'var(--bg-surface)',
                                color: specialtyFilter !== 'ALL' ? '#3b82f6' : 'var(--text-muted)',
                                cursor: 'pointer', fontWeight: 600
                            }}
                        >
                            <option value="ALL">{t('timeline.allSpecialties', 'All Specialties')}</option>
                            {specialties.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                    )}

                    {hasActiveFilters && (
                        <button
                            onClick={clearFilters}
                            style={{
                                padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border)',
                                background: 'none', color: 'var(--text-muted)', fontSize: '0.75rem',
                                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4
                            }}
                        >
                            <X size={12} /> {t('timeline.clearFilters', 'Clear filters')}
                        </button>
                    )}

                    {hasActiveFilters && (
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>
                            {t('timeline.showing', 'Showing')} {filtered.length} / {timeline.length}
                        </span>
                    )}
                </div>
            )}

            {error && (
                <div style={{
                    padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                    color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem',
                    display: 'flex', alignItems: 'center', gap: '12px'
                }}>
                    <span style={{ flex: 1 }}>{error}</span>
                    <button onClick={fetchTimeline} style={{
                        padding: '5px 14px', borderRadius: '8px', border: '1px solid rgba(220,38,38,0.4)',
                        background: 'none', color: '#fca5a5', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer'
                    }}>{t('common.tryAgain', 'Try Again')}</button>
                </div>
            )}

            {timeline.length === 0 && !error && (
                <div style={{
                    textAlign: 'center', padding: '4rem 2rem',
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)'
                }}>
                    <Clock size={48} color="var(--text-muted)" style={{ marginBottom: '16px', opacity: 0.5 }} />
                    <h3 style={{ color: 'var(--text-main)', margin: '0 0 8px' }}>{t('timeline.empty', 'No health events yet')}</h3>
                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>
                        {t('timeline.emptySub', 'Upload documents, add medications, and track your health — events will appear here chronologically')}
                    </p>
                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginTop: '16px', flexWrap: 'wrap' }}>
                        <button onClick={() => navigate('/health-vault')} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '9px 18px', borderRadius: '8px', border: '1px solid rgba(224,170,62,0.4)', background: 'rgba(224,170,62,0.08)', color: '#E0AA3E', fontWeight: '600', fontSize: '0.85rem', cursor: 'pointer' }}>
                            📁 {t('timeline.uploadDocument', 'Upload Document')}
                        </button>
                        <button onClick={() => navigate('/health-profile')} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '9px 18px', borderRadius: '8px', border: '1px solid rgba(34,197,94,0.4)', background: 'rgba(34,197,94,0.08)', color: '#22c55e', fontWeight: '600', fontSize: '0.85rem', cursor: 'pointer' }}>
                            💊 {t('timeline.addMedications', 'Add Medications')}
                        </button>
                    </div>
                </div>
            )}

            {filtered.length === 0 && timeline.length > 0 && (
                <div style={{
                    textAlign: 'center', padding: '2rem',
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px dashed var(--border)'
                }}>
                    <p style={{ color: 'var(--text-muted)', margin: '0 0 8px' }}>
                        {searchQuery
                            ? `${t('timeline.noResultsFor', 'No results for')} "${searchQuery}"`
                            : t('timeline.noResults', 'No results match current filters')}
                    </p>
                    <button onClick={clearFilters} style={{
                        padding: '6px 16px', borderRadius: '8px', border: 'none',
                        background: '#E0AA3E', color: '#000', fontWeight: '600', fontSize: '0.82rem', cursor: 'pointer'
                    }}>{t('timeline.clearFilters', 'Clear Filters')}</button>
                </div>
            )}

            {/* Timeline */}
            {Object.entries(grouped).map(([key, group]) => {
                let yearDivider = null;
                if (group.year !== null && group.year !== lastYear) {
                    if (lastYear !== null) {
                        yearDivider = (
                            <div style={{ textAlign: 'center', margin: '24px 0 16px', position: 'relative' }}>
                                <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 1, backgroundColor: 'var(--border)' }} />
                                <span style={{
                                    position: 'relative', backgroundColor: 'var(--bg-page, #0F0F0F)',
                                    padding: '0 16px', fontSize: '0.85rem', fontWeight: 700,
                                    color: 'var(--text-main)', letterSpacing: '0.5px'
                                }}>{group.year}</span>
                            </div>
                        );
                    }
                    lastYear = group.year;
                }

                return (
                    <React.Fragment key={key}>
                        {yearDivider}
                        <div style={{ marginBottom: '28px' }}>
                            <h3 style={{
                                fontSize: '0.82rem', fontWeight: '700', color: '#E0AA3E',
                                margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: '8px',
                                textTransform: 'uppercase', letterSpacing: '1px'
                            }}>
                                <Calendar size={14} /> {group.label}
                                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 500, letterSpacing: 0, textTransform: 'none' }}>
                                    ({group.items.length} event{group.items.length !== 1 ? 's' : ''})
                                </span>
                            </h3>

                            <div style={{ position: 'relative', paddingLeft: '24px' }}>
                                <div style={{
                                    position: 'absolute', left: '7px', top: '8px', bottom: '8px',
                                    width: '2px', backgroundColor: 'var(--border)', borderRadius: '1px'
                                }} />

                                {group.items.map((item, idx) => {
                                    const cfg = TYPE_CONFIG[item.type] || TYPE_CONFIG.DOCUMENT;
                                    const Icon = cfg.icon;
                                    const meta = item.meta || {};
                                    const member = memberOf(item);
                                    return (
                                        <div
                                            key={`${item.type}-${item.id}-${idx}`}
                                            onClick={() => handleClick(item)}
                                            style={{
                                                display: 'flex', alignItems: 'center', gap: '14px',
                                                padding: '12px 16px', borderRadius: '10px',
                                                backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)',
                                                marginBottom: '8px', cursor: 'pointer',
                                                transition: 'border-color 150ms ease', position: 'relative'
                                            }}
                                            onMouseEnter={(e) => { e.currentTarget.style.borderColor = cfg.color + '44'; }}
                                            onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; }}
                                        >
                                            <div style={{
                                                position: 'absolute', left: '-20px', top: '50%', transform: 'translateY(-50%)',
                                                width: '12px', height: '12px', borderRadius: '50%',
                                                backgroundColor: cfg.color, border: '2px solid var(--bg-page)'
                                            }} />

                                            <div style={{
                                                width: '38px', height: '38px', borderRadius: '10px',
                                                background: `linear-gradient(135deg, ${cfg.color}18, ${cfg.color}06)`,
                                                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                            }}>
                                                <Icon size={18} color={cfg.color} />
                                            </div>

                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-main)' }}>
                                                    {item.title}
                                                </div>
                                                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                                    {item.subtitle}
                                                    {member && (
                                                        <span style={{ fontSize: '0.65rem', padding: '1px 6px', borderRadius: '8px', backgroundColor: 'rgba(168,85,247,0.08)', color: '#a855f7' }}>
                                                            {member}
                                                        </span>
                                                    )}
                                                    {meta.prescriptionCount > 0 && (
                                                        <span style={{ fontSize: '0.65rem', padding: '1px 6px', borderRadius: '8px', backgroundColor: 'rgba(34,197,94,0.08)', color: '#22c55e' }}>
                                                            {meta.prescriptionCount} Rx
                                                        </span>
                                                    )}
                                                    {item.type === 'MEDICATION' && meta.isActive !== null && meta.isActive !== undefined && (
                                                        <span style={{
                                                            fontSize: '0.6rem', padding: '1px 6px', borderRadius: '6px',
                                                            backgroundColor: meta.isActive ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)',
                                                            color: meta.isActive ? '#22c55e' : '#ef4444',
                                                            fontWeight: 700
                                                        }}>
                                                            {meta.isActive ? 'ACTIVE' : 'STOPPED'}
                                                        </span>
                                                    )}
                                                    {item.type === 'MEDICATION' && meta.isDuplicate && (
                                                        <span style={{ fontSize: '0.6rem', padding: '1px 6px', borderRadius: '6px', backgroundColor: 'rgba(245,158,11,0.1)', color: '#f59e0b', fontWeight: 700 }}>
                                                            DUPLICATE
                                                        </span>
                                                    )}
                                                    {item.type === 'DOCUMENT' && meta.category && (
                                                        <span style={{ fontSize: '0.6rem', padding: '1px 6px', borderRadius: '6px', backgroundColor: 'rgba(168,85,247,0.08)', color: '#a855f7', fontWeight: 700 }}>
                                                            {meta.category}
                                                        </span>
                                                    )}
                                                    {meta.status && (
                                                        <span style={{
                                                            fontSize: '0.6rem', padding: '1px 6px', borderRadius: '6px',
                                                            backgroundColor: meta.status === 'COMPLETED' ? 'rgba(34,197,94,0.08)' : 'rgba(245,158,11,0.08)',
                                                            color: meta.status === 'COMPLETED' ? '#22c55e' : '#f59e0b',
                                                            fontWeight: 700
                                                        }}>
                                                            {meta.status}
                                                        </span>
                                                    )}
                                                </div>
                                                {item.description && (
                                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px', fontStyle: 'italic' }}>
                                                        {item.description.slice(0, 120)}{item.description.length > 120 ? '…' : ''}
                                                    </div>
                                                )}
                                                {item.type === 'EXTERNAL_VISIT' && meta.diagnosis && (
                                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                                                        {t('timeline.diagnosis', 'Diagnosis')}: {meta.diagnosis}
                                                    </div>
                                                )}
                                            </div>

                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px', flexShrink: 0 }}>
                                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                                                    {(item.date && !isNaN(new Date(item.date)))
                                                        ? new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                                                        : t('timeline.unknownDate', 'Unknown date')}
                                                </div>
                                                <span style={{ fontSize: '0.58rem', padding: '1px 5px', borderRadius: '6px', backgroundColor: cfg.bg, color: cfg.color, fontWeight: 700 }}>
                                                    {cfg.singular}
                                                </span>
                                            </div>
                                            <ChevronRight size={16} color="var(--text-muted)" />
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </React.Fragment>
                );
            })}
        </div>
    );
};

export default TimelinePage;
