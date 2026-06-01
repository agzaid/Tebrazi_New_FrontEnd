import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const COLORS = {
  primary: '#E0AA3E',
  background: '#0F0F0F',
  surface: '#1C1C1C',
  textMain: '#F2F3EC',
  textMuted: '#888888',
  border: '#333333',
};

export default function HealthScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Health</Text>
        <Text style={styles.headerSubtitle}>Track your health metrics and records</Text>
      </View>

      <View style={styles.emptyState}>
        <View style={styles.emptyIconBg}>
          <Text style={styles.emptyIcon}>❤️</Text>
        </View>
        <Text style={styles.emptyTitle}>Health Dashboard</Text>
        <Text style={styles.emptyText}>
          Your health records, vitals, and wellness data will be displayed here
        </Text>

        {/* Placeholder metric cards */}
        <View style={styles.metricsRow}>
          <View style={styles.metricCard}>
            <Text style={styles.metricEmoji}>💓</Text>
            <Text style={styles.metricLabel}>Heart Rate</Text>
            <Text style={styles.metricValue}>--</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricEmoji}>🩸</Text>
            <Text style={styles.metricLabel}>Blood Pressure</Text>
            <Text style={styles.metricValue}>--/--</Text>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: 'Outfit-Bold',
    color: COLORS.textMain,
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    fontSize: 14,
    fontFamily: 'Inter',
    color: COLORS.textMuted,
    marginTop: 4,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingBottom: 80,
  },
  emptyIconBg: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  emptyIcon: {
    fontSize: 36,
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: 'Outfit-SemiBold',
    color: COLORS.textMain,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: 'Inter',
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 28,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  metricCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  metricEmoji: {
    fontSize: 24,
    marginBottom: 8,
  },
  metricLabel: {
    fontSize: 12,
    fontFamily: 'Inter',
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  metricValue: {
    fontSize: 20,
    fontFamily: 'Outfit-SemiBold',
    color: COLORS.textMain,
  },
});
