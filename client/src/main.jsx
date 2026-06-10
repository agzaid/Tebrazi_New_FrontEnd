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
        const isChunkError = error?.message?.includes('Failed to fetch dynamically imported module')
            || error?.message?.includes('Loading chunk')
            || error?.message?.includes('Loading CSS chunk');
        if (isChunkError) {
            const reloadKey = 'tebrazi_chunk_reload';
            const lastReload = sessionStorage.getItem(reloadKey);
            const now = Date.now();
            // Only auto-reload once per 30 seconds to prevent infinite loops
            if (!lastReload || (now - parseInt(lastReload)) > 30000) {
                sessionStorage.setItem(reloadKey, now.toString());
                window.location.reload();
                return;
            }
        }
    }
    render() {
        if (this.state.hasError) {
            const isChunkError = this.state.error?.message?.includes('Failed to fetch dynamically imported module');
            return (
                <div style={{ padding: '2rem', color: '#fca5a5', background: '#0F0F0F', minHeight: '100vh', fontFamily: 'monospace' }}>
                    <h2 style={{ color: '#E0AA3E' }}>⚠️ Application Error</h2>
                    {isChunkError ? (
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
                    <button onClick={() => { this.setState({ hasError: false }); window.location.reload(); }}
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
