import assert from 'node:assert/strict';
import {
  buildTryOnPrompt,
  calculateFit,
  compareGarmentSizes,
} from '../src/utils/estimator.ts';

// 1. Pengujian Kategori Kaos / Atasan ('tshirt')
{
  const snug = calculateFit(
    { chest: 100, shoulder: 45, waist: 86 },
    { category: 'tshirt', chest_width: 52, shoulder: 43, hem_width: 42, stretch_type: 'kaku' }
  );
  assert.equal(snug.chest_ease_cm, 4);
  assert.equal(snug.fit_label, 'snug');
  assert.ok(snug.warnings.includes('Sempit di bahu'));
  assert.ok(snug.warnings.includes('Ketat di pinggang'));

  const regular = calculateFit(
    { chest: 96, shoulder: 44, waist: 82 },
    { chest_width: 54, shoulder: 46, hem_width: 54, stretch_type: 'kaku' }
  );
  assert.equal(regular.chest_ease_cm, 12);
  assert.equal(regular.fit_label, 'regular');
  assert.equal(regular.warnings.length, 0);

  const loose = calculateFit(
    { chest: 94, shoulder: 42 },
    { chest_width: 57, shoulder: 49, stretch_type: 'sedikit_stretch' }
  );
  assert.equal(loose.chest_ease_cm, 20);
  assert.equal(loose.fit_label, 'loose');
  assert.ok(loose.warnings.includes('Jatuh longgar di bahu'));
}

// 2. Pengujian Kategori Outer / Kemeja ('outerwear' membutuhkan layering ease lebih besar)
{
  const snugOuter = calculateFit(
    { chest: 98 },
    { category: 'outerwear', chest_width: 53, stretch_type: 'kaku' }
  );
  assert.equal(snugOuter.chest_ease_cm, 8);
  assert.equal(snugOuter.fit_label, 'snug'); // < 10 cm untuk outer kaku

  const regularOuter = calculateFit(
    { chest: 98 },
    { category: 'outerwear', chest_width: 57, stretch_type: 'kaku' }
  );
  assert.equal(regularOuter.chest_ease_cm, 16);
  assert.equal(regularOuter.fit_label, 'regular');
}

// 3. Pengujian Kategori Celana / Bawahan ('bottoms')
{
  const pantsRegular = calculateFit(
    { chest: 96, waist: 80, height: 172 },
    { category: 'bottoms', chest_width: 42, length: 100, stretch_type: 'sedikit_stretch' }
  );
  assert.equal(pantsRegular.chest_ease_cm, 4);
  assert.equal(pantsRegular.fit_label, 'regular');
  assert.equal(pantsRegular.warnings.length, 0);
}

// 4. Pengujian Perbandingan Multi-Size & Rekomendasi Otomatis
{
  const presets = [
    { size: 'S', chest_width: 48, shoulder: 42, hem_width: 48, length: 67 },
    { size: 'M', chest_width: 51, shoulder: 44, hem_width: 51, length: 69 },
    { size: 'L', chest_width: 54, shoulder: 46, hem_width: 54, length: 72 },
    { size: 'XL', chest_width: 57, shoulder: 49, hem_width: 57, length: 74 },
  ];
  const rows = compareGarmentSizes({ chest: 97 }, 'kaku', presets, 'tshirt');
  assert.equal(rows.length, 4);
  const recommended = rows.find((r) => r.isRecommended);
  assert.ok(recommended);
  assert.equal(recommended.preset.size, 'L'); // 2*54 - 97 = +11 cm (tepat di idealEase 11 cm)
}

// 5. Pengujian Prompt Generator per Kategori
{
  const fit = { chest_ease_cm: 10, fit_label: 'regular', warnings: [] };
  assert.ok(buildTryOnPrompt(fit, 'tshirt').includes('chest ease'));
  assert.ok(buildTryOnPrompt(fit, 'outerwear').includes('layering chest ease'));
  assert.ok(buildTryOnPrompt(fit, 'bottoms').includes('waist ease'));
}

console.log('All 5 FitCheck AI estimator unit test suites passed!');
