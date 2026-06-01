import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Stethoscope, Shield, MapPin, ArrowRight, UserPlus, LogIn } from 'lucide-react';

/**
 * QRConnectPage — Landing page after scanning a physician's QR code.
 * Route: /connect/:physicianId
 * 
 * - Shows physician info (name, specialty, clinic)
 * - If logged in: "Connect" button → auto-connects
 * - If not logged in: redirect to signup/login with physician param
 */
const QRConnectPage = () => {
    const { physicianId } = useParams();
    const navigate = useNavigate();
    const [physician, setPhysician] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [connecting, setConnecting] = useState(false);
    const [connected, setConnected] = useState(false);

    const token = localStorage.getItem('token');
    const isLoggedIn = !!token;

    useEffect(() => {
        const fetchPhysician = async () => {
            try {
                const res = await fetch(`/api/connections/qr-info/${physicianId}`);
                if (!res.ok) throw new Error('Physician not found');
                setPhysician(await res.json());
            } catch (err) {
                setError(err.message || 'Could not load physician info');
            } finally {
                setLoading(false);
            }
        };
        fetchPhysician();
    }, [physicianId]);

    const handleConnect = async () => {
        setConnecting(true);
        try {
            const res = await fetch('/api/connections/request', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ targetUserId: physicianId })
            });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || 'Connection failed');
            }
            setConnected(true);
            setTimeout(() => navigate('/connections'), 2000);
        } catch (err) {
            setError(err.message);
        } finally {
            setConnecting(false);
        }
    };

    if (loading) {
        return (
            <div style={styles.container}>
                <div style={styles.card}>
                    <div style={styles.spinner} />
                    <p style={{ color: 'var(--text-muted, #aaa)', marginTop: '16px' }}>Loading physician info...</p>
                </div>
            </div>
        );
    }

    if (error && !physician) {
        return (
            <div style={styles.container}>
                <div style={styles.card}>
                    <div style={{ fontSize: '3rem', marginBottom: '16px' }}>😔</div>
                    <h2 style={{ color: 'var(--text-primary, #fff)', margin: '0 0 8px' }}>Physician Not Found</h2>
                    <p style={{ color: 'var(--text-muted, #aaa)', margin: '0 0 20px' }}>{error}</p>
                    <Link to="/login" style={styles.button}>Go to Login</Link>
                </div>
            </div>
        );
    }

    return (
        <div style={styles.container}>
            <div style={styles.card}>
                {/* Tebrazi Branding */}
                <div style={{ textAlign: 'center', marginBottom: '24px' }}>
                    <div style={{
                        width: '48px', height: '48px', margin: '0 auto 12px',
                        background: 'linear-gradient(135deg, #E0AA3E, #F5C451)', borderRadius: '10px',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '20px', fontWeight: '700', color: '#000'
                    }}>★</div>
                    <div style={{ fontSize: '0.7rem', fontWeight: '600', color: '#E0AA3E', letterSpacing: '1.5px', textTransform: 'uppercase' }}>Tebrazi</div>
                </div>

                {/* Physician Info */}
                <div style={{
                    padding: '20px', borderRadius: '12px', textAlign: 'center',
                    background: 'rgba(224,170,62,0.04)', border: '1px solid rgba(224,170,62,0.2)',
                    marginBottom: '24px'
                }}>
                    {/* Avatar */}
                    <div style={{
                        width: '72px', height: '72px', borderRadius: '50%',
                        background: 'linear-gradient(135deg, rgba(224,170,62,0.15), rgba(224,170,62,0.05))',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        margin: '0 auto 14px', border: '2px solid rgba(224,170,62,0.25)'
                    }}>
                        {physician.profilePicture
                            ? <img src={physician.profilePicture} alt="" style={{ width: '64px', height: '64px', borderRadius: '50%', objectFit: 'cover' }} />
                            : <Stethoscope size={28} color="#E0AA3E" />
                        }
                    </div>

                    <h2 style={{ margin: '0 0 6px', fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary, #fff)' }}>
                        Dr. {physician.name}
                    </h2>

                    {physician.verified && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#22c55e', fontSize: '0.75rem', fontWeight: '600', marginBottom: '8px' }}>
                            <Shield size={12} /> Verified Physician
                        </div>
                    )}

                    <div style={{ color: '#E0AA3E', fontSize: '0.88rem', fontWeight: '600', marginBottom: '6px' }}>
                        {physician.specialty}
                    </div>

                    {physician.clinic && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', color: 'var(--text-muted, #aaa)', fontSize: '0.8rem' }}>
                            <MapPin size={13} />
                            {physician.clinic.name}{physician.clinic.city ? `, ${physician.clinic.city}` : ''}
                        </div>
                    )}
                </div>

                {/* Action */}
                {connected ? (
                    <div style={{
                        textAlign: 'center', padding: '20px', borderRadius: '10px',
                        background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.25)'
                    }}>
                        <div style={{ fontSize: '2.5rem', marginBottom: '10px' }}>✅</div>
                        <div style={{ fontSize: '1rem', fontWeight: '700', color: '#22c55e' }}>Connection Sent!</div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted, #aaa)', marginTop: '6px' }}>Redirecting to your connections...</div>
                    </div>
                ) : isLoggedIn ? (
                    <button onClick={handleConnect} disabled={connecting} style={{
                        ...styles.button,
                        opacity: connecting ? 0.7 : 1,
                        cursor: connecting ? 'wait' : 'pointer'
                    }}>
                        {connecting ? 'Connecting...' : (
                            <><UserPlus size={18} /> Connect with Dr. {physician.name}</>
                        )}
                    </button>
                ) : (
                    <div>
                        <p style={{ textAlign: 'center', color: 'var(--text-muted, #aaa)', fontSize: '0.85rem', marginBottom: '14px' }}>
                            Create an account or sign in to connect
                        </p>
                        <div style={{ display: 'flex', gap: '10px' }}>
                            <Link to={`/signup?physician=${physicianId}`} style={{ ...styles.button, flex: 1, textDecoration: 'none' }}>
                                <UserPlus size={16} /> Sign Up
                            </Link>
                            <Link to={`/login?redirect=/connect/${physicianId}`} style={{
                                ...styles.button, flex: 1, textDecoration: 'none',
                                background: 'transparent', border: '1px solid #E0AA3E', color: '#E0AA3E'
                            }}>
                                <LogIn size={16} /> Log In
                            </Link>
                        </div>
                    </div>
                )}

                {error && !connected && (
                    <div style={{
                        marginTop: '14px', padding: '10px 14px', borderRadius: '8px',
                        background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)',
                        color: '#fca5a5', fontSize: '0.85rem', textAlign: 'center'
                    }}>
                        {error}
                    </div>
                )}
            </div>
        </div>
    );
};

const styles = {
    container: {
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg-page, #0F0F0F)',
        padding: '24px'
    },
    card: {
        width: '100%',
        maxWidth: '400px',
        backgroundColor: 'var(--bg-surface, #1a1a1a)',
        borderRadius: '14px',
        border: '1px solid var(--border, #333)',
        padding: '32px 28px',
        boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)'
    },
    button: {
        width: '100%',
        padding: '14px 24px',
        borderRadius: '10px',
        border: 'none',
        background: 'linear-gradient(135deg, #E0AA3E, #F5C451)',
        color: '#000',
        fontSize: '0.95rem',
        fontWeight: '700',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
        boxSizing: 'border-box'
    },
    spinner: {
        width: '32px',
        height: '32px',
        border: '3px solid rgba(224,170,62,0.2)',
        borderTopColor: '#E0AA3E',
        borderRadius: '50%',
        animation: 'spin 1s linear infinite',
        margin: '0 auto'
    }
};

export default QRConnectPage;
