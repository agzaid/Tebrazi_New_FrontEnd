import React, { useRef, useCallback } from 'react';
import {
  Pressable,
  Text,
  ActivityIndicator,
  StyleSheet,
  Animated,
  View,
  I18nManager,
} from 'react-native';
import { useTheme } from '../../theme';

const VARIANTS = {
  primary: (colors) => ({
    bg: colors.primary,
    bgPressed: colors.primaryDark,
    text: '#0F0F0F',
    border: 'transparent',
  }),
  secondary: (colors) => ({
    bg: colors.surface,
    bgPressed: colors.hover,
    text: colors.text,
    border: colors.border,
  }),
  danger: (colors) => ({
    bg: colors.danger,
    bgPressed: '#DC2626',
    text: '#FFFFFF',
    border: 'transparent',
  }),
  outline: (colors) => ({
    bg: 'transparent',
    bgPressed: colors.hover,
    text: colors.primary,
    border: colors.primary,
  }),
  ghost: (colors) => ({
    bg: 'transparent',
    bgPressed: colors.hover,
    text: colors.text,
    border: 'transparent',
  }),
};

const SIZES = {
  sm: { paddingVertical: 8, paddingHorizontal: 14, fontSize: 13, iconSize: 16, radius: 6 },
  md: { paddingVertical: 12, paddingHorizontal: 20, fontSize: 15, iconSize: 18, radius: 8 },
  lg: { paddingVertical: 16, paddingHorizontal: 28, fontSize: 17, iconSize: 22, radius: 10 },
};

export default function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  iconLeft,
  iconRight,
  style,
  textStyle,
  fullWidth = false,
  accessibilityLabel,
  accessibilityHint,
  ...rest
}) {
  const { colors, radius } = useTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const variantColors = (VARIANTS[variant] || VARIANTS.primary)(colors);
  const sizeConfig = SIZES[size] || SIZES.md;
  const isDisabled = disabled || loading;

  const onPressIn = useCallback(() => {
    Animated.spring(scaleAnim, {
      toValue: 0.96,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();
  }, [scaleAnim]);

  const onPressOut = useCallback(() => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();
  }, [scaleAnim]);

  const isRTL = I18nManager.isRTL;

  // Swap icon positions in RTL
  const leftIcon = isRTL ? iconRight : iconLeft;
  const rightIcon = isRTL ? iconLeft : iconRight;

  return (
    <Animated.View
      style={[
        { transform: [{ scale: scaleAnim }] },
        fullWidth && styles.fullWidth,
      ]}
    >
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || title}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        style={({ pressed }) => [
          styles.base,
          {
            backgroundColor: pressed ? variantColors.bgPressed : variantColors.bg,
            borderColor: variantColors.border,
            paddingVertical: sizeConfig.paddingVertical,
            paddingHorizontal: sizeConfig.paddingHorizontal,
            borderRadius: sizeConfig.radius,
            opacity: isDisabled ? 0.5 : 1,
          },
          fullWidth && styles.fullWidth,
          style,
        ]}
        {...rest}
      >
        <View style={styles.content}>
          {loading ? (
            <ActivityIndicator
              size="small"
              color={variantColors.text}
              style={styles.loader}
            />
          ) : (
            <>
              {leftIcon && (
                <View style={styles.iconLeft}>{leftIcon}</View>
              )}
              <Text
                style={[
                  styles.text,
                  {
                    color: variantColors.text,
                    fontSize: sizeConfig.fontSize,
                    fontFamily: 'Inter',
                    fontWeight: '600',
                  },
                  textStyle,
                ]}
                numberOfLines={1}
              >
                {title}
              </Text>
              {rightIcon && (
                <View style={styles.iconRight}>{rightIcon}</View>
              )}
            </>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullWidth: {
    width: '100%',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    textAlign: 'center',
  },
  iconLeft: {
    marginRight: 8,
  },
  iconRight: {
    marginLeft: 8,
  },
  loader: {
    marginVertical: 1,
  },
});
