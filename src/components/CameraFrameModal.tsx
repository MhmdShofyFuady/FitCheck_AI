import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { Check, ImagePlus, RefreshCw, RotateCcw, Timer, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { CircleButton, Pill } from './ui';
import { theme } from '../theme';

const TIMER_OPTIONS = [3, 5, 10, 0] as const;

type Props = {
  visible: boolean;
  target: 'person' | 'garment';
  onClose: () => void;
  onCapture: (uri: string) => void;
  onPickGallery: () => void;
};

export function CameraFrameModal({
  visible,
  target,
  onClose,
  onCapture,
  onPickGallery,
}: Props) {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<'front' | 'back'>('back');
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [taking, setTaking] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState<(typeof TIMER_OPTIONS)[number]>(3);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flashScreen, setFlashScreen] = useState(false);

  const clearCountdownTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setCountdown(null);
  };

  useEffect(() => {
    if (visible) {
      setCapturedUri(null);
      setTaking(false);
      setFlashScreen(false);
      clearCountdownTimer();
    } else {
      clearCountdownTimer();
    }
    return () => clearCountdownTimer();
  }, [visible, target]);

  const toggleFacing = () => {
    setFacing((prev) => (prev === 'back' ? 'front' : 'back'));
  };

  const cycleTimer = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setTimerSeconds((prev) => {
      const idx = TIMER_OPTIONS.indexOf(prev);
      return TIMER_OPTIONS[(idx + 1) % TIMER_OPTIONS.length] ?? 3;
    });
  };

  const executeSnap = async () => {
    if (!cameraRef.current || taking) return;
    setTaking(true);
    setFlashScreen(true);
    setTimeout(() => setFlashScreen(false), 140);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
      });
      if (photo?.uri) {
        setCapturedUri(photo.uri);
      }
    } catch {
      // Fallback ke kamera sistem jika CameraView tidak mendukung di perangkat/simulator
      try {
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.85,
        });
        if (!res.canceled && res.assets[0]?.uri) {
          setCapturedUri(res.assets[0].uri);
        }
      } catch {
        Alert.alert('Gagal', 'Tidak dapat mengambil gambar dari kamera.');
      }
    } finally {
      setTaking(false);
    }
  };

  const handleShutterPress = () => {
    if (taking) return;

    // Jika sedang hitung mundur, ketuk lagi untuk membatalkan
    if (countdown !== null) {
      clearCountdownTimer();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      return;
    }

    if (timerSeconds === 0) {
      executeSnap();
      return;
    }

    let remaining = timerSeconds;
    setCountdown(remaining);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    timerRef.current = setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        setCountdown(remaining);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      } else {
        clearCountdownTimer();
        executeSnap();
      }
    }, 1000);
  };

  const handleConfirm = () => {
    if (capturedUri) {
      const uri = capturedUri;
      setCapturedUri(null);
      onCapture(uri);
    }
  };

  const renderAlignmentGuide = () => {
    if (target === 'person') {
      return (
        <View style={styles.guideContainer} pointerEvents="none">
          <Svg width="100%" height="100%" viewBox="0 0 300 400">
            {/* Sudut Frame Penanda Setengah Badan (Corner Brackets) */}
            <Path
              d="M 24 52 L 24 20 Q 24 14 30 14 L 62 14"
              stroke="#FFFFFF"
              strokeWidth={3}
              fill="none"
              strokeLinecap="round"
            />
            <Path
              d="M 238 14 L 270 14 Q 276 14 276 20 L 276 52"
              stroke="#FFFFFF"
              strokeWidth={3}
              fill="none"
              strokeLinecap="round"
            />
            <Path
              d="M 24 348 L 24 380 Q 24 386 30 386 L 62 386"
              stroke="#FFFFFF"
              strokeWidth={3}
              fill="none"
              strokeLinecap="round"
            />
            <Path
              d="M 238 386 L 270 386 Q 276 386 276 380 L 276 348"
              stroke="#FFFFFF"
              strokeWidth={3}
              fill="none"
              strokeLinecap="round"
            />

            {/* Garis Vertikal Tengah */}
            <Line
              x1="150"
              y1="26"
              x2="150"
              y2="374"
              stroke="rgba(255, 255, 255, 0.28)"
              strokeWidth={1}
              strokeDasharray="4 6"
            />

            {/* Siluet Kepala (Proporsi Setengah Badan) */}
            <Circle
              cx="150"
              cy="86"
              r="38"
              stroke="rgba(255, 255, 255, 0.88)"
              strokeWidth={2.2}
              strokeDasharray="6 4"
              fill="rgba(255, 255, 255, 0.04)"
            />

            {/* Siluet Setengah Badan: Leher, Bahu, Lengan & Torso hingga Pinggang (Tanpa Kaki) */}
            <Path
              d="M 132 124 L 130 144 C 104 148, 66 158, 52 192 L 36 336 C 34 348, 52 352, 58 340 L 76 228 L 82 364 Q 150 370 218 364 L 224 228 L 242 340 C 248 352, 266 348, 264 336 L 248 192 C 234 158, 196 148, 170 144 L 168 124"
              stroke="rgba(255, 255, 255, 0.88)"
              strokeWidth={2.2}
              strokeDasharray="7 5"
              fill="rgba(255, 255, 255, 0.05)"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Garis Panduan Bahu, Dada, dan Pinggang */}
            <G>
              {/* Bahu */}
              <Line
                x1="58"
                y1="176"
                x2="242"
                y2="176"
                stroke="#64D2FF"
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
              {/* Dada */}
              <Line
                x1="78"
                y1="246"
                x2="222"
                y2="246"
                stroke="#30D158"
                strokeWidth={1.8}
                strokeDasharray="6 4"
              />
              {/* Pinggang (Batas Bawah Setengah Badan) */}
              <Line
                x1="82"
                y1="342"
                x2="218"
                y2="342"
                stroke="rgba(255, 255, 255, 0.6)"
                strokeWidth={1.4}
                strokeDasharray="5 4"
              />
            </G>
          </Svg>

          {/* Label Indikator Garis */}
          <View style={[styles.guideBadge, { top: '41%' }]}>
            <Text style={styles.guideBadgeText}>GARIS BAHU</Text>
          </View>
          <View style={[styles.guideBadge, styles.guideBadgeActive, { top: '57%' }]}>
            <Text style={styles.guideBadgeText}>LINGKAR DADA</Text>
          </View>
          <View style={[styles.guideBadge, { top: '78%' }]}>
            <Text style={styles.guideBadgeText}>BATAS PINGGANG</Text>
          </View>
        </View>
      );
    }

    // Siluet Pakaian / Kaos (ketika memotret pakaian)
    return (
      <View style={styles.guideContainer} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 300 440">
          <Rect
            x="26"
            y="46"
            width="248"
            height="348"
            rx="24"
            stroke="rgba(255, 255, 255, 0.35)"
            strokeWidth={1.5}
            strokeDasharray="6 6"
            fill="none"
          />
          {/* Siluet Kaos Lengan Pendek */}
          <Path
            d="M 114 96 C 126 112, 174 112, 186 96 L 232 118 L 260 174 L 222 194 L 204 160 L 204 344 L 96 344 L 96 160 L 78 194 L 40 174 L 68 118 Z"
            stroke="rgba(255, 255, 255, 0.9)"
            strokeWidth={2.4}
            strokeDasharray="7 5"
            fill="rgba(255, 255, 255, 0.06)"
            strokeLinejoin="round"
          />
          {/* Garis Lebar Dada Kaos */}
          <Line
            x1="96"
            y1="196"
            x2="204"
            y2="196"
            stroke="#30D158"
            strokeWidth={1.8}
            strokeDasharray="5 4"
          />
        </Svg>
        <View style={[styles.guideBadge, styles.guideBadgeActive, { top: '43%' }]}>
          <Text style={styles.guideBadgeText}>LEBAR DADA KAOS</Text>
        </View>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.screen}>
        {!permission ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color="#FFFFFF" size="large" />
          </View>
        ) : !permission.granted ? (
          <View style={styles.centerBox}>
            <Text style={styles.permTitle}>Izin Kamera Diperlukan</Text>
            <Text style={styles.permSub}>
              Aktifkan kamera untuk menampilkan frame pemandu ukuran tubuh dan pakaian.
            </Text>
            <View style={styles.permActions}>
              <Pill label="Izinkan Kamera" variant="primary" onPress={requestPermission} />
              <Pill
                label="Pilih dari Galeri"
                onPress={() => {
                  onClose();
                  onPickGallery();
                }}
              />
              <Pill label="Tutup" variant="chip" onPress={onClose} />
            </View>
          </View>
        ) : capturedUri ? (
          <View style={styles.previewContainer}>
            <Image
              source={{ uri: capturedUri }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
            />
            {renderAlignmentGuide()}
          </View>
        ) : (
          <View style={styles.cameraContainer}>
            <CameraView
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              facing={facing}
            />
            {renderAlignmentGuide()}

            {countdown !== null ? (
              <View style={styles.countdownOverlay} pointerEvents="none">
                <View style={styles.countdownCircle}>
                  <Text style={styles.countdownNumber}>{countdown}</Text>
                </View>
                <Text style={styles.countdownHint}>
                  Siapkan posisi di dalam frame...
                </Text>
              </View>
            ) : null}

            {flashScreen ? (
              <View style={styles.flashOverlay} pointerEvents="none" />
            ) : null}
          </View>
        )}

        {/* Top Bar Overlay */}
        <View style={[styles.topOverlay, { paddingTop: insets.top + 10 }]}>
          <CircleButton icon={X} accessibilityLabel="Tutup kamera" onPress={onClose} />
          <View style={styles.instructionPill}>
            <Text style={styles.instructionTitle}>
              {target === 'person' ? 'Frame Setengah Badan' : 'Paskan Kaos ke Frame'}
            </Text>
            <Text style={styles.instructionSub}>
              {target === 'person'
                ? 'Posisikan kepala, bahu, hingga pinggang di dalam garis frame'
                : 'Bentangkan kaos menghadap depan di dalam siluet'}
            </Text>
          </View>
          <Pressable
            onPress={cycleTimer}
            style={[
              styles.timerBtn,
              timerSeconds > 0 && styles.timerBtnActive,
            ]}
            accessibilityLabel="Ubah durasi timer kamera"
          >
            <Timer size={15} color="#FFFFFF" strokeWidth={2} />
            <Text style={styles.timerBtnText}>
              {timerSeconds === 0 ? 'Off' : `${timerSeconds}d`}
            </Text>
          </Pressable>
        </View>

        {/* Bottom Controls */}
        {permission?.granted ? (
          <View
            style={[
              styles.bottomBar,
              { paddingBottom: Math.max(insets.bottom + 16, 28) },
            ]}
          >
            {capturedUri ? (
              <View style={styles.confirmRow}>
                <Pill
                  label="Foto Ulang"
                  icon={RotateCcw}
                  onPress={() => setCapturedUri(null)}
                  style={styles.confirmBtn}
                />
                <Pill
                  label="Gunakan Foto"
                  variant="primary"
                  icon={Check}
                  onPress={handleConfirm}
                  style={styles.confirmBtn}
                />
              </View>
            ) : (
              <View style={styles.shutterRow}>
                <Pressable
                  onPress={() => {
                    clearCountdownTimer();
                    onClose();
                    onPickGallery();
                  }}
                  style={styles.sideControl}
                >
                  <ImagePlus size={22} color="#FFFFFF" strokeWidth={1.8} />
                  <Text style={styles.sideControlText}>Galeri</Text>
                </Pressable>

                <Pressable
                  onPress={handleShutterPress}
                  disabled={taking}
                  style={({ pressed }) => [
                    styles.shutterOuter,
                    countdown !== null && styles.shutterOuterCounting,
                    pressed && { transform: [{ scale: 0.94 }] },
                  ]}
                  accessibilityLabel={
                    countdown !== null ? 'Batalkan hitung mundur' : 'Ambil foto'
                  }
                >
                  <View
                    style={[
                      styles.shutterInner,
                      countdown !== null && styles.shutterInnerCounting,
                    ]}
                  >
                    {countdown !== null ? (
                      <X size={24} color="#FFFFFF" strokeWidth={2.5} />
                    ) : null}
                  </View>
                </Pressable>

                <Pressable onPress={toggleFacing} style={styles.sideControl}>
                  <RefreshCw size={22} color="#FFFFFF" strokeWidth={1.8} />
                  <Text style={styles.sideControlText}>
                    {facing === 'back' ? 'Depan' : 'Belakang'}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#0E0F12',
  },
  cameraContainer: {
    flex: 1,
  },
  previewContainer: {
    flex: 1,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 12,
  },
  permTitle: {
    fontFamily: theme.font,
    fontSize: 19,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  permSub: {
    fontFamily: theme.font,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.72)',
    textAlign: 'center',
  },
  permActions: {
    width: '100%',
    gap: 10,
    marginTop: 12,
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  instructionPill: {
    flex: 1,
    backgroundColor: 'rgba(18, 19, 23, 0.78)',
    borderRadius: 18,
    paddingVertical: 8,
    paddingHorizontal: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  instructionTitle: {
    fontFamily: theme.font,
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  instructionSub: {
    fontFamily: theme.font,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.78)',
    textAlign: 'center',
    marginTop: 2,
  },
  guideContainer: {
    ...StyleSheet.absoluteFill,
    paddingTop: 96,
    paddingBottom: 132,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideBadge: {
    position: 'absolute',
    right: 36,
    backgroundColor: 'rgba(15, 16, 20, 0.72)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  guideBadgeActive: {
    borderColor: '#30D158',
    backgroundColor: 'rgba(16, 48, 26, 0.82)',
  },
  guideBadgeText: {
    fontFamily: theme.font,
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.4,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 18,
    paddingHorizontal: 24,
    backgroundColor: 'rgba(12, 13, 16, 0.75)',
  },
  shutterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  sideControl: {
    width: 68,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  sideControlText: {
    fontFamily: theme.font,
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  shutterOuterCounting: {
    borderColor: theme.colors.danger,
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInnerCounting: {
    backgroundColor: theme.colors.danger,
  },
  timerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(18, 19, 23, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  timerBtnActive: {
    borderColor: '#30D158',
    backgroundColor: 'rgba(16, 48, 26, 0.85)',
  },
  timerBtnText: {
    fontFamily: theme.font,
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  countdownOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  countdownCircle: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: 'rgba(14, 15, 18, 0.78)',
    borderWidth: 3,
    borderColor: '#30D158',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countdownNumber: {
    fontFamily: theme.font,
    fontSize: 54,
    fontWeight: '800',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  countdownHint: {
    fontFamily: theme.font,
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
    backgroundColor: 'rgba(14, 15, 18, 0.75)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
    overflow: 'hidden',
  },
  flashOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },
  confirmRow: {
    flexDirection: 'row',
    gap: 12,
  },
  confirmBtn: {
    flex: 1,
  },
});
