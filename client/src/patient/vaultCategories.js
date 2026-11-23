import { FolderOpen, FileText, FlaskConical, Scan, File } from 'lucide-react';

/**
 * The Health Vault's document categories.
 *
 * One list, because three places have to agree on it and drift is silent: the vault's own
 * filter chips, the vault upload form, and the per-file picker in the Log Visit form. A category
 * the picker offers but the filter does not know about would be unreachable — the document would
 * exist, upload fine, and then be impossible to find under any chip.
 *
 * `value` is the wire value the API stores — LAB_RESULT | IMAGING | REPORT | PRESCRIPTION | OTHER.
 */
export const VAULT_CATEGORIES = [
    { value: 'LAB_RESULT', label: 'Lab Result', icon: FlaskConical, color: '#3b82f6' },
    { value: 'IMAGING', label: 'Imaging', icon: Scan, color: '#a855f7' },
    { value: 'REPORT', label: 'Report', icon: FileText, color: '#22c55e' },
    { value: 'PRESCRIPTION', label: 'Prescription', icon: File, color: '#f59e0b' },
    { value: 'OTHER', label: 'Other', icon: FolderOpen, color: '#64748b' },
];

/** The category a file gets before the patient picks one. */
export const DEFAULT_VAULT_CATEGORY = 'REPORT';
