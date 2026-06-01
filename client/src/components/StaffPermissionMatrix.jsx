import React, { useState } from 'react';
import { Shield, Check, X } from 'lucide-react';
import api from '../services/api';

const PERMISSION_KEYS = [
    { key: 'canCreatePatients', label: 'Create Patients' },
    { key: 'canViewNotes', label: 'View Notes' },
    { key: 'canEditNotes', label: 'Edit Notes' },
    { key: 'canViewPrescriptions', label: 'View Prescriptions' },
    { key: 'canManageAppointments', label: 'Manage Appointments' }
];

const StaffPermissionMatrix = ({ clinicId, staffMembers, isOwner, fetchClinic, handleRemoveStaff }) => {
    const [updating, setUpdating] = useState(null);
    const [error, setError] = useState('');

    const handleTogglePermission = async (staffId, permissions, key) => {
        if (!isOwner) return;

        const newPermissions = {
            ...permissions,
            [key]: !permissions[key]
        };

        setUpdating(staffId);
        setError('');

        try {
            await api.put(`/clinics/${clinicId}/staff/${staffId}`, {
                permissions: newPermissions
            });
            fetchClinic(); // Refresh data
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to update permissions');
        } finally {
            setUpdating(null);
        }
    };

    if (!staffMembers || staffMembers.length === 0) {
        return (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                No staff members yet.
            </div>
        );
    }

    return (
        <div style={{ marginTop: '24px' }}>
            {error && (
                <div style={{
                    padding: '8px 12px', backgroundColor: 'rgba(220,38,38,0.1)',
                    color: '#fca5a5', borderRadius: '6px', marginBottom: '16px', fontSize: '0.85rem'
                }}>
                    {error}
                </div>
            )}

            <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                        <tr style={{ borderBottom: '1px solid var(--border)' }}>
                            <th style={{ padding: '12px 16px', color: 'var(--text-dim)', fontSize: '0.75rem', fontWeight: '600', textTransform: 'uppercase' }}>
                                Staff Member
                            </th>
                            {PERMISSION_KEYS.map(p => (
                                <th key={p.key} style={{ padding: '12px 16px', color: 'var(--text-dim)', fontSize: '0.75rem', fontWeight: '600', textTransform: 'uppercase', textAlign: 'center' }}>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                                        <Shield size={14} />
                                        <span>{p.label}</span>
                                    </div>
                                </th>
                            ))}
                            {isOwner && (
                                <th style={{ padding: '12px 16px', color: 'var(--text-dim)', fontSize: '0.75rem', fontWeight: '600', textTransform: 'uppercase', textAlign: 'right' }}>
                                    Actions
                                </th>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {staffMembers.map(staff => {
                            // Extract permissions, gracefully handle missing/null cases
                            const perms = staff.permissions || {};

                            return (
                                <tr key={staff.id} style={{ borderBottom: '1px dotted var(--border)' }}>
                                    <td style={{ padding: '16px' }}>
                                        <div style={{ fontSize: '0.9rem', fontWeight: '500', color: 'var(--text-primary)' }}>
                                            {staff.user?.displayName || 'Unknown'}
                                        </div>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', display: 'inline-flex', padding: '2px 6px', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: '4px', marginTop: '4px' }}>
                                            {staff.role}
                                        </div>
                                    </td>

                                    {PERMISSION_KEYS.map(p => {
                                        const hasPerm = Boolean(perms[p.key]);
                                        return (
                                            <td key={p.key} style={{ padding: '16px', textAlign: 'center' }}>
                                                <button
                                                    disabled={!isOwner || updating === staff.id}
                                                    onClick={() => handleTogglePermission(staff.id, perms, p.key)}
                                                    style={{
                                                        background: 'none',
                                                        border: '1px solid ' + (hasPerm ? 'rgba(34,197,94,0.3)' : 'var(--border)'),
                                                        borderRadius: '6px',
                                                        width: '28px',
                                                        height: '28px',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        cursor: (isOwner && updating !== staff.id) ? 'pointer' : 'default',
                                                        backgroundColor: hasPerm ? 'rgba(34,197,94,0.1)' : 'transparent',
                                                        opacity: updating === staff.id ? 0.5 : 1,
                                                        transition: 'all 150ms ease'
                                                    }}
                                                >
                                                    {hasPerm ? (
                                                        <Check size={14} color="#22c55e" />
                                                    ) : (
                                                        <X size={14} color="var(--text-dim)" />
                                                    )}
                                                </button>
                                            </td>
                                        );
                                    })}

                                    {isOwner && (
                                        <td style={{ padding: '16px', textAlign: 'right' }}>
                                            <button
                                                onClick={() => handleRemoveStaff(staff.id)}
                                                style={{
                                                    background: 'none', border: 'none',
                                                    color: 'var(--text-dim)', cursor: 'pointer', padding: '4px',
                                                    transition: 'color 150ms ease'
                                                }}
                                                onMouseEnter={(e) => e.currentTarget.style.color = '#ef4444'}
                                                onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-dim)'}
                                                title="Remove staff"
                                            >
                                                <X size={16} />
                                            </button>
                                        </td>
                                    )}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default StaffPermissionMatrix;
