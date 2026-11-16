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
import * as ImagePicker from 'expo-image-picker';
import { Check, ImagePlus, RefreshCw, RotateCcw, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { CircleButton, Pill } from './ui';
import { theme } from '../theme';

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
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<'front' | 'back'>('back');
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [taking, setTaking] = useState(false);

  useEffect(() => {
    if (visible) {
      setCapturedUri(null);
      setTaking(false);
    }
  }, [visible, target]);

  const toggleFacing = () => {
    setFacing((prev) => (prev === 'back' ? 'front' : 'back'));
  };

  const handleSnap = async () => {
    if (!cameraRef.current || taking) return;
    setTaking(true);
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
          <Svg width="100%" height="100%" viewBox="0 0 300 440">
            {/* Sudut Frame Penanda (Corner Brackets) */}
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
              d="M 24 388 L 24 420 Q 24 426 30 426 L 62 426"
              stroke="#FFFFFF"
              strokeWidth={3}
              fill="none"
              strokeLinecap="round"
            />
            <Path
              d="M 238 426 L 270 426 Q 276 426 276 420 L 276 388"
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
              y2="414"
              stroke="rgba(255, 255, 255, 0.28)"
              strokeWidth={1}
              strokeDasharray="4 6"
            />

            {/* Siluet Kepala & Leher */}
            <Circle
              cx="150"
              cy="68"
              r="28"
              stroke="rgba(255, 255, 255, 0.85)"
              strokeWidth={2}
              strokeDasharray="6 4"
              fill="rgba(255, 255, 255, 0.04)"
            />

            {/* Siluet Bahu, Lengan & Badan */}
            <Path
              d="M 136 96 L 136 110 C 112 114, 80 122, 68 148 L 54 256 C 52 266, 66 270, 72 260 L 88 176 L 94 316 L 100 408 L 138 408 L 144 330 L 156 330 L 162 408 L 200 408 L 206 316 L 212 176 L 228 260 C 234 270, 248 266, 246 256 L 232 148 C 220 122, 188 114, 164 110 L 164 96"
              stroke="rgba(255, 255, 255, 0.85)"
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
                x1="72"
                y1="132"
                x2="228"
                y2="132"
                stroke="#64D2FF"
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
              {/* Dada */}
              <Line
                x1="88"
                y1="184"
                x2="212"
                y2="184"
                stroke="#30D158"
                strokeWidth={1.8}
                strokeDasharray="6 4"
              />
              {/* Pinggang */}
              <Line
                x1="94"
                y1="258"
                x2="206"
                y2="258"
                stroke="rgba(255, 255, 255, 0.55)"
                strokeWidth={1.4}
                strokeDasharray="5 4"
              />
            </G>
          </Svg>

          {/* Label Indikator Garis */}
          <View style={[styles.guideBadge, { top: '28%' }]}>
            <Text style={styles.guideBadgeText}>GARIS BAHU</Text>
          </View>
          <View style={[styles.guideBadge, styles.guideBadgeActive, { top: '40%' }]}>
            <Text style={styles.guideBadgeText}>LINGKAR DADA</Text>
          </View>
          <View style={[styles.guideBadge, { top: '57%' }]}>
            <Text style={styles.guideBadgeText}>PINGGANG</Text>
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
          </View>
        )}

        {/* Top Bar Overlay */}
        <View style={[styles.topOverlay, { paddingTop: insets.top + 10 }]}>
          <CircleButton icon={X} accessibilityLabel="Tutup kamera" onPress={onClose} />
          <View style={styles.instructionPill}>
            <Text style={styles.instructionTitle}>
              {target === 'person' ? 'Paskan Tubuh ke Frame' : 'Paskan Kaos ke Frame'}
            </Text>
            <Text style={styles.instructionSub}>
              {target === 'person'
                ? 'Berdiri tegak menghadap depan sesuai garis bahu & dada'
                : 'Bentangkan kaos menghadap depan di dalam siluet'}
            </Text>
          </View>
          <View style={{ width: 42 }} />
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
                    onClose();
                    onPickGallery();
                  }}
                  style={styles.sideControl}
                >
                  <ImagePlus size={22} color="#FFFFFF" strokeWidth={1.8} />
                  <Text style={styles.sideControlText}>Galeri</Text>
                </Pressable>

                <Pressable
                  onPress={handleSnap}
                  disabled={taking}
                  style={({ pressed }) => [
                    styles.shutterOuter,
                    pressed && { transform: [{ scale: 0.94 }] },
                  ]}
                  accessibilityLabel="Ambil foto"
                >
                  <View style={styles.shutterInner} />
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
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
  },
  confirmRow: {
    flexDirection: 'row',
    gap: 12,
  },
  confirmBtn: {
    flex: 1,
  },
});
