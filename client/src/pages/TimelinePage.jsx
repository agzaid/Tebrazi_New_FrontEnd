import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Clock, Stethoscope, Pill, FolderOpen, FileText,
    ChevronRight, Calendar, Filter, Activity, Heart, Download,
    Search, FlaskConical, Users, X
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';

const TYPE_CONFIG = {
    VISIT: { icon: Stethoscope, color: '#3b82f6', label: 'Visits', bg: 'rgba(59,130,246,0.08)' },
    PRESCRIPTION: { icon: Pill, color: '#22c55e', label: 'Prescriptions', bg: 'rgba(34,197,94,0.08)' },
    DOCUMENT: { icon: FolderOpen, color: '#a855f7', label: 'Documents', bg: 'rgba(168,85,247,0.08)' },
    MEDICATION: { icon: Heart, color: '#f59e0b', label: 'Medications', bg: 'rgba(245,158,11,0.08)' },
    LAB: { icon: FlaskConical, color: '#06b6d4', label: 'Labs', bg: 'rgba(6,182,212,0.08)' }
};

const DATE_PRESETS = [
    { label: 'All Time', value: 'all' },
    { label: 'Last 30 Days', value: '30' },
    { label: 'Last 6 Months', value: '180' },
    { label: 'This Year', value: 'year' },
];

const TimelinePage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [timeline, setTimeline] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [typeFilter, setTypeFilter] = useState('ALL');
    const [exporting, setExporting] = useState(false);
    // T3: search
    const [searchQuery, setSearchQuery] = useState('');
    // T4: date range
    const [dateRange, setDateRange] = useState('all');
    // T5: family member filter
    const [searchParams] = useSearchParams();
    const [memberFilter, setMemberFilter] = useState(searchParams.get('member') || 'ALL');
    const [familyList, setFamilyList] = useState([]);

    useEffect(() => {
        api.get('/patients/family')
            .then(res => setFamilyList(Array.isArray(res.data) ? res.data : []))
            .catch(() => { /* filter falls back to members found in timeline */ });
    }, []);

    const fetchTimeline = useCallback(async () => {
        try {
            const res = await api.get('/health-vault/timeline');
            setTimeline(res.data);
        } catch { setError('Failed to load timeline'); }
        finally { setLoading(false); }
    }, []);

    useEffect(() => { fetchTimeline(); }, [fetchTimeline]);

    const handleClick = (item) => {
        if (item.type === 'VISIT') navigate(`/visits/${item.id}`);
        else if (item.type === 'PRESCRIPTION') navigate('/prescriptions');
        else if (item.type === 'LAB') navigate('/visits');
        else if (item.type === 'MEDICATION') navigate('/health-profile');
        else navigate('/health-vault');
    };

    // T5: Family members = registered family + any found in timeline
    const familyMembers = useMemo(() => {
        const members = new Map();
        familyList.forEach(m => { if (m?.name) members.set(m.name, m); });
        timeline.forEach(item => {
            const sp = item.metadata?.subprofile;
            if (sp?.name && !members.has(sp.name)) members.set(sp.name, sp);
        });
        return Array.from(members.entries()); // [['Sarah', {...}], ...]
    }, [timeline, familyList]);

    // Stats per type
    const stats = {};
    Object.keys(TYPE_CONFIG).forEach(k => {
        stats[k] = timeline.filter(i => i.type === k).length;
    });

    // Apply all filters
    const filtered = useMemo(() => {
        let items = timeline;

        // Type filter
        if (typeFilter !== 'ALL') items = items.filter(i => i.type === typeFilter);

        // T3: Search
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            items = items.filter(i =>
                i.title?.toLowerCase().includes(q) ||
                i.subtitle?.toLowerCase().includes(q) ||
                i.metadata?.drugs?.some(d => d.toLowerCase().includes(q))
            );
        }

        // T4: Date range
        if (dateRange !== 'all') {
            const now = new Date();
            let cutoff;
            if (dateRange === 'year') {
                cutoff = new Date(now.getFullYear(), 0, 1);
            } else {
                cutoff = new Date(now);
                cutoff.setDate(cutoff.getDate() - parseInt(dateRange));
            }
            items = items.filter(i => new Date(i.date) >= cutoff);
        }

        // T5: Family member filter
        if (memberFilter !== 'ALL') {
            if (memberFilter === 'SELF') {
                items = items.filter(i => !i.metadata?.subprofile?.name);
            } else {
                items = items.filter(i => i.metadata?.subprofile?.name === memberFilter);
            }
        }

        return items;
    }, [timeline, typeFilter, searchQuery, dateRange, memberFilter]);

    // Group by month
    const grouped = {};
    filtered.forEach(item => {
        const d = new Date(item.date);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const label = d.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
        if (!grouped[key]) grouped[key] = { label, year: d.getFullYear(), items: [] };
        grouped[key].items.push(item);
    });

    // T6: Track year changes for dividers
    let lastYear = null;

    if (loading) return <LoadingSpinner message="Loading timeline..." />;

    const hasActiveFilters = searchQuery || dateRange !== 'all' || memberFilter !== 'ALL' || typeFilter !== 'ALL';

    return (
        <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto', position: 'relative' }}>
            {/* Header */}
            <div style={{ marginBottom: '1.5rem' }}>
                <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Activity size={28} color="#E0AA3E" />
                    {t('timeline.title', 'Health Timeline')}
                </h1>
                <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                    {t('timeline.subtitle', 'Your complete health history in one place')}
                    {timeline.length > 0 && <span style={{ color: 'var(--text-dim)' }}> · {timeline.length} events</span>}
                </p>
            </div>

            {/* M5.3: Export Button */}
            {timeline.length > 0 && (
                <button
                    onClick={async () => {
                        setExporting(true);
                        try {
                            const res = await api.get('/health-vault/export');
                            const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `tebrazi-health-export-${new Date().toISOString().slice(0, 10)}.json`;
                            a.click();
                            URL.revokeObjectURL(url);
                        } catch { setError('Failed to export health data'); }
                        finally { setExporting(false); }
                    }}
                    disabled={exporting}
                    style={{
                        position: 'absolute', top: '2rem', right: '2rem',
                        display: 'flex', alignItems: 'center', gap: '6px',
                        padding: '8px 16px', borderRadius: '8px', border: '1px solid rgba(224,170,62,0.3)',
                        backgroundColor: 'rgba(224,170,62,0.06)', color: '#E0AA3E',
                        fontSize: '0.82rem', fontWeight: '600', cursor: exporting ? 'wait' : 'pointer'
                    }}
                >
                    <Download size={14} /> {exporting ? 'Exporting...' : 'Export All Data'}
                </button>
            )}

            {/* T3: Search Bar */}
            {timeline.length > 0 && (
                <div style={{ position: 'relative', marginBottom: '12px' }}>
                    <Search size={15} color="var(--text-dim)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                    <input
                        type="text"
                        placeholder="Search visits, prescriptions, medications, labs..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        style={{
                            width: '100%', padding: '10px 36px', borderRadius: '10px',
                            border: '1px solid var(--border)', background: 'var(--bg-surface)',
                            color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none',
                            boxSizing: 'border-box'
                        }}
                    />
                    {searchQuery && (
                        <button onClick={() => setSearchQuery('')} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 4 }}>
                            <X size={14} />
                        </button>
                    )}
                </div>
            )}

            {/* Filter Row: Type tabs + Date range + Family member */}
            {timeline.length > 0 && (
                <div style={{ display: 'flex', gap: '10px', marginBottom: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {/* Type filters */}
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
                        <Filter size={13} /> All ({timeline.length})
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

            {/* T4: Date Range + T5: Family Member Filter */}
            {timeline.length > 0 && (
                <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {/* T4: Date range presets */}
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
                        {DATE_PRESETS.map(p => (
                            <option key={p.value} value={p.value}>{p.label}</option>
                        ))}
                    </select>

                    {/* T5: Family member filter */}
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
                            <option value="ALL">All Members</option>
                            <option value="SELF">Self Only</option>
                            {familyMembers.map(([name]) => (
                                <option key={name} value={name}>{name}</option>
                            ))}
                        </select>
                    )}

                    {/* Clear all filters */}
                    {hasActiveFilters && (
                        <button
                            onClick={() => { setTypeFilter('ALL'); setSearchQuery(''); setDateRange('all'); setMemberFilter('ALL'); }}
                            style={{
                                padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border)',
                                background: 'none', color: 'var(--text-dim)', fontSize: '0.75rem',
                                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4
                            }}
                        >
                            <X size={12} /> Clear filters
                        </button>
                    )}

                    {/* Filtered count */}
                    {hasActiveFilters && (
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginLeft: 'auto' }}>
                            Showing {filtered.length} of {timeline.length}
                        </span>
                    )}
                </div>
            )}

            {error && (
                <div style={{
                    padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                    color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem'
                }}>{error}</div>
            )}

            {timeline.length === 0 && (
                <div style={{
                    textAlign: 'center', padding: '4rem 2rem',
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)'
                }}>
                    <Clock size={48} color="var(--text-dim)" style={{ marginBottom: '16px' }} />
                    <h3 style={{ color: 'var(--text-primary)', margin: '0 0 8px' }}>No health events yet</h3>
                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>Visits, prescriptions, medications, labs, and documents will appear here</p>
                </div>
            )}

            {filtered.length === 0 && timeline.length > 0 && (
                <div style={{
                    textAlign: 'center', padding: '2rem',
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px dashed var(--border)'
                }}>
                    <p style={{ color: 'var(--text-muted)', margin: '0 0 8px' }}>
                        No results {searchQuery ? `for "${searchQuery}"` : 'match current filters'}
                    </p>
                    <button onClick={() => { setTypeFilter('ALL'); setSearchQuery(''); setDateRange('all'); setMemberFilter('ALL'); }} style={{
                        padding: '6px 16px', borderRadius: '8px', border: 'none',
                        background: '#E0AA3E', color: '#000', fontWeight: '600', fontSize: '0.82rem', cursor: 'pointer'
                    }}>Clear Filters</button>
                </div>
            )}

            {/* Timeline */}
            {Object.entries(grouped).map(([key, group]) => {
                // T6: Year divider
                let yearDivider = null;
                if (group.year !== lastYear) {
                    if (lastYear !== null) {
                        yearDivider = (
                            <div key={`year-${group.year}`} style={{
                                textAlign: 'center', margin: '24px 0 16px', position: 'relative'
                            }}>
                                <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 1, backgroundColor: 'var(--border)' }} />
                                <span style={{
                                    position: 'relative', backgroundColor: 'var(--bg-page, #0F0F0F)',
                                    padding: '0 16px', fontSize: '0.85rem', fontWeight: 700,
                                    color: 'var(--text-primary)', letterSpacing: '0.5px'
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
                                <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)', fontWeight: 500, letterSpacing: 0, textTransform: 'none' }}>
                                    ({group.items.length} event{group.items.length !== 1 ? 's' : ''})
                                </span>
                            </h3>

                            <div style={{ position: 'relative', paddingLeft: '24px' }}>
                                {/* Vertical line */}
                                <div style={{
                                    position: 'absolute', left: '7px', top: '8px', bottom: '8px',
                                    width: '2px', backgroundColor: 'var(--border)',
                                    borderRadius: '1px'
                                }} />

                                {group.items.map((item, idx) => {
                                    const cfg = TYPE_CONFIG[item.type] || TYPE_CONFIG.DOCUMENT;
                                    const Icon = cfg.icon;
                                    return (
                                        <div key={`${item.type}-${item.id}-${idx}`}
                                            onClick={() => handleClick(item)}
                                            style={{
                                                display: 'flex', alignItems: 'center', gap: '14px',
                                                padding: '12px 16px', borderRadius: '10px',
                                                backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)',
                                                marginBottom: '8px', cursor: 'pointer',
                                                transition: 'border-color 150ms ease', position: 'relative'
                                            }}
                                            onMouseEnter={(e) => e.currentTarget.style.borderColor = cfg.color + '44'}
                                            onMouseLeave={(e) => e.currentTarget.style.borderColor = 'var(--border)'}
                                        >
                                            {/* Timeline dot */}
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
                                                <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                                    {item.title}
                                                </div>
                                                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                                    {item.subtitle}
                                                    {item.metadata?.subprofile && (
                                                        <span style={{ fontSize: '0.65rem', padding: '1px 6px', borderRadius: '8px', backgroundColor: 'rgba(168,85,247,0.08)', color: '#a855f7' }}>
                                                            {item.metadata.subprofile.name}
                                                        </span>
                                                    )}
                                                    {item.metadata?.prescriptionCount > 0 && (
                                                        <span style={{ fontSize: '0.65rem', padding: '1px 6px', borderRadius: '8px', backgroundColor: 'rgba(34,197,94,0.08)', color: '#22c55e' }}>
                                                            {item.metadata.prescriptionCount} Rx
                                                        </span>
                                                    )}
                                                    {/* T1: Medication active/inactive badge */}
                                                    {item.type === 'MEDICATION' && (
                                                        <span style={{
                                                            fontSize: '0.6rem', padding: '1px 6px', borderRadius: '6px',
                                                            backgroundColor: item.metadata?.isActive ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)',
                                                            color: item.metadata?.isActive ? '#22c55e' : '#ef4444',
                                                            fontWeight: 700
                                                        }}>
                                                            {item.metadata?.isActive ? 'ACTIVE' : 'STOPPED'}
                                                        </span>
                                                    )}
                                                    {/* T2: Lab status badge */}
                                                    {item.type === 'LAB' && item.metadata?.status && (
                                                        <span style={{
                                                            fontSize: '0.6rem', padding: '1px 6px', borderRadius: '6px',
                                                            backgroundColor: item.metadata.status === 'COMPLETED' ? 'rgba(34,197,94,0.08)' : 'rgba(245,158,11,0.08)',
                                                            color: item.metadata.status === 'COMPLETED' ? '#22c55e' : '#f59e0b',
                                                            fontWeight: 700
                                                        }}>
                                                            {item.metadata.status}
                                                        </span>
                                                    )}
                                                </div>
                                                {/* Drug previews for prescriptions */}
                                                {item.metadata?.drugs?.length > 0 && (
                                                    <div style={{ display: 'flex', gap: '4px', marginTop: '4px', flexWrap: 'wrap' }}>
                                                        {item.metadata.drugs.map((d, i) => (
                                                            <span key={i} style={{
                                                                fontSize: '0.65rem', padding: '1px 6px', borderRadius: '8px',
                                                                backgroundColor: 'rgba(34,197,94,0.08)', color: '#22c55e'
                                                            }}>{d}</span>
                                                        ))}
                                                    </div>
                                                )}
                                                {/* T2: Lab result notes preview */}
                                                {item.type === 'LAB' && item.metadata?.resultNotes && (
                                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginTop: '4px', fontStyle: 'italic' }}>
                                                        Result: {item.metadata.resultNotes.slice(0, 80)}{item.metadata.resultNotes.length > 80 ? '...' : ''}
                                                    </div>
                                                )}
                                            </div>
                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px', flexShrink: 0 }}>
                                                <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>
                                                    {new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                                </div>
                                                <span style={{ fontSize: '0.58rem', padding: '1px 5px', borderRadius: '6px', backgroundColor: cfg.bg, color: cfg.color, fontWeight: 700 }}>
                                                    {cfg.label.endsWith('s') ? cfg.label.slice(0, -1) : cfg.label}
                                                </span>
                                            </div>
                                            <ChevronRight size={16} color="var(--text-dim)" />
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
