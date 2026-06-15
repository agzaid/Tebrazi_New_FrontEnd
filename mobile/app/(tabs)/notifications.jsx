import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, RefreshControl, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/contexts/AuthContext';
import notificationService from '../../src/services/notificationService';

const COLORS = {
    primary: '#E0AA3E',
    background: '#0F0F0F',
    surface: '#1C1C1C',
    textMain: '#F2F3EC',
    textMuted: '#888888',
    border: '#333333',
};

const TYPE_ICONS = {
    appointment: '📅',
    visit: '📋',
    prescription: '💊',
    message: '💬',
    connection: '🤝',
    payment: '💳',
    system: '🔔',
    default: '🔔',
};

function timeAgo(dateStr) {
    const now = Date.now();
    const diff = now - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(dateStr).toLocaleDateString();
}

function NotificationItem({ notification, onPress }) {
    const icon = TYPE_ICONS[notification.type] || TYPE_ICONS.default;
    const isUnread = !notification.readAt;

    return (
        <TouchableOpacity
            style={[styles.notifItem, isUnread && styles.notifUnread]}
            onPress={() => onPress(notification)}
            activeOpacity={0.7}
        >
            <View style={styles.notifIconBg}>
                <Text style={styles.notifIcon}>{icon}</Text>
            </View>
            <View style={styles.notifContent}>
                <View style={styles.notifHeader}>
                    <Text style={styles.notifTitle} numberOfLines={1}>
                        {notification.title || 'Notification'}
                    </Text>
                    {isUnread && <View style={styles.unreadDot} />}
                </View>
                <Text style={styles.notifBody} numberOfLines={2}>
                    {notification.body || notification.message || ''}
                </Text>
                <Text style={styles.notifTime}>{timeAgo(notification.createdAt)}</Text>
            </View>
        </TouchableOpacity>
    );
}

export default function NotificationsScreen() {
    const { user } = useAuth();
    const [notifications, setNotifications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const fetchNotifications = useCallback(async () => {
        try {
            const res = await notificationService.getNotifications();
            setNotifications(res.data?.notifications || res.data || []);
        } catch (err) {
            console.warn('[Notifications] Fetch failed:', err.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => { fetchNotifications(); }, [fetchNotifications]);

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        fetchNotifications();
    }, [fetchNotifications]);

    const handlePress = useCallback(async (notif) => {
        if (!notif.readAt) {
            try {
                await notificationService.markAsRead(notif.id);
                setNotifications((prev) =>
                    prev.map((n) => n.id === notif.id ? { ...n, readAt: new Date().toISOString() } : n)
                );
            } catch (err) {
                console.warn('[Notifications] Mark read failed:', err.message);
            }
        }
    }, []);

    const markAllRead = useCallback(async () => {
        try {
            await notificationService.markAllAsRead();
            setNotifications((prev) =>
                prev.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() }))
            );
        } catch (err) {
            console.warn('[Notifications] Mark all read failed:', err.message);
        }
    }, []);

    const unreadCount = notifications.filter((n) => !n.readAt).length;

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <View>
                    <Text style={styles.headerTitle}>Notifications</Text>
                    <Text style={styles.headerSubtitle}>
                        {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
                    </Text>
                </View>
                {unreadCount > 0 && (
                    <TouchableOpacity onPress={markAllRead} style={styles.markAllBtn}>
                        <Text style={styles.markAllText}>Mark all read</Text>
                    </TouchableOpacity>
                )}
            </View>

            {!loading && notifications.length === 0 ? (
                <View style={styles.emptyState}>
                    <View style={styles.emptyIconBg}>
                        <Text style={styles.emptyIcon}>🔔</Text>
                    </View>
                    <Text style={styles.emptyTitle}>No Notifications</Text>
                    <Text style={styles.emptyText}>
                        You're all caught up! New notifications will appear here.
                    </Text>
                </View>
            ) : (
                <FlatList
                    data={notifications}
                    keyExtractor={(item) => item.id}
                    renderItem={({ item }) => (
                        <NotificationItem notification={item} onPress={handlePress} />
                    )}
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
                    ItemSeparatorComponent={() => <View style={styles.separator} />}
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
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
    },
    headerTitle: {
        fontSize: 28, fontFamily: 'Outfit-Bold', color: COLORS.textMain, letterSpacing: 0.5,
    },
    headerSubtitle: {
        fontSize: 14, fontFamily: 'Inter', color: COLORS.textMuted, marginTop: 4,
    },
    markAllBtn: {
        paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8,
        backgroundColor: 'rgba(224, 170, 62, 0.12)', marginTop: 4,
    },
    markAllText: { fontSize: 13, fontFamily: 'Inter-SemiBold', color: COLORS.primary },
    list: { paddingBottom: 100 },
    notifItem: {
        flexDirection: 'row', paddingHorizontal: 20, paddingVertical: 16, gap: 14,
    },
    notifUnread: { backgroundColor: 'rgba(224, 170, 62, 0.04)' },
    notifIconBg: {
        width: 44, height: 44, borderRadius: 12, backgroundColor: COLORS.surface,
        borderWidth: 1, borderColor: COLORS.border,
        alignItems: 'center', justifyContent: 'center',
    },
    notifIcon: { fontSize: 20 },
    notifContent: { flex: 1 },
    notifHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    notifTitle: {
        fontSize: 15, fontFamily: 'Inter-SemiBold', color: COLORS.textMain, flex: 1,
    },
    unreadDot: {
        width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary,
    },
    notifBody: {
        fontSize: 13, fontFamily: 'Inter', color: COLORS.textMuted,
        marginTop: 3, lineHeight: 20,
    },
    notifTime: {
        fontSize: 12, fontFamily: 'Inter', color: COLORS.textMuted, marginTop: 6, opacity: 0.7,
    },
    separator: { height: 1, backgroundColor: COLORS.border, marginLeft: 78 },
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
