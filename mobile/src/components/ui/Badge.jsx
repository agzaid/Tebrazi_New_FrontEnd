import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../../theme';

const VARIANT_COLORS = {
  success: (colors) => ({ bg: 'transparent', border: colors.success, text: colors.success }),
  warning: (colors) => ({ bg: 'transparent', border: colors.warning, text: colors.warning }),
  danger: (colors) => ({ bg: 'transparent', border: colors.danger, text: colors.danger }),
  info: (colors) => ({ bg: 'transparent', border: colors.info, text: colors.info }),
  gold: (colors) => ({ bg: 'transparent', border: colors.primary, text: colors.primary }),
  default: (colors) => ({ bg: 'transparent', border: colors.border, text: colors.textMuted }),
};

const SOLID_VARIANT_COLORS = {
  success: (colors) => ({ bg: colors.success, border: colors.success, text: '#FFFFFF' }),
  warning: (colors) => ({ bg: colors.warning, border: colors.warning, text: '#0F0F0F' }),
  danger: (colors) => ({ bg: colors.danger, border: colors.danger, text: '#FFFFFF' }),
  info: (colors) => ({ bg: colors.info, border: colors.info, text: '#FFFFFF' }),
  gold: (colors) => ({ bg: colors.primary, border: colors.primary, text: '#0F0F0F' }),
  default: (colors) => ({ bg: colors.hover, border: colors.border, text: colors.text }),
};

const SIZES = {
  sm: { paddingVertical: 2, paddingHorizontal: 8, fontSize: 11 },
  md: { paddingVertical: 4, paddingHorizontal: 12, fontSize: 13 },
};

export default function Badge({
  label,
  variant = 'default',
  size = 'md',
  solid = false,
  style,
  textStyle,
  accessibilityLabel,
}) {
  const { colors, radius } = useTheme();

  const colorMap = solid ? SOLID_VARIANT_COLORS : VARIANT_COLORS;
  const variantColors = (colorMap[variant] || colorMap.default)(colors);
  const sizeConfig = SIZES[size] || SIZES.md;

  return (
    <View
      style={[
        styles.base,
        {
          backgroundColor: variantColors.bg,
          borderColor: variantColors.border,
          borderRadius: radius.round,
          paddingVertical: sizeConfig.paddingVertical,
          paddingHorizontal: sizeConfig.paddingHorizontal,
        },
        style,
      ]}
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel || label}
    >
      <Text
        style={[
          styles.text,
          {
            color: variantColors.text,
            fontSize: sizeConfig.fontSize,
            fontFamily: 'Inter',
          },
          textStyle,
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1,
    alignSelf: 'flex-start',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontWeight: '600',
    textAlign: 'center',
  },
});
