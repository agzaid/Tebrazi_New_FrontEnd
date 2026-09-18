import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Newspaper, Plus, X, Heart, Bookmark, MessageCircle,
    Eye, Send, Tag, ExternalLink, Pin, AlertTriangle, BookOpen, FlaskConical, GraduationCap, Copy, FileDown, Lightbulb, CheckCircle
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import ConfirmModal from '../components/ConfirmModal';
import PatientFeed from '../components/PatientFeed';

// Detect user type
const getUserType = () => {
    try { return JSON.parse(localStorage.getItem('user') || '{}').userType || 'PATIENT'; } catch { return 'PATIENT'; }
};

const CATEGORIES = [
    { value: '', label: 'All' },
    { value: 'RESEARCH', label: 'Research', color: '#3b82f6', icon: FlaskConical },
    { value: 'DRUG_ALERT', label: 'Drug Alerts', color: '#ef4444', icon: AlertTriangle },
    { value: 'CLINICAL_UPDATE', label: 'Clinical', color: '#22c55e', icon: BookOpen },
    { value: 'CME', label: 'CME', color: '#0d9488', icon: GraduationCap },
    { value: 'COMMUNITY', label: 'Community', color: '#a855f7', icon: MessageCircle },
    { value: 'GENERAL', label: 'General', color: '#64748b', icon: Newspaper },
];

const CAT_COLOR = { RESEARCH: '#3b82f6', DRUG_ALERT: '#ef4444', CLINICAL_UPDATE: '#22c55e', CME: '#0d9488', COMMUNITY: '#a855f7', GENERAL: '#64748b' };

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box'
};

const NewsfeedPage = () => {
    const { t } = useTranslation();

    // Route patients to PatientFeed
    if (getUserType() !== 'PHYSICIAN') return <PatientFeed />;

    const [articles, setArticles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState('');
    const [showBookmarked, setShowBookmarked] = useState(false);

    // Create form
    const [showCreate, setShowCreate] = useState(false);
    const [form, setForm] = useState({ title: '', content: '', summary: '', category: 'GENERAL', tags: '', sourceUrl: '' });

    // Quick Advice creator
    const [showQuickAdvice, setShowQuickAdvice] = useState(false);
    const [quickContent, setQuickContent] = useState('');

    // Detail view
    const [selected, setSelected] = useState(null);
    const [commentText, setCommentText] = useState('');
    const [copied, setCopied] = useState(false);

    // Delete confirmation
    const [deleteTarget, setDeleteTarget] = useState(null);

    // Case study builder (L5)
    const [showCaseStudy, setShowCaseStudy] = useState(false);
    const [caseForm, setCaseForm] = useState({ age: '', gender: 'Male', complaint: '', history: '', examination: '', investigations: '', diagnosis: '', treatment: '', outcome: '' });

    const fetchArticles = useCallback(async () => {
        try {
            let url = '/newsfeed';
            const params = [];
            if (filter) params.push(`category=${filter}`);
            if (showBookmarked) params.push('bookmarked=true');
            if (params.length) url += `?${params.join('&')}`;
            const res = await api.get(url);
            setArticles(res.data);
        } catch { setError('Failed to load'); }
        finally { setLoading(false); }
    }, [filter, showBookmarked]);

    useEffect(() => { fetchArticles(); }, [fetchArticles]);

    const handleCreate = async () => {
        if (!form.title || !form.content) { setError('Title and content required'); return; }
        try {
            const tags = form.tags ? form.tags.split(',').map(t => t.trim()).filter(Boolean) : [];
            await api.post('/newsfeed', { ...form, tags, postType: 'CASE_DISCUSSION' });
            setShowCreate(false);
            setForm({ title: '', content: '', summary: '', category: 'GENERAL', tags: '', sourceUrl: '' });
            fetchArticles();
        } catch (err) { setError(err.response?.data?.error || 'Failed'); }
    };

    const handleQuickAdvice = async () => {
        if (!quickContent.trim()) return;
        try {
            await api.post('/newsfeed', { postType: 'QUICK_ADVICE', content: quickContent.trim(), title: '' });
            setShowQuickAdvice(false);
            setQuickContent('');
            fetchArticles();
        } catch (err) { setError(err.response?.data?.error || 'Failed'); }
    };

    const handleLike = async (id) => {
        try {
            const res = await api.put(`/newsfeed/${id}/like`);
            setArticles(prev => prev.map(a => a.id === id ? { ...a, likeCount: res.data.likeCount, isLiked: res.data.isLiked } : a));
            if (selected?.id === id) setSelected(prev => ({ ...prev, likeCount: res.data.likeCount, isLiked: res.data.isLiked }));
        } catch { }
    };

    const handleBookmark = async (id) => {
        try {
            const res = await api.put(`/newsfeed/${id}/bookmark`);
            setArticles(prev => prev.map(a => a.id === id ? { ...a, isBookmarked: res.data.isBookmarked } : a));
            if (selected?.id === id) setSelected(prev => ({ ...prev, isBookmarked: res.data.isBookmarked }));
        } catch { }
    };

    const handleOpenArticle = async (id) => {
        try {
            const res = await api.get(`/newsfeed/${id}`);
            setSelected(res.data);
        } catch { setError('Failed to open'); }
    };

    const handleComment = async () => {
        if (!commentText.trim() || !selected) return;
        try {
            const res = await api.post(`/newsfeed/${selected.id}/comments`, { content: commentText });
            setSelected(prev => ({ ...prev, comments: [...(prev.comments || []), res.data], commentCount: (prev.commentCount || 0) + 1 }));
            setCommentText('');
        } catch { setError('Failed to comment'); }
    };

    const handleDelete = (id) => {
        setDeleteTarget(id);
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        const id = deleteTarget;
        setDeleteTarget(null);
        try {
            await api.delete(`/newsfeed/${id}`);
            setSelected(null);
            fetchArticles();
        } catch { setError('Failed to delete'); }
    };

    // L5: Case Study Builder — publish as RESEARCH article
    const handleCaseStudySubmit = async () => {
        if (!caseForm.complaint || !caseForm.diagnosis) { setError('Complaint and diagnosis are required'); return; }
        const content = [
            `**Patient:** ${caseForm.age || '—'} year-old ${caseForm.gender}`,
            `\n**Presenting Complaint:** ${caseForm.complaint}`,
            caseForm.history ? `\n**History:** ${caseForm.history}` : '',
            caseForm.examination ? `\n**Examination Findings:** ${caseForm.examination}` : '',
            caseForm.investigations ? `\n**Investigations:** ${caseForm.investigations}` : '',
            `\n**Diagnosis:** ${caseForm.diagnosis}`,
            caseForm.treatment ? `\n**Treatment:** ${caseForm.treatment}` : '',
            caseForm.outcome ? `\n**Outcome:** ${caseForm.outcome}` : ''
        ].filter(Boolean).join('\n');

        try {
            await api.post('/newsfeed', {
                title: `Case Study: ${caseForm.diagnosis}`,
                content,
                summary: `${caseForm.age || '—'}yo ${caseForm.gender} presenting with ${caseForm.complaint}`,
                category: 'RESEARCH',
                tags: ['case-study', caseForm.diagnosis.toLowerCase().split(' ')[0]]
            });
            setShowCaseStudy(false);
            setCaseForm({ age: '', gender: 'Male', complaint: '', history: '', examination: '', investigations: '', diagnosis: '', treatment: '', outcome: '' });
            fetchArticles();
        } catch (err) { setError(err.response?.data?.error || 'Failed to publish'); }
    };

    // L6: Export case study as formatted text
    const handleExport = () => {
        if (!selected) return;
        const text = `${selected.title}\n${'='.repeat(selected.title.length)}\n\nBy: ${selected.authorName}\nDate: ${new Date(selected.createdAt).toLocaleDateString()}\nCategory: ${selected.category}\n\n${selected.content}\n\n${selected.tags?.length ? 'Tags: ' + selected.tags.join(', ') : ''}\n${selected.sourceUrl ? 'Source: ' + selected.sourceUrl : ''}`;
        navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
    };

    const timeAgo = (date) => {
        const s = Math.floor((Date.now() - new Date(date)) / 1000);
        if (s < 60) return 'just now';
        if (s < 3600) return `${Math.floor(s / 60)}m ago`;
        if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
        return `${Math.floor(s / 86400)}d ago`;
    };

    if (loading) return <LoadingSpinner message="Loading articles..." />;

    // ================================================================
    // ARTICLE DETAIL VIEW
    // ================================================================
    if (selected) {
        const catColor = CAT_COLOR[selected.category] || '#64748b';
        return (
            <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
                <button onClick={() => setSelected(null)} style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.82rem', cursor: 'pointer', marginBottom: '16px' }}>← Back to Feed</button>

                <article>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                        <span style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '0.68rem', fontWeight: '700', backgroundColor: `${catColor}18`, color: catColor, textTransform: 'uppercase' }}>{selected.category}</span>
                        {selected.isPinned && <Pin size={14} color="#E0AA3E" />}
                    </div>
                    <h1 style={{ fontSize: '1.6rem', fontWeight: '800', color: 'var(--text-primary)', margin: '0 0 8px', lineHeight: 1.3 }}>{selected.title}</h1>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '20px' }}>
                        By <strong>{selected.authorName}</strong> · {timeAgo(selected.createdAt)} · <Eye size={13} style={{ verticalAlign: 'middle' }} /> {selected.viewCount} views · ~{Math.max(1, Math.ceil((selected.content?.length || 0) / 1000))} min read
                        {selected.category === 'CME' && <span style={{ marginLeft: '8px', padding: '2px 8px', borderRadius: '4px', fontSize: '0.68rem', fontWeight: '700', backgroundColor: '#0d948815', color: '#0d9488' }}>CME Credit</span>}
                    </div>
                    <button onClick={handleExport} style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'none', color: copied ? '#22c55e' : 'var(--text-muted)', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer', marginBottom: '16px' }}>
                        {copied ? <><Copy size={14} /> Copied!</> : <><FileDown size={14} /> Export</>}
                    </button>

                    <div style={{ fontSize: '0.95rem', lineHeight: 1.7, color: 'var(--text-primary)', whiteSpace: 'pre-wrap', marginBottom: '20px' }}>
                        {selected.content}
                    </div>

                    {selected.sourceUrl && (
                        <a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.82rem', color: '#3b82f6', textDecoration: 'none', marginBottom: '20px' }}>
                            <ExternalLink size={14} /> Source
                        </a>
                    )}

                    {selected.tags && Array.isArray(selected.tags) && selected.tags.length > 0 && (
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginBottom: '16px' }}>
                            {selected.tags.map((tag, i) => (
                                <span key={i} style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '0.7rem', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>#{tag}</span>
                            ))}
                        </div>
                    )}

                    {/* Actions */}
                    <div style={{ display: 'flex', gap: '16px', alignItems: 'center', padding: '12px 0', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', marginBottom: '20px' }}>
                        <button onClick={() => handleLike(selected.id)} style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'none', border: 'none', color: selected.isLiked ? '#ef4444' : 'var(--text-muted)', cursor: 'pointer', fontWeight: '600', fontSize: '0.85rem' }}>
                            <Heart size={18} fill={selected.isLiked ? '#ef4444' : 'none'} /> {selected.likeCount}
                        </button>
                        <button onClick={() => handleBookmark(selected.id)} style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'none', border: 'none', color: selected.isBookmarked ? '#E0AA3E' : 'var(--text-muted)', cursor: 'pointer', fontWeight: '600', fontSize: '0.85rem' }}>
                            <Bookmark size={18} fill={selected.isBookmarked ? '#E0AA3E' : 'none'} /> Save
                        </button>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                            <MessageCircle size={18} /> {selected.comments?.length || 0}
                        </span>
                    </div>

                    {/* Comments */}
                    <h3 style={{ fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)', margin: '0 0 12px' }}>Discussion</h3>

                    <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
                        <input value={commentText} onChange={e => setCommentText(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleComment()} placeholder="Add a comment..." style={{ ...inputStyle, flex: 1 }} />
                        <button onClick={handleComment} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer' }}><Send size={16} /></button>
                    </div>

                    {(selected.comments || []).map(c => (
                        <div key={c.id} style={{ padding: '10px 14px', backgroundColor: 'var(--bg-surface)', borderRadius: '8px', marginBottom: '6px', border: '1px solid var(--border)' }}>
                            <div style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                                {c.authorName} <span style={{ fontWeight: '400', color: 'var(--text-dim)', marginLeft: '6px' }}>{timeAgo(c.createdAt)}</span>
                            </div>
                            <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)', marginTop: '4px' }}>{c.content}</div>
                        </div>
                    ))}
                </article>

                <ConfirmModal
                    isOpen={!!deleteTarget}
                    title="Delete Article?"
                    message="This article will be permanently removed from the feed. This action cannot be undone."
                    confirmLabel="Delete Article"
                    onConfirm={confirmDelete}
                    onCancel={() => setDeleteTarget(null)}
                />
            </div>
        );
    }

    // ================================================================
    // FEED LIST VIEW
    // ================================================================
    return (
        <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px' }}>
                        {t('newsfeed.title', 'Physician Newsfeed')}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        {t('newsfeed.subtitle', 'Medical articles, research updates, and community discussions')}
                    </p>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                    <button onClick={() => { setShowQuickAdvice(!showQuickAdvice); setShowCaseStudy(false); setShowCreate(false); }} style={{
                        display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px',
                        borderRadius: '8px', border: '1px solid rgba(234,179,8,0.3)', background: 'rgba(234,179,8,0.06)',
                        color: '#eab308', fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer'
                    }}><Lightbulb size={16} /> Quick Tip</button>
                    <button onClick={() => { setShowCaseStudy(!showCaseStudy); setShowCreate(false); setShowQuickAdvice(false); }} style={{
                        display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px',
                        borderRadius: '8px', border: '1px solid var(--border)', background: 'none',
                        color: 'var(--text-primary)', fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer'
                    }}><FlaskConical size={16} /> Case Study</button>
                    <button onClick={() => { setShowCreate(!showCreate); setShowCaseStudy(false); setShowQuickAdvice(false); }} style={{
                        display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px',
                        borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000',
                        fontSize: '0.9rem', fontWeight: '600', cursor: 'pointer'
                    }}><Plus size={18} /> Write Article</button>
                </div>
            </div>

            {error && (
                <div style={{ padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px', color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem' }}>
                    {error}<button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button>
                </div>
            )}
            {/* Quick Advice Creator */}
            {showQuickAdvice && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid rgba(234,179,8,0.25)', padding: '20px', marginBottom: '20px' }}>
                    <h3 style={{ margin: '0 0 4px', fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}><Lightbulb size={16} color="#eab308" /> Quick Health Tip</h3>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0 0 12px' }}>Share a short health tip (max 280 characters)</p>
                    <textarea value={quickContent} onChange={e => { if (e.target.value.length <= 280) setQuickContent(e.target.value); }} rows={3}
                        style={{ ...inputStyle, resize: 'none', fontFamily: 'inherit', marginBottom: 6 }} placeholder="💡 e.g. Always take Metformin with food to reduce GI side effects..." />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.72rem', color: quickContent.length > 250 ? '#ef4444' : 'var(--text-dim)' }}>{quickContent.length}/280</span>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button onClick={() => setShowQuickAdvice(false)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                            <button onClick={handleQuickAdvice} disabled={!quickContent.trim()} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: quickContent.trim() ? '#eab308' : 'var(--border)', color: quickContent.trim() ? '#000' : 'var(--text-dim)', fontWeight: '600', cursor: quickContent.trim() ? 'pointer' : 'default' }}>Post Tip</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Category Filter */}
            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginBottom: '16px' }}>
                {CATEGORIES.map(c => (
                    <button key={c.value} onClick={() => { setFilter(c.value); setShowBookmarked(false); }} style={{
                        padding: '5px 12px', borderRadius: '16px', fontSize: '0.78rem', fontWeight: '600',
                        border: filter === c.value ? `2px solid ${c.color || '#E0AA3E'}` : '1px solid var(--border)',
                        backgroundColor: filter === c.value ? `${c.color || '#E0AA3E'}15` : 'transparent',
                        color: filter === c.value ? c.color || '#E0AA3E' : 'var(--text-muted)', cursor: 'pointer'
                    }}>{c.label}</button>
                ))}
                <button onClick={() => { setShowBookmarked(!showBookmarked); setFilter(''); }} style={{
                    padding: '5px 12px', borderRadius: '16px', fontSize: '0.78rem', fontWeight: '600',
                    border: showBookmarked ? '2px solid #E0AA3E' : '1px solid var(--border)',
                    backgroundColor: showBookmarked ? 'rgba(224,170,62,0.1)' : 'transparent',
                    color: showBookmarked ? '#E0AA3E' : 'var(--text-muted)', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: '4px'
                }}><Bookmark size={13} /> Saved</button>
            </div>

            {/* Create Form */}
            {showCreate && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)', padding: '20px', marginBottom: '20px' }}>
                    <h3 style={{ margin: '0 0 12px', fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)' }}>Write Article</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '12px' }}>
                        <input value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} style={inputStyle} placeholder="Article title *" />
                        <textarea value={form.content} onChange={e => setForm(p => ({ ...p, content: e.target.value }))} rows={6} style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }} placeholder="Article content *" />
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                            <select value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                {CATEGORIES.filter(c => c.value).map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                            </select>
                            <input value={form.tags} onChange={e => setForm(p => ({ ...p, tags: e.target.value }))} style={inputStyle} placeholder="Tags (comma separated)" />
                            <input value={form.sourceUrl} onChange={e => setForm(p => ({ ...p, sourceUrl: e.target.value }))} style={inputStyle} placeholder="Source URL (optional)" />
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                        <button onClick={() => setShowCreate(false)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                        <button onClick={handleCreate} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer' }}>Publish</button>
                    </div>
                </div>
            )}

            {/* Case Study Builder (L5) */}
            {showCaseStudy && (
                <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid #3b82f633', padding: '20px', marginBottom: '20px' }}>
                    <h3 style={{ margin: '0 0 4px', fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}><FlaskConical size={16} color="#3b82f6" /> Case Study Builder</h3>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0 0 14px' }}>Create a structured anonymized case report</p>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                        <input value={caseForm.age} onChange={e => setCaseForm(p => ({ ...p, age: e.target.value }))} style={inputStyle} placeholder="Patient age" />
                        <select value={caseForm.gender} onChange={e => setCaseForm(p => ({ ...p, gender: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                            <option>Male</option><option>Female</option><option>Other</option>
                        </select>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                        <input value={caseForm.complaint} onChange={e => setCaseForm(p => ({ ...p, complaint: e.target.value }))} style={inputStyle} placeholder="Presenting complaint *" />
                        <textarea value={caseForm.history} onChange={e => setCaseForm(p => ({ ...p, history: e.target.value }))} rows={2} style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }} placeholder="History" />
                        <textarea value={caseForm.examination} onChange={e => setCaseForm(p => ({ ...p, examination: e.target.value }))} rows={2} style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }} placeholder="Examination findings" />
                        <textarea value={caseForm.investigations} onChange={e => setCaseForm(p => ({ ...p, investigations: e.target.value }))} rows={2} style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }} placeholder="Investigations" />
                        <input value={caseForm.diagnosis} onChange={e => setCaseForm(p => ({ ...p, diagnosis: e.target.value }))} style={inputStyle} placeholder="Diagnosis *" />
                        <textarea value={caseForm.treatment} onChange={e => setCaseForm(p => ({ ...p, treatment: e.target.value }))} rows={2} style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }} placeholder="Treatment" />
                        <textarea value={caseForm.outcome} onChange={e => setCaseForm(p => ({ ...p, outcome: e.target.value }))} rows={2} style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }} placeholder="Outcome" />
                    </div>
                    <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                        <button onClick={() => setShowCaseStudy(false)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                        <button onClick={handleCaseStudySubmit} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#3b82f6', color: '#fff', fontWeight: '600', cursor: 'pointer' }}>Publish Case Study</button>
                    </div>
                </div>
            )}

            {/* Articles Feed */}
            {articles.length === 0 && (
                <div style={{ textAlign: 'center', padding: '4rem 2rem', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
                    <Newspaper size={48} color="var(--text-dim)" style={{ marginBottom: '16px' }} />
                    <h3 style={{ color: 'var(--text-primary)', margin: '0 0 8px' }}>No articles yet</h3>
                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>Be the first to share knowledge with your peers</p>
                </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {articles.map(a => {
                    const catColor = CAT_COLOR[a.category] || '#64748b';
                    return (
                        <div key={a.id} onClick={() => handleOpenArticle(a.id)} style={{
                            padding: '18px 20px', backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                            border: '1px solid var(--border)', cursor: 'pointer',
                            transition: 'border-color 150ms ease', borderLeft: `3px solid ${catColor}`
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                                <span style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: '700', backgroundColor: `${catColor}18`, color: catColor, textTransform: 'uppercase' }}>{a.category?.replace('_', ' ')}</span>
                                {a.isPinned && <Pin size={12} color="#E0AA3E" />}
                                <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginLeft: 'auto' }}>{timeAgo(a.createdAt)}</span>
                            </div>
                            <h3 style={{ fontSize: '1.05rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px', lineHeight: 1.3 }}>{a.title}</h3>
                            {a.summary && <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '0 0 10px', lineHeight: 1.5 }}>{a.summary}</p>}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '0.78rem', color: 'var(--text-dim)' }}>
                                <span>By {a.authorName}</span>
                                <span onClick={e => { e.stopPropagation(); handleLike(a.id); }} style={{ display: 'flex', alignItems: 'center', gap: '3px', cursor: 'pointer', color: a.isLiked ? '#ef4444' : 'var(--text-dim)' }}>
                                    <Heart size={14} fill={a.isLiked ? '#ef4444' : 'none'} /> {a.likeCount}
                                </span>
                                <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><MessageCircle size={14} /> {a.commentCount}</span>
                                <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><Eye size={14} /> {a.viewCount}</span>
                                <span onClick={e => { e.stopPropagation(); handleBookmark(a.id); }} style={{ marginLeft: 'auto', cursor: 'pointer', color: a.isBookmarked ? '#E0AA3E' : 'var(--text-dim)' }}>
                                    <Bookmark size={14} fill={a.isBookmarked ? '#E0AA3E' : 'none'} />
                                </span>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default NewsfeedPage;
