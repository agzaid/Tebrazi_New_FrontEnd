import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../../theme';
import Button from './Button';

export default function EmptyState({
  icon,
  title,
  subtitle,
  actionLabel,
  onAction,
  style,
}) {
  const { colors } = useTheme();

  const renderIcon = () => {
    if (!icon) return null;
    if (typeof icon === 'string') {
      return <Text style={styles.emoji}>{icon}</Text>;
    }
    return <View style={styles.iconContainer}>{icon}</View>;
  };

  return (
    <View style={[styles.container, style]}>
      {renderIcon()}

      <Text
        style={[
          styles.title,
          {
            color: colors.text,
            fontFamily: 'Outfit',
          },
        ]}
      >
        {title}
      </Text>

      {subtitle && (
        <Text
          style={[
            styles.subtitle,
            {
              color: colors.textMuted,
              fontFamily: 'Inter',
            },
          ]}
        >
          {subtitle}
        </Text>
      )}

      {actionLabel && onAction && (
        <Button
          title={actionLabel}
          onPress={onAction}
          variant="primary"
          size="md"
          style={styles.actionButton}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 48,
  },
  emoji: {
    fontSize: 48,
    marginBottom: 16,
  },
  iconContainer: {
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    lineHeight: 26,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 24,
  },
  actionButton: {
    minWidth: 160,
  },
});
