import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { CheckCircle, MapPin, Calendar, MessageSquare, UserPlus, Heart, Eye, MessageCircle, Stethoscope, Clock, Lightbulb, FlaskConical, Building2, Phone } from 'lucide-react';
import api, { fileUrl } from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import toast from '../utils/toast';

const timeAgo = (d) => {
    const s = Math.floor((Date.now() - new Date(d)) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m`;
    if (s < 86400) return `${Math.floor(s / 3600)}h`;
    return `${Math.floor(s / 86400)}d`;
};

const DoctorProfilePage = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const [doctor, setDoctor] = useState(null);
    const [posts, setPosts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [connStatus, setConnStatus] = useState(null);
    const [connecting, setConnecting] = useState(false);

    useEffect(() => {
        const load = async () => {
            try {
                // Get doctor info from dedicated profile endpoint
                const res = await api.get(`/newsfeed/doctor-profile/${id}`);
                setDoctor(res.data);
                setConnStatus(res.data.connectionStatus);
                // Get their posts
                const postsRes = await api.get('/newsfeed');
                setPosts(postsRes.data.filter(p => p.authorId === id));
            } catch {} finally { setLoading(false); }
        };
        load();
    }, [id]);

    const handleConnect = async () => {
        if (!doctor) return;
        setConnecting(true);
        try {
            const searchRes = await api.get(`/connections/search?q=${encodeURIComponent(doctor.displayName)}`);
            const target = searchRes.data.find(u => u.id === id);
            if (!target) { toast.error('Doctor not found'); return; }
            await api.post('/connections/request', { targetEmail: target.email });
            toast.success('Connection request sent!');
            setConnStatus('PENDING');
        } catch (err) { toast.error(err.response?.data?.error || 'Failed to connect'); }
        finally { setConnecting(false); }
    };

    const handleLike = async (postId) => {
        try {
            const res = await api.put(`/newsfeed/${postId}/like`);
            setPosts(prev => prev.map(p => p.id === postId ? { ...p, likeCount: res.data.likeCount, isLiked: res.data.isLiked } : p));
        } catch {}
    };

    if (loading) return <LoadingSpinner message="Loading profile..." />;
    if (!doctor) return (
        <div style={{ padding: '4rem', textAlign: 'center' }}>
            <h2 style={{ color: 'var(--text-primary)' }}>Doctor not found</h2>
            <button onClick={() => navigate('/newsfeed')} style={{ marginTop: 12, padding: '8px 20px', borderRadius: 8, border: 'none', background: '#E0AA3E', color: '#000', fontWeight: 600, cursor: 'pointer' }}>Back to Feed</button>
        </div>
    );

    return (
        <div style={{ padding: '2rem', maxWidth: 800, margin: '0 auto' }}>
            <button onClick={() => navigate(-1)} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 12px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontSize: '0.82rem', cursor: 'pointer', marginBottom: 20 }}>← Back</button>

            {/* Profile Card */}
            <div style={{ padding: 24, borderRadius: 16, backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', marginBottom: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16 }}>
                    {doctor.profilePictureUrl ? (
                        <img src={fileUrl(doctor.profilePictureUrl)} alt="" style={{ width: 64, height: 64, borderRadius: 16, objectFit: 'cover', border: '3px solid rgba(224,170,62,0.25)', flexShrink: 0 }} />
                    ) : (
                        <div style={{ width: 64, height: 64, borderRadius: 16, background: 'linear-gradient(135deg, #E0AA3E, #c4922e)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '1.5rem', fontWeight: 700, flexShrink: 0 }}>
                            {doctor.displayName?.charAt(0) || 'D'}
                        </div>
                    )}
                    <div style={{ flex: 1 }}>
                        <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                            {doctor.displayName}
                            {doctor.verified && <CheckCircle size={18} color="#22c55e" />}
                        </div>
                        <div style={{ fontSize: '0.9rem', color: '#E0AA3E', fontWeight: 600 }}>{doctor.specialty}</div>
                        {doctor.city && <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}><MapPin size={13} /> {doctor.city}{doctor.country ? `, ${doctor.country}` : ''}</div>}
                    </div>
                </div>

                {doctor.bio && <p style={{ fontSize: '0.88rem', color: 'var(--text-primary)', lineHeight: 1.6, marginBottom: 16 }}>{doctor.bio}</p>}

                <div style={{ display: 'flex', gap: 24, marginBottom: 16, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    {doctor.yearsOfExperience && <span><strong style={{ color: 'var(--text-primary)' }}>{doctor.yearsOfExperience}</strong> years experience</span>}
                    <span><strong style={{ color: 'var(--text-primary)' }}>{doctor.postCount}</strong> posts</span>
                    {doctor.clinicName && <span><Stethoscope size={13} style={{ verticalAlign: 'middle' }} /> {doctor.clinicName}</span>}
                </div>

                {/* Action buttons */}
                <div style={{ display: 'flex', gap: 10 }}>
                    {connStatus === 'ACCEPTED' ? (
                        <>
                            <button style={{ padding: '8px 20px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.85rem' }}>✓ Connected</button>
                            <button onClick={() => navigate('/messages')} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: '#3b82f6', color: '#fff', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}><MessageSquare size={15} /> Message</button>
                            <button onClick={() => navigate(`/doctor/${id}/schedule`)} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: '#E0AA3E', color: '#000', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}><Calendar size={15} /> Book Appointment</button>
                        </>
                    ) : connStatus === 'PENDING' ? (
                        <button disabled style={{ padding: '8px 20px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text-dim)', fontWeight: 600 }}>Request Pending...</button>
                    ) : (
                        <button onClick={handleConnect} disabled={connecting} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: '#E0AA3E', color: '#000', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <UserPlus size={15} /> {connecting ? 'Connecting...' : 'Connect'}
                        </button>
                    )}
                </div>
            </div>

            {/* Clinics Section */}
            {doctor.clinics && doctor.clinics.length > 0 && (
                <div style={{ marginBottom: 24 }}>
                    <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Building2 size={16} color="#E0AA3E" /> Clinics ({doctor.clinics.length})
                    </h2>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {doctor.clinics.map((clinic, idx) => (
                            <div key={clinic.id || idx} style={{
                                padding: '16px 18px', borderRadius: 12,
                                backgroundColor: 'var(--bg-surface)',
                                border: '1px solid var(--border)',
                                transition: 'border-color 0.15s'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                                    <div style={{
                                        width: 40, height: 40, borderRadius: 10, flexShrink: 0,
                                        background: 'linear-gradient(135deg, rgba(224,170,62,0.12), rgba(224,170,62,0.04))',
                                        border: '1px solid rgba(224,170,62,0.18)',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                                    }}>
                                        <Building2 size={18} color="#E0AA3E" />
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>
                                            {clinic.name}
                                        </div>
                                        {clinic.specialty && (
                                            <div style={{ fontSize: '0.78rem', color: '#E0AA3E', fontWeight: 600, marginBottom: 4 }}>
                                                {clinic.specialty}
                                            </div>
                                        )}
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                            {(clinic.city || clinic.address) && (
                                                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                                    <MapPin size={12} />
                                                    {clinic.address || ''}{clinic.address && clinic.city ? ', ' : ''}{clinic.city || ''}{clinic.country ? `, ${clinic.country}` : ''}
                                                </span>
                                            )}
                                            {clinic.phone && (
                                                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                                    <Phone size={12} /> {clinic.phone}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Posts */}
            <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 14px' }}>Posts ({posts.length})</h2>
            {posts.length === 0 && <p style={{ color: 'var(--text-dim)', fontSize: '0.85rem' }}>No posts yet</p>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {posts.map(p => {
                    const isQuickAdvice = p.postType === 'QUICK_ADVICE';
                    return (
                        <div key={p.id} onClick={() => navigate(`/newsfeed`)} style={{ padding: '14px 16px', borderRadius: 10, backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', cursor: 'pointer' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                                <span style={{ padding: '2px 6px', borderRadius: 4, fontSize: '0.62rem', fontWeight: 700, backgroundColor: isQuickAdvice ? 'rgba(234,179,8,0.1)' : 'rgba(59,130,246,0.1)', color: isQuickAdvice ? '#eab308' : '#3b82f6' }}>
                                    {isQuickAdvice ? '💡 TIP' : '🔬 CASE'}
                                </span>
                                <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginLeft: 'auto' }}>{timeAgo(p.createdAt)}</span>
                            </div>
                            {!isQuickAdvice && p.title && <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>{p.title}</div>}
                            <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)', lineHeight: 1.5, marginBottom: 8 }}>
                                {isQuickAdvice ? p.content : (p.summary || p.content?.substring(0, 150) + '...')}
                            </div>
                            <div style={{ display: 'flex', gap: 14, fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                                <span onClick={e => { e.stopPropagation(); handleLike(p.id); }} style={{ display: 'flex', alignItems: 'center', gap: 3, cursor: 'pointer', color: p.isLiked ? '#ef4444' : 'var(--text-dim)' }}>
                                    <Heart size={13} fill={p.isLiked ? '#ef4444' : 'none'} /> {p.likeCount}
                                </span>
                                <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><MessageCircle size={13} /> {p.commentCount}</span>
                                <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Eye size={13} /> {p.viewCount}</span>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default DoctorProfilePage;
