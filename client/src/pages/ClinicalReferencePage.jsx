import React, { useState, useEffect, useRef } from 'react';
import { BookOpen, Search, Send, ExternalLink, Loader2, Database, Sparkles, Trash2, ChevronDown, ChevronUp, X } from 'lucide-react';
import api from '../services/api';
import toast from '../utils/toast';

const ClinicalReferencePage = () => {
    const [question, setQuestion] = useState('');
    const [loading, setLoading] = useState(false);
    const [results, setResults] = useState(() => {
        try { return JSON.parse(localStorage.getItem('razi_medical_results') || '[]'); } catch { return []; }
    });
    const [sources, setSources] = useState([]);
    const [error, setError] = useState(null); // { message, question }
    const [collapsed, setCollapsed] = useState({}); // { [idx]: true/false }
    const inputRef = useRef(null);

    const toggleCollapse = (idx) => setCollapsed(prev => ({ ...prev, [idx]: !prev[idx] }));
    const deleteResult = (idx) => {
        setResults(prev => prev.filter((_, i) => i !== idx));
        setCollapsed(prev => {
            const next = {};
            Object.keys(prev).forEach(k => {
                const ki = parseInt(k);
                if (ki < idx) next[ki] = prev[ki];
                else if (ki > idx) next[ki - 1] = prev[ki];
            });
            return next;
        });
    };
    const clearAll = () => { setResults([]); setCollapsed({}); localStorage.removeItem('razi_medical_results'); };

    // Load connected sources on mount
    useEffect(() => {
        api.get('/clinical-reference/sources').then(r => setSources(r.data.sources || [])).catch(() => {});
    }, []);

    // Persist results to localStorage (cap at 20)
    useEffect(() => {
        try { localStorage.setItem('razi_medical_results', JSON.stringify(results.slice(0, 20))); } catch {}
    }, [results]);

    const handleAsk = async (retryQuestion) => {
        const q = (retryQuestion || question).trim();
        if (!q || q.length < 5) return;
        setLoading(true);
        setError(null);
        try {
            // Build conversation context from last 3 results
            const context = results.slice(0, 3).map(r => ({ q: r.question, a: (r.answer || '').substring(0, 600) }));
            const r = await api.post('/clinical-reference/ask', { question: q, context: context.length > 0 ? context : undefined });
            setResults(prev => [{ question: q, ...r.data, timestamp: new Date().toISOString() }, ...prev]);
            if (!retryQuestion) setQuestion('');
        } catch (err) {
            const msg = err.response?.data?.error || 'Failed to process query';
            setError({ message: msg, question: q });
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAsk(); }
    };

    const medicalExamples = [
        'What are the AHA guidelines for hypertension management?',
        'Metformin contraindications and side effects',
        'NICE guidelines for type 2 diabetes treatment',
        'Drug interactions between warfarin and NSAIDs',
        'Screening recommendations for colorectal cancer',
        'Latest statin therapy guidelines for primary prevention',
    ];

    return (
        <div style={S.container}>
            {/* Header */}
            <div style={S.header}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={S.headerIcon}><BookOpen size={24} color="#E0AA3E" /></div>
                    <div>
                        <h1 style={S.title}>Ask Razi</h1>
                        <p style={S.subtitle}>Evidence-based answers from 11 medical databases</p>
                    </div>
                </div>

                {/* Connected Sources */}
                <div style={S.sourcesBar}>
                    {sources.map(s => (
                        <div key={s.name} style={S.sourceBadge}>
                            <span>{s.icon}</span>
                            <span style={{ fontSize: '0.72rem', fontWeight: 600 }}>{s.name}</span>
                            <div style={{ width: 6, height: 6, borderRadius: '50%', background: s.status === 'connected' ? '#22c55e' : '#f59e0b' }} />
                        </div>
                    ))}
                </div>
            </div>

            {/* Search Input */}
            <div style={S.searchCard}>
                <div style={S.searchWrapper}>
                    <Search size={18} style={{ color: 'var(--text-dim)', flexShrink: 0 }} />
                    <textarea
                        ref={inputRef}
                        value={question}
                        onChange={e => setQuestion(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Ask a clinical question... (e.g., 'AHA guidelines for blood pressure management')"
                        style={S.searchInput}
                        rows={1}
                        disabled={loading}
                    />
                    <button
                        onClick={() => handleAsk()}
                        disabled={loading || question.trim().length < 5}
                        style={{ ...S.sendBtn, opacity: loading || question.trim().length < 5 ? 0.4 : 1 }}
                    >
                        {loading ? <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /> : <Send size={18} />}
                    </button>
                </div>
                {loading && (
                    <div style={S.loadingBar}>
                        <div style={S.loadingBarInner} />
                    </div>
                )}
            </div>

            {/* Error Card with Retry */}
            {error && !loading && (
                <div style={{ marginTop: 16, padding: '14px 18px', borderRadius: 12, background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.2)', display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ flex: 1 }}>
                        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#ef4444', marginBottom: 2 }}>Failed to get answer</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{error.message}</div>
                    </div>
                    <button
                        onClick={() => handleAsk(error.question)}
                        style={{ padding: '7px 16px', borderRadius: 8, border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.08)', color: '#ef4444', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                    >
                        Retry
                    </button>
                </div>
            )}

            {/* Loading Skeleton */}
            {loading && (
                <div style={{ marginTop: 20 }}>
                    <div style={S.resultCard}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                            <div style={{ ...S.skeleton, width: 15, height: 15, borderRadius: 4 }} />
                            <div style={{ ...S.skeleton, width: '60%', height: 16 }} />
                        </div>
                        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                            <div style={{ ...S.skeleton, width: 80, height: 22, borderRadius: 6 }} />
                            <div style={{ ...S.skeleton, width: 80, height: 22, borderRadius: 6 }} />
                            <div style={{ ...S.skeleton, width: 60, height: 22, borderRadius: 6 }} />
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            <div style={{ ...S.skeleton, width: '100%', height: 14 }} />
                            <div style={{ ...S.skeleton, width: '92%', height: 14 }} />
                            <div style={{ ...S.skeleton, width: '85%', height: 14 }} />
                            <div style={{ ...S.skeleton, width: '40%', height: 14 }} />
                            <div style={{ height: 8 }} />
                            <div style={{ ...S.skeleton, width: '95%', height: 14 }} />
                            <div style={{ ...S.skeleton, width: '70%', height: 14 }} />
                        </div>
                    </div>
                </div>
            )}

            {/* Example Queries — shown when no results */}
            {results.length === 0 && !loading && (
                <div style={{ marginTop: 24 }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Sparkles size={14} /> Try asking
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 8 }}>
                        {medicalExamples.map((eq, i) => (
                            <button
                                key={i}
                                onClick={() => handleAsk(eq)}
                                style={S.exampleBtn}
                            >
                                <Search size={13} style={{ flexShrink: 0, opacity: 0.5 }} />
                                <span>{eq}</span>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Results Header with Clear All */}
            {results.length > 0 && !loading && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16, gap: 8 }}>
                    <button onClick={clearAll} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-muted)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s' }}>
                        <Trash2 size={13} /> Clear all
                    </button>
                </div>
            )}

            {/* Results */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
                {results.map((result, idx) => (
                    <div key={idx} style={{ ...S.resultCard, padding: collapsed[idx] ? '0' : '20px 24px' }}>
                        <div style={{ ...S.resultQuestion, cursor: 'pointer', marginBottom: collapsed[idx] ? 0 : 14, paddingBottom: collapsed[idx] ? 0 : 14, padding: collapsed[idx] ? '14px 18px' : undefined, borderBottom: collapsed[idx] ? 'none' : '1px solid var(--border)' }} onClick={() => toggleCollapse(idx)}>
                            <Search size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                            <span style={{ flex: 1 }}>{result.question}</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                                <button onClick={(e) => { e.stopPropagation(); deleteResult(idx); }} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: 6, border: 'none', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', transition: 'all 0.2s' }} title="Delete">
                                    <X size={14} />
                                </button>
                                {collapsed[idx] ? <ChevronDown size={16} style={{ color: 'var(--text-muted)' }} /> : <ChevronUp size={16} style={{ color: 'var(--text-muted)' }} />}
                            </div>
                        </div>

                        {/* Collapsible body */}
                        {!collapsed[idx] && (
                            <>
                                {/* Source Badges */}
                                {result.sources && result.sources.length > 0 && (
                                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                                        {result.sources.map((s, si) => (
                                            <div key={si} style={S.resultSourceBadge}>
                                                <span>{s.icon}</span>
                                                <span>{s.name}</span>
                                                <span style={{ opacity: 0.6 }}>({s.count})</span>
                                            </div>
                                        ))}
                                        <div style={{ marginLeft: 'auto', fontSize: '0.68rem', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                            via {result.aiProvider}/{result.aiModel}
                                            {result.cached && <span style={{ color: '#22c55e' }}>• cached</span>}
                                        </div>
                                    </div>
                                )}

                                {/* Answer — strip suggested questions from display */}
                                <div style={S.answerBody}>
                                    <MarkdownRenderer text={stripSuggestedQuestions(result.answer)} />
                                </div>

                                {/* Suggested Follow-up Questions */}
                                {(() => {
                                    const suggestions = extractSuggestedQuestions(result.answer);
                                    if (suggestions.length === 0) return null;
                                    return (
                                        <div style={{ marginBottom: 16, padding: '12px 14px', borderRadius: 10, background: 'rgba(224,170,62,0.04)', border: '1px solid rgba(224,170,62,0.10)' }}>
                                            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>Suggested follow-up</div>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                                {suggestions.map((sq, si) => (
                                                    <button
                                                        key={si}
                                                        onClick={() => { setQuestion(sq); inputRef.current?.focus(); }}
                                                        style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: '0.82rem', cursor: 'pointer', textAlign: 'left', transition: 'border-color 0.2s' }}
                                                    >
                                                        <span style={{ color: '#E0AA3E', fontSize: '0.9rem' }}>+</span>
                                                        <span>{sq}</span>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })()}

                                {/* Evidence Sources */}
                                {result.evidence && result.evidence.length > 0 && (
                                    <div style={S.evidenceSection}>
                                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <Database size={13} /> {result.evidence.length} Sources Retrieved
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                            {result.evidence.map((ev, ei) => (
                                                <a
                                                    key={ei}
                                                    href={ev.url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    style={S.evidenceLink}
                                                >
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                                                        <span style={S.evidenceSourceTag}>{ev.source}</span>
                                                        <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                                            {ev.title?.substring(0, 100)}{ev.title?.length > 100 ? '...' : ''}
                                                        </span>
                                                    </div>
                                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                                        {ev.citation}
                                                        <ExternalLink size={10} style={{ flexShrink: 0 }} />
                                                    </div>
                                                </a>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                ))}
            </div>

            {/* Spin animation */}
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }
@keyframes loadSlide { 0% { transform: translateX(-100%); } 100% { transform: translateX(200%); } }
@keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }`}</style>
        </div>
    );
};


// ── Suggested questions helpers ──
function extractSuggestedQuestions(text) {
    if (!text) return [];
    const match = text.match(/##\s*Suggested\s*Questions?\s*\n([\s\S]*?)(?=\n##|$)/i);
    if (!match) return [];
    return match[1]
        .split('\n')
        .map(line => line.replace(/^[-*\d.)\s]+/, '').trim())
        .filter(line => line.length > 10 && line.endsWith('?'));
}

function stripSuggestedQuestions(text) {
    if (!text) return '';
    return text.replace(/##\s*Suggested\s*Questions?\s*\n[\s\S]*?(?=\n##|$)/i, '').trim();
}

// ── Markdown Renderer with tables, blockquotes, and sub-bullets ──
const MarkdownRenderer = ({ text }) => {
    if (!text) return null;
    const lines = text.split('\n');
    const elements = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];

        // ── Fenced code blocks (```lang ... ```) ──
        if (line.trim().startsWith('```')) {
            const lang = line.trim().replace('```', '').trim();
            const codeLines = [];
            i++;
            while (i < lines.length && !lines[i].trim().startsWith('```')) {
                codeLines.push(lines[i]);
                i++;
            }
            i++; // skip closing ```
            elements.push(
                <div key={`code-${i}`} style={{ margin: '12px 0', borderRadius: 10, overflow: 'hidden', border: '1px solid var(--border)' }}>
                    {lang && <div style={{ padding: '4px 12px', fontSize: '0.68rem', fontWeight: 700, color: '#E0AA3E', background: 'rgba(224,170,62,0.06)', borderBottom: '1px solid var(--border)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{lang}</div>}
                    <pre style={{ margin: 0, padding: '14px 16px', background: 'var(--bg-page)', overflowX: 'auto', fontSize: '0.82rem', lineHeight: 1.6, color: 'var(--text-primary)', fontFamily: "'SF Mono', 'Fira Code', monospace" }}>
                        <code>{codeLines.join('\n')}</code>
                    </pre>
                </div>
            );
            continue;
        }

        // ── Table detection (| col | col |) ──
        if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
            const tableLines = [];
            while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
                tableLines.push(lines[i]);
                i++;
            }
            if (tableLines.length >= 2) {
                const headerCells = tableLines[0].split('|').filter(c => c.trim()).map(c => c.trim());
                const dataRows = tableLines.slice(2); // skip header and separator
                elements.push(
                    <div key={`tbl-${i}`} style={{ overflowX: 'auto', margin: '12px 0', borderRadius: 10, border: '1px solid var(--border)' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                            <thead>
                                <tr style={{ background: 'rgba(224,170,62,0.06)' }}>
                                    {headerCells.map((h, hi) => (
                                        <th key={hi} style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 700, color: '#E0AA3E', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{formatInline(h)}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {dataRows.map((row, ri) => {
                                    const cells = row.split('|').filter(c => c.trim()).map(c => c.trim());
                                    return (
                                        <tr key={ri} style={{ borderBottom: ri < dataRows.length - 1 ? '1px solid var(--border)' : 'none' }}>
                                            {cells.map((cell, ci) => (
                                                <td key={ci} style={{ padding: '10px 14px', color: 'var(--text-primary)', lineHeight: 1.5, verticalAlign: 'top' }}>
                                                    {ci === 0 ? <strong style={{ fontWeight: 600 }}>{formatInline(cell)}</strong> : formatInline(cell)}
                                                </td>
                                            ))}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                );
                continue;
            }
        }

        // ── Blockquote (> text) — used for clinical pearls ──
        if (line.startsWith('> ') || line.startsWith('>')) {
            const quoteLines = [];
            while (i < lines.length && (lines[i].startsWith('> ') || lines[i].startsWith('>'))) {
                quoteLines.push(lines[i].replace(/^>\s?/, ''));
                i++;
            }
            const quoteText = quoteLines.join(' ');
            const isPearl = quoteText.includes('⚠️') || quoteText.toLowerCase().includes('clinical pearl') || quoteText.toLowerCase().includes('important');
            elements.push(
                <div key={`bq-${i}`} style={{
                    margin: '12px 0', padding: '12px 16px', borderRadius: 10,
                    borderLeft: `3px solid ${isPearl ? '#f59e0b' : 'rgba(224,170,62,0.3)'}`,
                    background: isPearl ? 'rgba(245,158,11,0.06)' : 'rgba(224,170,62,0.04)',
                    fontSize: '0.85rem', lineHeight: 1.65, color: 'var(--text-primary)',
                }}>
                    {formatInline(quoteText)}
                </div>
            );
            continue;
        }

        // ── Headers ──
        if (line.startsWith('### ')) {
            elements.push(<h4 key={i} style={{ fontSize: '0.92rem', fontWeight: 700, color: '#E0AA3E', margin: '14px 0 6px' }}>{line.replace('### ', '')}</h4>);
        } else if (line.startsWith('## ')) {
            elements.push(<h3 key={i} style={{ fontSize: '1rem', fontWeight: 700, color: '#E0AA3E', margin: '16px 0 8px' }}>{line.replace('## ', '')}</h3>);
        } else if (line.startsWith('# ')) {
            elements.push(<h2 key={i} style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', margin: '16px 0 8px' }}>{line.replace('# ', '')}</h2>);
        }
        // ── Sub-bullets (indented) ──
        else if (/^\s{2,}[-*]\s/.test(line)) {
            const content = line.replace(/^\s+[-*]\s/, '');
            elements.push(
                <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 3, paddingLeft: 24 }}>
                    <span style={{ color: 'var(--text-dim)', flexShrink: 0 }}>◦</span>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-primary)', lineHeight: 1.6 }}>{formatInline(content)}</span>
                </div>
            );
        }
        // ── Top-level bullets ──
        else if (line.startsWith('- ') || line.startsWith('* ')) {
            const content = line.replace(/^[-*]\s/, '');
            elements.push(
                <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 4, paddingLeft: 4 }}>
                    <span style={{ color: '#E0AA3E', fontWeight: 700, flexShrink: 0 }}>•</span>
                    <span style={{ fontSize: '0.88rem', color: 'var(--text-primary)', lineHeight: 1.6 }}>{formatInline(content)}</span>
                </div>
            );
        }
        // ── Numbered lists ──
        else if (/^\d+\.\s/.test(line)) {
            const num = line.match(/^(\d+)\./)[1];
            const content = line.replace(/^\d+\.\s/, '');
            elements.push(
                <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 4, paddingLeft: 4 }}>
                    <span style={{ color: '#E0AA3E', fontWeight: 700, flexShrink: 0, minWidth: 16 }}>{num}.</span>
                    <span style={{ fontSize: '0.88rem', color: 'var(--text-primary)', lineHeight: 1.6 }}>{formatInline(content)}</span>
                </div>
            );
        }
        // ── Empty lines ──
        else if (line.trim() === '') {
            elements.push(<div key={i} style={{ height: 6 }} />);
        }
        // ── Horizontal rule ──
        else if (/^---+$/.test(line.trim())) {
            elements.push(<hr key={i} style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '12px 0' }} />);
        }
        // ── Normal text ──
        else {
            elements.push(<p key={i} style={{ fontSize: '0.88rem', color: 'var(--text-primary)', lineHeight: 1.7, margin: '4px 0' }}>{formatInline(line)}</p>);
        }
        i++;
    }
    return <>{elements}</>;
};

function formatInline(text) {
    // Bold **text**, citations [1], and inline code `text`
    const parts = text.split(/(\*\*[^*]+\*\*|\[\d+\]|`[^`]+`)/g);
    return parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={i} style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{part.slice(2, -2)}</strong>;
        }
        if (/^\[\d+\]$/.test(part)) {
            return <span key={i} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 18, height: 18, borderRadius: 4, background: 'rgba(59,130,246,0.10)', color: '#3b82f6', fontWeight: 700, fontSize: '0.7rem', margin: '0 2px', verticalAlign: 'middle' }}>{part}</span>;
        }
        if (part.startsWith('`') && part.endsWith('`')) {
            return <code key={i} style={{ padding: '1px 5px', borderRadius: 4, background: 'rgba(224,170,62,0.08)', color: '#E0AA3E', fontSize: '0.82rem', fontFamily: 'monospace' }}>{part.slice(1, -1)}</code>;
        }
        return part;
    });
}

// ── Styles ──
const S = {
    container: { maxWidth: 900, margin: '0 auto', padding: '0 0 40px' },
    header: { marginBottom: 24 },
    headerIcon: { width: 48, height: 48, borderRadius: 14, background: 'rgba(224,170,62,0.08)', border: '1px solid rgba(224,170,62,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
    title: { fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 },
    subtitle: { fontSize: '0.85rem', color: 'var(--text-muted)', margin: '2px 0 0' },
    tabBar: { display: 'flex', gap: 6, marginTop: 16, padding: 4, borderRadius: 12, background: 'var(--bg-surface)', border: '1px solid var(--border)', width: 'fit-content' },
    tab: {
        display: 'flex', alignItems: 'center', gap: 6, padding: '8px 18px', borderRadius: 9, border: 'none',
        background: 'transparent', color: 'var(--text-muted)', fontSize: '0.82rem', fontWeight: 600,
        cursor: 'pointer', transition: 'all 150ms ease',
    },
    tabActive: {
        background: 'rgba(224,170,62,0.12)', color: '#E0AA3E', border: 'none',
    },
    sourcesBar: { display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 },
    sourceBadge: { display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border)', fontSize: '0.75rem', color: 'var(--text-muted)' },
    searchCard: { background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 16, overflow: 'hidden' },
    searchWrapper: { display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px' },
    searchInput: { flex: 1, background: 'none', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: '0.92rem', fontFamily: 'inherit', resize: 'none', lineHeight: 1.5 },
    sendBtn: { width: 40, height: 40, borderRadius: 12, border: 'none', background: '#E0AA3E', color: '#000', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'opacity 0.2s' },
    loadingBar: { height: 3, background: 'var(--border)', overflow: 'hidden', position: 'relative' },
    loadingBarInner: { position: 'absolute', top: 0, left: 0, width: '50%', height: '100%', background: 'linear-gradient(90deg, transparent, #E0AA3E, transparent)', animation: 'loadSlide 1.2s ease-in-out infinite' },
    exampleBtn: { display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-muted)', fontSize: '0.82rem', cursor: 'pointer', textAlign: 'left', transition: 'border-color 0.2s, color 0.2s' },
    resultCard: { background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 16, padding: '20px 24px', overflow: 'hidden' },
    resultQuestion: { display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: '0.95rem', fontWeight: 600, color: '#E0AA3E', marginBottom: 14, paddingBottom: 14, borderBottom: '1px solid var(--border)' },
    resultSourceBadge: { display: 'flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 6, background: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.15)', fontSize: '0.7rem', fontWeight: 600, color: '#3b82f6' },
    answerBody: { marginBottom: 16 },
    evidenceSection: { background: 'rgba(224,170,62,0.03)', border: '1px solid rgba(224,170,62,0.10)', borderRadius: 12, padding: '14px 16px', marginTop: 8 },
    evidenceLink: { display: 'block', padding: '8px 10px', borderRadius: 8, background: 'var(--bg-page)', border: '1px solid var(--border)', textDecoration: 'none', transition: 'border-color 0.2s' },
    evidenceSourceTag: { padding: '1px 6px', borderRadius: 4, fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', background: 'rgba(224,170,62,0.10)', color: '#E0AA3E', letterSpacing: '0.04em' },
    skeleton: { background: 'linear-gradient(90deg, var(--border) 25%, rgba(224,170,62,0.08) 50%, var(--border) 75%)', backgroundSize: '200% 100%', animation: 'shimmer 1.5s ease-in-out infinite', borderRadius: 8, height: 14 },
};

export default ClinicalReferencePage;
