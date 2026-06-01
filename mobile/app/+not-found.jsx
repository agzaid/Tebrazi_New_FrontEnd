import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link } from 'expo-router';

const COLORS = {
  primary: '#E0AA3E',
  background: '#0F0F0F',
  surface: '#1C1C1C',
  textMain: '#F2F3EC',
  textMuted: '#888888',
  border: '#333333',
};

export default function NotFoundScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.code}>404</Text>
        <View style={styles.accentLine} />
        <Text style={styles.title}>Page Not Found</Text>
        <Text style={styles.subtitle}>
          The page you're looking for doesn't exist or has been moved.
        </Text>
        <Link href="/" asChild>
          <TouchableOpacity style={styles.button} activeOpacity={0.8}>
            <Text style={styles.buttonText}>Go Home</Text>
          </TouchableOpacity>
        </Link>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
  },
  code: {
    fontSize: 72,
    fontFamily: 'Outfit-Bold',
    color: COLORS.primary,
    letterSpacing: 4,
    marginBottom: 8,
  },
  accentLine: {
    height: 3,
    width: 40,
    backgroundColor: COLORS.primary,
    borderRadius: 2,
    marginBottom: 20,
  },
  title: {
    fontSize: 22,
    fontFamily: 'Outfit-SemiBold',
    color: COLORS.textMain,
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: 'Inter',
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 36,
  },
  button: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingHorizontal: 32,
    paddingVertical: 14,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  buttonText: {
    fontSize: 15,
    fontFamily: 'Inter-SemiBold',
    color: COLORS.background,
    letterSpacing: 0.5,
  },
});
