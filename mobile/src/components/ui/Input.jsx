import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Pressable,
  I18nManager,
} from 'react-native';
import { useTheme } from '../../theme';

export default function Input({
  label,
  placeholder,
  value,
  onChangeText,
  error,
  helper,
  secureTextEntry = false,
  leftIcon,
  rightIcon,
  multiline = false,
  disabled = false,
  keyboardType,
  autoCapitalize,
  autoComplete,
  returnKeyType,
  onSubmitEditing,
  maxLength,
  numberOfLines = 1,
  style,
  inputStyle,
  accessibilityLabel,
  accessibilityHint,
  ...rest
}) {
  const { colors, radius } = useTheme();
  const [isFocused, setIsFocused] = useState(false);

  const handleFocus = useCallback(() => setIsFocused(true), []);
  const handleBlur = useCallback(() => setIsFocused(false), []);

  const borderColor = error
    ? colors.danger
    : isFocused
      ? colors.primary
      : colors.border;

  const isRTL = I18nManager.isRTL;

  return (
    <View style={[styles.container, style]}>
      {label && (
        <Text
          style={[
            styles.label,
            {
              color: error ? colors.danger : colors.text,
              fontFamily: 'Inter',
              textAlign: isRTL ? 'right' : 'left',
            },
          ]}
        >
          {label}
        </Text>
      )}

      <View
        style={[
          styles.inputWrapper,
          {
            backgroundColor: disabled ? colors.hover : colors.inputBg,
            borderColor,
            borderRadius: radius.md,
            borderWidth: isFocused ? 2 : 1,
            // Compensate padding for thicker border on focus
            padding: isFocused ? 0 : 1,
          },
          multiline && { minHeight: (numberOfLines || 3) * 22 + 24, alignItems: 'flex-start' },
        ]}
      >
        {leftIcon && (
          <View style={[styles.iconContainer, styles.iconLeft]}>
            {leftIcon}
          </View>
        )}

        <TextInput
          style={[
            styles.input,
            {
              color: colors.text,
              fontFamily: 'Inter',
              fontSize: 16,
              textAlign: isRTL ? 'right' : 'left',
              writingDirection: isRTL ? 'rtl' : 'ltr',
            },
            leftIcon && { paddingLeft: 0 },
            rightIcon && { paddingRight: 0 },
            multiline && {
              textAlignVertical: 'top',
              paddingTop: 12,
              minHeight: (numberOfLines || 3) * 22,
            },
            disabled && { opacity: 0.5 },
            inputStyle,
          ]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          secureTextEntry={secureTextEntry}
          multiline={multiline}
          editable={!disabled}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          maxLength={maxLength}
          numberOfLines={multiline ? numberOfLines : 1}
          onFocus={handleFocus}
          onBlur={handleBlur}
          accessibilityLabel={accessibilityLabel || label}
          accessibilityHint={accessibilityHint}
          accessibilityState={{ disabled }}
          selectionColor={colors.primary}
          {...rest}
        />

        {rightIcon && (
          <View style={[styles.iconContainer, styles.iconRight]}>
            {rightIcon}
          </View>
        )}
      </View>

      {(error || helper) && (
        <Text
          style={[
            styles.helperText,
            {
              color: error ? colors.danger : colors.textMuted,
              textAlign: isRTL ? 'right' : 'left',
            },
          ]}
          accessibilityRole={error ? 'alert' : undefined}
        >
          {error || helper}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    lineHeight: 22,
  },
  iconContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  iconLeft: {},
  iconRight: {},
  helperText: {
    fontSize: 12,
    fontFamily: 'Inter',
    marginTop: 4,
    lineHeight: 16,
  },
});
