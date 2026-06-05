import React, { useState, useEffect, useCallback, useRef } from 'react';
import { MessageSquare, Send, ArrowLeft, Phone, Smartphone, CheckCheck, Check, AlertCircle, ChevronDown, Plus, Search, X, ExternalLink, Zap, Archive, AlertTriangle, ArrowUpDown, Clock, Sparkles, Loader2, Paperclip, FileText, Download, FolderOpen, Image } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import toast from '../utils/toast';

function formatFileSize(bytes) {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileIcon(type) {
    if (!type) return '📄';
    if (type.startsWith('image/')) return '🖼️';
    if (type === 'application/pdf') return '📕';
    if (type.includes('word')) return '📝';
    return '📄';
}

// Channel config
const CHANNEL_CONFIG = {
    IN_APP: { label: 'In-App', icon: '💬', color: '#E0AA3E' },
    SMS: { label: 'SMS', icon: '📱', color: '#3b82f6' },
    WHATSAPP: { label: 'WhatsApp', icon: '📲', color: '#25D366' },
};

const DeliveryBadge = ({ status, channel }) => {
    if (channel === 'IN_APP' || !status) return null;
    const map = {
        queued: { icon: '⏳', color: 'var(--text-dim)' },
        sent: { icon: '✓', color: 'var(--text-dim)' },
        delivered: { icon: '✓✓', color: '#22c55e' },
        read: { icon: '✓✓', color: '#3b82f6' },
        failed: { icon: '✗', color: '#ef4444' },
        undelivered: { icon: '✗', color: '#ef4444' },
    };
    const s = map[status] || map.sent;
    return <span style={{ fontSize: '0.55rem', color: s.color, marginLeft: '4px' }}>{s.icon}</span>;
};

const PHYSICIAN_TEMPLATES = [
    'Your results are ready. Please book a follow-up.',
    'Please take the new medication as prescribed.',
    'Your lab results are normal. No action needed.',
    'Please come to the clinic tomorrow.',
    'Reminder: your appointment is coming up soon.',
    'Please fast for 8 hours before your next blood test.',
];

const MessagesPage = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [conversations, setConversations] = useState([]);
    const [activeChat, setActiveChat] = useState(null);
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [selectedChannel, setSelectedChannel] = useState('IN_APP');
    const [showChannelPicker, setShowChannelPicker] = useState(false);
    const [channels, setChannels] = useState({ inApp: true, sms: false, whatsapp: false });
    const [showNewMessage, setShowNewMessage] = useState(false);
    const [contactSearch, setContactSearch] = useState('');
    const [contacts, setContacts] = useState([]);
    const [loadingContacts, setLoadingContacts] = useState(false);
    const chatEndRef = useRef(null);
    const channelPickerRef = useRef(null);  // P0
    const templateRef = useRef(null);        // P0
    const attachMenuRef = useRef(null);      // Attachment menu ref
    const fileInputRef = useRef(null);       // Hidden file input
    const currentUserId = (() => { try { return JSON.parse(localStorage.getItem('user'))?.id; } catch { return null; } })();
    const userType = (() => { try { return JSON.parse(localStorage.getItem('user'))?.userType; } catch { return null; } })();
    // File attachment state
    const [attachedFile, setAttachedFile] = useState(null);      // File object for upload
    const [attachedDoc, setAttachedDoc] = useState(null);        // Health Vault doc reference
    const [showAttachMenu, setShowAttachMenu] = useState(false);  // Attachment popover
    const [showVaultPicker, setShowVaultPicker] = useState(false); // Health Vault picker modal
    const [vaultDocs, setVaultDocs] = useState([]);
    const [vaultLoading, setVaultLoading] = useState(false);
    const [vaultSearch, setVaultSearch] = useState('');
    const isPhysician = userType === 'PHYSICIAN';

    // A1: Conversation search
    const [convSearch, setConvSearch] = useState('');
    // A2: Template panel
    const [showTemplates, setShowTemplates] = useState(false);
    // A3: Urgency flags (persisted)
    const [urgentKeys, setUrgentKeys] = useState(() => {
        try { return new Set(JSON.parse(localStorage.getItem('tebrazi_urgent_convs') || '[]')); } catch { return new Set(); }
    });
    // A4: Archive (persisted)
    const [archivedKeys, setArchivedKeys] = useState(() => {
        try { return new Set(JSON.parse(localStorage.getItem('tebrazi_archived_convs') || '[]')); } catch { return new Set(); }
    });
    const [showArchived, setShowArchived] = useState(false);
    // B1: Last visit for active chat
    const [lastVisit, setLastVisit] = useState(null);
    // C1: Sort
    const [sortMode, setSortMode] = useState('recent');
    // P5: Mobile responsive
    const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
    // P7: Adaptive polling
    const msgPollRef = useRef(3000);  // start fast
    // P3: Pagination
    const [hasMore, setHasMore] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [totalCount, setTotalCount] = useState(0);
    // Phase 2B: AI Smart Reply
    const [aiSuggestions, setAiSuggestions] = useState([]);
    const [loadingSuggestions, setLoadingSuggestions] = useState(false);

    // Fetch available channels
    useEffect(() => {
        api.get('/messages/channels').then(r => setChannels(r.data)).catch(() => {});
    }, []);

    // P5: Listen for window resize
    useEffect(() => {
        const onResize = () => setIsMobile(window.innerWidth < 768);
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    // P0: Click-outside dismiss for channel picker + template popup + attach menu
    useEffect(() => {
        if (!showChannelPicker && !showTemplates && !showAttachMenu) return;
        const handler = (e) => {
            if (showChannelPicker && channelPickerRef.current && !channelPickerRef.current.contains(e.target)) setShowChannelPicker(false);
            if (showTemplates && templateRef.current && !templateRef.current.contains(e.target)) setShowTemplates(false);
            if (showAttachMenu && attachMenuRef.current && !attachMenuRef.current.contains(e.target)) setShowAttachMenu(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [showChannelPicker, showTemplates, showAttachMenu]);

    // Handle incoming attachDocument from Health Vault navigation
    const [pendingAttachNav, setPendingAttachNav] = useState(false);
    useEffect(() => {
        if (location.state?.attachDocument) {
            const doc = location.state.attachDocument;
            setAttachedDoc(doc);
            setPendingAttachNav(true);
            // Clear the location state so it doesn't persist on refresh
            window.history.replaceState({}, document.title);
        }
    }, [location.state]);

    // Auto-select doctor conversation when arriving from Health Vault with attachment
    useEffect(() => {
        if (!pendingAttachNav || loading) return;
        // Only trigger once
        setPendingAttachNav(false);

        // Find the best doctor conversation to auto-select
        // Priority: first non-archived PHYSICIAN conversation (most recent = first in list)
        const doctorConv = conversations.find(c =>
            c.otherUser?.userType === 'PHYSICIAN' && !archivedKeys.has(c.conversationKey)
        );

        if (doctorConv) {
            setActiveChat(doctorConv);
            toast.info(`Ready to send to Dr. ${doctorConv.otherName || doctorConv.otherUser?.displayName}. Press Send when ready.`);
        } else {
            // No existing doctor conversation — open new message picker
            openNewMessage();
            toast.info('Select a doctor to send this document to.');
        }
    }, [pendingAttachNav, loading, conversations, archivedKeys]);

    // Fetch conversations
    const fetchConversations = useCallback(async () => {
        try {
            const res = await api.get('/messages/conversations');
            setConversations(res.data || []);
        } catch { }
        finally { setLoading(false); }
    }, []);

    useEffect(() => { fetchConversations(); }, [fetchConversations]);
    // P7: Adaptive conversation polling — slow down when tab is hidden
    useEffect(() => {
        let interval;
        const startPoll = () => {
            clearInterval(interval);
            const ms = document.visibilityState === 'visible' ? 15000 : 60000;
            interval = setInterval(fetchConversations, ms);
        };
        startPoll();
        document.addEventListener('visibilitychange', startPoll);
        return () => { clearInterval(interval); document.removeEventListener('visibilitychange', startPoll); };
    }, [fetchConversations]);

    // Fetch contacts for new message picker
    const fetchContacts = useCallback(async () => {
        setLoadingContacts(true);
        try {
            const requests = [api.get('/connections?status=ACCEPTED')];
            // Only physicians have clinic patients
            if (isPhysician) requests.push(api.get('/connections/clinic-patients'));
            const results = await Promise.all(requests);
            const connRes = results[0];
            const connected = (connRes.data || []).map(c => {
                const other = c.physicianUserId === currentUserId ? c.patientUser : c.physicianUser;
                const otherId = c.physicianUserId === currentUserId ? c.patientUserId : c.physicianUserId;
                return { id: otherId, name: other?.displayName || 'Unknown', email: other?.email, phone: other?.phone, type: 'APP_USER' };
            }).filter(c => c.id && c.id !== currentUserId);
            const clinicPats = isPhysician ? (results[1]?.data || []).map(cp => ({
                id: cp.id, name: cp.name, email: cp.email, phone: cp.phone, type: 'CLINIC_PATIENT'
            })) : [];
            setContacts([...connected, ...clinicPats]);
        } catch { }
        finally { setLoadingContacts(false); }
    }, [currentUserId, isPhysician]);

    // A3: Toggle urgency
    const toggleUrgent = (key) => {
        setUrgentKeys(prev => {
            const next = new Set(prev);
            next.has(key) ? next.delete(key) : next.add(key);
            localStorage.setItem('tebrazi_urgent_convs', JSON.stringify([...next]));
            return next;
        });
    };
    // A4: Toggle archive
    const toggleArchive = (key) => {
        setArchivedKeys(prev => {
            const next = new Set(prev);
            next.has(key) ? next.delete(key) : next.add(key);
            localStorage.setItem('tebrazi_archived_convs', JSON.stringify([...next]));
            return next;
        });
        if (activeChat?.conversationKey === key) setActiveChat(null);
    };

    const openNewMessage = () => { setShowNewMessage(true); fetchContacts(); };

    const startConversation = (contact) => {
        const isClinic = contact.type === 'CLINIC_PATIENT';
        const chat = {
            conversationKey: isClinic ? `clinic:${currentUserId}:${contact.id}` : [currentUserId, contact.id].sort().join(':'),
            otherUser: { id: contact.id, displayName: contact.name, userType: isClinic ? 'CLINIC_PATIENT' : 'PATIENT' },
            otherName: contact.name,
            clinicPatientId: isClinic ? contact.id : null,
        };
        setActiveChat(chat);
        setLastVisit(null);
        setShowNewMessage(false);
        setContactSearch('');
        // B1: Fetch last visit for app-user patients
        if (!isClinic) {
            api.get(`/visits?patientId=${contact.id}&limit=1`).then(r => {
                const v = r.data?.[0];
                if (v) setLastVisit(v);
            }).catch(() => {});
        }
    };

    // Fetch messages for active chat
    const fetchMessages = useCallback(async (otherId) => {
        try {
            const res = await api.get(`/messages/${otherId}`);
            const data = res.data || {};
            const newMsgs = data.messages || data || [];
            setHasMore(data.hasMore || false);
            setTotalCount(data.totalCount || newMsgs.length);
            setMessages(prev => {
                // P7: If new messages arrived, reset poll to fast
                if (newMsgs.length !== prev.length) msgPollRef.current = 3000;
                return newMsgs;
            });
            await api.put(`/messages/${otherId}/read`).catch(() => {});
            setConversations(prev => prev.map(c =>
                c.otherUser?.id === otherId ? { ...c, unreadCount: 0 } : c
            ));
        } catch { }
    }, []);

    // P3: Load earlier messages
    const loadEarlierMessages = async () => {
        if (!activeChat || loadingMore) return;
        setLoadingMore(true);
        try {
            const otherId = activeChat.otherUser?.id;
            const res = await api.get(`/messages/${otherId}?limit=50&offset=${messages.length}`);
            const data = res.data || {};
            const olderMsgs = data.messages || [];
            setHasMore(data.hasMore || false);
            if (olderMsgs.length > 0) {
                setMessages(prev => [...olderMsgs, ...prev]);
            }
        } catch { }
        finally { setLoadingMore(false); }
    };

    // P4: Delete a message (sender only, within 10 min)
    const handleDeleteMessage = async (msgId) => {
        try {
            await api.delete(`/messages/${msgId}`);
            setMessages(prev => prev.map(m => m.id === msgId ? { ...m, content: 'This message was deleted', deliveryStatus: 'deleted' } : m));
        } catch (err) {
            toast.error(err.response?.data?.error || 'Cannot delete message');
        }
    };

    // P7: Adaptive message polling — 3s → 10s → 30s when idle
    useEffect(() => {
        if (!activeChat) return;
        const otherId = activeChat.otherUser?.id;
        msgPollRef.current = 3000; // reset on chat change
        fetchMessages(otherId);
        let timeout;
        const poll = () => {
            timeout = setTimeout(async () => {
                await fetchMessages(otherId);
                // Slow down if no activity: 3s → 10s → 30s
                if (msgPollRef.current < 30000) msgPollRef.current = Math.min(msgPollRef.current * 2, 30000);
                poll();
            }, document.visibilityState === 'visible' ? msgPollRef.current : 60000);
        };
        poll();
        const onVisible = () => { if (document.visibilityState === 'visible') { msgPollRef.current = 3000; clearTimeout(timeout); poll(); } };
        document.addEventListener('visibilitychange', onVisible);
        return () => { clearTimeout(timeout); document.removeEventListener('visibilitychange', onVisible); };
    }, [activeChat, fetchMessages]);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    // When opening a chat with a clinic patient, auto-select SMS/WhatsApp
    useEffect(() => {
        if (activeChat?.otherUser?.userType === 'CLINIC_PATIENT' || activeChat?.otherUser?.userType === 'EXTERNAL') {
            setSelectedChannel(channels.whatsapp ? 'WHATSAPP' : channels.sms ? 'SMS' : 'IN_APP');
        } else {
            setSelectedChannel('IN_APP');
        }
    }, [activeChat, channels]);

    const handleSend = async () => {
        if ((!input.trim() && !attachedFile && !attachedDoc) || !activeChat) return;
        setSending(true);
        try {
            let res;
            if (attachedFile) {
                // Send with file upload using FormData
                const formData = new FormData();
                formData.append('file', attachedFile);
                if (input.trim()) formData.append('content', input.trim());
                else formData.append('content', `📎 ${attachedFile.name}`);
                formData.append('channel', selectedChannel);
                if (activeChat.clinicPatientId) {
                    formData.append('clinicPatientId', activeChat.clinicPatientId);
                } else {
                    formData.append('receiverUserId', activeChat.otherUser?.id);
                }
                res = await api.post('/messages', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });
            } else if (attachedDoc) {
                // Send Health Vault doc as attachment — download and re-upload the file
                const token = localStorage.getItem('token');
                const dlRes = await fetch(`/api/health-vault/${attachedDoc.id}/download`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (dlRes.ok) {
                    const blob = await dlRes.blob();
                    const fileName = attachedDoc.title + (attachedDoc.fileUrl ? attachedDoc.fileUrl.substring(attachedDoc.fileUrl.lastIndexOf('.')) : '.pdf');
                    const file = new File([blob], fileName, { type: blob.type });
                    const formData = new FormData();
                    formData.append('file', file);
                    if (input.trim()) formData.append('content', input.trim());
                    else formData.append('content', `📎 ${attachedDoc.title}`);
                    formData.append('channel', selectedChannel);
                    if (activeChat.clinicPatientId) {
                        formData.append('clinicPatientId', activeChat.clinicPatientId);
                    } else {
                        formData.append('receiverUserId', activeChat.otherUser?.id);
                    }
                    res = await api.post('/messages', formData, {
                        headers: { 'Content-Type': 'multipart/form-data' }
                    });
                } else {
                    // Fallback: send as text message with doc info
                    const payload = {
                        content: input.trim() || `📎 ${attachedDoc.title}`,
                        channel: selectedChannel
                    };
                    if (activeChat.clinicPatientId) payload.clinicPatientId = activeChat.clinicPatientId;
                    else payload.receiverUserId = activeChat.otherUser?.id;
                    res = await api.post('/messages', payload);
                }
            } else {
                // Normal text message
                const payload = { content: input.trim(), channel: selectedChannel };
                if (activeChat.clinicPatientId) {
                    payload.clinicPatientId = activeChat.clinicPatientId;
                } else {
                    payload.receiverUserId = activeChat.otherUser?.id;
                }
                res = await api.post('/messages', payload);
            }

            // Show simulated warning
            if (res?.data?.externalResult?.simulated) {
                console.log('[Messages] Twilio not configured — message simulated');
            }

            setInput('');
            setAttachedFile(null);
            setAttachedDoc(null);
            msgPollRef.current = 3000; // P7: Reset poll speed on send
            fetchMessages(activeChat.otherUser?.id);
        } catch (err) {
            toast.error(err.response?.data?.error || 'Failed to send message');
        }
        finally { setSending(false); }
    };

    const handleKeyDown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } };

    const timeLabel = (date) => {
        const d = new Date(date);
        const today = new Date();
        if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    };

    const getChannelBadge = (ch) => {
        const cfg = CHANNEL_CONFIG[ch];
        if (!cfg || ch === 'IN_APP') return null;
        return <span style={{ fontSize: '0.55rem', padding: '1px 5px', borderRadius: 4, background: `${cfg.color}15`, color: cfg.color, fontWeight: 600, marginLeft: '4px' }}>{cfg.icon} {cfg.label}</span>;
    };

    if (loading) return <LoadingSpinner message="Loading messages..." />;

    return (
        <div style={{ display: 'flex', height: 'calc(100vh - 60px)', maxWidth: '1100px', margin: '0 auto' }}>
            {/* ===== Conversation List ===== */}
            <div style={{
                width: isMobile ? '100%' : (activeChat ? '320px' : '100%'),
                maxWidth: isMobile ? '100%' : '380px',
                flexShrink: 0,
                borderRight: isMobile ? 'none' : '1px solid var(--border)',
                display: isMobile && activeChat ? 'none' : 'flex',
                flexDirection: 'column',
                backgroundColor: 'var(--bg-primary)'
            }}>
                <div style={{ padding: '20px 16px 12px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: '700', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <MessageSquare size={20} color="#E0AA3E" /> Messages
                    </h2>
                    <button onClick={openNewMessage} style={{ padding: '8px 14px', borderRadius: '10px', border: 'none', background: '#E0AA3E', color: '#000', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <Plus size={14} /> New
                    </button>
                </div>
                {/* A1: Search + C1: Sort */}
                <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 6 }}>
                    <div style={{ position: 'relative', flex: 1 }}>
                        <Search size={12} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
                        <input value={convSearch} onChange={e => setConvSearch(e.target.value)} placeholder="Search conversations..." style={{ width: '100%', padding: '6px 10px 6px 28px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.76rem', outline: 'none', boxSizing: 'border-box' }} />
                    </div>
                    <select value={sortMode} onChange={e => setSortMode(e.target.value)} style={{ padding: '5px 8px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-muted)', fontSize: '0.72rem', outline: 'none', cursor: 'pointer' }}>
                        <option value="recent">Recent</option>
                        <option value="unread">Unread</option>
                        <option value="urgent">Urgent</option>
                    </select>
                </div>
                <div style={{ flex: 1, overflow: 'auto' }}>
                    {(() => {
                        const active = conversations
                            .filter(c => !archivedKeys.has(c.conversationKey))
                            .filter(c => !convSearch || (c.otherName || '').toLowerCase().includes(convSearch.toLowerCase()) || (c.lastMessage || '').toLowerCase().includes(convSearch.toLowerCase()))
                            .sort((a, b) => {
                                if (sortMode === 'unread') return (b.unreadCount || 0) - (a.unreadCount || 0);
                                if (sortMode === 'urgent') return (urgentKeys.has(b.conversationKey) ? 1 : 0) - (urgentKeys.has(a.conversationKey) ? 1 : 0);
                                return new Date(b.lastMessageAt) - new Date(a.lastMessageAt);
                            });
                        const archived = conversations.filter(c => archivedKeys.has(c.conversationKey));

                        if (active.length === 0 && archived.length === 0) return (
                            <div style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
                                <MessageSquare size={36} color="var(--text-dim)" style={{ marginBottom: '12px' }} />
                                <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>No conversations yet</div>
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>Click <strong>+ New</strong> to start messaging a patient</div>
                            </div>
                        );

                        const renderConv = (c) => (
                            <button key={c.conversationKey} onClick={() => setActiveChat(c)} style={{
                                width: '100%', display: 'flex', alignItems: 'center', gap: '12px',
                                padding: '12px 16px', border: 'none', cursor: 'pointer', textAlign: 'left',
                                backgroundColor: activeChat?.conversationKey === c.conversationKey ? 'rgba(224,170,62,0.06)' : 'transparent',
                                borderBottom: '1px solid var(--border)',
                                borderLeft: urgentKeys.has(c.conversationKey) ? '3px solid #ef4444' : activeChat?.conversationKey === c.conversationKey ? '3px solid #E0AA3E' : '3px solid transparent'
                            }}>
                                <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: c.otherUser?.userType === 'CLINIC_PATIENT' ? 'linear-gradient(135deg, rgba(59,130,246,0.15), rgba(59,130,246,0.05))' : 'linear-gradient(135deg, rgba(224,170,62,0.15), rgba(224,170,62,0.05))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1rem', fontWeight: '700', color: c.otherUser?.userType === 'CLINIC_PATIENT' ? '#3b82f6' : '#E0AA3E', flexShrink: 0 }}>{(c.otherName || c.otherUser?.displayName || '?').charAt(0)}</div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center' }}>
                                            {c.otherUser?.userType === 'PHYSICIAN' ? 'Dr. ' : ''}{c.otherName || c.otherUser?.displayName}
                                            {urgentKeys.has(c.conversationKey) && <span style={{ fontSize: '0.55rem', marginLeft: 4 }}>🚨</span>}
                                            {getChannelBadge(c.lastChannel)}
                                        </span>
                                        <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: 2 }}>
                                            {/* P6: Read receipt on last outgoing message */}
                                            {c.lastMessageIsMine && (
                                                c.lastMessageRead
                                                    ? <CheckCheck size={10} color="#3b82f6" />
                                                    : <Check size={10} color="var(--text-dim)" />
                                            )}
                                            {timeLabel(c.lastMessageAt)}
                                        </span>
                                    </div>
                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '2px' }}>{c.lastMessage}</div>
                                </div>
                                {c.unreadCount > 0 && (
                                    <span style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: '#E0AA3E', color: '#000', fontSize: '0.6rem', fontWeight: '800', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{c.unreadCount}</span>
                                )}
                            </button>
                        );

                        return (
                            <>
                                {active.map(renderConv)}
                                {archived.length > 0 && (
                                    <>
                                        <button onClick={() => setShowArchived(!showArchived)} style={{ width: '100%', padding: '8px 16px', border: 'none', background: 'none', color: 'var(--text-dim)', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer', textAlign: 'left', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 5 }}>
                                            <Archive size={11} /> Archived ({archived.length}) {showArchived ? '▲' : '▼'}
                                        </button>
                                        {showArchived && archived.map(renderConv)}
                                    </>
                                )}
                            </>
                        );
                    })()}
                </div>
            </div>

            {/* ===== Chat View ===== */}
            {activeChat ? (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', backgroundColor: 'var(--bg-primary)' }}>
                    {/* Chat Header */}
                    <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <button onClick={() => setActiveChat(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '4px' }}><ArrowLeft size={18} /></button>
                        <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'linear-gradient(135deg, #E0AA3E, #c4922e)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: '700', fontSize: '0.9rem' }}>{(activeChat.otherName || activeChat.otherUser?.displayName || '?').charAt(0)}</div>
                        <div style={{ flex: 1 }}>
                            <div onClick={() => navigate(`/patients/${activeChat.otherUser?.id}`)} style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }} onMouseEnter={e => e.currentTarget.style.color = '#E0AA3E'} onMouseLeave={e => e.currentTarget.style.color = 'var(--text-primary)'}>
                                {activeChat.otherUser?.userType === 'PHYSICIAN' ? 'Dr. ' : ''}{activeChat.otherName || activeChat.otherUser?.displayName}
                                <ExternalLink size={12} style={{ opacity: 0.5 }} />
                            </div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                {activeChat.otherUser?.userType === 'CLINIC_PATIENT' && <><Smartphone size={10} /> Clinic Patient</>}
                                {activeChat.otherUser?.userType === 'PATIENT' && 'App User'}
                                {activeChat.otherUser?.userType === 'PHYSICIAN' && 'Physician'}
                                {activeChat.otherUser?.userType === 'EXTERNAL' && <><Phone size={10} /> External</>}
                                {/* P2: Last active status */}
                                {activeChat.otherUser?.updatedAt && (() => {
                                    const diff = Date.now() - new Date(activeChat.otherUser.updatedAt).getTime();
                                    if (diff < 5 * 60 * 1000) return <span style={{ marginLeft: 6, color: '#22c55e', display: 'inline-flex', alignItems: 'center', gap: 3 }}>· <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: '#22c55e', display: 'inline-block' }} /> Active now</span>;
                                    if (diff < 60 * 60 * 1000) return <span style={{ marginLeft: 6 }}>· Last seen {Math.floor(diff / 60000)}m ago</span>;
                                    if (diff < 24 * 60 * 60 * 1000) return <span style={{ marginLeft: 6 }}>· Last seen {Math.floor(diff / 3600000)}h ago</span>;
                                    return null;
                                })()}
                                {/* B1: Last visit summary */}
                                {lastVisit && (
                                    <span onClick={() => navigate(`/visits/${lastVisit.id}`)} style={{ cursor: 'pointer', marginLeft: 6, color: '#E0AA3E', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                        · <Clock size={9} /> Last visit: {lastVisit.chiefComplaint} · {new Date(lastVisit.visitDate || lastVisit.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                    </span>
                                )}
                            </div>
                        </div>
                        {/* A3: Urgency + A4: Archive buttons */}
                        {isPhysician && (
                            <div style={{ display: 'flex', gap: 4 }}>
                                <button onClick={() => toggleUrgent(activeChat.conversationKey)} title={urgentKeys.has(activeChat.conversationKey) ? 'Remove urgent' : 'Mark urgent'} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1rem', opacity: urgentKeys.has(activeChat.conversationKey) ? 1 : 0.4 }}>🚨</button>
                                <button onClick={() => toggleArchive(activeChat.conversationKey)} title="Archive" style={{ background: 'none', border: 'none', cursor: 'pointer', color: archivedKeys.has(activeChat.conversationKey) ? '#E0AA3E' : 'var(--text-dim)', padding: 4 }}><Archive size={15} /></button>
                            </div>
                        )}
                    </div>

                    {/* Messages Area */}
                    <div style={{ flex: 1, overflow: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {/* P3: Load earlier messages */}
                        {hasMore && (
                            <button onClick={loadEarlierMessages} disabled={loadingMore} style={{
                                alignSelf: 'center', padding: '6px 16px', borderRadius: 8, border: '1px solid var(--border)',
                                background: 'var(--bg-surface)', color: 'var(--text-muted)', fontSize: '0.72rem', fontWeight: 600,
                                cursor: loadingMore ? 'wait' : 'pointer', marginBottom: 8
                            }}>
                                {loadingMore ? 'Loading...' : `↑ Load earlier messages (${totalCount - messages.length} more)`}
                            </button>
                        )}
                        {messages.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-dim)', fontSize: '0.82rem' }}>
                                Start a conversation...
                            </div>
                        ) : messages.map(m => {
                            const isMine = m.senderUserId === currentUserId;
                            const ch = CHANNEL_CONFIG[m.channel] || CHANNEL_CONFIG.IN_APP;
                            const hasAttachment = m.attachmentUrl;
                            const isImage = m.attachmentType?.startsWith('image/');
                            return (
                                <div key={m.id} style={{ display: 'flex', justifyContent: isMine ? 'flex-end' : 'flex-start' }}>
                                    <div style={{
                                        maxWidth: '70%', padding: '10px 14px', borderRadius: '12px',
                                        backgroundColor: isMine
                                            ? (m.channel === 'WHATSAPP' ? 'rgba(37,211,102,0.08)' : m.channel === 'SMS' ? 'rgba(59,130,246,0.08)' : 'rgba(224,170,62,0.12)')
                                            : 'var(--bg-surface)',
                                        border: isMine
                                            ? `1px solid ${m.channel === 'WHATSAPP' ? 'rgba(37,211,102,0.2)' : m.channel === 'SMS' ? 'rgba(59,130,246,0.2)' : 'rgba(224,170,62,0.2)'}`
                                            : '1px solid var(--border)',
                                        borderBottomRightRadius: isMine ? '4px' : '12px',
                                        borderBottomLeftRadius: isMine ? '12px' : '4px'
                                    }}>
                                        {/* Channel badge on message */}
                                        {m.channel !== 'IN_APP' && (
                                            <div style={{ fontSize: '0.55rem', color: ch.color, fontWeight: 600, marginBottom: '3px' }}>
                                                {ch.icon} {ch.label}
                                            </div>
                                        )}
                                        {/* File attachment card */}
                                        {hasAttachment && (
                                            <div style={{
                                                display: 'flex', alignItems: 'center', gap: '10px',
                                                padding: '10px 12px', borderRadius: '8px',
                                                background: isMine ? 'rgba(224,170,62,0.08)' : 'var(--bg-page)',
                                                border: '1px solid var(--border)',
                                                marginBottom: m.content && !m.content.startsWith('📎') ? '8px' : '0',
                                                cursor: 'pointer'
                                            }} onClick={() => {
                                                // Authenticated download via fetch → blob
                                                const token = localStorage.getItem('token');
                                                const serverBase = (api.defaults.baseURL || '').replace(/\/api\/?$/, '');
                                                const url = `${serverBase}${m.attachmentUrl}`;
                                                fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
                                                    .then(r => r.blob())
                                                    .then(blob => {
                                                        const a = document.createElement('a');
                                                        a.href = URL.createObjectURL(blob);
                                                        a.download = m.attachmentName || 'download';
                                                        document.body.appendChild(a);
                                                        a.click();
                                                        a.remove();
                                                        URL.revokeObjectURL(a.href);
                                                    })
                                                    .catch(() => {
                                                        // Fallback: open in new tab
                                                        window.open(url, '_blank');
                                                    });
                                            }}>
                                                {isImage ? (
                                                    <div style={{
                                                        width: '42px', height: '42px', borderRadius: '8px',
                                                        overflow: 'hidden', flexShrink: 0, background: 'var(--bg-page)'
                                                    }}>
                                                        <img src={`${(api.defaults.baseURL || '').replace(/\/api\/?$/, '')}${m.attachmentUrl}`} alt="" style={{
                                                            width: '100%', height: '100%', objectFit: 'cover'
                                                        }} />
                                                    </div>
                                                ) : (
                                                    <div style={{
                                                        width: '42px', height: '42px', borderRadius: '8px',
                                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                        background: 'rgba(224,170,62,0.1)', flexShrink: 0
                                                    }}>
                                                        <span style={{ fontSize: '1.2rem' }}>{getFileIcon(m.attachmentType)}</span>
                                                    </div>
                                                )}
                                                <div style={{ flex: 1, minWidth: 0 }}>
                                                    <div style={{
                                                        fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)',
                                                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                                                    }}>{m.attachmentName || 'File'}</div>
                                                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                                                        {formatFileSize(m.attachmentSize)}
                                                        {m.attachmentType && ` · ${m.attachmentType.split('/').pop().toUpperCase()}`}
                                                    </div>
                                                </div>
                                                <Download size={16} color="#E0AA3E" style={{ flexShrink: 0 }} />
                                            </div>
                                        )}
                                        {/* Text content — hide if it's just the auto-generated 📎 prefix */}
                                        {m.content && !(hasAttachment && m.content.startsWith('📎')) && (
                                            <div style={{ fontSize: '0.85rem', color: m.deliveryStatus === 'deleted' ? 'var(--text-dim)' : 'var(--text-primary)', lineHeight: '1.4', whiteSpace: 'pre-wrap', fontStyle: m.deliveryStatus === 'deleted' ? 'italic' : 'normal', marginTop: hasAttachment ? '6px' : 0 }}>
                                                {m.content}
                                            </div>
                                        )}
                                        {/* Show content if no attachment */}
                                        {!hasAttachment && (
                                            <div style={{ fontSize: '0.85rem', color: m.deliveryStatus === 'deleted' ? 'var(--text-dim)' : 'var(--text-primary)', lineHeight: '1.4', whiteSpace: 'pre-wrap', fontStyle: m.deliveryStatus === 'deleted' ? 'italic' : 'normal' }}>
                                                {m.content}
                                            </div>
                                        )}
                                        <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', marginTop: '4px', textAlign: isMine ? 'right' : 'left', display: 'flex', alignItems: 'center', gap: '2px', justifyContent: isMine ? 'flex-end' : 'flex-start' }}>
                                            {timeLabel(m.createdAt)}
                                            {isMine && <DeliveryBadge status={m.deliveryStatus} channel={m.channel} />}
                                            {/* P4: Delete button (own messages, within 10 min, not already deleted) */}
                                            {isMine && m.deliveryStatus !== 'deleted' && (Date.now() - new Date(m.createdAt).getTime() < 10 * 60 * 1000) && (
                                                <button onClick={() => handleDeleteMessage(m.id)} title="Delete message" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', padding: '0 2px', marginLeft: 4, fontSize: '0.6rem', opacity: 0.6 }} onMouseEnter={e => e.currentTarget.style.opacity = 1} onMouseLeave={e => e.currentTarget.style.opacity = 0.6}>✕</button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                        <div ref={chatEndRef} />
                    </div>

                    {/* AI Smart Reply Suggestions (Phase 2B) */}
                    {isPhysician && aiSuggestions.length > 0 && (
                        <div style={{ padding: '8px 16px', borderTop: '1px solid var(--border)', display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.65rem', color: '#E0AA3E', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}><Sparkles size={11} /> AI:</span>
                            {aiSuggestions.map((s, i) => (
                                <button key={i} onClick={() => { setInput(s); setAiSuggestions([]); }} style={{
                                    padding: '5px 10px', borderRadius: '8px',
                                    border: '1px solid rgba(224,170,62,0.2)',
                                    background: 'rgba(224,170,62,0.04)',
                                    color: 'var(--text-primary)', fontSize: '0.75rem',
                                    cursor: 'pointer', textAlign: 'left', maxWidth: '250px',
                                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                    transition: 'all 100ms'
                                }}
                                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(224,170,62,0.1)'}
                                    onMouseLeave={e => e.currentTarget.style.background = 'rgba(224,170,62,0.04)'}
                                    title={s}
                                >{s}</button>
                            ))}
                            <button onClick={() => setAiSuggestions([])} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '2px' }}><X size={12} /></button>
                        </div>
                    )}

                    {/* Attachment Preview Strip */}
                    {(attachedFile || attachedDoc) && (
                        <div style={{
                            padding: '8px 16px', borderTop: '1px solid var(--border)',
                            display: 'flex', alignItems: 'center', gap: '10px',
                            background: 'rgba(224,170,62,0.04)'
                        }}>
                            <div style={{
                                width: '36px', height: '36px', borderRadius: '8px',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                background: 'rgba(224,170,62,0.1)', flexShrink: 0
                            }}>
                                <span style={{ fontSize: '1.1rem' }}>{getFileIcon(attachedFile?.type || attachedDoc?.fileType)}</span>
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {attachedFile?.name || attachedDoc?.title || 'File'}
                                </div>
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                                    {attachedFile ? formatFileSize(attachedFile.size) : formatFileSize(attachedDoc?.fileSize)}
                                    {attachedDoc && ' · From Health Vault'}
                                </div>
                            </div>
                            <button onClick={() => { setAttachedFile(null); setAttachedDoc(null); }} style={{
                                background: 'none', border: '1px solid var(--border)', borderRadius: '6px',
                                color: 'var(--text-dim)', cursor: 'pointer', padding: '4px 6px',
                                display: 'flex', alignItems: 'center'
                            }}><X size={14} /></button>
                        </div>
                    )}

                    {/* Input Bar with Channel Selector */}
                    <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '8px', position: 'relative' }}>
                        {/* Channel picker */}
                        <div ref={channelPickerRef} style={{ position: 'relative' }}>
                            <button
                                onClick={() => setShowChannelPicker(!showChannelPicker)}
                                style={{
                                    padding: '8px 10px', borderRadius: '8px',
                                    border: `1px solid ${CHANNEL_CONFIG[selectedChannel]?.color || 'var(--border)'}30`,
                                    background: `${CHANNEL_CONFIG[selectedChannel]?.color || '#E0AA3E'}10`,
                                    color: CHANNEL_CONFIG[selectedChannel]?.color || '#E0AA3E',
                                    cursor: 'pointer', fontSize: '0.75rem', fontWeight: 600,
                                    display: 'flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap'
                                }}
                            >
                                {CHANNEL_CONFIG[selectedChannel]?.icon} {CHANNEL_CONFIG[selectedChannel]?.label}
                                <ChevronDown size={12} />
                            </button>
                            {showChannelPicker && (
                                <div style={{
                                    position: 'absolute', bottom: '100%', left: 0, marginBottom: '6px',
                                    backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)',
                                    borderRadius: '10px', overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.15)',
                                    zIndex: 10, minWidth: '140px'
                                }}>
                                    {Object.entries(CHANNEL_CONFIG).map(([key, cfg]) => {
                                        const isAvailable = key === 'IN_APP' || (key === 'SMS' && channels.sms) || (key === 'WHATSAPP' && channels.whatsapp);
                                        // For clinic patients, disable in-app
                                        const isClinic = activeChat?.otherUser?.userType === 'CLINIC_PATIENT' || activeChat?.otherUser?.userType === 'EXTERNAL';
                                        const disabled = (isClinic && key === 'IN_APP') || !isAvailable;

                                        return (
                                            <button key={key}
                                                onClick={() => { if (!disabled) { setSelectedChannel(key); setShowChannelPicker(false); } }}
                                                style={{
                                                    width: '100%', display: 'flex', alignItems: 'center', gap: '8px',
                                                    padding: '10px 14px', border: 'none', cursor: disabled ? 'default' : 'pointer',
                                                    background: selectedChannel === key ? `${cfg.color}10` : 'transparent',
                                                    color: disabled ? 'var(--text-dim)' : 'var(--text-primary)',
                                                    opacity: disabled ? 0.4 : 1,
                                                    fontSize: '0.82rem', textAlign: 'left',
                                                    borderBottom: '1px solid var(--border)'
                                                }}
                                            >
                                                <span>{cfg.icon}</span>
                                                <span style={{ fontWeight: 500 }}>{cfg.label}</span>
                                                {disabled && <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)', marginLeft: 'auto' }}>
                                                    {isClinic && key === 'IN_APP' ? 'No app' : 'N/A'}
                                                </span>}
                                            </button>
                                        );
                                    })}
                                    {!channels.twilioConfigured && (
                                        <div style={{ padding: '8px 14px', fontSize: '0.65rem', color: 'var(--text-dim)', background: 'rgba(239,68,68,0.04)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            <AlertCircle size={10} /> Twilio not configured
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* 📎 Attachment button */}
                        <div ref={attachMenuRef} style={{ position: 'relative' }}>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.doc,.docx,.txt,.dcm"
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                        if (file.size > 25 * 1024 * 1024) {
                                            toast.error('File size exceeds 25 MB limit');
                                            return;
                                        }
                                        setAttachedFile(file);
                                        setAttachedDoc(null);
                                        setShowAttachMenu(false);
                                    }
                                    e.target.value = '';
                                }}
                                style={{ display: 'none' }}
                            />
                            <button
                                onClick={() => setShowAttachMenu(!showAttachMenu)}
                                title="Attach file"
                                style={{
                                    width: '40px', height: '40px', borderRadius: '10px',
                                    border: '1px solid var(--border)',
                                    backgroundColor: (attachedFile || attachedDoc) ? 'rgba(224,170,62,0.12)' : 'var(--bg-surface)',
                                    color: (attachedFile || attachedDoc) ? '#E0AA3E' : 'var(--text-muted)',
                                    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}
                            >
                                <Paperclip size={18} />
                            </button>
                            {showAttachMenu && (
                                <div style={{
                                    position: 'absolute', bottom: '100%', left: 0, marginBottom: 6,
                                    width: 200, backgroundColor: 'var(--bg-surface)',
                                    border: '1px solid var(--border)', borderRadius: 12,
                                    overflow: 'hidden', boxShadow: '0 8px 24px rgba(0,0,0,0.2)', zIndex: 20
                                }}>
                                    <button onClick={() => { fileInputRef.current?.click(); setShowAttachMenu(false); }} style={{
                                        width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                                        padding: '12px 16px', border: 'none', background: 'none',
                                        color: 'var(--text-primary)', fontSize: '0.85rem', cursor: 'pointer',
                                        textAlign: 'left', borderBottom: '1px solid var(--border)', transition: 'background 100ms'
                                    }} onMouseEnter={e => e.currentTarget.style.background = 'rgba(224,170,62,0.05)'}
                                       onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                                        <FileText size={16} color="#E0AA3E" /> Upload File
                                    </button>
                                    {!isPhysician && (
                                        <button onClick={() => {
                                            setShowAttachMenu(false);
                                            setShowVaultPicker(true);
                                            setVaultLoading(true);
                                            api.get('/health-vault').then(r => setVaultDocs(r.data || [])).catch(() => setVaultDocs([]));
                                            setVaultLoading(false);
                                        }} style={{
                                            width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                                            padding: '12px 16px', border: 'none', background: 'none',
                                            color: 'var(--text-primary)', fontSize: '0.85rem', cursor: 'pointer',
                                            textAlign: 'left', transition: 'background 100ms'
                                        }} onMouseEnter={e => e.currentTarget.style.background = 'rgba(224,170,62,0.05)'}
                                           onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                                            <FolderOpen size={16} color="#3b82f6" /> From Health Vault
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        <input
                            value={input} onChange={e => setInput(e.target.value)} onKeyDown={handleKeyDown}
                            placeholder={attachedFile || attachedDoc ? 'Add a message (optional)...' : `Type a ${CHANNEL_CONFIG[selectedChannel]?.label || ''} message...`}
                            style={{ flex: 1, padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.88rem', outline: 'none' }}
                        />
                        {/* A2: Quick reply templates (physician only) */}
                        {isPhysician && (
                            <div ref={templateRef} style={{ position: 'relative' }}>
                                <button onClick={() => setShowTemplates(!showTemplates)} title="Quick reply templates" style={{ width: '40px', height: '40px', borderRadius: '10px', border: '1px solid var(--border)', backgroundColor: showTemplates ? 'rgba(224,170,62,0.1)' : 'var(--bg-surface)', color: '#E0AA3E', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1rem' }}>⚡</button>
                                {showTemplates && (
                                    <div style={{ position: 'absolute', bottom: '100%', right: 0, marginBottom: 6, width: 300, backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden', boxShadow: '0 8px 24px rgba(0,0,0,0.2)', zIndex: 20 }}>
                                        <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Quick Replies</div>
                                        {PHYSICIAN_TEMPLATES.map((t, i) => (
                                            <button key={i} onClick={() => { setInput(t); setShowTemplates(false); }} style={{ width: '100%', padding: '10px 14px', border: 'none', background: 'none', color: 'var(--text-primary)', fontSize: '0.82rem', textAlign: 'left', cursor: 'pointer', borderBottom: i < PHYSICIAN_TEMPLATES.length - 1 ? '1px solid var(--border)' : 'none', transition: 'background 100ms' }} onMouseEnter={e => e.currentTarget.style.background = 'rgba(224,170,62,0.05)'} onMouseLeave={e => e.currentTarget.style.background = 'none'}>{t}</button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                        {/* Phase 2B: AI Suggest button (physician only) */}
                        {isPhysician && (
                            <button
                                onClick={async () => {
                                    if (!activeChat?.otherUser?.id || loadingSuggestions) return;
                                    setLoadingSuggestions(true);
                                    try {
                                        const res = await api.post('/v1/ai/suggest-reply', { otherUserId: activeChat.otherUser.id });
                                        setAiSuggestions(res.data?.suggestions || []);
                                    } catch { setAiSuggestions([]); }
                                    finally { setLoadingSuggestions(false); }
                                }}
                                disabled={loadingSuggestions}
                                title="AI-powered reply suggestions"
                                style={{
                                    width: '40px', height: '40px', borderRadius: '10px',
                                    border: '1px solid rgba(139,92,246,0.3)',
                                    backgroundColor: loadingSuggestions ? 'rgba(139,92,246,0.15)' : 'rgba(139,92,246,0.06)',
                                    color: '#8b5cf6', cursor: loadingSuggestions ? 'wait' : 'pointer',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}
                            >
                                {loadingSuggestions ? <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <Sparkles size={16} />}
                            </button>
                        )}
                        <button onClick={handleSend} disabled={(!input.trim() && !attachedFile && !attachedDoc) || sending} style={{ width: '40px', height: '40px', borderRadius: '10px', border: 'none', backgroundColor: (input.trim() || attachedFile || attachedDoc) ? (CHANNEL_CONFIG[selectedChannel]?.color || '#E0AA3E') : 'var(--border)', color: (input.trim() || attachedFile || attachedDoc) ? '#fff' : 'var(--text-dim)', cursor: (input.trim() || attachedFile || attachedDoc) ? 'pointer' : 'default', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Send size={18} /></button>
                    </div>
                </div>
            ) : (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-primary)' }}>
                    <div style={{ textAlign: 'center' }}>
                        <MessageSquare size={48} color="var(--text-dim)" style={{ marginBottom: '12px' }} />
                        <div style={{ fontSize: '1rem', fontWeight: '600', color: 'var(--text-primary)' }}>Select a conversation</div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '4px', marginBottom: '16px' }}>Choose from your contacts or start a new one</div>
                        <button onClick={openNewMessage} style={{
                            padding: '10px 24px', borderRadius: '10px', border: 'none',
                            background: '#E0AA3E', color: '#000', fontSize: '0.85rem', fontWeight: '600',
                            cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px'
                        }}>
                            <Plus size={16} /> New Message
                        </button>
                    </div>
                </div>
            )}

            {/* ===== Health Vault Picker Modal ===== */}
            {showVaultPicker && (
                <>
                    <div onClick={() => { setShowVaultPicker(false); setVaultSearch(''); }} style={{
                        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                        backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(2px)', zIndex: 998
                    }} />
                    <div style={{
                        position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
                        width: '500px', maxWidth: '95vw', maxHeight: '600px', backgroundColor: 'var(--bg-surface)',
                        borderRadius: '16px', border: '1px solid var(--border)',
                        boxShadow: '0 16px 48px rgba(0,0,0,0.3)', zIndex: 999,
                        display: 'flex', flexDirection: 'column', overflow: 'hidden'
                    }}>
                        <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '700', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <FolderOpen size={18} color="#3b82f6" /> Select from Health Vault
                            </h3>
                            <button onClick={() => { setShowVaultPicker(false); setVaultSearch(''); }} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '4px' }}>
                                <X size={18} />
                            </button>
                        </div>
                        <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)' }}>
                            <div style={{ position: 'relative' }}>
                                <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
                                <input
                                    value={vaultSearch}
                                    onChange={e => setVaultSearch(e.target.value)}
                                    placeholder="Search documents..."
                                    autoFocus
                                    style={{
                                        width: '100%', padding: '10px 14px 10px 36px', borderRadius: '10px',
                                        border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
                                        color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box'
                                    }}
                                />
                            </div>
                        </div>
                        <div style={{ flex: 1, overflow: 'auto', padding: '8px 0' }}>
                            {vaultLoading ? (
                                <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>Loading documents...</div>
                            ) : (() => {
                                const filtered = vaultDocs.filter(d =>
                                    !vaultSearch || d.title?.toLowerCase().includes(vaultSearch.toLowerCase()) ||
                                    d.description?.toLowerCase().includes(vaultSearch.toLowerCase())
                                );
                                if (filtered.length === 0) return (
                                    <div style={{ textAlign: 'center', padding: '2rem' }}>
                                        <FolderOpen size={32} color="var(--text-dim)" style={{ marginBottom: 8 }} />
                                        <div style={{ fontSize: '0.85rem', color: 'var(--text-dim)' }}>
                                            {vaultDocs.length === 0 ? 'No documents in your Health Vault' : 'No documents match your search'}
                                        </div>
                                    </div>
                                );
                                return filtered.map(doc => (
                                    <button key={doc.id} onClick={() => {
                                        setAttachedDoc(doc);
                                        setAttachedFile(null);
                                        setShowVaultPicker(false);
                                        setVaultSearch('');
                                    }} style={{
                                        width: '100%', display: 'flex', alignItems: 'center', gap: '12px',
                                        padding: '10px 20px', border: 'none', cursor: 'pointer', textAlign: 'left',
                                        backgroundColor: 'transparent', transition: 'background 100ms'
                                    }}
                                        onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(59,130,246,0.04)'}
                                        onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
                                    >
                                        <div style={{
                                            width: '42px', height: '42px', borderRadius: '10px',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            background: 'rgba(59,130,246,0.08)', flexShrink: 0
                                        }}>
                                            <span style={{ fontSize: '1.2rem' }}>{getFileIcon(doc.fileType)}</span>
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                {doc.title}
                                            </div>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '1px', display: 'flex', alignItems: 'center', gap: 6 }}>
                                                <span style={{
                                                    padding: '1px 6px', borderRadius: 4, fontSize: '0.62rem', fontWeight: 700,
                                                    background: 'rgba(59,130,246,0.1)', color: '#3b82f6'
                                                }}>{(doc.category || '').replace(/_/g, ' ')}</span>
                                                {doc.fileSize && <span>{formatFileSize(doc.fileSize)}</span>}
                                                <span>{new Date(doc.createdAt).toLocaleDateString()}</span>
                                            </div>
                                        </div>
                                    </button>
                                ));
                            })()}
                        </div>
                    </div>
                </>
            )}

            {/* ===== New Message Modal ===== */}
            {showNewMessage && (
                <>
                    <div onClick={() => { setShowNewMessage(false); setContactSearch(''); }} style={{
                        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                        backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(2px)', zIndex: 998
                    }} />
                    <div style={{
                        position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
                        width: '440px', maxHeight: '520px', backgroundColor: 'var(--bg-surface)',
                        borderRadius: '16px', border: '1px solid var(--border)',
                        boxShadow: '0 16px 48px rgba(0,0,0,0.3)', zIndex: 999,
                        display: 'flex', flexDirection: 'column', overflow: 'hidden'
                    }}>
                        {/* Header */}
                        <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '700', color: 'var(--text-primary)' }}>New Message</h3>
                            <button onClick={() => { setShowNewMessage(false); setContactSearch(''); }} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '4px' }}>
                                <X size={18} />
                            </button>
                        </div>

                        {/* Search */}
                        <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)' }}>
                            <div style={{ position: 'relative' }}>
                                <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
                                <input
                                    value={contactSearch}
                                    onChange={e => setContactSearch(e.target.value)}
                                    placeholder={isPhysician ? 'Search patients by name...' : 'Search doctors by name...'}
                                    autoFocus
                                    style={{
                                        width: '100%', padding: '10px 14px 10px 36px', borderRadius: '10px',
                                        border: '1px solid var(--border)', backgroundColor: 'var(--bg-input)',
                                        color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box'
                                    }}
                                    onFocus={e => e.target.style.borderColor = '#E0AA3E'}
                                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                                />
                            </div>
                        </div>

                        {/* Contact List */}
                        <div style={{ flex: 1, overflow: 'auto', padding: '8px 0' }}>
                            {loadingContacts ? (
                                <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>{isPhysician ? 'Loading patients...' : 'Loading contacts...'}</div>
                            ) : contacts.filter(c => c.name?.toLowerCase().includes(contactSearch.toLowerCase())).length === 0 ? (
                                <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-dim)', fontSize: '0.85rem' }}>{isPhysician ? 'No patients found' : 'No contacts found'}</div>
                            ) : contacts.filter(c => c.name?.toLowerCase().includes(contactSearch.toLowerCase())).map(c => (
                                <button key={c.id} onClick={() => startConversation(c)} style={{
                                    width: '100%', display: 'flex', alignItems: 'center', gap: '12px',
                                    padding: '10px 20px', border: 'none', cursor: 'pointer', textAlign: 'left',
                                    backgroundColor: 'transparent', transition: 'background 100ms'
                                }}
                                    onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(224,170,62,0.04)'}
                                    onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
                                >
                                    <div style={{
                                        width: '38px', height: '38px', borderRadius: '50%',
                                        background: c.type === 'CLINIC_PATIENT'
                                            ? 'linear-gradient(135deg, rgba(59,130,246,0.15), rgba(59,130,246,0.05))'
                                            : 'linear-gradient(135deg, rgba(224,170,62,0.15), rgba(224,170,62,0.05))',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        fontSize: '0.95rem', fontWeight: '700',
                                        color: c.type === 'CLINIC_PATIENT' ? '#3b82f6' : '#E0AA3E',
                                        flexShrink: 0
                                    }}>{c.name?.charAt(0) || '?'}</div>
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            {c.name}
                                            <span style={{
                                                fontSize: '0.55rem', padding: '1px 6px', borderRadius: 6, fontWeight: 700,
                                                background: c.type === 'CLINIC_PATIENT' ? 'rgba(59,130,246,0.1)' : 'rgba(34,197,94,0.1)',
                                                color: c.type === 'CLINIC_PATIENT' ? '#3b82f6' : '#22c55e'
                                            }}>{c.type === 'CLINIC_PATIENT' ? 'Local' : 'App User'}</span>
                                        </div>
                                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '1px' }}>
                                            {c.phone || c.email || 'No contact info'}
                                            {c.type === 'CLINIC_PATIENT' && ' · SMS/WhatsApp only'}
                                        </div>
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default MessagesPage;

// Inject spin animation
const styleEl = typeof document !== 'undefined' && !document.getElementById('msg-spin-style') && (() => {
    const s = document.createElement('style');
    s.id = 'msg-spin-style';
    s.textContent = '@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }';
    document.head.appendChild(s);
    return s;
})();
