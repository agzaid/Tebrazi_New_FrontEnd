import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
    CreditCard, Plus, X, Check, DollarSign, Building2,
    User, Receipt, RefreshCw, TrendingUp, Wallet, ArrowDownRight,
    Printer, BarChart3, CheckSquare, Square, Smartphone, Landmark, Zap
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import RevenueChart from '../components/RevenueChart';
import ConfirmModal from '../components/ConfirmModal';

const STATUS_COLORS = {
    PENDING: { bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.3)', text: '#f59e0b' },
    PROCESSING: { bg: 'rgba(59,130,246,0.1)', border: 'rgba(59,130,246,0.3)', text: '#3b82f6' },
    COMPLETED: { bg: 'rgba(34,197,94,0.1)', border: 'rgba(34,197,94,0.3)', text: '#22c55e' },
    FAILED: { bg: 'rgba(239,68,68,0.1)', border: 'rgba(239,68,68,0.3)', text: '#ef4444' },
    REFUNDED: { bg: 'rgba(168,85,247,0.1)', border: 'rgba(168,85,247,0.3)', text: '#a855f7' },
};

const METHOD_LABELS = { CARD: '💳 Card', CASH: '💵 Cash', BANK_TRANSFER: '🏦 Bank Transfer (CIB/QNB)', MOBILE_WALLET: '📱 Vodafone Cash / Fawry' };
const METHOD_SHORT = { CARD: '💳 Card', CASH: '💵 Cash', BANK_TRANSFER: '🏦 Transfer', MOBILE_WALLET: '📱 Wallet' };

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box'
};

const PaymentsPage = () => {
    const { t } = useTranslation();
    const [userType] = useState(() => {
        try { return JSON.parse(localStorage.getItem('user'))?.userType || 'PATIENT'; } catch { return 'PATIENT'; }
    });
    const isPhysician = userType === 'PHYSICIAN';

    const [payments, setPayments] = useState([]);
    const [summary, setSummary] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Create form
    const [showCreate, setShowCreate] = useState(false);
    const [clinics, setClinics] = useState([]);
    const [patients, setPatients] = useState([]);
    const [form, setForm] = useState({ clinicId: '', patientUserId: '', clinicPatientId: '', amount: '', description: 'Consultation fee' });
    const [feeTemplates, setFeeTemplates] = useState([]);

    // Invoice / Receipt viewers
    const [viewInvoice, setViewInvoice] = useState(null);
    const [viewReceipt, setViewReceipt] = useState(null);

    // Refund confirmation modal
    const [refundTarget, setRefundTarget] = useState(null);

    // Revenue tab + batch
    const [activeTab, setActiveTab] = useState('payments'); // payments | revenue
    const [selectedIds, setSelectedIds] = useState(new Set());

    // Filters
    const [filterMethod, setFilterMethod] = useState('');
    const [filterStatus, setFilterStatus] = useState('');
    const [filterSearch, setFilterSearch] = useState('');

    const fetchAll = useCallback(async () => {
        try {
            const [paymentsRes] = await Promise.all([
                api.get('/payments'),
            ]);
            setPayments(paymentsRes.data);
            if (isPhysician) {
                const summaryRes = await api.get('/payments/summary');
                setSummary(summaryRes.data);
            }
        } catch { setError('Failed to load'); }
        finally { setLoading(false); }
    }, [isPhysician]);

    useEffect(() => { fetchAll(); }, [fetchAll]);

    useEffect(() => {
        if (isPhysician && showCreate && clinics.length === 0) {
            api.get('/clinics').then(r => setClinics(r.data)).catch(() => { });
            api.get('/payments/patients-list').then(r => setPatients(r.data || [])).catch(() => { });
            api.get('/payments/fee-templates').then(r => setFeeTemplates(r.data || [])).catch(() => { });
        }
    }, [showCreate, isPhysician, clinics.length]);

    const handleCreate = async () => {
        if (!form.clinicId || (!form.patientUserId && !form.clinicPatientId) || !form.amount) { setError('Fill all fields'); return; }
        try {
            await api.post('/payments', form);
            setShowCreate(false);
            setForm({ clinicId: '', patientUserId: '', clinicPatientId: '', amount: '', description: 'Consultation fee' });
            fetchAll();
        } catch (err) { setError(err.response?.data?.error || 'Failed'); }
    };

    const handlePay = async (id, method) => {
        try {
            await api.put(`/payments/${id}/pay`, { method });
            fetchAll();
        } catch { setError('Payment failed'); }
    };

    const handleRefund = (id) => {
        setRefundTarget(id);
    };

    const confirmRefund = async () => {
        if (!refundTarget) return;
        const id = refundTarget;
        setRefundTarget(null);
        try {
            await api.put(`/payments/${id}/refund`, { reason: 'Refunded by physician' });
            fetchAll();
        } catch { setError('Refund failed'); }
    };

    const handleViewInvoice = async (paymentId) => {
        try {
            const res = await api.get(`/payments/${paymentId}/invoice`);
            setViewInvoice(res.data);
        } catch { setError('Invoice not found'); }
    };

    const handleViewReceipt = async (paymentId) => {
        try {
            const res = await api.get(`/payments/${paymentId}/receipt`);
            setViewReceipt(res.data);
        } catch { setError('Receipt not available'); }
    };

    const toggleSelect = (id) => {
        setSelectedIds(prev => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });
    };

    const handleBatchPay = async (method) => {
        if (selectedIds.size === 0) return;
        try {
            await Promise.all([...selectedIds].map(id => api.put(`/payments/${id}/pay`, { method })));
            setSelectedIds(new Set());
            fetchAll();
        } catch { setError('Batch payment failed'); }
    };

    const formatCurrency = (amount, currency = 'EGP') => {
        return `${currency} ${parseFloat(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    };

    if (loading) return <LoadingSpinner message="Loading payments..." />;

    return (
        <div style={{ padding: '2rem', maxWidth: '1100px', margin: '0 auto' }}>
            {/* Print-only CSS: force white background, hide everything except receipt */}
            <style>{`
                @media print {
                    /* Force white page */
                    html, body {
                        background: #fff !important;
                        color: #000 !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    /* Hide everything by default */
                    body > * { visibility: hidden !important; }
                    /* Hide sidebar, nav, header */
                    nav, header, aside,
                    [class*="sidebar"], [class*="Sidebar"],
                    [class*="topbar"], [class*="Topbar"] { display: none !important; }
                    /* Show only the receipt overlay */
                    #receipt-print-overlay,
                    #receipt-print-overlay * {
                        visibility: visible !important;
                    }
                    #receipt-print-overlay {
                        position: fixed !important;
                        inset: 0 !important;
                        background: #fff !important;
                        display: flex !important;
                        align-items: flex-start !important;
                        justify-content: center !important;
                        padding-top: 0 !important;
                        z-index: 99999 !important;
                    }
                    #receipt-print-overlay > div {
                        box-shadow: none !important;
                        border: none !important;
                        width: 80mm !important;
                        margin: 0 auto !important;
                        padding: 5mm !important;
                        background: #fff !important;
                        color: #000 !important;
                    }
                    /* Hide buttons inside receipt */
                    #receipt-print-overlay button { display: none !important; }
                    /* Ensure receipt text is black */
                    #receipt-print-overlay div,
                    #receipt-print-overlay span,
                    #receipt-print-overlay strong {
                        color: inherit !important;
                    }
                    /* Size for thermal receipt */
                    @page { size: 80mm auto; margin: 0; }
                }
            `}</style>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px' }}>
                        {t('payments.title', 'Payments')}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        {isPhysician
                            ? t('payments.physSubtitle', 'Manage consultation fees and invoices')
                            : t('payments.patSubtitle', 'Your payment history and receipts')}
                    </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <button onClick={fetchAll} title="Refresh" style={{ background: 'none', border: '1px solid var(--border)', borderRadius: '8px', padding: '8px 14px', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem' }}><RefreshCw size={14} />Refresh</button>
                    {isPhysician && (
                        <div style={{ display: 'flex', borderRadius: '8px', border: '1px solid var(--border)', overflow: 'hidden' }}>
                            {[{ key: 'payments', label: 'Payments', icon: CreditCard }, { key: 'revenue', label: 'Revenue', icon: BarChart3 }].map(tab => (
                                <button key={tab.key} onClick={() => setActiveTab(tab.key)} style={{
                                    padding: '7px 14px', border: 'none', cursor: 'pointer', fontSize: '0.8rem', fontWeight: '600',
                                    display: 'flex', alignItems: 'center', gap: '5px',
                                    backgroundColor: activeTab === tab.key ? '#E0AA3E' : 'transparent',
                                    color: activeTab === tab.key ? '#000' : 'var(--text-muted)'
                                }}><tab.icon size={14} /> {tab.label}</button>
                            ))}
                        </div>
                    )}
                    {isPhysician && (
                        <button onClick={() => setShowCreate(!showCreate)} style={{
                            display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px',
                            borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000',
                            fontSize: '0.9rem', fontWeight: '600', cursor: 'pointer'
                        }}><Plus size={18} /> New Payment</button>
                    )}
                </div>
            </div>

            {error && (
                <div style={{ padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px', color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem' }}>
                    {error}<button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button>
                </div>
            )}

            {/* ===== Revenue KPIs (Physician only) ===== */}
            {isPhysician && summary && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '24px' }}>
                    {[
                        { label: 'Total Earned', value: formatCurrency(summary.total), icon: TrendingUp, color: '#22c55e' },
                        { label: 'This Month', value: formatCurrency(summary.thisMonth), icon: DollarSign, color: '#E0AA3E' },
                        { label: 'Pending', value: formatCurrency(summary.pending), icon: Wallet, color: '#f59e0b' },
                        { label: 'Refunded', value: formatCurrency(summary.refunded), icon: ArrowDownRight, color: '#a855f7' },
                    ].map((kpi, i) => (
                        <div key={i} style={{
                            padding: '16px', backgroundColor: 'var(--bg-surface)', borderRadius: '10px',
                            border: '1px solid var(--border)'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                                <kpi.icon size={16} color={kpi.color} />
                                <span style={{ fontSize: '0.72rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{kpi.label}</span>
                            </div>
                            <div style={{ fontSize: '1.3rem', fontWeight: '800', color: 'var(--text-primary)' }}>{kpi.value}</div>
                        </div>
                    ))}
                </div>
            )}

            {/* ===== Create Form ===== */}
            {isPhysician && showCreate && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '24px', marginBottom: '20px' }}>
                    <h3 style={{ margin: '0 0 12px', fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-primary)' }}>New Payment</h3>
                    {/* Quick Fee Chips (I1) */}
                    {feeTemplates.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '14px' }}>
                            <span style={{ fontSize: '0.72rem', fontWeight: '600', color: 'var(--text-dim)', alignSelf: 'center', marginRight: '4px' }}>Quick:</span>
                            {feeTemplates.map((t, i) => (
                                <button key={i} onClick={() => setForm(p => ({ ...p, amount: String(t.amount), description: t.description }))} style={{
                                    padding: '4px 10px', borderRadius: '16px', border: '1px solid var(--border)',
                                    background: form.description === t.description ? 'rgba(224,170,62,0.12)' : 'none',
                                    borderColor: form.description === t.description ? '#E0AA3E' : 'var(--border)',
                                    color: form.description === t.description ? '#E0AA3E' : 'var(--text-muted)',
                                    fontSize: '0.72rem', fontWeight: '600', cursor: 'pointer', whiteSpace: 'nowrap'
                                }}><Zap size={10} style={{ verticalAlign: 'middle', marginRight: '3px' }} />{t.label} · {t.amount}</button>
                            ))}
                        </div>
                    )}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Clinic *</label>
                            <select value={form.clinicId} onChange={e => setForm(p => ({ ...p, clinicId: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                <option value="">Select</option>
                                {clinics.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Patient *</label>
                            <select value={form.patientUserId || form.clinicPatientId || ''} onChange={e => {
                                const val = e.target.value;
                                const p = patients.find(pt => pt.id === val);
                                if (p?.source === 'file' && !p.linkedUserId) {
                                    setForm(f => ({ ...f, patientUserId: '', clinicPatientId: p.clinicPatientId }));
                                } else {
                                    setForm(f => ({ ...f, patientUserId: val, clinicPatientId: '' }));
                                }
                            }} style={{ ...inputStyle, appearance: 'auto' }}>
                                <option value="">Select</option>
                                {patients.map(p => <option key={p.id} value={p.id}>{p.name}{p.source === 'file' && !p.linkedUserId ? ' (file)' : ''}</option>)}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Amount (EGP) *</label>
                            <input type="number" value={form.amount} onChange={e => setForm(p => ({ ...p, amount: e.target.value }))} style={inputStyle} placeholder="500" />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Description</label>
                            <input value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} style={inputStyle} />
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                        <button onClick={() => setShowCreate(false)} style={{ padding: '10px 20px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                        <button onClick={handleCreate} style={{ padding: '10px 20px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}><Check size={16} /> Create</button>
                    </div>
                </div>
            )}

            {/* ===== Invoice Modal ===== */}
            {viewInvoice && (
                <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
                    <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '16px', padding: '32px', width: '500px', maxHeight: '80vh', overflow: 'auto', border: '1px solid var(--border)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px' }}>
                            <div>
                                <h2 style={{ fontSize: '1.2rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>Invoice</h2>
                                <span style={{ fontSize: '0.8rem', color: '#E0AA3E', fontWeight: '600' }}>{viewInvoice.invoiceNumber}</span>
                            </div>
                            <button onClick={() => setViewInvoice(null)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}><X size={20} /></button>
                        </div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
                            <div><strong>Clinic:</strong> {viewInvoice.payment?.clinic?.name}</div>
                            <div><strong>Physician:</strong> Dr. {viewInvoice.payment?.physician?.user?.displayName}</div>
                            <div><strong>Patient:</strong> {viewInvoice.patient?.displayName}</div>
                            <div><strong>Issued:</strong> {new Date(viewInvoice.issuedAt).toLocaleDateString()}</div>
                        </div>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', marginBottom: '16px' }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                                    <th style={{ textAlign: 'left', padding: '8px', color: 'var(--text-muted)' }}>Description</th>
                                    <th style={{ textAlign: 'right', padding: '8px', color: 'var(--text-muted)' }}>Qty</th>
                                    <th style={{ textAlign: 'right', padding: '8px', color: 'var(--text-muted)' }}>Price</th>
                                    <th style={{ textAlign: 'right', padding: '8px', color: 'var(--text-muted)' }}>Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {(viewInvoice.lineItems || []).map((li, i) => (
                                    <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                                        <td style={{ padding: '8px', color: 'var(--text-primary)' }}>{li.description}</td>
                                        <td style={{ padding: '8px', textAlign: 'right', color: 'var(--text-primary)' }}>{li.quantity}</td>
                                        <td style={{ padding: '8px', textAlign: 'right', color: 'var(--text-primary)' }}>{formatCurrency(li.unitPrice)}</td>
                                        <td style={{ padding: '8px', textAlign: 'right', color: 'var(--text-primary)' }}>{formatCurrency(li.total)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <div style={{ textAlign: 'right', fontSize: '0.9rem' }}>
                            <div style={{ color: 'var(--text-muted)', marginBottom: '4px' }}>Subtotal: {formatCurrency(viewInvoice.subtotal)}</div>
                            <div style={{ color: 'var(--text-muted)', marginBottom: '4px' }}>Tax: {formatCurrency(viewInvoice.tax)}</div>
                            <div style={{ fontSize: '1.1rem', fontWeight: '800', color: '#E0AA3E' }}>Total: {formatCurrency(viewInvoice.total)}</div>
                        </div>
                        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '16px' }}>
                            <button onClick={() => window.print()} style={{ padding: '8px 20px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}><Printer size={14} /> Print Invoice</button>
                            <button onClick={() => setViewInvoice(null)} style={{ padding: '8px 20px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer' }}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            {/* ===== Receipt Modal ===== */}
            {viewReceipt && (
                <div id="receipt-print-overlay" style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
                    <div id="receipt-print" style={{ backgroundColor: '#fff', borderRadius: '16px', padding: '32px', width: '420px', maxHeight: '80vh', overflow: 'auto', color: '#1a1a1a' }}>
                        <div style={{ textAlign: 'center', marginBottom: '20px', borderBottom: '2px solid #E0AA3E', paddingBottom: '16px' }}>
                            <div style={{ fontSize: '1.3rem', fontWeight: '800', color: '#E0AA3E' }}>TEBRAZI</div>
                            <div style={{ fontSize: '0.7rem', color: '#888', marginTop: '2px' }}>E-Receipt / إيصال إلكتروني</div>
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#555', marginBottom: '16px' }}>
                            <div><strong>Receipt #:</strong> {viewReceipt.receiptNumber}</div>
                            <div><strong>Date:</strong> {new Date(viewReceipt.date).toLocaleDateString('en-US', { dateStyle: 'long' })}</div>
                            <div style={{ marginTop: '8px' }}><strong>Clinic:</strong> {viewReceipt.clinic?.name}</div>
                            {viewReceipt.clinic?.address && <div><strong>Address:</strong> {viewReceipt.clinic.address}</div>}
                            {viewReceipt.clinic?.phone && <div><strong>Phone:</strong> {viewReceipt.clinic.phone}</div>}
                            <div><strong>Physician:</strong> Dr. {viewReceipt.physician?.name} ({viewReceipt.physician?.specialty})</div>
                            {viewReceipt.physician?.licenseNumber && <div><strong>License #:</strong> {viewReceipt.physician.licenseNumber}</div>}
                            <div style={{ marginTop: '8px' }}><strong>Patient:</strong> {viewReceipt.patient?.name}</div>
                        </div>
                        <div style={{ borderTop: '1px dashed #ddd', borderBottom: '1px dashed #ddd', padding: '12px 0', marginBottom: '16px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '4px' }}>
                                <span>{viewReceipt.description}</span>
                                <span style={{ fontWeight: '700' }}>{formatCurrency(viewReceipt.amount, viewReceipt.currency)}</span>
                            </div>
                            <div style={{ fontSize: '0.75rem', color: '#888' }}>Payment Method: 💵 Cash</div>
                        </div>
                        <div style={{ textAlign: 'center', fontSize: '1.2rem', fontWeight: '800', color: '#E0AA3E', marginBottom: '10px' }}>
                            Total: {formatCurrency(viewReceipt.amount, viewReceipt.currency)}
                        </div>
                        <div style={{ textAlign: 'center', fontSize: '0.68rem', color: '#aaa', borderTop: '1px dashed #ddd', paddingTop: '10px', marginBottom: '16px' }}>
                            Thank you for your visit · شكراً لزيارتكم
                        </div>
                        <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                            <button onClick={() => window.print()} style={{ padding: '8px 20px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}><Printer size={14} /> Print</button>
                            <button onClick={() => setViewReceipt(null)} style={{ padding: '8px 20px', borderRadius: '8px', border: '1px solid #ccc', background: '#f5f5f5', color: '#333', fontWeight: '600', cursor: 'pointer' }}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            {/* ===== Revenue Tab (I5) ===== */}
            {isPhysician && activeTab === 'revenue' ? (
                <RevenueChart />
            ) : (
                <>
                {/* ===== Filters Bar ===== */}
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap' }}>
                    <div style={{ position: 'relative', flex: 1, minWidth: 180 }}>
                        <input value={filterSearch} onChange={e => setFilterSearch(e.target.value)} placeholder="Search patient or description..." style={{ ...inputStyle, paddingLeft: '12px', fontSize: '0.82rem' }} />
                    </div>
                    <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{ ...inputStyle, width: 'auto', fontSize: '0.82rem' }}>
                        <option value="">All Status</option>
                        <option value="PENDING">⏳ Pending</option>
                        <option value="HAS_BALANCE">💰 Has Balance</option>
                        <option value="COMPLETED">✅ Completed</option>
                        <option value="REFUNDED">↩️ Refunded</option>
                        <option value="FAILED">❌ Failed</option>
                    </select>
                    <select value={filterMethod} onChange={e => setFilterMethod(e.target.value)} style={{ ...inputStyle, width: 'auto', fontSize: '0.82rem' }}>
                        <option value="">All Methods</option>
                        <option value="CASH">💵 Cash</option>
                        <option value="CARD">💳 Card</option>
                        <option value="MOBILE_WALLET">📱 Mobile Wallet</option>
                        <option value="BANK_TRANSFER">🏦 Bank Transfer</option>
                    </select>
                    {(filterMethod || filterStatus || filterSearch) && (
                        <button onClick={() => { setFilterMethod(''); setFilterStatus(''); setFilterSearch(''); }} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>Clear</button>
                    )}
                </div>
                {/* ===== Batch Actions ===== */}
                {isPhysician && selectedIds.size > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 16px', backgroundColor: 'rgba(224,170,62,0.06)', borderRadius: '8px', border: '1px solid rgba(224,170,62,0.2)', marginBottom: '12px' }}>
                        <CheckSquare size={16} color="#E0AA3E" />
                        <span style={{ fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-primary)' }}>{selectedIds.size} selected</span>
                        <button onClick={() => handleBatchPay('CASH')} style={{
                            padding: '5px 14px', borderRadius: '6px', border: 'none',
                            background: '#22c55e', color: '#fff', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', gap: '4px'
                        }}>💵 Collect All Cash</button>
                        <button onClick={() => setSelectedIds(new Set())} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}><X size={14} /></button>
                    </div>
                )}

                {/* ===== Payments List ===== */}
                {(() => {
                    const filtered = payments.filter(p => {
                        if (filterStatus === 'HAS_BALANCE') {
                            if (p.status !== 'PENDING') return false;
                            const paid = p.amountPaid || 0;
                            if (paid <= 0) return false; // Only show partial-paid ones
                        } else if (filterStatus && p.status !== filterStatus) return false;
                        if (filterMethod && p.method !== filterMethod) return false;
                        if (filterSearch) {
                            const q = filterSearch.toLowerCase();
                            if (!(p.patientName || '').toLowerCase().includes(q) && !(p.description || '').toLowerCase().includes(q)) return false;
                        }
                        return true;
                    });

                    if (filtered.length === 0) return (
                        <div style={{ textAlign: 'center', padding: '3rem 2rem', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
                            <CreditCard size={40} color="var(--text-dim)" style={{ marginBottom: '12px' }} />
                            <h3 style={{ color: 'var(--text-primary)', margin: '0 0 6px', fontSize: '1rem' }}>
                                {payments.length === 0 ? 'No payments yet' : 'No matching payments'}
                            </h3>
                            <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.85rem' }}>
                                {payments.length === 0
                                    ? (isPhysician ? 'Create a payment for a consultation' : 'Payment records will appear here')
                                    : `${payments.length} payment${payments.length > 1 ? 's' : ''} hidden by filters`}
                            </p>
                        </div>
                    );

                    return (<>
                    {(filterMethod || filterStatus || filterSearch) && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                            Showing {filtered.length} of {payments.length} payment{payments.length > 1 ? 's' : ''}
                        </div>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {filtered.map(p => {
                        const sc = STATUS_COLORS[p.status] || STATUS_COLORS.PENDING;
                        return (
                            <div key={p.id} style={{
                                display: 'flex', alignItems: 'center', gap: '14px', padding: '14px 16px',
                                backgroundColor: selectedIds.has(p.id) ? 'rgba(224,170,62,0.04)' : 'var(--bg-surface)', borderRadius: '10px',
                                border: selectedIds.has(p.id) ? '1px solid rgba(224,170,62,0.3)' : '1px solid var(--border)'
                            }}>
                                {/* Batch checkbox */}
                                {isPhysician && p.status === 'PENDING' && (
                                    <button onClick={() => toggleSelect(p.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px', color: selectedIds.has(p.id) ? '#E0AA3E' : 'var(--text-dim)' }}>
                                        {selectedIds.has(p.id) ? <CheckSquare size={16} /> : <Square size={16} />}
                                    </button>
                                )}
                                <div style={{
                                    width: '42px', height: '42px', borderRadius: '12px',
                                    background: `linear-gradient(135deg, ${sc.text}18, ${sc.text}06)`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                }}>
                                    <CreditCard size={20} color={sc.text} />
                                </div>
                                <div style={{ flex: 1 }}>
                                    <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                        {formatCurrency(p.amount, p.currency)}
                                        {(() => {
                                            const paid = p.amountPaid || 0;
                                            const remaining = p.amount - paid;
                                            if (paid > 0 && remaining > 0) {
                                                return <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#f59e0b', marginLeft: 6 }}>Paid {formatCurrency(paid, p.currency)} · Owes {formatCurrency(remaining, p.currency)}</span>;
                                            }
                                            return null;
                                        })()}
                                        <span style={{ fontWeight: '400', color: 'var(--text-muted)', marginLeft: '8px' }}>— {p.description}</span>
                                    </div>
                                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                        {isPhysician ? <><User size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />{p.patientName || 'Patient'}</> : <>Dr. {p.physician?.user?.displayName}</>}
                                        <span style={{ margin: '0 6px', color: 'var(--text-dim)' }}>·</span>
                                        <Building2 size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />{p.clinic?.name}
                                        <span style={{ margin: '0 6px', color: 'var(--text-dim)' }}>·</span>
                                        {p.method && <>{METHOD_SHORT[p.method] || p.method} · </>}
                                        {new Date(p.createdAt).toLocaleDateString()}
                                    </div>
                                </div>
                                {(() => {
                                    const paid = p.amountPaid || 0;
                                    const hasPartial = paid > 0 && paid < p.amount && p.status === 'PENDING';
                                    if (hasPartial) {
                                        return <span style={{ padding: '3px 10px', borderRadius: '12px', fontSize: '0.7rem', fontWeight: '700', backgroundColor: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.25)', color: '#f59e0b' }}>PARTIAL</span>;
                                    }
                                    return <span style={{ padding: '3px 10px', borderRadius: '12px', fontSize: '0.7rem', fontWeight: '700', backgroundColor: sc.bg, border: `1px solid ${sc.border}`, color: sc.text }}>{p.status}</span>;
                                })()}

                                {/* Pay button — Cash only (Phase 1) */}
                                {isPhysician && p.status === 'PENDING' && (
                                    <button onClick={() => handlePay(p.id, 'CASH')} style={{
                                        padding: '5px 12px', borderRadius: '6px', border: 'none',
                                        background: '#22c55e', color: '#fff', fontSize: '0.72rem',
                                        fontWeight: '600', cursor: 'pointer', whiteSpace: 'nowrap',
                                        display: 'flex', alignItems: 'center', gap: '4px'
                                    }}>💵 Collect Cash</button>
                                )}

                                {/* Invoice button */}
                                {p.status === 'COMPLETED' && p.invoice && (
                                    <button onClick={() => handleViewInvoice(p.id)} title="View Invoice" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#E0AA3E', padding: '4px' }}><Receipt size={18} /></button>
                                )}

                                {/* Receipt button (I2) */}
                                {p.status === 'COMPLETED' && (
                                    <button onClick={() => handleViewReceipt(p.id)} title="Print Receipt" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#3b82f6', padding: '4px' }}><Printer size={16} /></button>
                                )}

                                {/* Refund */}
                                {isPhysician && p.status === 'COMPLETED' && (
                                    <button onClick={() => handleRefund(p.id)} title="Refund" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', padding: '4px' }}><RefreshCw size={16} /></button>
                                )}
                            </div>
                        );
                    })}
                </div>
                </>);
                })()}
                </>
            )}
            <ConfirmModal
                isOpen={!!refundTarget}
                title="Refund This Payment?"
                message="This will mark the payment as refunded. The patient will be notified. This action cannot be undone."
                confirmLabel="Refund"
                confirmColor="#a855f7"
                onConfirm={confirmRefund}
                onCancel={() => setRefundTarget(null)}
            />
        </div>
    );
};

export default PaymentsPage;
