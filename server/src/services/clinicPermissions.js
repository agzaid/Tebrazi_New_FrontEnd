/**
 * Clinic Staff Permissions Service
 * Defines role-based permission presets and provides middleware
 * for checking clinic staff permissions.
 * 
 * Roles: ASSISTANT, RECEPTIONIST, NURSE, ADMIN
 * Physicians are handled separately (full access via PhysicianProfile).
 */

// ============================================================================
// PERMISSION PRESETS BY ROLE
// ============================================================================

const ROLE_PERMISSIONS = {
    ASSISTANT: {
        canViewPatientFiles: true,
        canManageAppointments: true,
        canCheckInPatients: true,
        canDraftNotes: true,
        canUploadDocuments: true,
        canSendMessages: false,        // Cannot see physician-patient messages
        canViewAnalytics: true,
        canManageFollowUps: true,
        canStartVisits: false,
        canPrescribe: false,
        canWriteSOAP: false,
        canManageSettings: false,
        canManageStaff: false,
        canOrderInvestigations: false,
    },
    RECEPTIONIST: {
        canViewPatientFiles: false,     // Names only, no clinical data
        canManageAppointments: true,
        canCheckInPatients: true,
        canDraftNotes: false,
        canUploadDocuments: false,
        canSendMessages: false,
        canViewAnalytics: false,
        canManageFollowUps: false,
        canStartVisits: false,
        canPrescribe: false,
        canWriteSOAP: false,
        canManageSettings: false,
        canManageStaff: false,
        canOrderInvestigations: false,
    },
    NURSE: {
        canViewPatientFiles: true,
        canManageAppointments: true,
        canCheckInPatients: true,
        canDraftNotes: true,
        canUploadDocuments: true,
        canSendMessages: false,
        canViewAnalytics: false,
        canManageFollowUps: true,
        canStartVisits: false,
        canPrescribe: false,
        canWriteSOAP: false,
        canManageSettings: false,
        canManageStaff: false,
        canOrderInvestigations: false,
    },
    ADMIN: {
        canViewPatientFiles: true,
        canManageAppointments: true,
        canCheckInPatients: true,
        canDraftNotes: true,
        canUploadDocuments: true,
        canSendMessages: false,
        canViewAnalytics: true,
        canManageFollowUps: true,
        canStartVisits: false,
        canPrescribe: false,
        canWriteSOAP: false,
        canManageSettings: true,
        canManageStaff: true,
        canOrderInvestigations: false,
    },
};

/**
 * Get permissions for a role. If custom permissions are stored,
 * they override the preset.
 */
function getPermissions(role, customPermissions = null) {
    const preset = ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS.RECEPTIONIST;
    if (customPermissions && typeof customPermissions === 'object') {
        return { ...preset, ...customPermissions };
    }
    return { ...preset };
}

/**
 * Get list of all available permission keys.
 */
function getPermissionKeys() {
    return Object.keys(ROLE_PERMISSIONS.ASSISTANT);
}

/**
 * Get list of all available roles.
 */
function getAvailableRoles() {
    return Object.keys(ROLE_PERMISSIONS);
}

module.exports = {
    ROLE_PERMISSIONS,
    getPermissions,
    getPermissionKeys,
    getAvailableRoles,
};
