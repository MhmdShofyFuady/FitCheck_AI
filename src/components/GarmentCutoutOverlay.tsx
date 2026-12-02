import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, Image as SvgImage, Path } from 'react-native-svg';
import { GarmentCategory } from '../utils/estimator';

type Props = {
  garmentUri: string;
  category?: GarmentCategory;
  scale?: number;
};

const SILHOUETTES: Record<
  GarmentCategory,
  { viewBox: string; width: number; height: number; path: string }
> = {
  tshirt: {
    viewBox: '0 0 240 260',
    width: 240,
    height: 260,
    path: 'M 86 24 C 100 42, 140 42, 154 24 L 198 44 L 232 104 L 194 126 L 176 92 L 178 242 Q 120 248 62 242 L 64 92 L 46 126 L 8 104 L 42 44 Z',
  },
  outerwear: {
    viewBox: '0 0 260 280',
    width: 260,
    height: 280,
    path: 'M 94 20 L 116 38 L 144 38 L 166 20 L 214 42 L 248 216 L 214 224 L 194 98 L 196 260 Q 130 266 64 260 L 66 98 L 46 224 L 12 216 L 46 42 Z',
  },
  bottoms: {
    viewBox: '0 0 220 300',
    width: 220,
    height: 300,
    path: 'M 48 16 L 172 16 L 190 286 L 130 286 L 114 118 L 106 118 L 90 286 L 30 286 Z',
  },
};

export function GarmentCutoutOverlay({
  garmentUri,
  category = 'tshirt',
  scale = 1,
}: Props) {
  const shape = SILHOUETTES[category] ?? SILHOUETTES.tshirt;
  const isBottoms = category === 'bottoms';

  return (
    <View
      pointerEvents="none"
      style={[
        styles.container,
        isBottoms ? styles.bottomsPosition : styles.upperPosition,
        { transform: [{ scale }] },
      ]}
    >
      <View style={styles.shadowWrap}>
        <Svg width="100%" height="100%" viewBox={shape.viewBox}>
          <Defs>
            <ClipPath id="garmentSilhouetteClip">
              <Path d={shape.path} />
            </ClipPath>
          </Defs>
          <SvgImage
            href={{ uri: garmentUri }}
            x="0"
            y="0"
            width={shape.width}
            height={shape.height}
            preserveAspectRatio="xMidYMid slice"
            clipPath="url(#garmentSilhouetteClip)"
            opacity={0.95}
          />
          <Path
            d={shape.path}
            fill="none"
            stroke="rgba(255, 255, 255, 0.55)"
            strokeWidth={2}
            strokeLinejoin="round"
          />
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  upperPosition: {
    top: '20%',
    left: '15%',
    right: '15%',
    height: '40%',
  },
  bottomsPosition: {
    top: '46%',
    left: '18%',
    right: '18%',
    height: '44%',
  },
  shadowWrap: {
    width: '100%',
    height: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 14,
    elevation: 6,
  },
});
