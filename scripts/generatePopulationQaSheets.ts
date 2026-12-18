/**
 * Population Art & Diversity QA Contact-Sheet Generator.
 * Validates all 36 modular signature regulars + 500 initial persistent residents
 * (536 total modular characters) and renders visual contact sheets in qa_output/
 * (outside public/, never loaded at runtime).
 *
 * Run via: npx tsx scripts/generatePopulationQaSheets.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';
import {
  CANONICAL_PORTRAIT_HEIGHT as H,
  CANONICAL_PORTRAIT_WIDTH as W,
  MODULAR_LAYER_ORDER,
  type ModularExpressionId,
} from '../src/game/customers/art/characterArtTypes';
import {
  MODULAR_COMPONENT_ASSETS,
  computeAppearanceSignature,
  computeVisualDistinctivenessKey,
  getModularComponentAsset,
  validateAppearanceConfig,
} from '../src/game/customers/art/componentCatalog';
import { recolorLayerPixelsInPlace } from '../src/game/customers/art/paletteRecolor';
import {
  ALL_SIGNATURE_CUSTOMERS,
  EXPANDED_SIGNATURE_CUSTOMERS,
  INITIAL_NEIGHBOURHOOD_RESIDENTS,
} from '../src/game/customers/customerRegistry';
import { generateAllModularAssets, compositeCharacterRgba } from './generateModularCharacterArt';

const ROOT = process.cwd();
const QA_DIR = path.join(ROOT, 'qa_output');

function writeGridSheet(
  portraits: readonly Uint8Array[],
  cols: number,
  outFile: string,
): void {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const tileW = 150;
  const tileH = 163;
  const pad = 8;
  const cellW = tileW + pad;
  const cellH = tileH + pad;
  const rows = Math.ceil(portraits.length / cols);
  const sheetW = cols * cellW + pad;
  const sheetH = rows * cellH + pad;

  const sheet = new Uint8Array(sheetW * sheetH * 4);
  for (let i = 0; i < sheet.length; i += 4) {
    sheet[i] = 246;
    sheet[i + 1] = 238;
    sheet[i + 2] = 224;
    sheet[i + 3] = 255;
  }

  for (let idx = 0; idx < portraits.length; idx += 1) {
    const src = portraits[idx]!;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const ox = pad + col * cellW;
    const oy = pad + row * cellH;

    for (let y = 0; y < tileH; y += 1) {
      for (let x = 0; x < tileW; x += 1) {
        const di = ((oy + y) * sheetW + (ox + x)) * 4;
        sheet[di] = 255;
        sheet[di + 1] = 250;
        sheet[di + 2] = 241;
        sheet[di + 3] = 255;
      }
    }

    // 3x box-filter downsample 450x490 -> 150x163
    for (let y = 0; y < tileH; y += 1) {
      for (let x = 0; x < tileW; x += 1) {
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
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
        const sr = r / a;
        const sg = g / a;
        const sb = b / a;
        const di = ((oy + y) * sheetW + (ox + x)) * 4;
        sheet[di] = Math.round(sr * avgA + (sheet[di] ?? 255) * (1 - avgA));
        sheet[di + 1] = Math.round(sg * avgA + (sheet[di + 1] ?? 250) * (1 - avgA));
        sheet[di + 2] = Math.round(sb * avgA + (sheet[di + 2] ?? 241) * (1 - avgA));
        sheet[di + 3] = 255;
      }
    }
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

// Unused imports guard check
void Resvg;
void MODULAR_LAYER_ORDER;
void MODULAR_COMPONENT_ASSETS;
void getModularComponentAsset;
void recolorLayerPixelsInPlace;

function main(): void {
  const { rgbaCache } = generateAllModularAssets();

  const allModular = [
    ...EXPANDED_SIGNATURE_CUSTOMERS,
    ...INITIAL_NEIGHBOURHOOD_RESIDENTS,
  ];

  const visualKeys = new Set<string>();
  const signatures = new Set<string>();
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
    visualKeys.add(computeVisualDistinctivenessKey(app));
    signatures.add(computeAppearanceSignature(app));
  }

  console.log(
    `[PopulationQA] Signature Total: ${ALL_SIGNATURE_CUSTOMERS.length} | Initial Residents: ${INITIAL_NEIGHBOURHOOD_RESIDENTS.length} | Modular Validated: ${allModular.length} | Invalid: ${invalidCount} | Unique Visual Keys: ${visualKeys.size} | Unique Hashes: ${signatures.size}`,
  );

  if (invalidCount > 0 || visualKeys.size !== allModular.length) {
    throw new Error(
      `Population QA failed: invalid=${invalidCount}, uniqueKeys=${visualKeys.size}/${allModular.length}`,
    );
  }

  // Sheet 1: All 36 curated modular signature regulars (6x6)
  const expressions: readonly ModularExpressionId[] = [
    'happy', 'neutral', 'excited', 'explaining', 'happy', 'neutral',
  ];
  const sigPortraits = EXPANDED_SIGNATURE_CUSTOMERS.map((c, idx) =>
    compositeCharacterRgba(
      c.visuals.modularAppearance!,
      expressions[idx % expressions.length]!,
      rgbaCache,
    ),
  );
  const sigSheet = path.join(QA_DIR, 'contact_sheet_signatures_36.png');
  writeGridSheet(sigPortraits, 6, sigSheet);
  console.log(`[PopulationQA] Wrote 36 signature contact sheet -> ${sigSheet}`);

  // Sheet 2: Representative sample of 50 persistent residents across indices 1..500 (10x5)
  const sampleIndices = Array.from({ length: 50 }, (_, i) => i * 10);
  const resPortraits = sampleIndices.map((idx, i) =>
    compositeCharacterRgba(
      INITIAL_NEIGHBOURHOOD_RESIDENTS[idx]!.visuals.modularAppearance!,
      expressions[i % expressions.length]!,
      rgbaCache,
    ),
  );
  const resSheet = path.join(QA_DIR, 'contact_sheet_residents_sample_50.png');
  writeGridSheet(resPortraits, 10, resSheet);
  console.log(`[PopulationQA] Wrote 50-resident population sample sheet -> ${resSheet}`);
}

main();
