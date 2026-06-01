import React, { useState, useEffect } from 'react';
import { TrendingUp, Building2, CreditCard } from 'lucide-react';
import api from '../services/api';

const METHOD_COLORS = {
    CASH: '#22c55e',
    CARD: '#3b82f6',
    BANK_TRANSFER: '#f59e0b',
    MOBILE_WALLET: '#a855f7',
    UNKNOWN: '#64748b'
};
const METHOD_LABELS = {
    CASH: 'Cash', CARD: 'Card', BANK_TRANSFER: 'Bank Transfer',
    MOBILE_WALLET: 'Mobile Wallet', UNKNOWN: 'Other'
};
const CLINIC_COLORS = ['#E0AA3E', '#3b82f6', '#22c55e', '#a855f7', '#f59e0b', '#ef4444'];

const formatEGP = (n) => `EGP ${parseFloat(n || 0).toLocaleString('en-US', { minimumFractionDigits: 0 })}`;

const RevenueChart = ({ period, clinicId }) => {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);
        const params = new URLSearchParams();
        if (period) params.set('period', period);
        if (clinicId) params.set('clinicId', clinicId);
        const qs = params.toString() ? `?${params}` : '';
        api.get(`/payments/revenue${qs}`).then(r => setData(r.data)).catch(() => {}).finally(() => setLoading(false));
    }, [period, clinicId]);

    if (loading) return <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-dim)', fontSize: '0.85rem' }}>Loading revenue data...</div>;
    if (!data) return null;

    const maxRevenue = Math.max(...(data.monthly || []).map(m => m.revenue), 1);
    const totalClinicRevenue = (data.byClinic || []).reduce((s, c) => s + c.total, 0) || 1;
    const totalMethodRevenue = Object.values(data.byMethod || {}).reduce((s, v) => s + v, 0) || 1;

    // Donut chart SVG path calculation
    const methodEntries = Object.entries(data.byMethod || {});
    let donutAngle = 0;
    const donutPaths = methodEntries.map(([method, amount]) => {
        const pct = amount / totalMethodRevenue;
        const startAngle = donutAngle;
        donutAngle += pct * 360;
        const endAngle = donutAngle;
        const largeArc = pct > 0.5 ? 1 : 0;
        const r = 60, cx = 80, cy = 80;
        const x1 = cx + r * Math.cos((startAngle - 90) * Math.PI / 180);
        const y1 = cy + r * Math.sin((startAngle - 90) * Math.PI / 180);
        const x2 = cx + r * Math.cos((endAngle - 90) * Math.PI / 180);
        const y2 = cy + r * Math.sin((endAngle - 90) * Math.PI / 180);
        const d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
        return { method, amount, pct, d, color: METHOD_COLORS[method] || '#64748b' };
    });

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* ===== Monthly Revenue Bar Chart ===== */}
            <div style={{
                backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                border: '1px solid var(--border)', padding: '20px'
            }}>
                <h4 style={{ margin: '0 0 16px', fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <TrendingUp size={16} color="#E0AA3E" /> Monthly Revenue (12 months)
                </h4>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '160px', paddingBottom: '24px', position: 'relative' }}>
                    {/* Y-axis labels */}
                    <div style={{ position: 'absolute', left: 0, top: 0, bottom: '24px', width: '50px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)' }}>{formatEGP(maxRevenue)}</span>
                        <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)' }}>{formatEGP(maxRevenue / 2)}</span>
                        <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)' }}>0</span>
                    </div>
                    {/* Bars */}
                    <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', gap: '3px', height: '100%', marginLeft: '54px' }}>
                        {(data.monthly || []).map((m, i) => {
                            const pct = maxRevenue > 0 ? (m.revenue / maxRevenue) * 100 : 0;
                            const isCurrentMonth = i === (data.monthly || []).length - 1;
                            return (
                                <div key={m.month} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                                    <div
                                        title={`${m.label}: ${formatEGP(m.revenue)} (${m.count} txns)`}
                                        style={{
                                            width: '100%', maxWidth: '36px',
                                            height: `${Math.max(pct, 2)}%`,
                                            background: isCurrentMonth
                                                ? 'linear-gradient(180deg, #E0AA3E, #c4922e)'
                                                : 'linear-gradient(180deg, rgba(224,170,62,0.4), rgba(224,170,62,0.15))',
                                            borderRadius: '4px 4px 0 0',
                                            transition: 'height 500ms ease',
                                            cursor: 'pointer',
                                            position: 'relative'
                                        }}
                                    />
                                    <span style={{ fontSize: '0.55rem', color: isCurrentMonth ? '#E0AA3E' : 'var(--text-dim)', marginTop: '4px', fontWeight: isCurrentMonth ? '700' : '400' }}>
                                        {m.label.split(' ')[0]}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* ===== Bottom Row: Clinic + Method ===== */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                {/* Per-Clinic Breakdown */}
                <div style={{
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)', padding: '20px'
                }}>
                    <h4 style={{ margin: '0 0 14px', fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Building2 size={14} color="#3b82f6" /> Revenue by Clinic
                    </h4>
                    {(data.byClinic || []).length === 0 ? (
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)', textAlign: 'center', padding: '16px' }}>No data</div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            {(data.byClinic || []).map((c, i) => {
                                const pct = (c.total / totalClinicRevenue) * 100;
                                return (
                                    <div key={c.clinic}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                            <span style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-primary)' }}>{c.clinic}</span>
                                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{formatEGP(c.total)} ({Math.round(pct)}%)</span>
                                        </div>
                                        <div style={{ height: '6px', borderRadius: '3px', backgroundColor: 'var(--border)', overflow: 'hidden' }}>
                                            <div style={{ height: '100%', width: `${pct}%`, borderRadius: '3px', backgroundColor: CLINIC_COLORS[i % CLINIC_COLORS.length], transition: 'width 500ms ease' }} />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Payment Method Distribution */}
                <div style={{
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)', padding: '20px'
                }}>
                    <h4 style={{ margin: '0 0 14px', fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <CreditCard size={14} color="#a855f7" /> Payment Methods
                    </h4>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                        {/* Donut */}
                        <svg width="160" height="160" viewBox="0 0 160 160" style={{ flexShrink: 0 }}>
                            {donutPaths.length > 0 ? donutPaths.map((p, i) => (
                                <path key={i} d={p.d} fill={p.color} stroke="var(--bg-surface)" strokeWidth="2" />
                            )) : (
                                <circle cx="80" cy="80" r="60" fill="var(--border)" />
                            )}
                            <circle cx="80" cy="80" r="36" fill="var(--bg-surface)" />
                        </svg>
                        {/* Legend */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
                            {donutPaths.map(p => (
                                <div key={p.method} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <div style={{ width: '8px', height: '8px', borderRadius: '2px', backgroundColor: p.color, flexShrink: 0 }} />
                                    <span style={{ fontSize: '0.75rem', color: 'var(--text-primary)', flex: 1 }}>{METHOD_LABELS[p.method] || p.method}</span>
                                    <span style={{ fontSize: '0.72rem', fontWeight: '600', color: 'var(--text-muted)' }}>{Math.round(p.pct * 100)}%</span>
                                </div>
                            ))}
                            {donutPaths.length === 0 && (
                                <span style={{ fontSize: '0.82rem', color: 'var(--text-dim)' }}>No data</span>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default RevenueChart;
