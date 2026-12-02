import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {
  ArrowLeft,
  ChevronDown,
  Download,
  EllipsisVertical,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  X,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { addLocalClosetResult } from '../lib/localAccountStore';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { TryOnStackParamList } from '../navigation/types';
import {
  buildTryOnPrompt,
  calculateFit,
  compareGarmentSizes,
  FitLabel,
  GarmentMeasurements,
  StretchType,
} from '../utils/estimator';
import { CATEGORY_SIZE_PRESETS } from '../utils/bodyScannerAi';
import {
  ensureLocalImageFile,
  generateVirtualTryOn,
  uploadPhotoToSupabase,
} from '../utils/tryonApi';
import { GarmentCutoutOverlay } from '../components/GarmentCutoutOverlay';
import { CircleButton, Pill, TopBar } from '../components/ui';
import { theme } from '../theme';

type Props = NativeStackScreenProps<TryOnStackParamList, 'Result'>;

const FIT_VERDICT: Record<
  FitLabel,
  { title: string; subtitle: string; tag: string; overlayScale: number }
> = {
  snug: {
    title: 'Snug Fit (Ketat)',
    subtitle: 'Kaos menempel mengikuti lekuk dada dengan ruang minimal.',
    tag: 'Snug Fit',
    overlayScale: 0.92,
  },
  regular: {
    title: 'Regular Fit (Pas Ideal)',
    subtitle: 'Kelonggaran dada seimbang dan nyaman untuk bergerak harian.',
    tag: 'Regular Fit',
    overlayScale: 1.0,
  },
  loose: {
    title: 'Loose Fit (Oversized)',
    subtitle: 'Ruang ekstra lega di area dada dengan siluet santai.',
    tag: 'Loose Fit',
    overlayScale: 1.12,
  },
};

const STRETCH_BADGE: Record<StretchType, string> = {
  kaku: 'Kaku',
  sedikit_stretch: 'Semi Stretch',
  stretch: 'Stretch',
};

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4.0;
const ZOOM_PRESETS = [0.75, 1, 1.5, 2];
const SPRING_CONFIG = { damping: 20, stiffness: 200 };

export default function ResultScreen({ route, navigation }: Props) {
  const {
    personPhotoUri,
    garmentPhotoUri,
    body,
    garment,
    fitResult,
    resultImageUri,
    jobId,
    aiError,
  } = route.params;

  const insets = useSafeAreaInsets();
  const { session, user, isDemo } = useAuth();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const [activeGarment, setActiveGarment] =
    useState<GarmentMeasurements>(garment);
  const activeFitResult = useMemo(
    () =>
      activeGarment === garment
        ? fitResult
        : calculateFit(body, activeGarment),
    [activeGarment, garment, fitResult, body]
  );

  const activeCategory = activeGarment.category ?? 'tshirt';
  const verdict = FIT_VERDICT[activeFitResult.fit_label];

  const comparisonRows = useMemo(() => {
    const presets = CATEGORY_SIZE_PRESETS[activeCategory];
    return compareGarmentSizes(
      body,
      activeGarment.stretch_type,
      presets,
      activeCategory
    );
  }, [body, activeGarment.stretch_type, activeCategory]);

  const [generatedUri, setGeneratedUri] = useState<string | undefined>(resultImageUri);
  const [lastAiError, setLastAiError] = useState<string | undefined>(aiError);
  const [retryingAi, setRetryingAi] = useState(false);
  const [savingMedia, setSavingMedia] = useState(false);
  const [sharingMedia, setSharingMedia] = useState(false);

  const [selectedSlot, setSelectedSlot] = useState<'result' | 'person' | 'garment'>('result');
  const [displayZoom, setDisplayZoom] = useState(100);
  const [showFitSheet, setShowFitSheet] = useState(false);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);
  const stageWidth = useSharedValue(windowWidth);
  const stageHeight = useSharedValue(windowHeight);

  const primaryUri = generatedUri ?? personPhotoUri;
  const isCompositeFallback = selectedSlot === 'result' && !generatedUri;

  const activeImageUri =
    selectedSlot === 'result'
      ? primaryUri
      : selectedSlot === 'person'
        ? personPhotoUri
        : garmentPhotoUri;

  const handleStageLayout = useCallback(
    (e: LayoutChangeEvent) => {
      stageWidth.value = e.nativeEvent.layout.width;
      stageHeight.value = e.nativeEvent.layout.height;
    },
    [stageWidth, stageHeight]
  );

  const applyPresetZoom = useCallback(
    (targetScale: number, resetPosition = true) => {
      scale.value = withSpring(targetScale, SPRING_CONFIG);
      savedScale.value = targetScale;
      if (resetPosition) {
        translateX.value = withSpring(0, SPRING_CONFIG);
        translateY.value = withSpring(0, SPRING_CONFIG);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
      }
      setDisplayZoom(Math.round(targetScale * 100));
    },
    [scale, savedScale, translateX, translateY, savedTranslateX, savedTranslateY]
  );

  const cycleZoom = useCallback(() => {
    const current = scale.value;
    const next = ZOOM_PRESETS.find((z) => z > current + 0.05) ?? ZOOM_PRESETS[0];
    applyPresetZoom(next, true);
  }, [scale, applyPresetZoom]);

  const handleSelectSlot = useCallback(
    (slot: 'result' | 'person' | 'garment') => {
      setSelectedSlot(slot);
      applyPresetZoom(1, true);
    },
    [applyPresetZoom]
  );

  const pinchGesture = usePinchGesture({
    onActivate: () => {
      'worklet';
      savedScale.value = scale.value;
    },
    onUpdate: (e) => {
      'worklet';
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, savedScale.value * e.scale));
      scale.value = next;
      runOnJS(setDisplayZoom)(Math.round(next * 100));
    },
    onDeactivate: () => {
      'worklet';
      savedScale.value = scale.value;
      runOnJS(setDisplayZoom)(Math.round(scale.value * 100));
    },
  });

  const panGesture = usePanGesture({
    minPointers: 1,
    maxPointers: 2,
    onActivate: () => {
      'worklet';
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    },
    onUpdate: (e) => {
      'worklet';
      const maxX = Math.max(
        stageWidth.value * 0.45,
        (stageWidth.value * Math.max(scale.value - 1, 0)) / 2 + 80
      );
      const maxY = Math.max(
        stageHeight.value * 0.45,
        (stageHeight.value * Math.max(scale.value - 1, 0)) / 2 + 80
      );
      translateX.value = Math.min(
        maxX,
        Math.max(-maxX, savedTranslateX.value + e.translationX)
      );
      translateY.value = Math.min(
        maxY,
        Math.max(-maxY, savedTranslateY.value + e.translationY)
      );
    },
    onDeactivate: () => {
      'worklet';
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    },
  });

  const doubleTapGesture = useTapGesture({
    numberOfTaps: 2,
    onDeactivate: (e) => {
      'worklet';
      if (e.canceled) return;
      const isModified =
        Math.abs(scale.value - 1) > 0.05 ||
        Math.abs(translateX.value) > 5 ||
        Math.abs(translateY.value) > 5;
      if (isModified) {
        scale.value = withSpring(1, SPRING_CONFIG);
        savedScale.value = 1;
        translateX.value = withSpring(0, SPRING_CONFIG);
        translateY.value = withSpring(0, SPRING_CONFIG);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
        runOnJS(setDisplayZoom)(100);
      } else {
        const target = 2;
        const offsetX = (stageWidth.value / 2 - e.x) * (target - 1);
        const offsetY = (stageHeight.value / 2 - e.y) * (target - 1);
        const maxX = (stageWidth.value * (target - 1)) / 2;
        const maxY = (stageHeight.value * (target - 1)) / 2;
        const clampedX = Math.min(maxX, Math.max(-maxX, offsetX));
        const clampedY = Math.min(maxY, Math.max(-maxY, offsetY));
        scale.value = withSpring(target, SPRING_CONFIG);
        savedScale.value = target;
        translateX.value = withSpring(clampedX, SPRING_CONFIG);
        translateY.value = withSpring(clampedY, SPRING_CONFIG);
        savedTranslateX.value = clampedX;
        savedTranslateY.value = clampedY;
        runOnJS(setDisplayZoom)(200);
      }
    },
  });

  const stageGesture = useSimultaneousGestures(
    pinchGesture,
    panGesture,
    doubleTapGesture
  );

  const stageAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  const handleRetryAi = async () => {
    if (retryingAi) return;
    setRetryingAi(true);
    try {
      const prompt = buildTryOnPrompt(activeFitResult, activeCategory);
      const outcome = await generateVirtualTryOn({
        personUri: personPhotoUri,
        garmentUri: garmentPhotoUri,
        prompt,
        jobId,
      });

      if (outcome.resultUrl) {
        setGeneratedUri(outcome.resultUrl);
        setLastAiError(undefined);
        setSelectedSlot('result');

        // Simpan otomatis hasil retry AI ke Lemari akun
        if (user && !isDemo) {
          await addLocalClosetResult(user.id, outcome.resultUrl).catch(() => {});
        }
        if (session && user && !isDemo && isSupabaseConfigured && jobId) {
          try {
            const resultStoragePath = `${user.id}/results/${jobId}.jpg`;
            const uploaded = await uploadPhotoToSupabase(
              outcome.resultUrl,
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
                .eq('id', jobId);
            }
          } catch {}
        }
      } else {
        setLastAiError(outcome.errorMessage);
        Alert.alert(
          'Status Server AI',
          outcome.errorMessage ||
            'Server AI publik (Hugging Face IDM-VTON) sedang antre penuh. Sementara menampilkan simulasi komposit kaos pada tubuh Anda.'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungi server AI';
      setLastAiError(msg);
      Alert.alert('Gagal Generate AI', msg);
    } finally {
      setRetryingAi(false);
    }
  };

  const handleSaveToGallery = async () => {
    if (savingMedia) return;
    setSavingMedia(true);
    try {
      const perm = await requestPermissionsAsync(true);
      if (perm.status !== 'granted') {
        Alert.alert(
          'Izin Galeri Diperlukan',
          'Izinkan akses penyimpanan foto agar hasil try-on dapat disimpan ke galeri HP Anda.'
        );
        return;
      }

      const localUri = await ensureLocalImageFile(activeImageUri);
      await Asset.create(localUri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert(
        'Tersimpan di Galeri',
        'Foto berhasil disimpan ke galeri perangkat Anda (dan tercatat di tab Lemari).',
        [
          {
            text: 'Coba Kaos Lain',
            onPress: () => navigation.popToTop(),
          },
          { text: 'Selesai', style: 'cancel' },
        ]
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan gambar.';
      Alert.alert('Gagal Menyimpan', msg);
    } finally {
      setSavingMedia(false);
    }
  };

  const handleShareResult = async () => {
    if (sharingMedia) return;
    setSharingMedia(true);
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert('Tidak Didukung', 'Fitur berbagi tidak tersedia di perangkat ini.');
        return;
      }
      const localUri = await ensureLocalImageFile(activeImageUri);
      await Sharing.shareAsync(localUri, {
        mimeType: 'image/jpeg',
        dialogTitle: `FitCheck AI — ${verdict.tag}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membagikan gambar.';
      Alert.alert('Gagal Membagikan', msg);
    } finally {
      setSharingMedia(false);
    }
  };

  const easePrefix = activeFitResult.chest_ease_cm >= 0 ? '+' : '';
  const isBottoms = activeCategory === 'bottoms';

  return (
    <View style={styles.screen}>
      <GestureDetector gesture={stageGesture}>
        <View style={StyleSheet.absoluteFill} onLayout={handleStageLayout}>
          <Animated.View style={[styles.stageCanvas, stageAnimatedStyle]}>
            <Image
              source={{ uri: activeImageUri }}
              style={styles.stageImage}
              resizeMode="cover"
            />
            {isCompositeFallback ? (
              <GarmentCutoutOverlay
                garmentUri={garmentPhotoUri}
                category={activeCategory}
                scale={verdict.overlayScale}
              />
            ) : null}
          </Animated.View>
        </View>
      </GestureDetector>

      <LinearGradient
        colors={['rgba(218, 218, 220, 0)', theme.colors.stage]}
        locations={[0, 0.58]}
        pointerEvents="none"
        style={styles.bottomFade}
      />

      <TopBar
        overlay
        title="Model"
        left={
          <CircleButton
            icon={ArrowLeft}
            accessibilityLabel="Kembali"
            onPress={() => navigation.goBack()}
          />
        }
        right={
          <CircleButton
            icon={EllipsisVertical}
            accessibilityLabel="Detail Ukuran"
            onPress={() => setShowFitSheet(true)}
          />
        }
      />

      <View style={styles.garmentPinLeft}>
        <Image source={{ uri: garmentPhotoUri }} style={styles.pinThumb} />
        <Pressable
          hitSlop={10}
          onPress={() => navigation.popToTop()}
          style={styles.pinRemove}
          accessibilityLabel="Ganti kaos"
        >
          <X size={11} strokeWidth={3} color={theme.colors.onInk} />
        </Pressable>
      </View>

      <Pressable
        onPress={() => setShowFitSheet(true)}
        style={styles.fitPinRight}
      >
        <Text style={styles.fitPinVal}>
          {easePrefix}
          {activeFitResult.chest_ease_cm} cm
        </Text>
        <Text style={styles.fitPinSub}>{verdict.tag}</Text>
      </Pressable>

      <View
        style={[
          styles.bottomPanel,
          { paddingBottom: Math.max(insets.bottom + 10, 22) },
        ]}
      >
        {!generatedUri ? (
          <View style={styles.aiNoticeRow}>
            <Pressable
              style={styles.aiNoticeBanner}
              onPress={() => {
                if (lastAiError) {
                  Alert.alert('Info Server AI', lastAiError);
                }
              }}
            >
              <Text style={styles.aiNoticeText} numberOfLines={1}>
                Mode Simulasi Siluet · Ketuk Generate AI untuk render penuh
              </Text>
            </Pressable>
            <Pill
              label="Generate AI"
              icon={RefreshCw}
              loading={retryingAi}
              onPress={handleRetryAi}
            />
          </View>
        ) : null}

        <View style={styles.controlsRow}>
          <Pill
            label={`${verdict.tag} · ${easePrefix}${activeFitResult.chest_ease_cm} cm`}
            icon={SlidersHorizontal}
            onPress={() => setShowFitSheet(true)}
          />
          <Pill
            label={`Skala ${displayZoom}%`}
            icon={ChevronDown}
            onPress={cycleZoom}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.carousel}
        >
          {[
            {
              key: 'result' as const,
              uri: primaryUri,
              label: generatedUri ? 'Hasil AI' : 'Simulasi',
            },
            { key: 'person' as const, uri: personPhotoUri, label: 'Tubuh' },
            { key: 'garment' as const, uri: garmentPhotoUri, label: 'Kaos' },
          ].map((slot) => {
            const active = selectedSlot === slot.key;
            return (
              <Pressable
                key={slot.key}
                onPress={() => handleSelectSlot(slot.key)}
                style={[styles.tile, active && styles.tileSelected]}
              >
                <Image
                  source={{ uri: slot.uri }}
                  style={[styles.tileImage, !active && styles.tileImageMuted]}
                  resizeMode="cover"
                />
                <View style={styles.tileBadge}>
                  <Text style={styles.tileBadgeText}>{slot.label}</Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.bottomActionRow}>
          <Pill
            variant="primary"
            label="Simpan ke Galeri"
            icon={Download}
            loading={savingMedia}
            disabled={savingMedia}
            style={styles.saveGalleryBtn}
            onPress={handleSaveToGallery}
          />
          <Pill
            label="Bagikan"
            icon={Share2}
            loading={sharingMedia}
            disabled={sharingMedia}
            onPress={handleShareResult}
          />
        </View>
      </View>

      <Modal
        visible={showFitSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowFitSheet(false)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setShowFitSheet(false)}
        >
          <Pressable style={styles.sheetCard} onPress={() => {}}>
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>{verdict.title}</Text>
                <Text style={styles.sheetSubtitle}>{verdict.subtitle}</Text>
              </View>
              <CircleButton
                icon={X}
                accessibilityLabel="Tutup"
                onPress={() => setShowFitSheet(false)}
              />
            </View>

            <View style={styles.sheetWell}>
              <View style={styles.sheetRow}>
                <Text style={styles.sheetLabel}>
                  {isBottoms ? 'Kelonggaran Pinggang' : 'Kelonggaran Dada'}
                </Text>
                <Text style={styles.sheetMeta}>
                  {isBottoms ? '2x Lebar − Pinggang' : '2x Lebar − Dada'}
                </Text>
                <Text style={styles.sheetVal}>
                  {easePrefix}
                  {activeFitResult.chest_ease_cm} cm
                </Text>
              </View>
              <View style={styles.hairline} />
              <View style={styles.sheetRow}>
                <Text style={styles.sheetLabel}>
                  {isBottoms ? 'Lingkar Celana' : 'Lingkar Pakaian'}
                </Text>
                <Text style={styles.sheetMeta}>
                  Datar {activeGarment.chest_width} cm ·{' '}
                  {STRETCH_BADGE[activeGarment.stretch_type]}
                </Text>
                <Text style={styles.sheetVal}>
                  {2 * activeGarment.chest_width} cm
                </Text>
              </View>
              <View style={styles.hairline} />
              <View style={styles.sheetRow}>
                <Text style={styles.sheetLabel}>
                  {isBottoms ? 'Lingkar Pinggang Anda' : 'Lingkar Dada Anda'}
                </Text>
                <Text style={styles.sheetMeta}>Ukuran profil</Text>
                <Text style={styles.sheetVal}>
                  {isBottoms ? body.waist ?? body.chest - 14 : body.chest} cm
                </Text>
              </View>
            </View>

            <View style={styles.compareSection}>
              <Text style={styles.compareHeading}>
                Perbandingan Ukuran Standar (Ketuk untuk simulasi)
              </Text>
              <View style={styles.sheetWell}>
                {comparisonRows.map((row, idx) => {
                  const isCurrent =
                    activeGarment.chest_width === row.preset.chest_width;
                  const rowPrefix = row.fit.chest_ease_cm >= 0 ? '+' : '';
                  const tagLabel = FIT_VERDICT[row.fit.fit_label].tag;
                  return (
                    <View key={row.preset.size}>
                      <Pressable
                        onPress={() => {
                          Haptics.impactAsync(
                            Haptics.ImpactFeedbackStyle.Light
                          ).catch(() => {});
                          setActiveGarment((prev) => ({
                            ...prev,
                            chest_width: row.preset.chest_width,
                            shoulder:
                              row.preset.shoulder > 0
                                ? row.preset.shoulder
                                : undefined,
                            hem_width: row.preset.hem_width,
                            length: row.preset.length,
                          }));
                        }}
                        style={[
                          styles.compareRow,
                          isCurrent && styles.compareRowActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.compareSizeText,
                            isCurrent && styles.compareTextActive,
                          ]}
                        >
                          {row.preset.size}
                          {row.isRecommended ? ' ★' : ''}
                        </Text>
                        <Text style={styles.compareMetaText}>
                          {row.preset.chest_width} cm
                        </Text>
                        <Text style={styles.compareMetaText}>{tagLabel}</Text>
                        <Text
                          style={[
                            styles.compareEaseText,
                            isCurrent && styles.compareTextActive,
                          ]}
                        >
                          {rowPrefix}
                          {row.fit.chest_ease_cm} cm
                        </Text>
                      </Pressable>
                      {idx < comparisonRows.length - 1 ? (
                        <View style={styles.hairline} />
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </View>

            {activeFitResult.warnings.length > 0 ? (
              <View style={styles.warningBox}>
                {activeFitResult.warnings.map((w) => (
                  <Text key={w} style={styles.warningText}>
                    Catatan proporsi: {w}
                  </Text>
                ))}
              </View>
            ) : null}

            <View style={styles.sheetActions}>
              <Pill
                variant="chip"
                label="Ubah ukuran"
                onPress={() => {
                  setShowFitSheet(false);
                  navigation.goBack();
                }}
                style={styles.sheetBtn}
              />
              <Pill
                variant="primary"
                label="Coba kaos lain"
                onPress={() => {
                  setShowFitSheet(false);
                  navigation.popToTop();
                }}
                style={styles.sheetBtn}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.stage,
  },
  stageScroll: {
    flexGrow: 1,
  },
  stageCanvas: {
    width: '100%',
    height: '100%',
  },
  stageImage: {
    width: '100%',
    height: '100%',
  },
  compositeOverlay: {
    position: 'absolute',
    top: '21%',
    left: '17%',
    right: '17%',
    height: '38%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compositeGarmentImage: {
    width: '100%',
    height: '100%',
    opacity: 0.92,
    borderRadius: 16,
  },
  bottomFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 360,
  },
  garmentPinLeft: {
    position: 'absolute',
    top: '30%',
    left: '15%',
    padding: 4,
    borderRadius: 12,
    backgroundColor: theme.colors.card,
    ...theme.shadow,
  },
  pinThumb: {
    width: 38,
    height: 38,
    borderRadius: 8,
  },
  pinRemove: {
    position: 'absolute',
    top: -7,
    left: -7,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.danger,
  },
  fitPinRight: {
    position: 'absolute',
    top: '50%',
    right: '12%',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: theme.colors.card,
    alignItems: 'center',
    ...theme.shadow,
  },
  fitPinVal: {
    fontFamily: theme.font,
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.ink,
    fontVariant: ['tabular-nums'],
  },
  fitPinSub: {
    fontFamily: theme.font,
    fontSize: 10,
    fontWeight: '500',
    color: theme.colors.muted,
  },
  bottomPanel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: 10,
  },
  aiNoticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  aiNoticeBanner: {
    flex: 1,
    backgroundColor: theme.colors.glassStrong,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
  },
  aiNoticeText: {
    fontFamily: theme.font,
    fontSize: 11,
    fontWeight: '500',
    color: theme.colors.inkSoft,
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  carousel: {
    gap: 10,
    paddingHorizontal: 16,
  },
  tile: {
    width: 104,
    height: 112,
    borderRadius: theme.radius.tile,
    overflow: 'hidden',
    backgroundColor: theme.colors.glass,
    borderWidth: 2.5,
    borderColor: 'transparent',
  },
  tileSelected: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.card,
    ...theme.shadow,
  },
  tileImage: {
    width: '100%',
    height: '100%',
  },
  tileImageMuted: {
    opacity: 0.65,
  },
  tileBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    right: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    borderRadius: 8,
    paddingVertical: 2,
    alignItems: 'center',
  },
  tileBadgeText: {
    fontFamily: theme.font,
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.ink,
  },
  bottomActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
  },
  saveGalleryBtn: {
    flex: 1,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: theme.colors.card,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    paddingBottom: 34,
    gap: 16,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  sheetTitle: {
    fontFamily: theme.font,
    fontSize: 20,
    fontWeight: '700',
    color: theme.colors.ink,
    letterSpacing: -0.3,
  },
  sheetSubtitle: {
    fontFamily: theme.font,
    fontSize: 13,
    color: theme.colors.muted,
    marginTop: 3,
    maxWidth: 260,
  },
  sheetWell: {
    backgroundColor: theme.colors.well,
    borderRadius: theme.radius.tile,
    overflow: 'hidden',
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  hairline: {
    height: 1,
    backgroundColor: theme.colors.hairline,
    marginHorizontal: 14,
  },
  sheetLabel: {
    flex: 1.2,
    fontFamily: theme.font,
    fontSize: 14,
    fontWeight: '500',
    color: theme.colors.ink,
  },
  sheetMeta: {
    flex: 1.2,
    fontFamily: theme.font,
    fontSize: 12,
    color: theme.colors.muted,
  },
  sheetVal: {
    fontFamily: theme.font,
    fontVariant: ['tabular-nums'],
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.ink,
  },
  warningBox: {
    backgroundColor: theme.colors.warningBg,
    borderRadius: 14,
    padding: 12,
  },
  compareSection: {
    gap: 6,
  },
  compareHeading: {
    fontFamily: theme.font,
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.muted,
    paddingHorizontal: 2,
  },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  compareRowActive: {
    backgroundColor: 'rgba(44, 44, 46, 0.08)',
  },
  compareSizeText: {
    flex: 1.1,
    fontFamily: theme.font,
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.ink,
  },
  compareMetaText: {
    flex: 1,
    fontFamily: theme.font,
    fontSize: 12,
    color: theme.colors.muted,
  },
  compareEaseText: {
    width: 66,
    textAlign: 'right',
    fontFamily: theme.font,
    fontVariant: ['tabular-nums'],
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.inkSoft,
  },
  compareTextActive: {
    color: theme.colors.ink,
    fontWeight: '700',
  },
  warningText: {
    fontFamily: theme.font,
    fontSize: 13,
    fontWeight: '500',
    color: theme.colors.warningInk,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: 10,
  },
  sheetBtn: {
    flex: 1,
  },
});
