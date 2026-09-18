import React from 'react';
import { BadgeCheck } from 'lucide-react';

/**
 * VerifiedBadge
 * 
 * Displays a "Verified Physician" badge with a checkmark icon.
 * Used on VisitDetailPage, PatientProfilePage, ConnectionsPage, etc.
 * 
 * Props:
 *   verified (boolean) — whether the physician is verified
 *   size ('sm' | 'md') — badge size
 *   showLabel (boolean) — whether to show "Verified" text label
 */
const VerifiedBadge = ({ verified, size = 'sm', showLabel = true }) => {
    if (!verified) return null;

    const sizes = {
        sm: { icon: 14, fontSize: '11px', padding: '2px 8px', gap: '4px' },
        md: { icon: 16, fontSize: '12.5px', padding: '4px 10px', gap: '5px' }
    };
    const s = sizes[size] || sizes.sm;

    return (
        <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: s.gap,
            padding: s.padding,
            borderRadius: '100px',
            backgroundColor: 'rgba(34, 197, 94, 0.1)',
            border: '1px solid rgba(34, 197, 94, 0.25)',
            color: '#22c55e',
            fontSize: s.fontSize,
            fontWeight: '600',
            whiteSpace: 'nowrap',
            lineHeight: 1
        }}>
            <BadgeCheck size={s.icon} />
            {showLabel && 'Verified'}
        </span>
    );
};

export default VerifiedBadge;
