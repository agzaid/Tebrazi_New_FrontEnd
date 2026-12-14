import React from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

/**
 * ConfirmModal — replaces window.confirm() across the platform.
 *
 * Props:
 *   isOpen       {boolean}   Show/hide the modal
 *   title        {string}    Modal heading
 *   message      {string}    Body text / description
 *   confirmLabel {string}    Text on the confirm button  (default: "Confirm")
 *   cancelLabel  {string}    Text on the cancel button   (default: "Cancel")
 *   confirmColor {string}    CSS background color         (default: "#ef4444")
 *   icon         {ReactNode} Optional icon override
 *   onConfirm    {function}  Called when confirm is clicked
 *   onCancel     {function}  Called when cancel / backdrop is clicked
 */
const ConfirmModal = ({
    isOpen,
    title = 'Are you sure?',
    message = 'This action cannot be undone.',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    confirmColor = '#ef4444',
    icon,
    onConfirm,
    onCancel,
}) => {
    if (!isOpen) return null;

    const defaultIcon = (
        <div style={{
            width: 48, height: 48, borderRadius: '50%',
            backgroundColor: `${confirmColor}18`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            flexShrink: 0,
        }}>
            <AlertTriangle size={22} color={confirmColor} />
        </div>
    );

    return (
        <div
            onClick={onCancel}
            style={{
                position: 'fixed', inset: 0, zIndex: 2000,
                backgroundColor: 'rgba(0,0,0,0.6)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                padding: '1rem',
                backdropFilter: 'blur(2px)',
            }}
        >
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '100%', maxWidth: 420,
                    backgroundColor: 'var(--bg-surface)',
                    borderRadius: 16,
                    border: '1px solid var(--border)',
                    padding: '28px 24px',
                    boxShadow: '0 24px 64px rgba(0,0,0,0.45)',
                    animation: 'confirmSlideIn 0.18s ease',
                }}
            >
                <style>{`
                    @keyframes confirmSlideIn {
                        from { opacity: 0; transform: scale(0.95) translateY(8px); }
                        to   { opacity: 1; transform: scale(1)    translateY(0); }
                    }
                `}</style>

                {/* Close button */}
                <button
                    onClick={onCancel}
                    style={{
                        position: 'absolute', top: 16, right: 16,
                        background: 'none', border: 'none',
                        color: 'var(--text-dim)', cursor: 'pointer',
                        borderRadius: 6, padding: 4,
                    }}
                >
                    <X size={18} />
                </button>

                {/* Icon + Title */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
                    {icon || defaultIcon}
                    <h3 style={{
                        margin: 0, fontSize: '1.05rem', fontWeight: 700,
                        color: 'var(--text-primary)', lineHeight: 1.3,
                    }}>
                        {title}
                    </h3>
                </div>

                {/* Message */}
                <p style={{
                    margin: '0 0 24px', fontSize: '0.875rem',
                    color: 'var(--text-muted)', lineHeight: 1.6,
                }}>
                    {message}
                </p>

                {/* Actions */}
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                    <button
                        onClick={onCancel}
                        style={{
                            padding: '10px 20px', borderRadius: 9,
                            border: '1px solid var(--border)',
                            background: 'none', color: 'var(--text-primary)',
                            fontWeight: 600, fontSize: '0.875rem', cursor: 'pointer',
                        }}
                    >
                        {cancelLabel}
                    </button>
                    <button
                        onClick={onConfirm}
                        style={{
                            padding: '10px 22px', borderRadius: 9,
                            border: 'none', backgroundColor: confirmColor,
                            color: '#fff', fontWeight: 700,
                            fontSize: '0.875rem', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', gap: 6,
                        }}
                    >
                        <Trash2 size={14} />
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ConfirmModal;
