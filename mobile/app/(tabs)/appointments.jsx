import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, RefreshControl, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/contexts/AuthContext';
import appointmentService from '../../src/services/appointmentService';

const COLORS = {
    primary: '#E0AA3E',
    background: '#0F0F0F',
    surface: '#1C1C1C',
    textMain: '#F2F3EC',
    textMuted: '#888888',
    border: '#333333',
    success: '#22C55E',
    error: '#EF4444',
};

const STATUS_CONFIG = {
    SCHEDULED: { color: '#E0AA3E', bg: 'rgba(224, 170, 62, 0.15)', label: 'Scheduled' },
    CONFIRMED: { color: '#3B82F6', bg: 'rgba(59, 130, 246, 0.15)', label: 'Confirmed' },
    COMPLETED: { color: '#22C55E', bg: 'rgba(34, 197, 94, 0.15)', label: 'Completed' },
    CANCELLED: { color: '#EF4444', bg: 'rgba(239, 68, 68, 0.15)', label: 'Cancelled' },
    NO_SHOW: { color: '#888888', bg: 'rgba(136, 136, 136, 0.15)', label: 'No Show' },
};

function AppointmentCard({ appointment }) {
    const status = STATUS_CONFIG[appointment.status] || STATUS_CONFIG.SCHEDULED;
    const date = new Date(appointment.scheduledAt || appointment.date);
    const formattedDate = date.toLocaleDateString('en-US', {
        weekday: 'short', month: 'short', day: 'numeric',
    });
    const formattedTime = date.toLocaleTimeString('en-US', {
        hour: '2-digit', minute: '2-digit',
    });

    return (
        <TouchableOpacity style={styles.card} activeOpacity={0.7}>
            <View style={styles.cardHeader}>
                <View style={styles.cardInfo}>
                    <Text style={styles.cardName} numberOfLines={1}>
                        {appointment.physicianName || appointment.patientName || 'Appointment'}
                    </Text>
                    <Text style={styles.cardClinic} numberOfLines={1}>
                        {appointment.clinicName || 'Tebrazi Clinic'}
                    </Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: status.bg }]}>
                    <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
                </View>
            </View>
            <View style={styles.cardFooter}>
                <Text style={styles.cardDate}>📅  {formattedDate}</Text>
                <Text style={styles.cardTime}>🕐  {formattedTime}</Text>
            </View>
            {appointment.reason && (
                <Text style={styles.cardReason} numberOfLines={2}>
                    {appointment.reason}
                </Text>
            )}
        </TouchableOpacity>
    );
}

export default function AppointmentsScreen() {
    const { user } = useAuth();
    const [appointments, setAppointments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const fetchAppointments = useCallback(async () => {
        try {
            const res = await appointmentService.getAppointments();
            setAppointments(res.data?.appointments || res.data || []);
        } catch (err) {
            console.warn('[Appointments] Fetch failed:', err.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => { fetchAppointments(); }, [fetchAppointments]);

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        fetchAppointments();
    }, [fetchAppointments]);

    const renderItem = useCallback(({ item }) => (
        <AppointmentCard appointment={item} />
    ), []);

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Appointments</Text>
                <Text style={styles.headerSubtitle}>Manage your schedule</Text>
            </View>

            {!loading && appointments.length === 0 ? (
                <View style={styles.emptyState}>
                    <View style={styles.emptyIconBg}>
                        <Text style={styles.emptyIcon}>📅</Text>
                    </View>
                    <Text style={styles.emptyTitle}>No Appointments</Text>
                    <Text style={styles.emptyText}>
                        Your upcoming and past appointments will appear here
                    </Text>
                    <TouchableOpacity style={styles.placeholderButton} activeOpacity={0.8}>
                        <Text style={styles.placeholderButtonText}>Book Appointment</Text>
                    </TouchableOpacity>
                </View>
            ) : (
                <FlatList
                    data={appointments}
                    keyExtractor={(item) => item.id}
                    renderItem={renderItem}
                    contentContainerStyle={styles.list}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={onRefresh}
                            tintColor={COLORS.primary}
                            colors={[COLORS.primary]}
                        />
                    }
                    showsVerticalScrollIndicator={false}
                />
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    header: {
        paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20,
        borderBottomWidth: 1, borderBottomColor: COLORS.border,
    },
    headerTitle: {
        fontSize: 28, fontFamily: 'Outfit-Bold', color: COLORS.textMain, letterSpacing: 0.5,
    },
    headerSubtitle: {
        fontSize: 14, fontFamily: 'Inter', color: COLORS.textMuted, marginTop: 4,
    },
    list: { padding: 16, paddingBottom: 100 },
    card: {
        backgroundColor: COLORS.surface, borderRadius: 16, padding: 16,
        marginBottom: 12, borderWidth: 1, borderColor: COLORS.border,
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    cardInfo: { flex: 1, marginRight: 12 },
    cardName: { fontSize: 16, fontFamily: 'Inter-SemiBold', color: COLORS.textMain },
    cardClinic: { fontSize: 13, fontFamily: 'Inter', color: COLORS.textMuted, marginTop: 2 },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
    statusText: { fontSize: 11, fontFamily: 'Inter-SemiBold', textTransform: 'uppercase' },
    cardFooter: {
        flexDirection: 'row', marginTop: 12, gap: 20,
    },
    cardDate: { fontSize: 13, fontFamily: 'Inter', color: COLORS.textMuted },
    cardTime: { fontSize: 13, fontFamily: 'Inter', color: COLORS.textMuted },
    cardReason: {
        fontSize: 13, fontFamily: 'Inter', color: COLORS.textMuted,
        marginTop: 8, lineHeight: 20, opacity: 0.8,
    },
    emptyState: {
        flex: 1, alignItems: 'center', justifyContent: 'center',
        paddingHorizontal: 40, paddingBottom: 80,
    },
    emptyIconBg: {
        width: 80, height: 80, borderRadius: 20, backgroundColor: COLORS.surface,
        borderWidth: 1, borderColor: COLORS.border, alignItems: 'center',
        justifyContent: 'center', marginBottom: 20,
    },
    emptyIcon: { fontSize: 36 },
    emptyTitle: { fontSize: 20, fontFamily: 'Outfit-SemiBold', color: COLORS.textMain, marginBottom: 8 },
    emptyText: {
        fontSize: 14, fontFamily: 'Inter', color: COLORS.textMuted,
        textAlign: 'center', lineHeight: 22, marginBottom: 28,
    },
    placeholderButton: {
        backgroundColor: COLORS.primary, borderRadius: 12,
        paddingHorizontal: 28, paddingVertical: 14,
        shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
    },
    placeholderButtonText: {
        fontSize: 15, fontFamily: 'Inter-SemiBold', color: COLORS.background, letterSpacing: 0.5,
    },
});
