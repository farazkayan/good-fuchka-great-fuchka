/**
 * Task 016.6 Face Diversity QA Contact-Sheet & Similarity Diagnostic Runner.
 *
 * Modes:
 *   npx tsx scripts/faceDiversityQa.ts --prototype
 *     Renders the 24-face neutralised foundation prototype lineup + 6x7 expression
 *     consistency grid and reports face-region L1 perceptual distance.
 *
 *   npx tsx scripts/faceDiversityQa.ts --all
 *     Generates:
 *       - Normalised face-only contact sheets for ALL 536 modular identities (24/sheet)
 *       - 3 neutralised face-lineup diagnostic sheets (signatures 36, residents A 35, residents B 35)
 *       - Full-character contact sheets (36 signatures, 50 residents, 100 residents, expressions)
 *       - Perceptual face-region similarity scan across all 536 identities
 *
 * All outputs live in qa_output/ (outside public/, never loaded at runtime).
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';
import {
  CANONICAL_PORTRAIT_HEIGHT as H,
  CANONICAL_PORTRAIT_WIDTH as W,
  type ModularAppearanceConfig,
  type ModularExpressionId,
} from '../src/game/customers/art/characterArtTypes';
import {
  FACE_FOUNDATIONS,
  computeFacialMajorFeaturesKey,
  computeFacialStructureKey,
  resolveFacialBlueprint,
} from '../src/game/customers/art/faceFoundations';
import {
  buildFaceAnatomyRender,
  buildFaceAnatomySvg,
} from '../src/game/customers/art/faceAnatomyRenderer';
import {
  computeAppearanceSignature,
  computeVisualDistinctivenessKey,
  getModularComponentAsset,
  normalizeAppearanceConfig,
  validateAppearanceConfig,
} from '../src/game/customers/art/componentCatalog';
import { recolorLayerPixelsInPlace } from '../src/game/customers/art/paletteRecolor';
import {
  EXPANDED_SIGNATURE_CUSTOMERS,
  INITIAL_NEIGHBOURHOOD_RESIDENTS,
} from '../src/game/customers/customerRegistry';
import { generateAllModularAssets } from './generateModularCharacterArt';

const ROOT = process.cwd();
const QA_DIR = path.join(ROOT, 'qa_output');

// Crisp dependency-free 5x7 uppercase/lowercase/digit pixel font for permanent ID labels
const FONT_5X7: Readonly<Record<string, readonly string[]>> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  _: ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function drawBitmapText(
  sheet: Uint8Array,
  sheetW: number,
  sheetH: number,
  text: string,
  ox: number,
  oy: number,
  scale = 1,
): void {
  const upper = text.toUpperCase();
  let cursorX = ox;
  for (let ci = 0; ci < upper.length; ci += 1) {
    const glyph = FONT_5X7[upper[ci]!] ?? FONT_5X7[' ']!;
    for (let gy = 0; gy < 7; gy += 1) {
      const row = glyph[gy]!;
      for (let gx = 0; gx < 5; gx += 1) {
        if (row[gx] !== '1') continue;
        for (let sy = 0; sy < scale; sy += 1) {
          for (let sx = 0; sx < scale; sx += 1) {
            const px = cursorX + gx * scale + sx;
            const py = oy + gy * scale + sy;
            if (px < 0 || py < 0 || px >= sheetW || py >= sheetH) continue;
            const di = (py * sheetW + px) * 4;
            sheet[di] = 67;
            sheet[di + 1] = 37;
            sheet[di + 2] = 42;
            sheet[di + 3] = 255;
          }
        }
      }
    }
    cursorX += 6 * scale;
  }
}

function alphaOver(
  dst: Uint8Array,
  src: Uint8Array,
  dyOffset = 0,
  scaleX = 1,
): void {
  const dy = Math.round(dyOffset);
  const cx = 225;
  const hasScale = Math.abs(scaleX - 1) > 0.002;
  for (let y = 0; y < H; y += 1) {
    const ty = y + dy;
    if (ty < 0 || ty >= H) continue;
    for (let x = 0; x < W; x += 1) {
      const sx = hasScale ? Math.round((x - cx) / scaleX + cx) : x;
      if (sx < 0 || sx >= W) continue;
      const si = (y * W + sx) * 4;
      const sa = (src[si + 3] ?? 0) / 255;
      if (sa <= 0.002) continue;
      const di = (ty * W + x) * 4;
      const da = (dst[di + 3] ?? 0) / 255;
      const outA = sa + da * (1 - sa);
      if (outA <= 0.001) continue;
      dst[di] = Math.round((src[si]! * sa + dst[di]! * da * (1 - sa)) / outA);
      dst[di + 1] = Math.round((src[si + 1]! * sa + dst[di + 1]! * da * (1 - sa)) / outA);
      dst[di + 2] = Math.round((src[si + 2]! * sa + dst[di + 2]! * da * (1 - sa)) / outA);
      dst[di + 3] = Math.round(outA * 255);
    }
  }
}

export function compositeModularPortraitRgba(
  rawApp: ModularAppearanceConfig,
  expression: ModularExpressionId,
  rgbaCache: ReadonlyMap<string, Uint8Array>,
  seedHint = '',
): Uint8Array {
  const app = normalizeAppearanceConfig(rawApp);
  const blueprint = resolveFacialBlueprint(app, seedHint);
  const out = new Uint8Array(W * H * 4);

  const faceMetrics = buildFaceAnatomyRender(
    blueprint,
    expression,
    app.skinTone,
    app.hairColor,
  );
  const hairScaleX = faceMetrics.hairScaleX;

  const drawPng = (
    cat:
      | 'hair_back'
      | 'body'
      | 'outfit'
      | 'facial_hair'
      | 'hair_front'
      | 'glasses'
      | 'headwear'
      | 'accessory',
    id: string,
    dyOffset = 0,
    scaleX = 1,
  ): void => {
    const entry = getModularComponentAsset(cat, id);
    if (!entry) return;
    const raw = rgbaCache.get(`${cat}:${id}`);
    if (!raw) return;
    if (entry.recolorMode === 'none') {
      alphaOver(out, raw, dyOffset, scaleX);
    } else {
      const copy = new Uint8Array(raw);
      recolorLayerPixelsInPlace(copy, entry.recolorMode, app);
      alphaOver(out, copy, dyOffset, scaleX);
    }
  };

  drawPng('hair_back', app.hairBack, 0, hairScaleX);
  drawPng('body', app.body);
  drawPng('outfit', app.outfit);

  // Task 016.6 anatomical face rendering
  const faceSvg = buildFaceAnatomySvg(
    blueprint,
    expression,
    app.skinTone,
    app.hairColor,
  );
  const faceRgba = new Uint8Array(new Resvg(faceSvg).render().pixels);
  alphaOver(out, faceRgba);

  // Align facial hair and glasses cleanly to character's chin/eye anatomy
  drawPng('facial_hair', app.facialHair, Math.round(faceMetrics.chinYOffset * 0.45), hairScaleX);
  drawPng('hair_front', app.hairFront, 0, hairScaleX);
  drawPng('glasses', app.glasses, Math.round(faceMetrics.eyeYOffset));
  drawPng('headwear', app.headwear, 0, hairScaleX);
  drawPng('accessory', app.accessory);

  return out;
}

/**
 * Neutralises a character's non-facial styling (identical short hair, identical sweater,
 * identical skin tone, neutral expression, zero glasses/hats/beards/accessories) so ONLY
 * genuine facial anatomy is visible.
 */
function neutraliseForFaceOnlyTest(
  app: ModularAppearanceConfig,
  seedHint = '',
): ModularAppearanceConfig {
  return {
    body: 'body_classic',
    head: app.head,
    skinTone: 'warm_tan',
    facialDetail: 'none',
    brows: app.brows,
    hairBack: 'none',
    hairFront: 'hair_short_part',
    hairColor: 'espresso_dark',
    facialHair: 'none',
    outfit: 'outfit_crew_sweater',
    outfitPalette: 'sage_cream',
    glasses: 'none',
    headwear: 'none',
    accessory: 'none',
    accentColor: 'cream',
    facialBlueprint: resolveFacialBlueprint(app, seedHint),
  };
}

function writeLabeledGrid(
  items: readonly { readonly rgba: Uint8Array; readonly label: string }[],
  cols: number,
  outFile: string,
  cropToFace = false,
): void {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const tileW = 150;
  const tileH = cropToFace ? 145 : 163;
  const labelH = 20;
  const pad = 8;
  const cellW = tileW + pad;
  const cellH = tileH + labelH + pad;
  const rows = Math.ceil(items.length / cols);
  const sheetW = cols * cellW + pad;
  const sheetH = rows * cellH + pad;

  const sheet = new Uint8Array(sheetW * sheetH * 4);
  for (let i = 0; i < sheet.length; i += 4) {
    sheet[i] = 246;
    sheet[i + 1] = 238;
    sheet[i + 2] = 224;
    sheet[i + 3] = 255;
  }

  for (let idx = 0; idx < items.length; idx += 1) {
    const { rgba: src, label } = items[idx]!;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const ox = pad + col * cellW;
    const oy = pad + row * cellH;

    for (let y = 0; y < tileH + labelH; y += 1) {
      for (let x = 0; x < tileW; x += 1) {
        const di = ((oy + y) * sheetW + (ox + x)) * 4;
        sheet[di] = 255;
        sheet[di + 1] = 250;
        sheet[di + 2] = 241;
        sheet[di + 3] = 255;
      }
    }

    if (cropToFace) {
      // Zoomed face-only crop: x=75..375 (300px -> 150px, 2x downsample), y=72..362 (290px -> 145px)
      const srcX0 = 75;
      const srcY0 = 72;
      for (let y = 0; y < tileH; y += 1) {
        for (let x = 0; x < tileW; x += 1) {
          let r = 0, g = 0, b = 0, a = 0;
          for (let dy = 0; dy < 2; dy += 1) {
            const sy = Math.min(H - 1, srcY0 + y * 2 + dy);
            for (let dx = 0; dx < 2; dx += 1) {
              const sx = Math.min(W - 1, srcX0 + x * 2 + dx);
              const si = (sy * W + sx) * 4;
              const pa = src[si + 3] ?? 0;
              r += (src[si] ?? 0) * pa;
              g += (src[si + 1] ?? 0) * pa;
              b += (src[si + 2] ?? 0) * pa;
              a += pa;
            }
          }
          const avgA = a / (4 * 255);
          if (avgA <= 0.005) continue;
          const di = ((oy + y) * sheetW + (ox + x)) * 4;
          sheet[di] = Math.round((r / a) * avgA + 255 * (1 - avgA));
          sheet[di + 1] = Math.round((g / a) * avgA + 250 * (1 - avgA));
          sheet[di + 2] = Math.round((b / a) * avgA + 241 * (1 - avgA));
        }
      }
    } else {
      // Full bust 3x box-filter downsample 450x490 -> 150x163
      for (let y = 0; y < tileH; y += 1) {
        for (let x = 0; x < tileW; x += 1) {
          let r = 0, g = 0, b = 0, a = 0;
          for (let dy = 0; dy < 3; dy += 1) {
            const sy = Math.min(H - 1, y * 3 + dy);
            for (let dx = 0; dx < 3; dx += 1) {
              const sx = Math.min(W - 1, x * 3 + dx);
              const si = (sy * W + sx) * 4;
              const pa = src[si + 3] ?? 0;
              r += (src[si] ?? 0) * pa;
              g += (src[si + 1] ?? 0) * pa;
              b += (src[si + 2] ?? 0) * pa;
              a += pa;
            }
          }
          const avgA = a / (9 * 255);
          if (avgA <= 0.005) continue;
          const di = ((oy + y) * sheetW + (ox + x)) * 4;
          sheet[di] = Math.round((r / a) * avgA + 255 * (1 - avgA));
          sheet[di + 1] = Math.round((g / a) * avgA + 250 * (1 - avgA));
          sheet[di + 2] = Math.round((b / a) * avgA + 241 * (1 - avgA));
        }
      }
    }

    drawBitmapText(sheet, sheetW, sheetH, label.slice(0, 22), ox + 6, oy + tileH + 6, 1);
  }

  const rawPath = `${outFile}.rgba`;
  fs.writeFileSync(rawPath, sheet);
  execFileSync('convert', [
    '-size',
    `${sheetW}x${sheetH}`,
    '-depth',
    '8',
    `rgba:${rawPath}`,
    outFile,
  ]);
  fs.unlinkSync(rawPath);
}

/**
 * Extracts a compact grayscale feature vector of the face-only region (x=125..325, y=105..310)
 * at 4px stride (50x51 = 2550 samples) for fast pairwise perceptual similarity testing.
 */
function extractFaceCropVector(rgba: Uint8Array): Uint8Array {
  const vec = new Uint8Array(50 * 51);
  let k = 0;
  for (let y = 105; y < 309; y += 4) {
    for (let x = 125; x < 325; x += 4) {
      const i = (y * W + x) * 4;
      const a = (rgba[i + 3] ?? 0) / 255;
      const r = (rgba[i] ?? 255) * a + 255 * (1 - a);
      const g = (rgba[i + 1] ?? 250) * a + 250 * (1 - a);
      const b = (rgba[i + 2] ?? 241) * a + 241 * (1 - a);
      vec[k] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      k += 1;
    }
  }
  return vec;
}

function faceVectorL1Diff(a: Uint8Array, b: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    sum += Math.abs(a[i]! - b[i]!);
  }
  return sum / (a.length * 255);
}

function runPrototype(): void {
  const { rgbaCache } = generateAllModularAssets();
  const sampleIndices = [
    0, 2, 4, 6,
    12, 13, 15, 19,
    24, 26, 29, 33,
    36, 37, 40, 47,
    48, 49, 51, 57,
    60, 61, 72, 75,
  ];
  const protoItems = sampleIndices.map((idx) => {
    const f = FACE_FOUNDATIONS[idx]!;
    const app: ModularAppearanceConfig = {
      body: 'body_classic',
      head: f.legacyHeadShape,
      skinTone: 'warm_tan',
      facialDetail: 'none',
      brows: 'brows_soft',
      hairBack: 'none',
      hairFront: 'hair_short_part',
      hairColor: 'espresso_dark',
      facialHair: 'none',
      outfit: 'outfit_crew_sweater',
      outfitPalette: 'sage_cream',
      glasses: 'none',
      headwear: 'none',
      accessory: 'none',
      accentColor: 'cream',
      facialBlueprint: { foundationId: f.id, ...f.defaultBlueprint },
    };
    return {
      rgba: compositeModularPortraitRgba(app, 'neutral', rgbaCache),
      label: `${f.id} ${f.family.slice(0, 10)}`,
    };
  });

  writeLabeledGrid(protoItems, 6, path.join(QA_DIR, 'prototype_face_only_24.png'), true);

  const vecs = protoItems.map((p) => extractFaceCropVector(p.rgba));
  let totalDiff = 0;
  let pairs = 0;
  let nearIdentical = 0;
  let minDiff = 1;
  for (let i = 0; i < vecs.length; i += 1) {
    for (let j = i + 1; j < vecs.length; j += 1) {
      const d = faceVectorL1Diff(vecs[i]!, vecs[j]!);
      totalDiff += d;
      pairs += 1;
      if (d < minDiff) minDiff = d;
      if (d < 0.025) nearIdentical += 1;
    }
  }
  console.log(
    `[PrototypeQA] 24 neutralised foundations | mean face L1 diff = ${(totalDiff / pairs).toFixed(4)} | min diff = ${minDiff.toFixed(4)} | near-identical (<0.025) = ${nearIdentical}/${pairs}`,
  );

  const exprList: readonly ModularExpressionId[] = [
    'neutral',
    'happy',
    'explaining',
    'excited',
    'disappointed',
    'impatient',
    'surprised',
  ];
  const exprFoundations = [
    FACE_FOUNDATIONS[1]!,
    FACE_FOUNDATIONS[13]!,
    FACE_FOUNDATIONS[24]!,
    FACE_FOUNDATIONS[37]!,
    FACE_FOUNDATIONS[49]!,
    FACE_FOUNDATIONS[73]!,
  ];
  const exprItems: Array<{ readonly rgba: Uint8Array; readonly label: string }> = [];
  for (const f of exprFoundations) {
    for (const ex of exprList) {
      const app: ModularAppearanceConfig = {
        body: 'body_classic',
        head: f.legacyHeadShape,
        skinTone: 'warm_tan',
        facialDetail: 'none',
        brows: 'brows_soft',
        hairBack: 'none',
        hairFront: 'hair_short_part',
        hairColor: 'espresso_dark',
        facialHair: 'none',
        outfit: 'outfit_crew_sweater',
        outfitPalette: 'sage_cream',
        glasses: 'none',
        headwear: 'none',
        accessory: 'none',
        accentColor: 'cream',
        facialBlueprint: { foundationId: f.id, ...f.defaultBlueprint },
      };
      exprItems.push({
        rgba: compositeModularPortraitRgba(app, ex, rgbaCache),
        label: `${f.id} ${ex}`,
      });
    }
  }
  writeLabeledGrid(exprItems, 7, path.join(QA_DIR, 'prototype_expressions_grid.png'), true);
  console.log('[PrototypeQA] Saved qa_output/prototype_face_only_24.png and qa_output/prototype_expressions_grid.png');
}

function runAllQa(): void {
  const { rgbaCache } = generateAllModularAssets();
  const allModular = [
    ...EXPANDED_SIGNATURE_CUSTOMERS,
    ...INITIAL_NEIGHBOURHOOD_RESIDENTS,
  ];

  // 1) Structural blueprint uniqueness & distribution checks
  const structureKeys = new Set<string>();
  const majorFeatureKeys = new Set<string>();
  const visualKeys = new Set<string>();
  const fullHashes = new Set<string>();
  const foundationDist = new Map<string, number>();
  let invalidCount = 0;

  for (const c of allModular) {
    const app = c.visuals.modularAppearance;
    if (!app) {
      invalidCount += 1;
      continue;
    }
    const res = validateAppearanceConfig(app);
    if (!res.valid) {
      invalidCount += 1;
      console.error(`Invalid appearance on ${c.id}:`, res.issues);
    }
    const bp = resolveFacialBlueprint(app, c.id);
    structureKeys.add(computeFacialStructureKey(bp));
    majorFeatureKeys.add(computeFacialMajorFeaturesKey(bp));
    visualKeys.add(computeVisualDistinctivenessKey(app));
    fullHashes.add(computeAppearanceSignature(app));
    foundationDist.set(bp.foundationId, (foundationDist.get(bp.foundationId) ?? 0) + 1);
  }

  const distVals = [...foundationDist.values()];
  const minPerFoundation = Math.min(...distVals);
  const maxPerFoundation = Math.max(...distVals);

  console.log(
    `[FaceQA] Modular Count: ${allModular.length} | Invalid: ${invalidCount} | Foundations Used: ${foundationDist.size}/${FACE_FOUNDATIONS.length} (min=${minPerFoundation}, max=${maxPerFoundation})`,
  );
  console.log(
    `[FaceQA] Unique Facial Structure Keys: ${structureKeys.size}/${allModular.length} | Unique Major-Feature Keys: ${majorFeatureKeys.size}/${allModular.length} | Visual Keys: ${visualKeys.size} | Full Hashes: ${fullHashes.size}`,
  );

  // 2) Render normalised face-only renders for ALL 536 modular identities
  const faceOnlyDir = path.join(QA_DIR, 'face_only_536');
  fs.mkdirSync(faceOnlyDir, { recursive: true });

  const allFaceOnlyTiles: Array<{ readonly id: string; readonly rgba: Uint8Array; readonly vec: Uint8Array; readonly label: string }> = [];
  for (const c of allModular) {
    const neutralApp = neutraliseForFaceOnlyTest(c.visuals.modularAppearance!, c.id);
    const rgba = compositeModularPortraitRgba(neutralApp, 'neutral', rgbaCache, c.id);
    const bp = neutralApp.facialBlueprint!;
    allFaceOnlyTiles.push({
      id: c.id,
      rgba,
      vec: extractFaceCropVector(rgba),
      label: `${c.id} ${bp.foundationId}`,
    });
  }

  // Write complete labelled face-only contact sheets (24 per sheet => 23 sheets covering all 536)
  const PER_SHEET = 24;
  let sheetCount = 0;
  for (let start = 0; start < allFaceOnlyTiles.length; start += PER_SHEET) {
    sheetCount += 1;
    const chunk = allFaceOnlyTiles.slice(start, start + PER_SHEET);
    const outFile = path.join(
      faceOnlyDir,
      `face_only_sheet_${String(sheetCount).padStart(2, '0')}.png`,
    );
    writeLabeledGrid(chunk, 6, outFile, true);
  }
  console.log(`[FaceQA] Generated ${sheetCount} labelled face-only contact sheets covering all ${allFaceOnlyTiles.length} modular identities in qa_output/face_only_536/`);

  // 3) 3 Dedicated Neutralised Face-Lineup Diagnostic Sheets (36 signatures, 35 residents A, 35 residents B)
  writeLabeledGrid(
    allFaceOnlyTiles.slice(0, 36),
    6,
    path.join(QA_DIR, 'lineup_signatures_36.png'),
    true,
  );
  writeLabeledGrid(
    allFaceOnlyTiles.slice(36, 71),
    7,
    path.join(QA_DIR, 'lineup_residents_A_35.png'),
    true,
  );
  writeLabeledGrid(
    allFaceOnlyTiles.slice(286, 321),
    7,
    path.join(QA_DIR, 'lineup_residents_B_35.png'),
    true,
  );

  // 4) Perceptual similarity scan across all 536 neutralised faces (143,380 pairs)
  let totalDiff = 0;
  let pairCount = 0;
  let veryClosePairs = 0;
  let exactDupPairs = 0;
  const closestExamples: Array<{ readonly a: string; readonly b: string; readonly d: number }> = [];

  for (let i = 0; i < allFaceOnlyTiles.length; i += 1) {
    const vi = allFaceOnlyTiles[i]!.vec;
    for (let j = i + 1; j < allFaceOnlyTiles.length; j += 1) {
      const d = faceVectorL1Diff(vi, allFaceOnlyTiles[j]!.vec);
      totalDiff += d;
      pairCount += 1;
      if (d < 0.008) exactDupPairs += 1;
      if (d < 0.018) {
        veryClosePairs += 1;
        if (closestExamples.length < 10) {
          closestExamples.push({
            a: allFaceOnlyTiles[i]!.id,
            b: allFaceOnlyTiles[j]!.id,
            d,
          });
        }
      }
    }
  }
  console.log(
    `[FaceQA] Perceptual face-only scan (${pairCount} pairs across 536 identities): mean L1 diff = ${(totalDiff / pairCount).toFixed(4)} | exact-dup (<0.008) = ${exactDupPairs} | very-close (<0.018) = ${veryClosePairs} (${((veryClosePairs / pairCount) * 100).toFixed(3)}%)`,
  );
  if (closestExamples.length > 0) {
    console.log('[FaceQA] Sample closest pairs:', closestExamples.map((e) => `${e.a}<->${e.b}:${e.d.toFixed(4)}`).join(', '));
  }

  // Also report signature-36 lineup specifically
  let sigDiff = 0, sigPairs = 0, sigNear = 0;
  for (let i = 0; i < 36; i += 1) {
    for (let j = i + 1; j < 36; j += 1) {
      const d = faceVectorL1Diff(allFaceOnlyTiles[i]!.vec, allFaceOnlyTiles[j]!.vec);
      sigDiff += d;
      sigPairs += 1;
      if (d < 0.025) sigNear += 1;
    }
  }
  console.log(
    `[FaceQA] 36 Signatures neutralised lineup: mean L1 diff = ${(sigDiff / sigPairs).toFixed(4)} | pairs <0.025 = ${sigNear}/${sigPairs}`,
  );

  // 5) Full-character contact sheets (36 signatures, 50 residents, 100 residents, 6x7 expressions)
  const sigFull = EXPANDED_SIGNATURE_CUSTOMERS.map((c) => ({
    rgba: compositeModularPortraitRgba(c.visuals.modularAppearance!, 'neutral', rgbaCache, c.id),
    label: `${c.id} ${c.name}`,
  }));
  writeLabeledGrid(sigFull, 6, path.join(QA_DIR, 'contact_sheet_signatures_36.png'), false);

  const res50Full = INITIAL_NEIGHBOURHOOD_RESIDENTS.filter((_, i) => i % 10 === 0)
    .slice(0, 50)
    .map((c) => ({
      rgba: compositeModularPortraitRgba(c.visuals.modularAppearance!, 'neutral', rgbaCache, c.id),
      label: `${c.id} ${c.name.split(' ')[0]}`,
    }));
  writeLabeledGrid(res50Full, 10, path.join(QA_DIR, 'contact_sheet_residents_sample_50.png'), false);

  const res100Full = INITIAL_NEIGHBOURHOOD_RESIDENTS.filter((_, i) => i % 5 === 0)
    .slice(0, 100)
    .map((c) => ({
      rgba: compositeModularPortraitRgba(c.visuals.modularAppearance!, 'neutral', rgbaCache, c.id),
      label: `${c.id}`,
    }));
  writeLabeledGrid(res100Full, 10, path.join(QA_DIR, 'contact_sheet_residents_large_100.png'), false);

  const exprList: readonly ModularExpressionId[] = [
    'neutral',
    'happy',
    'explaining',
    'excited',
    'disappointed',
    'impatient',
    'surprised',
  ];
  const exprCast = [
    EXPANDED_SIGNATURE_CUSTOMERS[0]!,
    EXPANDED_SIGNATURE_CUSTOMERS[1]!,
    EXPANDED_SIGNATURE_CUSTOMERS[4]!,
    EXPANDED_SIGNATURE_CUSTOMERS[9]!,
    INITIAL_NEIGHBOURHOOD_RESIDENTS[0]!,
    INITIAL_NEIGHBOURHOOD_RESIDENTS[42]!,
  ];
  const exprFull: Array<{ readonly rgba: Uint8Array; readonly label: string }> = [];
  for (const c of exprCast) {
    for (const ex of exprList) {
      exprFull.push({
        rgba: compositeModularPortraitRgba(c.visuals.modularAppearance!, ex, rgbaCache, c.id),
        label: `${c.id} ${ex}`,
      });
    }
  }
  writeLabeledGrid(exprFull, 7, path.join(QA_DIR, 'contact_sheet_expressions_check.png'), false);

  console.log('[FaceQA] All full-character & expression sheets saved in qa_output/');
}

const mode = process.argv[2] ?? '--prototype';
if (mode === '--all') {
  runAllQa();
} else {
  runPrototype();
}
