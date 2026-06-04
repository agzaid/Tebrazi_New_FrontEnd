import React from 'react';
import { View, Text, Pressable, StyleSheet, I18nManager } from 'react-native';
import { useTheme } from '../../theme';

export default function ListItem({
  icon,
  title,
  subtitle,
  rightElement,
  showChevron = true,
  onPress,
  disabled = false,
  style,
  accessibilityLabel,
  accessibilityHint,
}) {
  const { colors } = useTheme();
  const isRTL = I18nManager.isRTL;

  const content = (
    <>
      {icon && <View style={styles.iconContainer}>{icon}</View>}

      <View style={styles.textContainer}>
        <Text
          style={[
            styles.title,
            {
              color: disabled ? colors.textMuted : colors.text,
              fontFamily: 'Inter',
              textAlign: isRTL ? 'right' : 'left',
            },
          ]}
          numberOfLines={1}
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
                textAlign: isRTL ? 'right' : 'left',
              },
            ]}
            numberOfLines={2}
          >
            {subtitle}
          </Text>
        )}
      </View>

      {rightElement && (
        <View style={styles.rightElement}>{rightElement}</View>
      )}

      {showChevron && (
        <Text
          style={[
            styles.chevron,
            {
              color: colors.textMuted,
              transform: [{ scaleX: isRTL ? -1 : 1 }],
            },
          ]}
        >
          ›
        </Text>
      )}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || title}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled }}
        style={({ pressed }) => [
          styles.container,
          {
            backgroundColor: pressed ? colors.hover : 'transparent',
            borderBottomColor: colors.border,
            opacity: disabled ? 0.5 : 1,
          },
          style,
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View
      style={[
        styles.container,
        {
          borderBottomColor: colors.border,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
      accessibilityLabel={accessibilityLabel || title}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconContainer: {
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textContainer: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 22,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    marginTop: 2,
  },
  rightElement: {
    marginLeft: 8,
  },
  chevron: {
    fontSize: 22,
    fontWeight: '300',
    marginLeft: 4,
  },
});
