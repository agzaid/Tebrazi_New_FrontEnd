import React, { useState, useEffect, useCallback } from 'react';
import { Package, Plus, Search, AlertTriangle, TrendingDown, Clock, ChevronDown, X, ArrowUpCircle, ArrowDownCircle, RefreshCw, History, Trash2, Edit3, Check, Filter } from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';

const CATEGORIES = ['MEDICATION','CONSUMABLE','EQUIPMENT','LAB_SUPPLY','OTHER'];
const CAT_COLORS = { MEDICATION:'#a855f7', CONSUMABLE:'#3b82f6', EQUIPMENT:'#f59e0b', LAB_SUPPLY:'#14b8a6', OTHER:'#6b7280' };
const CAT_LABELS = { MEDICATION:'Medication', CONSUMABLE:'Consumable', EQUIPMENT:'Equipment', LAB_SUPPLY:'Lab Supply', OTHER:'Other' };
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) : '—';
const fmtCurrency = v => v != null ? `${v.toFixed(2)} EGP` : '—';

const KPI = ({icon:Icon,label,value,sub,color,onClick}) => (
  <div onClick={onClick} style={{flex:1,minWidth:140,padding:'16px 18px',borderRadius:12,background:'var(--bg-surface)',border:'1px solid var(--border)',cursor:onClick?'pointer':'default'}}>
    <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:6}}><Icon size={16} color={color}/><span style={{fontSize:'0.72rem',color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:'0.5px',fontWeight:600}}>{label}</span></div>
    <div style={{fontSize:'1.5rem',fontWeight:700,color:'var(--text-primary)'}}>{value}</div>
    {sub && <div style={{fontSize:'0.72rem',color:'var(--text-dim)',marginTop:2}}>{sub}</div>}
  </div>
);

const InventoryPage = () => {
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [stockFilter, setStockFilter] = useState('');
  const [clinics, setClinics] = useState([]);
  const [selectedClinic, setSelectedClinic] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [showStockModal, setShowStockModal] = useState(null);
  const [showHistory, setShowHistory] = useState(null);
  const [historyData, setHistoryData] = useState([]);
  const [editItem, setEditItem] = useState(null);
  const [saving, setSaving] = useState(false);
  const [newItem, setNewItem] = useState({name:'',category:'MEDICATION',unit:'tablet',unitCost:'',sellingPrice:'',currentStock:'0',reorderLevel:'10',expiryDate:'',supplier:'',notes:''});
  const [stockOp, setStockOp] = useState({type:'stock-in',quantity:'',notes:'',batchNumber:''});

  const fetchData = useCallback(async () => {
    try {
      const q = selectedClinic ? `?clinicId=${selectedClinic}` : '';
      const [itemsRes, summaryRes] = await Promise.all([
        api.get(`/inventory${q}`), api.get(`/inventory/summary${q}`)
      ]);
      setItems(itemsRes.data); setSummary(summaryRes.data);
    } catch(e) { setError(e.response?.data?.error || 'Failed to load'); }
    finally { setLoading(false); }
  }, [selectedClinic]);

  useEffect(() => { api.get('/clinics').then(r => { setClinics(r.data); if(r.data.length) setSelectedClinic(r.data[0].id); }).catch(()=>{}); }, []);
  useEffect(() => { if(selectedClinic) fetchData(); }, [selectedClinic, fetchData]);

  const handleCreate = async () => {
    if(!newItem.name.trim()) return;
    setSaving(true);
    try {
      await api.post('/inventory', {...newItem, clinicId: selectedClinic, currentStock: parseInt(newItem.currentStock)||0, reorderLevel: parseInt(newItem.reorderLevel)||10});
      setShowCreate(false); setNewItem({name:'',category:'MEDICATION',unit:'tablet',unitCost:'',sellingPrice:'',currentStock:'0',reorderLevel:'10',expiryDate:'',supplier:'',notes:''});
      fetchData();
    } catch(e) { setError(e.response?.data?.error||'Failed'); }
    finally { setSaving(false); }
  };

  const handleStockOp = async () => {
    if(!stockOp.quantity || parseInt(stockOp.quantity)<=0) return;
    setSaving(true);
    try {
      if(stockOp.type==='adjust') await api.post(`/inventory/${showStockModal.id}/adjust`,{newStock:parseInt(stockOp.quantity),notes:stockOp.notes});
      else await api.post(`/inventory/${showStockModal.id}/${stockOp.type}`,{quantity:parseInt(stockOp.quantity),notes:stockOp.notes,batchNumber:stockOp.batchNumber});
      setShowStockModal(null); setStockOp({type:'stock-in',quantity:'',notes:'',batchNumber:''}); fetchData();
    } catch(e) { setError(e.response?.data?.error||'Failed'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    if(!confirm('Deactivate this item?')) return;
    try { await api.delete(`/inventory/${id}`); fetchData(); } catch {}
  };

  const handleUpdate = async () => {
    setSaving(true);
    try { await api.put(`/inventory/${editItem.id}`, editItem); setEditItem(null); fetchData(); } catch(e) { setError(e.response?.data?.error||'Failed'); }
    finally { setSaving(false); }
  };

  const loadHistory = async (item) => {
    setShowHistory(item);
    try { const r = await api.get(`/inventory/${item.id}/history`); setHistoryData(r.data.transactions||[]); } catch { setHistoryData([]); }
  };

  const filtered = items.filter(i => {
    if(catFilter && i.category!==catFilter) return false;
    if(stockFilter==='low' && !(i.currentStock>0 && i.currentStock<=i.reorderLevel)) return false;
    if(stockFilter==='out' && i.currentStock>0) return false;
    if(stockFilter==='expiring' && !(i.expiryDate && new Date(i.expiryDate) < new Date(Date.now()+30*86400000))) return false;
    if(search && !i.name.toLowerCase().includes(search.toLowerCase()) && !(i.sku||'').toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  if(loading) return <div style={{display:'flex',justifyContent:'center',padding:'4rem'}}><LoadingSpinner/></div>;

  const S = {
    page:{maxWidth:1200,margin:'0 auto',padding:24},
    card:{background:'var(--bg-surface)',borderRadius:12,border:'1px solid var(--border)',padding:20,marginBottom:16},
    input:{width:'100%',padding:'9px 12px',borderRadius:8,border:'1px solid var(--border)',background:'var(--bg-input)',color:'var(--text-primary)',fontSize:'0.85rem',boxSizing:'border-box'},
    btn:(bg='#E0AA3E',c='#000')=>({padding:'9px 18px',borderRadius:9,border:'none',background:bg,color:c,fontWeight:600,fontSize:'0.85rem',cursor:'pointer'}),
    overlay:{position:'fixed',inset:0,background:'rgba(0,0,0,0.5)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:1000},
    modal:{background:'var(--bg-surface)',borderRadius:16,border:'1px solid var(--border)',padding:28,width:'90%',maxWidth:500,maxHeight:'80vh',overflow:'auto'},
    th:{padding:'10px 14px',textAlign:'left',fontSize:'0.72rem',fontWeight:700,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:'0.5px',borderBottom:'1px solid var(--border)'},
    td:{padding:'10px 14px',fontSize:'0.85rem',color:'var(--text-primary)',borderBottom:'1px solid var(--border-light, rgba(255,255,255,0.04))'},
  };

  return (
    <div style={S.page}>
      {error && <div style={{padding:12,borderRadius:10,background:'rgba(239,68,68,0.1)',color:'#ef4444',marginBottom:16,fontSize:'0.85rem'}}>{error}<button onClick={()=>setError('')} style={{float:'right',background:'none',border:'none',color:'#ef4444',cursor:'pointer'}}><X size={14}/></button></div>}

      {/* Header */}
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20}}>
        <div><h1 style={{margin:0,fontSize:'1.6rem',fontWeight:700,color:'var(--text-primary)'}}>Inventory</h1><p style={{margin:'4px 0 0',fontSize:'0.85rem',color:'var(--text-muted)'}}>Manage clinic supplies & medications</p></div>
        <div style={{display:'flex',gap:10,alignItems:'center'}}>
          {clinics.length>1 && <select value={selectedClinic} onChange={e=>setSelectedClinic(e.target.value)} style={{...S.input,width:'auto'}}>{clinics.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}
          <button onClick={()=>setShowCreate(true)} style={S.btn()}><Plus size={14} style={{marginRight:4}}/>Add Item</button>
        </div>
      </div>

      {/* KPIs */}
      <div style={{display:'flex',gap:12,marginBottom:20,flexWrap:'wrap'}}>
        <KPI icon={Package} label="Total Items" value={summary.totalItems||0} color="#E0AA3E"/>
        <KPI icon={AlertTriangle} label="Low Stock" value={summary.lowStock||0} color="#f59e0b" onClick={()=>setStockFilter(stockFilter==='low'?'':'low')}/>
        <KPI icon={TrendingDown} label="Out of Stock" value={summary.outOfStock||0} color="#ef4444" onClick={()=>setStockFilter(stockFilter==='out'?'':'out')}/>
        <KPI icon={Clock} label="Expiring Soon" value={summary.expiringSoon||0} color="#f97316" onClick={()=>setStockFilter(stockFilter==='expiring'?'':'expiring')}/>
        <KPI icon={Package} label="Total Value" value={fmtCurrency(summary.totalValue||0)} color="#22c55e"/>
      </div>

      {/* Filters */}
      <div style={{...S.card,padding:'12px 16px',display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}>
        <div style={{position:'relative',flex:1,minWidth:200}}><Search size={14} style={{position:'absolute',left:10,top:'50%',transform:'translateY(-50%)',color:'var(--text-dim)'}}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search items..." style={{...S.input,paddingLeft:32}}/></div>
        <select value={catFilter} onChange={e=>setCatFilter(e.target.value)} style={{...S.input,width:'auto'}}><option value="">All Categories</option>{CATEGORIES.map(c=><option key={c} value={c}>{CAT_LABELS[c]}</option>)}</select>
        <select value={stockFilter} onChange={e=>setStockFilter(e.target.value)} style={{...S.input,width:'auto'}}><option value="">All Stock</option><option value="low">Low Stock</option><option value="out">Out of Stock</option><option value="expiring">Expiring Soon</option></select>
        {(catFilter||stockFilter||search) && <button onClick={()=>{setCatFilter('');setStockFilter('');setSearch('');}} style={{background:'none',border:'none',color:'var(--text-muted)',cursor:'pointer',fontSize:'0.8rem'}}>Clear</button>}
      </div>

      {/* Table */}
      <div style={{...S.card,padding:0,overflow:'auto'}}>
        <table style={{width:'100%',borderCollapse:'collapse'}}>
          <thead><tr>
            <th style={S.th}>Item</th><th style={S.th}>Category</th><th style={S.th}>Stock</th><th style={S.th}>Reorder</th><th style={S.th}>Unit Cost</th><th style={S.th}>Expiry</th><th style={S.th}>Actions</th>
          </tr></thead>
          <tbody>
            {filtered.length===0 && <tr><td colSpan={7} style={{...S.td,textAlign:'center',padding:40,color:'var(--text-dim)'}}>No items found. {!items.length && 'Click "Add Item" to get started.'}</td></tr>}
            {filtered.map(item => {
              const isLow = item.currentStock>0 && item.currentStock<=item.reorderLevel;
              const isOut = item.currentStock<=0;
              return (
                <tr key={item.id} style={{transition:'background 0.15s'}} onMouseEnter={e=>e.currentTarget.style.background='rgba(224,170,62,0.03)'} onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                  <td style={S.td}><div style={{fontWeight:600}}>{item.name}</div>{item.sku && <div style={{fontSize:'0.72rem',color:'var(--text-dim)'}}>{item.sku}</div>}{item.supplier && <div style={{fontSize:'0.72rem',color:'var(--text-dim)'}}>↳ {item.supplier}</div>}</td>
                  <td style={S.td}><span style={{padding:'3px 10px',borderRadius:8,fontSize:'0.72rem',fontWeight:600,background:`${CAT_COLORS[item.category]}15`,color:CAT_COLORS[item.category]}}>{CAT_LABELS[item.category]}</span></td>
                  <td style={S.td}><span style={{fontWeight:700,color:isOut?'#ef4444':isLow?'#f59e0b':'#22c55e'}}>{item.currentStock}</span><span style={{fontSize:'0.72rem',color:'var(--text-dim)',marginLeft:4}}>{item.unit}s</span></td>
                  <td style={S.td}>{item.reorderLevel}</td>
                  <td style={S.td}>{fmtCurrency(item.unitCost)}</td>
                  <td style={S.td}>{item.expiryDate ? <span style={{color:new Date(item.expiryDate)<new Date()?'#ef4444':'var(--text-primary)'}}>{fmtDate(item.expiryDate)}</span> : '—'}</td>
                  <td style={{...S.td,whiteSpace:'nowrap'}}>
                    <div style={{display:'flex',gap:4}}>
                      <button onClick={()=>{setShowStockModal(item);setStockOp({type:'stock-in',quantity:'',notes:'',batchNumber:''});}} title="Stock In" style={{background:'none',border:'none',color:'#22c55e',cursor:'pointer',padding:4}}><ArrowUpCircle size={16}/></button>
                      <button onClick={()=>{setShowStockModal(item);setStockOp({type:'stock-out',quantity:'',notes:'',batchNumber:''});}} title="Stock Out" style={{background:'none',border:'none',color:'#f59e0b',cursor:'pointer',padding:4}}><ArrowDownCircle size={16}/></button>
                      <button onClick={()=>loadHistory(item)} title="History" style={{background:'none',border:'none',color:'#3b82f6',cursor:'pointer',padding:4}}><History size={16}/></button>
                      <button onClick={()=>setEditItem({...item})} title="Edit" style={{background:'none',border:'none',color:'var(--text-muted)',cursor:'pointer',padding:4}}><Edit3 size={16}/></button>
                      <button onClick={()=>handleDelete(item.id)} title="Delete" style={{background:'none',border:'none',color:'#ef4444',cursor:'pointer',padding:4,opacity:0.5}}><Trash2 size={14}/></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Create Modal */}
      {showCreate && <div style={S.overlay} onClick={()=>setShowCreate(false)}><div style={S.modal} onClick={e=>e.stopPropagation()}>
        <h2 style={{margin:'0 0 18px',fontSize:'1.1rem',fontWeight:700,color:'var(--text-primary)'}}>Add Inventory Item</h2>
        <div style={{display:'grid',gap:12}}>
          <input value={newItem.name} onChange={e=>setNewItem({...newItem,name:e.target.value})} placeholder="Item name *" style={S.input}/>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
            <select value={newItem.category} onChange={e=>setNewItem({...newItem,category:e.target.value})} style={S.input}>{CATEGORIES.map(c=><option key={c} value={c}>{CAT_LABELS[c]}</option>)}</select>
            <input value={newItem.unit} onChange={e=>setNewItem({...newItem,unit:e.target.value})} placeholder="Unit (tablet)" style={S.input}/>
          </div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
            <input type="number" value={newItem.unitCost} onChange={e=>setNewItem({...newItem,unitCost:e.target.value})} placeholder="Unit cost (EGP)" style={S.input}/>
            <input type="number" value={newItem.sellingPrice} onChange={e=>setNewItem({...newItem,sellingPrice:e.target.value})} placeholder="Selling price" style={S.input}/>
          </div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
            <input type="number" value={newItem.currentStock} onChange={e=>setNewItem({...newItem,currentStock:e.target.value})} placeholder="Initial stock" style={S.input}/>
            <input type="number" value={newItem.reorderLevel} onChange={e=>setNewItem({...newItem,reorderLevel:e.target.value})} placeholder="Reorder level" style={S.input}/>
          </div>
          <input type="date" value={newItem.expiryDate} onChange={e=>setNewItem({...newItem,expiryDate:e.target.value})} style={S.input}/>
          <input value={newItem.supplier} onChange={e=>setNewItem({...newItem,supplier:e.target.value})} placeholder="Supplier" style={S.input}/>
          <textarea value={newItem.notes} onChange={e=>setNewItem({...newItem,notes:e.target.value})} placeholder="Notes" rows={2} style={{...S.input,resize:'vertical'}}/>
        </div>
        <div style={{display:'flex',gap:10,marginTop:18,justifyContent:'flex-end'}}>
          <button onClick={()=>setShowCreate(false)} style={S.btn('transparent','var(--text-muted)')}>Cancel</button>
          <button onClick={handleCreate} disabled={saving} style={S.btn()}>{saving?'Saving...':'Add Item'}</button>
        </div>
      </div></div>}

      {/* Stock Operation Modal */}
      {showStockModal && <div style={S.overlay} onClick={()=>setShowStockModal(null)}><div style={S.modal} onClick={e=>e.stopPropagation()}>
        <h2 style={{margin:'0 0 6px',fontSize:'1.1rem',fontWeight:700,color:'var(--text-primary)'}}>{showStockModal.name}</h2>
        <p style={{margin:'0 0 16px',fontSize:'0.82rem',color:'var(--text-muted)'}}>Current stock: <strong>{showStockModal.currentStock}</strong> {showStockModal.unit}s</p>
        <div style={{display:'flex',gap:6,marginBottom:14}}>
          {['stock-in','stock-out','adjust'].map(t=><button key={t} onClick={()=>setStockOp({...stockOp,type:t})} style={{...S.btn(stockOp.type===t?'#E0AA3E':'transparent',stockOp.type===t?'#000':'var(--text-muted)'),fontSize:'0.78rem',padding:'6px 14px',border:stockOp.type===t?'none':'1px solid var(--border)'}}>{t==='stock-in'?'Stock In':t==='stock-out'?'Stock Out':'Adjust'}</button>)}
        </div>
        <div style={{display:'grid',gap:10}}>
          <input type="number" value={stockOp.quantity} onChange={e=>setStockOp({...stockOp,quantity:e.target.value})} placeholder={stockOp.type==='adjust'?'Set stock to...':'Quantity'} style={S.input} min="0"/>
          {stockOp.type==='stock-in' && <input value={stockOp.batchNumber} onChange={e=>setStockOp({...stockOp,batchNumber:e.target.value})} placeholder="Batch number (optional)" style={S.input}/>}
          <input value={stockOp.notes} onChange={e=>setStockOp({...stockOp,notes:e.target.value})} placeholder="Notes (optional)" style={S.input}/>
        </div>
        <div style={{display:'flex',gap:10,marginTop:16,justifyContent:'flex-end'}}>
          <button onClick={()=>setShowStockModal(null)} style={S.btn('transparent','var(--text-muted)')}>Cancel</button>
          <button onClick={handleStockOp} disabled={saving} style={S.btn()}>{saving?'Processing...':'Confirm'}</button>
        </div>
      </div></div>}

      {/* History Modal */}
      {showHistory && <div style={S.overlay} onClick={()=>setShowHistory(null)}><div style={{...S.modal,maxWidth:600}} onClick={e=>e.stopPropagation()}>
        <h2 style={{margin:'0 0 16px',fontSize:'1.1rem',fontWeight:700,color:'var(--text-primary)'}}>Transaction History — {showHistory.name}</h2>
        {historyData.length===0 ? <p style={{color:'var(--text-dim)',fontSize:'0.85rem'}}>No transactions yet.</p> :
        <div style={{maxHeight:400,overflow:'auto'}}>
          {historyData.map(tx => {
            const isIn = tx.quantity > 0;
            return <div key={tx.id} style={{padding:'10px 0',borderBottom:'1px solid var(--border-light, rgba(255,255,255,0.04))',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
              <div>
                <span style={{fontSize:'0.72rem',padding:'2px 8px',borderRadius:6,fontWeight:600,background:isIn?'rgba(34,197,94,0.1)':'rgba(239,68,68,0.1)',color:isIn?'#22c55e':'#ef4444',marginRight:8}}>{tx.type.replace('_',' ')}</span>
                <span style={{fontSize:'0.82rem',color:'var(--text-primary)',fontWeight:600}}>{isIn?'+':''}{tx.quantity}</span>
                <span style={{fontSize:'0.72rem',color:'var(--text-dim)',marginLeft:8}}>{tx.previousStock} → {tx.newStock}</span>
                {tx.notes && <div style={{fontSize:'0.72rem',color:'var(--text-dim)',marginTop:2}}>{tx.notes}</div>}
              </div>
              <div style={{textAlign:'right'}}>
                <div style={{fontSize:'0.72rem',color:'var(--text-dim)'}}>{fmtDate(tx.createdAt)}</div>
                <div style={{fontSize:'0.68rem',color:'var(--text-dim)'}}>{tx.performedByName}</div>
              </div>
            </div>;
          })}
        </div>}
        <div style={{marginTop:14,textAlign:'right'}}><button onClick={()=>setShowHistory(null)} style={S.btn('transparent','var(--text-muted)')}>Close</button></div>
      </div></div>}

      {/* Edit Modal */}
      {editItem && <div style={S.overlay} onClick={()=>setEditItem(null)}><div style={S.modal} onClick={e=>e.stopPropagation()}>
        <h2 style={{margin:'0 0 18px',fontSize:'1.1rem',fontWeight:700,color:'var(--text-primary)'}}>Edit Item</h2>
        <div style={{display:'grid',gap:12}}>
          <input value={editItem.name} onChange={e=>setEditItem({...editItem,name:e.target.value})} style={S.input}/>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
            <select value={editItem.category} onChange={e=>setEditItem({...editItem,category:e.target.value})} style={S.input}>{CATEGORIES.map(c=><option key={c} value={c}>{CAT_LABELS[c]}</option>)}</select>
            <input value={editItem.unit} onChange={e=>setEditItem({...editItem,unit:e.target.value})} style={S.input}/>
          </div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
            <input type="number" value={editItem.unitCost||''} onChange={e=>setEditItem({...editItem,unitCost:e.target.value})} placeholder="Unit cost" style={S.input}/>
            <input type="number" value={editItem.sellingPrice||''} onChange={e=>setEditItem({...editItem,sellingPrice:e.target.value})} placeholder="Selling price" style={S.input}/>
          </div>
          <input type="number" value={editItem.reorderLevel} onChange={e=>setEditItem({...editItem,reorderLevel:e.target.value})} placeholder="Reorder level" style={S.input}/>
          <input value={editItem.supplier||''} onChange={e=>setEditItem({...editItem,supplier:e.target.value})} placeholder="Supplier" style={S.input}/>
        </div>
        <div style={{marginTop:4}}><label style={{fontSize:'0.78rem',color:'var(--text-muted)'}}>Expiry Date</label><input type="date" value={editItem.expiryDate ? editItem.expiryDate.substring(0,10) : ''} onChange={e=>setEditItem({...editItem,expiryDate:e.target.value||null})} style={S.input}/></div>
        <textarea value={editItem.notes||''} onChange={e=>setEditItem({...editItem,notes:e.target.value})} placeholder="Notes" rows={2} style={{...S.input,resize:'vertical'}}/>
        <div style={{display:'flex',gap:10,marginTop:18,justifyContent:'flex-end'}}>
          <button onClick={()=>setEditItem(null)} style={S.btn('transparent','var(--text-muted)')}>Cancel</button>
          <button onClick={handleUpdate} disabled={saving} style={S.btn()}>{saving?'Saving...':'Save'}</button>
        </div>
      </div></div>}
    </div>
  );
};

export default InventoryPage;
