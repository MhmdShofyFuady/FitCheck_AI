import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useFocusEffect } from '@react-navigation/native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Download, Heart, Plus, Search, Share2, Trash2, X } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { MainTabParamList } from '../navigation/types';
import { ClosetGarment, ClosetResult, useCloset } from '../hooks/useCloset';
import { GarmentCategory, StretchType } from '../utils/estimator';
import { ensureLocalImageFile } from '../utils/tryonApi';
import { CircleButton, Pill, SegmentedControl, TopBar, useDockSpace } from '../components/ui';
import { theme } from '../theme';

type Props = BottomTabScreenProps<MainTabParamList, 'ClosetTab'>;
type Segment = 'garments' | 'results';
type Filter = 'favorite' | 'all' | GarmentCategory | StretchType;

const FILTERS: { label: string; value: Filter }[] = [
  { label: 'Favorit', value: 'favorite' },
  { label: 'Semua', value: 'all' },
  { label: 'Atasan', value: 'tshirt' },
  { label: 'Outer', value: 'outerwear' },
  { label: 'Celana', value: 'bottoms' },
  { label: 'Kaku', value: 'kaku' },
  { label: 'Semi Stretch', value: 'sedikit_stretch' },
  { label: 'Stretch', value: 'stretch' },
];

export default function ClosetScreen({ navigation }: Props) {
  const { user } = useAuth();
  const {
    enabled,
    garments,
    results,
    loading,
    refresh,
    deleteGarment,
    deleteResult,
  } = useCloset();
  const dockSpace = useDockSpace();
  const [segment, setSegment] = useState<Segment>('garments');
  const [filter, setFilter] = useState<Filter>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [favorites, setFavorites] = useState<string[]>([]);
  const [previewResult, setPreviewResult] = useState<ClosetResult | null>(null);

  const previewScale = useSharedValue(1);
  const savedPreviewScale = useSharedValue(1);
  const previewTx = useSharedValue(0);
  const previewTy = useSharedValue(0);
  const savedPreviewTx = useSharedValue(0);
  const savedPreviewTy = useSharedValue(0);

  const openPreview = (item: ClosetResult | null) => {
    previewScale.value = 1;
    savedPreviewScale.value = 1;
    previewTx.value = 0;
    previewTy.value = 0;
    savedPreviewTx.value = 0;
    savedPreviewTy.value = 0;
    setPreviewResult(item);
  };

  const pinchGesture = usePinchGesture({
    onActivate: () => {
      'worklet';
      savedPreviewScale.value = previewScale.value;
    },
    onUpdate: (e) => {
      'worklet';
      previewScale.value = Math.min(4, Math.max(0.5, savedPreviewScale.value * e.scale));
    },
    onDeactivate: () => {
      'worklet';
      savedPreviewScale.value = previewScale.value;
    },
  });

  const panGesture = usePanGesture({
    minPointers: 1,
    maxPointers: 2,
    onActivate: () => {
      'worklet';
      savedPreviewTx.value = previewTx.value;
      savedPreviewTy.value = previewTy.value;
    },
    onUpdate: (e) => {
      'worklet';
      previewTx.value = savedPreviewTx.value + e.translationX;
      previewTy.value = savedPreviewTy.value + e.translationY;
    },
    onDeactivate: () => {
      'worklet';
      savedPreviewTx.value = previewTx.value;
      savedPreviewTy.value = previewTy.value;
    },
  });

  const doubleTapGesture = useTapGesture({
    numberOfTaps: 2,
    onDeactivate: (e) => {
      'worklet';
      if (e.canceled) return;
      const next = Math.abs(previewScale.value - 1) > 0.05 ? 1 : 2;
      previewScale.value = withSpring(next);
      savedPreviewScale.value = next;
      previewTx.value = withSpring(0);
      previewTy.value = withSpring(0);
      savedPreviewTx.value = 0;
      savedPreviewTy.value = 0;
    },
  });

  const previewGesture = useSimultaneousGestures(
    pinchGesture,
    panGesture,
    doubleTapGesture
  );

  const previewAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: previewTx.value },
      { translateY: previewTy.value },
      { scale: previewScale.value },
    ],
  }));

  const handleSavePreviewToGallery = async () => {
    if (!previewResult) return;
    try {
      const perm = await requestPermissionsAsync(true);
      if (perm.status !== 'granted') {
        Alert.alert('Izin Diperlukan', 'Izinkan akses galeri untuk menyimpan gambar.');
        return;
      }
      const localUri = await ensureLocalImageFile(previewResult.uri);
      await Asset.create(localUri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert('Tersimpan', 'Foto berhasil disimpan ke galeri perangkat Anda.');
    } catch (err) {
      Alert.alert(
        'Gagal Menyimpan',
        err instanceof Error ? err.message : 'Tidak dapat menyimpan gambar.'
      );
    }
  };

  const handleSharePreview = async () => {
    if (!previewResult) return;
    try {
      if (!(await Sharing.isAvailableAsync())) return;
      const localUri = await ensureLocalImageFile(previewResult.uri);
      await Sharing.shareAsync(localUri, { mimeType: 'image/jpeg' });
    } catch {}
  };

  const favoritesStorageKey = `@closet_favorites_${user?.id ?? 'guest'}`;

  useEffect(() => {
    AsyncStorage.getItem(favoritesStorageKey)
      .then((raw) => setFavorites(raw ? JSON.parse(raw) : []))
      .catch(() => setFavorites([]));
  }, [favoritesStorageKey]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  const toggleFavorite = (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id];
      AsyncStorage.setItem(favoritesStorageKey, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const confirmDeleteGarment = (garment: ClosetGarment) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    Alert.alert(
      'Hapus Kaos',
      `Hapus ${garment.label ? `"${garment.label}"` : 'kaos ini'} dari Lemari Anda?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: () => deleteGarment(garment),
        },
      ]
    );
  };

  const confirmDeleteResult = (result: ClosetResult) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    Alert.alert('Hapus Hasil Try-On', 'Hapus foto hasil try-on ini dari Lemari?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: () => {
          if (previewResult?.id === result.id) {
            setPreviewResult(null);
          }
          deleteResult(result);
        },
      },
    ]);
  };

  const visibleGarments = useMemo(() => {
    let base = garments;
    if (filter === 'favorite') {
      base = base.filter((g) => favorites.includes(g.id));
    } else if (filter === 'tshirt' || filter === 'outerwear' || filter === 'bottoms') {
      base = base.filter((g) => (g.category ?? 'tshirt') === filter);
    } else if (filter !== 'all') {
      base = base.filter((g) => g.stretch_type === filter);
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((g) => {
      const labelMatch = (g.label ?? '').toLowerCase().includes(q);
      const widthMatch = String(g.chest_width_cm).includes(q);
      const catMatch = (g.category ?? 'tshirt').toLowerCase().includes(q);
      return labelMatch || widthMatch || catMatch;
    });
  }, [garments, favorites, filter, searchQuery]);

  const openInStudio = (garment: ClosetGarment) => {
    navigation.navigate('TryOnTab', { screen: 'PhotoUpload', params: { garment } });
  };

  const goUpload = () => navigation.navigate('TryOnTab', { screen: 'PhotoUpload' });

  const header = (
    <View style={styles.listHeader}>
      {searchOpen && segment === 'garments' ? (
        <View style={styles.searchBox}>
          <Search size={16} strokeWidth={2} color={theme.colors.muted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Cari nama pakaian, ukuran, atau cm..."
            placeholderTextColor={theme.colors.muted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoFocus
          />
          {searchQuery ? (
            <Pressable hitSlop={8} onPress={() => setSearchQuery('')}>
              <X size={15} strokeWidth={2} color={theme.colors.muted} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <SegmentedControl
        options={[
          { label: 'Pakaian', value: 'garments' },
          { label: 'Koleksi Hasil', value: 'results' },
        ]}
        value={segment}
        onChange={setSegment}
      />
      {segment === 'garments' ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {FILTERS.map((f) => (
            <Pill
              key={f.value}
              label={f.label}
              variant={filter === f.value ? 'chipActive' : 'chip'}
              onPress={() => setFilter(f.value)}
            />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );

  const emptyText = !enabled
    ? 'Masuk atau daftar akun terlebih dahulu untuk menyimpan pakaian dan hasil try-on di Lemari kamu.'
    : segment === 'results'
      ? 'Belum ada hasil try-on. Hasil AI akan muncul di sini setelah diproses.'
      : searchQuery.trim()
        ? `Tidak ditemukan pakaian dengan kata kunci "${searchQuery}".`
        : filter === 'all'
          ? 'Belum ada pakaian tersimpan. Pakaian yang kamu coba akan masuk ke lemari ini.'
          : 'Tidak ada pakaian untuk filter ini.';

  return (
    <View style={styles.screen}>
      <TopBar
        title="Lemari"
        left={
          <Pill
            label="Cari"
            icon={Search}
            variant={searchOpen ? 'chipActive' : 'glass'}
            onPress={() => {
              setSegment('garments');
              setSearchOpen((prev) => {
                if (prev) setSearchQuery('');
                return !prev;
              });
            }}
            disabled={!enabled}
          />
        }
        right={<Pill label="Unggah" icon={Plus} onPress={goUpload} />}
      />

      <FlatList<ClosetGarment | ClosetResult>
        data={segment === 'garments' ? visibleGarments : results}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={styles.column}
        ListHeaderComponent={header}
        contentContainerStyle={[styles.list, { paddingBottom: dockSpace }]}
        refreshControl={
          enabled ? <RefreshControl refreshing={loading} onRefresh={refresh} /> : undefined
        }
        ListEmptyComponent={
          loading ? undefined : (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>{emptyText}</Text>
              {enabled && segment === 'garments' && filter === 'all' ? (
                <Pill label="Coba kaos pertama" variant="chipActive" onPress={goUpload} />
              ) : null}
            </View>
          )
        }
        renderItem={({ item }) => {
          const garment = segment === 'garments' ? (item as ClosetGarment) : null;
          const resultItem = segment === 'results' ? (item as ClosetResult) : null;
          const isFav = garment ? favorites.includes(garment.id) : false;

          return (
            <Pressable
              onPress={() =>
                garment ? openInStudio(garment) : openPreview(resultItem)
              }
              onLongPress={() =>
                garment
                  ? confirmDeleteGarment(garment)
                  : resultItem
                    ? confirmDeleteResult(resultItem)
                    : undefined
              }
              style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
            >
              <View style={styles.well}>
                <Image source={{ uri: item.uri }} style={styles.image} resizeMode="cover" />

                <Pressable
                  hitSlop={8}
                  onPress={() =>
                    garment
                      ? confirmDeleteGarment(garment)
                      : resultItem
                        ? confirmDeleteResult(resultItem)
                        : undefined
                  }
                  style={styles.deleteChip}
                  accessibilityLabel="Hapus item"
                >
                  <Trash2 size={13} strokeWidth={2} color={theme.colors.inkSoft} />
                </Pressable>

                {garment ? (
                  <>
                    <Pressable
                      hitSlop={10}
                      onPress={() => toggleFavorite(garment.id)}
                      style={styles.heart}
                      accessibilityLabel={isFav ? 'Hapus dari favorit' : 'Tambah ke favorit'}
                    >
                      <Heart
                        size={22}
                        strokeWidth={1.8}
                        color={isFav ? theme.colors.heart : theme.colors.faint}
                        fill={isFav ? theme.colors.heart : theme.colors.glassStrong}
                      />
                    </Pressable>
                    <View style={styles.sizeTag}>
                      <Text style={styles.sizeTagText} numberOfLines={1}>
                        {garment.label
                          ? `${garment.label} · ${Number(garment.chest_width_cm)} cm`
                          : `${Number(garment.chest_width_cm)} cm`}
                      </Text>
                    </View>
                  </>
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />

      <Modal
        visible={previewResult !== null}
        transparent
        animationType="fade"
        onRequestClose={() => openPreview(null)}
      >
        <GestureHandlerRootView style={styles.previewBackdrop}>
          {previewResult ? (
            <GestureDetector gesture={previewGesture}>
              <View style={styles.previewStage}>
                <Animated.Image
                  source={{ uri: previewResult.uri }}
                  style={[styles.previewImage, previewAnimatedStyle]}
                  resizeMode="contain"
                />
              </View>
            </GestureDetector>
          ) : null}
          <View style={styles.previewActions}>
            {previewResult ? (
              <>
                <CircleButton
                  icon={Download}
                  accessibilityLabel="Simpan ke galeri"
                  onPress={handleSavePreviewToGallery}
                />
                <CircleButton
                  icon={Share2}
                  accessibilityLabel="Bagikan hasil"
                  onPress={handleSharePreview}
                />
                <CircleButton
                  icon={Trash2}
                  accessibilityLabel="Hapus hasil"
                  onPress={() => confirmDeleteResult(previewResult)}
                />
              </>
            ) : null}
            <CircleButton
              icon={X}
              accessibilityLabel="Tutup"
              onPress={() => openPreview(null)}
            />
          </View>
        </GestureHandlerRootView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.canvas,
  },
  list: {
    paddingHorizontal: 16,
  },
  listHeader: {
    gap: 14,
    paddingTop: 4,
    paddingBottom: 16,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.pill,
    paddingHorizontal: 14,
    height: 42,
    ...theme.shadow,
  },
  searchInput: {
    flex: 1,
    fontFamily: theme.font,
    fontSize: 14,
    color: theme.colors.ink,
    paddingVertical: 0,
  },
  chipRow: {
    gap: 8,
  },
  column: {
    gap: 12,
    marginBottom: 12,
  },
  card: {
    flex: 1,
    maxWidth: '50%',
    padding: 5,
    borderRadius: theme.radius.card,
    backgroundColor: theme.colors.card,
    ...theme.shadow,
  },
  cardPressed: {
    transform: [{ scale: 0.97 }],
  },
  well: {
    aspectRatio: 0.8,
    borderRadius: theme.radius.tile,
    overflow: 'hidden',
    backgroundColor: theme.colors.well,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  deleteChip: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.glassStrong,
  },
  heart: {
    position: 'absolute',
    top: 10,
    right: 10,
  },
  sizeTag: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.glassStrong,
    alignItems: 'center',
  },
  sizeTagText: {
    fontFamily: theme.font,
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.ink,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    alignItems: 'center',
    gap: 14,
    paddingTop: 48,
    paddingHorizontal: 24,
  },
  emptyText: {
    fontFamily: theme.font,
    fontSize: 14,
    lineHeight: 20,
    color: theme.colors.muted,
    textAlign: 'center',
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: theme.colors.backdrop,
    justifyContent: 'center',
  },
  previewStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: {
    width: '100%',
    height: '80%',
  },
  previewActions: {
    position: 'absolute',
    top: 60,
    right: 20,
    flexDirection: 'row',
    gap: 10,
  },
});
