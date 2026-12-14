import React from 'react';
import { Camera, FileText, Pencil, X } from 'lucide-react';
import { isImageAttachment } from '../medicationAttachments';

const TEAL = '#0f9d8a';
const TEAL_BG = 'rgba(15,157,138,0.12)';

const extensionOf = (fileName) => {
    const match = /\.([a-z0-9]+)$/i.exec(fileName || '');
    return match ? match[1].toUpperCase() : 'FILE';
};

/**
 * One medication's attachment: the picture itself, or a document badge with its extension.
 *
 * Clicking an attached file OPENs it; the pencil replaces it and the X removes it. With nothing
 * attached, the tile is the add button. `url` is an object URL from the authenticated blob
 * route — a plain <img src> cannot carry the bearer token.
 */
const MedicationAttachmentTile = ({
    attachment, url, size = 40, busy, title, onPick, onOpen, onRemove,
}) => {
    const overlay = Math.max(14, Math.round(size * 0.38));
    const action = attachment ? onOpen : onPick;

    return (
        <div style={{ position: 'relative', flexShrink: 0, width: size, height: size }}>
            <button type="button" onClick={() => action?.()} title={title} aria-label={title} style={{
                width: size, height: size, padding: 0, borderRadius: Math.round(size / 3.5),
                border: attachment ? '1px solid var(--border)' : `1.5px dashed ${TEAL}`,
                backgroundColor: attachment ? 'var(--bg-input)' : TEAL_BG,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: action ? 'pointer' : 'default', overflow: 'hidden',
                opacity: busy ? 0.45 : 1,
            }}>
                {attachment && isImageAttachment(attachment) && url
                    ? <img src={url} alt={attachment.fileName || ''}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : attachment
                        ? <span style={{
                            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1,
                            color: TEAL, lineHeight: 1,
                        }}>
                            <FileText size={Math.round(size * 0.36)} />
                            <span style={{
                                fontSize: Math.max(8, Math.round(size * 0.18)),
                                fontWeight: 800, letterSpacing: '0.03em',
                            }}>{extensionOf(attachment.fileName)}</span>
                        </span>
                        : <Camera size={Math.round(size * 0.42)} color={TEAL} />}
            </button>

            {attachment && onPick && (
                <button type="button" onClick={(e) => { e.stopPropagation(); onPick(); }}
                    title="Replace photo or file" aria-label="Replace photo or file" style={{
                        position: 'absolute', bottom: -4, right: -4, width: overlay, height: overlay,
                        padding: 0, borderRadius: '50%', border: '1px solid var(--border)',
                        cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        backgroundColor: 'var(--bg-surface)', color: TEAL,
                        boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
                    }}><Pencil size={Math.round(overlay * 0.55)} /></button>
            )}

            {attachment && onRemove && (
                <button type="button" onClick={(e) => { e.stopPropagation(); onRemove(); }}
                    title="Remove photo or file" aria-label="Remove photo or file" style={{
                        position: 'absolute', top: -4, right: -4, width: overlay, height: overlay,
                        padding: 0, borderRadius: '50%', border: '1px solid var(--border)',
                        cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        backgroundColor: 'var(--bg-surface)', color: 'var(--text-muted)',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
                    }}><X size={Math.round(overlay * 0.6)} /></button>
            )}
        </div>
    );
};

export default MedicationAttachmentTile;
