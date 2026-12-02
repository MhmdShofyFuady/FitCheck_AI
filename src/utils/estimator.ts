export type StretchType = 'kaku' | 'sedikit_stretch' | 'stretch';
export type FitLabel = 'snug' | 'regular' | 'loose';
export type GarmentCategory = 'tshirt' | 'outerwear' | 'bottoms';

export interface BodyMeasurements {
  chest: number; // Lingkar dada tubuh (cm)
  waist?: number; // Lingkar pinggang tubuh (cm)
  shoulder?: number; // Lebar bahu tubuh (cm)
  height?: number;
  weight?: number;
}

export interface GarmentMeasurements {
  category?: GarmentCategory;
  chest_width: number; // Lebar dada datar (atau lebar pinggang datar untuk 'bottoms') dalam cm
  hem_width?: number; // Lebar bawah datar (atau lebar panggul/paha datar untuk 'bottoms') dalam cm
  shoulder?: number; // Lebar bahu pakaian (cm)
  length?: number; // Panjang pakaian / celana (cm)
  sleeve_length?: number; // Panjang lengan opsional untuk outerwear/kemeja (cm)
  stretch_type: StretchType;
}

export interface FitCalculationResult {
  chest_ease_cm: number;
  fit_label: FitLabel;
  warnings: string[];
}

export interface SizePresetOption {
  size: string;
  chest_width: number;
  shoulder: number;
  hem_width: number;
  length: number;
}

export interface SizeComparisonRow {
  preset: SizePresetOption;
  fit: FitCalculationResult;
  isRecommended: boolean;
}

const TSHIRT_SNUG_THRESHOLD: Record<StretchType, number> = {
  kaku: 6,
  sedikit_stretch: 5,
  stretch: 4,
};
const TSHIRT_LOOSE_THRESHOLD = 16;

const OUTER_SNUG_THRESHOLD: Record<StretchType, number> = {
  kaku: 10,
  sedikit_stretch: 8,
  stretch: 7,
};
const OUTER_LOOSE_THRESHOLD = 22;

const BOTTOMS_SNUG_THRESHOLD: Record<StretchType, number> = {
  kaku: 2,
  sedikit_stretch: 1,
  stretch: 0,
};
const BOTTOMS_LOOSE_THRESHOLD = 8;

export function calculateFit(
  body: BodyMeasurements,
  garment: GarmentMeasurements
): FitCalculationResult {
  const category: GarmentCategory = garment.category ?? 'tshirt';
  const warnings: string[] = [];

  if (category === 'bottoms') {
    const effectiveBodyWaist = body.waist ?? Math.max(60, body.chest - 14);
    const waistEase = Number((2 * garment.chest_width - effectiveBodyWaist).toFixed(2));
    const snugLimit = BOTTOMS_SNUG_THRESHOLD[garment.stretch_type];

    let fit_label: FitLabel;
    if (waistEase < snugLimit) {
      fit_label = 'snug';
    } else if (waistEase <= BOTTOMS_LOOSE_THRESHOLD) {
      fit_label = 'regular';
    } else {
      fit_label = 'loose';
    }

    if (waistEase < 0) {
      warnings.push('Sempit di lingkar pinggang');
    }
    if (garment.length != null && body.height != null) {
      const expectedOutseam = body.height * 0.58;
      if (garment.length < expectedOutseam - 6) {
        warnings.push('Potongan celana agak pendek (ankle/crop)');
      } else if (garment.length > expectedOutseam + 6) {
        warnings.push('Panjang celana berlebih di mata kaki');
      }
    }

    return {
      chest_ease_cm: waistEase,
      fit_label,
      warnings,
    };
  }

  const chest_ease_cm = Number((2 * garment.chest_width - body.chest).toFixed(2));
  const snugLimit =
    category === 'outerwear'
      ? OUTER_SNUG_THRESHOLD[garment.stretch_type]
      : TSHIRT_SNUG_THRESHOLD[garment.stretch_type];
  const looseLimit =
    category === 'outerwear' ? OUTER_LOOSE_THRESHOLD : TSHIRT_LOOSE_THRESHOLD;

  let fit_label: FitLabel;
  if (chest_ease_cm < snugLimit) {
    fit_label = 'snug';
  } else if (chest_ease_cm <= looseLimit) {
    fit_label = 'regular';
  } else {
    fit_label = 'loose';
  }

  if (garment.shoulder != null && body.shoulder != null) {
    const shoulderDiff = garment.shoulder - body.shoulder;
    const minShoulderDiff = category === 'outerwear' ? 0 : -1;
    const maxShoulderDiff = category === 'outerwear' ? 5 : 3;
    if (shoulderDiff < minShoulderDiff) {
      warnings.push('Sempit di bahu');
    } else if (shoulderDiff > maxShoulderDiff) {
      warnings.push('Jatuh longgar di bahu');
    }
  }

  if (garment.hem_width != null && body.waist != null) {
    if (2 * garment.hem_width - body.waist < 0) {
      warnings.push('Ketat di pinggang');
    }
  }

  return {
    chest_ease_cm,
    fit_label,
    warnings,
  };
}

export function compareGarmentSizes(
  body: BodyMeasurements,
  stretchType: StretchType,
  presets: SizePresetOption[],
  category: GarmentCategory = 'tshirt'
): SizeComparisonRow[] {
  if (presets.length === 0) return [];

  const idealEase =
    category === 'bottoms'
      ? 4
      : category === 'outerwear'
        ? 14
        : stretchType === 'stretch'
          ? 8
          : stretchType === 'sedikit_stretch'
            ? 9.5
            : 11;

  const minSafeEase = category === 'bottoms' ? 1 : category === 'outerwear' ? 8 : 4;

  let bestIndex = 0;
  let bestScore = Infinity;

  const computed = presets.map((preset, idx) => {
    const fit = calculateFit(body, {
      category,
      chest_width: preset.chest_width,
      shoulder: preset.shoulder,
      hem_width: preset.hem_width,
      length: preset.length,
      stretch_type: stretchType,
    });
    const penalty =
      fit.chest_ease_cm < minSafeEase
        ? (minSafeEase - fit.chest_ease_cm) * 4
        : 0;
    const score = Math.abs(fit.chest_ease_cm - idealEase) + penalty;
    if (score < bestScore) {
      bestScore = score;
      bestIndex = idx;
    }
    return { preset, fit, isRecommended: false };
  });

  if (computed[bestIndex]) {
    computed[bestIndex]!.isRecommended = true;
  }

  return computed;
}

export const buildTryOnPrompt = (
  fit: FitCalculationResult,
  category: GarmentCategory = 'tshirt'
) => {
  if (category === 'bottoms') {
    return `Replace the person's pants/trousers with the bottoms from the reference image, ${fit.fit_label} fit (${fit.chest_ease_cm} cm waist ease). Preserve identity, upper top, pose and lighting.`;
  }
  if (category === 'outerwear') {
    return `Put the jacket/outerwear shirt from the reference image onto the person, ${fit.fit_label} fit (${fit.chest_ease_cm} cm layering chest ease). Preserve identity, pose and lighting.`;
  }
  return `Replace the person's top with the garment from the reference image, ${fit.fit_label} fit (${fit.chest_ease_cm} cm chest ease). Preserve identity, pose and lighting.`;
};
