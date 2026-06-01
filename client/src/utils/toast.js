/**
 * toast.js — Lightweight imperative toast notification system.
 *
 * Usage (no context/provider needed):
 *   import toast from '../utils/toast';
 *   toast.success('Settings saved!');
 *   toast.error('Something went wrong.');
 *   toast.info('Loading...');
 *
 * Automatically injects a #toast-container into <body> on first call.
 * Each toast auto-dismisses after 3.5s.
 */

const DURATION = 3500;

const COLORS = {
    success: { bg: 'rgba(34,197,94,0.12)',  border: 'rgba(34,197,94,0.35)',  text: '#22c55e',  dot: '#22c55e' },
    error:   { bg: 'rgba(239,68,68,0.12)',   border: 'rgba(239,68,68,0.35)',  text: '#f87171',  dot: '#ef4444' },
    info:    { bg: 'rgba(59,130,246,0.12)',  border: 'rgba(59,130,246,0.35)', text: '#93c5fd',  dot: '#3b82f6' },
    warning: { bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.35)', text: '#fcd34d',  dot: '#f59e0b' },
};

const ICONS = {
    success: '✓',
    error:   '✕',
    info:    'ℹ',
    warning: '⚠',
};

function getContainer() {
    let container = document.getElementById('tebrazi-toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'tebrazi-toast-container';
        Object.assign(container.style, {
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: '9999',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            pointerEvents: 'none',
        });
        document.body.appendChild(container);

        // Inject keyframe styles once
        const style = document.createElement('style');
        style.textContent = `
            @keyframes _toast_in {
                from { opacity: 0; transform: translateX(24px) scale(0.95); }
                to   { opacity: 1; transform: translateX(0)    scale(1); }
            }
            @keyframes _toast_out {
                from { opacity: 1; transform: translateX(0)    scale(1);    max-height: 80px; margin-bottom: 0; }
                to   { opacity: 0; transform: translateX(24px) scale(0.95); max-height: 0;    margin-bottom: -10px; }
            }
        `;
        document.head.appendChild(style);
    }
    return container;
}

function show(message, type = 'info') {
    const c = COLORS[type] || COLORS.info;
    const container = getContainer();

    const el = document.createElement('div');
    Object.assign(el.style, {
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '12px 16px',
        borderRadius: '10px',
        backgroundColor: c.bg,
        border: `1px solid ${c.border}`,
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        color: c.text,
        fontSize: '0.875rem',
        fontWeight: '600',
        fontFamily: 'inherit',
        minWidth: '240px',
        maxWidth: '360px',
        pointerEvents: 'auto',
        boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
        animation: '_toast_in 0.22s ease forwards',
        overflow: 'hidden',
        cursor: 'pointer',
    });

    // Icon dot
    const icon = document.createElement('span');
    Object.assign(icon.style, {
        width: '22px', height: '22px', borderRadius: '50%',
        backgroundColor: `${c.dot}22`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '0.7rem', flexShrink: '0', color: c.dot, fontWeight: '800',
    });
    icon.textContent = ICONS[type] || 'ℹ';

    // Message text
    const text = document.createElement('span');
    text.style.flex = '1';
    text.style.lineHeight = '1.4';
    text.textContent = message;

    el.appendChild(icon);
    el.appendChild(text);

    const dismiss = () => {
        el.style.animation = '_toast_out 0.22s ease forwards';
        setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 240);
    };

    el.addEventListener('click', dismiss);
    container.appendChild(el);
    setTimeout(dismiss, DURATION);
}

const toast = {
    success: (msg) => show(msg, 'success'),
    error:   (msg) => show(msg, 'error'),
    info:    (msg) => show(msg, 'info'),
    warning: (msg) => show(msg, 'warning'),
};

export default toast;
