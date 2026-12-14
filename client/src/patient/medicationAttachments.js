import { useCallback, useEffect, useMemo, useState } from 'react';
import patientApi from './patientApi';
import { compressImage } from '../utils/compressImage';

/** What the browser's file picker offers: the server's whole attachment allowlist. */
export const ATTACHMENT_ACCEPT =
    'image/jpeg,image/png,image/webp,image/gif,application/pdf,.doc,.docx,.txt';

/** A medication is keyed exactly the way the Pill Organiser groups its box: person + drug. */
export const attachmentKey = (drugName, subprofileId) =>
    `${subprofileId || ''}|${String(drugName || '').trim().toLowerCase()}`;

export const isImageAttachment = (attachment) =>
    !!attachment && (attachment.mimeType || '').startsWith('image/');

/** Object URL for a locally picked File, revoked when the file changes. */
export function useObjectUrl(file) {
    const [url, setUrl] = useState(null);

    useEffect(() => {
        if (!file) {
            setUrl(null);
            return undefined;
        }
        const next = window.URL.createObjectURL(file);
        setUrl(next);
        return () => window.URL.revokeObjectURL(next);
    }, [file]);

    return url;
}

/**
 * The patient's medication photos and files — one attachment per (person, drug).
 *
 * Both the Prescriptions page and the Pill Organiser read the same rows and the same
 * authenticated blob route, so a file attached in one place shows up in the other. Images are
 * re-encoded to WebP before upload; documents (PDF/DOC/DOCX/TXT) are sent untouched.
 */
export function useMedicationAttachments() {
    const [attachments, setAttachments] = useState([]);
    const [urls, setUrls] = useState({});
    const [busy, setBusy] = useState(null);
    // A replace keeps the row id, so the id list alone cannot tell the blob effect that the
    // bytes behind that id changed. Bumped after every upload.
    const [revision, setRevision] = useState(0);

    const reload = useCallback(async () => {
        const res = await patientApi.get('/pill-organizer/photos');
        const rows = res.data || [];
        setAttachments(rows);
        return rows;
    }, []);

    useEffect(() => {
        // A missing list only costs the tiles; it must not take the whole page down.
        reload().catch(() => {});
    }, [reload]);

    // One blob URL per attachment, shared by every place it appears, and revoked when the set
    // changes or the page unmounts so a replaced file does not leak.
    const idKey = useMemo(() => attachments.map(a => a.id).join(','), [attachments]);
    useEffect(() => {
        if (!idKey) {
            setUrls({});
            return undefined;
        }

        let cancelled = false;
        const created = [];
        (async () => {
            const next = {};
            await Promise.all(attachments.map(async attachment => {
                try {
                    const res = await patientApi.get(
                        `/pill-organizer/photos/${attachment.id}`, { responseType: 'blob' });
                    if (cancelled) return;
                    const url = window.URL.createObjectURL(res.data);
                    created.push(url);
                    next[attachment.id] = url;
                } catch {
                    // No blob — the tile falls back to its file icon.
                }
            }));
            if (!cancelled) setUrls(next);
        })();

        return () => {
            cancelled = true;
            created.forEach(url => window.URL.revokeObjectURL(url));
        };
        // `attachments` is read above; idKey changes exactly when the set does, and revision
        // changes when a replacement keeps the id but swaps the bytes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [idKey, revision]);

    const find = useCallback((drugName, subprofileId) => {
        const key = attachmentKey(drugName, subprofileId);
        return attachments.find(
            a => attachmentKey(a.drugName, a.subprofileId) === key) || null;
    }, [attachments]);

    const urlFor = useCallback(
        attachment => (attachment ? urls[attachment.id] || null : null),
        [urls]);

    /** Uploads (or replaces) the attachment for one drug. Pictures become WebP first. */
    const upload = async (file, drugName, subprofileId) => {
        const key = attachmentKey(drugName, subprofileId);
        setBusy(key);
        try {
            const payload = await compressImage(file, { force: true });

            const body = new FormData();
            body.append('file', payload);
            body.append('drugName', String(drugName || '').trim());
            if (subprofileId) body.append('subprofileId', subprofileId);

            const res = await patientApi.post('/pill-organizer/photos', body, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            const saved = res.data;

            // The server upserts on (person, drug), so two entries for one medicine would be a lie.
            setAttachments(prev => [
                ...prev.filter(
                    a => a.id !== saved.id
                        && attachmentKey(a.drugName, a.subprofileId)
                            !== attachmentKey(saved.drugName, saved.subprofileId)),
                saved,
            ]);
            setRevision(r => r + 1);
            return saved;
        } finally {
            setBusy(null);
        }
    };

    const remove = async (attachment) => {
        if (!attachment) return;
        setBusy(attachmentKey(attachment.drugName, attachment.subprofileId));
        try {
            await patientApi.delete(`/pill-organizer/photos/${attachment.id}`);
            setAttachments(prev => prev.filter(a => a.id !== attachment.id));
        } finally {
            setBusy(null);
        }
    };

    /** Opens the stored bytes in a new tab — an image previews, a document downloads. */
    const open = useCallback((attachment) => {
        const url = attachment ? urls[attachment.id] : null;
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
    }, [urls]);

    return { attachments, find, urlFor, upload, remove, open, busy, reload };
}
