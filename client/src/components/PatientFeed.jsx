import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import {
    Heart, MessageCircle, Eye, Search, Stethoscope,
    CheckCircle, MapPin, FlaskConical, Lightbulb, Clock,
    ChevronDown, ChevronUp, Send, Bookmark, UserPlus, Link2, MessageSquare
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import toast from '../utils/toast';

// Avatar color palette for differentiation
const AVATAR_COLORS = [
    ['#E0AA3E','#c4922e'], ['#3b82f6','#2563eb'], ['#22c55e','#16a34a'],
    ['#a855f7','#9333ea'], ['#ef4444','#dc2626'], ['#0d9488','#0f766e'],
    ['#f59e0b','#d97706'], ['#ec4899','#db2777']
];
const getAvatarColor = (name) => {
    const idx = (name || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length;
    return AVATAR_COLORS[idx];
};

const TABS = [
    { key: 'all', label: 'All' },
    { key: 'my-doctors', label: 'My Doctors' },
    { key: 'tips', label: 'Quick Tips' },
    { key: 'cases', label: 'Case Discussions' },
];

const timeAgo = (d) => {
    const s = Math.floor((Date.now() - new Date(d)) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
    return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

// ─── Doctor Discovery Sidebar ──────────────────────────────────────
const DoctorDiscovery = () => {
    const navigate = useNavigate();
    const [doctors, setDoctors] = useState([]);
    const [q, setQ] = useState('');
    const [specialty, setSpecialty] = useState('');
    const [city, setCity] = useState('');
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        try {
            const params = new URLSearchParams();
            if (q) params.set('q', q);
            if (specialty) params.set('specialty', specialty);
            if (city) params.set('city', city);
            const res = await api.get(`/newsfeed/discover-doctors?${params}`);
            setDoctors(res.data);
        } catch {} finally { setLoading(false); }
    }, [q, specialty, city]);

    useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

    const handleConnect = async (email) => {
        try {
            await api.post('/connections/request', { targetEmail: email });
            toast.success('Connection request sent');
            load();
        } catch (err) { toast.error(err.response?.data?.error || 'Failed'); }
    };

    return (
        <div style={{ position: 'sticky', top: 20 }}>
            <h3 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Search size={14} /> Discover Doctors
            </h3>
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name..."
                style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem', marginBottom: 8, boxSizing: 'border-box', outline: 'none' }} />
            <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
                <input value={specialty} onChange={e => setSpecialty(e.target.value)} placeholder="Specialty"
                    style={{ flex: 1, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.75rem', outline: 'none' }} />
                <input value={city} onChange={e => setCity(e.target.value)} placeholder="City"
                    style={{ flex: 1, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.75rem', outline: 'none' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 'calc(100vh - 220px)', overflowY: 'auto' }}>
                {loading && <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', textAlign: 'center', padding: 16 }}>Loading...</div>}
                {!loading && doctors.length === 0 && <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', textAlign: 'center', padding: 16 }}>No doctors found</div>}
                {doctors.map(d => {
                    const [c1, c2] = getAvatarColor(d.displayName);
                    return (
                        <div key={d.id} style={{ padding: 12, borderRadius: 10, backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                                <div style={{ width: 32, height: 32, borderRadius: 8, background: `linear-gradient(135deg, ${c1}, ${c2})`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '0.75rem', fontWeight: 700, flexShrink: 0 }}>
                                    {d.displayName?.charAt(0) || 'D'}
                                </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                        {d.displayName} {d.verified && <CheckCircle size={12} color="#22c55e" />}
                                    </div>
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{d.specialty}</div>
                                </div>
                            </div>
                            {d.city && <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: 3, marginBottom: 6 }}><MapPin size={10} /> {d.city}{d.country ? `, ${d.country}` : ''}</div>}
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginBottom: 8 }}>{d.postCount} posts</div>
                            {d.connectionStatus === 'ACCEPTED' ? (
                                <button onClick={() => navigate(`/doctor/${d.id}`)} style={{ width: '100%', padding: '5px', borderRadius: 6, border: '1px solid rgba(34,197,94,0.3)', background: 'rgba(34,197,94,0.06)', color: '#22c55e', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' }}>✓ Connected · View Profile</button>
                            ) : d.connectionStatus === 'PENDING' ? (
                                <button disabled style={{ width: '100%', padding: '5px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text-dim)', fontSize: '0.72rem', fontWeight: 600 }}>Request Pending...</button>
                            ) : (
                                <div style={{ display: 'flex', gap: 6 }}>
                                    <button onClick={() => navigate(`/doctor/${d.id}`)} style={{ flex: 1, padding: '5px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' }}>Profile</button>
                                    <button onClick={() => navigate(`/doctor/${d.id}`)} style={{ flex: 1, padding: '5px', borderRadius: 6, border: 'none', background: '#E0AA3E', color: '#000', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3 }}><UserPlus size={11} /> Connect</button>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

// ─── Post Card ─────────────────────────────────────────────────────
const PostCard = ({ post, onLike, onBookmark, onOpen }) => {
    const isQuickAdvice = post.postType === 'QUICK_ADVICE';
    const [c1, c2] = getAvatarColor(post.authorName);
    // Smart truncation at sentence boundary
    const truncate = (text, max) => {
        if (!text || text.length <= max) return text;
        const cut = text.substring(0, max);
        const lastPeriod = cut.lastIndexOf('.');
        return (lastPeriod > max * 0.5 ? cut.substring(0, lastPeriod + 1) : cut) + '...';
    };
    return (
        <div style={{ padding: '16px 18px', backgroundColor: 'var(--bg-surface)', borderRadius: 12, border: '1px solid var(--border)', cursor: 'pointer', transition: 'border-color 0.15s' }}
            onClick={() => onOpen(post.id)}
            onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(224,170,62,0.3)'}
            onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}>
            {/* Author header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, background: `linear-gradient(135deg, ${c1}, ${c2})`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '0.8rem', fontWeight: 700, flexShrink: 0 }}>
                    {post.authorName?.charAt(0) || 'D'}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 5 }}>
                        {post.authorName} {post.authorVerified && <CheckCircle size={13} color="#22c55e" />}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {post.authorSpecialty}{post.authorClinic ? ` · ${post.authorClinic}` : ''} · {timeAgo(post.createdAt)}
                    </div>
                </div>
                <div style={{ padding: '3px 8px', borderRadius: 4, fontSize: '0.62rem', fontWeight: 700, backgroundColor: isQuickAdvice ? 'rgba(234,179,8,0.1)' : 'rgba(59,130,246,0.1)', color: isQuickAdvice ? '#eab308' : '#3b82f6' }}>
                    {isQuickAdvice ? '💡 TIP' : '🔬 CASE'}
                </div>
            </div>
            {/* Content */}
            {!isQuickAdvice && post.title && <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6, lineHeight: 1.3 }}>{post.title}</div>}
            <div style={{ fontSize: isQuickAdvice ? '0.95rem' : '0.85rem', color: 'var(--text-primary)', lineHeight: 1.6, marginBottom: 10 }}>
                {isQuickAdvice ? post.content : <ReactMarkdown>{truncate(post.summary || post.content, 220)}</ReactMarkdown>}
            </div>
            {/* Actions */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: '0.78rem', color: 'var(--text-dim)' }}>
                <span onClick={e => { e.stopPropagation(); onLike(post.id); }} style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer', color: post.isLiked ? '#ef4444' : 'var(--text-dim)' }}>
                    <Heart size={15} fill={post.isLiked ? '#ef4444' : 'none'} /> {post.likeCount}
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><MessageCircle size={15} /> {post.commentCount}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Eye size={15} /> {post.viewCount}</span>
                <span onClick={e => { e.stopPropagation(); onBookmark(post.id); }} style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 3, cursor: 'pointer', color: post.isBookmarked ? '#E0AA3E' : 'var(--text-dim)' }}>
                    <Bookmark size={15} fill={post.isBookmarked ? '#E0AA3E' : 'none'} />
                </span>
            </div>
        </div>
    );
};

// ─── Main Patient Feed ─────────────────────────────────────────────
const PatientFeed = () => {
    const navigate = useNavigate();
    const [posts, setPosts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState('all');
    const [selected, setSelected] = useState(null);

    const loadPosts = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (tab === 'my-doctors') params.set('followed', 'true');
            if (tab === 'tips') params.set('postType', 'QUICK_ADVICE');
            if (tab === 'cases') params.set('postType', 'CASE_DISCUSSION');
            const res = await api.get(`/newsfeed?${params}`);
            setPosts(res.data);
        } catch {} finally { setLoading(false); }
    }, [tab]);

    useEffect(() => { loadPosts(); }, [loadPosts]);

    const handleLike = async (id) => {
        try {
            const res = await api.put(`/newsfeed/${id}/like`);
            setPosts(prev => prev.map(p => p.id === id ? { ...p, likeCount: res.data.likeCount, isLiked: res.data.isLiked } : p));
            if (selected?.id === id) setSelected(prev => ({ ...prev, likeCount: res.data.likeCount, isLiked: res.data.isLiked }));
        } catch {}
    };

    const handleBookmark = async (id) => {
        try {
            const res = await api.put(`/newsfeed/${id}/bookmark`);
            setPosts(prev => prev.map(p => p.id === id ? { ...p, isBookmarked: res.data.isBookmarked } : p));
            if (selected?.id === id) setSelected(prev => ({ ...prev, isBookmarked: res.data.isBookmarked }));
        } catch {}
    };

    const handleOpen = async (id) => {
        try {
            const res = await api.get(`/newsfeed/${id}`);
            setSelected(res.data);
        } catch {}
    };

    // ── Detail View ────────────────────────────────────────────────
    if (selected) {
        const [sc1, sc2] = getAvatarColor(selected.authorName);
        return (
            <div style={{ padding: '2rem', maxWidth: 800, margin: '0 auto' }}>
                <button onClick={() => setSelected(null)} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 12px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.82rem', cursor: 'pointer', marginBottom: 16 }}>← Back to Feed</button>
                {/* Author + Follow CTA */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                    <div style={{ width: 44, height: 44, borderRadius: 12, background: `linear-gradient(135deg, ${sc1}, ${sc2})`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700 }}>
                        {selected.authorName?.charAt(0)}
                    </div>
                    <div style={{ flex: 1 }}>
                        <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 5 }}>
                            {selected.authorName} {selected.authorVerified && <CheckCircle size={14} color="#22c55e" />}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            {selected.authorSpecialty}{selected.authorClinic ? ` · ${selected.authorClinic}` : ''} · {timeAgo(selected.createdAt)}
                        </div>
                    </div>
                    <button onClick={() => navigate(`/doctor/${selected.authorId}`)} style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Stethoscope size={13} /> View Profile
                    </button>
                </div>
                {selected.title && <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 12px', lineHeight: 1.3 }}>{selected.title}</h1>}
                <div style={{ fontSize: '0.92rem', lineHeight: 1.7, color: 'var(--text-primary)', marginBottom: 20 }}>
                    <ReactMarkdown>{selected.content}</ReactMarkdown>
                </div>
                {/* Tags */}
                {selected.tags && Array.isArray(selected.tags) && selected.tags.length > 0 && (
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 16 }}>
                        {selected.tags.map((tag, i) => (
                            <span key={i} style={{ padding: '2px 8px', borderRadius: 4, fontSize: '0.7rem', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>#{tag}</span>
                        ))}
                    </div>
                )}
                {/* Actions bar */}
                <div style={{ display: 'flex', gap: 16, padding: '12px 0', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', marginBottom: 20, alignItems: 'center' }}>
                    <button onClick={() => handleLike(selected.id)} style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', color: selected.isLiked ? '#ef4444' : 'var(--text-muted)', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem' }}>
                        <Heart size={18} fill={selected.isLiked ? '#ef4444' : 'none'} /> {selected.likeCount}
                    </button>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--text-muted)', fontSize: '0.85rem' }}><Eye size={18} /> {selected.viewCount}</span>
                    <button onClick={() => handleBookmark(selected.id)} style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', color: selected.isBookmarked ? '#E0AA3E' : 'var(--text-muted)', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem' }}>
                        <Bookmark size={18} fill={selected.isBookmarked ? '#E0AA3E' : 'none'} /> Save
                    </button>
                    <button onClick={() => navigate('/messages')} style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4, padding: '5px 12px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}>
                        <MessageSquare size={14} /> Ask Your Doctor
                    </button>
                </div>
                {/* Comments (read-only for patients) */}
                <h3 style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 12px' }}>Discussion</h3>
                <div style={{ padding: '10px 14px', borderRadius: 8, backgroundColor: 'rgba(224,170,62,0.06)', border: '1px solid rgba(224,170,62,0.15)', fontSize: '0.78rem', color: '#E0AA3E', marginBottom: 16 }}>
                    <Stethoscope size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} /> Only physicians can participate in discussions
                </div>
                {(selected.comments || []).map(c => (
                    <div key={c.id} style={{ padding: '10px 14px', backgroundColor: 'var(--bg-surface)', borderRadius: 8, marginBottom: 6, border: '1px solid var(--border)' }}>
                        <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                            {c.authorName} {c.authorVerified && <CheckCircle size={10} color="#22c55e" />}
                            {c.authorSpecialty && <span style={{ fontWeight: 400, color: 'var(--text-dim)', fontSize: '0.7rem' }}>· {c.authorSpecialty}</span>}
                            <span style={{ fontWeight: 400, color: 'var(--text-dim)', marginLeft: 'auto', fontSize: '0.68rem' }}>{timeAgo(c.createdAt)}</span>
                        </div>
                        <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)', marginTop: 4 }}>{c.content}</div>
                    </div>
                ))}
                {(!selected.comments || selected.comments.length === 0) && <p style={{ color: 'var(--text-dim)', fontSize: '0.82rem' }}>No comments yet</p>}
            </div>
        );
    }

    // ── Feed List ──────────────────────────────────────────────────
    return (
        <div style={{ padding: '2rem', maxWidth: 1100, margin: '0 auto' }}>
            <style>{`
                @media (max-width: 768px) {
                    .feed-grid { grid-template-columns: 1fr !important; }
                    .feed-sidebar { display: none !important; }
                }
            `}</style>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <Stethoscope size={24} color="#E0AA3E" />
                <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>Health Feed</h1>
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '0 0 20px' }}>Health tips and case discussions from your doctors</p>

            {/* Tabs */}
            <div style={{ display: 'flex', gap: 4, marginBottom: 20, flexWrap: 'wrap' }}>
                {TABS.map(t => (
                    <button key={t.key} onClick={() => setTab(t.key)} style={{
                        padding: '6px 14px', borderRadius: 16, fontSize: '0.78rem', fontWeight: 600,
                        border: tab === t.key ? '2px solid #E0AA3E' : '1px solid var(--border)',
                        backgroundColor: tab === t.key ? 'rgba(224,170,62,0.1)' : 'transparent',
                        color: tab === t.key ? '#E0AA3E' : 'var(--text-muted)', cursor: 'pointer'
                    }}>{t.label}</button>
                ))}
            </div>

            <div className="feed-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 24, alignItems: 'start' }}>
                {/* Feed column */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {loading && <LoadingSpinner message="Loading feed..." />}
                    {!loading && posts.length === 0 && (
                        <div style={{ textAlign: 'center', padding: '3rem', backgroundColor: 'var(--bg-surface)', borderRadius: 12, border: '1px solid var(--border)' }}>
                            <Stethoscope size={40} color="var(--text-dim)" style={{ marginBottom: 12 }} />
                            <h3 style={{ color: 'var(--text-primary)', margin: '0 0 6px' }}>No posts yet</h3>
                            <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.85rem' }}>Connect with doctors to see their posts here</p>
                        </div>
                    )}
                    {posts.map(p => <PostCard key={p.id} post={p} onLike={handleLike} onBookmark={handleBookmark} onOpen={handleOpen} />)}
                </div>
                {/* Sidebar */}
                <div className="feed-sidebar" style={{ display: 'block' }}>
                    <DoctorDiscovery />
                </div>
            </div>
        </div>
    );
};

export default PatientFeed;
