import React from 'react';
import { View, Text, Pressable, StyleSheet, I18nManager } from 'react-native';
import { useTheme } from '../../theme';

export default function SectionHeader({
  title,
  actionLabel,
  onAction,
  style,
}) {
  const { colors } = useTheme();
  const isRTL = I18nManager.isRTL;

  return (
    <View
      style={[
        styles.container,
        style,
      ]}
    >
      <Text
        style={[
          styles.title,
          {
            color: colors.text,
            fontFamily: 'Outfit',
            textAlign: isRTL ? 'right' : 'left',
          },
        ]}
        numberOfLines={1}
      >
        {title}
      </Text>

      {actionLabel && onAction && (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          style={({ pressed }) => [
            { opacity: pressed ? 0.6 : 1 },
          ]}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text
            style={[
              styles.action,
              {
                color: colors.primary,
                fontFamily: 'Inter',
              },
            ]}
            numberOfLines={1}
          >
            {actionLabel}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    lineHeight: 24,
    flex: 1,
  },
  action: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
    marginLeft: 12,
  },
});
