import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  ArrowLeft,
  Check,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TryOnStackParamList } from '../navigation/types';
import {
  BodyMeasurements,
  buildTryOnPrompt,
  calculateFit,
  GarmentMeasurements,
  StretchType,
} from '../utils/estimator';
import {
  estimateBodyMeasurementsFromPhoto,
  GARMENT_SIZE_PRESETS,
  GarmentSizePreset,
} from '../utils/bodyScannerAi';
import { useAuth } from '../context/AuthContext';
import {
  addLocalClosetGarment,
  addLocalClosetResult,
  saveUserProfileLocal,
} from '../lib/localAccountStore';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { generateVirtualTryOn, uploadPhotoToSupabase } from '../utils/tryonApi';
import { CircleButton, Pill, TopBar } from '../components/ui';
import { theme } from '../theme';

type Props = NativeStackScreenProps<TryOnStackParamList, 'SizeInput'>;

const STORAGE_KEY = '@user_profile_measurements';

const STRETCH_OPTIONS: { label: string; value: StretchType }[] = [
  { label: 'Kaku', value: 'kaku' },
  { label: 'Semi Stretch', value: 'sedikit_stretch' },
  { label: 'Stretch', value: 'stretch' },
];

export default function SizeInputScreen({ route, navigation }: Props) {
  const { personPhotoUri, garmentPhotoUri, garmentPreset } = route.params;
  const { session, user, isDemo } = useAuth();
  const insets = useSafeAreaInsets();

  const [chestCm, setChestCm] = useState('96');
  const [heightCm, setHeightCm] = useState('172');
  const [weightKg, setWeightKg] = useState('68');
  const [waistCm, setWaistCm] = useState('82');
  const [shoulderCm, setShoulderCm] = useState('44');

  const [scanningBody, setScanningBody] = useState(true);
  const [aiBodyType, setAiBodyType] = useState('Proporsional');
  const [showManualBody, setShowManualBody] = useState(false);

  const [selectedSizePreset, setSelectedSizePreset] = useState<
    GarmentSizePreset['size'] | null
  >(garmentPreset ? null : 'L');

  const [chestWidthCm, setChestWidthCm] = useState(
    garmentPreset?.chest_width_cm != null ? String(garmentPreset.chest_width_cm) : '54'
  );
  const [hemWidthCm, setHemWidthCm] = useState(
    garmentPreset?.hem_width_cm != null ? String(garmentPreset.hem_width_cm) : '54'
  );
  const [garmentShoulderCm, setGarmentShoulderCm] = useState(
    garmentPreset?.shoulder_width_cm != null
      ? String(garmentPreset.shoulder_width_cm)
      : '46'
  );
  const [lengthCm, setLengthCm] = useState(
    garmentPreset?.length_cm != null ? String(garmentPreset.length_cm) : '72'
  );
  const [stretchType, setStretchType] = useState<StretchType>(
    garmentPreset?.stretch_type ?? 'kaku'
  );

  const [submitting, setSubmitting] = useState(false);
  const [savingBody, setSavingBody] = useState(false);

  const runAiBodyScan = useCallback(async () => {
    setScanningBody(true);
    try {
      const est = await estimateBodyMeasurementsFromPhoto(personPhotoUri);
      setChestCm(String(est.chest_cm));
      setShoulderCm(String(est.shoulder_cm));
      setWaistCm(String(est.waist_cm));
      setHeightCm(String(est.height_cm));
      setWeightKg(String(est.weight_kg));
      setAiBodyType(est.body_type);
    } catch {
      // Tetap gunakan nilai default apabila pembacaan gagal
    } finally {
      setScanningBody(false);
    }
  }, [personPhotoUri]);

  useEffect(() => {
    // Otomatis pindai ukuran tubuh dari foto saat layar dibuka
    runAiBodyScan();
  }, [runAiBodyScan]);

  const applyGarmentPreset = (preset: GarmentSizePreset) => {
    setSelectedSizePreset(preset.size);
    setChestWidthCm(String(preset.chest_width));
    setGarmentShoulderCm(String(preset.shoulder));
    setHemWidthCm(String(preset.hem_width));
    setLengthCm(String(preset.length));
  };

  const parseOptional = (val: string): number | undefined => {
    const n = parseFloat(val);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };

  const stepValue = (
    val: string,
    delta: number,
    setter: (next: string) => void,
    clearPreset = false
  ) => {
    if (clearPreset) setSelectedSizePreset(null);
    const current = parseFloat(val) || 0;
    const next = Math.max(1, current + delta);
    setter(String(next));
  };

  const handleSaveBodyOnly = async () => {
    const chest = parseFloat(chestCm);
    if (!Number.isFinite(chest) || chest <= 0) {
      Alert.alert(
        'Input Wajib',
        'Lingkar dada tubuh wajib diisi angka lebih dari 0 untuk disimpan.'
      );
      return;
    }

    setSavingBody(true);
    const bodyData = {
      chest_cm: chest,
      height_cm: parseOptional(heightCm) ?? null,
      weight_kg: parseOptional(weightKg) ?? null,
      waist_cm: parseOptional(waistCm) ?? null,
      shoulder_cm: parseOptional(shoulderCm) ?? null,
      updated_at: new Date().toISOString(),
    };

    try {
      if (session && user && !isDemo && isSupabaseConfigured) {
        try {
          await supabase.from('profiles').upsert({
            id: user.id,
            ...bodyData,
          });
        } catch {}
      }
      if (user && !isDemo) {
        await saveUserProfileLocal(user.id, bodyData);
      }
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(bodyData));
      Alert.alert('Tersimpan', 'Ukuran tubuh berhasil disimpan sebagai profil default Anda.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal menyimpan profil';
      Alert.alert('Gagal', message);
    } finally {
      setSavingBody(false);
    }
  };

  const handleCalculate = async () => {
    const chest = parseFloat(chestCm);
    const chestWidth = parseFloat(chestWidthCm);

    if (!Number.isFinite(chest) || chest <= 0 || !Number.isFinite(chestWidth) || chestWidth <= 0) {
      Alert.alert(
        'Data Wajib Belum Valid',
        'Lingkar dada tubuh dan lebar dada kaos wajib diisi dengan angka lebih dari 0.'
      );
      return;
    }

    const body: BodyMeasurements = {
      chest,
      height: parseOptional(heightCm),
      weight: parseOptional(weightKg),
      waist: parseOptional(waistCm),
      shoulder: parseOptional(shoulderCm),
    };

    const garment: GarmentMeasurements = {
      chest_width: chestWidth,
      hem_width: parseOptional(hemWidthCm),
      shoulder: parseOptional(garmentShoulderCm),
      length: parseOptional(lengthCm),
      stretch_type: stretchType,
    };

    const fitResult = calculateFit(body, garment);
    const tryOnPrompt = buildTryOnPrompt(fitResult);
    let createdJobId: string | undefined;
    let resultImageUri: string | undefined;
    let aiError: string | undefined;

    setSubmitting(true);
    try {
      const profileSnapshot = {
        chest_cm: body.chest,
        height_cm: body.height ?? null,
        weight_kg: body.weight ?? null,
        waist_cm: body.waist ?? null,
        shoulder_cm: body.shoulder ?? null,
        updated_at: new Date().toISOString(),
      };

      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(profileSnapshot)).catch(() => {});

      let personImagePath: string | undefined;
      let garmentImagePath: string | undefined;
      const ts = Date.now();

      if (user && !isDemo) {
        await saveUserProfileLocal(user.id, profileSnapshot).catch(() => {});
        garmentImagePath =
          garmentPreset?.image_path ?? `${user.id}/garment-${ts}.jpg`;

        if (!garmentPreset) {
          await addLocalClosetGarment(user.id, {
            uri: garmentPhotoUri,
            image_path: garmentImagePath,
            chest_width_cm: garment.chest_width,
            hem_width_cm: garment.hem_width ?? null,
            shoulder_width_cm: garment.shoulder ?? null,
            length_cm: garment.length ?? null,
            stretch_type: garment.stretch_type,
          }).catch(() => {});
        }
      }

      if (session && user && !isDemo && isSupabaseConfigured) {
        try {
          personImagePath = `${user.id}/person-${ts}.jpg`;
          garmentImagePath =
            garmentPreset?.image_path ?? `${user.id}/garment-${ts}.jpg`;

          await Promise.all([
            uploadPhotoToSupabase(personPhotoUri, personImagePath),
            garmentPreset?.image_path
              ? Promise.resolve(true)
              : uploadPhotoToSupabase(garmentPhotoUri, garmentImagePath),
          ]).catch(() => {});

          await supabase.from('profiles').upsert({
            id: user.id,
            ...profileSnapshot,
          });

          if (!garmentPreset) {
            await supabase.from('garments').insert({
              user_id: user.id,
              chest_width_cm: garment.chest_width,
              hem_width_cm: garment.hem_width ?? null,
              shoulder_width_cm: garment.shoulder ?? null,
              length_cm: garment.length ?? null,
              stretch_type: garment.stretch_type,
              image_path: garmentImagePath,
            });
          }

          const { data: jobData } = await supabase
            .from('tryon_jobs')
            .insert({
              user_id: user.id,
              status: 'processing',
              person_image_path: personImagePath,
              garment_image_path: garmentImagePath,
            })
            .select('id')
            .single();

          createdJobId = jobData?.id;

          await supabase.from('fit_results').insert({
            job_id: createdJobId ?? null,
            user_id: user.id,
            chest_ease_cm: fitResult.chest_ease_cm,
            fit_label: fitResult.fit_label,
            warnings: fitResult.warnings,
          });
        } catch {
          // Server Supabase offline/paused: lanjutkan dengan penyimpanan lokal & AI langsung
        }
      }

      // Jalankan AI Virtual Try-On (berfungsi di Mode Demo, Akun Lokal, maupun Akun Supabase)
      const aiOutcome = await generateVirtualTryOn({
        personUri: personPhotoUri,
        garmentUri: garmentPhotoUri,
        prompt: tryOnPrompt,
        jobId: createdJobId,
        personStoragePath: personImagePath,
        garmentStoragePath: garmentImagePath,
      });

      if (aiOutcome.resultUrl) {
        resultImageUri = aiOutcome.resultUrl;

        if (user && !isDemo) {
          await addLocalClosetResult(user.id, aiOutcome.resultUrl).catch(() => {});
        }

        if (session && user && !isDemo && isSupabaseConfigured && createdJobId) {
          try {
            const resultStoragePath = `${user.id}/results/${createdJobId}.jpg`;
            const uploaded = await uploadPhotoToSupabase(
              aiOutcome.resultUrl,
              resultStoragePath
            );
            if (uploaded) {
              await supabase
                .from('tryon_jobs')
                .update({
                  status: 'done',
                  result_image_path: resultStoragePath,
                  updated_at: new Date().toISOString(),
                })
                .eq('id', createdJobId);
            }
          } catch {}
        }
      } else if (aiOutcome.errorMessage) {
        aiError = aiOutcome.errorMessage;
      }
    } catch (err) {
      aiError = err instanceof Error ? err.message : 'Gagal menghubungi server AI';
    } finally {
      setSubmitting(false);
    }

    navigation.navigate('Result', {
      personPhotoUri,
      garmentPhotoUri,
      body,
      garment,
      fitResult,
      resultImageUri,
      jobId: createdJobId,
      aiError,
    });
  };

  const renderSpecRow = (
    label: string,
    unit: string,
    val: string,
    setter: (next: string) => void,
    isLast = false,
    clearPreset = false
  ) => (
    <View key={label}>
      <View style={styles.specRow}>
        <Text style={styles.specName}>{label}</Text>
        <Text style={styles.specUnit}>{unit}</Text>
        <TextInput
          style={styles.specInput}
          keyboardType="numeric"
          value={val}
          onChangeText={(txt) => {
            if (clearPreset) setSelectedSizePreset(null);
            setter(txt);
          }}
        />
        <View style={styles.stepperGroup}>
          <Pressable
            style={styles.stepBtn}
            onPress={() => stepValue(val, -1, setter, clearPreset)}
          >
            <Text style={styles.stepBtnText}>−</Text>
          </Pressable>
          <Pressable
            style={styles.stepBtn}
            onPress={() => stepValue(val, 1, setter, clearPreset)}
          >
            <Text style={styles.stepBtnText}>+</Text>
          </Pressable>
        </View>
      </View>
      {!isLast && <View style={styles.hairline} />}
    </View>
  );

  return (
    <View style={styles.screen}>
      <TopBar
        title="Ukuran"
        subtitle="AI Body Scan & Ukuran Kaos"
        left={
          <CircleButton
            icon={ArrowLeft}
            accessibilityLabel="Kembali"
            onPress={() => navigation.goBack()}
          />
        }
        right={
          <Pill
            label="Simpan"
            icon={Check}
            loading={savingBody}
            onPress={handleSaveBodyOnly}
          />
        }
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.container,
          { paddingBottom: Math.max(insets.bottom + 24, 36) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. AI Body Measurement Scanner (Otomatis dari Foto Tubuh) */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.groupTitle}>Ukuran Tubuh (Otomatis AI)</Text>
            <Pressable
              onPress={() => setShowManualBody((prev) => !prev)}
              style={styles.toggleManualBtn}
            >
              <SlidersHorizontal
                size={13}
                strokeWidth={2}
                color={theme.colors.inkSoft}
              />
              <Text style={styles.toggleManualText}>
                {showManualBody ? 'Tutup Edit' : 'Edit Manual'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <View style={styles.aiScanWell}>
              <View style={styles.aiScanTopRow}>
                <Image
                  source={{ uri: personPhotoUri }}
                  style={styles.personThumb}
                  resizeMode="cover"
                />
                <View style={styles.aiScanInfo}>
                  <View style={styles.aiBadgeRow}>
                    <Sparkles size={13} color={theme.colors.ink} strokeWidth={2} />
                    <Text style={styles.aiBadgeTitle}>
                      {scanningBody
                        ? 'Memindai proporsi tubuh...'
                        : `AI Body Scan · ${aiBodyType}`}
                    </Text>
                  </View>
                  <Text style={styles.aiScanSub}>
                    {scanningBody
                      ? 'Menganalisis lebar bahu, lingkar dada & pinggang dari foto'
                      : 'Diperkirakan otomatis dari foto setengah badan Anda'}
                  </Text>
                </View>
                <Pressable
                  onPress={runAiBodyScan}
                  disabled={scanningBody}
                  style={styles.rescanIconBtn}
                  accessibilityLabel="Scan ulang ukuran tubuh"
                >
                  {scanningBody ? (
                    <ActivityIndicator size="small" color={theme.colors.ink} />
                  ) : (
                    <RefreshCw size={16} color={theme.colors.ink} strokeWidth={2} />
                  )}
                </Pressable>
              </View>

              <View style={styles.metricsGrid}>
                <View style={styles.metricPill}>
                  <Text style={styles.metricLabel}>Dada</Text>
                  <Text style={styles.metricVal}>{chestCm} cm</Text>
                </View>
                <View style={styles.metricPill}>
                  <Text style={styles.metricLabel}>Bahu</Text>
                  <Text style={styles.metricVal}>{shoulderCm} cm</Text>
                </View>
                <View style={styles.metricPill}>
                  <Text style={styles.metricLabel}>Pinggang</Text>
                  <Text style={styles.metricVal}>{waistCm} cm</Text>
                </View>
                <View style={styles.metricPill}>
                  <Text style={styles.metricLabel}>Tinggi/BB</Text>
                  <Text style={styles.metricVal}>
                    {heightCm}/{weightKg}
                  </Text>
                </View>
              </View>

              {showManualBody ? (
                <View style={styles.manualBodyWrap}>
                  <View style={styles.hairline} />
                  {renderSpecRow('Lingkar Dada *', 'cm', chestCm, setChestCm)}
                  {renderSpecRow('Lebar Bahu', 'cm', shoulderCm, setShoulderCm)}
                  {renderSpecRow('Lingkar Pinggang', 'cm', waistCm, setWaistCm)}
                  {renderSpecRow('Tinggi Badan', 'cm', heightCm, setHeightCm)}
                  {renderSpecRow('Berat Badan', 'kg', weightKg, setWeightKg, true)}
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {/* 2. Size Chart Kaos (Preset S/M/L/XL/XXL + Detail Datar) */}
        <View style={styles.sectionBlock}>
          <Text style={styles.groupTitle}>Pilih Ukuran Kaos</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {GARMENT_SIZE_PRESETS.map((preset) => (
              <Pill
                key={preset.size}
                label={`Size ${preset.size} (${preset.chest_width} cm)`}
                variant={selectedSizePreset === preset.size ? 'chipActive' : 'chip'}
                onPress={() => applyGarmentPreset(preset)}
              />
            ))}
          </ScrollView>

          <View style={styles.card}>
            <View style={styles.well}>
              {renderSpecRow(
                'Lebar Dada *',
                'cm',
                chestWidthCm,
                setChestWidthCm,
                false,
                true
              )}
              {renderSpecRow(
                'Lebar Bahu',
                'cm',
                garmentShoulderCm,
                setGarmentShoulderCm,
                false,
                true
              )}
              {renderSpecRow(
                'Lebar Bawah',
                'cm',
                hemWidthCm,
                setHemWidthCm,
                false,
                true
              )}
              {renderSpecRow('Panjang Kaos', 'cm', lengthCm, setLengthCm, true, true)}
            </View>
          </View>
        </View>

        {/* 3. Karakter Bahan */}
        <View style={styles.sectionBlock}>
          <Text style={styles.groupTitle}>Karakter Bahan</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {STRETCH_OPTIONS.map((opt) => (
              <Pill
                key={opt.value}
                label={opt.label}
                variant={stretchType === opt.value ? 'chipActive' : 'chip'}
                onPress={() => setStretchType(opt.value)}
              />
            ))}
          </ScrollView>
        </View>

        <Pill
          variant="primary"
          label="Proses Try-On"
          loading={submitting || scanningBody}
          disabled={submitting || scanningBody}
          onPress={handleCalculate}
          style={styles.submitBtn}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.canvas,
  },
  scrollView: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 18,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  groupTitle: {
    fontFamily: theme.font,
    color: theme.colors.ink,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
    paddingHorizontal: 4,
  },
  toggleManualBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: theme.colors.chip,
  },
  toggleManualText: {
    fontFamily: theme.font,
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.inkSoft,
  },
  card: {
    padding: 5,
    borderRadius: theme.radius.card,
    backgroundColor: theme.colors.card,
    ...theme.shadow,
  },
  well: {
    borderRadius: theme.radius.tile,
    backgroundColor: theme.colors.well,
    overflow: 'hidden',
  },
  aiScanWell: {
    borderRadius: theme.radius.tile,
    backgroundColor: theme.colors.well,
    overflow: 'hidden',
    paddingTop: 12,
    paddingBottom: 12,
    gap: 12,
  },
  aiScanTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 12,
  },
  personThumb: {
    width: 48,
    height: 56,
    borderRadius: 12,
    backgroundColor: theme.colors.stage,
  },
  aiScanInfo: {
    flex: 1,
    gap: 3,
  },
  aiBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  aiBadgeTitle: {
    fontFamily: theme.font,
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.ink,
  },
  aiScanSub: {
    fontFamily: theme.font,
    fontSize: 12,
    color: theme.colors.muted,
    lineHeight: 16,
  },
  rescanIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricsGrid: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    gap: 8,
  },
  metricPill: {
    flex: 1,
    backgroundColor: theme.colors.card,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 2,
  },
  metricLabel: {
    fontFamily: theme.font,
    fontSize: 11,
    color: theme.colors.muted,
    fontWeight: '500',
  },
  metricVal: {
    fontFamily: theme.font,
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.ink,
    fontVariant: ['tabular-nums'],
  },
  manualBodyWrap: {
    marginTop: 2,
  },
  specRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  hairline: {
    height: 1,
    backgroundColor: theme.colors.hairline,
    marginHorizontal: 14,
  },
  specName: {
    flex: 1.3,
    fontFamily: theme.font,
    color: theme.colors.ink,
    fontSize: 14,
    fontWeight: '500',
  },
  specUnit: {
    width: 30,
    fontFamily: theme.font,
    color: theme.colors.muted,
    fontSize: 13,
  },
  specInput: {
    width: 56,
    backgroundColor: theme.colors.card,
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 8,
    fontFamily: theme.font,
    fontVariant: ['tabular-nums'],
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.ink,
    textAlign: 'center',
    marginRight: 8,
  },
  stepperGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.chip,
    borderRadius: 10,
    overflow: 'hidden',
  },
  stepBtn: {
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  stepBtnText: {
    fontFamily: theme.font,
    color: theme.colors.ink,
    fontSize: 16,
    fontWeight: '600',
  },
  chipRow: {
    gap: 8,
    paddingHorizontal: 2,
  },
  submitBtn: {
    marginTop: 'auto',
  },
});
