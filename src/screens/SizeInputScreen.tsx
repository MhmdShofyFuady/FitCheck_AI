import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import * as ImagePicker from 'expo-image-picker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  ArrowLeft,
  Check,
  RefreshCw,
  ScanLine,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TryOnStackParamList } from '../navigation/types';
import {
  BodyMeasurements,
  buildTryOnPrompt,
  calculateFit,
  GarmentCategory,
  GarmentMeasurements,
  StretchType,
} from '../utils/estimator';
import {
  AiBodyEstimate,
  analyzeGarmentFromPhoto,
  CATEGORY_SIZE_PRESETS,
  estimateBodyMeasurementsFromPhoto,
  extractSizeChartFromImage,
  GarmentSizePreset,
  recommendBestGarmentSize,
} from '../utils/bodyScannerAi';
import { useAuth } from '../context/AuthContext';
import {
  addLocalClosetGarment,
  addLocalClosetResult,
  getUserProfileLocal,
  saveUserProfileLocal,
} from '../lib/localAccountStore';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { generateVirtualTryOn, uploadPhotoToSupabase } from '../utils/tryonApi';
import { PRIVACY_CONSENT_KEY } from './RegisterScreen';
import { CircleButton, Pill, SegmentedControl, TopBar } from '../components/ui';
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
  const [aiSource, setAiSource] = useState<AiBodyEstimate['source']>(
    'frame-anthropometry'
  );
  const [showManualBody, setShowManualBody] = useState(false);

  const [category, setCategory] = useState<GarmentCategory>(
    garmentPreset?.category ?? 'tshirt'
  );
  const [sizePresets, setSizePresets] = useState<GarmentSizePreset[]>(
    CATEGORY_SIZE_PRESETS[garmentPreset?.category ?? 'tshirt']
  );
  const [scanningChart, setScanningChart] = useState(false);
  const [garmentLabel, setGarmentLabel] = useState(garmentPreset?.label ?? '');

  const [selectedSizePreset, setSelectedSizePreset] = useState<string | null>(
    garmentPreset ? null : 'L'
  );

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
      setAiSource(est.source);
    } catch {
      // Tetap gunakan nilai default apabila pembacaan gagal
    } finally {
      setScanningBody(false);
    }
  }, [personPhotoUri]);

  useEffect(() => {
    let active = true;

    const loadSavedOrScan = async () => {
      setScanningBody(true);
      let savedData: {
        chest_cm?: number | null;
        shoulder_cm?: number | null;
        waist_cm?: number | null;
        height_cm?: number | null;
        weight_kg?: number | null;
      } | null = null;

      if (session && user && !isDemo && isSupabaseConfigured) {
        try {
          const { data } = await supabase
            .from('profiles')
            .select('chest_cm, shoulder_cm, waist_cm, height_cm, weight_kg')
            .eq('id', user.id)
            .maybeSingle();
          if (data && data.chest_cm != null) {
            savedData = data;
          }
        } catch {}
      }

      if (!savedData && user && !isDemo) {
        const localProf = await getUserProfileLocal(user.id);
        if (localProf && localProf.chest_cm != null) {
          savedData = localProf;
        }
      }

      if (!savedData) {
        try {
          const cached = await AsyncStorage.getItem(STORAGE_KEY);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (parsed?.chest_cm != null) {
              savedData = parsed;
            }
          }
        } catch {}
      }

      if (active && savedData && savedData.chest_cm != null) {
        setChestCm(String(savedData.chest_cm));
        if (savedData.shoulder_cm != null) setShoulderCm(String(savedData.shoulder_cm));
        if (savedData.waist_cm != null) setWaistCm(String(savedData.waist_cm));
        if (savedData.height_cm != null) setHeightCm(String(savedData.height_cm));
        if (savedData.weight_kg != null) setWeightKg(String(savedData.weight_kg));
        setAiBodyType('Profil Tersimpan');
        setAiSource('saved-profile');
        setScanningBody(false);
        return;
      }

      if (active) {
        await runAiBodyScan();
      }
    };

    loadSavedOrScan();

    return () => {
      active = false;
    };
  }, [session, user, isDemo, runAiBodyScan]);

  const applyGarmentPreset = useCallback((preset: GarmentSizePreset) => {
    setSelectedSizePreset(preset.size);
    setChestWidthCm(String(preset.chest_width));
    if (preset.shoulder > 0) {
      setGarmentShoulderCm(String(preset.shoulder));
    }
    setHemWidthCm(String(preset.hem_width));
    setLengthCm(String(preset.length));
  }, []);

  const handleCategoryChange = useCallback(
    (nextCat: GarmentCategory) => {
      setCategory(nextCat);
      const nextPresets = CATEGORY_SIZE_PRESETS[nextCat];
      setSizePresets(nextPresets);
      const best = recommendBestGarmentSize(
        parseFloat(chestCm),
        stretchType,
        nextPresets,
        nextCat,
        parseFloat(waistCm) || undefined
      );
      const chosen = best?.preset ?? nextPresets[2] ?? nextPresets[0];
      if (chosen) {
        applyGarmentPreset(chosen);
      }
    },
    [chestCm, waistCm, stretchType, applyGarmentPreset]
  );

  // Deteksi otomatis kategori, bahan, dan saran nama pakaian baru menggunakan Gemini Vision
  useEffect(() => {
    if (garmentPreset) return;
    let active = true;

    analyzeGarmentFromPhoto(garmentPhotoUri).then((detected) => {
      if (!active || !detected) return;
      setStretchType(detected.stretch_type);
      setGarmentLabel((prev) => prev || detected.suggested_label);
      if (detected.category !== 'tshirt') {
        setCategory(detected.category);
        const nextPresets = CATEGORY_SIZE_PRESETS[detected.category];
        setSizePresets(nextPresets);
        const chosen = nextPresets[2] ?? nextPresets[0];
        if (chosen) {
          applyGarmentPreset(chosen);
        }
      }
    });

    return () => {
      active = false;
    };
  }, [garmentPhotoUri, garmentPreset, applyGarmentPreset]);

  const recommended = useMemo(
    () =>
      recommendBestGarmentSize(
        parseFloat(chestCm),
        stretchType,
        sizePresets,
        category,
        parseFloat(waistCm) || undefined
      ),
    [chestCm, waistCm, stretchType, sizePresets, category]
  );

  const handleScanSizeChart = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Izin Diperlukan',
        'Izinkan akses galeri untuk memilih screenshot tabel ukuran (size chart).'
      );
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });

    if (picked.canceled || !picked.assets[0]?.uri) return;

    setScanningChart(true);
    try {
      const extracted = await extractSizeChartFromImage(picked.assets[0].uri);
      setSizePresets(extracted);
      const best = recommendBestGarmentSize(
        parseFloat(chestCm),
        stretchType,
        extracted
      );
      const targetPreset = best?.preset ?? extracted[0]!;
      applyGarmentPreset(targetPreset);
      Alert.alert(
        'Size Chart Terbaca',
        `Berhasil mengekstrak ${extracted.length} ukuran (${extracted.map((e) => e.size).join(', ')}). Ukuran rekomendasi: Size ${targetPreset.size}.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memindai tabel ukuran.';
      Alert.alert('Gagal Scan Size Chart', msg);
    } finally {
      setScanningChart(false);
    }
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
        'Lingkar dada tubuh dan lebar pakaian wajib diisi dengan angka lebih dari 0.'
      );
      return;
    }

    const hasConsent = await AsyncStorage.getItem(PRIVACY_CONSENT_KEY).catch(() => null);
    if (hasConsent !== 'true') {
      const accepted = await new Promise<boolean>((resolve) => {
        Alert.alert(
          'Persetujuan Privasi AI Try-On',
          'Untuk memproses simulasi Virtual Try-On, foto tubuh dan foto pakaian akan dikirim ke layanan pemrosesan AI. Anda dapat menghapus seluruh data kapan saja melalui tab Profil.',
          [
            { text: 'Batal', style: 'cancel', onPress: () => resolve(false) },
            {
              text: 'Setuju & Lanjutkan',
              onPress: () => {
                AsyncStorage.setItem(PRIVACY_CONSENT_KEY, 'true').catch(() => {});
                resolve(true);
              },
            },
          ]
        );
      });
      if (!accepted) return;
    }

    const body: BodyMeasurements = {
      chest,
      height: parseOptional(heightCm),
      weight: parseOptional(weightKg),
      waist: parseOptional(waistCm),
      shoulder: parseOptional(shoulderCm),
    };

    const garment: GarmentMeasurements = {
      category,
      chest_width: chestWidth,
      hem_width: parseOptional(hemWidthCm),
      shoulder: category === 'bottoms' ? undefined : parseOptional(garmentShoulderCm),
      length: parseOptional(lengthCm),
      stretch_type: stretchType,
    };

    const fitResult = calculateFit(body, garment);
    const tryOnPrompt = buildTryOnPrompt(fitResult, category);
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
          const computedLabel =
            garmentLabel.trim() ||
            (selectedSizePreset ? `Size ${selectedSizePreset}` : null);
          await addLocalClosetGarment(user.id, {
            uri: garmentPhotoUri,
            image_path: garmentImagePath,
            label: computedLabel,
            category,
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
                        : aiSource === 'saved-profile'
                          ? 'Profil Tubuh Tersimpan'
                          : `AI Body Scan · ${aiBodyType}`}
                    </Text>
                  </View>
                  <Text style={styles.aiScanSub}>
                    {scanningBody
                      ? 'Menganalisis lebar bahu, lingkar dada & pinggang dari foto'
                      : aiSource === 'saved-profile'
                        ? 'Ketuk tombol putar di kanan untuk scan ulang dari foto baru'
                        : aiSource === 'gemini-vision'
                          ? 'Dianalisis langsung oleh Gemini Vision AI dari foto Anda'
                          : 'Diperkirakan dari proporsi frame setengah badan Anda'}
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

        {/* 2. Kategori & Size Chart Pakaian */}
        <View style={styles.sectionBlock}>
          <Text style={styles.groupTitle}>Kategori Pakaian</Text>
          <SegmentedControl<GarmentCategory>
            options={[
              { label: 'Atasan', value: 'tshirt' },
              { label: 'Outer / Kemeja', value: 'outerwear' },
              { label: 'Celana', value: 'bottoms' },
            ]}
            value={category}
            onChange={handleCategoryChange}
          />
        </View>

        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.groupTitle}>
              {category === 'bottoms' ? 'Pilih Ukuran Celana' : 'Pilih Ukuran Pakaian'}
            </Text>
            <Pressable
              onPress={handleScanSizeChart}
              disabled={scanningChart}
              style={styles.toggleManualBtn}
            >
              {scanningChart ? (
                <ActivityIndicator size="small" color={theme.colors.inkSoft} />
              ) : (
                <ScanLine
                  size={13}
                  strokeWidth={2}
                  color={theme.colors.inkSoft}
                />
              )}
              <Text style={styles.toggleManualText}>
                {scanningChart ? 'Memindai...' : 'Scan Size Chart'}
              </Text>
            </Pressable>
          </View>

          {recommended ? (
            <Pressable
              onPress={() => applyGarmentPreset(recommended.preset)}
              style={styles.recommendBanner}
            >
              <Sparkles size={13} color={theme.colors.ink} strokeWidth={2} />
              <Text style={styles.recommendText} numberOfLines={1}>
                Rekomendasi AI: <Text style={styles.recommendStrong}>Size {recommended.preset.size}</Text> ({recommended.fitLabel} · {recommended.easeCm >= 0 ? '+' : ''}{recommended.easeCm} cm)
              </Text>
            </Pressable>
          ) : null}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {sizePresets.map((preset) => {
              const isRec = recommended?.preset.size === preset.size;
              return (
                <Pill
                  key={preset.size}
                  label={`Size ${preset.size} (${preset.chest_width} cm)${isRec ? ' ★' : ''}`}
                  variant={selectedSizePreset === preset.size ? 'chipActive' : 'chip'}
                  onPress={() => applyGarmentPreset(preset)}
                />
              );
            })}
          </ScrollView>

          {!garmentPreset ? (
            <TextInput
              style={styles.garmentNameInput}
              placeholder="Nama / merek kaos (opsional, mis. Uniqlo Airism)"
              placeholderTextColor={theme.colors.muted}
              value={garmentLabel}
              onChangeText={setGarmentLabel}
            />
          ) : null}

          <View style={styles.card}>
            <View style={styles.well}>
              {renderSpecRow(
                category === 'bottoms' ? 'Lebar Pinggang *' : 'Lebar Dada *',
                'cm',
                chestWidthCm,
                setChestWidthCm,
                false,
                true
              )}
              {category !== 'bottoms'
                ? renderSpecRow(
                    'Lebar Bahu',
                    'cm',
                    garmentShoulderCm,
                    setGarmentShoulderCm,
                    false,
                    true
                  )
                : null}
              {renderSpecRow(
                category === 'bottoms' ? 'Lebar Panggul' : 'Lebar Bawah',
                'cm',
                hemWidthCm,
                setHemWidthCm,
                false,
                true
              )}
              {renderSpecRow(
                category === 'bottoms' ? 'Panjang Celana' : 'Panjang Pakaian',
                'cm',
                lengthCm,
                setLengthCm,
                true,
                true
              )}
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
  recommendBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.card,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 14,
    ...theme.shadow,
  },
  recommendText: {
    flex: 1,
    fontFamily: theme.font,
    fontSize: 12,
    color: theme.colors.inkSoft,
  },
  recommendStrong: {
    fontWeight: '700',
    color: theme.colors.ink,
  },
  garmentNameInput: {
    fontFamily: theme.font,
    backgroundColor: theme.colors.card,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 13,
    color: theme.colors.ink,
    ...theme.shadow,
  },
  submitBtn: {
    marginTop: 'auto',
  },
});
