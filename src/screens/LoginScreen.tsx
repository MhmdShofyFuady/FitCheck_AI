import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Eye, EyeOff } from 'lucide-react-native';
import { AuthStackParamList } from '../navigation/types';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { Pill } from '../components/ui';
import { theme } from '../theme';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

const FC_MONOGRAM = require('../../assets/icon.png');

function formatLoginError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Email atau password salah. Pastikan Anda sudah mendaftar dan memasukkan data dengan benar.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email belum dikonfirmasi. Silakan cek kotak masuk (atau folder spam) email Anda.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Terlalu banyak percobaan masuk. Tunggu beberapa saat lalu coba lagi.';
  }
  return message;
}

export default function LoginScreen({ navigation, route }: Props) {
  const { enterDemoMode } = useAuth();
  const [email, setEmail] = useState(route.params?.prefillEmail ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (route.params?.prefillEmail) {
      setEmail(route.params.prefillEmail);
    }
  }, [route.params?.prefillEmail]);

  const validate = () => {
    if (!email.trim() || !password) {
      Alert.alert('Input Belum Lengkap', 'Masukkan email dan password terlebih dahulu.');
      return false;
    }
    return true;
  };

  const handleSignIn = async () => {
    if (!validate()) return;
    if (!isSupabaseConfigured) {
      Alert.alert(
        'Supabase Belum Dikonfigurasi',
        'Isi EXPO_PUBLIC_SUPABASE_URL & EXPO_PUBLIC_SUPABASE_ANON_KEY di .env atau gunakan Mode Demo.'
      );
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    setBusy(false);
    if (error) {
      Alert.alert('Gagal Masuk', formatLoginError(error.message));
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroBlock}>
          <View style={styles.logoCard}>
            <Image
              source={FC_MONOGRAM}
              style={styles.monogramImage}
              resizeMode="contain"
            />
          </View>

          <Text style={styles.wordmarkText}>FitCheck</Text>
          <Text style={styles.tagline}>
            Virtual Closet & AI Fitting Studio
          </Text>
        </View>

        <View style={styles.formCard}>
          <View style={styles.formWell}>
            <TextInput
              style={styles.input}
              placeholder="Email"
              placeholderTextColor={theme.colors.muted}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />

            <View style={styles.passwordWrap}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Password (min. 6 karakter)"
                placeholderTextColor={theme.colors.muted}
                secureTextEntry={!showPassword}
                autoComplete="password"
                value={password}
                onChangeText={setPassword}
              />
              <Pressable
                hitSlop={10}
                onPress={() => setShowPassword((prev) => !prev)}
                style={styles.eyeBtn}
                accessibilityLabel={
                  showPassword ? 'Sembunyikan password' : 'Tampilkan password'
                }
              >
                {showPassword ? (
                  <EyeOff size={18} strokeWidth={1.8} color={theme.colors.muted} />
                ) : (
                  <Eye size={18} strokeWidth={1.8} color={theme.colors.muted} />
                )}
              </Pressable>
            </View>

            <Pill
              variant="primary"
              label="Masuk"
              loading={busy}
              disabled={busy}
              onPress={handleSignIn}
            />

            <View style={styles.secondaryRow}>
              <Pill
                variant="chip"
                label="Daftar akun"
                disabled={busy}
                onPress={() => navigation.navigate('Register')}
                style={styles.halfPill}
              />
              <Pill
                variant="chip"
                label="Mode Demo"
                disabled={busy}
                onPress={() => enterDemoMode(email.trim() || 'demo@fitcheck.ai')}
                style={styles.halfPill}
              />
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.canvas,
  },
  container: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 84,
    paddingBottom: 40,
  },
  heroBlock: {
    alignItems: 'center',
  },
  logoCard: {
    padding: 6,
    borderRadius: 28,
    backgroundColor: theme.colors.card,
    marginBottom: 18,
    ...theme.shadow,
  },
  monogramImage: {
    width: 96,
    height: 96,
    borderRadius: 22,
  },
  wordmarkText: {
    fontFamily: theme.font,
    fontSize: 32,
    fontWeight: '700',
    color: theme.colors.ink,
    letterSpacing: -0.6,
  },
  tagline: {
    fontFamily: theme.font,
    color: theme.colors.muted,
    fontSize: 15,
    fontWeight: '400',
    marginTop: 6,
    textAlign: 'center',
  },
  formCard: {
    padding: 6,
    borderRadius: theme.radius.card,
    backgroundColor: theme.colors.card,
    ...theme.shadow,
  },
  formWell: {
    backgroundColor: theme.colors.well,
    borderRadius: theme.radius.tile,
    padding: 16,
    gap: 12,
  },
  input: {
    fontFamily: theme.font,
    borderRadius: theme.radius.input,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: theme.colors.ink,
    backgroundColor: theme.colors.card,
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: theme.radius.input,
    backgroundColor: theme.colors.card,
    paddingRight: 12,
  },
  passwordInput: {
    flex: 1,
    fontFamily: theme.font,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: theme.colors.ink,
  },
  eyeBtn: {
    padding: 4,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  halfPill: {
    flex: 1,
    height: 44,
  },
});
