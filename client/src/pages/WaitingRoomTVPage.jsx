import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';

const WaitingRoomTVPage = () => {
    const { clinicId } = useParams();
    const [data, setData] = useState(null);
    const [clock, setClock] = useState(new Date());
    const [error, setError] = useState('');

    const fetchQueue = useCallback(async () => {
        try {
            const res = await fetch(`/api/waiting-room/${clinicId}/tv`);
            if (!res.ok) throw new Error('Failed');
            const json = await res.json();
            setData(json);
            setError('');
        } catch {
            setError('Unable to load queue');
        }
    }, [clinicId]);

    // Auto-refresh queue every 10 seconds
    useEffect(() => {
        fetchQueue();
        const interval = setInterval(fetchQueue, 10000);
        return () => clearInterval(interval);
    }, [fetchQueue]);

    // Clock tick every second
    useEffect(() => {
        const t = setInterval(() => setClock(new Date()), 1000);
        return () => clearInterval(t);
    }, []);

    const formatTime = (d) => d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    const formatDate = (d) => d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

    if (error && !data) {
        return (
            <div style={styles.errorScreen}>
                <div style={{ fontSize: '2rem', marginBottom: 16 }}>⚠️</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 600 }}>{error}</div>
                <div style={{ fontSize: '1rem', color: '#94a3b8', marginTop: 8 }}>Retrying automatically...</div>
            </div>
        );
    }

    if (!data) {
        return (
            <div style={styles.errorScreen}>
                <div style={styles.pulsingDot} />
                <div style={{ fontSize: '1.4rem', fontWeight: 600, marginTop: 20 }}>Loading...</div>
            </div>
        );
    }

    const { clinicName, specialty, physicianName, queue, currentlyBeingSeen, stats } = data;
    const waitingQueue = queue.filter(q => q.status === 'WAITING');

    return (
        <div style={styles.container}>
            {/* Header */}
            <div style={styles.header}>
                <div style={styles.headerLeft}>
                    <div style={styles.clinicLogo}>
                        <span style={{ fontSize: '1.8rem' }}>🏥</span>
                    </div>
                    <div>
                        <div style={styles.clinicName}>{clinicName}</div>
                        <div style={styles.clinicSub}>
                            {specialty && <span>{specialty}</span>}
                            {specialty && physicianName && <span style={{ margin: '0 8px', opacity: 0.4 }}>·</span>}
                            <span>Dr. {physicianName}</span>
                        </div>
                    </div>
                </div>
                <div style={styles.headerRight}>
                    <div style={styles.clock}>{formatTime(clock)}</div>
                    <div style={styles.date}>{formatDate(clock)}</div>
                </div>
            </div>

            {/* Main Content */}
            <div style={styles.mainGrid}>
                {/* Currently Being Seen — Hero */}
                <div style={styles.heroCard}>
                    <div style={styles.heroLabel}>
                        <div style={styles.pulseDot} />
                        NOW SEEING
                    </div>
                    {currentlyBeingSeen ? (
                        <div style={styles.heroContent}>
                            <div style={styles.heroNumber}>{currentlyBeingSeen.queueNumber}</div>
                            <div style={styles.heroName}>{currentlyBeingSeen.patientName}</div>
                            {currentlyBeingSeen.subprofileName && (
                                <div style={styles.heroSub}>for {currentlyBeingSeen.subprofileName}</div>
                            )}
                        </div>
                    ) : (
                        <div style={styles.heroContent}>
                            <div style={{ fontSize: '2rem', opacity: 0.3 }}>—</div>
                            <div style={{ fontSize: '1.2rem', color: '#64748b', marginTop: 8 }}>No patient currently</div>
                        </div>
                    )}
                </div>

                {/* Queue List */}
                <div style={styles.queueSection}>
                    <div style={styles.queueHeader}>
                        <span>WAITING</span>
                        <span style={styles.queueCount}>{stats.waiting}</span>
                    </div>

                    {waitingQueue.length === 0 ? (
                        <div style={styles.emptyQueue}>
                            <div style={{ fontSize: '2.5rem', marginBottom: 12 }}>✅</div>
                            <div style={{ fontSize: '1.3rem', fontWeight: 600, color: '#22c55e' }}>No patients waiting</div>
                        </div>
                    ) : (
                        <div style={styles.queueList}>
                            {waitingQueue.map((entry, i) => (
                                <div
                                    key={entry.id}
                                    style={{
                                        ...styles.queueRow,
                                        background: i === 0
                                            ? 'linear-gradient(135deg, rgba(224,170,62,0.08), rgba(224,170,62,0.02))'
                                            : 'rgba(255,255,255,0.02)',
                                        borderLeft: i === 0 ? '4px solid #E0AA3E' : '4px solid transparent',
                                        animation: i === 0 ? 'glowPulse 2s ease-in-out infinite' : 'none'
                                    }}
                                >
                                    <div style={{
                                        ...styles.queueNum,
                                        background: i === 0
                                            ? 'linear-gradient(135deg, #E0AA3E, #c4922e)'
                                            : 'rgba(100,116,139,0.15)',
                                        color: i === 0 ? '#000' : '#94a3b8'
                                    }}>
                                        {entry.queueNumber}
                                    </div>
                                    <div style={styles.queueInfo}>
                                        <div style={{
                                            ...styles.queueName,
                                            color: i === 0 ? '#E0AA3E' : '#e2e8f0'
                                        }}>
                                            {entry.patientName}
                                        </div>
                                        {entry.subprofileName && (
                                            <div style={styles.queueSubprofile}>→ for {entry.subprofileName}</div>
                                        )}
                                    </div>
                                    {i === 0 && (
                                        <div style={styles.nextBadge}>NEXT</div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Footer Stats */}
            <div style={styles.footer}>
                <div style={styles.statPill}>
                    <span style={{ color: '#22c55e', fontWeight: 700 }}>●</span>
                    <span>{stats.beingSeen} being seen</span>
                </div>
                <div style={styles.statPill}>
                    <span style={{ color: '#E0AA3E', fontWeight: 700 }}>●</span>
                    <span>{stats.waiting} waiting</span>
                </div>
                <div style={styles.statPill}>
                    <span style={{ color: '#64748b', fontWeight: 700 }}>●</span>
                    <span>{stats.completed} completed</span>
                </div>
                <div style={{ flex: 1 }} />
                <div style={{ fontSize: '0.85rem', color: '#475569' }}>
                    Powered by <span style={{ color: '#E0AA3E', fontWeight: 700 }}>Tebrazi</span>
                </div>
            </div>

            {/* Animations */}
            <style>{`
                @keyframes glowPulse {
                    0%, 100% { box-shadow: 0 0 0 0 rgba(224,170,62,0); }
                    50% { box-shadow: 0 0 20px 2px rgba(224,170,62,0.1); }
                }
                @keyframes pulse {
                    0%, 100% { opacity: 1; }
                    50% { opacity: 0.4; }
                }
                @keyframes dotPulse {
                    0%, 100% { transform: scale(1); opacity: 1; }
                    50% { transform: scale(1.5); opacity: 0.5; }
                }
            `}</style>
        </div>
    );
};

const styles = {
    container: {
        minHeight: '100vh',
        background: 'linear-gradient(180deg, #0a0e17 0%, #111827 100%)',
        color: '#e2e8f0',
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
        display: 'flex',
        flexDirection: 'column',
        padding: '2rem 3rem',
        boxSizing: 'border-box',
        overflow: 'hidden'
    },
    errorScreen: {
        minHeight: '100vh',
        background: '#0a0e17',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#e2e8f0',
        fontFamily: "'Inter', sans-serif"
    },
    pulsingDot: {
        width: 20,
        height: 20,
        borderRadius: '50%',
        background: '#E0AA3E',
        animation: 'dotPulse 1.5s ease-in-out infinite'
    },

    // Header
    header: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '2rem',
        paddingBottom: '1.5rem',
        borderBottom: '1px solid rgba(255,255,255,0.06)'
    },
    headerLeft: {
        display: 'flex',
        alignItems: 'center',
        gap: '1rem'
    },
    clinicLogo: {
        width: 56,
        height: 56,
        borderRadius: 14,
        background: 'linear-gradient(135deg, rgba(224,170,62,0.15), rgba(224,170,62,0.05))',
        border: '1px solid rgba(224,170,62,0.2)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
    },
    clinicName: {
        fontSize: '1.6rem',
        fontWeight: 700,
        color: '#f1f5f9',
        letterSpacing: '-0.02em'
    },
    clinicSub: {
        fontSize: '0.95rem',
        color: '#94a3b8',
        marginTop: 2
    },
    headerRight: {
        textAlign: 'right'
    },
    clock: {
        fontSize: '2.2rem',
        fontWeight: 700,
        color: '#f1f5f9',
        letterSpacing: '-0.02em',
        fontVariantNumeric: 'tabular-nums'
    },
    date: {
        fontSize: '0.9rem',
        color: '#64748b',
        marginTop: 2
    },

    // Main grid
    mainGrid: {
        display: 'grid',
        gridTemplateColumns: '1fr 1.5fr',
        gap: '2rem',
        flex: 1,
        minHeight: 0
    },

    // Hero — currently being seen
    heroCard: {
        background: 'linear-gradient(135deg, rgba(34,197,94,0.06), rgba(34,197,94,0.01))',
        border: '1px solid rgba(34,197,94,0.15)',
        borderRadius: 20,
        padding: '2rem',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center'
    },
    heroLabel: {
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        fontSize: '0.85rem',
        fontWeight: 700,
        color: '#22c55e',
        letterSpacing: '0.15em',
        marginBottom: '1.5rem'
    },
    pulseDot: {
        width: 10,
        height: 10,
        borderRadius: '50%',
        background: '#22c55e',
        animation: 'pulse 1.5s ease-in-out infinite'
    },
    heroContent: {
        textAlign: 'center'
    },
    heroNumber: {
        fontSize: '7rem',
        fontWeight: 800,
        color: '#22c55e',
        lineHeight: 1,
        letterSpacing: '-0.04em',
        textShadow: '0 0 60px rgba(34,197,94,0.3)'
    },
    heroName: {
        fontSize: '1.6rem',
        fontWeight: 600,
        color: '#f1f5f9',
        marginTop: '0.5rem'
    },
    heroSub: {
        fontSize: '1rem',
        color: '#94a3b8',
        marginTop: 4
    },

    // Queue section
    queueSection: {
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0
    },
    queueHeader: {
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        fontSize: '0.85rem',
        fontWeight: 700,
        color: '#94a3b8',
        letterSpacing: '0.15em',
        marginBottom: '1rem'
    },
    queueCount: {
        background: 'rgba(224,170,62,0.12)',
        color: '#E0AA3E',
        padding: '2px 10px',
        borderRadius: 20,
        fontSize: '0.8rem',
        fontWeight: 700
    },
    queueList: {
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        overflowY: 'auto',
        flex: 1,
        paddingRight: 8
    },
    queueRow: {
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '14px 18px',
        borderRadius: 14,
        border: '1px solid rgba(255,255,255,0.05)',
        transition: 'all 300ms'
    },
    queueNum: {
        width: 48,
        height: 48,
        borderRadius: 12,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '1.3rem',
        fontWeight: 800,
        flexShrink: 0
    },
    queueInfo: {
        flex: 1,
        minWidth: 0
    },
    queueName: {
        fontSize: '1.15rem',
        fontWeight: 600,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap'
    },
    queueSubprofile: {
        fontSize: '0.82rem',
        color: '#a78bfa',
        marginTop: 2
    },
    nextBadge: {
        padding: '4px 14px',
        borderRadius: 20,
        background: 'rgba(224,170,62,0.15)',
        border: '1px solid rgba(224,170,62,0.3)',
        color: '#E0AA3E',
        fontSize: '0.72rem',
        fontWeight: 800,
        letterSpacing: '0.1em',
        flexShrink: 0,
        animation: 'pulse 2s ease-in-out infinite'
    },
    emptyQueue: {
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 16,
        border: '1px dashed rgba(255,255,255,0.08)',
        padding: '3rem'
    },

    // Footer
    footer: {
        display: 'flex',
        alignItems: 'center',
        gap: 20,
        paddingTop: '1.5rem',
        marginTop: '1.5rem',
        borderTop: '1px solid rgba(255,255,255,0.06)'
    },
    statPill: {
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        fontSize: '0.9rem',
        color: '#94a3b8',
        padding: '6px 14px',
        borderRadius: 20,
        background: 'rgba(255,255,255,0.03)',
        border: '1px solid rgba(255,255,255,0.05)'
    }
};

export default WaitingRoomTVPage;
