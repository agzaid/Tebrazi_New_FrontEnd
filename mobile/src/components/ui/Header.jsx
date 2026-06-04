import React from 'react';
import { View, Text, Pressable, StyleSheet, I18nManager } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../theme';

export default function Header({
  title,
  subtitle,
  showBack = false,
  onBack,
  rightAction,
  large = false,
  style,
  accessibilityLabel,
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const isRTL = I18nManager.isRTL;

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      router.back();
    }
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          borderBottomColor: large ? 'transparent' : colors.border,
          borderBottomWidth: large ? 0 : StyleSheet.hairlineWidth,
          paddingBottom: large ? 8 : 12,
        },
        style,
      ]}
      accessibilityRole="header"
      accessibilityLabel={accessibilityLabel || title}
    >
      <View style={styles.row}>
        {showBack && (
          <Pressable
            onPress={handleBack}
            style={({ pressed }) => [
              styles.backButton,
              { opacity: pressed ? 0.6 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text
              style={[
                styles.backArrow,
                {
                  color: colors.text,
                  transform: [{ scaleX: isRTL ? -1 : 1 }],
                },
              ]}
            >
              ←
            </Text>
          </Pressable>
        )}

        <View style={styles.titleContainer}>
          <Text
            style={[
              large ? styles.titleLarge : styles.title,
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
              numberOfLines={1}
            >
              {subtitle}
            </Text>
          )}
        </View>

        {rightAction ? (
          <View style={styles.rightAction}>{rightAction}</View>
        ) : (
          showBack && <View style={styles.backPlaceholder} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  backPlaceholder: {
    width: 40,
  },
  backArrow: {
    fontSize: 24,
    fontWeight: '600',
  },
  titleContainer: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    lineHeight: 24,
  },
  titleLarge: {
    fontSize: 28,
    fontWeight: '700',
    lineHeight: 34,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    marginTop: 2,
  },
  rightAction: {
    marginLeft: 8,
  },
});
