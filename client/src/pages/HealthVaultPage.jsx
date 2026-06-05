import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
    FolderOpen, Plus, X, Check, FileText, Image,
    FlaskConical, Scan, File, Trash2, Filter, Upload,
    Download, Eye, Cloud, Database, Search, ArrowUpDown, Users,
    Clock, Edit3, UserCircle, Send
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import ConfirmModal from '../components/ConfirmModal';

const CATEGORIES = [
    { value: 'LAB_RESULT', label: 'Lab Result', icon: FlaskConical, color: '#3b82f6' },
    { value: 'IMAGING', label: 'Imaging', icon: Scan, color: '#a855f7' },
    { value: 'REPORT', label: 'Report', icon: FileText, color: '#22c55e' },
    { value: 'PRESCRIPTION', label: 'Prescription', icon: File, color: '#f59e0b' },
    { value: 'OTHER', label: 'Other', icon: FolderOpen, color: '#64748b' },
];

const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
    color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box'
};

function formatFileSize(bytes) {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const HealthVaultPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [documents, setDocuments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [showAdd, setShowAdd] = useState(false);
    const [catFilter, setCatFilter] = useState('');
    const [memberFilter, setMemberFilter] = useState(''); // '' = All, 'self' = Self, subprofileId = specific member
    const [form, setForm] = useState({ title: '', category: 'LAB_RESULT', description: '', subprofileId: '' });
    const [deleteTarget, setDeleteTarget] = useState(null);
    // V1: search
    const [searchQuery, setSearchQuery] = useState('');
    // V2: sort
    const [sortBy, setSortBy] = useState('date-desc');
    // V3: family members for upload tagging
    const [familyMembers, setFamilyMembers] = useState([]);

    // Edit state
    const [editTarget, setEditTarget] = useState(null); // doc being edited
    const [editForm, setEditForm] = useState({ title: '', category: '', description: '', subprofileId: '' });
    const [saving, setSaving] = useState(false);

    // File upload state
    const [selectedFile, setSelectedFile] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [dragOver, setDragOver] = useState(false);
    const fileInputRef = useRef(null);

    // V6: Fetch ALL docs once (no category in URL), filter client-side
    const fetchDocs = useCallback(async () => {
        try {
            const res = await api.get('/health-vault');
            setDocuments(res.data);
        } catch { setError('Failed to load documents'); }
        finally { setLoading(false); }
    }, []);

    useEffect(() => { fetchDocs(); }, [fetchDocs]);

    // V3: Fetch family members for upload selector
    useEffect(() => {
        api.get('/patients/family').then(r => setFamilyMembers(r.data || [])).catch(() => {});

    }, []);

    // V1+V2+V6: Client-side filter, search, sort
    const filteredDocs = useMemo(() => {
        let items = [...documents];

        // V6: category filter
        if (catFilter) items = items.filter(d => d.category === catFilter);

        // Family member filter
        if (memberFilter === 'self') {
            items = items.filter(d => !d.subprofileId);
        } else if (memberFilter) {
            items = items.filter(d => d.subprofileId === memberFilter);
        }

        // V1: search
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            items = items.filter(d =>
                d.title?.toLowerCase().includes(q) ||
                d.description?.toLowerCase().includes(q) ||
                d.subprofile?.name?.toLowerCase().includes(q)
            );
        }

        // V2: sort
        switch (sortBy) {
            case 'date-asc': items.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)); break;
            case 'name-asc': items.sort((a, b) => (a.title || '').localeCompare(b.title || '')); break;
            case 'name-desc': items.sort((a, b) => (b.title || '').localeCompare(a.title || '')); break;
            case 'size-desc': items.sort((a, b) => (b.fileSize || 0) - (a.fileSize || 0)); break;
            default: items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)); break;
        }

        return items;
    }, [documents, catFilter, memberFilter, searchQuery, sortBy]);

    // Edit handler
    const handleEdit = async () => {
        if (!editTarget) return;
        setSaving(true);
        try {
            await api.put(`/health-vault/${editTarget.id}`, {
                title: editForm.title,
                category: editForm.category,
                description: editForm.description,
                subprofileId: editForm.subprofileId || null
            });
            setEditTarget(null);
            fetchDocs();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to update document');
        } finally {
            setSaving(false);
        }
    };

    // ── File selection handlers ──────────────────
    const handleFileSelect = (file) => {
        if (!file) return;
        if (file.size > 25 * 1024 * 1024) {
            setError('File size exceeds 25 MB limit');
            return;
        }
        setSelectedFile(file);
        // Auto-fill title if empty
        if (!form.title) {
            const name = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
            setForm(p => ({ ...p, title: name }));
        }
        // Auto-detect category
        if (file.type.startsWith('image/')) {
            setForm(p => ({ ...p, category: 'IMAGING' }));
        }
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files?.[0];
        handleFileSelect(file);
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        setDragOver(true);
    };

    // ── Upload handler ──────────────────
    const handleUpload = async () => {
        if (!selectedFile) { setError('Please select a file'); return; }
        if (!form.title || !form.category) { setError('Title and category are required'); return; }

        setUploading(true);
        setUploadProgress(0);
        setError('');

        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('title', form.title);
        formData.append('category', form.category);
        if (form.description) formData.append('description', form.description);
        // V3: family member tagging
        if (form.subprofileId) formData.append('subprofileId', form.subprofileId);

        try {
            await api.post('/health-vault/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
                onUploadProgress: (e) => {
                    if (e.total) setUploadProgress(Math.round((e.loaded * 100) / e.total));
                }
            });
            setShowAdd(false);
            setForm({ title: '', category: 'LAB_RESULT', description: '', subprofileId: '' });
            setSelectedFile(null);
            setUploadProgress(0);
            fetchDocs();
        } catch (err) {
            setError(err.response?.data?.error || 'Upload failed');
        } finally {
            setUploading(false);
        }
    };

    // ── Download handler ──────────────────
    const handleDownload = async (docId) => {
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`/api/health-vault/${docId}/download`, {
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
            const fileName = disposition?.match(/filename="?(.+)"?/)?.[1] || 'download';
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            setError(err.message || 'Failed to download file');
        }
    };

    // ── View handler (authenticated preview) ──────
    const [previewDoc, setPreviewDoc] = useState(null);
    const [previewUrl, setPreviewUrl] = useState(null);
    const [previewLoading, setPreviewLoading] = useState(false);

    const handleView = async (doc) => {
        setPreviewDoc(doc);
        setPreviewLoading(true);
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`/api/health-vault/${doc.id}/download`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!response.ok) {
                const err = await response.json().catch(() => ({}));
                throw new Error(err.error || 'Failed to load preview');
            }
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            setPreviewUrl(url);
        } catch (err) {
            setError(err.message || 'Failed to load file preview');
            setPreviewDoc(null);
        } finally {
            setPreviewLoading(false);
        }
    };

    const closePreview = () => {
        if (previewUrl) window.URL.revokeObjectURL(previewUrl);
        setPreviewDoc(null);
        setPreviewUrl(null);
    };

    const handleDelete = (id) => { setDeleteTarget(id); };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        const id = deleteTarget;
        setDeleteTarget(null);
        try {
            await api.delete(`/health-vault/${id}`);
            fetchDocs();
        } catch { setError('Failed to delete document'); }
    };

    if (loading) return <LoadingSpinner message="Loading vault..." />;

    const totalSize = documents.reduce((sum, d) => sum + (d.fileSize || 0), 0);

    return (
        <div style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px 0' }}>
                        {t('vault.title', 'Health Vault')}
                    </h1>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                        {t('vault.subtitle', 'Store and organize your health documents')}
                    </p>
                </div>
                <button onClick={() => setShowAdd(!showAdd)} style={{
                    display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px',
                    borderRadius: '8px', border: 'none', backgroundColor: '#E0AA3E', color: '#000',
                    fontSize: '0.9rem', fontWeight: '600', cursor: 'pointer'
                }}>
                    <Upload size={18} /> Upload Document
                </button>
            </div>

            {/* Stats */}
            <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: '12px', marginBottom: '20px'
            }}>
                {[
                    { label: 'Total Documents', value: documents.length, icon: FolderOpen, color: '#E0AA3E' },
                    { label: 'Storage Used', value: formatFileSize(totalSize), icon: Database, color: '#3b82f6' },
                    ...CATEGORIES.slice(0, 3).map(c => ({
                        label: c.label, value: documents.filter(d => d.category === c.value).length,
                        icon: c.icon, color: c.color
                    }))
                ].map((s, i) => (
                    <div key={i} style={{
                        display: 'flex', alignItems: 'center', gap: '10px',
                        padding: '12px 16px', borderRadius: '10px',
                        backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)'
                    }}>
                        <div style={{
                            width: '36px', height: '36px', borderRadius: '10px',
                            background: `${s.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                            <s.icon size={18} style={{ color: s.color }} />
                        </div>
                        <div>
                            <div style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--text-primary)' }}>{s.value}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{s.label}</div>
                        </div>
                    </div>
                ))}
            </div>

            {error && (
                <div style={{
                    padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                    color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem'
                }}>{error}<button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>×</button></div>
            )}

            {/* Upload Form */}
            {showAdd && (
                <div style={{
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)', padding: '24px', marginBottom: '20px'
                }}>
                    <h3 style={{ margin: '0 0 16px 0', fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Cloud size={20} color="#E0AA3E" /> Upload Document
                    </h3>

                    {/* Drag & Drop Zone */}
                    <div
                        onDrop={handleDrop}
                        onDragOver={handleDragOver}
                        onDragLeave={() => setDragOver(false)}
                        onClick={() => fileInputRef.current?.click()}
                        style={{
                            border: `2px dashed ${dragOver ? '#E0AA3E' : selectedFile ? '#22c55e' : 'var(--border)'}`,
                            borderRadius: '12px',
                            padding: selectedFile ? '16px 20px' : '32px 20px',
                            textAlign: 'center',
                            cursor: 'pointer',
                            marginBottom: '16px',
                            backgroundColor: dragOver ? 'rgba(224,170,62,0.04)' : selectedFile ? 'rgba(34,197,94,0.03)' : 'var(--bg-page)',
                            transition: 'all 150ms ease'
                        }}
                    >
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.doc,.docx,.txt,.dcm"
                            onChange={(e) => handleFileSelect(e.target.files?.[0])}
                            style={{ display: 'none' }}
                        />
                        {selectedFile ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <div style={{
                                    width: '48px', height: '48px', borderRadius: '12px',
                                    backgroundColor: 'rgba(34,197,94,0.12)',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}>
                                    {selectedFile.type.startsWith('image/') ? <Image size={22} color="#22c55e" /> : <FileText size={22} color="#22c55e" />}
                                </div>
                                <div style={{ flex: 1, textAlign: 'left' }}>
                                    <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>{selectedFile.name}</div>
                                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                        {formatFileSize(selectedFile.size)} · {selectedFile.type || 'Unknown type'}
                                    </div>
                                </div>
                                <button onClick={(e) => { e.stopPropagation(); setSelectedFile(null); }} style={{
                                    padding: '6px', borderRadius: '6px', border: '1px solid var(--border)',
                                    background: 'none', color: 'var(--text-muted)', cursor: 'pointer'
                                }}><X size={16} /></button>
                            </div>
                        ) : (
                            <>
                                <Upload size={32} style={{ color: dragOver ? '#E0AA3E' : 'var(--text-dim)', marginBottom: '8px' }} />
                                <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)', marginBottom: '4px' }}>
                                    {dragOver ? 'Drop your file here' : 'Drag & drop your file here'}
                                </div>
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                    or <span style={{ color: '#E0AA3E', fontWeight: 600 }}>browse files</span> · PDF, Images, Word · Max 25 MB
                                </div>
                            </>
                        )}
                    </div>

                    {/* Upload Progress */}
                    {uploading && (
                        <div style={{ marginBottom: '16px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Uploading...</span>
                                <span style={{ fontSize: '0.78rem', color: '#E0AA3E', fontWeight: 600 }}>{uploadProgress}%</span>
                            </div>
                            <div style={{ height: '6px', borderRadius: '3px', backgroundColor: 'var(--bg-page)', overflow: 'hidden' }}>
                                <div style={{
                                    height: '100%', borderRadius: '3px',
                                    background: 'linear-gradient(90deg, #E0AA3E, #f0c060)',
                                    width: `${uploadProgress}%`, transition: 'width 200ms ease'
                                }} />
                            </div>
                        </div>
                    )}

                    {/* Metadata Fields */}
                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px', marginBottom: '12px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Title *</label>
                            <input value={form.title} onChange={(e) => setForm(p => ({ ...p, title: e.target.value }))} style={inputStyle} placeholder="e.g. Blood Test — Jan 2026" />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Category *</label>
                            <select value={form.category} onChange={(e) => setForm(p => ({ ...p, category: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                            </select>
                        </div>
                    </div>
                    <div style={{ marginBottom: '16px' }}>
                        <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)' }}>Description</label>
                        <input value={form.description} onChange={(e) => setForm(p => ({ ...p, description: e.target.value }))} style={inputStyle} placeholder="Optional description or notes about this document" />
                    </div>
                    {/* V3: Family member selector */}
                    {familyMembers.length > 0 && (
                        <div style={{ marginBottom: '16px' }}>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                <Users size={12} /> For Family Member
                            </label>
                            <select
                                value={form.subprofileId}
                                onChange={(e) => setForm(p => ({ ...p, subprofileId: e.target.value }))}
                                style={{ ...inputStyle, appearance: 'auto' }}
                            >
                                <option value="">Self (default)</option>
                                {familyMembers.map(m => (
                                    <option key={m.id} value={m.id}>{m.name} ({m.relation})</option>
                                ))}
                            </select>
                        </div>
                    )}
                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                        <button onClick={() => { setShowAdd(false); setSelectedFile(null); }} style={{ padding: '10px 20px', borderRadius: '8px', border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                        <button onClick={handleUpload} disabled={uploading || !selectedFile} style={{
                            padding: '10px 20px', borderRadius: '8px', border: 'none',
                            backgroundColor: uploading || !selectedFile ? '#555' : '#E0AA3E',
                            color: uploading || !selectedFile ? '#999' : '#000',
                            fontWeight: '600', cursor: uploading || !selectedFile ? 'not-allowed' : 'pointer',
                            display: 'flex', alignItems: 'center', gap: '6px'
                        }}>
                            <Upload size={16} /> {uploading ? 'Uploading...' : 'Upload'}
                        </button>
                    </div>
                </div>
            )}

            {/* V1: Search Bar + V2: Sort */}
            {documents.length > 0 && (
                <div style={{ display: 'flex', gap: '10px', marginBottom: '14px', alignItems: 'center' }}>
                    <div style={{ flex: 1, position: 'relative' }}>
                        <Search size={15} color="var(--text-dim)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                        <input
                            type="text"
                            placeholder="Search documents..."
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            style={{
                                width: '100%', padding: '9px 36px', borderRadius: '10px',
                                border: '1px solid var(--border)', background: 'var(--bg-surface)',
                                color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none',
                                boxSizing: 'border-box'
                            }}
                        />
                        {searchQuery && (
                            <button onClick={() => setSearchQuery('')} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 4 }}>
                                <X size={14} />
                            </button>
                        )}
                    </div>
                    <select
                        value={sortBy}
                        onChange={e => setSortBy(e.target.value)}
                        style={{
                            padding: '9px 12px', borderRadius: '8px', fontSize: '0.78rem',
                            border: '1px solid var(--border)', background: 'var(--bg-surface)',
                            color: 'var(--text-muted)', cursor: 'pointer', fontWeight: 600
                        }}
                    >
                        <option value="date-desc">Newest First</option>
                        <option value="date-asc">Oldest First</option>
                        <option value="name-asc">Name A→Z</option>
                        <option value="name-desc">Name Z→A</option>
                        <option value="size-desc">Largest First</option>
                    </select>
                </div>
            )}

            {/* Category Filters */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
                <button onClick={() => setCatFilter('')} style={{
                    padding: '6px 14px', borderRadius: '20px', border: 'none', fontSize: '0.8rem', fontWeight: '600',
                    backgroundColor: !catFilter ? 'rgba(224,170,62,0.12)' : 'var(--bg-surface)',
                    color: !catFilter ? '#E0AA3E' : 'var(--text-muted)', cursor: 'pointer'
                }}>All ({documents.length})</button>
                {CATEGORIES.map(c => {
                    const count = documents.filter(d => d.category === c.value).length;
                    return (
                        <button key={c.value} onClick={() => setCatFilter(catFilter === c.value ? '' : c.value)} style={{
                            padding: '6px 14px', borderRadius: '20px', border: 'none', fontSize: '0.8rem', fontWeight: '600',
                            backgroundColor: catFilter === c.value ? `${c.color}12` : 'var(--bg-surface)',
                            color: catFilter === c.value ? c.color : 'var(--text-muted)', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', gap: '4px'
                        }}><c.icon size={13} /> {c.label} ({count})</button>
                    );
                })}
            </div>

            {/* Family Member Filter */}
            {familyMembers.length > 0 && (
                <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <UserCircle size={14} style={{ color: 'var(--text-dim)' }} />
                    <button onClick={() => setMemberFilter('')} style={{
                        padding: '5px 12px', borderRadius: '16px', border: '1px solid',
                        fontSize: '0.75rem', fontWeight: '600', cursor: 'pointer',
                        borderColor: !memberFilter ? '#E0AA3E' : 'var(--border)',
                        backgroundColor: !memberFilter ? 'rgba(224,170,62,0.08)' : 'transparent',
                        color: !memberFilter ? '#E0AA3E' : 'var(--text-muted)'
                    }}>Everyone</button>
                    <button onClick={() => setMemberFilter(memberFilter === 'self' ? '' : 'self')} style={{
                        padding: '5px 12px', borderRadius: '16px', border: '1px solid',
                        fontSize: '0.75rem', fontWeight: '600', cursor: 'pointer',
                        borderColor: memberFilter === 'self' ? '#06b6d4' : 'var(--border)',
                        backgroundColor: memberFilter === 'self' ? 'rgba(6,182,212,0.08)' : 'transparent',
                        color: memberFilter === 'self' ? '#06b6d4' : 'var(--text-muted)'
                    }}>Self ({documents.filter(d => !d.subprofileId).length})</button>
                    {familyMembers.map(m => {
                        const count = documents.filter(d => d.subprofileId === m.id).length;
                        return (
                            <button key={m.id} onClick={() => setMemberFilter(memberFilter === m.id ? '' : m.id)} style={{
                                padding: '5px 12px', borderRadius: '16px', border: '1px solid',
                                fontSize: '0.75rem', fontWeight: '600', cursor: 'pointer',
                                borderColor: memberFilter === m.id ? '#a855f7' : 'var(--border)',
                                backgroundColor: memberFilter === m.id ? 'rgba(168,85,247,0.08)' : 'transparent',
                                color: memberFilter === m.id ? '#a855f7' : 'var(--text-muted)'
                            }}>{m.name} ({count})</button>
                        );
                    })}
                </div>
            )}

            {/* Filter status */}
            {(searchQuery || catFilter || memberFilter) && (
                <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: 8 }}>
                    Showing {filteredDocs.length} of {documents.length} documents
                    <button onClick={() => { setSearchQuery(''); setCatFilter(''); setMemberFilter(''); }} style={{
                        background: 'none', border: '1px solid var(--border)', borderRadius: 6,
                        color: 'var(--text-dim)', cursor: 'pointer', padding: '2px 8px', fontSize: '0.68rem'
                    }}>Clear</button>
                </div>
            )}

            {/* Empty State */}
            {documents.length === 0 && (
                <div style={{
                    textAlign: 'center', padding: '4rem 2rem',
                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                    border: '1px solid var(--border)'
                }}>
                    <FolderOpen size={48} color="var(--text-dim)" style={{ marginBottom: '16px' }} />
                    <h3 style={{ color: 'var(--text-primary)', margin: '0 0 8px 0' }}>No documents yet</h3>
                    <p style={{ color: 'var(--text-muted)', margin: '0 0 16px 0' }}>Upload your lab results, imaging, and medical reports</p>
                    <button onClick={() => setShowAdd(true)} style={{
                        padding: '10px 24px', borderRadius: '8px', border: 'none',
                        backgroundColor: '#E0AA3E', color: '#000', fontWeight: '600', cursor: 'pointer',
                        display: 'inline-flex', alignItems: 'center', gap: '6px'
                    }}><Upload size={16} /> Upload Your First Document</button>
                </div>
            )}

            {/* Document Grid — using filteredDocs */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
                {filteredDocs.map(doc => {
                    const cat = CATEGORIES.find(c => c.value === doc.category) || CATEGORIES[4];
                    const Icon = cat.icon;
                    const hasFile = doc.fileUrl && doc.fileUrl.startsWith('/uploads/');
                    const isImage = doc.fileType?.startsWith('image/');
                    const isPdf = doc.fileType === 'application/pdf';
                    return (
                        <div key={doc.id} style={{
                            backgroundColor: 'var(--bg-surface)', borderRadius: '12px',
                            border: '1px solid var(--border)', padding: '16px',
                            transition: 'border-color 150ms ease'
                        }}
                            onMouseEnter={(e) => e.currentTarget.style.borderColor = cat.color + '44'}
                            onMouseLeave={(e) => e.currentTarget.style.borderColor = 'var(--border)'}
                        >
                            {/* Family Member Badge — prominent */}
                            {doc.subprofile && (
                                <div style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                                    padding: '4px 10px', borderRadius: '8px',
                                    background: 'rgba(168,85,247,0.1)', border: '1px solid rgba(168,85,247,0.2)',
                                    marginBottom: '8px', width: 'fit-content'
                                }}>
                                    <Users size={12} style={{ color: '#a855f7' }} />
                                    <span style={{ fontSize: '0.75rem', fontWeight: '600', color: '#a855f7' }}>
                                        {doc.subprofile.name}
                                    </span>
                                    {doc.subprofile.relation && (
                                        <span style={{ fontSize: '0.65rem', color: '#a855f7', opacity: 0.7 }}>
                                            ({doc.subprofile.relation.toLowerCase()})
                                        </span>
                                    )}
                                </div>
                            )}

                            {/* Image preview thumbnail */}
                            {isImage && hasFile && (
                                <div style={{
                                    width: '100%', height: '120px', borderRadius: '8px',
                                    overflow: 'hidden', marginBottom: '10px',
                                    backgroundColor: 'var(--bg-page)', cursor: 'pointer'
                                }} onClick={() => handleView(doc)}>
                                    <img src={doc.fileUrl} alt={doc.title}
                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                        onError={(e) => { e.target.style.display = 'none'; }}
                                    />
                                </div>
                            )}

                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                                <div style={{
                                    width: '38px', height: '38px', borderRadius: '10px',
                                    background: `linear-gradient(135deg, ${cat.color}18, ${cat.color}06)`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}>
                                    <Icon size={18} color={cat.color} />
                                </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {doc.title}
                                    </div>
                                    <div style={{ fontSize: '0.72rem', color: cat.color, fontWeight: '500' }}>{cat.label}</div>
                                </div>
                                <button onClick={() => { setEditTarget(doc); setEditForm({ title: doc.title, category: doc.category, description: doc.description || '', subprofileId: doc.subprofileId || '' }); }} title="Edit" style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '4px' }}>
                                    <Edit3 size={13} />
                                </button>
                                <button onClick={() => handleDelete(doc.id)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '4px' }}>
                                    <Trash2 size={14} />
                                </button>
                            </div>
                            {doc.description && (
                                <p style={{ margin: '0 0 8px 0', fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                                    {doc.description}
                                </p>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>
                                    {new Date(doc.createdAt).toLocaleDateString()}
                                    {doc.fileSize && <span> · {formatFileSize(doc.fileSize)}</span>}
                                </div>
                                {hasFile && (
                                    <div style={{ display: 'flex', gap: '4px' }}>
                                        {/* Send to Doctor via Messages */}
                                        <button onClick={() => { navigate('/messages', { state: { attachDocument: doc } }); }} title="Send to Doctor" style={{
                                            padding: '4px 8px', borderRadius: '6px',
                                            border: '1px solid rgba(224,170,62,0.3)', background: 'rgba(224,170,62,0.06)',
                                            color: '#E0AA3E', cursor: 'pointer', fontSize: '0.68rem',
                                            display: 'flex', alignItems: 'center', gap: '3px'
                                        }}><Send size={11} /> Send to Doctor</button>
                                        {(isImage || isPdf) && (
                                            <button onClick={() => handleView(doc)} title="View" style={{
                                                padding: '4px 8px', borderRadius: '6px',
                                                border: '1px solid var(--border)', background: 'none',
                                                color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.68rem',
                                                display: 'flex', alignItems: 'center', gap: '3px'
                                            }}><Eye size={11} /> View</button>
                                        )}
                                        <button onClick={() => handleDownload(doc.id)} title="Download" style={{
                                            padding: '4px 8px', borderRadius: '6px',
                                            border: '1px solid rgba(224,170,62,0.3)', background: 'rgba(224,170,62,0.06)',
                                            color: '#E0AA3E', cursor: 'pointer', fontSize: '0.68rem',
                                            display: 'flex', alignItems: 'center', gap: '3px'
                                        }}><Download size={11} /> Save</button>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            <ConfirmModal
                isOpen={!!deleteTarget}
                title="Delete Document?"
                message="This document will be permanently removed from your Health Vault."
                confirmLabel="Delete"
                onConfirm={confirmDelete}
                onCancel={() => setDeleteTarget(null)}
            />



            {/* Edit Modal */}
            {editTarget && (
                <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }} onClick={() => setEditTarget(null)}>
                    <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 440, backgroundColor: 'var(--bg-surface, #1C1C1C)', borderRadius: 16, border: '1px solid var(--border)', padding: 24 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
                                <Edit3 size={18} color="#E0AA3E" /> Edit Document
                            </h3>
                            <button onClick={() => setEditTarget(null)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}><X size={18} /></button>
                        </div>
                        <div style={{ marginBottom: 12 }}>
                            <label style={{ display: 'block', marginBottom: 4, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>Title</label>
                            <input value={editForm.title} onChange={e => setEditForm(p => ({ ...p, title: e.target.value }))} style={inputStyle} />
                        </div>
                        <div style={{ marginBottom: 12 }}>
                            <label style={{ display: 'block', marginBottom: 4, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>Category</label>
                            <select value={editForm.category} onChange={e => setEditForm(p => ({ ...p, category: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                            </select>
                        </div>
                        <div style={{ marginBottom: 12 }}>
                            <label style={{ display: 'block', marginBottom: 4, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>Description</label>
                            <input value={editForm.description} onChange={e => setEditForm(p => ({ ...p, description: e.target.value }))} style={inputStyle} placeholder="Optional description" />
                        </div>
                        {familyMembers.length > 0 && (
                            <div style={{ marginBottom: 16 }}>
                                <label style={{ display: 'block', marginBottom: 4, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                    <Users size={12} /> For Family Member
                                </label>
                                <select value={editForm.subprofileId} onChange={e => setEditForm(p => ({ ...p, subprofileId: e.target.value }))} style={{ ...inputStyle, appearance: 'auto' }}>
                                    <option value="">Self (default)</option>
                                    {familyMembers.map(m => <option key={m.id} value={m.id}>{m.name} ({m.relation})</option>)}
                                </select>
                            </div>
                        )}
                        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
                            <button onClick={() => setEditTarget(null)} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text-primary)', fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
                            <button onClick={handleEdit} disabled={saving || !editForm.title} style={{
                                padding: '10px 20px', borderRadius: 8, border: 'none',
                                backgroundColor: saving ? '#555' : '#E0AA3E',
                                color: saving ? '#999' : '#000',
                                fontWeight: 600, cursor: saving ? 'not-allowed' : 'pointer',
                                display: 'flex', alignItems: 'center', gap: 6
                            }}><Check size={14} /> {saving ? 'Saving...' : 'Save'}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Preview Modal ─────────────────────── */}
            {previewDoc && (
                <div onClick={closePreview} style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 2000,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    padding: '2rem'
                }}>
                    <div onClick={e => e.stopPropagation()} style={{
                        position: 'relative', maxWidth: '90vw', maxHeight: '90vh',
                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px'
                    }}>
                        {/* Header */}
                        <div style={{
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                            width: '100%', paddingBottom: '8px'
                        }}>
                            <h3 style={{ color: '#fff', fontSize: '1rem', fontWeight: 600, margin: 0 }}>
                                {previewDoc.title}
                            </h3>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                <button onClick={() => handleDownload(previewDoc.id)} style={{
                                    padding: '6px 14px', borderRadius: '6px', border: '1px solid rgba(224,170,62,0.4)',
                                    background: 'rgba(224,170,62,0.1)', color: '#E0AA3E', cursor: 'pointer',
                                    fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '4px'
                                }}><Download size={14} /> Save</button>
                                <button onClick={closePreview} style={{
                                    padding: '6px 10px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.2)',
                                    background: 'rgba(255,255,255,0.1)', color: '#fff', cursor: 'pointer',
                                    fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '4px'
                                }}><X size={14} /> Close</button>
                            </div>
                        </div>

                        {/* Content */}
                        {previewLoading ? (
                            <div style={{ color: '#fff', padding: '4rem', textAlign: 'center' }}>
                                <div style={{
                                    width: 32, height: 32, border: '3px solid rgba(255,255,255,0.2)',
                                    borderTopColor: '#E0AA3E', borderRadius: '50%',
                                    animation: 'spin 0.8s linear infinite', margin: '0 auto 12px'
                                }} />
                                Loading preview...
                            </div>
                        ) : previewUrl ? (
                            previewDoc.mimeType?.includes('pdf') ? (
                                <iframe src={previewUrl} title={previewDoc.title} style={{
                                    width: '80vw', height: '80vh', border: 'none', borderRadius: '8px',
                                    backgroundColor: '#fff'
                                }} />
                            ) : (
                                <img src={previewUrl} alt={previewDoc.title} style={{
                                    maxWidth: '85vw', maxHeight: '80vh', objectFit: 'contain',
                                    borderRadius: '8px', boxShadow: '0 8px 32px rgba(0,0,0,0.5)'
                                }} />
                            )
                        ) : (
                            <div style={{ color: '#ef4444', padding: '2rem', textAlign: 'center' }}>
                                Unable to load preview. The file may have been moved or deleted.
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default HealthVaultPage;
