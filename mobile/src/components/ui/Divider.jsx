import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../../theme';

const SPACING_MAP = {
  sm: 8,
  md: 16,
  lg: 24,
};

export default function Divider({
  label,
  spacing = 'md',
  style,
}) {
  const { colors } = useTheme();

  const verticalSpacing = SPACING_MAP[spacing] || SPACING_MAP.md;

  if (label) {
    return (
      <View
        style={[
          styles.labelContainer,
          { marginVertical: verticalSpacing },
          style,
        ]}
        accessibilityRole="separator"
      >
        <View
          style={[
            styles.line,
            { backgroundColor: colors.border },
          ]}
        />
        <Text
          style={[
            styles.label,
            {
              color: colors.textMuted,
              backgroundColor: colors.background,
              fontFamily: 'Inter',
            },
          ]}
        >
          {label}
        </Text>
        <View
          style={[
            styles.line,
            { backgroundColor: colors.border },
          ]}
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.simpleLine,
        {
          backgroundColor: colors.border,
          marginVertical: verticalSpacing,
        },
        style,
      ]}
      accessibilityRole="separator"
    />
  );
}

const styles = StyleSheet.create({
  labelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  line: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  label: {
    paddingHorizontal: 12,
    fontSize: 13,
    fontWeight: '500',
  },
  simpleLine: {
    height: StyleSheet.hairlineWidth,
  },
});
