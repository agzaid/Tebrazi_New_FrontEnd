import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, DollarSign, Plus, CreditCard, Banknote, Receipt, Download, Loader2, X, Check, RefreshCw, Smartphone } from 'lucide-react';
import api from '../services/api';
import { useClinic } from '../contexts/ClinicContext';
import LoadingSpinner from '../components/LoadingSpinner';

const PatientBillingPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { activeClinic } = useClinic();
  
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [patientName, setPatientName] = useState('Patient');
  const [feeTemplates, setFeeTemplates] = useState([]);
  
  const [showNewCharge, setShowNewCharge] = useState(false);
  const [newCharge, setNewCharge] = useState({ description: '', amount: '', method: 'CASH' });
  const [submitting, setSubmitting] = useState(false);
  
  const [showCollect, setShowCollect] = useState({ open: false, payment: null });
  const [collectMethod, setCollectMethod] = useState('CASH');
  const [collectAmount, setCollectAmount] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      if (!activeClinic) return;
      try {
        setLoading(true);
        // Fetch payments for this patient
        const paymentsRes = await api.get(`/payments?patientUserId=${id}`);
        const fetchedPayments = paymentsRes.data.data || paymentsRes.data || [];
        setPayments(fetchedPayments);
        
        if (fetchedPayments.length > 0) {
          const firstPayment = fetchedPayments[0];
          if (firstPayment.Patient?.name) {
            setPatientName(firstPayment.Patient.name);
          } else if (firstPayment.PatientUser?.name) {
            setPatientName(firstPayment.PatientUser.name);
          }
        }
        
        // Fetch fee templates
        try {
          const templatesRes = await api.get('/payments/fee-templates');
          setFeeTemplates(templatesRes.data.data || templatesRes.data || []);
        } catch (err) {
          console.error("Could not fetch fee templates", err);
          // Optional: fallback templates
        }
      } catch (err) {
        console.error("Error fetching billing data:", err);
      } finally {
        setLoading(false);
      }
    };
    
    fetchData();
  }, [id, activeClinic]);

  const outstandingBalance = payments
    .filter(p => p.status === 'PENDING')
    .reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);
    
  const totalPaid = payments
    .filter(p => p.status === 'COMPLETED')
    .reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const getStatusStyle = (status) => {
    switch(status) {
      case 'COMPLETED': return { color: '#22c55e', bg: 'rgba(34, 197, 94, 0.15)' };
      case 'PENDING': return { color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.15)' };
      case 'FAILED': return { color: '#ef4444', bg: 'rgba(239, 68, 68, 0.15)' };
      case 'PROCESSING': return { color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.15)' };
      case 'REFUNDED': return { color: 'var(--text-muted)', bg: 'rgba(255, 255, 255, 0.1)' };
      default: return { color: 'var(--text-primary)', bg: 'rgba(255, 255, 255, 0.1)' };
    }
  };

  const getMethodIcon = (method) => {
    switch (method) {
      case 'CASH': return <Banknote size={18} />;
      case 'CARD': return <CreditCard size={18} />;
      case 'BANK_TRANSFER': return <RefreshCw size={18} />;
      case 'MOBILE_WALLET': return <Smartphone size={18} />;
      default: return <DollarSign size={18} />;
    }
  };

  const handleCreateCharge = async (e) => {
    e.preventDefault();
    if (!newCharge.amount || !newCharge.description) return;
    
    setSubmitting(true);
    try {
      const res = await api.post('/payments', {
        clinicId: activeClinic?.id,
        patientUserId: id,
        amount: parseFloat(newCharge.amount),
        description: newCharge.description,
        method: newCharge.method,
        currency: 'EGP'
      });
      
      const created = res.data.data || res.data;
      setPayments(prev => [created, ...prev]);
      setShowNewCharge(false);
      setNewCharge({ description: '', amount: '', method: 'CASH' });
    } catch (err) {
      console.error("Error creating charge:", err);
      alert("Failed to create charge.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCollect = async () => {
    if (!showCollect.payment) return;
    const payAmt = parseFloat(collectAmount);
    if (!payAmt || payAmt <= 0) { alert('Enter a valid amount'); return; }
    setSubmitting(true);
    try {
      const res = await api.put(`/payments/${showCollect.payment.id}/pay`, {
        method: collectMethod,
        payAmount: payAmt
      });
      
      const updated = res.data.data || res.data;
      setPayments(prev => prev.map(p => p.id === updated.id ? updated : p));
      setShowCollect({ open: false, payment: null });
      setCollectAmount('');
    } catch (err) {
      console.error("Error collecting payment:", err);
      alert("Failed to collect payment.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewInvoice = (payment) => {
    if (payment.invoiceUrl) {
      window.open(payment.invoiceUrl, '_blank');
    } else {
      alert("Invoice not available yet.");
    }
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  const methodLabels = {
    'CASH': 'Cash',
    'CARD': 'Card',
    'BANK_TRANSFER': 'Bank Transfer',
    'MOBILE_WALLET': 'Mobile Wallet'
  };

  return (
    <div style={{ padding: '24px', maxWidth: '900px', margin: '0 auto', color: 'var(--text-primary)' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: '24px', gap: '16px' }}>
        <button 
          onClick={() => navigate(-1)}
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '15px'
          }}
        >
          <ArrowLeft size={18} /> Back
        </button>
        <h1 style={{ fontSize: '24px', fontWeight: '600', margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '10px' }}>
          💰 Billing — <span style={{ color: '#E0AA3E' }}>{patientName}</span>
        </h1>
      </div>

      {/* Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '32px' }}>
        <div style={{ 
          background: 'linear-gradient(145deg, rgba(245, 158, 11, 0.1) 0%, var(--bg-surface) 100%)',
          borderRadius: '14px', border: '1px solid var(--border)', padding: '24px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
        }}>
          <div style={{ color: 'var(--text-muted)', fontSize: '14px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            Outstanding Balance
          </div>
          <div style={{ fontSize: '32px', fontWeight: '700', color: '#f59e0b' }}>
            EGP {outstandingBalance.toLocaleString()}
          </div>
        </div>

        <div style={{ 
          background: 'linear-gradient(145deg, rgba(34, 197, 94, 0.1) 0%, var(--bg-surface) 100%)',
          borderRadius: '14px', border: '1px solid var(--border)', padding: '24px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
        }}>
          <div style={{ color: 'var(--text-muted)', fontSize: '14px', marginBottom: '8px' }}>
            Total Paid
          </div>
          <div style={{ fontSize: '32px', fontWeight: '700', color: '#22c55e' }}>
            EGP {totalPaid.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '20px' }}>
        <button 
          onClick={() => setShowNewCharge(true)}
          style={{
            background: '#E0AA3E',
            color: '#000',
            border: 'none',
            borderRadius: '8px',
            padding: '10px 16px',
            fontSize: '15px',
            fontWeight: '600',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 2px 8px rgba(224, 170, 62, 0.4)',
            transition: 'all 0.2s'
          }}
        >
          <Plus size={18} /> New Charge
        </button>
      </div>

      {/* Payment History */}
      <div style={{ 
        background: 'var(--bg-surface)', 
        borderRadius: '14px', 
        border: '1px solid var(--border)',
        overflow: 'hidden'
      }}>
        {payments.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <Receipt size={40} style={{ margin: '0 auto 16px', opacity: 0.5 }} />
            <p>No billing records yet</p>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-page)' }}>
                <th style={{ padding: '16px 20px', fontWeight: '500', color: 'var(--text-muted)', fontSize: '14px' }}>Date</th>
                <th style={{ padding: '16px 20px', fontWeight: '500', color: 'var(--text-muted)', fontSize: '14px' }}>Description</th>
                <th style={{ padding: '16px 20px', fontWeight: '500', color: 'var(--text-muted)', fontSize: '14px' }}>Amount</th>
                <th style={{ padding: '16px 20px', fontWeight: '500', color: 'var(--text-muted)', fontSize: '14px' }}>Paid</th>
                <th style={{ padding: '16px 20px', fontWeight: '500', color: 'var(--text-muted)', fontSize: '14px' }}>Status</th>
                <th style={{ padding: '16px 20px', fontWeight: '500', color: 'var(--text-muted)', fontSize: '14px', textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {payments.map(payment => {
                const statusStyle = getStatusStyle(payment.status);
                return (
                  <tr key={payment.id} style={{ borderBottom: '1px solid var(--border)', transition: 'background 0.2s' }}>
                    <td style={{ padding: '16px 20px', fontSize: '15px', whiteSpace: 'nowrap' }}>{formatDate(payment.createdAt)}</td>
                    <td style={{ padding: '16px 20px', fontSize: '15px', color: 'var(--text-primary)' }}>{payment.description}</td>
                    <td style={{ padding: '16px 20px', fontSize: '15px', fontWeight: '600', whiteSpace: 'nowrap' }}>
                      {payment.currency || 'EGP'} {payment.amount}
                    </td>
                    <td style={{ padding: '16px 20px', fontSize: '14px', whiteSpace: 'nowrap' }}>
                      {(() => {
                        const paid = payment.amountPaid || 0;
                        const total = payment.amount || 0;
                        const remaining = total - paid;
                        const pct = total > 0 ? Math.round((paid / total) * 100) : 0;
                        if (payment.status === 'COMPLETED') return <span style={{ color: '#22c55e', fontWeight: 600 }}>{payment.currency || 'EGP'} {total} ✓</span>;
                        if (paid === 0) return <span style={{ color: 'var(--text-dim)' }}>—</span>;
                        return (
                          <div>
                            <div style={{ fontWeight: 600, color: '#f59e0b' }}>{payment.currency || 'EGP'} {paid} <span style={{ fontWeight: 400, fontSize: '0.75rem', color: 'var(--text-dim)' }}>/ {total}</span></div>
                            <div style={{ marginTop: 4, height: 4, borderRadius: 2, background: 'var(--border)', width: 80 }}>
                              <div style={{ height: '100%', borderRadius: 2, background: pct >= 100 ? '#22c55e' : '#f59e0b', width: `${pct}%`, transition: 'width 300ms' }} />
                            </div>
                            <div style={{ fontSize: '0.68rem', color: '#ef4444', marginTop: 2 }}>Owes {payment.currency || 'EGP'} {remaining}</div>
                          </div>
                        );
                      })()}
                    </td>
                    <td style={{ padding: '16px 20px' }}>
                      {(() => {
                        const paid = payment.amountPaid || 0;
                        const hasPartial = paid > 0 && paid < payment.amount;
                        const st = hasPartial && payment.status === 'PENDING'
                          ? { bg: 'rgba(245,158,11,0.12)', color: '#f59e0b', label: 'partial' }
                          : { bg: statusStyle.bg, color: statusStyle.color, label: payment.status?.toLowerCase() || 'pending' };
                        return (
                          <span style={{
                            background: st.bg, color: st.color,
                            padding: '4px 10px', borderRadius: '20px',
                            fontSize: '12px', fontWeight: '600',
                            textTransform: 'capitalize', display: 'inline-block'
                          }}>{st.label}</span>
                        );
                      })()}
                    </td>
                    <td style={{ padding: '16px 20px', textAlign: 'right' }}>
                      {payment.status === 'PENDING' && (
                        <button 
                          onClick={() => {
                            setShowCollect({ open: true, payment });
                            setCollectMethod(payment.method || 'CASH');
                            setCollectAmount(String(payment.amount - (payment.amountPaid || 0)));
                          }}
                          style={{
                            background: 'rgba(34, 197, 94, 0.15)',
                            color: '#22c55e',
                            border: '1px solid rgba(34, 197, 94, 0.3)',
                            borderRadius: '6px',
                            padding: '6px 12px',
                            fontSize: '13px',
                            fontWeight: '600',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          <Check size={14} /> Collect
                        </button>
                      )}
                      {payment.status === 'COMPLETED' && (
                        <button 
                          onClick={() => handleViewInvoice(payment)}
                          style={{
                            background: 'transparent',
                            color: 'var(--text-muted)',
                            border: '1px solid var(--border)',
                            borderRadius: '6px',
                            padding: '6px 12px',
                            fontSize: '13px',
                            fontWeight: '500',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            transition: 'all 0.2s'
                          }}
                          onMouseOver={(e) => { e.currentTarget.style.color = '#E0AA3E'; e.currentTarget.style.borderColor = '#E0AA3E'; }}
                          onMouseOut={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.borderColor = 'var(--border)'; }}
                        >
                          <Receipt size={14} /> Invoice
                        </button>
                      )}
                      {payment.status === 'REFUNDED' && (
                        <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                          {formatDate(payment.updatedAt)}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* New Charge Modal */}
      {showNewCharge && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
          padding: '20px'
        }}>
          <div style={{
            background: 'var(--bg-surface)', width: '100%', maxWidth: '480px',
            borderRadius: '16px', border: '1px solid var(--border)',
            boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
            display: 'flex', flexDirection: 'column',
            maxHeight: '90vh', overflowY: 'auto'
          }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, background: 'var(--bg-surface)', zIndex: 1 }}>
              <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: 'var(--text-primary)' }}>New Charge</h2>
              <button onClick={() => setShowNewCharge(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            
            <div style={{ padding: '24px' }}>
              {feeTemplates.length > 0 && (
                <>
                  <div style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: '12px' }}>Quick Select</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '24px' }}>
                    {feeTemplates.map(t => (
                      <button
                        key={t.id}
                        onClick={() => setNewCharge(prev => ({ ...prev, description: t.name, amount: t.amount }))}
                        style={{
                          background: 'var(--bg-input)', border: '1px solid var(--border)',
                          borderRadius: '8px', padding: '12px', textAlign: 'left',
                          cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '4px',
                          transition: 'border-color 0.2s'
                        }}
                        onMouseOver={(e) => e.currentTarget.style.borderColor = '#E0AA3E'}
                        onMouseOut={(e) => e.currentTarget.style.borderColor = 'var(--border)'}
                      >
                        <span style={{ fontSize: '14px', color: 'var(--text-primary)', fontWeight: '500' }}>{t.name}</span>
                        <span style={{ fontSize: '13px', color: '#E0AA3E' }}>EGP {t.amount}</span>
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '20px 0' }}>
                    <div style={{ flex: 1, height: '1px', background: 'var(--border)' }}></div>
                    <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>or custom</span>
                    <div style={{ flex: 1, height: '1px', background: 'var(--border)' }}></div>
                  </div>
                </>
              )}

              <form onSubmit={handleCreateCharge}>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px' }}>Description</label>
                  <input 
                    type="text" 
                    value={newCharge.description}
                    onChange={(e) => setNewCharge({...newCharge, description: e.target.value})}
                    placeholder="e.g. Follow-up consultation"
                    required
                    style={{
                      width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border)',
                      borderRadius: '8px', padding: '12px', color: 'var(--text-primary)', fontSize: '15px'
                    }}
                  />
                </div>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px' }}>Amount (EGP)</label>
                    <input 
                      type="number" 
                      value={newCharge.amount}
                      onChange={(e) => setNewCharge({...newCharge, amount: e.target.value})}
                      placeholder="0.00"
                      required
                      min="0"
                      step="0.01"
                      style={{
                        width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border)',
                        borderRadius: '8px', padding: '12px', color: 'var(--text-primary)', fontSize: '15px'
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px' }}>Method</label>
                    <select 
                      value={newCharge.method}
                      onChange={(e) => setNewCharge({...newCharge, method: e.target.value})}
                      style={{
                        width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border)',
                        borderRadius: '8px', padding: '12px', color: 'var(--text-primary)', fontSize: '15px',
                        outline: 'none'
                      }}
                    >
                      <option value="CASH">Cash</option>
                      <option value="CARD">Card</option>
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                      <option value="MOBILE_WALLET">Mobile Wallet</option>
                    </select>
                  </div>
                </div>

                <button 
                  type="submit"
                  disabled={submitting}
                  style={{
                    width: '100%', background: '#E0AA3E', color: '#000',
                    border: 'none', borderRadius: '8px', padding: '14px',
                    fontSize: '15px', fontWeight: '600', cursor: submitting ? 'not-allowed' : 'pointer',
                    display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px',
                    opacity: submitting ? 0.7 : 1
                  }}
                >
                  {submitting ? <Loader2 size={18} className="spin" /> : <Plus size={18} />}
                  Create Charge
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Collect Payment Modal */}
      {showCollect.open && showCollect.payment && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px'
        }}>
          <div style={{
            background: 'var(--bg-surface)', width: '100%', maxWidth: '400px',
            borderRadius: '16px', border: '1px solid var(--border)',
            boxShadow: '0 20px 40px rgba(0,0,0,0.4)', padding: '24px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
              <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: 'var(--text-primary)' }}>Collect Payment</h2>
              <button onClick={() => setShowCollect({ open: false, payment: null })} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            {(() => {
              const p = showCollect.payment;
              const paid = p.amountPaid || 0;
              const remaining = p.amount - paid;
              const pct = p.amount > 0 ? Math.round((paid / p.amount) * 100) : 0;
              return (
                <div style={{ background: 'var(--bg-page)', borderRadius: '12px', padding: '20px', marginBottom: '24px', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: '8px', textAlign: 'center' }}>{p.description}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <div><div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>Total</div><div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)' }}>{p.currency || 'EGP'} {p.amount}</div></div>
                    <div style={{ textAlign: 'center' }}><div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>Paid</div><div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#22c55e' }}>{p.currency || 'EGP'} {paid}</div></div>
                    <div style={{ textAlign: 'right' }}><div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>Remaining</div><div style={{ fontSize: '1.2rem', fontWeight: 700, color: remaining > 0 ? '#ef4444' : '#22c55e' }}>{p.currency || 'EGP'} {remaining}</div></div>
                  </div>
                  <div style={{ height: 6, borderRadius: 3, background: 'var(--border)' }}>
                    <div style={{ height: '100%', borderRadius: 3, background: pct >= 100 ? '#22c55e' : 'linear-gradient(90deg, #22c55e, #f59e0b)', width: `${pct}%`, transition: 'width 300ms' }} />
                  </div>
                </div>
              );
            })()}

            {/* Amount to collect */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px' }}>Amount to Collect (EGP)</label>
              <input
                type="number"
                value={collectAmount}
                onChange={e => setCollectAmount(e.target.value)}
                min="1"
                max={showCollect.payment.amount - (showCollect.payment.amountPaid || 0)}
                step="0.01"
                style={{
                  width: '100%', padding: '12px 14px', borderRadius: '8px',
                  border: '1px solid var(--border)', background: 'var(--bg-input)',
                  color: 'var(--text-primary)', fontSize: '1.1rem', fontWeight: 600,
                  outline: 'none', boxSizing: 'border-box'
                }}
              />
              {(() => {
                const remaining = showCollect.payment.amount - (showCollect.payment.amountPaid || 0);
                const amt = parseFloat(collectAmount) || 0;
                if (amt > 0 && amt < remaining) {
                  return <div style={{ fontSize: '0.75rem', color: '#f59e0b', marginTop: 6 }}>Partial payment — {showCollect.payment.currency || 'EGP'} {(remaining - amt).toFixed(0)} will remain outstanding</div>;
                }
                return null;
              })()}
            </div>

            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-muted)', marginBottom: '12px' }}>Payment Method</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                {Object.entries(methodLabels).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setCollectMethod(key)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px',
                      background: collectMethod === key ? 'rgba(224, 170, 62, 0.1)' : 'var(--bg-input)',
                      border: `1px solid ${collectMethod === key ? '#E0AA3E' : 'var(--border)'}`,
                      borderRadius: '8px', padding: '10px 12px',
                      color: collectMethod === key ? '#E0AA3E' : 'var(--text-primary)',
                      cursor: 'pointer', transition: 'all 0.2s', width: '100%',
                      textAlign: 'left', fontSize: '0.82rem'
                    }}
                  >
                    {getMethodIcon(key)}
                    <span style={{ fontWeight: collectMethod === key ? '600' : '400' }}>{label}</span>
                    {collectMethod === key && <Check size={14} style={{ marginLeft: 'auto' }} />}
                  </button>
                ))}
              </div>
            </div>

            <button 
              onClick={handleCollect}
              disabled={submitting}
              style={{
                width: '100%', background: '#22c55e', color: '#fff',
                border: 'none', borderRadius: '8px', padding: '14px',
                fontSize: '15px', fontWeight: '600', cursor: submitting ? 'not-allowed' : 'pointer',
                display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px',
                opacity: submitting ? 0.8 : 1,
                boxShadow: '0 4px 12px rgba(34, 197, 94, 0.2)'
              }}
            >
              {submitting ? <Loader2 size={18} className="spin" /> : <Check size={18} />}
              Collect {showCollect.payment.currency || 'EGP'} {collectAmount || 0}
            </button>
            <p style={{ textAlign: 'center', fontSize: '12px', color: 'var(--text-dim)', marginTop: '16px', marginBottom: 0 }}>
              {parseFloat(collectAmount) >= (showCollect.payment.amount - (showCollect.payment.amountPaid || 0))
                ? 'Full payment — invoice will be auto-generated'
                : 'Partial payment — remaining balance will stay pending'}
            </p>
          </div>
        </div>
      )}

      {/* Global styles for animation */}
      <style>
        {`
          @keyframes spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
          .spin {
            animation: spin 1s linear infinite;
          }
        `}
      </style>
    </div>
  );
};

export default PatientBillingPage;
