import React from 'react';
import { View, Text, Pressable, StyleSheet, I18nManager } from 'react-native';
import { useTheme } from '../../theme';

const TREND_CONFIG = {
  up: { arrow: '↑', color: (c) => c.success },
  down: { arrow: '↓', color: (c) => c.danger },
  neutral: { arrow: '→', color: (c) => c.textMuted },
};

export default function StatCard({
  label,
  value,
  icon,
  trend,
  trendValue,
  onPress,
  style,
  accessibilityLabel,
}) {
  const { colors, radius, shadows } = useTheme();
  const isRTL = I18nManager.isRTL;
  const trendConfig = trend ? TREND_CONFIG[trend] || TREND_CONFIG.neutral : null;

  const content = (
    <>
      <View style={styles.topRow}>
        {icon && (
          <View style={styles.iconContainer}>
            {typeof icon === 'string' ? (
              <Text style={styles.emoji}>{icon}</Text>
            ) : (
              icon
            )}
          </View>
        )}
        {trendConfig && trendValue && (
          <View
            style={[
              styles.trendBadge,
              {
                backgroundColor: trendConfig.color(colors) + '1A',
                borderRadius: radius.round,
              },
            ]}
          >
            <Text
              style={[
                styles.trendText,
                {
                  color: trendConfig.color(colors),
                  fontFamily: 'Inter',
                },
              ]}
            >
              {trendConfig.arrow} {trendValue}
            </Text>
          </View>
        )}
      </View>

      <Text
        style={[
          styles.value,
          {
            color: colors.text,
            fontFamily: 'Outfit',
            textAlign: isRTL ? 'right' : 'left',
          },
        ]}
        numberOfLines={1}
      >
        {value}
      </Text>

      <Text
        style={[
          styles.label,
          {
            color: colors.textMuted,
            fontFamily: 'Inter',
            textAlign: isRTL ? 'right' : 'left',
          },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </>
  );

  const cardStyles = [
    styles.container,
    {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radius.lg,
      ...(shadows.sm || {}),
    },
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || `${label}: ${value}`}
        style={({ pressed }) => [
          ...cardStyles,
          pressed && { opacity: 0.85, backgroundColor: colors.hover },
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View
      style={cardStyles}
      accessibilityLabel={accessibilityLabel || `${label}: ${value}`}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: {
    fontSize: 24,
  },
  trendBadge: {
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
  trendText: {
    fontSize: 12,
    fontWeight: '600',
  },
  value: {
    fontSize: 28,
    fontWeight: '700',
    lineHeight: 34,
    marginBottom: 4,
  },
  label: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
  },
});
