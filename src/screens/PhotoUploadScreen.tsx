import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Camera, ImagePlus, Scan, X } from 'lucide-react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { TryOnStackParamList } from '../navigation/types';
import { ClosetGarment, useCloset } from '../hooks/useCloset';
import { Pill, TopBar, useDockSpace } from '../components/ui';
import { CameraFrameModal } from '../components/CameraFrameModal';
import { theme } from '../theme';

type Props = NativeStackScreenProps<TryOnStackParamList, 'PhotoUpload'>;

const SAMPLE_PERSON_URI =
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=600&auto=format&fit=crop&q=80';
const SAMPLE_GARMENT_URI =
  'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=600&auto=format&fit=crop&q=80';

export default function PhotoUploadScreen({ navigation, route }: Props) {
  const [personPhotoUri, setPersonPhotoUri] = useState<string | null>(null);
  const [garmentPhotoUri, setGarmentPhotoUri] = useState<string | null>(null);
  const [garmentPreset, setGarmentPreset] = useState<ClosetGarment | null>(null);
  const [garmentSource, setGarmentSource] = useState<'camera' | 'gallery' | null>(null);
  const [cameraModalTarget, setCameraModalTarget] = useState<'person' | 'garment' | null>(
    null
  );
  const [showStageGuide, setShowStageGuide] = useState(true);
  const { garments } = useCloset();
  const dockSpace = useDockSpace();

  // A garment tapped in the Closet arrives here preselected.
  const incoming = route.params?.garment;
  useEffect(() => {
    if (incoming) {
      setGarmentPreset(incoming);
      setGarmentSource(null);
      setGarmentPhotoUri(incoming.uri);
    }
  }, [incoming]);

  const applySelectedUri = (
    target: 'person' | 'garment',
    uri: string,
    source: 'camera' | 'gallery'
  ) => {
    if (target === 'person') {
      setPersonPhotoUri(uri);
    } else {
      setGarmentPreset(null);
      setGarmentSource(source);
      setGarmentPhotoUri(uri);
    }
  };

  const openCameraWithFrame = (target: 'person' | 'garment') => {
    setCameraModalTarget(target);
  };

  const pickImage = async (target: 'person' | 'garment') => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Izin Diperlukan', 'Izinkan akses galeri untuk memilih foto.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.85,
    });

    if (!result.canceled && result.assets[0]?.uri) {
      applySelectedUri(target, result.assets[0].uri, 'gallery');
    }
  };

  const choosePhotoSource = (target: 'person' | 'garment') => {
    Alert.alert(
      target === 'person' ? 'Foto Tubuh' : 'Foto Pakaian',
      'Pilih cara menambahkan foto',
      [
        {
          text: 'Kamera (Dengan Frame Pemandu)',
          onPress: () => openCameraWithFrame(target),
        },
        { text: 'Pilih dari Galeri', onPress: () => pickImage(target) },
        { text: 'Batal', style: 'cancel' },
      ]
    );
  };

  const selectClosetGarment = (garment: ClosetGarment) => {
    setGarmentPreset(garment);
    setGarmentSource(null);
    setGarmentPhotoUri(garment.uri);
  };

  const clearGarment = () => {
    setGarmentPreset(null);
    setGarmentSource(null);
    setGarmentPhotoUri(null);
  };

  const canProceed = Boolean(personPhotoUri && garmentPhotoUri);
  const cameraGarmentSelected = Boolean(
    garmentPhotoUri && !garmentPreset && garmentSource === 'camera'
  );
  const galleryGarmentSelected = Boolean(
    garmentPhotoUri && !garmentPreset && garmentSource === 'gallery'
  );

  return (
    <View style={styles.screen}>
      {personPhotoUri ? (
        <View style={StyleSheet.absoluteFill}>
          <Image
            source={{ uri: personPhotoUri }}
            style={styles.stageImage}
            resizeMode="cover"
          />
          {showStageGuide ? (
            <View style={styles.stageGuideOverlay} pointerEvents="none">
              <Svg width="100%" height="100%" viewBox="0 0 300 440">
                <Path
                  d="M 28 54 L 28 22 Q 28 16 34 16 L 66 16 M 234 16 L 266 16 Q 272 16 272 22 L 272 54 M 28 386 L 28 418 Q 28 424 34 424 L 66 424 M 234 424 L 266 424 Q 272 424 272 418 L 272 386"
                  stroke="rgba(255, 255, 255, 0.85)"
                  strokeWidth={2.5}
                  fill="none"
                  strokeLinecap="round"
                />
                <Circle
                  cx="150"
                  cy="70"
                  r="26"
                  stroke="rgba(255, 255, 255, 0.65)"
                  strokeWidth={1.8}
                  strokeDasharray="5 4"
                  fill="none"
                />
                <Path
                  d="M 136 96 L 136 110 C 112 114, 80 122, 68 148 L 54 256 C 52 266, 66 270, 72 260 L 88 176 L 94 316 L 100 404 L 138 404 L 144 330 L 156 330 L 162 404 L 200 404 L 206 316 L 212 176 L 228 260 C 234 270, 248 266, 246 256 L 232 148 C 220 122, 188 114, 164 110 L 164 96"
                  stroke="rgba(255, 255, 255, 0.65)"
                  strokeWidth={1.8}
                  strokeDasharray="6 4"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <Line
                  x1="88"
                  y1="184"
                  x2="212"
                  y2="184"
                  stroke="rgba(48, 209, 88, 0.85)"
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                />
              </Svg>
            </View>
          ) : null}
        </View>
      ) : (
        <Pressable
          style={styles.emptyStage}
          onPress={() => openCameraWithFrame('person')}
        >
          <View style={styles.emptyFrameBox}>
            <Svg width={190} height={220} viewBox="0 0 220 260">
              {/* Sudut Frame */}
              <Path
                d="M 16 40 L 16 18 Q 16 12 22 12 L 44 12 M 176 12 L 198 12 Q 204 12 204 18 L 204 40 M 16 220 L 16 242 Q 16 248 22 248 L 44 248 M 176 248 L 198 248 Q 204 248 204 242 L 204 220"
                stroke={theme.colors.inkSoft}
                strokeWidth={2.4}
                fill="none"
                strokeLinecap="round"
              />
              {/* Siluet Kepala & Bahu/Badan */}
              <Circle
                cx="110"
                cy="54"
                r="20"
                stroke={theme.colors.muted}
                strokeWidth={1.8}
                strokeDasharray="5 4"
                fill="none"
              />
              <Path
                d="M 98 76 L 98 86 C 78 90, 56 98, 48 118 L 38 192 C 36 200, 48 202, 52 194 L 64 136 L 68 232 L 152 232 L 156 136 L 168 194 C 172 202, 184 200, 182 192 L 172 118 C 164 98, 142 90, 122 86 L 122 76"
                stroke={theme.colors.muted}
                strokeWidth={1.8}
                strokeDasharray="5 4"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Line
                x1="64"
                y1="142"
                x2="156"
                y2="142"
                stroke={theme.colors.inkSoft}
                strokeWidth={1.4}
                strokeDasharray="4 4"
              />
            </Svg>
          </View>
          <Text style={styles.emptyTitle}>Paskan Tubuh ke Frame</Text>
          <Text style={styles.emptySub}>
            Ambil foto dengan pemandu siluet tubuh atau pilih dari galeri
          </Text>
          <View style={styles.stageActions}>
            <Pill
              label="Buka Kamera & Frame"
              icon={Camera}
              variant="chipActive"
              onPress={() => openCameraWithFrame('person')}
            />
            <Pill
              label="Galeri"
              icon={ImagePlus}
              onPress={() => pickImage('person')}
            />
          </View>
        </Pressable>
      )}

      <LinearGradient
        colors={['rgba(218, 218, 220, 0)', theme.colors.stage]}
        locations={[0, 0.55]}
        pointerEvents="none"
        style={styles.bottomFade}
      />

      <TopBar
        overlay
        title="Studio"
        left={
          <Pill
            label="Contoh"
            onPress={() => {
              setPersonPhotoUri(SAMPLE_PERSON_URI);
              setGarmentPreset(null);
              setGarmentSource('gallery');
              setGarmentPhotoUri(SAMPLE_GARMENT_URI);
            }}
          />
        }
        right={
          <View style={styles.topRightRow}>
            {personPhotoUri ? (
              <Pill
                label={showStageGuide ? 'Frame On' : 'Frame Off'}
                icon={Scan}
                onPress={() => setShowStageGuide((prev) => !prev)}
              />
            ) : null}
            <Pill
              label={personPhotoUri ? 'Ganti' : 'Foto'}
              icon={Camera}
              onPress={() => choosePhotoSource('person')}
            />
          </View>
        }
      />

      {garmentPhotoUri ? (
        <View style={styles.garmentTag}>
          <Image source={{ uri: garmentPhotoUri }} style={styles.garmentTagImage} />
          <Pressable
            hitSlop={10}
            onPress={clearGarment}
            style={styles.tagRemove}
            accessibilityLabel="Hapus kaos"
          >
            <X size={11} strokeWidth={3} color={theme.colors.onInk} />
          </Pressable>
        </View>
      ) : null}

      <View style={[styles.bottomPanel, { paddingBottom: dockSpace }]}>
        <Text style={styles.panelLabel}>Pilih kaos</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.carousel}
        >
          <Pressable
            onPress={() => openCameraWithFrame('garment')}
            style={[styles.tile, cameraGarmentSelected && styles.tileSelected]}
          >
            {cameraGarmentSelected && garmentPhotoUri ? (
              <Image source={{ uri: garmentPhotoUri }} style={styles.tileImage} />
            ) : (
              <>
                <Camera size={24} strokeWidth={1.8} color={theme.colors.inkSoft} />
                <Text style={styles.tileText}>Kamera</Text>
              </>
            )}
          </Pressable>

          <Pressable
            onPress={() => pickImage('garment')}
            style={[styles.tile, galleryGarmentSelected && styles.tileSelected]}
          >
            {galleryGarmentSelected && garmentPhotoUri ? (
              <Image source={{ uri: garmentPhotoUri }} style={styles.tileImage} />
            ) : (
              <>
                <ImagePlus size={24} strokeWidth={1.8} color={theme.colors.inkSoft} />
                <Text style={styles.tileText}>Galeri</Text>
              </>
            )}
          </Pressable>

          {garments.map((g) => {
            const selected = garmentPreset?.id === g.id;
            return (
              <Pressable
                key={g.id}
                onPress={() => selectClosetGarment(g)}
                style={[styles.tile, selected && styles.tileSelected]}
              >
                <Image source={{ uri: g.uri }} style={styles.tileImage} />
              </Pressable>
            );
          })}
        </ScrollView>

        <Pill
          variant="primary"
          label="Lanjut ukuran"
          disabled={!canProceed}
          style={styles.primary}
          onPress={() => {
            if (personPhotoUri && garmentPhotoUri) {
              navigation.navigate('SizeInput', {
                personPhotoUri,
                garmentPhotoUri,
                garmentPreset: garmentPreset ?? undefined,
              });
            }
          }}
        />
      </View>

      <CameraFrameModal
        visible={cameraModalTarget !== null}
        target={cameraModalTarget ?? 'person'}
        onClose={() => setCameraModalTarget(null)}
        onCapture={(uri) => {
          const target = cameraModalTarget ?? 'person';
          setCameraModalTarget(null);
          applySelectedUri(target, uri, 'camera');
        }}
        onPickGallery={() => {
          const target = cameraModalTarget ?? 'person';
          pickImage(target);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.stage,
  },
  stageImage: {
    ...StyleSheet.absoluteFill,
  },
  stageGuideOverlay: {
    ...StyleSheet.absoluteFill,
    paddingTop: 92,
    paddingBottom: 230,
    paddingHorizontal: 28,
  },
  emptyStage: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingBottom: 210,
    paddingHorizontal: 24,
  },
  emptyFrameBox: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontFamily: theme.font,
    fontSize: 17,
    fontWeight: '700',
    color: theme.colors.ink,
  },
  emptySub: {
    fontFamily: theme.font,
    fontSize: 13,
    color: theme.colors.muted,
    textAlign: 'center',
    maxWidth: 260,
  },
  stageActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  topRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bottomFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 380,
  },
  garmentTag: {
    position: 'absolute',
    top: '30%',
    left: '16%',
    padding: 4,
    borderRadius: 12,
    backgroundColor: theme.colors.card,
    ...theme.shadow,
  },
  garmentTagImage: {
    width: 40,
    height: 40,
    borderRadius: 8,
  },
  tagRemove: {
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
  bottomPanel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: 12,
  },
  panelLabel: {
    fontFamily: theme.font,
    fontSize: 13,
    fontWeight: '500',
    color: theme.colors.inkSoft,
    paddingHorizontal: 20,
  },
  carousel: {
    gap: 10,
    paddingHorizontal: 16,
  },
  tile: {
    width: 92,
    height: 104,
    borderRadius: theme.radius.tile,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    overflow: 'hidden',
    backgroundColor: theme.colors.glass,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  tileSelected: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.card,
  },
  tileImage: {
    width: '100%',
    height: '100%',
  },
  tileText: {
    fontFamily: theme.font,
    fontSize: 12,
    fontWeight: '500',
    color: theme.colors.inkSoft,
  },
  primary: {
    marginHorizontal: 16,
  },
});
