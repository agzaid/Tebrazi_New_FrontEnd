import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    FileText, Download, Eye, Search, Filter, X, Clock,
    FlaskConical, Scan, File, FolderOpen, CheckCircle2,
    User, Calendar, Shield, EyeOff, Inbox
} from 'lucide-react';
import api from '../services/api';

// ── Constants ────────────────────────────────────────────
const CATEGORIES = [
    { value: 'LAB_RESULT', label: 'Lab Result', icon: FlaskConical, color: '#3b82f6' },
    { value: 'IMAGING', label: 'Imaging', icon: Scan, color: '#a855f7' },
    { value: 'REPORT', label: 'Report', icon: FileText, color: '#22c55e' },
    { value: 'PRESCRIPTION', label: 'Prescription', icon: File, color: '#f59e0b' },
    { value: 'OTHER', label: 'Other', icon: FolderOpen, color: '#64748b' },
];

const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map(c => [c.value, c]));

function formatFileSize(bytes) {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now - d;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHrs = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHrs < 24) return `${diffHrs}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
}

function getFileTypeLabel(fileType) {
    if (!fileType) return 'File';
    if (fileType === 'application/pdf') return 'PDF';
    if (fileType.startsWith('image/')) return fileType.replace('image/', '').toUpperCase();
    if (fileType.includes('word')) return 'DOCX';
    if (fileType === 'text/plain') return 'TXT';
    return 'File';
}

// ── Component ────────────────────────────────────────────
const SharedDocumentsPage = () => {
    const [documents, setDocuments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [catFilter, setCatFilter] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [hoveredCard, setHoveredCard] = useState(null);
    const [downloadingId, setDownloadingId] = useState(null);

    // ── Fetch shared documents ───────────────────────
    const fetchDocs = useCallback(async () => {
        try {
            setLoading(true);
            const res = await api.get('/health-vault/shared-with-me');
            setDocuments(res.data || []);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load shared documents');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchDocs(); }, [fetchDocs]);

    // ── Mark as viewed ───────────────────────────────
    const markViewed = useCallback(async (shareId) => {
        try {
            await api.patch(`/health-vault/shares/${shareId}/viewed`);
            setDocuments(prev => prev.map(d =>
                d.shareId === shareId ? { ...d, viewedAt: new Date().toISOString() } : d
            ));
        } catch { /* non-critical */ }
    }, []);

    // ── Download handler ─────────────────────────────
    const handleDownload = useCallback(async (doc) => {
        // Mark as viewed when interacting
        if (!doc.viewedAt) markViewed(doc.shareId);

        setDownloadingId(doc.documentId);
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`/api/health-vault/${doc.documentId}/download`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!response.ok) {
                const err = await response.json().catch(() => ({}));
                throw new Error(err.error || `Download failed (${response.status})`);
            }
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            const disposition = response.headers.get('content-disposition');
            const fileName = disposition?.match(/filename="?(.+)"?/)?.[1] || doc.title || 'download';
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            setError(err.message || 'Failed to download file');
        } finally {
            setDownloadingId(null);
        }
    }, [markViewed]);

    // ── Card click → mark viewed ─────────────────────
    const handleCardClick = useCallback((doc) => {
        if (!doc.viewedAt) markViewed(doc.shareId);
    }, [markViewed]);

    // ── Filtering + sorting (newest first) ───────────
    const filteredDocs = useMemo(() => {
        let items = [...documents];

        if (catFilter) items = items.filter(d => d.category === catFilter);

        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            items = items.filter(d =>
                d.title?.toLowerCase().includes(q) ||
                d.patientName?.toLowerCase().includes(q) ||
                d.description?.toLowerCase().includes(q) ||
                d.message?.toLowerCase().includes(q)
            );
        }

        // Already sorted by sharedAt desc from API, but ensure it
        items.sort((a, b) => new Date(b.sharedAt) - new Date(a.sharedAt));

        return items;
    }, [documents, catFilter, searchQuery]);

    const unviewedCount = useMemo(() => documents.filter(d => !d.viewedAt).length, [documents]);

    // ── Loading state ────────────────────────────────
    if (loading) {
        return (
            <div style={{ padding: '2rem', maxWidth: '1100px', margin: '0 auto' }}>
                <div style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center',
                    justifyContent: 'center', padding: '6rem 2rem', gap: '16px'
                }}>
                    <div style={{
                        width: '44px', height: '44px', borderRadius: '50%',
                        border: '3px solid var(--border)', borderTopColor: '#E0AA3E',
                        animation: 'spin 0.8s linear infinite'
                    }} />
                    <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>Loading shared documents...</p>
                </div>
            </div>
        );
    }

    return (
        <div style={{ padding: '2rem', maxWidth: '1100px', margin: '0 auto' }}>
            {/* ── Header ────────────────────────────── */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.75rem' }}>
                <div>
                    <h1 style={{
                        fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)',
                        margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '12px'
                    }}>
                        Shared Documents
                        {unviewedCount > 0 && (
                            <span style={{
                                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                minWidth: '24px', height: '24px', borderRadius: '12px', padding: '0 8px',
                                backgroundColor: '#E0AA3E', color: '#000', fontSize: '0.75rem',
                                fontWeight: '700', lineHeight: 1
                            }}>
                                {unviewedCount}
                            </span>
                        )}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        Documents shared by your patients
                    </p>
                </div>
                {/* Stats chips */}
                <div style={{ display: 'flex', gap: '10px', flexShrink: 0 }}>
                    <div style={{
                        display: 'flex', alignItems: 'center', gap: '8px',
                        padding: '8px 14px', borderRadius: '10px',
                        backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)'
                    }}>
                        <div style={{
                            width: '32px', height: '32px', borderRadius: '8px',
                            background: 'rgba(224,170,62,0.12)', display: 'flex',
                            alignItems: 'center', justifyContent: 'center'
                        }}>
                            <FolderOpen size={16} style={{ color: '#E0AA3E' }} />
                        </div>
                        <div>
                            <div style={{ fontSize: '1.05rem', fontWeight: '700', color: 'var(--text-primary)' }}>{documents.length}</div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Total</div>
                        </div>
                    </div>
                    {unviewedCount > 0 && (
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: '8px',
                            padding: '8px 14px', borderRadius: '10px',
                            backgroundColor: 'var(--bg-surface)', border: '1px solid rgba(224,170,62,0.25)'
                        }}>
                            <div style={{
                                width: '32px', height: '32px', borderRadius: '8px',
                                background: 'rgba(224,170,62,0.12)', display: 'flex',
                                alignItems: 'center', justifyContent: 'center'
                            }}>
                                <EyeOff size={16} style={{ color: '#E0AA3E' }} />
                            </div>
                            <div>
                                <div style={{ fontSize: '1.05rem', fontWeight: '700', color: '#E0AA3E' }}>{unviewedCount}</div>
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Unread</div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* ── Error ─────────────────────────────── */}
            {error && (
                <div style={{
                    padding: '12px 16px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '10px',
                    color: '#fca5a5', marginBottom: '16px', fontSize: '0.88rem',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <span>{error}</span>
                    <button onClick={() => setError('')} style={{
                        background: 'none', border: 'none', color: '#fca5a5',
                        cursor: 'pointer', padding: '4px', lineHeight: 1
                    }}>
                        <X size={16} />
                    </button>
                </div>
            )}

            {/* ── Search + Filter bar ───────────────── */}
            {documents.length > 0 && (
                <>
                    <div style={{ display: 'flex', gap: '10px', marginBottom: '14px', alignItems: 'center' }}>
                        <div style={{ flex: 1, position: 'relative' }}>
                            <Search size={15} color="var(--text-dim)" style={{
                                position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)'
                            }} />
                            <input
                                type="text"
                                placeholder="Search by title, patient, or description..."
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                style={{
                                    width: '100%', padding: '9px 36px', borderRadius: '10px',
                                    border: '1px solid var(--border)', background: 'var(--bg-surface)',
                                    color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none',
                                    boxSizing: 'border-box', transition: 'border-color 150ms ease'
                                }}
                                onFocus={e => e.target.style.borderColor = 'rgba(224,170,62,0.4)'}
                                onBlur={e => e.target.style.borderColor = 'var(--border)'}
                            />
                            {searchQuery && (
                                <button onClick={() => setSearchQuery('')} style={{
                                    position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                                    background: 'none', border: 'none', color: 'var(--text-dim)',
                                    cursor: 'pointer', padding: 4
                                }}>
                                    <X size={14} />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Category pills */}
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
                        <Filter size={14} style={{ color: 'var(--text-dim)', marginRight: '2px' }} />
                        <button onClick={() => setCatFilter('')} style={{
                            padding: '6px 14px', borderRadius: '20px', border: 'none',
                            fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer',
                            backgroundColor: !catFilter ? 'rgba(224,170,62,0.12)' : 'var(--bg-surface)',
                            color: !catFilter ? '#E0AA3E' : 'var(--text-muted)',
                            transition: 'all 150ms ease'
                        }}>All ({documents.length})</button>
                        {CATEGORIES.map(c => {
                            const count = documents.filter(d => d.category === c.value).length;
                            if (count === 0) return null;
                            const CatIcon = c.icon;
                            return (
                                <button key={c.value} onClick={() => setCatFilter(catFilter === c.value ? '' : c.value)} style={{
                                    padding: '6px 14px', borderRadius: '20px', border: 'none',
                                    fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer',
                                    backgroundColor: catFilter === c.value ? `${c.color}18` : 'var(--bg-surface)',
                                    color: catFilter === c.value ? c.color : 'var(--text-muted)',
                                    display: 'flex', alignItems: 'center', gap: '5px',
                                    transition: 'all 150ms ease'
                                }}>
                                    <CatIcon size={13} /> {c.label} ({count})
                                </button>
                            );
                        })}
                    </div>

                    {/* Active filter indicator */}
                    {(searchQuery || catFilter) && (
                        <div style={{
                            fontSize: '0.72rem', color: 'var(--text-dim)', marginBottom: '12px',
                            display: 'flex', alignItems: 'center', gap: 8
                        }}>
                            Showing {filteredDocs.length} of {documents.length} documents
                            <button onClick={() => { setSearchQuery(''); setCatFilter(''); }} style={{
                                background: 'none', border: '1px solid var(--border)', borderRadius: 6,
                                color: 'var(--text-dim)', cursor: 'pointer', padding: '2px 8px', fontSize: '0.68rem'
                            }}>Clear</button>
                        </div>
                    )}
                </>
            )}

            {/* ── Empty State ───────────────────────── */}
            {documents.length === 0 && (
                <div style={{
                    textAlign: 'center', padding: '5rem 2rem',
                    backgroundColor: 'var(--bg-surface)', borderRadius: '16px',
                    border: '1px solid var(--border)'
                }}>
                    <div style={{
                        width: '72px', height: '72px', borderRadius: '20px', margin: '0 auto 20px',
                        background: 'linear-gradient(135deg, rgba(224,170,62,0.12), rgba(224,170,62,0.04))',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                        <Inbox size={34} color="var(--text-dim)" />
                    </div>
                    <h3 style={{ color: 'var(--text-primary)', margin: '0 0 8px 0', fontSize: '1.1rem', fontWeight: '600' }}>
                        No documents have been shared with you yet
                    </h3>
                    <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.88rem', maxWidth: '380px', marginInline: 'auto', lineHeight: 1.5 }}>
                        When your patients share health documents from their vault, they'll appear here for easy review.
                    </p>
                </div>
            )}

            {/* ── Filtered empty ────────────────────── */}
            {documents.length > 0 && filteredDocs.length === 0 && (
                <div style={{
                    textAlign: 'center', padding: '3rem 2rem',
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)'
                }}>
                    <Search size={36} color="var(--text-dim)" style={{ marginBottom: '12px' }} />
                    <h3 style={{ color: 'var(--text-primary)', margin: '0 0 6px 0', fontSize: '1rem' }}>No matching documents</h3>
                    <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.85rem' }}>
                        Try adjusting your search or filter criteria
                    </p>
                </div>
            )}

            {/* ── Document Grid ─────────────────────── */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))',
                gap: '14px'
            }}>
                {filteredDocs.map(doc => {
                    const cat = CATEGORY_MAP[doc.category] || CATEGORIES[4];
                    const CatIcon = cat.icon;
                    const isViewed = !!doc.viewedAt;
                    const isHovered = hoveredCard === doc.shareId;
                    const isDownloading = downloadingId === doc.documentId;
                    const fileTypeLabel = getFileTypeLabel(doc.fileType);

                    return (
                        <div
                            key={doc.shareId}
                            onClick={() => handleCardClick(doc)}
                            onMouseEnter={() => setHoveredCard(doc.shareId)}
                            onMouseLeave={() => setHoveredCard(null)}
                            style={{
                                backgroundColor: 'var(--bg-surface)',
                                borderRadius: '14px',
                                border: `1px solid ${!isViewed ? 'rgba(224,170,62,0.3)' : isHovered ? cat.color + '44' : 'var(--border)'}`,
                                padding: '18px',
                                cursor: 'pointer',
                                transition: 'all 200ms ease',
                                transform: isHovered ? 'translateY(-2px)' : 'none',
                                boxShadow: isHovered
                                    ? `0 8px 24px rgba(0,0,0,0.2), 0 0 0 1px ${cat.color}22`
                                    : !isViewed
                                        ? '0 0 12px rgba(224,170,62,0.06)'
                                        : 'none',
                                position: 'relative',
                                overflow: 'hidden'
                            }}
                        >
                            {/* Unviewed indicator line */}
                            {!isViewed && (
                                <div style={{
                                    position: 'absolute', top: 0, left: 0, right: 0, height: '3px',
                                    background: 'linear-gradient(90deg, #E0AA3E, #f0c060, #E0AA3E)',
                                    borderRadius: '14px 14px 0 0'
                                }} />
                            )}

                            {/* Top row: icon + title + viewed badge */}
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', marginBottom: '12px' }}>
                                <div style={{
                                    width: '42px', height: '42px', borderRadius: '12px', flexShrink: 0,
                                    background: `linear-gradient(135deg, ${cat.color}1A, ${cat.color}08)`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}>
                                    <CatIcon size={20} color={cat.color} />
                                </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{
                                        fontSize: '0.92rem', fontWeight: '600', color: 'var(--text-primary)',
                                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                        marginBottom: '3px'
                                    }}>
                                        {doc.title}
                                    </div>
                                    {/* Category badge */}
                                    <span style={{
                                        display: 'inline-flex', alignItems: 'center', gap: '4px',
                                        padding: '2px 8px', borderRadius: '6px', fontSize: '0.68rem',
                                        fontWeight: '600', backgroundColor: `${cat.color}14`, color: cat.color
                                    }}>
                                        {cat.label}
                                    </span>
                                </div>
                                {/* Viewed status */}
                                <div style={{
                                    display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0,
                                    padding: '3px 8px', borderRadius: '6px', fontSize: '0.65rem', fontWeight: '600',
                                    backgroundColor: isViewed ? 'rgba(34,197,94,0.08)' : 'rgba(224,170,62,0.08)',
                                    color: isViewed ? '#22c55e' : '#E0AA3E'
                                }}>
                                    {isViewed ? <CheckCircle2 size={11} /> : <Eye size={11} />}
                                    {isViewed ? 'Viewed' : 'New'}
                                </div>
                            </div>

                            {/* Description */}
                            {doc.description && (
                                <p style={{
                                    margin: '0 0 10px 0', fontSize: '0.8rem', color: 'var(--text-muted)',
                                    lineHeight: '1.45', display: '-webkit-box', WebkitLineClamp: 2,
                                    WebkitBoxOrient: 'vertical', overflow: 'hidden'
                                }}>
                                    {doc.description}
                                </p>
                            )}

                            {/* Patient message */}
                            {doc.message && (
                                <div style={{
                                    padding: '8px 12px', borderRadius: '8px', marginBottom: '10px',
                                    background: 'rgba(224,170,62,0.04)', border: '1px solid rgba(224,170,62,0.1)',
                                    fontSize: '0.78rem', color: 'var(--text-muted)', fontStyle: 'italic',
                                    lineHeight: 1.4
                                }}>
                                    "{doc.message}"
                                </div>
                            )}

                            {/* Meta row: patient + date + file type */}
                            <div style={{
                                display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '14px',
                                fontSize: '0.74rem', color: 'var(--text-dim)'
                            }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <User size={12} style={{ color: 'var(--text-dim)' }} />
                                    <span style={{ color: 'var(--text-muted)', fontWeight: '500' }}>{doc.patientName}</span>
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <Calendar size={12} />
                                    {formatDate(doc.sharedAt)}
                                </span>
                                {doc.fileType && (
                                    <span style={{
                                        display: 'inline-flex', alignItems: 'center', gap: '4px',
                                        padding: '1px 6px', borderRadius: '4px',
                                        backgroundColor: 'var(--bg-page)', fontSize: '0.68rem',
                                        fontWeight: '600', color: 'var(--text-dim)',
                                        textTransform: 'uppercase', letterSpacing: '0.3px'
                                    }}>
                                        {fileTypeLabel}
                                    </span>
                                )}
                                {doc.fileSize > 0 && (
                                    <span style={{ color: 'var(--text-dim)' }}>
                                        {formatFileSize(doc.fileSize)}
                                    </span>
                                )}
                                {doc.accessLevel && (
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                        <Shield size={11} />
                                        {doc.accessLevel === 'DOWNLOAD' ? 'Full Access' : 'View Only'}
                                    </span>
                                )}
                            </div>

                            {/* Family member badge */}
                            {doc.subprofile && (
                                <div style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                                    padding: '3px 10px', borderRadius: '8px', marginBottom: '12px',
                                    background: 'rgba(168,85,247,0.08)', border: '1px solid rgba(168,85,247,0.15)',
                                    fontSize: '0.72rem', fontWeight: '600', color: '#a855f7'
                                }}>
                                    For: {doc.subprofile.name}
                                    {doc.subprofile.relation && (
                                        <span style={{ opacity: 0.7, fontWeight: 400 }}>
                                            ({doc.subprofile.relation.toLowerCase()})
                                        </span>
                                    )}
                                </div>
                            )}

                            {/* Action buttons */}
                            <div style={{
                                display: 'flex', gap: '8px', borderTop: '1px solid var(--border)',
                                paddingTop: '12px', marginTop: '2px'
                            }}>
                                <button
                                    onClick={(e) => { e.stopPropagation(); handleDownload(doc); }}
                                    disabled={isDownloading}
                                    style={{
                                        flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        gap: '6px', padding: '8px 14px', borderRadius: '8px', border: 'none',
                                        backgroundColor: isDownloading ? 'rgba(224,170,62,0.08)' : '#E0AA3E',
                                        color: isDownloading ? '#E0AA3E' : '#000',
                                        fontSize: '0.8rem', fontWeight: '600',
                                        cursor: isDownloading ? 'wait' : 'pointer',
                                        transition: 'all 150ms ease',
                                        opacity: isDownloading ? 0.7 : 1
                                    }}
                                >
                                    <Download size={14} />
                                    {isDownloading ? 'Downloading...' : 'Download'}
                                </button>
                                {!isViewed && (
                                    <button
                                        onClick={(e) => { e.stopPropagation(); markViewed(doc.shareId); }}
                                        title="Mark as viewed"
                                        style={{
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            gap: '5px', padding: '8px 14px', borderRadius: '8px',
                                            border: '1px solid rgba(34,197,94,0.3)',
                                            backgroundColor: 'rgba(34,197,94,0.06)',
                                            color: '#22c55e', fontSize: '0.78rem', fontWeight: '600',
                                            cursor: 'pointer', transition: 'all 150ms ease'
                                        }}
                                    >
                                        <Eye size={14} /> View
                                    </button>
                                )}
                            </div>

                            {/* Viewed timestamp */}
                            {isViewed && doc.viewedAt && (
                                <div style={{
                                    marginTop: '8px', fontSize: '0.65rem', color: 'var(--text-dim)',
                                    display: 'flex', alignItems: 'center', gap: '4px'
                                }}>
                                    <Clock size={10} />
                                    Viewed {formatDate(doc.viewedAt)}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default SharedDocumentsPage;
