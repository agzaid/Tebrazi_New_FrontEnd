import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { BarChart3, Users, Stethoscope, Pill, TrendingUp, Calendar, Clock, CheckCircle, Building2, Activity, ChevronRight, CreditCard, Heart, Droplet, UserCheck, CalendarCheck, TrendingDown, Filter, DollarSign, AlertCircle, Download, Microscope, FlaskConical } from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import RevenueChart from '../components/RevenueChart';
import HawiChat from '../components/HawiChat';


const S = { card: { backgroundColor:'var(--bg-surface)', borderRadius:12, border:'1px solid var(--border)', padding:20 }, label: { fontSize:'0.75rem', color:'var(--text-muted)', fontWeight:600 }, val: { fontSize:'1.9rem', fontWeight:800, color:'var(--text-primary)', lineHeight:1 }, dim: { fontSize:'0.72rem', color:'var(--text-dim)', marginTop:3 } };

const Delta = ({ v }) => {
  if (v == null) return null;
  const up = v >= 0;
  return <span style={{ fontSize:'0.7rem', fontWeight:700, color: up ? '#22c55e' : '#ef4444', marginLeft:6 }}>{up ? '↑' : '↓'}{Math.abs(v)}%</span>;
};

const StatCard = ({ icon: Icon, label, value, sub, color, delta, onClick }) => (
  <div onClick={onClick} style={{ ...S.card, cursor: onClick ? 'pointer' : 'default', transition:'border-color 150ms' }}
    onMouseEnter={e => onClick && (e.currentTarget.style.borderColor = color + '55')}
    onMouseLeave={e => onClick && (e.currentTarget.style.borderColor = 'var(--border)')}>
    <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:12 }}>
      <div style={{ width:38, height:38, borderRadius:10, background:`linear-gradient(135deg,${color}18,${color}06)`, display:'flex', alignItems:'center', justifyContent:'center' }}>
        <Icon size={18} color={color} />
      </div>
      <span style={S.label}>{label}</span>
    </div>
    <div style={{ display:'flex', alignItems:'baseline' }}>
      <div style={S.val}>{value}</div>
      <Delta v={delta} />
    </div>
    {sub && <div style={S.dim}>{sub}</div>}
  </div>
);

const BarList = ({ items, color }) => {
  const max = items[0]?.count || 1;
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
      {items.map((d, i) => (
        <div key={i}>
          <div style={{ display:'flex', justifyContent:'space-between', fontSize:'0.78rem', marginBottom:3 }}>
            <span style={{ color:'var(--text-primary)', fontWeight:500, textTransform:'capitalize', flex:1, marginRight:8, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{d.diagnosis || d.name}</span>
            <span style={{ color:'var(--text-muted)', flexShrink:0 }}>{d.count}</span>
          </div>
          <div style={{ height:4, borderRadius:2, backgroundColor:'var(--bg-page)' }}>
            <div style={{ height:'100%', borderRadius:2, background: color, width:`${(d.count/max)*100}%`, transition:'width 500ms ease' }} />
          </div>
        </div>
      ))}
    </div>
  );
};

const DonutChart = ({ data, colors }) => {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  let angle = 0;
  const paths = data.map((d, i) => {
    const pct = d.value / total; const sa = angle; angle += pct * 360; const ea = angle;
    const la = pct > 0.5 ? 1 : 0; const r = 52; const cx = 66; const cy = 66;
    const x1 = cx + r * Math.cos((sa - 90) * Math.PI / 180); const y1 = cy + r * Math.sin((sa - 90) * Math.PI / 180);
    const x2 = cx + r * Math.cos((ea - 90) * Math.PI / 180); const y2 = cy + r * Math.sin((ea - 90) * Math.PI / 180);
    return { ...d, color: colors[i % colors.length], d: `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${la} 1 ${x2} ${y2} Z`, pct };
  });
  return (
    <div style={{ display:'flex', alignItems:'center', gap:20 }}>
      <svg width={132} height={132} viewBox="0 0 132 132">
        {paths.length > 0 ? paths.map((p, i) => <path key={i} d={p.d} fill={p.color} stroke="var(--bg-surface)" strokeWidth={2} />) : <circle cx={66} cy={66} r={52} fill="var(--border)" />}
        <circle cx={66} cy={66} r={28} fill="var(--bg-surface)" />
      </svg>
      <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
        {paths.map((p, i) => (
          <div key={i} style={{ display:'flex', alignItems:'center', gap:6 }}>
            <div style={{ width:8, height:8, borderRadius:2, backgroundColor:p.color }} />
            <span style={{ fontSize:'0.75rem', color:'var(--text-primary)', textTransform:'capitalize' }}>{p.label}</span>
            <span style={{ fontSize:'0.72rem', fontWeight:700, color:'var(--text-muted)' }}>{Math.round(p.pct * 100)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
};

const PERIODS = [{ key:'30d', label:'30 Days' }, { key:'90d', label:'90 Days' }, { key:'6m', label:'6 Months' }, { key:'1y', label:'1 Year' }];
const TABS = [{ key:'overview', label:'Overview', icon:BarChart3 }, { key:'appointments', label:'Appointments', icon:CalendarCheck }, { key:'demographics', label:'Demographics', icon:Users }, { key:'prescriptions', label:'Prescriptions', icon:Pill }, { key:'investigations', label:'Investigations', icon:Microscope }, { key:'revenue', label:'Revenue', icon:CreditCard }];

const EmptyState = ({ icon: Icon, title, sub }) => (
  <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'32px 16px', gap:10, textAlign:'center' }}>
    <div style={{ width:48, height:48, borderRadius:14, backgroundColor:'var(--bg-page)', display:'flex', alignItems:'center', justifyContent:'center' }}>
      <Icon size={22} color="var(--text-dim)" />
    </div>
    <div style={{ fontSize:'0.9rem', fontWeight:600, color:'var(--text-muted)' }}>{title}</div>
    {sub && <div style={{ fontSize:'0.78rem', color:'var(--text-dim)', maxWidth:260 }}>{sub}</div>}
  </div>
);

function periodToDates(period) {
  const to = new Date(); to.setHours(23,59,59,999);
  const from = new Date();
  if (period === '30d') from.setDate(from.getDate() - 30);
  else if (period === '90d') from.setDate(from.getDate() - 90);
  else if (period === '6m') from.setMonth(from.getMonth() - 6);
  else from.setFullYear(from.getFullYear() - 1);
  return { from: from.toISOString().split('T')[0], to: to.toISOString().split('T')[0] };
}

const ClinicAnalyticsPage = () => {
  const navigate = useNavigate();
  const [overview, setOverview] = useState(null);
  const [monthData, setMonthData] = useState([]);
  const [diagnoses, setDiagnoses] = useState([]);
  const [activity, setActivity] = useState([]);
  const [demographics, setDemographics] = useState(null);
  const [rxStats, setRxStats] = useState(null);
  const [apptStats, setApptStats] = useState(null);
  const [revSummary, setRevSummary] = useState(null);
  const [invStats, setInvStats] = useState(null);
  const [conditions, setConditions] = useState([]);
  const [activityLimit, setActivityLimit] = useState(20);
  const [activeTab, setActiveTab] = useState('overview');
  const [period, setPeriod] = useState('6m');
  const [clinics, setClinics] = useState([]);
  const [clinicId, setClinicId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true); setError('');
    const { from, to } = periodToDates(period);
    const q = `?from=${from}&to=${to}${clinicId ? `&clinicId=${clinicId}` : ''}`;

    const results = await Promise.allSettled([
      api.get(`/analytics/overview${q}`),        // 0
      api.get(`/analytics/visits-by-month${q}`),  // 1
      api.get(`/analytics/top-diagnoses${q}`),    // 2
      api.get(`/analytics/recent-activity${q}`),  // 3
      api.get(`/analytics/demographics${q}`),      // 4
      api.get(`/analytics/prescription-stats${q}`),// 5
      api.get(`/analytics/appointments${q}`),      // 6
      api.get('/clinics'),                          // 7
      api.get('/payments/summary'),                 // 8
      api.get(`/analytics/investigations${q}`),     // 9
      api.get(`/analytics/conditions${q}`),         // 10
    ]);

    const v = (i, fallback = null) => results[i].status === 'fulfilled' ? results[i].value.data : fallback;
    const failed = results.map((r, i) => r.status === 'rejected' ? i : null).filter(i => i !== null);
    if (failed.length > 0) {
      const names = ['overview','visits-by-month','top-diagnoses','recent-activity','demographics','prescription-stats','appointments','clinics','payments/summary','investigations','conditions'];
      failed.forEach(i => console.error(`[Analytics] ${names[i]} failed:`, results[i].reason?.response?.data?.error || results[i].reason?.message || 'Unknown error'));
      if (failed.length === results.length) setError('Failed to load analytics — all endpoints returned errors');
      else setError(`Some data unavailable (${failed.map(i => names[i]).join(', ')})`);
    }

    setOverview(v(0));       setMonthData(v(1, []));    setDiagnoses(v(2, []));
    setActivity(v(3, []));   setDemographics(v(4));     setRxStats(v(5));
    setApptStats(v(6));      setClinics(v(7, []));      setRevSummary(v(8));
    setInvStats(v(9));       setConditions(v(10, []));
    setLoading(false);
  }, [period, clinicId]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const filterBar = (
    <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:20, flexWrap:'wrap' }}>
      <Filter size={14} color="var(--text-dim)" />
      {PERIODS.map(p => (
        <button key={p.key} onClick={() => setPeriod(p.key)} style={{ padding:'5px 12px', borderRadius:20, border:'1px solid', borderColor: period===p.key ? '#E0AA3E' : 'var(--border)', backgroundColor: period===p.key ? '#E0AA3E' : 'transparent', color: period===p.key ? '#000' : 'var(--text-muted)', fontSize:'0.75rem', fontWeight:600, cursor:'pointer' }}>{p.label}</button>
      ))}
      {clinics.length > 1 && (
        <select value={clinicId} onChange={e => setClinicId(e.target.value)} style={{ padding:'5px 10px', borderRadius:8, border:'1px solid var(--border)', backgroundColor:'var(--bg-surface)', color:'var(--text-primary)', fontSize:'0.75rem', cursor:'pointer' }}>
          <option value="">All Clinics</option>
          {clinics.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      )}
    </div>
  );

  const tabBar = (
    <div style={{ display:'flex', gap:2, marginBottom:20, borderRadius:10, border:'1px solid var(--border)', overflow:'hidden', width:'fit-content' }}>
      {TABS.map(t => <button key={t.key} onClick={() => setActiveTab(t.key)} style={{ padding:'8px 14px', border:'none', cursor:'pointer', fontSize:'0.78rem', fontWeight:600, display:'flex', alignItems:'center', gap:5, backgroundColor: activeTab===t.key ? '#E0AA3E' : 'transparent', color: activeTab===t.key ? '#000' : 'var(--text-muted)' }}><t.icon size={13} />{t.label}</button>)}
    </div>
  );

  const exportCSV = (rows, filename) => {
    if (!rows || rows.length === 0) return;
    const esc = v => { const s = String(v ?? ''); return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const header = Object.keys(rows[0]).map(esc).join(',');
    const body = rows.map(r => Object.values(r).map(esc).join(',')).join('\n');
    const blob = new Blob([header + '\n' + body], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  };
  const Skeleton = ({ w, h, r, style }) => (
    <div style={{ width: w || '100%', height: h || 14, borderRadius: r || 8, background: 'linear-gradient(90deg, var(--border) 25%, rgba(224,170,62,0.08) 50%, var(--border) 75%)', backgroundSize: '200% 100%', animation: 'shimmer 1.5s ease-in-out infinite', ...style }} />
  );
  const SkeletonCard = ({ children }) => (
    <div style={{ ...S.card }}>{children}</div>
  );

  if (loading) return (
    <div style={{ padding:'2rem', maxWidth:1100, margin:'0 auto' }}>
      <div style={{ display:'flex', justifyContent:'space-between', marginBottom:20 }}>
        <div><Skeleton w={220} h={24} /><Skeleton w={160} h={14} style={{ marginTop:8 }} /></div>
        <Skeleton w={100} h={32} r={8} />
      </div>
      <div style={{ display:'flex', gap:8, marginBottom:20 }}>{[80,80,90,70].map((w,i)=><Skeleton key={i} w={w} h={28} r={20} />)}</div>
      <div style={{ display:'flex', gap:2, marginBottom:20 }}>{[90,110,120,110,120,80].map((w,i)=><Skeleton key={i} w={w} h={34} r={0} />)}</div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:16 }}>
        {[0,1,2,3].map(i => <SkeletonCard key={i}><div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:12 }}><Skeleton w={38} h={38} r={10} /><Skeleton w={100} h={12} /></div><Skeleton w={60} h={28} /><Skeleton w={50} h={10} style={{ marginTop:6 }} /></SkeletonCard>)}
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12, marginBottom:16 }}>
        {[0,1,2].map(i => <SkeletonCard key={i}><div style={{ display:'flex', alignItems:'center', gap:12 }}><Skeleton w={18} h={18} r={4} /><div><Skeleton w={50} h={24} /><Skeleton w={70} h={10} style={{ marginTop:4 }} /></div></div></SkeletonCard>)}
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'3fr 2fr', gap:16 }}>
        <SkeletonCard><Skeleton w={120} h={14} style={{ marginBottom:16 }} /><div style={{ display:'flex', alignItems:'flex-end', gap:6, height:120 }}>{[40,65,55,80,70,45,90].map((h,i)=><Skeleton key={i} w={36} h={h} r={4} style={{ flex:1 }} />)}</div></SkeletonCard>
        <SkeletonCard><Skeleton w={110} h={14} style={{ marginBottom:14 }} />{[0,1,2,3].map(i=><div key={i} style={{ marginBottom:10 }}><Skeleton w={`${90-i*15}%`} h={12} /><Skeleton w={`${80-i*10}%`} h={4} style={{ marginTop:4 }} /></div>)}</SkeletonCard>
      </div>
      <style>{`@keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }`}</style>
    </div>
  );
  return (
    <>
    <div style={{ padding:'2rem', maxWidth:1100, margin:'0 auto' }}>
      <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:4 }}>
        <div>
          <h1 style={{ fontSize:'1.6rem', fontWeight:700, color:'var(--text-primary)', margin:0, display:'flex', alignItems:'center', gap:10 }}>Hawi <span style={{ fontSize:'0.9rem', fontWeight:400, color:'var(--text-dim)' }}>حاوي</span></h1>
          <p style={{ fontSize:'0.875rem', color:'var(--text-muted)', margin:'4px 0 0' }}>Clinic Intelligence · {PERIODS.find(p=>p.key===period)?.label}</p>
        </div>
        <button onClick={() => {
          if (activeTab==='overview') exportCSV(monthData.map(m=>({month:m.month,visits:m.visits})), 'visit-trend.csv');
          else if (activeTab==='appointments') exportCSV((apptStats?.byMonth||[]).map(m=>({month:m.month,count:m.count})), 'appointments.csv');
          else if (activeTab==='prescriptions') exportCSV((rxStats?.byMonth||[]).map(m=>({month:m.month,count:m.count})), 'prescriptions.csv');
          else if (activeTab==='demographics') exportCSV(demographics?.ageBuckets||[], 'demographics.csv');
          else if (activeTab==='investigations') exportCSV((invStats?.byType||[]).map(t=>({type:t.type,count:t.count})), 'investigations.csv');
          else if (activeTab==='revenue') exportCSV((revSummary ? [{total:revSummary.total,thisMonth:revSummary.thisMonth,pending:revSummary.pending,transactions:revSummary.totalTransactions}] : []), 'revenue.csv');
        }} style={{ display:'flex', alignItems:'center', gap:6, padding:'7px 14px', borderRadius:8, border:'1px solid var(--border)', backgroundColor:'var(--bg-surface)', color:'var(--text-muted)', fontSize:'0.78rem', fontWeight:600, cursor:'pointer' }}>
          <Download size={13} /> Export CSV
        </button>
      </div>
      {error && (
        <div style={{ padding:'12px 16px', backgroundColor: error.startsWith('Failed') ? 'rgba(220,38,38,0.1)' : 'rgba(245,158,11,0.08)', border:`1px solid ${error.startsWith('Failed') ? 'rgba(220,38,38,0.3)' : 'rgba(245,158,11,0.25)'}`, borderRadius:10, marginBottom:16, display:'flex', alignItems:'center', gap:12 }}>
          <AlertCircle size={16} color={error.startsWith('Failed') ? '#fca5a5' : '#f59e0b'} style={{ flexShrink:0 }} />
          <span style={{ flex:1, color: error.startsWith('Failed') ? '#fca5a5' : '#fbbf24', fontSize:'0.82rem' }}>{error}</span>
          <button onClick={fetchAll} style={{ padding:'5px 12px', borderRadius:6, border:'1px solid var(--border)', backgroundColor:'var(--bg-surface)', color:'var(--text-muted)', fontSize:'0.72rem', fontWeight:600, cursor:'pointer', flexShrink:0 }}>Retry</button>
        </div>
      )}
      {filterBar}
      {tabBar}

      {/* ── OVERVIEW ─────────────────────────────── */}
      {activeTab === 'overview' && (<>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:16 }}>
          <StatCard icon={Stethoscope} label="Total Visits" value={overview?.totalVisits||0} sub={`${overview?.todayVisits||0} today`} color="#3b82f6" delta={overview?.delta?.visits} onClick={() => navigate('/visits')} />
          <StatCard icon={Users} label="Connected Patients" value={overview?.totalPatients||0} color="#22c55e" onClick={() => navigate('/connections')} />
          <StatCard icon={Pill} label="Prescriptions" value={overview?.totalPrescriptions||0} color="#a855f7" onClick={() => navigate('/prescriptions')} />
          <StatCard icon={Building2} label="Clinics" value={overview?.totalClinics||0} color="#E0AA3E" onClick={() => navigate('/clinics')} />
        </div>
        {/* Today spotlight */}
        {overview?.todayVisits > 0 || overview?.inProgressVisits > 0 ? (
          <div style={{ ...S.card, marginBottom:16, background:'linear-gradient(135deg,rgba(224,170,62,0.08),rgba(59,130,246,0.06))', borderColor:'rgba(224,170,62,0.25)', display:'flex', alignItems:'center', gap:20, flexWrap:'wrap' }}>
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <div style={{ width:36, height:36, borderRadius:10, backgroundColor:'rgba(224,170,62,0.15)', display:'flex', alignItems:'center', justifyContent:'center' }}><Calendar size={18} color="#E0AA3E" /></div>
              <div><div style={{ fontSize:'0.7rem', color:'var(--text-muted)', fontWeight:600 }}>TODAY</div><div style={{ fontSize:'1.4rem', fontWeight:800, color:'var(--text-primary)', lineHeight:1 }}>{overview?.todayVisits||0} visits</div></div>
            </div>
            <div style={{ width:1, height:36, backgroundColor:'var(--border)' }} />
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <div style={{ width:8, height:8, borderRadius:'50%', backgroundColor:'#f59e0b', boxShadow:'0 0 6px #f59e0b' }} />
              <span style={{ fontSize:'0.85rem', color:'var(--text-primary)', fontWeight:600 }}>{overview?.inProgressVisits||0} in progress</span>
            </div>
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <div style={{ width:8, height:8, borderRadius:'50%', backgroundColor:'#22c55e' }} />
              <span style={{ fontSize:'0.85rem', color:'var(--text-primary)', fontWeight:600 }}>{overview?.completedVisits||0} completed</span>
            </div>
          </div>
        ) : null}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12, marginBottom:16 }}>
          {[{icon:Calendar,c:'#f59e0b',v:overview?.weekVisits||0,l:'This Week'},{icon:Clock,c:'#f59e0b',v:overview?.inProgressVisits||0,l:'In Progress'},{icon:CheckCircle,c:'#22c55e',v:`${overview?.completionRate||0}%`,l:'Completion Rate'}].map(({icon:Icon,c,v,l}) => (
            <div key={l} style={{ ...S.card, display:'flex', alignItems:'center', gap:12 }}>
              <Icon size={18} color={c} /><div><div style={S.val}>{v}</div><div style={S.dim}>{l}</div></div>
            </div>
          ))}
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'3fr 2fr', gap:16, marginBottom:16 }}>
          <div style={S.card}>
            <h3 style={{ margin:'0 0 14px', fontSize:'0.9rem', fontWeight:600, color:'var(--text-primary)', display:'flex', alignItems:'center', gap:8 }}><TrendingUp size={16} color="#3b82f6"/>Visit Trend</h3>
            <ResponsiveContainer width="100%" height={140}>
              <BarChart data={monthData} margin={{ top:0, right:0, left:-30, bottom:0 }}>
                <XAxis dataKey="month" tick={{ fontSize:10, fill:'var(--text-dim)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize:10, fill:'var(--text-dim)' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor:'var(--bg-surface)', border:'1px solid var(--border)', borderRadius:8, fontSize:'0.8rem' }} />
                <Bar dataKey="visits" radius={[4,4,0,0]} fill="#3b82f6" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div style={S.card}>
            <h3 style={{ margin:'0 0 12px', fontSize:'0.9rem', fontWeight:600, color:'var(--text-primary)', display:'flex', alignItems:'center', gap:8 }}><Activity size={16} color="#f59e0b"/>Top Diagnoses</h3>
            {diagnoses.length === 0 ? <span style={S.dim}>No data yet</span> : <BarList items={diagnoses.slice(0,7)} color="linear-gradient(90deg,#f59e0b,#E0AA3E)" />}
          </div>
        </div>
        <div style={S.card}>
          <h3 style={{ margin:'0 0 12px', fontSize:'0.9rem', fontWeight:600, color:'var(--text-primary)', display:'flex', alignItems:'center', gap:8 }}><Clock size={16} color="#64748b"/>Recent Activity</h3>
          {activity.length === 0
            ? <EmptyState icon={Clock} title="No recent visits" sub="Start your first visit to see activity here." />
            : activity.slice(0, activityLimit).map((v,i) => (
            <div key={i} onClick={() => navigate(`/visits/${v.id}`)} style={{ display:'flex', alignItems:'center', gap:12, padding:'9px 10px', borderRadius:8, cursor:'pointer', marginBottom:2 }}
              onMouseEnter={e => e.currentTarget.style.backgroundColor='var(--bg-page)'}
              onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
              <div style={{ width:8, height:8, borderRadius:'50%', backgroundColor: v.status==='COMPLETED' ? '#22c55e' : '#f59e0b', flexShrink:0 }} />
              <div style={{ flex:1, minWidth:0 }}>
                <span style={{ fontSize:'0.83rem', fontWeight:600, color:'var(--text-primary)' }}>{v.chiefComplaint||'Visit'}</span>
                <span style={{ fontSize:'0.76rem', color:'var(--text-muted)', marginLeft:8 }}>{v.patientName}</span>
                {v.clinicName && <span style={{ fontSize:'0.68rem', color:'var(--text-dim)', marginLeft:6 }}>· {v.clinicName}</span>}
              </div>
              <span style={{ fontSize:'0.7rem', color:'var(--text-dim)', flexShrink:0 }}>{new Date(v.visitDate).toLocaleDateString()}</span>
              <ChevronRight size={13} color="var(--text-dim)" />
            </div>
          ))}
          {activity.length > activityLimit && (
            <button onClick={() => setActivityLimit(l => l + 20)} style={{ width:'100%', marginTop:8, padding:'8px', borderRadius:8, border:'1px solid var(--border)', backgroundColor:'transparent', color:'var(--text-muted)', fontSize:'0.78rem', fontWeight:600, cursor:'pointer' }}>
              Load more ({activity.length - activityLimit} remaining)
            </button>
          )}
        </div>
      </>)}


      {/* ── APPOINTMENTS ─────────────────────────── */}
      {activeTab === 'appointments' && (<>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:12, marginBottom:16 }}>
          <StatCard icon={CalendarCheck} label="Total Appointments" value={apptStats?.total||0} color="#3b82f6" />
          <StatCard icon={Calendar} label="Upcoming" value={apptStats?.upcoming?.total||0} sub={`${apptStats?.upcoming?.confirmed||0} confirmed`} color="#E0AA3E" />
          <StatCard icon={CheckCircle} label="Completed" value={apptStats?.completed||0} sub={`${apptStats?.completionRate||0}% rate`} color="#22c55e" />
          <StatCard icon={TrendingDown} label="No-Shows" value={apptStats?.noShow||0} sub={`${apptStats?.noShowRate||0}% rate`} color="#ef4444" />
          <StatCard icon={Calendar} label="Cancelled" value={apptStats?.cancelled||0} sub={`${apptStats?.cancellationRate||0}% rate`} color="#f59e0b" />
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
          <div style={S.card}>
            <h3 style={{ margin:'0 0 14px', fontSize:'0.9rem', fontWeight:600, color:'var(--text-primary)', display:'flex', alignItems:'center', gap:8 }}><TrendingUp size={16} color="#3b82f6"/>Monthly Appointments</h3>
            <ResponsiveContainer width="100%" height={140}>
              <BarChart data={apptStats?.byMonth||[]} margin={{ top:0, right:0, left:-30, bottom:0 }}>
                <XAxis dataKey="month" tick={{ fontSize:10, fill:'var(--text-dim)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize:10, fill:'var(--text-dim)' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor:'var(--bg-surface)', border:'1px solid var(--border)', borderRadius:8, fontSize:'0.8rem' }} />
                <Bar dataKey="count" radius={[4,4,0,0]} fill="#3b82f6" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div style={S.card}>
            <h3 style={{ margin:'0 0 12px', fontSize:'0.9rem', fontWeight:600, color:'var(--text-primary)' }}>Peak Hours</h3>
            {(apptStats?.peakHours||[]).length === 0 ? <span style={S.dim}>No data</span> : (
              <div style={{ display:'flex', flexDirection:'column', gap:7 }}>
                {(apptStats?.peakHours||[]).slice(0,6).map((h,i) => {
                  const max = apptStats.peakHours[0]?.count||1;
                  return (<div key={i}><div style={{ display:'flex', justifyContent:'space-between', fontSize:'0.76rem', marginBottom:2 }}><span style={{ color:'var(--text-primary)', fontWeight:500 }}>{h.hour}</span><span style={{ color:'var(--text-muted)' }}>{h.count}</span></div><div style={{ height:4, borderRadius:2, backgroundColor:'var(--bg-page)' }}><div style={{ height:'100%', borderRadius:2, background:'linear-gradient(90deg,#3b82f6,#6366f1)', width:`${(h.count/max)*100}%`, transition:'width 500ms' }} /></div></div>);
                })}
              </div>
            )}
          </div>
        </div>
        <div style={S.card}>
          <h3 style={{ margin:'0 0 12px', fontSize:'0.9rem', fontWeight:600, color:'var(--text-primary)' }}>Busiest Days</h3>
          <div style={{ display:'flex', gap:10, flexWrap:'wrap' }}>
            {(apptStats?.peakDays||[]).map((d,i) => (
              <div key={i} style={{ backgroundColor:'var(--bg-page)', borderRadius:10, padding:'10px 16px', textAlign:'center', minWidth:80 }}>
                <div style={{ fontSize:'1.3rem', fontWeight:800, color:'#3b82f6' }}>{d.count}</div>
                <div style={{ fontSize:'0.7rem', color:'var(--text-muted)', marginTop:2 }}>{d.day.slice(0,3)}</div>
              </div>
            ))}
          </div>
        </div>
      </>)}

      {/* ── DEMOGRAPHICS ─────────────────────────── */}
      {activeTab === 'demographics' && (<>
        <div style={{ marginBottom:16 }}><StatCard icon={UserCheck} label="Patients with Profiles" value={demographics?.total||0} color="#22c55e" /></div>
        <div style={S.card}>
          <h3 style={{ margin:'0 0 14px', fontSize:'0.9rem', fontWeight:600, color:'var(--text-primary)', display:'flex', alignItems:'center', gap:8 }}><Heart size={15} color="#ef4444"/>Age Distribution</h3>
          <ResponsiveContainer width="100%" height={140}>
            <BarChart data={demographics?.ageBuckets||[]} margin={{ top:0, right:0, left:-30, bottom:0 }}>
              <XAxis dataKey="label" tick={{ fontSize:10, fill:'var(--text-dim)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize:10, fill:'var(--text-dim)' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ backgroundColor:'var(--bg-surface)', border:'1px solid var(--border)', borderRadius:8, fontSize:'0.8rem' }} />
              <Bar dataKey="count" radius={[4,4,0,0]}>
                {(demographics?.ageBuckets||[]).map((_,i) => <Cell key={i} fill={['#3b82f6','#22c55e','#f59e0b','#ef4444','#a855f7','#64748b'][i%6]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginTop:16 }}>
          <div style={S.card}>
            <h3 style={{ margin:'0 0 14px', fontSize:'0.85rem', fontWeight:600, color:'var(--text-primary)' }}>Gender Distribution</h3>
            {Object.keys(demographics?.genderDist||{}).length === 0
              ? <EmptyState icon={Users} title="No gender data" sub="Gender is recorded when patients complete their profiles." />
              : <DonutChart data={Object.entries(demographics?.genderDist||{}).map(([k,v])=>({label:k.toLowerCase(),value:v}))} colors={['#3b82f6','#ec4899','#f59e0b','#64748b']} />}
          </div>
          <div style={S.card}>
            <h3 style={{ margin:'0 0 12px', fontSize:'0.85rem', fontWeight:600, color:'var(--text-primary)', display:'flex', alignItems:'center', gap:6 }}><Droplet size={13} color="#ef4444"/>Blood Type</h3>
            {Object.keys(demographics?.bloodTypes||{}).length === 0
              ? <EmptyState icon={Droplet} title="No blood type data" sub="Blood type is recorded in patient health profiles." />
              : (
              <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                {Object.entries(demographics?.bloodTypes||{}).sort((a,b)=>b[1]-a[1]).map(([type,count]) => {
                  const max = Math.max(...Object.values(demographics?.bloodTypes||{}),1);
                  return (<div key={type}><div style={{ display:'flex', justifyContent:'space-between', fontSize:'0.76rem', marginBottom:3 }}><span style={{ fontWeight:600, color:'var(--text-primary)' }}>{type}</span><span style={{ color:'var(--text-muted)' }}>{count}</span></div><div style={{ height:5, borderRadius:3, backgroundColor:'var(--border)' }}><div style={{ height:'100%', borderRadius:3, backgroundColor:'#ef4444', width:`${(count/max)*100}%`, transition:'width 500ms' }} /></div></div>);
                })}
              </div>
            )}
          </div>
        </div>
        {/* Conditions Prevalence */}
        {conditions.length > 0 && (
          <div style={{ ...S.card, marginTop:16 }}>
            <h3 style={{ margin:'0 0 12px', fontSize:'0.85rem', fontWeight:600, color:'var(--text-primary)', display:'flex', alignItems:'center', gap:6 }}><Activity size={14} color="#a855f7"/>Top Conditions (ICD)</h3>
            <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
              {conditions.map((c,i) => {
                const max = conditions[0]?.patientCount||1;
                return (
                  <div key={i}>
                    <div style={{ display:'flex', justifyContent:'space-between', fontSize:'0.76rem', marginBottom:3 }}>
                      <span style={{ color:'var(--text-primary)', fontWeight:500, flex:1, marginRight:8, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{c.label}</span>
                      <span style={{ color:'var(--text-muted)', flexShrink:0 }}>{c.patientCount} pts</span>
                    </div>
                    <div style={{ height:4, borderRadius:2, backgroundColor:'var(--bg-page)' }}>
                      <div style={{ height:'100%', borderRadius:2, background:'linear-gradient(90deg,#a855f7,#3b82f6)', width:`${(c.patientCount/max)*100}%`, transition:'width 500ms' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </>)}

      {/* ── PRESCRIPTIONS ────────────────────────── */}
      {activeTab === 'prescriptions' && (<>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12, marginBottom:16 }}>
          <StatCard icon={Pill} label="Total Prescriptions" value={rxStats?.total||0} color="#a855f7" />
          <StatCard icon={CheckCircle} label="Sent to Patients" value={rxStats?.statusDist?.SENT||0} sub={`${rxStats?.total ? Math.round(((rxStats?.statusDist?.SENT||0)/rxStats.total)*100) : 0}% sent`} color="#22c55e" />
          <StatCard icon={Pill} label="Top Medication" value={(rxStats?.topMedications||[])[0]?.name||'—'} sub={`${(rxStats?.topMedications||[])[0]?.count||0} Rx`} color="#E0AA3E" />
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'3fr 2fr', gap:16, marginBottom:16 }}>
          <div style={S.card}>
            <h3 style={{ margin:'0 0 14px', fontSize:'0.9rem', fontWeight:600, color:'var(--text-primary)', display:'flex', alignItems:'center', gap:8 }}><TrendingUp size={15} color="#a855f7"/>Prescriptions per Month</h3>
            <ResponsiveContainer width="100%" height={140}>
              <BarChart data={rxStats?.byMonth||[]} margin={{ top:0, right:0, left:-30, bottom:0 }}>
                <XAxis dataKey="month" tick={{ fontSize:10, fill:'var(--text-dim)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize:10, fill:'var(--text-dim)' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor:'var(--bg-surface)', border:'1px solid var(--border)', borderRadius:8, fontSize:'0.8rem' }} />
                <Bar dataKey="count" radius={[4,4,0,0]} fill="#a855f7" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div style={S.card}>
            <h3 style={{ margin:'0 0 12px', fontSize:'0.85rem', fontWeight:600, color:'var(--text-primary)' }}>Status Distribution</h3>
            <DonutChart data={Object.entries(rxStats?.statusDist||{}).map(([k,v])=>({label:k.toLowerCase(),value:v}))} colors={['#f59e0b','#3b82f6','#22c55e']} />
          </div>
        </div>
        <div style={S.card}>
          <h3 style={{ margin:'0 0 12px', fontSize:'0.85rem', fontWeight:600, color:'var(--text-primary)' }}>Top Medications</h3>
          {(rxStats?.topMedications||[]).length === 0 ? <span style={S.dim}>No data</span> : <BarList items={rxStats.topMedications} color="linear-gradient(90deg,#a855f7,#E0AA3E)" />}
        </div>
      </>)}

      {activeTab === 'investigations' && (<>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12, marginBottom:16 }}>
          <StatCard icon={Microscope} label="Total Investigations" value={invStats?.total||0} color="#06b6d4" />
          <StatCard icon={CheckCircle} label="Completed" value={invStats?.completed||0} sub={`${invStats?.completionRate||0}% completion`} color="#22c55e" />
          <StatCard icon={FlaskConical} label="Pending / In Progress" value={(invStats?.total||0)-(invStats?.completed||0)} color="#f59e0b" />
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'3fr 2fr', gap:16, marginBottom:16 }}>
          <div style={S.card}>
            <h3 style={{ margin:'0 0 14px', fontSize:'0.9rem', fontWeight:600, color:'var(--text-primary)', display:'flex', alignItems:'center', gap:8 }}><TrendingUp size={15} color="#06b6d4"/>Monthly Trend</h3>
            {(invStats?.byMonth||[]).every(m=>m.count===0)
              ? <EmptyState icon={Microscope} title="No investigations yet" sub="Order lab tests and imaging from within a visit." />
              : <ResponsiveContainer width="100%" height={140}>
                  <BarChart data={invStats?.byMonth||[]} margin={{ top:0, right:0, left:-30, bottom:0 }}>
                    <XAxis dataKey="month" tick={{ fontSize:10, fill:'var(--text-dim)' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize:10, fill:'var(--text-dim)' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor:'var(--bg-surface)', border:'1px solid var(--border)', borderRadius:8, fontSize:'0.8rem' }} />
                    <Bar dataKey="count" radius={[4,4,0,0]} fill="#06b6d4" />
                  </BarChart>
                </ResponsiveContainer>}
          </div>
          <div style={S.card}>
            <h3 style={{ margin:'0 0 12px', fontSize:'0.85rem', fontWeight:600, color:'var(--text-primary)' }}>Status Distribution</h3>
            {Object.keys(invStats?.byStatus||{}).length === 0
              ? <EmptyState icon={FlaskConical} title="No data" />
              : <DonutChart data={Object.entries(invStats?.byStatus||{}).map(([k,v])=>({label:k.toLowerCase().replace('_',' '),value:v}))} colors={['#f59e0b','#3b82f6','#22c55e','#ef4444']} />}
          </div>
        </div>
        <div style={S.card}>
          <h3 style={{ margin:'0 0 12px', fontSize:'0.85rem', fontWeight:600, color:'var(--text-primary)' }}>By Investigation Type</h3>
          {(invStats?.byType||[]).length === 0
            ? <EmptyState icon={Microscope} title="No investigations ordered yet" sub="Types appear here once labs or imaging are ordered during visits." />
            : <BarList items={(invStats?.byType||[]).map(t=>({diagnosis:t.type,count:t.count}))} color="linear-gradient(90deg,#06b6d4,#3b82f6)" />}
        </div>
      </>)}

      {/* ── REVENUE ──────────────────────────────── */}
      {activeTab === 'revenue' && (<>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:16 }}>
          <StatCard icon={DollarSign} label="Total Revenue" value={`${(revSummary?.total||0).toLocaleString()} EGP`} color="#22c55e" />
          <StatCard icon={CreditCard} label="This Month" value={`${(revSummary?.thisMonth||0).toLocaleString()} EGP`} color="#3b82f6" />
          <StatCard icon={AlertCircle} label="Pending" value={`${(revSummary?.pending||0).toLocaleString()} EGP`} color="#f59e0b" />
          <StatCard icon={CheckCircle} label="Avg Transaction" value={`${(revSummary?.averageTransaction||0).toLocaleString()} EGP`} sub={`${revSummary?.totalTransactions||0} transactions`} color="#E0AA3E" />
        </div>
        <RevenueChart period={period} clinicId={clinicId} />
      </>
      )}
    </div>
    <HawiChat period={period} clinicId={clinicId} />
    </>
  );

};

export default ClinicAnalyticsPage;

