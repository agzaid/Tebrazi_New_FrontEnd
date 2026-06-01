import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { useTheme } from '../../theme';

const VARIANT_STYLES = {
  default: (colors, shadows) => ({
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    ...shadows.sm,
  }),
  outlined: (colors) => ({
    backgroundColor: 'transparent',
    borderColor: colors.border,
    borderWidth: 1,
  }),
  elevated: (colors, shadows) => ({
    backgroundColor: colors.surface,
    borderColor: 'transparent',
    borderWidth: 0,
    ...shadows.md,
  }),
};

export default function Card({
  children,
  style,
  variant = 'default',
  onPress,
  accessibilityLabel,
  accessibilityHint,
  ...rest
}) {
  const { colors, radius, shadows } = useTheme();

  const variantStyle = (VARIANT_STYLES[variant] || VARIANT_STYLES.default)(colors, shadows || {});

  const cardStyles = [
    styles.base,
    {
      borderRadius: radius.lg,
      ...variantStyle,
    },
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        style={({ pressed }) => [
          ...cardStyles,
          pressed && { opacity: 0.85, backgroundColor: colors.hover },
        ]}
        {...rest}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View
      style={cardStyles}
      accessibilityLabel={accessibilityLabel}
      {...rest}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    padding: 16,
    overflow: 'hidden',
  },
});
