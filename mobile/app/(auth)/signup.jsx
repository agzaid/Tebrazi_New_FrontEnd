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
import axios from 'axios';

const API_BASE = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5000';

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
  success: '#10B981',
};

export default function SignupScreen() {
  const router = useRouter();
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const [form, setForm] = useState({
    displayName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    userType: 'patient',
    agreedToTerms: false,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const emailRef = useRef(null);
  const phoneRef = useRef(null);
  const passwordRef = useRef(null);
  const confirmRef = useRef(null);

  React.useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 800,
      useNativeDriver: true,
    }).start();
  }, []);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: '' }));
    }
    if (error) setError('');
  };

  const validate = () => {
    const errors = {};

    if (!form.displayName.trim()) errors.displayName = 'Name is required';
    if (!form.email.trim()) {
      errors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(form.email)) {
      errors.email = 'Enter a valid email';
    }
    if (form.phone && !/^\+?[\d\s-]{7,15}$/.test(form.phone.trim())) {
      errors.phone = 'Enter a valid phone number';
    }
    if (!form.password) {
      errors.password = 'Password is required';
    } else if (form.password.length < 8) {
      errors.password = 'Password must be at least 8 characters';
    }
    if (form.password !== form.confirmPassword) {
      errors.confirmPassword = 'Passwords do not match';
    }
    if (!form.agreedToTerms) {
      errors.terms = 'You must agree to the terms';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSignup = async () => {
    if (!validate()) return;

    setLoading(true);
    setError('');

    try {
      await axios.post(`${API_BASE}/api/auth/register`, {
        displayName: form.displayName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim() || undefined,
        password: form.password,
        userType: form.userType,
      });

      router.replace('/(auth)/login');
    } catch (err) {
      const message =
        err?.response?.data?.message ||
        err?.message ||
        'Registration failed. Please try again.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const renderInput = (
    label,
    key,
    placeholder,
    icon,
    options = {}
  ) => (
    <View style={styles.inputGroup}>
      <Text style={styles.inputLabel}>{label}</Text>
      <View
        style={[
          styles.inputWrapper,
          fieldErrors[key] && styles.inputWrapperError,
        ]}
      >
        <Text style={styles.inputIcon}>{icon}</Text>
        <TextInput
          ref={options.ref}
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor={COLORS.textMuted}
          value={form[key]}
          onChangeText={(val) => updateField(key, val)}
          autoCapitalize={options.autoCapitalize || 'none'}
          autoCorrect={false}
          keyboardType={options.keyboardType || 'default'}
          secureTextEntry={options.secureTextEntry || false}
          returnKeyType={options.returnKeyType || 'next'}
          onSubmitEditing={options.onSubmitEditing}
          selectionColor={COLORS.primary}
        />
        {options.rightElement}
      </View>
      {fieldErrors[key] ? (
        <Text style={styles.fieldError}>{fieldErrors[key]}</Text>
      ) : null}
    </View>
  );

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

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
          {/* Gold accent */}
          <View style={styles.accentLine} />

          <Animated.View style={[styles.content, { opacity: fadeAnim }]}>
            {/* Header */}
            <View style={styles.headerContainer}>
              <Text style={styles.headerTitle}>Create Account</Text>
              <Text style={styles.headerSubtitle}>
                Join Tebrazi and experience connected medicine
              </Text>
            </View>

            {/* Error */}
            {error ? (
              <View style={styles.errorContainer}>
                <Text style={styles.errorIcon}>⚠</Text>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {/* User type selector */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>I am a</Text>
              <View style={styles.typeRow}>
                <TouchableOpacity
                  style={[
                    styles.typeButton,
                    form.userType === 'patient' && styles.typeButtonActive,
                  ]}
                  onPress={() => updateField('userType', 'patient')}
                  activeOpacity={0.8}
                >
                  <Text style={styles.typeEmoji}>🩺</Text>
                  <Text
                    style={[
                      styles.typeText,
                      form.userType === 'patient' && styles.typeTextActive,
                    ]}
                  >
                    Patient
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.typeButton,
                    form.userType === 'physician' && styles.typeButtonActive,
                  ]}
                  onPress={() => updateField('userType', 'physician')}
                  activeOpacity={0.8}
                >
                  <Text style={styles.typeEmoji}>👨‍⚕️</Text>
                  <Text
                    style={[
                      styles.typeText,
                      form.userType === 'physician' && styles.typeTextActive,
                    ]}
                  >
                    Physician
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Form fields */}
            {renderInput('Full Name', 'displayName', 'Enter your full name', '👤', {
              autoCapitalize: 'words',
              onSubmitEditing: () => emailRef.current?.focus(),
            })}

            {renderInput('Email', 'email', 'you@example.com', '✉', {
              ref: emailRef,
              keyboardType: 'email-address',
              onSubmitEditing: () => phoneRef.current?.focus(),
            })}

            {renderInput('Phone (optional)', 'phone', '+1 (555) 000-0000', '📱', {
              ref: phoneRef,
              keyboardType: 'phone-pad',
              onSubmitEditing: () => passwordRef.current?.focus(),
            })}

            {/* Password field */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Password</Text>
              <View
                style={[
                  styles.inputWrapper,
                  fieldErrors.password && styles.inputWrapperError,
                ]}
              >
                <Text style={styles.inputIcon}>🔒</Text>
                <TextInput
                  ref={passwordRef}
                  style={styles.input}
                  placeholder="Minimum 8 characters"
                  placeholderTextColor={COLORS.textMuted}
                  value={form.password}
                  onChangeText={(val) => updateField('password', val)}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  returnKeyType="next"
                  onSubmitEditing={() => confirmRef.current?.focus()}
                  selectionColor={COLORS.primary}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeButton}
                >
                  <Text style={styles.eyeIcon}>{showPassword ? '👁' : '👁‍🗨'}</Text>
                </TouchableOpacity>
              </View>
              {fieldErrors.password ? (
                <Text style={styles.fieldError}>{fieldErrors.password}</Text>
              ) : null}
            </View>

            {/* Confirm password */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Confirm Password</Text>
              <View
                style={[
                  styles.inputWrapper,
                  fieldErrors.confirmPassword && styles.inputWrapperError,
                ]}
              >
                <Text style={styles.inputIcon}>🔒</Text>
                <TextInput
                  ref={confirmRef}
                  style={styles.input}
                  placeholder="Repeat your password"
                  placeholderTextColor={COLORS.textMuted}
                  value={form.confirmPassword}
                  onChangeText={(val) => updateField('confirmPassword', val)}
                  secureTextEntry={!showConfirm}
                  autoCapitalize="none"
                  returnKeyType="go"
                  onSubmitEditing={handleSignup}
                  selectionColor={COLORS.primary}
                />
                <TouchableOpacity
                  onPress={() => setShowConfirm(!showConfirm)}
                  style={styles.eyeButton}
                >
                  <Text style={styles.eyeIcon}>{showConfirm ? '👁' : '👁‍🗨'}</Text>
                </TouchableOpacity>
              </View>
              {fieldErrors.confirmPassword ? (
                <Text style={styles.fieldError}>{fieldErrors.confirmPassword}</Text>
              ) : null}
            </View>

            {/* Terms */}
            <TouchableOpacity
              style={styles.termsRow}
              onPress={() => updateField('agreedToTerms', !form.agreedToTerms)}
              activeOpacity={0.7}
            >
              <View
                style={[
                  styles.checkbox,
                  form.agreedToTerms && styles.checkboxChecked,
                ]}
              >
                {form.agreedToTerms && <Text style={styles.checkMark}>✓</Text>}
              </View>
              <Text style={styles.termsText}>
                I agree to the{' '}
                <Text style={styles.termsLink}>Terms of Service</Text> and{' '}
                <Text style={styles.termsLink}>Privacy Policy</Text>
              </Text>
            </TouchableOpacity>
            {fieldErrors.terms ? (
              <Text style={[styles.fieldError, { marginTop: -8, marginBottom: 16 }]}>
                {fieldErrors.terms}
              </Text>
            ) : null}

            {/* Sign up button */}
            <TouchableOpacity
              style={[styles.signupBtn, loading && styles.signupBtnDisabled]}
              onPress={handleSignup}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color={COLORS.background} size="small" />
              ) : (
                <Text style={styles.signupBtnText}>Create Account</Text>
              )}
            </TouchableOpacity>

            {/* Login link */}
            <Link href="/(auth)/login" asChild>
              <TouchableOpacity style={styles.loginLink}>
                <Text style={styles.loginLinkText}>
                  Already have an account?{' '}
                  <Text style={styles.loginLinkBold}>Sign In</Text>
                </Text>
              </TouchableOpacity>
            </Link>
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
    paddingHorizontal: 28,
    paddingBottom: 40,
    paddingTop: 10,
  },
  accentLine: {
    height: 3,
    width: 60,
    backgroundColor: COLORS.primary,
    alignSelf: 'center',
    borderRadius: 2,
    marginTop: 10,
    marginBottom: 10,
  },
  content: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  headerContainer: {
    alignItems: 'center',
    marginBottom: 32,
    marginTop: 8,
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: 'Outfit-Bold',
    color: COLORS.primary,
    letterSpacing: 1,
    marginBottom: 6,
  },
  headerSubtitle: {
    fontSize: 14,
    fontFamily: 'Inter',
    color: COLORS.textMuted,
    textAlign: 'center',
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
    marginBottom: 16,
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
    height: 50,
  },
  inputWrapperError: {
    borderColor: COLORS.danger,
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
  fieldError: {
    color: COLORS.danger,
    fontSize: 12,
    fontFamily: 'Inter',
    marginTop: 4,
    marginLeft: 4,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 12,
  },
  typeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 14,
    gap: 8,
  },
  typeButtonActive: {
    borderColor: COLORS.primary,
    backgroundColor: 'rgba(224, 170, 62, 0.08)',
  },
  typeEmoji: {
    fontSize: 18,
  },
  typeText: {
    fontSize: 15,
    fontFamily: 'Inter-Medium',
    color: COLORS.textMuted,
  },
  typeTextActive: {
    color: COLORS.primary,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 24,
    marginTop: 4,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primary,
  },
  checkMark: {
    color: COLORS.background,
    fontSize: 14,
    fontWeight: '700',
  },
  termsText: {
    flex: 1,
    fontSize: 13,
    fontFamily: 'Inter',
    color: COLORS.textMuted,
    lineHeight: 20,
  },
  termsLink: {
    color: COLORS.primary,
    fontFamily: 'Inter-Medium',
  },
  signupBtn: {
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
  signupBtnDisabled: {
    opacity: 0.7,
  },
  signupBtnText: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: COLORS.background,
    letterSpacing: 0.5,
  },
  loginLink: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  loginLinkText: {
    fontSize: 14,
    fontFamily: 'Inter',
    color: COLORS.textMuted,
  },
  loginLinkBold: {
    color: COLORS.primary,
    fontFamily: 'Inter-SemiBold',
  },
});
