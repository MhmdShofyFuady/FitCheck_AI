import React, { useState } from 'react';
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
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, Check, Eye, EyeOff, UserPlus } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthStackParamList } from '../navigation/types';
import { useAuth } from '../context/AuthContext';
import {
  isNetworkOrDnsError,
  mirrorCloudAccountLocally,
  registerLocalAccount,
  saveUserProfileLocal,
} from '../lib/localAccountStore';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { CircleButton, Pill, TopBar } from '../components/ui';
import { theme } from '../theme';

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>;

const FC_MONOGRAM = require('../../assets/icon.png');
const STORAGE_KEY = '@user_profile_measurements';
export const PRIVACY_CONSENT_KEY = '@fitcheck_privacy_consent_v1';

function formatAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('already registered') || lower.includes('already been registered')) {
    return 'Email ini sudah terdaftar. Silakan masuk menggunakan akun Anda.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password minimal harus terdiri dari 6 karakter.';
  }
  if (lower.includes('invalid email') || lower.includes('unable to validate email')) {
    return 'Format email tidak valid. Periksa kembali alamat email Anda.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Terlalu banyak percobaan pendaftaran. Silakan tunggu beberapa saat lalu coba lagi.';
  }
  return message;
}

export default function RegisterScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { signInWithLocalAccount } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Opsional: ukuran tubuh awal agar langsung tersimpan saat akun dibuat
  const [heightCm, setHeightCm] = useState('');
  const [chestCm, setChestCm] = useState('');
  const [agreedPrivacy, setAgreedPrivacy] = useState(true);

  const [busy, setBusy] = useState(false);

  const passwordsMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  const parseOptional = (val: string): number | null => {
    const n = parseFloat(val);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  const validate = () => {
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      Alert.alert('Nama Belum Diisi', 'Masukkan nama lengkap Anda terlebih dahulu.');
      return false;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      Alert.alert('Email Tidak Valid', 'Masukkan alamat email yang benar (contoh: nama@email.com).');
      return false;
    }
    if (password.length < 6) {
      Alert.alert('Password Terlalu Pendek', 'Password minimal harus 6 karakter.');
      return false;
    }
    if (password !== confirmPassword) {
      Alert.alert('Password Tidak Cocok', 'Konfirmasi password harus sama dengan password.');
      return false;
    }
    if (!agreedPrivacy) {
      Alert.alert(
        'Persetujuan Privasi Diperlukan',
        'Centang persetujuan pemrosesan foto & ukuran tubuh terlebih dahulu.'
      );
      return false;
    }
    return true;
  };

  const handleRegister = async () => {
    if (!validate()) return;
    await AsyncStorage.setItem(PRIVACY_CONSENT_KEY, 'true').catch(() => {});

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const parsedChest = parseOptional(chestCm);
    const parsedHeight = parseOptional(heightCm);
    const hasInitialBody = parsedChest !== null || parsedHeight !== null;

    const bodyPayload = {
      chest_cm: parsedChest,
      height_cm: parsedHeight,
      weight_kg: null,
      waist_cm: null,
      shoulder_cm: null,
      updated_at: new Date().toISOString(),
    };

    const registerOfflineFallback = async () => {
      const localAcc = await registerLocalAccount({
        email: trimmedEmail,
        password,
        fullName: trimmedName,
      });

      if (hasInitialBody) {
        await saveUserProfileLocal(localAcc.id, bodyPayload);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(bodyPayload)).catch(() => {});
      }

      signInWithLocalAccount(localAcc);
      Alert.alert(
        'Selamat Datang!',
        `Akun ${trimmedName} berhasil didaftarkan dan tersimpan permanen. Anda dapat masuk kembali kapan saja menggunakan email dan password ini.`
      );
    };

    setBusy(true);
    try {
      if (!isSupabaseConfigured) {
        await registerOfflineFallback();
        return;
      }

      let data: Awaited<ReturnType<typeof supabase.auth.signUp>>['data'] | null = null;
      let error: Awaited<ReturnType<typeof supabase.auth.signUp>>['error'] | null = null;

      try {
        const res = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: {
              full_name: trimmedName,
            },
          },
        });
        data = res.data;
        error = res.error;
      } catch (networkErr) {
        if (isNetworkOrDnsError(networkErr)) {
          await registerOfflineFallback();
          return;
        }
        throw networkErr;
      }

      if (error) {
        if (isNetworkOrDnsError(error.message)) {
          await registerOfflineFallback();
          return;
        }
        Alert.alert('Gagal Mendaftar', formatAuthError(error.message));
        return;
      }

      // Supabase mengembalikan identities kosong jika email sudah pernah terdaftar
      if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        Alert.alert(
          'Email Sudah Terdaftar',
          'Akun dengan email ini sudah terdaftar. Silakan masuk dengan email dan password Anda.',
          [
            {
              text: 'Ke Halaman Masuk',
              onPress: () => navigation.navigate('Login', { prefillEmail: trimmedEmail }),
            },
          ]
        );
        return;
      }

      if (data?.user) {
        await mirrorCloudAccountLocally({
          id: data.user.id,
          email: trimmedEmail,
          password,
          fullName: trimmedName,
        });
      }

      if (hasInitialBody) {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(bodyPayload)).catch(() => {});

        if (data?.user) {
          await saveUserProfileLocal(data.user.id, bodyPayload);
        }

        if (data?.session && data.user) {
          try {
            await supabase.from('profiles').upsert({
              id: data.user.id,
              ...bodyPayload,
            });
          } catch {}
        }
      }

      // Jika sesi langsung aktif, AuthContext otomatis mengarahkan ke MainTab
      if (data?.session) {
        Alert.alert(
          'Selamat Datang!',
          `Akun ${trimmedName} berhasil didaftarkan dan siap digunakan. Data Anda tersimpan di akun ini untuk login berikutnya.`
        );
      } else {
        // Jika verifikasi email aktif di pengaturan Supabase
        Alert.alert(
          'Akun Berhasil Dibuat',
          'Akun Anda telah terdaftar. Periksa email Anda jika diminta konfirmasi, lalu masuk menggunakan email dan password yang baru dibuat.',
          [
            {
              text: 'Masuk Sekarang',
              onPress: () => navigation.navigate('Login', { prefillEmail: trimmedEmail }),
            },
          ]
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat mendaftar.';
      Alert.alert('Gagal Mendaftar', formatAuthError(msg));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <TopBar
        title="Daftar Akun"
        subtitle="Simpan profil & lemari virtual"
        left={
          <CircleButton
            icon={ArrowLeft}
            accessibilityLabel="Kembali ke Masuk"
            onPress={() => navigation.goBack()}
          />
        }
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.container,
            { paddingBottom: Math.max(insets.bottom + 28, 40) },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.headerBlock}>
            <View style={styles.logoSmallCard}>
              <Image
                source={FC_MONOGRAM}
                style={styles.logoSmall}
                resizeMode="contain"
              />
            </View>
            <View style={styles.headerTextCol}>
              <Text style={styles.heading}>Buat Akun FitCheck</Text>
              <Text style={styles.subheading}>
                Daftar sekali untuk menyimpan ukuran tubuh, koleksi kaos, dan hasil AI try-on Anda.
              </Text>
            </View>
          </View>

          <View style={styles.sectionBlock}>
            <Text style={styles.sectionLabel}>Informasi Akun</Text>
            <View style={styles.formCard}>
              <View style={styles.formWell}>
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Nama Lengkap</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Contoh: Shofy Fuady"
                    placeholderTextColor={theme.colors.muted}
                    autoCapitalize="words"
                    autoComplete="name"
                    value={fullName}
                    onChangeText={setFullName}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Email</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="nama@email.com"
                    placeholderTextColor={theme.colors.muted}
                    autoCapitalize="none"
                    autoComplete="email"
                    keyboardType="email-address"
                    value={email}
                    onChangeText={setEmail}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Password</Text>
                  <View style={styles.passwordWrap}>
                    <TextInput
                      style={styles.passwordInput}
                      placeholder="Minimal 6 karakter"
                      placeholderTextColor={theme.colors.muted}
                      secureTextEntry={!showPassword}
                      autoComplete="new-password"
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
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Konfirmasi Password</Text>
                  <View
                    style={[
                      styles.passwordWrap,
                      passwordsMismatch && styles.inputErrorBorder,
                    ]}
                  >
                    <TextInput
                      style={styles.passwordInput}
                      placeholder="Ulangi password"
                      placeholderTextColor={theme.colors.muted}
                      secureTextEntry={!showConfirmPassword}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                    />
                    <Pressable
                      hitSlop={10}
                      onPress={() => setShowConfirmPassword((prev) => !prev)}
                      style={styles.eyeBtn}
                      accessibilityLabel={
                        showConfirmPassword
                          ? 'Sembunyikan konfirmasi password'
                          : 'Tampilkan konfirmasi password'
                      }
                    >
                      {showConfirmPassword ? (
                        <EyeOff size={18} strokeWidth={1.8} color={theme.colors.muted} />
                      ) : (
                        <Eye size={18} strokeWidth={1.8} color={theme.colors.muted} />
                      )}
                    </Pressable>
                  </View>
                  {passwordsMismatch ? (
                    <Text style={styles.errorHint}>Password belum cocok.</Text>
                  ) : null}
                </View>
              </View>
            </View>
          </View>

          <View style={styles.sectionBlock}>
            <Text style={styles.sectionLabel}>Profil Tubuh Awal (Opsional)</Text>
            <View style={styles.formCard}>
              <View style={styles.formWell}>
                <View style={styles.rowFields}>
                  <View style={styles.halfField}>
                    <Text style={styles.fieldLabel}>Tinggi (cm)</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="172"
                      placeholderTextColor={theme.colors.muted}
                      keyboardType="numeric"
                      value={heightCm}
                      onChangeText={setHeightCm}
                    />
                  </View>
                  <View style={styles.halfField}>
                    <Text style={styles.fieldLabel}>Lingkar Dada (cm)</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="96"
                      placeholderTextColor={theme.colors.muted}
                      keyboardType="numeric"
                      value={chestCm}
                      onChangeText={setChestCm}
                    />
                  </View>
                </View>
                <Text style={styles.helperText}>
                  Boleh dikosongkan — nanti bisa diisi otomatis oleh AI Body Scan dari foto Anda.
                </Text>
              </View>
            </View>
          </View>

          <Pressable
            onPress={() => setAgreedPrivacy((prev) => !prev)}
            style={styles.consentRow}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: agreedPrivacy }}
          >
            <View
              style={[
                styles.checkboxBox,
                agreedPrivacy && styles.checkboxBoxChecked,
              ]}
            >
              {agreedPrivacy ? (
                <Check size={13} strokeWidth={3} color={theme.colors.onInk} />
              ) : null}
            </View>
            <Text style={styles.consentText}>
              Saya menyetujui pemrosesan foto tubuh & ukuran pakaian untuk keperluan simulasi AI Try-On (dapat dihapus permanen kapan saja di menu Profil sesuai UU PDP).
            </Text>
          </Pressable>

          <View style={styles.footerActions}>
            <Pill
              variant="primary"
              label="Buat Akun Sekarang"
              icon={UserPlus}
              loading={busy}
              disabled={busy}
              onPress={handleRegister}
            />

            <Pressable
              onPress={() => navigation.goBack()}
              disabled={busy}
              style={styles.loginLinkWrap}
            >
              <Text style={styles.loginLinkMuted}>
                Sudah punya akun?{' '}
                <Text style={styles.loginLinkBold}>Masuk</Text>
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.canvas,
  },
  flex: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 18,
  },
  headerBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 4,
  },
  logoSmallCard: {
    padding: 5,
    borderRadius: 20,
    backgroundColor: theme.colors.card,
    ...theme.shadow,
  },
  logoSmall: {
    width: 52,
    height: 52,
    borderRadius: 15,
  },
  headerTextCol: {
    flex: 1,
    gap: 3,
  },
  heading: {
    fontFamily: theme.font,
    fontSize: 20,
    fontWeight: '700',
    color: theme.colors.ink,
    letterSpacing: -0.4,
  },
  subheading: {
    fontFamily: theme.font,
    fontSize: 13,
    lineHeight: 18,
    color: theme.colors.muted,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionLabel: {
    fontFamily: theme.font,
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.ink,
    letterSpacing: -0.2,
    paddingHorizontal: 4,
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
    padding: 14,
    gap: 12,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: theme.font,
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.inkSoft,
    paddingHorizontal: 2,
  },
  input: {
    fontFamily: theme.font,
    borderRadius: theme.radius.input,
    paddingHorizontal: 14,
    paddingVertical: 13,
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
    borderWidth: 1,
    borderColor: 'transparent',
  },
  inputErrorBorder: {
    borderColor: theme.colors.danger,
  },
  passwordInput: {
    flex: 1,
    fontFamily: theme.font,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    color: theme.colors.ink,
  },
  eyeBtn: {
    padding: 4,
  },
  errorHint: {
    fontFamily: theme.font,
    fontSize: 12,
    fontWeight: '500',
    color: theme.colors.danger,
    paddingHorizontal: 2,
  },
  rowFields: {
    flexDirection: 'row',
    gap: 10,
  },
  halfField: {
    flex: 1,
    gap: 6,
  },
  helperText: {
    fontFamily: theme.font,
    fontSize: 12,
    lineHeight: 17,
    color: theme.colors.muted,
    paddingHorizontal: 2,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 6,
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: theme.colors.muted,
    backgroundColor: theme.colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxBoxChecked: {
    backgroundColor: theme.colors.ink,
    borderColor: theme.colors.ink,
  },
  consentText: {
    flex: 1,
    fontFamily: theme.font,
    fontSize: 12,
    lineHeight: 17,
    color: theme.colors.muted,
  },
  footerActions: {
    marginTop: 'auto',
    gap: 14,
    paddingTop: 4,
  },
  loginLinkWrap: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  loginLinkMuted: {
    fontFamily: theme.font,
    fontSize: 14,
    color: theme.colors.muted,
  },
  loginLinkBold: {
    fontWeight: '700',
    color: theme.colors.ink,
  },
});
