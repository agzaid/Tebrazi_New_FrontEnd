import React, { useState, useEffect, useRef, useCallback } from 'react';
import { MessageCircle, X, Send, Loader2, Search, Sparkles, Trash2 } from 'lucide-react';
import api from '../services/api';

// ── Period → date range converter (mirrors ClinicAnalyticsPage logic) ──
function periodToDates(period) {
    const to = new Date(); to.setHours(23, 59, 59, 999);
    const from = new Date();
    if (period === '30d') from.setDate(from.getDate() - 30);
    else if (period === '90d') from.setDate(from.getDate() - 90);
    else if (period === '6m') from.setMonth(from.getMonth() - 6);
    else from.setFullYear(from.getFullYear() - 1);
    return { from: from.toISOString().split('T')[0], to: to.toISOString().split('T')[0] };
}

// ── Category icon helper ──
function getCategoryIcon(cat) {
    const icons = { complaints: '💬', diagnoses: '🩺', appointments: '📅', prescriptions: '💊', patients: '👥', visits: '📊', payments: '💳', waiting_room: '⏳', overview: '📋' };
    return icons[cat] || '📊';
}

// ── Suggested questions helpers ──
function extractSuggestedQuestions(text) {
    if (!text) return [];
    const match = text.match(/##\s*Suggested\s*Questions?\s*\n([\s\S]*?)(?=\n##|$)/i);
    if (!match) return [];
    return match[1].split('\n').map(line => line.replace(/^[-*\d.)\s]+/, '').trim()).filter(line => line.length > 10 && line.endsWith('?'));
}

function stripSuggestedQuestions(text) {
    if (!text) return '';
    return text.replace(/##\s*Suggested\s*Questions?\s*\n[\s\S]*?(?=\n##|$)/i, '').trim();
}

// ── Inline markdown formatting ──
function formatInline(text) {
    const parts = text.split(/(\*\*[^*]+\*\*|\[\d+\]|`[^`]+`)/g);
    return parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) return <strong key={i} style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{part.slice(2, -2)}</strong>;
        if (/^\[\d+\]$/.test(part)) return <span key={i} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 16, height: 16, borderRadius: 3, background: 'rgba(6,182,212,0.10)', color: '#06b6d4', fontWeight: 700, fontSize: '0.62rem', margin: '0 1px', verticalAlign: 'middle' }}>{part}</span>;
        if (part.startsWith('`') && part.endsWith('`')) return <code key={i} style={{ padding: '1px 4px', borderRadius: 3, background: 'rgba(6,182,212,0.08)', color: '#06b6d4', fontSize: '0.78rem', fontFamily: 'monospace' }}>{part.slice(1, -1)}</code>;
        return part;
    });
}

// ── Compact Markdown Renderer (drawer-sized) ──
const MiniMarkdown = ({ text }) => {
    if (!text) return null;
    const lines = text.split('\n');
    const elements = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];

        // Tables
        if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
            const tableLines = [];
            while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) { tableLines.push(lines[i]); i++; }
            if (tableLines.length >= 2) {
                const headerCells = tableLines[0].split('|').filter(c => c.trim()).map(c => c.trim());
                const dataRows = tableLines.slice(2);
                elements.push(
                    <div key={`tbl-${i}`} style={{ overflowX: 'auto', margin: '8px 0', borderRadius: 8, border: '1px solid var(--border)' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                            <thead><tr style={{ background: 'rgba(6,182,212,0.06)' }}>
                                {headerCells.map((h, hi) => <th key={hi} style={{ padding: '7px 10px', textAlign: 'left', fontWeight: 700, color: '#06b6d4', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{formatInline(h)}</th>)}
                            </tr></thead>
                            <tbody>{dataRows.map((row, ri) => {
                                const cells = row.split('|').filter(c => c.trim()).map(c => c.trim());
                                return <tr key={ri} style={{ borderBottom: ri < dataRows.length - 1 ? '1px solid var(--border)' : 'none' }}>
                                    {cells.map((cell, ci) => <td key={ci} style={{ padding: '7px 10px', color: 'var(--text-primary)', lineHeight: 1.4, fontSize: '0.75rem' }}>{ci === 0 ? <strong>{formatInline(cell)}</strong> : formatInline(cell)}</td>)}
                                </tr>;
                            })}</tbody>
                        </table>
                    </div>
                );
                continue;
            }
        }

        // Blockquote
        if (line.startsWith('> ') || line === '>') {
            const quoteLines = [];
            while (i < lines.length && (lines[i].startsWith('> ') || lines[i] === '>')) { quoteLines.push(lines[i].replace(/^>\s?/, '')); i++; }
            elements.push(<div key={`bq-${i}`} style={{ margin: '6px 0', padding: '8px 12px', borderRadius: 8, borderLeft: '3px solid rgba(6,182,212,0.4)', background: 'rgba(6,182,212,0.04)', fontSize: '0.8rem', lineHeight: 1.5, color: 'var(--text-primary)' }}>{formatInline(quoteLines.join(' '))}</div>);
            continue;
        }

        // Headers
        if (line.startsWith('### ')) { elements.push(<h4 key={i} style={{ fontSize: '0.82rem', fontWeight: 700, color: '#06b6d4', margin: '10px 0 4px' }}>{line.replace('### ', '')}</h4>); }
        else if (line.startsWith('## ')) { elements.push(<h3 key={i} style={{ fontSize: '0.88rem', fontWeight: 700, color: '#06b6d4', margin: '12px 0 4px' }}>{line.replace('## ', '')}</h3>); }
        else if (line.startsWith('# ')) { elements.push(<h2 key={i} style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', margin: '12px 0 4px' }}>{line.replace('# ', '')}</h2>); }
        // Sub-bullets
        else if (/^\s{2,}[-*]\s/.test(line)) { elements.push(<div key={i} style={{ display: 'flex', gap: 6, marginBottom: 2, paddingLeft: 18 }}><span style={{ color: 'var(--text-dim)', flexShrink: 0 }}>◦</span><span style={{ fontSize: '0.8rem', color: 'var(--text-primary)', lineHeight: 1.5 }}>{formatInline(line.replace(/^\s+[-*]\s/, ''))}</span></div>); }
        // Bullets
        else if (line.startsWith('- ') || line.startsWith('* ')) { elements.push(<div key={i} style={{ display: 'flex', gap: 6, marginBottom: 2, paddingLeft: 2 }}><span style={{ color: '#06b6d4', fontWeight: 700, flexShrink: 0 }}>•</span><span style={{ fontSize: '0.8rem', color: 'var(--text-primary)', lineHeight: 1.5 }}>{formatInline(line.replace(/^[-*]\s/, ''))}</span></div>); }
        // Numbered
        else if (/^\d+\.\s/.test(line)) { const num = line.match(/^(\d+)\./)[1]; elements.push(<div key={i} style={{ display: 'flex', gap: 6, marginBottom: 2, paddingLeft: 2 }}><span style={{ color: '#06b6d4', fontWeight: 700, flexShrink: 0, minWidth: 14 }}>{num}.</span><span style={{ fontSize: '0.8rem', color: 'var(--text-primary)', lineHeight: 1.5 }}>{formatInline(line.replace(/^\d+\.\s/, ''))}</span></div>); }
        // HR
        else if (/^---+$/.test(line.trim())) { elements.push(<hr key={i} style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '8px 0' }} />); }
        // Empty
        else if (line.trim() === '') { elements.push(<div key={i} style={{ height: 4 }} />); }
        // Text
        else { elements.push(<p key={i} style={{ fontSize: '0.8rem', color: 'var(--text-primary)', lineHeight: 1.6, margin: '2px 0' }}>{formatInline(line)}</p>); }
        i++;
    }
    return <>{elements}</>;
};

// ── Example prompts ──
const EXAMPLES = [
    'What are the top 5 complaints this month?',
    'How many no-shows did we have?',
    'What medications do I prescribe most?',
    'Show me patient demographics breakdown',
    'What are the most common diagnoses?',
    'How is revenue trending?',
];

// ══════════════════════════════════════════════════════════════
// HAWI CHAT COMPONENT
// ══════════════════════════════════════════════════════════════

const HawiChat = ({ period, clinicId }) => {
    const [open, setOpen] = useState(false);
    const [question, setQuestion] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [results, setResults] = useState(() => {
        try { return JSON.parse(localStorage.getItem('hawi_chat_results') || '[]'); } catch { return []; }
    });
    const scrollRef = useRef(null);
    const inputRef = useRef(null);

    // Persist to localStorage
    useEffect(() => {
        try { localStorage.setItem('hawi_chat_results', JSON.stringify(results.slice(0, 20))); } catch {}
    }, [results]);

    // Auto-scroll on new result
    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
    }, [results.length]);

    // Focus input when drawer opens
    useEffect(() => {
        if (open) setTimeout(() => inputRef.current?.focus(), 200);
    }, [open]);

    const handleAsk = useCallback(async (retryQ) => {
        const q = (retryQ || question).trim();
        if (!q || q.length < 5) return;
        setLoading(true);
        setError(null);

        try {
            const { from, to } = periodToDates(period || '6m');
            const context = results.slice(0, 3).map(r => ({ q: r.question, a: (r.answer || '').substring(0, 300) }));
            const r = await api.post('/clinic-ai/ask', {
                question: q,
                clinicId: clinicId || localStorage.getItem('activeClinicId') || undefined,
                from, to,
                context: context.length > 0 ? context : undefined,
            });
            setResults(prev => [{ question: q, ...r.data, timestamp: new Date().toISOString() }, ...prev]);
            if (!retryQ) setQuestion('');
        } catch (err) {
            setError({ message: err.response?.data?.error || 'Failed to process query', question: q });
        } finally {
            setLoading(false);
        }
    }, [question, period, clinicId, results]);

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAsk(); }
    };

    const clearHistory = () => {
        setResults([]);
        localStorage.removeItem('hawi_chat_results');
    };

    return (
        <>
            {/* ── Floating Trigger Button ── */}
            <button
                onClick={() => setOpen(!open)}
                style={{
                    position: 'fixed', bottom: 24, right: 24, zIndex: 1000,
                    width: open ? 44 : 'auto', height: 44, borderRadius: open ? '50%' : 22,
                    padding: open ? 0 : '0 18px 0 14px',
                    background: open ? 'var(--bg-surface)' : 'linear-gradient(135deg, #06b6d4, #0891b2)',
                    border: `1px solid ${open ? 'var(--border)' : 'rgba(6,182,212,0.3)'}`,
                    color: open ? 'var(--text-muted)' : '#fff',
                    cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8,
                    boxShadow: open ? 'none' : '0 4px 20px rgba(6,182,212,0.3)',
                    transition: 'all 250ms ease',
                    fontSize: '0.82rem', fontWeight: 600,
                }}
            >
                {open ? <X size={18} /> : <><MessageCircle size={17} /> Ask Hawi</>}
            </button>

            {/* ── Drawer ── */}
            <div style={{
                position: 'fixed', top: 0, right: 0, bottom: 0, width: 400, zIndex: 999,
                background: 'var(--bg-page)', borderLeft: '1px solid var(--border)',
                transform: open ? 'translateX(0)' : 'translateX(100%)',
                transition: 'transform 300ms cubic-bezier(0.16, 1, 0.3, 1)',
                display: 'flex', flexDirection: 'column',
                boxShadow: open ? '-8px 0 30px rgba(0,0,0,0.15)' : 'none',
            }}>
                {/* Header */}
                <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', background: 'var(--bg-surface)', flexShrink: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{ width: 34, height: 34, borderRadius: 10, background: 'linear-gradient(135deg, rgba(6,182,212,0.15), rgba(6,182,212,0.05))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <MessageCircle size={17} color="#06b6d4" />
                            </div>
                            <div>
                                <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1 }}>Hawi <span style={{ fontSize: '0.75rem', fontWeight: 400, color: 'var(--text-dim)' }}>حاوي</span></div>
                                <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: 2 }}>Clinic Intelligence</div>
                            </div>
                        </div>
                        <div style={{ display: 'flex', gap: 4 }}>
                            {results.length > 0 && (
                                <button onClick={clearHistory} title="Clear history" style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <Trash2 size={13} />
                                </button>
                            )}
                            <button onClick={() => setOpen(false)} style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <X size={15} />
                            </button>
                        </div>
                    </div>
                    {/* Period indicator */}
                    <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                        <div style={{ padding: '3px 8px', borderRadius: 6, background: 'rgba(6,182,212,0.06)', border: '1px solid rgba(6,182,212,0.15)', fontSize: '0.68rem', fontWeight: 600, color: '#06b6d4' }}>
                            📅 {period === '30d' ? '30 Days' : period === '90d' ? '90 Days' : period === '6m' ? '6 Months' : '1 Year'}
                        </div>
                        {clinicId && (
                            <div style={{ padding: '3px 8px', borderRadius: 6, background: 'rgba(6,182,212,0.06)', border: '1px solid rgba(6,182,212,0.15)', fontSize: '0.68rem', fontWeight: 600, color: '#06b6d4' }}>
                                🏥 Filtered Clinic
                            </div>
                        )}
                    </div>
                </div>

                {/* Messages Area */}
                <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', padding: '16px 16px 8px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {/* Loading skeleton */}
                    {loading && (
                        <div style={{ ...CS.card, border: '1px solid rgba(6,182,212,0.15)' }}>
                            <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                                <div style={{ ...CS.skeleton, width: 60, height: 18, borderRadius: 5 }} />
                                <div style={{ ...CS.skeleton, width: 50, height: 18, borderRadius: 5 }} />
                            </div>
                            <div style={{ ...CS.skeleton, width: '100%', height: 12, marginBottom: 6 }} />
                            <div style={{ ...CS.skeleton, width: '90%', height: 12, marginBottom: 6 }} />
                            <div style={{ ...CS.skeleton, width: '75%', height: 12, marginBottom: 6 }} />
                            <div style={{ ...CS.skeleton, width: '40%', height: 12 }} />
                        </div>
                    )}

                    {/* Error */}
                    {error && !loading && (
                        <div style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.2)', display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{ flex: 1 }}>
                                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#ef4444' }}>Failed to get answer</div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>{error.message}</div>
                            </div>
                            <button onClick={() => handleAsk(error.question)} style={{ padding: '5px 12px', borderRadius: 6, border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.08)', color: '#ef4444', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' }}>Retry</button>
                        </div>
                    )}

                    {/* Results */}
                    {results.map((result, idx) => (
                        <div key={idx} style={CS.card}>
                            {/* Question */}
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: '0.82rem', fontWeight: 600, color: '#06b6d4', marginBottom: 10, paddingBottom: 8, borderBottom: '1px solid var(--border)' }}>
                                <Search size={13} style={{ flexShrink: 0, marginTop: 2 }} />
                                <span style={{ flex: 1 }}>{result.question}</span>
                                <button onClick={() => setResults(prev => prev.filter((_, i) => i !== idx))} title="Delete" style={{ flexShrink: 0, width: 22, height: 22, borderRadius: 6, border: '1px solid transparent', background: 'transparent', color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.5, transition: 'opacity 150ms, background 150ms' }} onMouseEnter={e => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.background = 'rgba(239,68,68,0.1)'; e.currentTarget.style.color = '#ef4444'; }} onMouseLeave={e => { e.currentTarget.style.opacity = '0.5'; e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-dim)'; }}>
                                    <X size={12} />
                                </button>
                            </div>

                            {/* Category badges */}
                            {result.queriedCategories && (
                                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
                                    {result.queriedCategories.map((cat, ci) => (
                                        <div key={ci} style={{ padding: '2px 6px', borderRadius: 4, background: 'rgba(6,182,212,0.06)', border: '1px solid rgba(6,182,212,0.12)', fontSize: '0.62rem', fontWeight: 600, color: '#06b6d4', display: 'flex', alignItems: 'center', gap: 3 }}>
                                            <span>{getCategoryIcon(cat)}</span>
                                            <span>{cat.replace('_', ' ')}</span>
                                        </div>
                                    ))}
                                    {result.dateRange && (
                                        <div style={{ marginLeft: 'auto', fontSize: '0.6rem', color: 'var(--text-dim)' }}>
                                            {new Date(result.dateRange.from).toLocaleDateString()} – {new Date(result.dateRange.to).toLocaleDateString()}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Answer */}
                            <MiniMarkdown text={stripSuggestedQuestions(result.answer)} />

                            {/* Suggested follow-ups */}
                            {(() => {
                                const suggestions = extractSuggestedQuestions(result.answer);
                                if (suggestions.length === 0) return null;
                                return (
                                    <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 8, background: 'rgba(6,182,212,0.03)', border: '1px solid rgba(6,182,212,0.08)' }}>
                                        <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-dim)', marginBottom: 6 }}>Follow-up</div>
                                        {suggestions.slice(0, 3).map((sq, si) => (
                                            <button key={si} onClick={() => { setQuestion(sq); inputRef.current?.focus(); }}
                                                style={{ display: 'flex', alignItems: 'center', gap: 4, width: '100%', padding: '5px 8px', marginBottom: 3, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: '0.75rem', cursor: 'pointer', textAlign: 'left' }}>
                                                <span style={{ color: '#06b6d4' }}>+</span> {sq}
                                            </button>
                                        ))}
                                    </div>
                                );
                            })()}
                        </div>
                    ))}

                    {/* Empty state with examples */}
                    {results.length === 0 && !loading && !error && (
                        <div style={{ padding: '20px 0' }}>
                            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Sparkles size={13} /> Try asking
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                {EXAMPLES.map((eq, i) => (
                                    <button key={i} onClick={() => { setQuestion(eq); inputRef.current?.focus(); }}
                                        style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-muted)', fontSize: '0.78rem', cursor: 'pointer', textAlign: 'left', transition: 'border-color 150ms' }}>
                                        <Search size={12} style={{ flexShrink: 0, opacity: 0.4 }} />
                                        <span>{eq}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Input Area */}
                <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', background: 'var(--bg-surface)', flexShrink: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-page)', borderRadius: 12, border: '1px solid var(--border)', padding: '8px 12px' }}>
                        <textarea
                            ref={inputRef}
                            value={question}
                            onChange={e => setQuestion(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Ask about your clinic..."
                            rows={1}
                            disabled={loading}
                            style={{ flex: 1, background: 'none', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: '0.85rem', fontFamily: 'inherit', resize: 'none', lineHeight: 1.4 }}
                        />
                        <button
                            onClick={() => handleAsk()}
                            disabled={loading || question.trim().length < 5}
                            style={{
                                width: 34, height: 34, borderRadius: 10, border: 'none',
                                background: 'linear-gradient(135deg, #06b6d4, #0891b2)',
                                color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                                opacity: loading || question.trim().length < 5 ? 0.35 : 1, transition: 'opacity 150ms',
                            }}
                        >
                            {loading ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Send size={15} />}
                        </button>
                    </div>
                    {loading && (
                        <div style={{ height: 2, marginTop: 6, borderRadius: 1, background: 'var(--border)', overflow: 'hidden', position: 'relative' }}>
                            <div style={{ position: 'absolute', top: 0, left: 0, width: '50%', height: '100%', background: 'linear-gradient(90deg, transparent, #06b6d4, transparent)', animation: 'loadSlide 1.2s ease-in-out infinite' }} />
                        </div>
                    )}
                </div>
            </div>

            {/* Backdrop (subtle, click to close) */}
            {open && <div onClick={() => setOpen(false)} style={{ position: 'fixed', top: 0, left: 0, right: 400, bottom: 0, zIndex: 998, background: 'rgba(0,0,0,0.08)' }} />}

            <style>{`
                @keyframes spin { to { transform: rotate(360deg); } }
                @keyframes loadSlide { 0% { transform: translateX(-100%); } 100% { transform: translateX(200%); } }
                @keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
            `}</style>
        </>
    );
};

// ── Styles ──
const CS = {
    card: { background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '14px 16px' },
    skeleton: { background: 'linear-gradient(90deg, var(--border) 25%, rgba(6,182,212,0.08) 50%, var(--border) 75%)', backgroundSize: '200% 100%', animation: 'shimmer 1.5s ease-in-out infinite', borderRadius: 6, height: 12 },
};

export default HawiChat;
