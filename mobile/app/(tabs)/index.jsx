import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/contexts/AuthContext';

const COLORS = {
  primary: '#E0AA3E',
  background: '#0F0F0F',
  surface: '#1C1C1C',
  textMain: '#F2F3EC',
  textMuted: '#888888',
  border: '#333333',
  accent: '#2CA58D',
  info: '#3B82F6',
};

export default function HomeScreen() {
  const { user } = useAuth();

  const isPhysician =
    user?.role === 'physician' ||
    user?.role === 'doctor' ||
    user?.userType === 'physician';

  const displayName = user?.displayName || user?.name || 'User';
  const greeting = getGreeting();

  function getGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 18) return 'Good Afternoon';
    return 'Good Evening';
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.headerTextGroup}>
              <Text style={styles.greeting}>{greeting},</Text>
              <Text style={styles.userName}>{displayName}</Text>
            </View>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>
                {displayName.charAt(0).toUpperCase()}
              </Text>
            </View>
          </View>
          <View style={styles.roleBadge}>
            <Text style={styles.roleBadgeText}>
              {isPhysician ? '👨‍⚕️ Physician' : '🩺 Patient'}
            </Text>
          </View>
        </View>

        {/* Quick Stats */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>
              {isPhysician ? '12' : '3'}
            </Text>
            <Text style={styles.statLabel}>
              {isPhysician ? 'Patients Today' : 'Upcoming Visits'}
            </Text>
          </View>
          <View style={[styles.statCard, styles.statCardAccent]}>
            <Text style={[styles.statValue, styles.statValueAccent]}>
              {isPhysician ? '5' : '2'}
            </Text>
            <Text style={styles.statLabel}>
              {isPhysician ? 'Pending Reviews' : 'New Messages'}
            </Text>
          </View>
        </View>

        {/* Quick Actions */}
        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.actionsGrid}>
          {(isPhysician
            ? [
                { icon: '📋', label: 'View Patients', color: '#3B82F6' },
                { icon: '📅', label: 'Schedule', color: '#10B981' },
                { icon: '💬', label: 'Messages', color: '#E0AA3E' },
                { icon: '📊', label: 'Reports', color: '#8B5CF6' },
              ]
            : [
                { icon: '📅', label: 'Book Visit', color: '#3B82F6' },
                { icon: '💊', label: 'Medications', color: '#10B981' },
                { icon: '📋', label: 'Records', color: '#E0AA3E' },
                { icon: '💬', label: 'Chat', color: '#8B5CF6' },
              ]
          ).map((action, index) => (
            <View key={index} style={styles.actionCard}>
              <View
                style={[
                  styles.actionIconBg,
                  { backgroundColor: action.color + '15' },
                ]}
              >
                <Text style={styles.actionEmoji}>{action.icon}</Text>
              </View>
              <Text style={styles.actionLabel}>{action.label}</Text>
            </View>
          ))}
        </View>

        {/* Recent Activity */}
        <Text style={styles.sectionTitle}>Recent Activity</Text>
        <View style={styles.activityCard}>
          <View style={styles.activityItem}>
            <View style={[styles.activityDot, { backgroundColor: '#10B981' }]} />
            <View style={styles.activityContent}>
              <Text style={styles.activityText}>
                {isPhysician
                  ? 'Patient appointment confirmed'
                  : 'Appointment confirmed with Dr. Smith'}
              </Text>
              <Text style={styles.activityTime}>2 hours ago</Text>
            </View>
          </View>
          <View style={styles.activityDivider} />
          <View style={styles.activityItem}>
            <View style={[styles.activityDot, { backgroundColor: '#3B82F6' }]} />
            <View style={styles.activityContent}>
              <Text style={styles.activityText}>
                {isPhysician
                  ? 'Lab results received for review'
                  : 'Lab results available'}
              </Text>
              <Text style={styles.activityTime}>5 hours ago</Text>
            </View>
          </View>
          <View style={styles.activityDivider} />
          <View style={styles.activityItem}>
            <View style={[styles.activityDot, { backgroundColor: '#E0AA3E' }]} />
            <View style={styles.activityContent}>
              <Text style={styles.activityText}>
                {isPhysician
                  ? 'New message from patient'
                  : 'Prescription updated'}
              </Text>
              <Text style={styles.activityTime}>Yesterday</Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 100,
  },
  header: {
    marginBottom: 28,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTextGroup: {
    flex: 1,
  },
  greeting: {
    fontSize: 14,
    fontFamily: 'Inter',
    color: COLORS.textMuted,
    marginBottom: 2,
  },
  userName: {
    fontSize: 26,
    fontFamily: 'Outfit-Bold',
    color: COLORS.textMain,
    letterSpacing: 0.5,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 20,
    fontFamily: 'Outfit-Bold',
    color: COLORS.background,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(224, 170, 62, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(224, 170, 62, 0.2)',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 12,
  },
  roleBadgeText: {
    fontSize: 12,
    fontFamily: 'Inter-Medium',
    color: COLORS.primary,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 28,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statCardAccent: {
    borderColor: 'rgba(224, 170, 62, 0.3)',
  },
  statValue: {
    fontSize: 28,
    fontFamily: 'Outfit-Bold',
    color: COLORS.textMain,
    marginBottom: 4,
  },
  statValueAccent: {
    color: COLORS.primary,
  },
  statLabel: {
    fontSize: 12,
    fontFamily: 'Inter',
    color: COLORS.textMuted,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: 'Outfit-SemiBold',
    color: COLORS.textMain,
    marginBottom: 14,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 28,
  },
  actionCard: {
    width: '47%',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  actionIconBg: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  actionEmoji: {
    fontSize: 22,
  },
  actionLabel: {
    fontSize: 13,
    fontFamily: 'Inter-Medium',
    color: COLORS.textMain,
  },
  activityCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 8,
  },
  activityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 5,
    marginRight: 12,
  },
  activityContent: {
    flex: 1,
  },
  activityText: {
    fontSize: 14,
    fontFamily: 'Inter',
    color: COLORS.textMain,
    lineHeight: 20,
  },
  activityTime: {
    fontSize: 12,
    fontFamily: 'Inter',
    color: COLORS.textMuted,
    marginTop: 2,
  },
  activityDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 4,
  },
});
