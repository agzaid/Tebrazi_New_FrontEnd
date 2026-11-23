import React, { useState } from 'react';
import { Plus, Trash2, X, ChevronDown, ChevronUp, Activity } from 'lucide-react';
import toast from '../utils/toast';

const PRESETS = [
    {
        id: 'blood_pressure', name: 'Blood Pressure', type: 'dual',
        unit: 'mmHg', icon: '🩸', color: '#ef4444',
        fields: [
            { key: 'value',  label: 'Systolic',        placeholder: '120', suffix: '' },
            { key: 'value2', label: 'Diastolic',        placeholder: '80',  suffix: '' },
            { key: 'pulse',  label: 'Pulse (optional)', placeholder: '72',  suffix: 'bpm', optional: true },
        ],
        contexts: ['Morning','Evening','Night','Random'],
        display: (r) => r.value && r.value2 ? `${r.value}/${r.value2}` : r.value || '—',
        status: (r) => {
            const s = Number(r?.value), d = Number(r?.value2);
            if (!s || !d) return 'normal';
            if (s >= 140 || d >= 90) return 'high';
            if (s >= 130 || d >= 80) return 'elevated';
            return 'normal';
        },
    },
    {
        id: 'glucose', name: 'Blood Glucose', type: 'single',
        unit: 'mg/dL', icon: '💉', color: '#E0AA3E',
        fields: [{ key: 'value', label: 'Glucose', placeholder: '100', suffix: 'mg/dL' }],
        contexts: ['Fasting','After meal','Bedtime','Random'],
        display: (r) => r.value ? `${r.value} mg/dL` : '—',
        status: (r, ctx) => {
            const v = Number(r?.value);
            if (!v) return 'normal';
            if (ctx === 'Fasting') return v >= 126 ? 'high' : v >= 100 ? 'elevated' : 'normal';
            return v >= 200 ? 'high' : v >= 140 ? 'elevated' : 'normal';
        },
    },
    {
        id: 'water', name: 'Water Intake', type: 'single',
        unit: 'L', icon: '💧', color: '#3b82f6',
        fields: [{ key: 'value', label: 'Amount', placeholder: '0.5', suffix: 'L' }],
        contexts: [],
        display: (r) => r.value ? `${r.value} L` : '—',
        status: () => 'normal',
    },
    {
        id: 'weight', name: 'Weight', type: 'single',
        unit: 'kg', icon: '⚖️', color: '#8b5cf6',
        fields: [{ key: 'value', label: 'Weight', placeholder: '70', suffix: 'kg' }],
        contexts: ['Morning','Evening'],
        display: (r) => r.value ? `${r.value} kg` : '—',
        status: () => 'normal',
    },
    {
        id: 'heart_rate', name: 'Heart Rate', type: 'single',
        unit: 'bpm', icon: '❤️', color: '#f43f5e',
        fields: [{ key: 'value', label: 'Heart Rate', placeholder: '72', suffix: 'bpm' }],
        contexts: ['Resting','After activity'],
        display: (r) => r.value ? `${r.value} bpm` : '—',
        status: (r) => {
            const v = Number(r?.value);
            if (!v) return 'normal';
            if (v > 100 || v < 50) return 'high';
            if (v > 90 || v < 55) return 'elevated';
            return 'normal';
        },
    },
    {
        id: 'temperature', name: 'Temperature', type: 'single',
        unit: '°C', icon: '🌡️', color: '#f59e0b',
        fields: [{ key: 'value', label: 'Temperature', placeholder: '36.6', suffix: '°C' }],
        contexts: ['Morning','Evening','Night'],
        display: (r) => r.value ? `${r.value} °C` : '—',
        status: (r) => {
            const v = Number(r?.value);
            if (!v) return 'normal';
            if (v >= 38 || v < 35) return 'high';
            if (v >= 37.5 || v < 36) return 'elevated';
            return 'normal';
        },
    },
];

const CUSTOM_PRESET = {
    id: 'custom', name: '', type: 'single', unit: '', icon: '📊', color: '#22c55e',
    fields: [{ key: 'value', label: 'Value', placeholder: '0', suffix: '' }],
    contexts: [],
    display: (r, card) => r.value ? `${r.value}${card?.unit ? ' ' + card.unit : ''}` : r.textValue || '—',
    status: () => 'normal',
};

const STATUS = {
    normal:   { color: '#22c55e', label: '✓' },
    elevated: { color: '#f59e0b', label: '⚠' },
    high:     { color: '#ef4444', label: '↑' },
};

const COLORS = ['#E0AA3E','#22c55e','#3b82f6','#ef4444','#8b5cf6','#f43f5e','#f59e0b','#14b8a6'];
const ICONS  = ['📊','🩸','💉','💧','⚖️','❤️','🌡️','🧪','💊','🏃','😴','🧠','👁️','🦷','🫁','🫀','📏','🍽️'];

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2,6); }
function getUserId() { try { return JSON.parse(localStorage.getItem('user'))?.id || 'guest'; } catch { return 'guest'; } }

export default function HealthCardsSection({ compact = false }) {
    const userId = getUserId();
    const CARDS_KEY    = `tebrazi_hcards_${userId}`;
    const READINGS_KEY = `tebrazi_hreadings_${userId}`;

    const load = (key, fb) => { try { return JSON.parse(localStorage.getItem(key)) ?? fb; } catch { return fb; } };

    const [cards,    setCards]    = useState(() => load(CARDS_KEY, []));
    const [readings, setReadings] = useState(() => load(READINGS_KEY, {}));
    const [modal,    setModal]    = useState(null);
    const [preset,   setPreset]   = useState(null);
    const [cfg,      setCfg]      = useState({});
    const [logId,    setLogId]    = useState(null);
    const [logForm,  setLogForm]  = useState({});
    const [expanded, setExpanded] = useState(null);

    const saveCards    = c => { setCards(c);    localStorage.setItem(CARDS_KEY,    JSON.stringify(c)); };
    const saveReadings = r => { setReadings(r); localStorage.setItem(READINGS_KEY, JSON.stringify(r)); };

    const getPreset  = card => PRESETS.find(p => p.id === card.preset) || CUSTOM_PRESET;
    const getHistory = cid  => ((readings[cid] || []).slice().sort((a,b) => new Date(b.loggedAt) - new Date(a.loggedAt)));
    const getLatest  = cid  => getHistory(cid)[0] || null;
    const getTrend   = cid  => {
        const h = getHistory(cid);
        if (h.length < 2) return 'new';
        const a = Number(h[0].value), b = Number(h[1].value);
        if (isNaN(a) || isNaN(b)) return 'same';
        return a > b ? 'up' : a < b ? 'down' : 'same';
    };
    const getStatus = (card, r) => {
        if (!r) return 'normal';
        const p = getPreset(card);
        return (p.status ? p.status(r, r.context) : 'normal') || 'normal';
    };

    const pickPreset = p => {
        setPreset(p);
        setCfg({ name: p.name, unit: p.unit || '', icon: p.icon, color: p.color });
        setModal('add-cfg');
    };

    const confirmAddCard = () => {
        if (!cfg.name?.trim()) { toast.error('Card name is required'); return; }
        const card = { id: uid(), preset: preset.id, name: cfg.name.trim(), unit: cfg.unit || '', icon: cfg.icon || '📊', color: cfg.color || '#22c55e', type: preset.type || 'single', createdAt: new Date().toISOString() };
        saveCards([...cards, card]);
        setModal(null);
        toast.success(`"${card.name}" added!`);
    };

    const deleteCard = cid => {
        if (!window.confirm('Delete this card and all its readings?')) return;
        saveCards(cards.filter(c => c.id !== cid));
        const r = { ...readings }; delete r[cid]; saveReadings(r);
        if (expanded === cid) setExpanded(null);
    };

    const openLog = cid => { setLogId(cid); setLogForm({}); setModal('log'); };

    const saveReading = () => {
        if (!logForm.value && !logForm.textValue) { toast.error('Enter a value'); return; }
        const entry = { id: uid(), ...logForm, loggedAt: new Date().toISOString() };
        const updated = { ...readings, [logId]: [entry, ...(readings[logId] || [])] };
        saveReadings(updated);
        setModal(null);
        toast.success('Reading logged!');
    };

    const deleteReading = (cid, rid) => {
        saveReadings({ ...readings, [cid]: (readings[cid] || []).filter(r => r.id !== rid) });
    };

    const logCard   = cards.find(c => c.id === logId);
    const logPreset = logCard ? getPreset(logCard) : null;

    const inputStyle = (color) => ({
        width: '100%', padding: '11px 12px', borderRadius: '8px',
        border: `1px solid ${color ? color + '50' : 'var(--border)'}`,
        background: 'var(--bg-input,var(--bg-surface))', color: 'var(--text-primary)',
        fontSize: '1rem', fontWeight: '600', outline: 'none', boxSizing: 'border-box',
    });

    const labelStyle = { display: 'block', fontSize: '0.73rem', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '5px' };

    return (
        <div>
            {!compact && (
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'16px' }}>
                    <h2 style={{ margin:0, fontSize:'1.1rem', fontWeight:'600', color:'var(--text-primary)', display:'flex', alignItems:'center', gap:'8px' }}>
                        <Activity size={20} color="#E0AA3E" />
                        My Health Cards
                        {cards.length > 0 && <span style={{ fontSize:'0.72rem', color:'var(--text-muted)', fontWeight:400 }}>({cards.length})</span>}
                    </h2>
                    <button onClick={() => setModal('add-pick')}
                        style={{ display:'flex', alignItems:'center', gap:'4px', padding:'7px 14px', borderRadius:'8px', border:'none', backgroundColor:'#E0AA3E', color:'#000', fontSize:'0.82rem', fontWeight:'700', cursor:'pointer' }}>
                        <Plus size={14}/> Add Card
                    </button>
                </div>
            )}

            {cards.length === 0 && (
                <div style={{ textAlign:'center', padding: compact ? '18px' : '36px 20px', borderRadius:'12px', border:'2px dashed var(--border)' }}>
                    <div style={{ fontSize:'2rem', marginBottom:'8px' }}>📊</div>
                    <div style={{ fontSize:'0.9rem', fontWeight:'600', color:'var(--text-primary)', marginBottom:'4px' }}>No health cards yet</div>
                    <div style={{ fontSize:'0.78rem', color:'var(--text-muted)', marginBottom:'14px' }}>Track blood pressure, glucose, water, or anything you care about</div>
                    <button onClick={() => setModal('add-pick')}
                        style={{ padding:'8px 20px', borderRadius:'8px', border:'none', backgroundColor:'#E0AA3E', color:'#000', fontWeight:'700', cursor:'pointer', fontSize:'0.85rem' }}>
                        + Add First Card
                    </button>
                </div>
            )}

            {cards.length > 0 && (
                <div style={{ display:'grid', gridTemplateColumns: compact ? 'repeat(auto-fill,minmax(150px,1fr))' : 'repeat(auto-fill,minmax(200px,1fr))', gap:'12px' }}>
                    {cards.map(card => {
                        const latest  = getLatest(card.id);
                        const p       = getPreset(card);
                        const trend   = getTrend(card.id);
                        const status  = getStatus(card, latest);
                        const sc      = STATUS[status].color;
                        const isOpen  = expanded === card.id;
                        const history = getHistory(card.id);
                        return (
                            <div key={card.id} style={{ borderRadius:'14px', backgroundColor:'var(--bg-surface)', border:`1px solid ${isOpen ? card.color+'50' : 'var(--border)'}`, overflow:'hidden', transition:'border-color 200ms' }}>
                                <div style={{ padding:'14px 14px 10px', background:`linear-gradient(135deg,${card.color}12,${card.color}03)` }}>
                                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
                                        <div style={{ display:'flex', alignItems:'center', gap:'7px' }}>
                                            <span style={{ fontSize:'1.4rem' }}>{card.icon}</span>
                                            <div>
                                                <div style={{ fontSize:'0.78rem', fontWeight:'700', color:'var(--text-primary)', lineHeight:1.2 }}>{card.name}</div>
                                                {latest && <div style={{ fontSize:'0.6rem', color:'var(--text-muted)', marginTop:'1px' }}>{new Date(latest.loggedAt).toLocaleDateString('en-US',{month:'short',day:'numeric'})}</div>}
                                            </div>
                                        </div>
                                        <button onClick={() => deleteCard(card.id)} style={{ background:'none', border:'none', color:'var(--text-dim)', cursor:'pointer', padding:'2px', opacity:0.4, lineHeight:1, transition:'all 150ms' }}
                                            onMouseEnter={e=>{e.currentTarget.style.opacity='1';e.currentTarget.style.color='#ef4444';}}
                                            onMouseLeave={e=>{e.currentTarget.style.opacity='0.4';e.currentTarget.style.color='var(--text-dim)';}}>
                                            <Trash2 size={12}/>
                                        </button>
                                    </div>
                                    <div style={{ marginTop:'10px' }}>
                                        {latest ? (
                                            <div style={{ display:'flex', alignItems:'baseline', gap:'5px', flexWrap:'wrap' }}>
                                                <span style={{ fontSize:'1.55rem', fontWeight:'800', color:sc, lineHeight:1 }}>{p.display ? p.display(latest, card) : latest.value || '—'}</span>
                                                <span style={{ fontSize:'0.65rem', color:sc, fontWeight:'700' }}>{STATUS[status].label}</span>
                                                {trend !== 'new' && <span style={{ fontSize:'0.85rem', color: trend==='up'?'#ef4444':trend==='down'?'#22c55e':'var(--text-muted)' }}>{trend==='up'?'↑':trend==='down'?'↓':'→'}</span>}
                                            </div>
                                        ) : <div style={{ fontSize:'0.8rem', color:'var(--text-dim)', fontStyle:'italic' }}>No readings yet</div>}
                                        {latest?.context && <div style={{ fontSize:'0.62rem', color:'var(--text-muted)', marginTop:'2px' }}>{latest.context}</div>}
                                        {latest?.pulse   && <div style={{ fontSize:'0.62rem', color:'var(--text-muted)' }}>Pulse {latest.pulse} bpm</div>}
                                    </div>
                                </div>

                                <div style={{ display:'flex', borderTop:'1px solid var(--border)' }}>
                                    <button onClick={() => openLog(card.id)} style={{ flex:1, padding:'8px', border:'none', background:'none', color:card.color, fontSize:'0.75rem', fontWeight:'700', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:'3px' }}>
                                        <Plus size={13}/> Log
                                    </button>
                                    <div style={{ width:'1px', background:'var(--border)' }}/>
                                    <button onClick={() => setExpanded(isOpen ? null : card.id)} style={{ flex:1, padding:'8px', border:'none', background:'none', color:'var(--text-muted)', fontSize:'0.72rem', fontWeight:'600', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:'3px' }}>
                                        {isOpen ? <><ChevronUp size={13}/> Hide</> : <><ChevronDown size={13}/> History ({history.length})</>}
                                    </button>
                                </div>

                                {isOpen && (
                                    <div style={{ borderTop:'1px solid var(--border)', maxHeight:'200px', overflowY:'auto' }}>
                                        {history.length === 0 ? (
                                            <div style={{ padding:'16px', textAlign:'center', color:'var(--text-dim)', fontSize:'0.78rem' }}>No readings yet</div>
                                        ) : history.map(r => {
                                            const rs = getStatus(card, r);
                                            return (
                                                <div key={r.id} style={{ display:'flex', alignItems:'center', gap:'8px', padding:'8px 12px', borderBottom:'1px solid var(--border)' }}>
                                                    <div style={{ flex:1, minWidth:0 }}>
                                                        <div style={{ display:'flex', alignItems:'center', gap:'6px', flexWrap:'wrap' }}>
                                                            <span style={{ fontSize:'0.88rem', fontWeight:'700', color:STATUS[rs].color }}>{p.display ? p.display(r, card) : r.value || '—'}</span>
                                                            {r.pulse   && <span style={{ fontSize:'0.62rem', color:'var(--text-muted)' }}>· {r.pulse} bpm</span>}
                                                            {r.context && <span style={{ fontSize:'0.62rem', color:'var(--text-muted)' }}>· {r.context}</span>}
                                                        </div>
                                                        <div style={{ fontSize:'0.63rem', color:'var(--text-dim)', marginTop:'1px' }}>
                                                            {new Date(r.loggedAt).toLocaleDateString('en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}
                                                            {r.note && ` · ${r.note}`}
                                                        </div>
                                                    </div>
                                                    <button onClick={() => deleteReading(card.id, r.id)} style={{ background:'none', border:'none', color:'var(--text-dim)', cursor:'pointer', padding:'2px', opacity:0.4, flexShrink:0, transition:'all 150ms' }}
                                                        onMouseEnter={e=>{e.currentTarget.style.opacity='1';e.currentTarget.style.color='#ef4444';}}
                                                        onMouseLeave={e=>{e.currentTarget.style.opacity='0.4';e.currentTarget.style.color='var(--text-dim)';}}>
                                                        <X size={12}/>
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {!compact && (
                        <button onClick={() => setModal('add-pick')} style={{ borderRadius:'14px', border:'2px dashed var(--border)', background:'none', cursor:'pointer', padding:'20px', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:'6px', color:'var(--text-muted)', minHeight:'130px', transition:'all 150ms' }}
                            onMouseEnter={e=>{e.currentTarget.style.borderColor='#E0AA3E';e.currentTarget.style.color='#E0AA3E';}}
                            onMouseLeave={e=>{e.currentTarget.style.borderColor='var(--border)';e.currentTarget.style.color='var(--text-muted)';}}>
                            <Plus size={20}/><span style={{ fontSize:'0.78rem', fontWeight:'600' }}>Add Card</span>
                        </button>
                    )}
                </div>
            )}

            {/* ── Modals ── */}
            {modal && (
                <div style={{ position:'fixed', inset:0, backgroundColor:'rgba(0,0,0,0.65)', zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center', padding:'16px' }}
                    onClick={e => { if (e.target === e.currentTarget) setModal(null); }}>
                    <div style={{ backgroundColor:'var(--bg-surface)', borderRadius:'18px', padding:'26px', width:'100%', maxWidth: modal==='log'?'380px':'500px', border:'1px solid var(--border)', maxHeight:'90vh', overflowY:'auto' }}>

                        {modal === 'add-pick' && (
                            <>
                                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'18px' }}>
                                    <h3 style={{ margin:0, fontSize:'1.05rem', fontWeight:'700', color:'var(--text-primary)' }}>Choose Card Type</h3>
                                    <button onClick={()=>setModal(null)} style={{ background:'none', border:'none', color:'var(--text-muted)', cursor:'pointer', fontSize:'1.5rem', lineHeight:1, padding:'0 4px' }}>×</button>
                                </div>
                                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'10px' }}>
                                    {PRESETS.map(p => (
                                        <button key={p.id} onClick={() => pickPreset(p)} style={{ padding:'14px', borderRadius:'12px', border:`1px solid ${p.color}30`, background:`${p.color}08`, cursor:'pointer', display:'flex', alignItems:'center', gap:'10px', textAlign:'left', transition:'border-color 150ms' }}
                                            onMouseEnter={e=>e.currentTarget.style.borderColor=p.color}
                                            onMouseLeave={e=>e.currentTarget.style.borderColor=p.color+'30'}>
                                            <span style={{ fontSize:'1.5rem' }}>{p.icon}</span>
                                            <span style={{ fontSize:'0.85rem', fontWeight:'700', color:'var(--text-primary)' }}>{p.name}</span>
                                        </button>
                                    ))}
                                    <button onClick={() => pickPreset(CUSTOM_PRESET)} style={{ padding:'14px', borderRadius:'12px', border:'2px dashed var(--border)', background:'none', cursor:'pointer', display:'flex', alignItems:'center', gap:'10px', gridColumn:'1 / -1', transition:'border-color 150ms' }}
                                        onMouseEnter={e=>e.currentTarget.style.borderColor='#22c55e'}
                                        onMouseLeave={e=>e.currentTarget.style.borderColor='var(--border)'}>
                                        <span style={{ fontSize:'1.5rem' }}>✏️</span>
                                        <div>
                                            <div style={{ fontSize:'0.85rem', fontWeight:'700', color:'var(--text-primary)' }}>Custom Card</div>
                                            <div style={{ fontSize:'0.72rem', color:'var(--text-muted)' }}>Track anything — steps, pain level, mood, medications…</div>
                                        </div>
                                    </button>
                                </div>
                            </>
                        )}

                        {modal === 'add-cfg' && preset && (
                            <>
                                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'20px' }}>
                                    <div style={{ display:'flex', alignItems:'center', gap:'8px' }}>
                                        <button onClick={()=>setModal('add-pick')} style={{ background:'none', border:'none', color:'var(--text-muted)', cursor:'pointer', fontSize:'1.1rem', lineHeight:1 }}>←</button>
                                        <h3 style={{ margin:0, fontSize:'1.05rem', fontWeight:'700', color:'var(--text-primary)' }}>Configure Card</h3>
                                    </div>
                                    <button onClick={()=>setModal(null)} style={{ background:'none', border:'none', color:'var(--text-muted)', cursor:'pointer', fontSize:'1.5rem', lineHeight:1, padding:'0 4px' }}>×</button>
                                </div>
                                <div style={{ display:'flex', flexDirection:'column', gap:'16px' }}>
                                    <div>
                                        <label style={labelStyle}>Card Name *</label>
                                        <input value={cfg.name||''} onChange={e=>setCfg(p=>({...p,name:e.target.value}))} placeholder="e.g. Morning BP, Fasting Sugar…" autoFocus style={inputStyle()} />
                                    </div>
                                    {preset.id === 'custom' && (
                                        <div>
                                            <label style={labelStyle}>Unit (optional)</label>
                                            <input value={cfg.unit||''} onChange={e=>setCfg(p=>({...p,unit:e.target.value}))} placeholder="e.g. steps, pain/10, ml…" style={inputStyle()} />
                                        </div>
                                    )}
                                    <div>
                                        <label style={labelStyle}>Icon</label>
                                        <div style={{ display:'flex', flexWrap:'wrap', gap:'6px' }}>
                                            {ICONS.map(ico => (
                                                <button key={ico} onClick={()=>setCfg(p=>({...p,icon:ico}))} style={{ width:'34px', height:'34px', borderRadius:'8px', border:`2px solid ${cfg.icon===ico?'#E0AA3E':'var(--border)'}`, background:cfg.icon===ico?'rgba(224,170,62,0.12)':'none', cursor:'pointer', fontSize:'1.1rem', transition:'all 150ms' }}>{ico}</button>
                                            ))}
                                        </div>
                                    </div>
                                    <div>
                                        <label style={labelStyle}>Color</label>
                                        <div style={{ display:'flex', gap:'8px' }}>
                                            {COLORS.map(col => (
                                                <button key={col} onClick={()=>setCfg(p=>({...p,color:col}))} style={{ width:'30px', height:'30px', borderRadius:'50%', background:col, border:`3px solid ${cfg.color===col?'#fff':'transparent'}`, cursor:'pointer', outline:cfg.color===col?`2px solid ${col}`:'none', transition:'all 150ms' }}/>
                                            ))}
                                        </div>
                                    </div>
                                    <div style={{ padding:'13px', borderRadius:'10px', background:`${cfg.color||'#22c55e'}10`, border:`1px solid ${cfg.color||'#22c55e'}30`, display:'flex', alignItems:'center', gap:'10px' }}>
                                        <span style={{ fontSize:'1.6rem' }}>{cfg.icon||'📊'}</span>
                                        <div>
                                            <div style={{ fontSize:'0.88rem', fontWeight:'700', color:'var(--text-primary)' }}>{cfg.name||'Card Name'}</div>
                                            <div style={{ fontSize:'0.72rem', color:'var(--text-muted)' }}>Preview · tap Log to record a reading</div>
                                        </div>
                                    </div>
                                    <button onClick={confirmAddCard} style={{ padding:'12px', borderRadius:'9px', border:'none', backgroundColor:'#E0AA3E', color:'#000', fontWeight:'700', cursor:'pointer', fontSize:'0.9rem' }}>
                                        + Add Card
                                    </button>
                                </div>
                            </>
                        )}

                        {modal === 'log' && logCard && logPreset && (
                            <>
                                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'18px' }}>
                                    <h3 style={{ margin:0, fontSize:'1rem', fontWeight:'700', color:'var(--text-primary)', display:'flex', alignItems:'center', gap:'8px' }}>
                                        <span style={{ fontSize:'1.4rem' }}>{logCard.icon}</span> Log {logCard.name}
                                    </h3>
                                    <button onClick={()=>setModal(null)} style={{ background:'none', border:'none', color:'var(--text-muted)', cursor:'pointer', fontSize:'1.5rem', lineHeight:1, padding:'0 4px' }}>×</button>
                                </div>
                                <div style={{ display:'flex', flexDirection:'column', gap:'13px' }}>
                                    {(logPreset.fields || [{key:'value',label:'Value',placeholder:'0',suffix:logCard.unit}]).map((f,i) => (
                                        <div key={f.key}>
                                            <label style={labelStyle}>{f.label}</label>
                                            <div style={{ display:'flex', alignItems:'center', gap:'8px' }}>
                                                <input type="number" value={logForm[f.key]||''} onChange={e=>setLogForm(p=>({...p,[f.key]:e.target.value}))} placeholder={f.placeholder} autoFocus={i===0}
                                                    style={{ flex:1, padding:'11px 12px', borderRadius:'8px', border:`1px solid ${logCard.color}50`, background:'var(--bg-input,var(--bg-surface))', color:'var(--text-primary)', fontSize:'1.1rem', fontWeight:'700', outline:'none', boxSizing:'border-box' }}/>
                                                {(f.suffix||logCard.unit) && <span style={{ color:'var(--text-muted)', fontSize:'0.82rem', fontWeight:'600', whiteSpace:'nowrap' }}>{f.suffix||logCard.unit}</span>}
                                            </div>
                                        </div>
                                    ))}
                                    {logPreset.contexts && logPreset.contexts.length > 0 && (
                                        <div>
                                            <label style={labelStyle}>Context</label>
                                            <div style={{ display:'flex', flexWrap:'wrap', gap:'6px' }}>
                                                {logPreset.contexts.map(opt => (
                                                    <button key={opt} onClick={()=>setLogForm(p=>({...p,context:p.context===opt?'':opt}))}
                                                        style={{ padding:'5px 13px', borderRadius:'20px', border:`1px solid ${logForm.context===opt?logCard.color:'var(--border)'}`, background:logForm.context===opt?logCard.color+'20':'none', color:logForm.context===opt?logCard.color:'var(--text-muted)', fontSize:'0.78rem', fontWeight:'600', cursor:'pointer', transition:'all 150ms' }}>
                                                        {opt}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                    <div>
                                        <label style={labelStyle}>Note (optional)</label>
                                        <input value={logForm.note||''} onChange={e=>setLogForm(p=>({...p,note:e.target.value}))} placeholder="Any notes about this reading…"
                                            style={{ width:'100%', padding:'10px 12px', borderRadius:'8px', border:'1px solid var(--border)', background:'var(--bg-input,var(--bg-surface))', color:'var(--text-primary)', fontSize:'0.88rem', outline:'none', boxSizing:'border-box' }}/>
                                    </div>
                                    <button onClick={saveReading} style={{ padding:'12px', borderRadius:'9px', border:'none', backgroundColor:logCard.color, color:logCard.color==='#E0AA3E'?'#000':'#fff', fontWeight:'700', cursor:'pointer', fontSize:'0.9rem' }}>
                                        Save Reading
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
