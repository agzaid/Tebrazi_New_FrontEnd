import React, { useState, useCallback, useEffect, useRef } from 'react';
import { View, TextInput, Pressable, Text, StyleSheet, I18nManager } from 'react-native';
import { useTheme } from '../../theme';

export default function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search…',
  onClear,
  autoFocus = false,
  style,
  accessibilityLabel,
}) {
  const { colors, radius } = useTheme();
  const [localValue, setLocalValue] = useState(value || '');
  const [isFocused, setIsFocused] = useState(false);
  const debounceRef = useRef(null);
  const isRTL = I18nManager.isRTL;

  // Sync external value changes
  useEffect(() => {
    if (value !== undefined && value !== localValue) {
      setLocalValue(value);
    }
  }, [value]);

  const handleChangeText = useCallback(
    (text) => {
      setLocalValue(text);

      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }

      debounceRef.current = setTimeout(() => {
        if (onChangeText) {
          onChangeText(text);
        }
      }, 300);
    },
    [onChangeText],
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, []);

  const handleClear = useCallback(() => {
    setLocalValue('');
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    if (onClear) {
      onClear();
    } else if (onChangeText) {
      onChangeText('');
    }
  }, [onClear, onChangeText]);

  const handleFocus = useCallback(() => setIsFocused(true), []);
  const handleBlur = useCallback(() => setIsFocused(false), []);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.inputBg,
          borderColor: isFocused ? colors.primary : colors.border,
          borderRadius: radius.round,
          borderWidth: isFocused ? 2 : 1,
          padding: isFocused ? 0 : 1,
        },
        style,
      ]}
    >
      <Text style={[styles.searchIcon, { color: colors.textMuted }]}>
        🔍
      </Text>

      <TextInput
        style={[
          styles.input,
          {
            color: colors.text,
            fontFamily: 'Inter',
            textAlign: isRTL ? 'right' : 'left',
            writingDirection: isRTL ? 'rtl' : 'ltr',
          },
        ]}
        value={localValue}
        onChangeText={handleChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        autoFocus={autoFocus}
        onFocus={handleFocus}
        onBlur={handleBlur}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        selectionColor={colors.primary}
        accessibilityLabel={accessibilityLabel || placeholder}
        accessibilityRole="search"
      />

      {localValue.length > 0 && (
        <Pressable
          onPress={handleClear}
          style={({ pressed }) => [
            styles.clearButton,
            { opacity: pressed ? 0.5 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={[styles.clearIcon, { color: colors.textMuted }]}>
            ✕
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
    minHeight: 44,
  },
  searchIcon: {
    fontSize: 14,
    paddingLeft: 14,
  },
  input: {
    flex: 1,
    fontSize: 16,
    paddingHorizontal: 10,
    paddingVertical: 10,
    lineHeight: 22,
  },
  clearButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  clearIcon: {
    fontSize: 14,
    fontWeight: '600',
  },
});
