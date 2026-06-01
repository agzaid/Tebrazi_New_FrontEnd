import React, { useState, useEffect, useCallback } from 'react';
import { Target, Users, Send, Plus, X, RefreshCw, Trash2, Edit3, TrendingUp, UserMinus, BarChart3, Filter, ChevronRight, Mail, CheckCircle } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';

const TABS = ['Segments','Campaigns','Insights'];
const GENDERS = [{v:'',l:'Any'},{v:'MALE',l:'Male'},{v:'FEMALE',l:'Female'}];
const CHANNELS = ['IN_APP','SMS','WHATSAPP'];
const STATUS_COLORS = {DRAFT:'#6b7280',SCHEDULED:'#3b82f6',SENDING:'#f59e0b',COMPLETED:'#22c55e',CANCELLED:'#ef4444'};

const KPI = ({icon:I,label,value,color,sub}) => (
  <div style={{flex:1,minWidth:130,padding:'16px 18px',borderRadius:12,background:'var(--bg-surface)',border:'1px solid var(--border)'}}>
    <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:6}}><I size={16} color={color}/><span style={{fontSize:'0.72rem',color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:'0.5px',fontWeight:600}}>{label}</span></div>
    <div style={{fontSize:'1.5rem',fontWeight:700,color:'var(--text-primary)'}}>{value}</div>
    {sub && <div style={{fontSize:'0.72rem',color:'var(--text-dim)',marginTop:2}}>{sub}</div>}
  </div>
);

const CRMPage = () => {
  const [tab, setTab] = useState('Segments');
  const [segments, setSegments] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [overview, setOverview] = useState({});
  const [growth, setGrowth] = useState([]);
  const [inactive, setInactive] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Modals
  const [showSegment, setShowSegment] = useState(false);
  const [showCampaign, setShowCampaign] = useState(false);
  const [segForm, setSegForm] = useState({name:'',description:'',color:'#3b82f6',filters:{conditions:[],tags:[],gender:'',lastVisitBefore:'',lastVisitAfter:'',ageMin:'',ageMax:''}});
  const [campForm, setCampForm] = useState({name:'',segmentId:'',channel:'IN_APP',messageTemplate:''});
  const [previewPatients, setPreviewPatients] = useState(null);
  const [editingSegId, setEditingSegId] = useState(null);
  const [deliveries, setDeliveries] = useState(null);
  const [deliveryCampName, setDeliveryCampName] = useState('');

  const fetchAll = useCallback(async () => {
    try {
      const [segR,campR,ovR,grR,inR] = await Promise.allSettled([
        api.get('/crm/segments'), api.get('/crm/campaigns'),
        api.get('/crm/overview'), api.get('/crm/growth?months=6'),
        api.get('/crm/inactive-patients')
      ]);
      if(segR.status==='fulfilled') setSegments(segR.value.data);
      if(campR.status==='fulfilled') setCampaigns(campR.value.data);
      if(ovR.status==='fulfilled') setOverview(ovR.value.data);
      if(grR.status==='fulfilled') setGrowth(grR.value.data);
      if(inR.status==='fulfilled') setInactive(inR.value.data);
    } catch {}
    finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchAll(); }, [fetchAll]);

  const defaultSegForm = {name:'',description:'',color:'#3b82f6',filters:{conditions:[],tags:[],gender:'',lastVisitBefore:'',lastVisitAfter:'',ageMin:'',ageMax:''}};

  const handleCreateSegment = async () => {
    if(!segForm.name) return;
    setSaving(true);
    try {
      if (editingSegId) {
        await api.put(`/crm/segments/${editingSegId}`, segForm);
      } else {
        await api.post('/crm/segments', segForm);
      }
      setShowSegment(false); setSegForm(defaultSegForm); setEditingSegId(null);
      fetchAll();
    } catch(e) { setError(e.response?.data?.error||'Failed'); }
    finally { setSaving(false); }
  };

  const handleDeleteSegment = async (id) => {
    if(!confirm('Delete this segment?')) return;
    try { await api.delete(`/crm/segments/${id}`); fetchAll(); } catch {}
  };

  const handlePreview = async (segId) => {
    try { const r = await api.get(`/crm/segments/${segId}/patients`); setPreviewPatients(r.data); } catch { setPreviewPatients([]); }
  };

  const handleEditSegment = (seg) => {
    const f = seg.filters || {};
    setSegForm({name:seg.name, description:seg.description||'', color:seg.color||'#3b82f6', filters:{conditions:f.conditions||[],tags:f.tags||[],gender:f.gender||'',lastVisitBefore:f.lastVisitBefore||'',lastVisitAfter:f.lastVisitAfter||'',ageMin:f.ageMin||'',ageMax:f.ageMax||''}});
    setEditingSegId(seg.id);
    setShowSegment(true);
  };

  const handleViewDeliveries = async (camp) => {
    setDeliveryCampName(camp.name);
    try { const r = await api.get(`/crm/campaigns/${camp.id}/deliveries`); setDeliveries(r.data); } catch { setDeliveries([]); }
  };

  const handleCreateCampaign = async () => {
    if(!campForm.name||!campForm.messageTemplate) return;
    setSaving(true);
    try {
      await api.post('/crm/campaigns', campForm);
      setShowCampaign(false); setCampForm({name:'',segmentId:'',channel:'IN_APP',messageTemplate:''});
      fetchAll();
    } catch(e) { setError(e.response?.data?.error||'Failed'); }
    finally { setSaving(false); }
  };

  const handleSendCampaign = async (id) => {
    if(!confirm('Send this campaign now?')) return;
    setSaving(true);
    try { await api.post(`/crm/campaigns/${id}/send`); fetchAll(); } catch(e) { setError(e.response?.data?.error||'Failed'); }
    finally { setSaving(false); }
  };

  const handleCancelCampaign = async (id) => {
    try { await api.post(`/crm/campaigns/${id}/cancel`); fetchAll(); } catch {}
  };

  if(loading) return <div style={{display:'flex',justifyContent:'center',padding:'4rem'}}><LoadingSpinner/></div>;

  const S = {
    page:{maxWidth:1200,margin:'0 auto',padding:24},
    card:{background:'var(--bg-surface)',borderRadius:12,border:'1px solid var(--border)',padding:20,marginBottom:16},
    input:{width:'100%',padding:'9px 12px',borderRadius:8,border:'1px solid var(--border)',background:'var(--bg-input)',color:'var(--text-primary)',fontSize:'0.85rem',boxSizing:'border-box'},
    btn:(bg='#E0AA3E',c='#000')=>({padding:'9px 18px',borderRadius:9,border:'none',background:bg,color:c,fontWeight:600,fontSize:'0.85rem',cursor:'pointer'}),
    overlay:{position:'fixed',inset:0,background:'rgba(0,0,0,0.5)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:1000},
    modal:{background:'var(--bg-surface)',borderRadius:16,border:'1px solid var(--border)',padding:28,width:'90%',maxWidth:500,maxHeight:'80vh',overflow:'auto'},
  };

  return (
    <div style={S.page}>
      {error && <div style={{padding:12,borderRadius:10,background:'rgba(239,68,68,0.1)',color:'#ef4444',marginBottom:16,fontSize:'0.85rem'}}>{error}<button onClick={()=>setError('')} style={{float:'right',background:'none',border:'none',color:'#ef4444',cursor:'pointer'}}><X size={14}/></button></div>}

      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20}}>
        <div><h1 style={{margin:0,fontSize:'1.6rem',fontWeight:700,color:'var(--text-primary)'}}>Patient CRM</h1><p style={{margin:'4px 0 0',fontSize:'0.85rem',color:'var(--text-muted)'}}>Segment patients, run campaigns, track engagement</p></div>
        <button onClick={()=>{setLoading(true);fetchAll();}} style={{background:'none',border:'1px solid var(--border)',borderRadius:8,padding:'7px 14px',color:'var(--text-muted)',cursor:'pointer',display:'flex',alignItems:'center',gap:6,fontSize:'0.82rem'}}><RefreshCw size={14}/>Refresh</button>
      </div>

      {/* KPIs */}
      <div style={{display:'flex',gap:12,marginBottom:20,flexWrap:'wrap'}}>
        <KPI icon={Users} label="Total Patients" value={overview.totalPatients||0} color="#E0AA3E"/>
        <KPI icon={Target} label="Segments" value={overview.totalSegments||0} color="#3b82f6"/>
        <KPI icon={Send} label="Campaigns" value={(overview.activeCampaigns||0)+(overview.completedCampaigns||0)} color="#22c55e" sub={`${overview.completedCampaigns||0} completed`}/>
        <KPI icon={UserMinus} label="Inactive (90d)" value={overview.inactivePatients||0} color="#f59e0b"/>
      </div>

      {/* Tabs */}
      <div style={{display:'flex',gap:6,marginBottom:20}}>
        {TABS.map(t=><button key={t} onClick={()=>setTab(t)} style={{padding:'8px 20px',borderRadius:10,border:tab===t?'1px solid rgba(224,170,62,0.3)':'1px solid var(--border)',fontSize:'0.82rem',fontWeight:600,cursor:'pointer',background:tab===t?'rgba(224,170,62,0.1)':'var(--bg-surface)',color:tab===t?'#E0AA3E':'var(--text-muted)'}}>{t}</button>)}
      </div>

      {/* ═══ SEGMENTS TAB ═══ */}
      {tab==='Segments' && <>
        <div style={{display:'flex',justifyContent:'space-between',marginBottom:14}}>
          <h2 style={{margin:0,fontSize:'1.1rem',fontWeight:700,color:'var(--text-primary)'}}>Patient Segments</h2>
          <button onClick={()=>{setEditingSegId(null);setSegForm(defaultSegForm);setShowSegment(true);}} style={S.btn()}><Plus size={14} style={{marginRight:4}}/>New Segment</button>
        </div>
        {segments.length===0 ? <div style={{...S.card,textAlign:'center',padding:40,color:'var(--text-dim)'}}>No segments yet. Create one to start grouping patients.</div> :
        <div style={{display:'grid',gap:12}}>
          {segments.map(seg=>(
            <div key={seg.id} style={S.card}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                <div style={{display:'flex',alignItems:'center',gap:10}}>
                  <div style={{width:12,height:12,borderRadius:4,background:seg.color||'#6b7280'}}/>
                  <div>
                    <div style={{fontWeight:700,color:'var(--text-primary)'}}>{seg.name}</div>
                    {seg.description && <div style={{fontSize:'0.78rem',color:'var(--text-muted)',marginTop:2}}>{seg.description}</div>}
                  </div>
                </div>
                <div style={{display:'flex',alignItems:'center',gap:12}}>
                  <span style={{fontSize:'1.3rem',fontWeight:700,color:seg.color||'#E0AA3E'}}>{seg.patientCount}</span>
                  <span style={{fontSize:'0.72rem',color:'var(--text-dim)'}}>patients</span>
                  <button onClick={()=>handlePreview(seg.id)} style={{background:'none',border:'none',color:'#3b82f6',cursor:'pointer',fontSize:'0.78rem',fontWeight:600}}>Preview</button>
                  <button onClick={()=>handleEditSegment(seg)} style={{background:'none',border:'none',color:'var(--text-muted)',cursor:'pointer'}}><Edit3 size={14}/></button>
                  <button onClick={()=>handleDeleteSegment(seg.id)} style={{background:'none',border:'none',color:'#ef4444',cursor:'pointer',opacity:0.5}}><Trash2 size={14}/></button>
                </div>
              </div>
              <div style={{display:'flex',gap:6,marginTop:10,flexWrap:'wrap'}}>
                {Object.entries(seg.filters||{}).filter(([k,v])=>v&&(Array.isArray(v)?v.length:true)).map(([k,v])=>(
                  <span key={k} style={{fontSize:'0.68rem',padding:'2px 8px',borderRadius:8,background:'rgba(224,170,62,0.08)',color:'#E0AA3E'}}>{k}: {Array.isArray(v)?v.join(', '):v}</span>
                ))}
              </div>
            </div>
          ))}
        </div>}
      </>}

      {/* ═══ CAMPAIGNS TAB ═══ */}
      {tab==='Campaigns' && <>
        <div style={{display:'flex',justifyContent:'space-between',marginBottom:14}}>
          <h2 style={{margin:0,fontSize:'1.1rem',fontWeight:700,color:'var(--text-primary)'}}>Campaigns</h2>
          <button onClick={()=>setShowCampaign(true)} style={S.btn()}><Plus size={14} style={{marginRight:4}}/>New Campaign</button>
        </div>
        {campaigns.length===0 ? <div style={{...S.card,textAlign:'center',padding:40,color:'var(--text-dim)'}}>No campaigns yet. Create one to reach your patients.</div> :
        <div style={{display:'grid',gap:12}}>
          {campaigns.map(c=>(
            <div key={c.id} style={S.card}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                <div>
                  <div style={{display:'flex',alignItems:'center',gap:8}}>
                    <span style={{fontWeight:700,color:'var(--text-primary)'}}>{c.name}</span>
                    <span style={{fontSize:'0.68rem',padding:'2px 10px',borderRadius:8,fontWeight:600,background:`${STATUS_COLORS[c.status]}15`,color:STATUS_COLORS[c.status]}}>{c.status}</span>
                  </div>
                  <div style={{fontSize:'0.78rem',color:'var(--text-muted)',marginTop:4}}>
                    {c.segment ? `Segment: ${c.segment.name}` : 'Manual selection'} · {c.channel} · {c.recipientCount} recipients
                  </div>
                </div>
                <div style={{display:'flex',gap:6}}>
                  {c.status==='DRAFT' && <button onClick={()=>handleSendCampaign(c.id)} disabled={saving} style={S.btn('#22c55e','#fff')}><Send size={12}/> Send</button>}
                  {(c.status==='DRAFT'||c.status==='SCHEDULED') && <button onClick={()=>handleCancelCampaign(c.id)} style={{background:'none',border:'1px solid var(--border)',borderRadius:8,padding:'6px 12px',color:'var(--text-muted)',cursor:'pointer',fontSize:'0.78rem'}}>Cancel</button>}
                </div>
              </div>
              <div style={{marginTop:10,padding:10,borderRadius:8,background:'rgba(0,0,0,0.03)',fontSize:'0.82rem',color:'var(--text-muted)',fontStyle:'italic'}}>{c.messageTemplate?.substring(0,120)}{c.messageTemplate?.length>120?'...':''}</div>
              {c.status==='COMPLETED' && <div style={{display:'flex',gap:16,marginTop:10,fontSize:'0.78rem',alignItems:'center'}}>
                <span style={{color:'#22c55e'}}><CheckCircle size={12} style={{marginRight:4}}/>Delivered: {c.deliveredCount}</span>
                <span style={{color:'var(--text-dim)'}}>Sent: {new Date(c.sentAt).toLocaleDateString()}</span>
                <button onClick={()=>handleViewDeliveries(c)} style={{background:'none',border:'none',color:'#3b82f6',cursor:'pointer',fontSize:'0.78rem',fontWeight:600,marginLeft:'auto'}}>View Deliveries →</button>
              </div>}
            </div>
          ))}
        </div>}
      </>}

      {/* ═══ INSIGHTS TAB ═══ */}
      {tab==='Insights' && <>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
          {/* Growth Chart */}
          <div style={S.card}>
            <h3 style={{margin:'0 0 14px',fontSize:'0.95rem',fontWeight:700,color:'var(--text-primary)'}}>Patient Growth</h3>
            {growth.length>0 ? <ResponsiveContainer width="100%" height={200}>
              <BarChart data={growth}><XAxis dataKey="month" tick={{fontSize:11,fill:'var(--text-muted)'}}/><YAxis tick={{fontSize:11,fill:'var(--text-muted)'}} allowDecimals={false}/><Tooltip contentStyle={{background:'var(--bg-surface)',border:'1px solid var(--border)',borderRadius:8,fontSize:'0.8rem'}}/><Bar dataKey="count" radius={[4,4,0,0]}>{growth.map((_,i)=><Cell key={i} fill="#E0AA3E"/>)}</Bar></BarChart>
            </ResponsiveContainer> : <div style={{color:'var(--text-dim)',padding:20,textAlign:'center'}}>No growth data</div>}
          </div>

          {/* Inactive Patients */}
          <div style={S.card}>
            <h3 style={{margin:'0 0 14px',fontSize:'0.95rem',fontWeight:700,color:'var(--text-primary)'}}>Inactive Patients <span style={{fontSize:'0.72rem',color:'#f59e0b',fontWeight:600}}>90+ days</span></h3>
            {inactive.length===0 ? <div style={{color:'var(--text-dim)',padding:20,textAlign:'center'}}>All patients active!</div> :
            <div style={{maxHeight:200,overflow:'auto'}}>
              {inactive.map(p=>(
                <div key={p.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'8px 0',borderBottom:'1px solid var(--border-light, rgba(255,255,255,0.04))'}}>
                  <div>
                    <div style={{fontSize:'0.85rem',fontWeight:600,color:'var(--text-primary)'}}>{p.name}</div>
                    <div style={{fontSize:'0.72rem',color:'var(--text-dim)'}}>{p.daysSinceVisit ? `${p.daysSinceVisit} days ago` : 'Never visited'}</div>
                  </div>
                  {p.chronicConditions?.length>0 && <div style={{display:'flex',gap:4}}>{p.chronicConditions.slice(0,2).map(c=><span key={c} style={{fontSize:'0.65rem',padding:'2px 6px',borderRadius:6,background:'rgba(168,85,247,0.1)',color:'#a855f7'}}>{c}</span>)}</div>}
                </div>
              ))}
            </div>}
          </div>
        </div>

        {/* Segment breakdown */}
        <div style={S.card}>
          <h3 style={{margin:'0 0 14px',fontSize:'0.95rem',fontWeight:700,color:'var(--text-primary)'}}>Segments Overview</h3>
          {segments.length===0 ? <div style={{color:'var(--text-dim)',textAlign:'center'}}>No segments created</div> :
          <div style={{display:'flex',gap:12,flexWrap:'wrap'}}>
            {segments.map(s=>(
              <div key={s.id} style={{flex:'1 1 180px',padding:14,borderRadius:10,border:`1px solid ${s.color||'var(--border)'}30`,background:`${s.color||'#6b7280'}08`}}>
                <div style={{fontSize:'1.4rem',fontWeight:800,color:s.color||'#E0AA3E'}}>{s.patientCount}</div>
                <div style={{fontSize:'0.78rem',fontWeight:600,color:'var(--text-primary)',marginTop:2}}>{s.name}</div>
                <div style={{fontSize:'0.68rem',color:'var(--text-dim)',marginTop:2}}>{s._count?.campaigns||0} campaigns</div>
              </div>
            ))}
          </div>}
        </div>
      </>}

      {/* ═══ CREATE SEGMENT MODAL ═══ */}
      {showSegment && <div style={S.overlay} onClick={()=>{setShowSegment(false);setEditingSegId(null);}}><div style={S.modal} onClick={e=>e.stopPropagation()}>
        <h2 style={{margin:'0 0 18px',fontSize:'1.1rem',fontWeight:700,color:'var(--text-primary)'}}>{editingSegId ? 'Edit Segment' : 'Create Segment'}</h2>
        <div style={{display:'grid',gap:12}}>
          <input value={segForm.name} onChange={e=>setSegForm({...segForm,name:e.target.value})} placeholder="Segment name *" style={S.input}/>
          <input value={segForm.description} onChange={e=>setSegForm({...segForm,description:e.target.value})} placeholder="Description" style={S.input}/>
          <div style={{display:'grid',gridTemplateColumns:'1fr auto',gap:10}}>
            <input type="color" value={segForm.color} onChange={e=>setSegForm({...segForm,color:e.target.value})} style={{width:40,height:36,border:'none',background:'none',cursor:'pointer'}}/>
            <span style={{fontSize:'0.78rem',color:'var(--text-dim)',alignSelf:'center'}}>Color</span>
          </div>
          <div style={{borderTop:'1px solid var(--border)',paddingTop:12}}>
            <div style={{fontSize:'0.82rem',fontWeight:700,color:'var(--text-primary)',marginBottom:8}}>Filters</div>
            <select value={segForm.filters.gender} onChange={e=>setSegForm({...segForm,filters:{...segForm.filters,gender:e.target.value}})} style={S.input}>{GENDERS.map(g=><option key={g.v} value={g.v}>{g.l}</option>)}</select>
            <div style={{marginTop:8}}><label style={{fontSize:'0.78rem',color:'var(--text-muted)'}}>Last visit before</label><input type="date" value={segForm.filters.lastVisitBefore} onChange={e=>setSegForm({...segForm,filters:{...segForm.filters,lastVisitBefore:e.target.value}})} style={S.input}/></div>
            <div style={{marginTop:8}}><label style={{fontSize:'0.78rem',color:'var(--text-muted)'}}>Conditions (comma-separated)</label><input value={(segForm.filters.conditions||[]).join(', ')} onChange={e=>setSegForm({...segForm,filters:{...segForm.filters,conditions:e.target.value.split(',').map(s=>s.trim()).filter(Boolean)}})} placeholder="diabetes, hypertension" style={S.input}/></div>
            <div style={{marginTop:8}}><label style={{fontSize:'0.78rem',color:'var(--text-muted)'}}>Tags (comma-separated)</label><input value={(segForm.filters.tags||[]).join(', ')} onChange={e=>setSegForm({...segForm,filters:{...segForm.filters,tags:e.target.value.split(',').map(s=>s.trim()).filter(Boolean)}})} placeholder="VIP, Chronic" style={S.input}/></div>
            <div style={{marginTop:8}}><label style={{fontSize:'0.78rem',color:'var(--text-muted)'}}>Last visit after</label><input type="date" value={segForm.filters.lastVisitAfter} onChange={e=>setSegForm({...segForm,filters:{...segForm.filters,lastVisitAfter:e.target.value}})} style={S.input}/></div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginTop:8}}>
              <div><label style={{fontSize:'0.78rem',color:'var(--text-muted)'}}>Min Age</label><input type="number" value={segForm.filters.ageMin} onChange={e=>setSegForm({...segForm,filters:{...segForm.filters,ageMin:e.target.value?parseInt(e.target.value):''}})} placeholder="e.g. 30" style={S.input}/></div>
              <div><label style={{fontSize:'0.78rem',color:'var(--text-muted)'}}>Max Age</label><input type="number" value={segForm.filters.ageMax} onChange={e=>setSegForm({...segForm,filters:{...segForm.filters,ageMax:e.target.value?parseInt(e.target.value):''}})} placeholder="e.g. 65" style={S.input}/></div>
            </div>
          </div>
        </div>
        <div style={{display:'flex',gap:10,marginTop:18,justifyContent:'flex-end'}}>
          <button onClick={()=>{setShowSegment(false);setEditingSegId(null);}} style={S.btn('transparent','var(--text-muted)')}>Cancel</button>
          <button onClick={handleCreateSegment} disabled={saving} style={S.btn()}>{saving?'Saving...':(editingSegId?'Save Changes':'Create Segment')}</button>
        </div>
      </div></div>}

      {/* ═══ CREATE CAMPAIGN MODAL ═══ */}
      {showCampaign && <div style={S.overlay} onClick={()=>setShowCampaign(false)}><div style={S.modal} onClick={e=>e.stopPropagation()}>
        <h2 style={{margin:'0 0 18px',fontSize:'1.1rem',fontWeight:700,color:'var(--text-primary)'}}>Create Campaign</h2>
        <div style={{display:'grid',gap:12}}>
          <input value={campForm.name} onChange={e=>setCampForm({...campForm,name:e.target.value})} placeholder="Campaign name *" style={S.input}/>
          <select value={campForm.segmentId} onChange={e=>setCampForm({...campForm,segmentId:e.target.value})} style={S.input}>
            <option value="">Select segment...</option>
            {segments.map(s=><option key={s.id} value={s.id}>{s.name} ({s.patientCount})</option>)}
          </select>
          <select value={campForm.channel} onChange={e=>setCampForm({...campForm,channel:e.target.value})} style={S.input}>
            {CHANNELS.map(c=><option key={c} value={c}>{c.replace('_',' ')}</option>)}
          </select>
          <div><label style={{fontSize:'0.78rem',color:'var(--text-muted)'}}>Message template (use {'{{patientName}}'} for personalization)</label>
          <textarea value={campForm.messageTemplate} onChange={e=>setCampForm({...campForm,messageTemplate:e.target.value})} rows={4} placeholder="Hi {{patientName}}, ..." style={{...S.input,resize:'vertical',marginTop:4}}/></div>
        </div>
        <div style={{display:'flex',gap:10,marginTop:18,justifyContent:'flex-end'}}>
          <button onClick={()=>setShowCampaign(false)} style={S.btn('transparent','var(--text-muted)')}>Cancel</button>
          <button onClick={handleCreateCampaign} disabled={saving} style={S.btn()}>{saving?'Creating...':'Create Campaign'}</button>
        </div>
      </div></div>}

      {/* ═══ PATIENT PREVIEW MODAL ═══ */}
      {previewPatients && <div style={S.overlay} onClick={()=>setPreviewPatients(null)}><div style={{...S.modal,maxWidth:600}} onClick={e=>e.stopPropagation()}>
        <h2 style={{margin:'0 0 16px',fontSize:'1.1rem',fontWeight:700,color:'var(--text-primary)'}}>Matching Patients ({previewPatients.length})</h2>
        {previewPatients.length===0 ? <p style={{color:'var(--text-dim)'}}>No patients match this segment.</p> :
        <div style={{maxHeight:400,overflow:'auto'}}>
          {previewPatients.map(p=>(
            <div key={p.id} style={{display:'flex',justifyContent:'space-between',padding:'8px 0',borderBottom:'1px solid var(--border-light, rgba(255,255,255,0.04))'}}>
              <div><div style={{fontWeight:600,color:'var(--text-primary)',fontSize:'0.85rem'}}>{p.name}</div><div style={{fontSize:'0.72rem',color:'var(--text-dim)'}}>{p.phone||'No phone'} · {p.age ? `${p.age}y` : '?'} · {p.gender||'?'}</div></div>
              {p.chronicConditions?.length>0 && <div style={{display:'flex',gap:4,alignItems:'center'}}>{p.chronicConditions.slice(0,2).map(c=><span key={c} style={{fontSize:'0.65rem',padding:'2px 6px',borderRadius:6,background:'rgba(168,85,247,0.1)',color:'#a855f7'}}>{c}</span>)}</div>}
            </div>
          ))}
        </div>}
        <div style={{marginTop:14,textAlign:'right'}}><button onClick={()=>setPreviewPatients(null)} style={S.btn('transparent','var(--text-muted)')}>Close</button></div>
      </div></div>}

      {/* ═══ DELIVERIES MODAL ═══ */}
      {deliveries && <div style={S.overlay} onClick={()=>setDeliveries(null)}><div style={{...S.modal,maxWidth:600}} onClick={e=>e.stopPropagation()}>
        <h2 style={{margin:'0 0 16px',fontSize:'1.1rem',fontWeight:700,color:'var(--text-primary)'}}>Deliveries — {deliveryCampName} ({deliveries.length})</h2>
        {deliveries.length===0 ? <p style={{color:'var(--text-dim)'}}>No deliveries recorded.</p> :
        <div style={{maxHeight:400,overflow:'auto'}}>
          {deliveries.map(d=>(
            <div key={d.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'8px 0',borderBottom:'1px solid var(--border-light, rgba(255,255,255,0.04))'}}>
              <div>
                <div style={{fontWeight:600,color:'var(--text-primary)',fontSize:'0.85rem'}}>{d.patientName||'Unknown'}</div>
                <div style={{fontSize:'0.72rem',color:'var(--text-dim)'}}>{d.sentAt ? new Date(d.sentAt).toLocaleString() : '—'}</div>
              </div>
              <span style={{fontSize:'0.72rem',padding:'2px 10px',borderRadius:8,fontWeight:600,background:d.status==='SENT'||d.status==='DELIVERED'?'rgba(34,197,94,0.1)':'rgba(239,68,68,0.1)',color:d.status==='SENT'||d.status==='DELIVERED'?'#22c55e':'#ef4444'}}>{d.status}</span>
            </div>
          ))}
        </div>}
        <div style={{marginTop:14,textAlign:'right'}}><button onClick={()=>setDeliveries(null)} style={S.btn('transparent','var(--text-muted)')}>Close</button></div>
      </div></div>}
    </div>
  );
};

export default CRMPage;
