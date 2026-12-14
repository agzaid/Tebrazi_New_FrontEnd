/**
 * Downscale and re-encode a photo as WebP before upload.
 *
 * A phone camera shot is 3–8 MB; the vault only needs a legible document/photo. Anything that is
 * not a re-encodable raster image (PDF, GIF — would lose animation, already-small files) is
 * returned untouched, and so is the original whenever the re-encode would not make it smaller or
 * the browser cannot decode/encode it. Never throws: compression is an optimisation, not a gate.
 *
 * `force` re-encodes even a small image. Medication attachments pass it so every picture they
 * store is WebP regardless of the camera's file size.
 */

const MAX_DIMENSION = 1600;
const WEBP_QUALITY = 0.8;
const SKIP_BELOW_BYTES = 200 * 1024;
const SKIP_TYPES = new Set(['image/gif', 'image/svg+xml']);

export async function compressImage(file, { force = false } = {}) {
    if (!file.type.startsWith('image/') || SKIP_TYPES.has(file.type)) return file;
    if (!force && file.size <= SKIP_BELOW_BYTES) return file;

    let bitmap;
    try {
        // `imageOrientation: 'from-image'` bakes the EXIF rotation in, so the re-encoded
        // file (which has no EXIF) is not shown sideways.
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
        const width = Math.round(bitmap.width * scale);
        const height = Math.round(bitmap.height * scale);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);

        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', WEBP_QUALITY));
        if (!blob || blob.type !== 'image/webp') return file;
        if (!force && blob.size >= file.size) return file;

        const name = file.name.replace(/\.[^./\\]+$/, '') + '.webp';
        return new File([blob], name, { type: 'image/webp', lastModified: file.lastModified });
    } catch {
        return file;
    } finally {
        bitmap?.close?.();
    }
}
