import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    Bot, Send, User, Pill, FileText, Heart,
    ClipboardList, Download, Copy, Check, Sparkles,
    AlertTriangle, Stethoscope, RefreshCw, Plus, RotateCcw,
    MessageSquare, ChevronRight
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';

/**
 * HealthChatPage — Phase P6: Health Chat AI
 * PF1: Chat interface, PF2: NL health queries, PF3: Med lookup, PF4: Summary generation
 * Enhanced: Markdown rendering, conversation persistence, follow-up suggestions
 */

const QUICK_ACTIONS = [
    { label: 'My Health Summary', icon: ClipboardList, color: '#E0AA3E', prompt: 'Give me a complete summary of my health records that I can share with a new doctor.' },
    { label: 'My Medications', icon: Pill, color: '#22c55e', prompt: 'What medications am I currently taking? Include dosages and frequency.' },
    { label: 'My Allergies', icon: AlertTriangle, color: '#ef4444', prompt: 'List all my known allergies with their severity levels.' },
    { label: 'Recent Visits', icon: FileText, color: '#3b82f6', prompt: 'Summarize my recent doctor visits including diagnoses and treatment plans.' },
    { label: 'My Conditions', icon: Heart, color: '#f59e0b', prompt: 'What chronic conditions do I have on record?' },
    { label: 'Family Overview', icon: Stethoscope, color: '#a855f7', prompt: 'Give me a health overview of my family members.' },
];

// Context-aware follow-up suggestions based on the topic
const FOLLOW_UP_MAP = {
    medication: [
        'What are the common side effects of my medications?',
        'Are there any known interactions between my medications?',
        'When should I take each medication?'
    ],
    allergy: [
        'What should I avoid given my allergies?',
        'Are there any cross-reactive substances I should know about?',
        'Which of my doctors knows about my allergies?'
    ],
    visit: [
        'What was discussed during my last visit?',
        'When is my next follow-up appointment?',
        'Can you summarize the notes from my visits?'
    ],
    condition: [
        'Which doctors are managing my conditions?',
        'What medications am I taking for my conditions?',
        'When was my last visit related to my conditions?'
    ],
    family: [
        'What conditions do my family members have?',
        'Which family members have medication allergies?',
        'Show me a health overview of my family'
    ],
    general: [
        'Give me a summary of my health records',
        'What medications am I currently taking?',
        'Show me my recent visit history'
    ]
};

function getFollowUps(query) {
    const q = query.toLowerCase();
    if (q.includes('medication') || q.includes('medicine') || q.includes('drug') || q.includes('prescri')) return FOLLOW_UP_MAP.medication;
    if (q.includes('allerg')) return FOLLOW_UP_MAP.allergy;
    if (q.includes('visit') || q.includes('appointment') || q.includes('doctor')) return FOLLOW_UP_MAP.visit;
    if (q.includes('condition') || q.includes('chronic') || q.includes('diagnosis')) return FOLLOW_UP_MAP.condition;
    if (q.includes('family') || q.includes('child') || q.includes('spouse')) return FOLLOW_UP_MAP.family;
    return FOLLOW_UP_MAP.general;
}

/**
 * Simple markdown renderer — handles bold, italic, bullets, headers, code
 */
function renderMarkdown(text) {
    if (!text) return null;

    const lines = text.split('\n');
    const elements = [];
    let listItems = [];
    let listKey = 0;

    const flushList = () => {
        if (listItems.length > 0) {
            elements.push(
                <ul key={`list-${listKey++}`} style={{ margin: '6px 0', paddingLeft: '18px' }}>
                    {listItems.map((item, i) => (
                        <li key={i} style={{ marginBottom: '3px', fontSize: '0.88rem', lineHeight: '1.55' }}>
                            {renderInline(item)}
                        </li>
                    ))}
                </ul>
            );
            listItems = [];
        }
    };

    lines.forEach((line, i) => {
        const trimmed = line.trim();

        // Headers
        if (trimmed.startsWith('### ')) {
            flushList();
            elements.push(<div key={i} style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)', margin: '10px 0 4px' }}>{renderInline(trimmed.slice(4))}</div>);
            return;
        }
        if (trimmed.startsWith('## ')) {
            flushList();
            elements.push(<div key={i} style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)', margin: '12px 0 4px' }}>{renderInline(trimmed.slice(3))}</div>);
            return;
        }
        if (trimmed.startsWith('# ')) {
            flushList();
            elements.push(<div key={i} style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: '12px 0 6px' }}>{renderInline(trimmed.slice(2))}</div>);
            return;
        }

        // Horizontal rule
        if (trimmed === '---' || trimmed === '***') {
            flushList();
            elements.push(<hr key={i} style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '8px 0' }} />);
            return;
        }

        // Bullet list
        if (trimmed.startsWith('- ') || trimmed.startsWith('• ') || trimmed.match(/^\d+\.\s/)) {
            const content = trimmed.replace(/^[-•]\s/, '').replace(/^\d+\.\s/, '');
            listItems.push(content);
            return;
        }

        // Empty line
        if (trimmed === '') {
            flushList();
            elements.push(<div key={i} style={{ height: '6px' }} />);
            return;
        }

        // Normal paragraph
        flushList();
        elements.push(<div key={i} style={{ fontSize: '0.88rem', lineHeight: '1.6', marginBottom: '2px' }}>{renderInline(trimmed)}</div>);
    });

    flushList();
    return elements;
}

function renderInline(text) {
    if (!text) return text;

    // Split on markdown patterns and render
    const parts = [];
    let remaining = text;
    let key = 0;

    // Process bold: **text**
    while (remaining.length > 0) {
        const boldMatch = remaining.match(/\*\*(.+?)\*\*/);
        if (boldMatch) {
            const before = remaining.slice(0, boldMatch.index);
            if (before) parts.push(<span key={key++}>{processItalic(before)}</span>);
            parts.push(<strong key={key++} style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{processItalic(boldMatch[1])}</strong>);
            remaining = remaining.slice(boldMatch.index + boldMatch[0].length);
        } else {
            parts.push(<span key={key++}>{processItalic(remaining)}</span>);
            break;
        }
    }

    return parts.length === 1 ? parts[0] : parts;
}

function processItalic(text) {
    if (!text) return text;
    // Process inline code: `code`
    const parts = text.split(/`([^`]+)`/);
    if (parts.length === 1) return text;
    return parts.map((part, i) =>
        i % 2 === 1
            ? <code key={i} style={{ background: 'rgba(224,170,62,0.1)', padding: '1px 5px', borderRadius: '4px', fontSize: '0.82rem', fontFamily: 'monospace', color: '#E0AA3E' }}>{part}</code>
            : part
    );
}

const HealthChatPage = () => {
    const navigate = useNavigate();
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [healthContext, setHealthContext] = useState(null);
    const [copied, setCopied] = useState(null);
    const [sessionId, setSessionId] = useState(null);
    const [historyLoaded, setHistoryLoaded] = useState(false);
    const [error, setError] = useState(null);
    const chatEndRef = useRef(null);

    // Load health context + conversation history
    useEffect(() => {
        api.get('/patients/health-summary').then(r => setHealthContext(r.data)).catch(() => {});

        // Load previous conversation history
        api.get('/v1/ai/chat-history').then(r => {
            if (Array.isArray(r.data) && r.data.length > 0) {
                const restored = [];
                r.data.forEach(h => {
                    restored.push({
                        role: 'user',
                        content: h.message,
                        time: new Date(h.createdAt),
                        restored: true
                    });
                    restored.push({
                        role: 'assistant',
                        content: h.response,
                        time: new Date(h.createdAt),
                        source: h.metadata?.provider ? 'ai' : 'local',
                        provider: h.metadata?.provider,
                        action: h.metadata?.action,
                        restored: true
                    });
                });
                setMessages(restored);
                setSessionId(r.data[0]?.userId || null);
            }
            setHistoryLoaded(true);
        }).catch(() => setHistoryLoaded(true));
    }, []);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const processQuery = useCallback(async (query) => {
        setMessages(prev => [...prev, { role: 'user', content: query, time: new Date() }]);
        setLoading(true);
        setError(null);

        try {
            const aiRes = await api.post('/v1/ai/health-chat', {
                question: query,
                sessionId,
            });

            if (aiRes.data?.text) {
                setMessages(prev => [...prev, {
                    role: 'assistant',
                    content: aiRes.data.text,
                    time: new Date(),
                    source: aiRes.data.source || 'ai',
                    provider: aiRes.data.provider,
                    action: aiRes.data.action,
                    followUps: getFollowUps(query),
                }]);
                if (aiRes.data.sessionId) setSessionId(aiRes.data.sessionId);
                setLoading(false);
                return;
            }
        } catch (aiErr) {
            console.error('[HealthChat] AI error:', aiErr?.response?.status, aiErr?.response?.data?.error || aiErr.message);
            
            // Rate limit — show specific message
            if (aiErr?.response?.status === 429) {
                setMessages(prev => [...prev, {
                    role: 'assistant',
                    content: `⚠️ **Monthly AI Limit Reached**\n\n${aiErr.response.data?.message || 'You have reached your monthly AI call limit.'}\n\nIn the meantime, I can still answer questions from your health records locally.`,
                    time: new Date(),
                    source: 'system',
                }]);
                setLoading(false);
                return;
            }
            
            // Feature not available on plan
            if (aiErr?.response?.status === 403) {
                setMessages(prev => [...prev, {
                    role: 'assistant',
                    content: `🔒 **AI Feature Unavailable**\n\n${aiErr.response.data?.message || 'This feature requires a subscription upgrade.'}\n\nI'll answer from your local health records instead.`,
                    time: new Date(),
                    source: 'system',
                }]);
                setLoading(false);
                return;
            }
            // Other errors — fall through to local fallback with indicator
        }

        // Local fallback: try to reload health context if missing
        let ctx = healthContext;
        if (!ctx) {
            try {
                const r = await api.get('/patients/health-summary');
                ctx = r.data;
                setHealthContext(ctx);
            } catch { /* still null */ }
        }

        // Always provide an answer — use generateLocalAnswer which handles null ctx
        const answer = generateLocalAnswer(query, ctx);
        const fallbackNotice = '\n\n---\n*ℹ️ AI assistant is temporarily unavailable. This answer is based on your local health records.*';
        setMessages(prev => [...prev, {
            role: 'assistant',
            content: answer + fallbackNotice,
            time: new Date(),
            source: 'local',
            followUps: getFollowUps(query),
        }]);
        setLoading(false);
    }, [healthContext, sessionId]);

    const handleSend = () => {
        if (!input.trim()) return;
        processQuery(input.trim());
        setInput('');
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
    };

    const handleCopy = (text, idx) => {
        navigator.clipboard.writeText(text);
        setCopied(idx);
        setTimeout(() => setCopied(null), 2000);
    };

    const handleDownloadSummary = async () => {
        try {
            const res = await api.get('/patients/health-summary');
            const blob = new Blob([res.data.summary], { type: 'text/markdown' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `health-summary-${new Date().toISOString().slice(0, 10)}.md`;
            a.click();
            URL.revokeObjectURL(url);
        } catch { /* silent */ }
    };

    const handleNewConversation = () => {
        setMessages([]);
        setSessionId(null);
        setError(null);
    };

    const handleRetry = (query) => {
        // Remove error message and retry
        setMessages(prev => prev.filter(m => !m.isError));
        setError(null);
        processQuery(query);
    };

    // Group messages by date for date separators
    const getDateLabel = (date) => {
        const today = new Date();
        const d = new Date(date);
        if (d.toDateString() === today.toDateString()) return 'Today';
        const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
        if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    // Determine if we should show a date separator before this message
    const shouldShowDateSep = (i) => {
        if (i === 0) return true;
        const prev = messages[i - 1];
        const curr = messages[i];
        return getDateLabel(prev.time) !== getDateLabel(curr.time);
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 60px)', maxWidth: '800px', margin: '0 auto' }}>

            {/* Header */}
            <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                            width: '40px', height: '40px', borderRadius: '12px',
                            background: 'linear-gradient(135deg, #E0AA3E, #c4922e)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                            <Bot size={22} color="#fff" />
                        </div>
                        <div>
                            <h1 style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
                                Health Assistant
                            </h1>
                            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>
                                Ask about your health records, medications, and visits
                            </p>
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                        {messages.length > 0 && (
                            <button onClick={handleNewConversation} style={{
                                display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 14px',
                                borderRadius: '8px', border: '1px solid var(--border)', background: 'none',
                                color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: '500', cursor: 'pointer'
                            }}>
                                <Plus size={14} /> New Chat
                            </button>
                        )}
                        <button onClick={handleDownloadSummary} style={{
                            display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 14px',
                            borderRadius: '8px', border: '1px solid var(--border)', background: 'none',
                            color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: '500', cursor: 'pointer'
                        }}>
                            <Download size={14} /> Export Summary
                        </button>
                    </div>
                </div>
            </div>

            {/* Chat Area */}
            <div style={{ flex: 1, overflow: 'auto', padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>

                {/* Welcome + Quick Actions if no messages */}
                {messages.length === 0 && historyLoaded && (
                    <div style={{ textAlign: 'center', padding: '2rem 0' }}>
                        <div style={{
                            width: '60px', height: '60px', borderRadius: '16px', margin: '0 auto 16px',
                            background: 'linear-gradient(135deg, rgba(224,170,62,0.15), rgba(224,170,62,0.05))',
                            display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                            <Sparkles size={28} color="#E0AA3E" />
                        </div>
                        <h2 style={{ fontSize: '1.2rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 6px' }}>
                            How can I help you today?
                        </h2>
                        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '0 0 24px' }}>
                            I can answer questions about your health records, medications, visits, and more.
                        </p>

                        {/* Quick Action Buttons */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', maxWidth: '600px', margin: '0 auto' }}>
                            {QUICK_ACTIONS.map((qa, i) => (
                                <button
                                    key={i}
                                    onClick={() => processQuery(qa.prompt)}
                                    style={{
                                        display: 'flex', alignItems: 'center', gap: '8px',
                                        padding: '12px 14px', borderRadius: '10px',
                                        border: '1px solid var(--border)', backgroundColor: 'var(--bg-surface)',
                                        color: 'var(--text-primary)', fontSize: '0.82rem', fontWeight: '500',
                                        cursor: 'pointer', textAlign: 'left',
                                        transition: 'all 0.15s ease'
                                    }}
                                    onMouseEnter={e => { e.currentTarget.style.borderColor = qa.color + '55'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
                                    onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.transform = 'none'; }}
                                >
                                    <qa.icon size={16} style={{ color: qa.color, flexShrink: 0 }} />
                                    {qa.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Restored history indicator */}
                {messages.length > 0 && messages[0]?.restored && (
                    <div style={{ textAlign: 'center', padding: '6px 0', marginBottom: '4px' }}>
                        <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)', background: 'var(--bg-surface)', padding: '4px 12px', borderRadius: '12px', border: '1px solid var(--border)' }}>
                            <MessageSquare size={10} style={{ display: 'inline', verticalAlign: '-1px', marginRight: '4px' }} />
                            Previous conversation restored
                        </span>
                    </div>
                )}

                {/* Messages */}
                {messages.map((msg, i) => (
                    <React.Fragment key={i}>
                        {/* Date separator */}
                        {shouldShowDateSep(i) && (
                            <div style={{ textAlign: 'center', padding: '8px 0 4px' }}>
                                <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', background: 'var(--bg-surface)', padding: '3px 10px', borderRadius: '10px', border: '1px solid var(--border)' }}>
                                    {getDateLabel(msg.time)}
                                </span>
                            </div>
                        )}

                        {/* Error message */}
                        {msg.isError ? (
                            <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                                <div style={{
                                    width: '32px', height: '32px', borderRadius: '10px', flexShrink: 0,
                                    background: 'rgba(239,68,68,0.12)',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: '2px'
                                }}>
                                    <AlertTriangle size={16} color="#ef4444" />
                                </div>
                                <div style={{
                                    padding: '12px 16px', borderRadius: '12px',
                                    backgroundColor: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.15)',
                                    borderBottomLeftRadius: '4px'
                                }}>
                                    <div style={{ fontSize: '0.88rem', color: '#fca5a5', lineHeight: '1.6' }}>
                                        Sorry, I couldn't process your request right now. This could be a temporary issue with the AI service.
                                    </div>
                                    <button onClick={() => handleRetry(msg.retryQuery)} style={{
                                        marginTop: '8px', display: 'flex', alignItems: 'center', gap: '6px',
                                        padding: '6px 12px', borderRadius: '8px',
                                        border: '1px solid rgba(239,68,68,0.3)',
                                        background: 'rgba(239,68,68,0.08)',
                                        color: '#ef4444', fontSize: '0.75rem', fontWeight: 600,
                                        cursor: 'pointer'
                                    }}>
                                        <RotateCcw size={12} /> Try Again
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div style={{
                                display: 'flex',
                                justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
                                gap: '10px'
                            }}>
                                {msg.role === 'assistant' && (
                                    <div style={{
                                        width: '32px', height: '32px', borderRadius: '10px', flexShrink: 0,
                                        background: 'linear-gradient(135deg, #E0AA3E, #c4922e)',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: '2px'
                                    }}>
                                        <Bot size={16} color="#fff" />
                                    </div>
                                )}
                                <div style={{ maxWidth: '75%', display: 'flex', flexDirection: 'column', gap: '0' }}>
                                    <div style={{
                                        padding: '12px 16px', borderRadius: '12px',
                                        backgroundColor: msg.role === 'user' ? 'rgba(224,170,62,0.12)' : 'var(--bg-surface)',
                                        border: msg.role === 'user' ? '1px solid rgba(224,170,62,0.2)' : '1px solid var(--border)',
                                        borderBottomRightRadius: msg.role === 'user' ? '4px' : '12px',
                                        borderBottomLeftRadius: msg.role === 'user' ? '12px' : '4px',
                                    }}>
                                        {/* Render content — markdown for assistant, plain for user */}
                                        <div style={{ color: 'var(--text-primary)' }}>
                                            {msg.role === 'assistant' ? renderMarkdown(msg.content) : (
                                                <div style={{ fontSize: '0.88rem', lineHeight: '1.6', whiteSpace: 'pre-wrap' }}>{msg.content}</div>
                                            )}
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                                            <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                {msg.time.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                                                {msg.source === 'local' && ' · from your records'}
                                                {msg.source === 'ai' && msg.provider && <span style={{ color: '#22c55e' }}>· ✨ AI ({msg.provider})</span>}
                                                {msg.restored && <span style={{ color: 'var(--text-dim)' }}>· restored</span>}
                                            </span>
                                            {msg.role === 'assistant' && (
                                                <button onClick={() => handleCopy(msg.content, i)} style={{
                                                    background: 'none', border: 'none', color: 'var(--text-dim)',
                                                    cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center', gap: '3px',
                                                    fontSize: '0.65rem'
                                                }}>
                                                    {copied === i ? <><Check size={11} color="#22c55e" /> Copied</> : <><Copy size={11} /> Copy</>}
                                                </button>
                                            )}
                                        </div>
                                        {/* Action trigger buttons */}
                                        {msg.action && (
                                            <button onClick={() => {
                                                const actionRoutes = {
                                                    'BOOK_APPOINTMENT': '/appointments',
                                                    'SEND_MESSAGE': '/messages',
                                                    'VIEW_MEDICATIONS': '/health',
                                                    'VIEW_VISITS': '/visits',
                                                };
                                                const route = actionRoutes[msg.action.type];
                                                if (route) navigate(route);
                                            }} style={{
                                                marginTop: '8px', display: 'flex', alignItems: 'center', gap: '6px',
                                                padding: '6px 12px', borderRadius: '8px',
                                                border: '1px solid rgba(224,170,62,0.3)',
                                                background: 'rgba(224,170,62,0.06)',
                                                color: '#E0AA3E', fontSize: '0.75rem', fontWeight: 600,
                                                cursor: 'pointer', width: 'fit-content'
                                            }}>
                                                {msg.action.type === 'BOOK_APPOINTMENT' && '📅 Book Appointment'}
                                                {msg.action.type === 'SEND_MESSAGE' && '💬 Message Doctor'}
                                                {msg.action.type === 'VIEW_MEDICATIONS' && '💊 View Medications'}
                                                {msg.action.type === 'VIEW_VISITS' && '📋 View Visits'}
                                            </button>
                                        )}
                                    </div>

                                    {/* Follow-up suggestions — only on last assistant message, not restored */}
                                    {msg.role === 'assistant' && msg.followUps && i === messages.length - 1 && !msg.restored && (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '8px' }}>
                                            {msg.followUps.map((fu, fi) => (
                                                <button key={fi} onClick={() => processQuery(fu)} style={{
                                                    display: 'flex', alignItems: 'center', gap: '6px',
                                                    padding: '7px 12px', borderRadius: '8px',
                                                    border: '1px solid var(--border)', background: 'none',
                                                    color: 'var(--text-muted)', fontSize: '0.75rem', fontWeight: 500,
                                                    cursor: 'pointer', textAlign: 'left',
                                                    transition: 'all 0.15s ease'
                                                }}
                                                onMouseEnter={e => { e.currentTarget.style.borderColor = '#E0AA3E55'; e.currentTarget.style.color = '#E0AA3E'; }}
                                                onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-muted)'; }}
                                                >
                                                    <ChevronRight size={12} style={{ flexShrink: 0 }} />
                                                    {fu}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                {msg.role === 'user' && (
                                    <div style={{
                                        width: '32px', height: '32px', borderRadius: '10px', flexShrink: 0,
                                        background: 'rgba(224,170,62,0.12)',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: '2px'
                                    }}>
                                        <User size={16} color="#E0AA3E" />
                                    </div>
                                )}
                            </div>
                        )}
                    </React.Fragment>
                ))}

                {/* Typing indicator */}
                {loading && (
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        <div style={{
                            width: '32px', height: '32px', borderRadius: '10px', flexShrink: 0,
                            background: 'linear-gradient(135deg, #E0AA3E, #c4922e)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                            <Bot size={16} color="#fff" />
                        </div>
                        <div style={{
                            padding: '12px 16px', borderRadius: '12px',
                            backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)',
                            display: 'flex', alignItems: 'center', gap: '8px'
                        }}>
                            <RefreshCw size={14} color="#E0AA3E" style={{ animation: 'spin 1s linear infinite' }} />
                            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Looking through your records...</span>
                        </div>
                    </div>
                )}

                <div ref={chatEndRef} />
            </div>

            {/* Medical Disclaimer */}
            <div style={{ padding: '0 24px', textAlign: 'center' }}>
                <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)' }}>
                    ⚕️ This is not medical advice. Always consult your healthcare provider for medical decisions.
                </span>
            </div>

            {/* Input Bar */}
            <div style={{
                padding: '10px 24px 16px', borderTop: '1px solid var(--border)',
                display: 'flex', alignItems: 'center', gap: '10px'
            }}>
                <input
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask about your health records..."
                    disabled={loading}
                    style={{
                        flex: 1, padding: '12px 16px', borderRadius: '12px',
                        border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
                        color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none',
                        opacity: loading ? 0.6 : 1
                    }}
                    onFocus={e => e.target.style.borderColor = '#E0AA3E'}
                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                />
                <button
                    onClick={handleSend}
                    disabled={!input.trim() || loading}
                    style={{
                        width: '44px', height: '44px', borderRadius: '12px', border: 'none',
                        backgroundColor: input.trim() && !loading ? '#E0AA3E' : 'var(--border)',
                        color: input.trim() && !loading ? '#000' : 'var(--text-dim)',
                        cursor: input.trim() && !loading ? 'pointer' : 'default',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        transition: 'all 0.15s ease'
                    }}
                >
                    <Send size={18} />
                </button>
            </div>

            {/* Spin animation */}
            <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
        </div>
    );
};

/**
 * Local fallback: parse health context to answer common questions
 */
function generateLocalAnswer(query, ctx) {
    const q = query.toLowerCase();

    // If no health context loaded at all, give a helpful but honest response
    if (!ctx?.summary) {
        // Still try to answer common questions with a helpful redirect
        if (q.includes('doctor') || q.includes('physician')) {
            return `🩺 **Your Doctors**\n\nI'm having trouble loading your full health records right now, but you can see all your connected doctors on the **My Doctors** page.\n\n💡 Go to **My Doctors** from the sidebar to see your full list of physicians.`;
        }
        if (q.includes('medication') || q.includes('medicine')) {
            return `💊 **Your Medications**\n\nI'm having trouble loading your records right now. You can view your current medications in your **Health Profile**.\n\n💡 Go to **Health Profile** from the sidebar to see all your medications.`;
        }
        if (q.includes('allerg')) {
            return `⚠️ **Your Allergies**\n\nI'm having trouble loading your records right now. You can check your allergies in your **Health Profile**.\n\n💡 Go to **Health Profile** from the sidebar.`;
        }
        return `I'm having trouble loading your health records at the moment. In the meantime, you can:\n\n- Go to **My Doctors** to see your connected physicians\n- Go to **Health Profile** to view medications, allergies, and conditions\n- Go to **Appointments** to check upcoming visits\n\nPlease try again in a moment — the AI assistant may need a few seconds to connect.`;
    }

    const summary = ctx.summary;
    const stats = ctx.stats;

    // Doctors / physicians query (must be before generic 'doctor' match)
    if (q.includes('doctor') && (q.includes('who') || q.includes('my') || q.includes('list'))) {
        const visitSection = summary.split('## Recent Visits')[1]?.split('## Family')[0]?.trim();
        if (visitSection) {
            return `🩺 **Your Doctors (from recent visits):**\n\n${visitSection}\n\nYou can see all your connected doctors on the **My Doctors** page in the sidebar.`;
        }
        return `You can see all your connected doctors on the **My Doctors** page.\n\n💡 Go to **My Doctors** from the sidebar for your full physician list.`;
    }

    // Medication queries
    if (q.includes('medication') || q.includes('medicine') || q.includes('drug') || q.includes('prescri')) {
        // Extract everything between "## Current Medications" and the next "## " header
        const medMatch = summary.match(/## Current Medications\n([\s\S]*?)(?=\n## [^#]|$)/);
        const medSection = medMatch?.[1]?.trim();
        if (medSection && !medSection.includes('No current medications')) {
            return `💊 **Your Current Medications:**\n\n${medSection}\n\nYou have ${stats.medications} active medication(s) on file. Always consult your doctor before making changes.`;
        }
        if (stats.medications > 0) {
            return `You have ${stats.medications} medication(s) on file. Check your Health Profile for details.`;
        }
        return `No medications found on your records. If you're taking medications, you can add them in your **Health Profile**, or they'll appear automatically after a doctor prescribes them during a visit.`;
    }

    // Allergy queries
    if (q.includes('allerg')) {
        const allergySection = summary.split('## Allergies')[1]?.split('##')[0]?.trim();
        if (allergySection) {
            return `⚠️ **Your Allergies:**\n\n${allergySection}\n\nYou have ${stats.allergies} allergy(ies) recorded. Make sure any new doctor is aware of these.`;
        }
        return `You have ${stats.allergies} allergy(ies) on file.`;
    }

    // Condition queries
    if (q.includes('condition') || q.includes('chronic') || q.includes('diagnosis')) {
        const condSection = summary.split('## Chronic Conditions')[1]?.split('##')[0]?.trim();
        if (condSection) {
            return `❤️ **Your Chronic Conditions:**\n\n${condSection}\n\nTotal: ${stats.conditions} condition(s).`;
        }
        return `You have ${stats.conditions} chronic condition(s) on file.`;
    }

    // Visit queries — with optional doctor name filtering
    if (q.includes('visit') || q.includes('appointment') || q.includes('consult') || q.includes('summarize') || q.includes('summary')) {
        const visitSection = summary.split('## Recent Visits')[1]?.split('## Family')[0]?.trim();
        if (!visitSection) {
            return `You have ${stats.recentVisits} visit(s) on file. Check your **Visit Inbox** for details.`;
        }

        // Check if user is asking about a specific doctor
        const drMatch = query.match(/(?:dr\.?\s*|doctor\s+)([a-z]+(?:\s+[a-z]+)?)/i);
        if (drMatch) {
            const drName = drMatch[1].toLowerCase();
            // Filter visit entries by doctor name
            const visitBlocks = visitSection.split('###').filter(b => b.trim());
            const matched = visitBlocks.filter(b => b.toLowerCase().includes(drName));
            if (matched.length > 0) {
                const filtered = matched.map(b => '###' + b).join('\n');
                return `📋 **Visits with Dr. ${drMatch[1]}:**\n\n${filtered}`;
            }
            return `I couldn't find any visits with **Dr. ${drMatch[1]}** in your recent records.\n\nYour recent visits are with:\n\n${visitSection}\n\n💡 If this was an external visit, make sure you've logged it in your **Visit Inbox**.`;
        }

        return `📋 **Your Recent Visits:**\n\n${visitSection}\n\nShowing your last ${stats.recentVisits} visit(s).`;
    }

    // Family queries
    if (q.includes('family') || q.includes('child') || q.includes('spouse') || q.includes('member') || q.includes('dependent')) {
        const familySection = summary.split('## Family Members')[1]?.trim();
        if (familySection) {
            return `👨‍👩‍👧 **Your Family Members:**\n\n${familySection}\n\nTotal: ${stats.familyMembers} family member(s).`;
        }
        return `You have ${stats.familyMembers} family member(s) on file.`;
    }

    // Summary / general
    if (q.includes('summary') || q.includes('overview') || q.includes('everything') || q.includes('share')) {
        return `📋 **Your Complete Health Summary:**\n\n${summary}\n\n---\n💡 You can download this summary using the "Export Summary" button above to share with your doctor.`;
    }

    // Default
    return `Based on your records:\n\n- ${stats.allergies} allergy(ies)\n- ${stats.conditions} chronic condition(s)\n- ${stats.medications} active medication(s)\n- ${stats.recentVisits} recent visit(s)\n- ${stats.familyMembers} family member(s)\n\nTry asking about specific topics like "my medications", "my allergies", "recent visits", or "who are my doctors".`;
}


export default HealthChatPage;
