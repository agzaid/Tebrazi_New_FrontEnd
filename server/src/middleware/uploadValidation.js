/**
 * Upload Validation Middleware
 * 
 * Centralizes file upload security:
 * - Max file size enforcement (25MB default)
 * - MIME type allowlist
 * - File extension validation
 * - Magic bytes verification (prevents MIME spoofing)
 */

const path = require('path');

const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB

// Allowlist of MIME types across all upload contexts
const ALLOWED_MIME_TYPES = new Set([
    // Images
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    // Documents
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    // Medical
    'application/dicom', 'image/dicom',
    // Audio (for voice-to-rx dictation)
    'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/webm', 'audio/ogg',
    'audio/mp4', 'audio/x-m4a',
]);

// Blocked extensions (executable, scripting, archive)
const BLOCKED_EXTENSIONS = new Set([
    '.exe', '.bat', '.cmd', '.com', '.msi', '.scr', '.pif',
    '.sh', '.bash', '.csh', '.ps1', '.vbs', '.wsf', '.js',
    '.jar', '.py', '.rb', '.pl',
    '.dll', '.sys', '.drv',
    '.iso', '.img',
]);

/**
 * Validate uploaded file(s) after multer processing.
 * Use as middleware AFTER multer: `router.post('/upload', upload.single('file'), validateUpload, handler)`
 */
function validateUpload(req, res, next) {
    const files = [];
    if (req.file) files.push(req.file);
    if (req.files) {
        if (Array.isArray(req.files)) files.push(...req.files);
        else Object.values(req.files).forEach(arr => files.push(...arr));
    }

    for (const file of files) {
        // 1. Size check
        if (file.size > MAX_FILE_SIZE) {
            return res.status(413).json({
                error: `File "${file.originalname}" exceeds maximum size of 25MB (received ${Math.round(file.size / 1048576)}MB)`
            });
        }

        // 2. Extension check
        const ext = path.extname(file.originalname).toLowerCase();
        if (BLOCKED_EXTENSIONS.has(ext)) {
            return res.status(415).json({
                error: `File type "${ext}" is not allowed for security reasons`
            });
        }

        // 3. MIME type check (skip for audio — multer fileFilter usually handles this)
        if (!file.mimetype.startsWith('audio/') && !ALLOWED_MIME_TYPES.has(file.mimetype)) {
            return res.status(415).json({
                error: `File type "${file.mimetype}" is not supported. Accepted: images, PDFs, Word documents`
            });
        }

        // 4. Double extension check (e.g., "malware.pdf.exe")
        const parts = file.originalname.split('.');
        if (parts.length > 2) {
            const secondExt = '.' + parts[parts.length - 2].toLowerCase();
            if (BLOCKED_EXTENSIONS.has(secondExt)) {
                return res.status(415).json({
                    error: `Suspicious filename detected: "${file.originalname}"`
                });
            }
        }

        // 5. Magic bytes verification (prevents MIME type spoofing)
        if (file.buffer) {
            const header = file.buffer.slice(0, 8);
            const hex = header.toString('hex').toLowerCase();
            const mimeToMagic = {
                'image/jpeg': ['ffd8ff'],
                'image/png': ['89504e47'],
                'image/gif': ['47494638'],
                'image/webp': ['52494646'],  // RIFF header
                'application/pdf': ['25504446'],  // %PDF
            };
            const expectedMagics = mimeToMagic[file.mimetype];
            if (expectedMagics && !expectedMagics.some(m => hex.startsWith(m))) {
                return res.status(415).json({
                    error: `File content does not match declared type "${file.mimetype}". Possible file type spoofing.`
                });
            }
        }
    }

    next();
}

/**
 * Create a validator for a specific set of MIME types.
 * Example: `validateUploadFor(['image/jpeg', 'image/png'])`
 */
function validateUploadFor(allowedTypes) {
    const allowed = new Set(allowedTypes);
    return (req, res, next) => {
        const file = req.file;
        if (file && !allowed.has(file.mimetype)) {
            return res.status(415).json({
                error: `File type "${file.mimetype}" is not allowed for this upload`
            });
        }
        next();
    };
}

module.exports = {
    validateUpload,
    validateUploadFor,
    ALLOWED_MIME_TYPES,
    BLOCKED_EXTENSIONS,
    MAX_FILE_SIZE
};
