import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { useTheme } from '../../theme';

export default function LoadingScreen({
  message,
  style,
}) {
  const { colors } = useTheme();

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background },
        style,
      ]}
      accessibilityRole="progressbar"
      accessibilityLabel={message || 'Loading'}
    >
      <ActivityIndicator
        size="large"
        color={colors.primary}
      />
      {message && (
        <Text
          style={[
            styles.message,
            {
              color: colors.textMuted,
              fontFamily: 'Inter',
            },
          ]}
        >
          {message}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    marginTop: 16,
    textAlign: 'center',
  },
});
