import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    Bot, Send, User, Pill, FileText, Heart,
    ClipboardList, Download, Copy, Check, Sparkles,
    AlertTriangle, Stethoscope, RefreshCw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';

/**
 * HealthChatPage — Phase P6: Health Chat AI
 * PF1: Chat interface, PF2: NL health queries, PF3: Med lookup, PF4: Summary generation
 */

const QUICK_ACTIONS = [
    { label: 'My Health Summary', icon: ClipboardList, color: '#E0AA3E', prompt: 'Give me a complete summary of my health records that I can share with a new doctor.' },
    { label: 'My Medications', icon: Pill, color: '#22c55e', prompt: 'What medications am I currently taking? Include dosages and frequency.' },
    { label: 'My Allergies', icon: AlertTriangle, color: '#ef4444', prompt: 'List all my known allergies with their severity levels.' },
    { label: 'Recent Visits', icon: FileText, color: '#3b82f6', prompt: 'Summarize my recent doctor visits including diagnoses and treatment plans.' },
    { label: 'My Conditions', icon: Heart, color: '#f59e0b', prompt: 'What chronic conditions do I have on record?' },
    { label: 'Family Overview', icon: Stethoscope, color: '#a855f7', prompt: 'Give me a health overview of my family members.' },
];

const HealthChatPage = () => {
    const navigate = useNavigate();
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [healthContext, setHealthContext] = useState(null);
    const [copied, setCopied] = useState(null);
    const [sessionId, setSessionId] = useState(null);
    const chatEndRef = useRef(null);

    // Load health context once
    useEffect(() => {
        api.get('/patients/health-summary').then(r => setHealthContext(r.data)).catch(() => {});
    }, []);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const processQuery = useCallback(async (query) => {
        // Add user message
        setMessages(prev => [...prev, { role: 'user', content: query, time: new Date() }]);
        setLoading(true);

        try {
            // Use new RAG-powered health chat endpoint (Phase 2)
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
                }]);
                if (aiRes.data.sessionId) setSessionId(aiRes.data.sessionId);
                setLoading(false);
                return;
            }
        } catch {
            // AI unavailable — fall back to local health data lookup
        }

        // Local fallback: answer from health context
        const answer = generateLocalAnswer(query, healthContext);
        setMessages(prev => [...prev, {
            role: 'assistant',
            content: answer,
            time: new Date(),
            source: 'local'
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
                    <button onClick={handleDownloadSummary} style={{
                        display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 14px',
                        borderRadius: '8px', border: '1px solid var(--border)', background: 'none',
                        color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: '500', cursor: 'pointer'
                    }}>
                        <Download size={14} /> Export Summary
                    </button>
                </div>
            </div>

            {/* Chat Area */}
            <div style={{ flex: 1, overflow: 'auto', padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>

                {/* Welcome + Quick Actions if no messages */}
                {messages.length === 0 && (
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

                {/* Messages */}
                {messages.map((msg, i) => (
                    <div key={i} style={{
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
                        <div style={{
                            maxWidth: '75%', padding: '12px 16px', borderRadius: '12px',
                            backgroundColor: msg.role === 'user' ? 'rgba(224,170,62,0.12)' : 'var(--bg-surface)',
                            border: msg.role === 'user' ? '1px solid rgba(224,170,62,0.2)' : '1px solid var(--border)',
                            borderBottomRightRadius: msg.role === 'user' ? '4px' : '12px',
                            borderBottomLeftRadius: msg.role === 'user' ? '12px' : '4px',
                            position: 'relative'
                        }}>
                            <div style={{
                                fontSize: '0.88rem', color: 'var(--text-primary)', lineHeight: '1.6',
                                whiteSpace: 'pre-wrap'
                            }}>
                                {msg.content}
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                                <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                    {msg.time.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                                    {msg.source === 'local' && ' · from your records'}
                                    {msg.source === 'ai' && msg.provider && <span style={{ color: '#22c55e' }}>· ✨ AI ({msg.provider})</span>}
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
                            {/* Phase 2: Action trigger buttons */}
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

            {/* Input Bar */}
            <div style={{
                padding: '12px 24px 16px', borderTop: '1px solid var(--border)',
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
    if (!ctx?.summary) return "I'm still loading your health records. Please try again in a moment.";

    const q = query.toLowerCase();
    const summary = ctx.summary;
    const stats = ctx.stats;

    // Medication queries
    if (q.includes('medication') || q.includes('medicine') || q.includes('drug') || q.includes('prescri')) {
        const medSection = summary.split('## Current Medications')[1]?.split('##')[0]?.trim();
        if (medSection) {
            return `💊 **Your Current Medications:**\n\n${medSection}\n\nYou have ${stats.medications} active medication(s) on file. Always consult your doctor before making changes.`;
        }
        return `You have ${stats.medications} medication(s) on file. Check your Health Profile for details.`;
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

    // Visit queries
    if (q.includes('visit') || q.includes('doctor') || q.includes('appointment') || q.includes('consult')) {
        const visitSection = summary.split('## Recent Visits')[1]?.split('## Family')[0]?.trim();
        if (visitSection) {
            return `📋 **Your Recent Visits:**\n\n${visitSection}\n\nShowing your last ${stats.recentVisits} visit(s).`;
        }
        return `You have ${stats.recentVisits} recent visit(s) on file.`;
    }

    // Family queries
    if (q.includes('family') || q.includes('child') || q.includes('spouse') || q.includes('layla') || q.includes('ahmed')) {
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
    return `Based on your records:\n\n• ${stats.allergies} allergy(ies)\n• ${stats.conditions} chronic condition(s)\n• ${stats.medications} active medication(s)\n• ${stats.recentVisits} recent visit(s)\n• ${stats.familyMembers} family member(s)\n\nTry asking about specific topics like "my medications", "my allergies", "recent visits", or "health summary".`;
}

export default HealthChatPage;
