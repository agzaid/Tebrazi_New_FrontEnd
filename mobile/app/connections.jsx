import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, RefreshControl, TouchableOpacity, TextInput, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import connectionService from '../src/services/connectionService';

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

function ConnectionCard({ connection, onAccept, onReject }) {
    const isPending = connection.status === 'PENDING';
    const name = connection.physician?.displayName || connection.patient?.displayName || 'User';
    const subtitle = connection.physician?.specialty || connection.patient?.email || '';
    const initial = name.charAt(0).toUpperCase();

    return (
        <View style={styles.card}>
            <View style={styles.cardRow}>
                <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{initial}</Text>
                </View>
                <View style={styles.cardInfo}>
                    <Text style={styles.cardName} numberOfLines={1}>{name}</Text>
                    {subtitle ? (
                        <Text style={styles.cardSubtitle} numberOfLines={1}>{subtitle}</Text>
                    ) : null}
                    <Text style={styles.cardStatus}>
                        {isPending ? '⏳ Pending' : '✅ Connected'}
                    </Text>
                </View>
            </View>
            {isPending && (
                <View style={styles.cardActions}>
                    <TouchableOpacity
                        style={styles.acceptBtn}
                        onPress={() => onAccept(connection.id)}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.acceptText}>Accept</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.rejectBtn}
                        onPress={() => onReject(connection.id)}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.rejectText}>Decline</Text>
                    </TouchableOpacity>
                </View>
            )}
        </View>
    );
}

export default function ConnectionsScreen() {
    const { user } = useAuth();
    const router = useRouter();
    const [connections, setConnections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [search, setSearch] = useState('');

    const fetchConnections = useCallback(async () => {
        try {
            const res = await connectionService.getConnections();
            setConnections(res.data?.connections || res.data || []);
        } catch (err) {
            console.warn('[Connections] Fetch failed:', err.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => { fetchConnections(); }, [fetchConnections]);

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        fetchConnections();
    }, [fetchConnections]);

    const handleAccept = useCallback(async (id) => {
        try {
            await connectionService.acceptConnection(id);
            setConnections((prev) =>
                prev.map((c) => c.id === id ? { ...c, status: 'ACTIVE' } : c)
            );
        } catch (err) {
            console.warn('[Connections] Accept failed:', err.message);
        }
    }, []);

    const handleReject = useCallback(async (id) => {
        try {
            await connectionService.rejectConnection(id);
            setConnections((prev) => prev.filter((c) => c.id !== id));
        } catch (err) {
            console.warn('[Connections] Reject failed:', err.message);
        }
    }, []);

    const filtered = search.trim()
        ? connections.filter((c) => {
            const name = c.physician?.displayName || c.patient?.displayName || '';
            return name.toLowerCase().includes(search.toLowerCase());
        })
        : connections;

    const pending = filtered.filter((c) => c.status === 'PENDING');
    const active = filtered.filter((c) => c.status !== 'PENDING');

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <Text style={styles.backIcon}>←</Text>
                </TouchableOpacity>
                <View>
                    <Text style={styles.headerTitle}>Connections</Text>
                    <Text style={styles.headerSubtitle}>
                        {connections.length} connection{connections.length !== 1 ? 's' : ''}
                    </Text>
                </View>
            </View>

            <View style={styles.searchContainer}>
                <TextInput
                    style={styles.searchInput}
                    placeholder="Search connections..."
                    placeholderTextColor={COLORS.textMuted}
                    value={search}
                    onChangeText={setSearch}
                    autoCapitalize="none"
                    autoCorrect={false}
                />
            </View>

            {!loading && connections.length === 0 ? (
                <View style={styles.emptyState}>
                    <View style={styles.emptyIconBg}>
                        <Text style={styles.emptyIcon}>🤝</Text>
                    </View>
                    <Text style={styles.emptyTitle}>No Connections</Text>
                    <Text style={styles.emptyText}>
                        Connect with your physician or patients to start sharing health data securely.
                    </Text>
                </View>
            ) : (
                <FlatList
                    data={[
                        ...(pending.length > 0 ? [{ type: 'section', title: `Pending (${pending.length})` }] : []),
                        ...pending.map((c) => ({ type: 'item', ...c })),
                        ...(active.length > 0 ? [{ type: 'section', title: `Active (${active.length})` }] : []),
                        ...active.map((c) => ({ type: 'item', ...c })),
                    ]}
                    keyExtractor={(item, idx) => item.id || `section-${idx}`}
                    renderItem={({ item }) => {
                        if (item.type === 'section') {
                            return (
                                <View style={styles.sectionHeader}>
                                    <Text style={styles.sectionTitle}>{item.title}</Text>
                                </View>
                            );
                        }
                        return (
                            <ConnectionCard
                                connection={item}
                                onAccept={handleAccept}
                                onReject={handleReject}
                            />
                        );
                    }}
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
        paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16,
        borderBottomWidth: 1, borderBottomColor: COLORS.border,
        flexDirection: 'row', alignItems: 'center', gap: 16,
    },
    backBtn: { padding: 4 },
    backIcon: { fontSize: 24, color: COLORS.textMain },
    headerTitle: {
        fontSize: 28, fontFamily: 'Outfit-Bold', color: COLORS.textMain, letterSpacing: 0.5,
    },
    headerSubtitle: {
        fontSize: 14, fontFamily: 'Inter', color: COLORS.textMuted, marginTop: 2,
    },
    searchContainer: { paddingHorizontal: 16, paddingVertical: 12 },
    searchInput: {
        backgroundColor: COLORS.surface, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12,
        color: COLORS.textMain, fontFamily: 'Inter', fontSize: 15,
        borderWidth: 1, borderColor: COLORS.border,
    },
    list: { paddingHorizontal: 16, paddingBottom: 100 },
    sectionHeader: { paddingVertical: 12, paddingTop: 20 },
    sectionTitle: { fontSize: 13, fontFamily: 'Inter-SemiBold', color: COLORS.textMuted, textTransform: 'uppercase', letterSpacing: 1 },
    card: {
        backgroundColor: COLORS.surface, borderRadius: 16, padding: 16,
        marginBottom: 10, borderWidth: 1, borderColor: COLORS.border,
    },
    cardRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    avatar: {
        width: 48, height: 48, borderRadius: 24,
        backgroundColor: 'rgba(224, 170, 62, 0.15)',
        alignItems: 'center', justifyContent: 'center',
    },
    avatarText: { fontSize: 18, fontFamily: 'Outfit-SemiBold', color: COLORS.primary },
    cardInfo: { flex: 1 },
    cardName: { fontSize: 16, fontFamily: 'Inter-SemiBold', color: COLORS.textMain },
    cardSubtitle: { fontSize: 13, fontFamily: 'Inter', color: COLORS.textMuted, marginTop: 1 },
    cardStatus: { fontSize: 12, fontFamily: 'Inter-Medium', color: COLORS.textMuted, marginTop: 4 },
    cardActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
    acceptBtn: {
        flex: 1, backgroundColor: COLORS.primary, borderRadius: 10,
        paddingVertical: 10, alignItems: 'center',
    },
    acceptText: { fontSize: 14, fontFamily: 'Inter-SemiBold', color: COLORS.background },
    rejectBtn: {
        flex: 1, backgroundColor: 'transparent', borderRadius: 10,
        paddingVertical: 10, alignItems: 'center',
        borderWidth: 1, borderColor: COLORS.border,
    },
    rejectText: { fontSize: 14, fontFamily: 'Inter-SemiBold', color: COLORS.textMuted },
    emptyState: {
        flex: 1, alignItems: 'center', justifyContent: 'center',
        paddingHorizontal: 40, paddingBottom: 80,
    },
    emptyIconBg: {
        width: 80, height: 80, borderRadius: 20, backgroundColor: COLORS.surface,
        borderWidth: 1, borderColor: COLORS.border,
        alignItems: 'center', justifyContent: 'center', marginBottom: 20,
    },
    emptyIcon: { fontSize: 36 },
    emptyTitle: { fontSize: 20, fontFamily: 'Outfit-SemiBold', color: COLORS.textMain, marginBottom: 8 },
    emptyText: {
        fontSize: 14, fontFamily: 'Inter', color: COLORS.textMuted,
        textAlign: 'center', lineHeight: 22,
    },
});
