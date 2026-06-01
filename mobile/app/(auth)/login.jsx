import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, Link } from 'expo-router';
import { useAuth } from '../../src/contexts/AuthContext';

const COLORS = {
  primary: '#E0AA3E',
  primaryDark: '#B8892F',
  background: '#0F0F0F',
  surface: '#1C1C1C',
  inputBg: '#0F0F0F',
  textMain: '#F2F3EC',
  textMuted: '#888888',
  border: '#333333',
  danger: '#EF4444',
  accent: '#2CA58D',
};

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [show2FA, setShow2FA] = useState(false);
  const [twoFACode, setTwoFACode] = useState('');
  const [tempToken, setTempToken] = useState('');

  const passwordRef = useRef(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 800,
      useNativeDriver: true,
    }).start();
  }, []);

  const handleLogin = async () => {
    setError('');

    if (!email.trim()) {
      setError('Please enter your email or phone number');
      return;
    }
    if (!password.trim()) {
      setError('Please enter your password');
      return;
    }

    setLoading(true);
    try {
      const result = await login(email.trim(), password);

      if (result?.requires2FA) {
        setTempToken(result.tempToken || '');
        setShow2FA(true);
        setLoading(false);
        return;
      }

      router.replace('/(tabs)');
    } catch (err) {
      const message =
        err?.response?.data?.message ||
        err?.message ||
        'Login failed. Please check your credentials.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handle2FASubmit = async () => {
    if (!twoFACode.trim() || twoFACode.length < 6) {
      setError('Please enter a valid 6-digit code');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await login(email.trim(), password, twoFACode.trim(), tempToken);
      router.replace('/(tabs)');
    } catch (err) {
      const message =
        err?.response?.data?.message ||
        err?.message ||
        'Invalid verification code. Please try again.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Gold accent line */}
          <View style={styles.accentLine} />

          <Animated.View style={[styles.content, { opacity: fadeAnim }]}>
            {/* Logo / Brand */}
            <View style={styles.brandContainer}>
              <View style={styles.logoMark}>
                <Text style={styles.logoIcon}>⬡</Text>
              </View>
              <Text style={styles.brandName}>TEBRAZI</Text>
              <Text style={styles.tagline}>Connected Medicine</Text>
            </View>

            {/* Error message */}
            {error ? (
              <View style={styles.errorContainer}>
                <Text style={styles.errorIcon}>⚠</Text>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {!show2FA ? (
              <>
                {/* Email / Phone input */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Email or Phone</Text>
                  <View style={styles.inputWrapper}>
                    <Text style={styles.inputIcon}>✉</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Enter your email or phone"
                      placeholderTextColor={COLORS.textMuted}
                      value={email}
                      onChangeText={setEmail}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      returnKeyType="next"
                      onSubmitEditing={() => passwordRef.current?.focus()}
                      selectionColor={COLORS.primary}
                    />
                  </View>
                </View>

                {/* Password input */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Password</Text>
                  <View style={styles.inputWrapper}>
                    <Text style={styles.inputIcon}>🔒</Text>
                    <TextInput
                      ref={passwordRef}
                      style={styles.input}
                      placeholder="Enter your password"
                      placeholderTextColor={COLORS.textMuted}
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      returnKeyType="go"
                      onSubmitEditing={handleLogin}
                      selectionColor={COLORS.primary}
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword(!showPassword)}
                      style={styles.eyeButton}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Text style={styles.eyeIcon}>
                        {showPassword ? '👁' : '👁‍🗨'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Forgot password */}
                <Link href="/(auth)/forgot-password" asChild>
                  <TouchableOpacity style={styles.forgotButton}>
                    <Text style={styles.forgotText}>Forgot Password?</Text>
                  </TouchableOpacity>
                </Link>

                {/* Login button */}
                <TouchableOpacity
                  style={[styles.loginButton, loading && styles.loginButtonDisabled]}
                  onPress={handleLogin}
                  disabled={loading}
                  activeOpacity={0.8}
                >
                  {loading ? (
                    <ActivityIndicator color={COLORS.background} size="small" />
                  ) : (
                    <Text style={styles.loginButtonText}>Sign In</Text>
                  )}
                </TouchableOpacity>

                {/* Divider */}
                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>or</Text>
                  <View style={styles.dividerLine} />
                </View>

                {/* Sign up link */}
                <Link href="/(auth)/signup" asChild>
                  <TouchableOpacity style={styles.signupButton}>
                    <Text style={styles.signupText}>
                      Don't have an account?{' '}
                      <Text style={styles.signupLink}>Sign Up</Text>
                    </Text>
                  </TouchableOpacity>
                </Link>
              </>
            ) : (
              /* 2FA Section */
              <>
                <View style={styles.twoFAHeader}>
                  <Text style={styles.twoFATitle}>Two-Factor Authentication</Text>
                  <Text style={styles.twoFASubtitle}>
                    Enter the 6-digit code from your authenticator app
                  </Text>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Verification Code</Text>
                  <View style={styles.inputWrapper}>
                    <Text style={styles.inputIcon}>🔐</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="000000"
                      placeholderTextColor={COLORS.textMuted}
                      value={twoFACode}
                      onChangeText={setTwoFACode}
                      keyboardType="number-pad"
                      maxLength={6}
                      autoFocus
                      returnKeyType="go"
                      onSubmitEditing={handle2FASubmit}
                      selectionColor={COLORS.primary}
                    />
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.loginButton, loading && styles.loginButtonDisabled]}
                  onPress={handle2FASubmit}
                  disabled={loading}
                  activeOpacity={0.8}
                >
                  {loading ? (
                    <ActivityIndicator color={COLORS.background} size="small" />
                  ) : (
                    <Text style={styles.loginButtonText}>Verify</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.signupButton}
                  onPress={() => {
                    setShow2FA(false);
                    setTwoFACode('');
                    setError('');
                  }}
                >
                  <Text style={styles.signupText}>
                    ← Back to login
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingBottom: 40,
  },
  accentLine: {
    height: 3,
    width: 60,
    backgroundColor: COLORS.primary,
    alignSelf: 'center',
    borderRadius: 2,
    marginTop: 20,
    marginBottom: 10,
  },
  content: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  brandContainer: {
    alignItems: 'center',
    marginBottom: 48,
    marginTop: 20,
  },
  logoMark: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  logoIcon: {
    fontSize: 28,
    color: COLORS.primary,
  },
  brandName: {
    fontSize: 32,
    fontFamily: 'Outfit-Bold',
    color: COLORS.primary,
    letterSpacing: 6,
    marginBottom: 6,
  },
  tagline: {
    fontSize: 14,
    fontFamily: 'Inter',
    color: COLORS.textMuted,
    letterSpacing: 2,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 20,
  },
  errorIcon: {
    fontSize: 16,
    marginRight: 10,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
    fontFamily: 'Inter',
    flex: 1,
  },
  inputGroup: {
    marginBottom: 18,
  },
  inputLabel: {
    fontSize: 13,
    fontFamily: 'Inter-Medium',
    color: COLORS.textMuted,
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 52,
  },
  inputIcon: {
    fontSize: 16,
    marginRight: 10,
    opacity: 0.6,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Inter',
    color: COLORS.textMain,
    height: '100%',
  },
  eyeButton: {
    padding: 4,
  },
  eyeIcon: {
    fontSize: 18,
    opacity: 0.6,
  },
  forgotButton: {
    alignSelf: 'flex-end',
    marginBottom: 28,
    marginTop: -4,
  },
  forgotText: {
    fontSize: 13,
    fontFamily: 'Inter-Medium',
    color: COLORS.primary,
  },
  loginButton: {
    backgroundColor: COLORS.primary,
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  loginButtonDisabled: {
    opacity: 0.7,
  },
  loginButtonText: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: COLORS.background,
    letterSpacing: 0.5,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 28,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontFamily: 'Inter',
    marginHorizontal: 16,
  },
  signupButton: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  signupText: {
    fontSize: 14,
    fontFamily: 'Inter',
    color: COLORS.textMuted,
  },
  signupLink: {
    color: COLORS.primary,
    fontFamily: 'Inter-SemiBold',
  },
  twoFAHeader: {
    alignItems: 'center',
    marginBottom: 28,
  },
  twoFATitle: {
    fontSize: 20,
    fontFamily: 'Outfit-SemiBold',
    color: COLORS.textMain,
    marginBottom: 8,
  },
  twoFASubtitle: {
    fontSize: 14,
    fontFamily: 'Inter',
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
});
