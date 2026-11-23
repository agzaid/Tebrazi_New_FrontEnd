import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Bot, Send, User, Pill, FileText, Heart,
    ClipboardList, Download, Copy, Check, Sparkles,
    AlertTriangle, Stethoscope, RefreshCw, Plus,
    MessageSquare, ChevronRight
} from 'lucide-react';
import patientApi from '../patientApi';

/**
 * HealthChatPage — the patient's AI health assistant.
 *
 * Endpoints: GET /health-summary, GET /chat/history, POST /chat.
 *
 * When the server answers 503 "AI assistant is not configured" nothing is persisted, so the
 * exchange is answered locally from the health summary and flagged as not saved.
 */

const QUICK_ACTIONS = [
    { label: 'My Health Summary', icon: ClipboardList, color: '#E0AA3E', prompt: 'Give me a complete summary of my health records that I can share with a new doctor.' },
    { label: 'My Medications', icon: Pill, color: '#22c55e', prompt: 'What medications am I currently taking? Include dosages and frequency.' },
    { label: 'My Allergies', icon: AlertTriangle, color: '#ef4444', prompt: 'List all my known allergies with their severity levels.' },
    { label: 'Recent Visits', icon: FileText, color: '#3b82f6', prompt: 'Summarize my recent doctor visits including diagnoses and treatment plans.' },
    { label: 'My Conditions', icon: Heart, color: '#f59e0b', prompt: 'What chronic conditions do I have on record?' },
    { label: 'Family Overview', icon: Stethoscope, color: '#a855f7', prompt: 'Give me a health overview of my family members.' },
];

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

/** Minimal markdown renderer — bold, italic/code, bullets, headers, rules. */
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

        if (trimmed.startsWith('### ')) {
            flushList();
            elements.push(<div key={i} style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-main)', margin: '10px 0 4px' }}>{renderInline(trimmed.slice(4))}</div>);
            return;
        }
        if (trimmed.startsWith('## ')) {
            flushList();
            elements.push(<div key={i} style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)', margin: '12px 0 4px' }}>{renderInline(trimmed.slice(3))}</div>);
            return;
        }
        if (trimmed.startsWith('# ')) {
            flushList();
            elements.push(<div key={i} style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)', margin: '12px 0 6px' }}>{renderInline(trimmed.slice(2))}</div>);
            return;
        }

        if (trimmed === '---' || trimmed === '***') {
            flushList();
            elements.push(<hr key={i} style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '8px 0' }} />);
            return;
        }

        if (trimmed.startsWith('- ') || trimmed.startsWith('• ') || trimmed.match(/^\d+\.\s/)) {
            listItems.push(trimmed.replace(/^[-•]\s/, '').replace(/^\d+\.\s/, ''));
            return;
        }

        if (trimmed === '') {
            flushList();
            elements.push(<div key={i} style={{ height: '6px' }} />);
            return;
        }

        flushList();
        elements.push(<div key={i} style={{ fontSize: '0.88rem', lineHeight: '1.6', marginBottom: '2px' }}>{renderInline(trimmed)}</div>);
    });

    flushList();
    return elements;
}

function renderInline(text) {
    if (!text) return text;

    const parts = [];
    let remaining = text;
    let key = 0;

    while (remaining.length > 0) {
        const boldMatch = remaining.match(/\*\*(.+?)\*\*/);
        if (boldMatch) {
            const before = remaining.slice(0, boldMatch.index);
            if (before) parts.push(<span key={key++}>{processCode(before)}</span>);
            parts.push(<strong key={key++} style={{ fontWeight: 700, color: 'var(--text-main)' }}>{processCode(boldMatch[1])}</strong>);
            remaining = remaining.slice(boldMatch.index + boldMatch[0].length);
        } else {
            parts.push(<span key={key++}>{processCode(remaining)}</span>);
            break;
        }
    }

    return parts.length === 1 ? parts[0] : parts;
}

function processCode(text) {
    if (!text) return text;
    const parts = text.split(/`([^`]+)`/);
    if (parts.length === 1) return text;
    return parts.map((part, i) =>
        i % 2 === 1
            ? <code key={i} style={{ background: 'rgba(224,170,62,0.1)', padding: '1px 5px', borderRadius: '4px', fontSize: '0.82rem', fontFamily: 'monospace', color: '#E0AA3E' }}>{part}</code>
            : part
    );
}

const AI_UNAVAILABLE_NOTICE = '\n\n---\n*ℹ️ The AI assistant is unavailable right now. This answer comes from your own health records and was not saved to your chat history.*';

const HealthChatPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [healthContext, setHealthContext] = useState(null);
    const [copied, setCopied] = useState(null);
    const [sessionId, setSessionId] = useState(null);
    const [historyLoaded, setHistoryLoaded] = useState(false);
    const [historyError, setHistoryError] = useState('');
    const [aiUnavailable, setAiUnavailable] = useState('');
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState('');
    const chatEndRef = useRef(null);

    // Health context (also the local-answer source) + conversation history.
    useEffect(() => {
        patientApi.get('/health-summary')
            .then(r => setHealthContext(r.data))
            .catch(() => { /* local answers degrade gracefully when this is missing */ });

        patientApi.get('/chat/history')
            .then(r => {
                const history = Array.isArray(r.data) ? r.data : [];
                if (history.length > 0) {
                    setMessages(history.map(h => ({
                        role: h.role,
                        content: h.content,
                        time: new Date(h.createdAt),
                        action: h.action,
                        source: h.role === 'assistant' ? 'ai' : undefined,
                        persisted: true,
                        restored: true,
                    })));
                    setSessionId(history[history.length - 1]?.sessionId || null);
                }
                setHistoryLoaded(true);
            })
            .catch(() => {
                setHistoryError(t('patient.chat.historyFailed', 'Could not load your previous conversation.'));
                setHistoryLoaded(true);
            });
    }, [t]);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const loadHealthContext = useCallback(async () => {
        if (healthContext) return healthContext;
        try {
            const r = await patientApi.get('/health-summary');
            setHealthContext(r.data);
            return r.data;
        } catch {
            return null;
        }
    }, [healthContext]);

    const processQuery = useCallback(async (query) => {
        setMessages(prev => [...prev, { role: 'user', content: query, time: new Date(), persisted: true }]);
        setLoading(true);

        let unavailableReason = '';
        try {
            const res = await patientApi.post('/chat', { question: query, sessionId });
            const answer = res.data;
            if (answer?.content) {
                if (answer.sessionId) setSessionId(answer.sessionId);
                setAiUnavailable('');
                setMessages(prev => [...prev, {
                    role: 'assistant',
                    content: answer.content,
                    time: answer.createdAt ? new Date(answer.createdAt) : new Date(),
                    source: 'ai',
                    action: answer.action,
                    persisted: true,
                    followUps: getFollowUps(query),
                }]);
                setLoading(false);
                return;
            }
            unavailableReason = t('patient.chat.emptyAnswer', 'The assistant returned an empty answer.');
        } catch (err) {
            const status = err?.response?.status;
            const body = err?.response?.data || {};
            if (status === 503) {
                unavailableReason = body.error || t('patient.chat.notConfigured', 'AI assistant is not configured');
            } else if (status === 429) {
                unavailableReason = body.message || body.error || t('patient.chat.rateLimited', 'Monthly AI limit reached.');
            } else if (status === 403) {
                unavailableReason = body.message || body.error || t('patient.chat.notOnPlan', 'The AI assistant is not included in your plan.');
            } else if (status === 400) {
                unavailableReason = body.message || body.error || t('patient.chat.badQuestion', 'That question could not be sent.');
            } else {
                unavailableReason = t('patient.chat.unreachable', 'The AI assistant is temporarily unreachable.');
            }
        }

        // The exchange was not persisted — answer from the local health summary and say so.
        setAiUnavailable(unavailableReason);
        const ctx = await loadHealthContext();
        setMessages(prev => [...prev, {
            role: 'assistant',
            content: generateLocalAnswer(query, ctx) + AI_UNAVAILABLE_NOTICE,
            time: new Date(),
            source: 'local',
            persisted: false,
            followUps: getFollowUps(query),
        }]);
        setLoading(false);
    }, [sessionId, loadHealthContext, t]);

    const handleSend = () => {
        if (!input.trim() || loading) return;
        processQuery(input.trim());
        setInput('');
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
    };

    const handleCopy = (text, idx) => {
        navigator.clipboard?.writeText(text);
        setCopied(idx);
        setTimeout(() => setCopied(null), 2000);
    };

    const handleDownloadSummary = async () => {
        setExporting(true);
        setExportError('');
        try {
            const res = await patientApi.get('/health-summary');
            setHealthContext(res.data);
            const blob = new Blob([res.data.summary || ''], { type: 'text/markdown' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `health-summary-${new Date().toISOString().slice(0, 10)}.md`;
            a.click();
            URL.revokeObjectURL(url);
        } catch {
            setExportError(t('patient.chat.exportFailed', 'Failed to export your health summary.'));
        } finally {
            setExporting(false);
        }
    };

    const handleNewConversation = () => {
        setMessages([]);
        setSessionId(null);
        setAiUnavailable('');
    };

    const getDateLabel = (date) => {
        const today = new Date();
        const d = new Date(date);
        if (d.toDateString() === today.toDateString()) return t('common.today', 'Today');
        const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
        if (d.toDateString() === yesterday.toDateString()) return t('common.yesterday', 'Yesterday');
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    const shouldShowDateSep = (i) => {
        if (i === 0) return true;
        return getDateLabel(messages[i - 1].time) !== getDateLabel(messages[i].time);
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 60px)', maxWidth: '800px', margin: '0 auto' }}>

            {/* Header */}
            <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                            width: '40px', height: '40px', borderRadius: '12px',
                            background: 'linear-gradient(135deg, #E0AA3E, #c4922e)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                            <Bot size={22} color="#fff" />
                        </div>
                        <div>
                            <h1 style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-main)', margin: 0 }}>
                                {t('patient.chat.title', 'Health Assistant')}
                            </h1>
                            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>
                                {t('patient.chat.subtitle', 'Ask about your health records, medications, and visits')}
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
                                <Plus size={14} /> {t('patient.chat.newChat', 'New Chat')}
                            </button>
                        )}
                        <button onClick={handleDownloadSummary} disabled={exporting} style={{
                            display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 14px',
                            borderRadius: '8px', border: '1px solid var(--border)', background: 'none',
                            color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: '500',
                            cursor: exporting ? 'wait' : 'pointer'
                        }}>
                            <Download size={14} /> {exporting ? t('common.exporting', 'Exporting...') : t('patient.chat.exportSummary', 'Export Summary')}
                        </button>
                    </div>
                </div>

                {exportError && (
                    <div style={{ marginTop: '10px', fontSize: '0.78rem', color: '#fca5a5' }}>{exportError}</div>
                )}
                {historyError && (
                    <div style={{ marginTop: '10px', fontSize: '0.78rem', color: '#fca5a5' }}>{historyError}</div>
                )}
                {aiUnavailable && (
                    <div style={{
                        marginTop: '10px', padding: '8px 12px', borderRadius: '8px',
                        background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)',
                        display: 'flex', alignItems: 'center', gap: '8px'
                    }}>
                        <AlertTriangle size={14} color="#f59e0b" style={{ flexShrink: 0 }} />
                        <span style={{ fontSize: '0.78rem', color: '#f59e0b' }}>
                            {aiUnavailable} — {t('patient.chat.localOnly', 'answers below come from your own records and are not saved.')}
                        </span>
                    </div>
                )}
            </div>

            {/* Chat area */}
            <div style={{ flex: 1, overflow: 'auto', padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>

                {messages.length === 0 && historyLoaded && (
                    <div style={{ textAlign: 'center', padding: '2rem 0' }}>
                        <div style={{
                            width: '60px', height: '60px', borderRadius: '16px', margin: '0 auto 16px',
                            background: 'linear-gradient(135deg, rgba(224,170,62,0.15), rgba(224,170,62,0.05))',
                            display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                            <Sparkles size={28} color="#E0AA3E" />
                        </div>
                        <h2 style={{ fontSize: '1.2rem', fontWeight: '700', color: 'var(--text-main)', margin: '0 0 6px' }}>
                            {t('patient.chat.welcome', 'How can I help you today?')}
                        </h2>
                        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '0 0 24px' }}>
                            {t('patient.chat.welcomeSub', 'I can answer questions about your health records, medications, visits, and more.')}
                        </p>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', maxWidth: '600px', margin: '0 auto' }}>
                            {QUICK_ACTIONS.map((qa) => (
                                <button
                                    key={qa.label}
                                    onClick={() => processQuery(qa.prompt)}
                                    style={{
                                        display: 'flex', alignItems: 'center', gap: '8px',
                                        padding: '12px 14px', borderRadius: '10px',
                                        border: '1px solid var(--border)', backgroundColor: 'var(--bg-surface)',
                                        color: 'var(--text-main)', fontSize: '0.82rem', fontWeight: '500',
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

                {messages.length === 0 && !historyLoaded && (
                    <div style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                        <RefreshCw size={16} color="#E0AA3E" style={{ animation: 'spin 1s linear infinite', verticalAlign: 'middle', marginRight: 8 }} />
                        {t('patient.chat.loadingHistory', 'Loading your conversation...')}
                    </div>
                )}

                {messages.length > 0 && messages[0]?.restored && (
                    <div style={{ textAlign: 'center', padding: '6px 0', marginBottom: '4px' }}>
                        <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', background: 'var(--bg-surface)', padding: '4px 12px', borderRadius: '12px', border: '1px solid var(--border)' }}>
                            <MessageSquare size={10} style={{ display: 'inline', verticalAlign: '-1px', marginRight: '4px' }} />
                            {t('patient.chat.restored', 'Previous conversation restored')}
                        </span>
                    </div>
                )}

                {messages.map((msg, i) => (
                    <React.Fragment key={i}>
                        {shouldShowDateSep(i) && (
                            <div style={{ textAlign: 'center', padding: '8px 0 4px' }}>
                                <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', background: 'var(--bg-surface)', padding: '3px 10px', borderRadius: '10px', border: '1px solid var(--border)' }}>
                                    {getDateLabel(msg.time)}
                                </span>
                            </div>
                        )}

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
                            <div style={{ maxWidth: '75%', display: 'flex', flexDirection: 'column' }}>
                                <div style={{
                                    padding: '12px 16px', borderRadius: '12px',
                                    backgroundColor: msg.role === 'user' ? 'rgba(224,170,62,0.12)' : 'var(--bg-surface)',
                                    border: msg.role === 'user' ? '1px solid rgba(224,170,62,0.2)' : '1px solid var(--border)',
                                    borderBottomRightRadius: msg.role === 'user' ? '4px' : '12px',
                                    borderBottomLeftRadius: msg.role === 'user' ? '12px' : '4px',
                                }}>
                                    <div style={{ color: 'var(--text-main)' }}>
                                        {msg.role === 'assistant'
                                            ? renderMarkdown(msg.content)
                                            : <div style={{ fontSize: '0.88rem', lineHeight: '1.6', whiteSpace: 'pre-wrap' }}>{msg.content}</div>}
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', gap: '8px' }}>
                                        <span style={{ fontSize: '0.6rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            {msg.time.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                                            {msg.source === 'local' && ' · from your records'}
                                            {msg.source === 'ai' && !msg.restored && <span style={{ color: '#22c55e' }}>· ✨ AI</span>}
                                            {msg.restored && <span>· restored</span>}
                                            {msg.persisted === false && <span style={{ color: '#f59e0b' }}>· not saved</span>}
                                        </span>
                                        {msg.role === 'assistant' && (
                                            <button onClick={() => handleCopy(msg.content, i)} style={{
                                                background: 'none', border: 'none', color: 'var(--text-muted)',
                                                cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center', gap: '3px',
                                                fontSize: '0.65rem'
                                            }}>
                                                {copied === i
                                                    ? <><Check size={11} color="#22c55e" /> {t('common.copied', 'Copied')}</>
                                                    : <><Copy size={11} /> {t('common.copy', 'Copy')}</>}
                                            </button>
                                        )}
                                    </div>
                                    {msg.action?.type && ACTION_ROUTES[msg.action.type] && (
                                        <button onClick={() => navigate(ACTION_ROUTES[msg.action.type])} style={{
                                            marginTop: '8px', display: 'flex', alignItems: 'center', gap: '6px',
                                            padding: '6px 12px', borderRadius: '8px',
                                            border: '1px solid rgba(224,170,62,0.3)',
                                            background: 'rgba(224,170,62,0.06)',
                                            color: '#E0AA3E', fontSize: '0.75rem', fontWeight: 600,
                                            cursor: 'pointer', width: 'fit-content'
                                        }}>
                                            {ACTION_LABELS[msg.action.type]}
                                        </button>
                                    )}
                                </div>

                                {msg.role === 'assistant' && msg.followUps && i === messages.length - 1 && !msg.restored && (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '8px' }}>
                                        {msg.followUps.map((fu) => (
                                            <button key={fu} onClick={() => processQuery(fu)} style={{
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
                    </React.Fragment>
                ))}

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
                            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                                {t('patient.chat.thinking', 'Looking through your records...')}
                            </span>
                        </div>
                    </div>
                )}

                <div ref={chatEndRef} />
            </div>

            {/* Medical disclaimer */}
            <div style={{ padding: '0 24px', textAlign: 'center' }}>
                <span style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>
                    ⚕️ {t('patient.chat.disclaimer', 'This is not medical advice. Always consult your healthcare provider for medical decisions.')}
                </span>
            </div>

            {/* Input bar */}
            <div style={{
                padding: '10px 24px 16px', borderTop: '1px solid var(--border)',
                display: 'flex', alignItems: 'center', gap: '10px'
            }}>
                <input
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={t('patient.chat.placeholder', 'Ask about your health records...')}
                    disabled={loading}
                    style={{
                        flex: 1, padding: '12px 16px', borderRadius: '12px',
                        border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
                        color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none',
                        opacity: loading ? 0.6 : 1
                    }}
                    onFocus={e => { e.target.style.borderColor = '#E0AA3E'; }}
                    onBlur={e => { e.target.style.borderColor = 'var(--border)'; }}
                />
                <button
                    onClick={handleSend}
                    disabled={!input.trim() || loading}
                    style={{
                        width: '44px', height: '44px', borderRadius: '12px', border: 'none',
                        backgroundColor: input.trim() && !loading ? '#E0AA3E' : 'var(--border)',
                        color: input.trim() && !loading ? '#000' : 'var(--text-muted)',
                        cursor: input.trim() && !loading ? 'pointer' : 'default',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        transition: 'all 0.15s ease'
                    }}
                >
                    <Send size={18} />
                </button>
            </div>

            <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
        </div>
    );
};

const ACTION_ROUTES = {
    VIEW_MEDICATIONS: '/health-profile',
    VIEW_VISITS: '/visit-inbox',
};

const ACTION_LABELS = {
    VIEW_MEDICATIONS: '💊 View Medications',
    VIEW_VISITS: '📋 View Visits',
};

/** Local fallback: answer from the health summary when the assistant cannot be reached. */
function generateLocalAnswer(query, ctx) {
    const q = query.toLowerCase();

    if (!ctx?.summary) {
        if (q.includes('doctor') || q.includes('physician')) {
            return `🩺 **Your Doctors**\n\nI could not load your full health records just now, but your connected doctors are listed on the **My Care Team** page.`;
        }
        if (q.includes('medication') || q.includes('medicine')) {
            return `💊 **Your Medications**\n\nI could not load your records just now. Your current medications are in your **Health Profile**.`;
        }
        if (q.includes('allerg')) {
            return `⚠️ **Your Allergies**\n\nI could not load your records just now. Your allergies are in your **Health Profile**.`;
        }
        return `I could not load your health records just now. In the meantime you can:\n\n- Open **My Care Team** to see your connected physicians\n- Open **Health Profile** for medications, allergies and conditions\n- Open **Appointments** to check upcoming visits`;
    }

    const summary = ctx.summary;
    const stats = ctx.stats || {};

    if (q.includes('doctor') && (q.includes('who') || q.includes('my') || q.includes('list'))) {
        const visitSection = summary.split('## Recent Visits')[1]?.split('## Family')[0]?.trim();
        if (visitSection) {
            return `🩺 **Your Doctors (from recent visits):**\n\n${visitSection}\n\nYour full list is on the **My Care Team** page.`;
        }
        return `Your connected doctors are listed on the **My Care Team** page.`;
    }

    if (q.includes('medication') || q.includes('medicine') || q.includes('drug') || q.includes('prescri')) {
        const medSection = summary.match(/## Current Medications\n([\s\S]*?)(?=\n## [^#]|$)/)?.[1]?.trim();
        if (medSection && !medSection.includes('No current medications')) {
            return `💊 **Your Current Medications:**\n\n${medSection}\n\nYou have ${stats.medications} active medication(s) on file. Always consult your doctor before making changes.`;
        }
        if (stats.medications > 0) {
            return `You have ${stats.medications} medication(s) on file. Open your **Health Profile** for the details.`;
        }
        return `No medications are on your record. You can add them in your **Health Profile**, or they appear automatically once a doctor prescribes them.`;
    }

    if (q.includes('allerg')) {
        const allergySection = summary.split('## Allergies')[1]?.split('##')[0]?.trim();
        if (allergySection) {
            return `⚠️ **Your Allergies:**\n\n${allergySection}\n\nYou have ${stats.allergies} allergy(ies) recorded. Make sure any new doctor knows about these.`;
        }
        return `You have ${stats.allergies} allergy(ies) on file.`;
    }

    if (q.includes('condition') || q.includes('chronic') || q.includes('diagnosis')) {
        const condSection = summary.split('## Chronic Conditions')[1]?.split('##')[0]?.trim();
        if (condSection) {
            return `❤️ **Your Chronic Conditions:**\n\n${condSection}\n\nTotal: ${stats.conditions} condition(s).`;
        }
        return `You have ${stats.conditions} chronic condition(s) on file.`;
    }

    if (q.includes('visit') || q.includes('appointment') || q.includes('consult')) {
        const visitSection = summary.split('## Recent Visits')[1]?.split('## Family')[0]?.trim();
        if (!visitSection) {
            return `You have ${stats.recentVisits} visit(s) on file. Open **My Visits** for the details.`;
        }

        const drMatch = query.match(/(?:dr\.?\s*|doctor\s+)([a-z]+(?:\s+[a-z]+)?)/i);
        if (drMatch) {
            const drName = drMatch[1].toLowerCase();
            const matched = visitSection.split('###').filter(b => b.trim()).filter(b => b.toLowerCase().includes(drName));
            if (matched.length > 0) {
                return `📋 **Visits with Dr. ${drMatch[1]}:**\n\n${matched.map(b => '###' + b).join('\n')}`;
            }
            return `I could not find any visits with **Dr. ${drMatch[1]}** in your recent records.\n\nYour recent visits are:\n\n${visitSection}`;
        }

        return `📋 **Your Recent Visits:**\n\n${visitSection}\n\nShowing your last ${stats.recentVisits} visit(s).`;
    }

    if (q.includes('family') || q.includes('child') || q.includes('spouse') || q.includes('member') || q.includes('dependent')) {
        const familySection = summary.split('## Family Members')[1]?.trim();
        if (familySection) {
            return `👨‍👩‍👧 **Your Family Members:**\n\n${familySection}\n\nTotal: ${stats.familyMembers} family member(s).`;
        }
        return `You have ${stats.familyMembers} family member(s) on file.`;
    }

    if (q.includes('summary') || q.includes('overview') || q.includes('everything') || q.includes('share')) {
        return `📋 **Your Complete Health Summary:**\n\n${summary}\n\n---\n💡 Use "Export Summary" above to download this and share it with your doctor.`;
    }

    return `Based on your records:\n\n- ${stats.allergies} allergy(ies)\n- ${stats.conditions} chronic condition(s)\n- ${stats.medications} active medication(s)\n- ${stats.recentVisits} recent visit(s)\n- ${stats.familyMembers} family member(s)\n\nTry asking about "my medications", "my allergies", "recent visits" or "who are my doctors".`;
}

export default HealthChatPage;
