import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './i18n'; // Initialize i18n
import './index.css';
import App from './App';
import { UserContextProvider } from './contexts/UserContextProvider';

// Global Error Boundary to catch React crashes
class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null, errorInfo: null };
    }
    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }
    componentDidCatch(error, errorInfo) {
        this.setState({ errorInfo });
        console.error('[ErrorBoundary]', error, errorInfo);

        // Auto-reload on stale deployment chunk errors (once only)
        if (this.isChunkError(error)) {
            const reloadKey = 'tebrazi_chunk_reload';
            const lastReload = sessionStorage.getItem(reloadKey);
            const now = Date.now();
            // Only auto-reload once per 30 seconds to prevent infinite loops
            if (!lastReload || (now - parseInt(lastReload)) > 30000) {
                sessionStorage.setItem(reloadKey, now.toString());
                this.hardReload();
                return;
            }
        }
    }
    isChunkError(error) {
        const msg = error?.message || '';
        return msg.includes('Failed to fetch dynamically imported module')
            || msg.includes('Loading chunk')
            || msg.includes('Loading CSS chunk')
            || msg.includes('Unable to preload CSS')
            || msg.includes('error loading dynamically imported module')
            || (msg.includes('Cannot access') && msg.includes('before initialization'));
    }
    async hardReload() {
        // Clear all caches and unregister service workers before reloading
        try {
            if ('caches' in window) {
                const keys = await caches.keys();
                await Promise.all(keys.map(k => caches.delete(k)));
            }
            if ('serviceWorker' in navigator) {
                const registrations = await navigator.serviceWorker.getRegistrations();
                await Promise.all(registrations.map(r => r.unregister()));
            }
        } catch (e) { console.error('Cache clear failed:', e); }
        window.location.reload();
    }
    render() {
        if (this.state.hasError) {
            const isChunk = this.isChunkError(this.state.error);
            return (
                <div style={{ padding: '2rem', color: '#fca5a5', background: '#0F0F0F', minHeight: '100vh', fontFamily: 'monospace' }}>
                    <h2 style={{ color: '#E0AA3E' }}>⚠️ Application Error</h2>
                    {isChunk ? (
                        <p style={{ color: '#fbbf24', fontSize: '0.95rem' }}>
                            A new version of Tebrazi was deployed. Please reload to get the latest version.
                        </p>
                    ) : (
                        <pre style={{ whiteSpace: 'pre-wrap', fontSize: '0.85rem', color: '#ff6b6b', marginBottom: '1rem' }}>
                            {this.state.error?.toString()}
                        </pre>
                    )}
                    <details style={{ color: '#888' }}>
                        <summary>Component Stack</summary>
                        <pre style={{ whiteSpace: 'pre-wrap', fontSize: '0.75rem' }}>
                            {this.state.errorInfo?.componentStack}
                        </pre>
                    </details>
                    <button onClick={() => { this.setState({ hasError: false }); this.hardReload(); }}
                        style={{ marginTop: '1rem', padding: '10px 20px', borderRadius: 8, border: 'none', background: '#E0AA3E', color: '#000', fontWeight: 700, cursor: 'pointer' }}>
                        Reload App
                    </button>
                </div>
            );
        }
        return this.props.children;
    }
}

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <ErrorBoundary>
            <BrowserRouter>
                <UserContextProvider>
                    <App />
                </UserContextProvider>
            </BrowserRouter>
        </ErrorBoundary>
    </React.StrictMode>
);
