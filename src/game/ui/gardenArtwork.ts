import type Phaser from 'phaser';
import { COLORS } from '../constants';
import type { GardenBedState, GardenCropId } from '../garden/gardenTypes';

const degToRad = (deg: number): number => (deg * Math.PI) / 180;

export type VisualCropStage =
  | 'empty'
  | 'seeded'
  | 'seedling'
  | 'growing'
  | 'mature';

export interface CourtyardBedSlot {
  readonly bedIndex: number;
  readonly row: 'front' | 'back';
  readonly centerX: number;
  readonly topY: number;
  readonly bottomY: number;
  readonly topW: number;
  readonly bottomW: number;
  readonly frontH: number;
  readonly plantScale: number;
}

/**
 * 2x2 perspective raised garden beds positioned naturally onto the open
 * sunlit grass lawn of garden_courtyard_bg.jpg (1280x720 logical space).
 * Beds 0 & 1 occupy the prominent foreground row; Beds 2 & 3 occupy the back row.
 */
export const COURTYARD_BED_SLOTS: readonly CourtyardBedSlot[] = [
  {
    bedIndex: 0,
    row: 'front',
    centerX: 432,
    topY: 492,
    bottomY: 602,
    topW: 314,
    bottomW: 374,
    frontH: 26,
    plantScale: 1.0,
  },
  {
    bedIndex: 1,
    row: 'front',
    centerX: 848,
    topY: 492,
    bottomY: 602,
    topW: 314,
    bottomW: 374,
    frontH: 26,
    plantScale: 1.0,
  },
  {
    bedIndex: 2,
    row: 'back',
    centerX: 472,
    topY: 392,
    bottomY: 472,
    topW: 244,
    bottomW: 286,
    frontH: 21,
    plantScale: 0.82,
  },
  {
    bedIndex: 3,
    row: 'back',
    centerX: 808,
    topY: 392,
    bottomY: 472,
    topW: 244,
    bottomW: 286,
    frontH: 21,
    plantScale: 0.82,
  },
];

export interface BedPlantSpot {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly leanDeg: number;
  readonly variant: number;
}

/**
 * Resolves the actual botanical growth visual stage strictly from saved bed data.
 * Never makes an unready crop appear mature or harvestable.
 */
export function resolveVisualGrowthStage(bed: GardenBedState): VisualCropStage {
  if (!bed.cropId || bed.growthDays <= 0) {
    return 'empty';
  }
  if (bed.daysGrown >= bed.growthDays) {
    return 'mature';
  }
  if (bed.daysGrown <= 0) {
    return 'seeded';
  }
  const progress = bed.daysGrown / bed.growthDays;
  if (progress <= 0.45) {
    return 'seedling';
  }
  return 'growing';
}

/**
 * Generates deterministic, organic planting spots inside a perspective raised bed
 * with subtle natural variation in position, height, and lean angle.
 */
export function getBedPlantSpots(slot: CourtyardBedSlot): BedPlantSpot[] {
  const layout: readonly {
    u: number;
    v: number;
    scaleMul: number;
    lean: number;
  }[] = [
    { u: -0.34, v: 0.25, scaleMul: 0.86, lean: -8 },
    { u: 0.01, v: 0.21, scaleMul: 0.98, lean: 4 },
    { u: 0.35, v: 0.3, scaleMul: 0.9, lean: 9 },
    { u: -0.3, v: 0.72, scaleMul: 1.08, lean: -6 },
    { u: 0.03, v: 0.78, scaleMul: 1.15, lean: 3 },
    { u: 0.33, v: 0.68, scaleMul: 1.0, lean: 7 },
  ];

  const bedShift = ((slot.bedIndex * 37) % 11) - 5;
  return layout.map((spot, idx) => {
    const jitterU = (((slot.bedIndex * 19 + idx * 31) % 11) - 5) * 0.016;
    const jitterV = (((slot.bedIndex * 13 + idx * 23) % 9) - 4) * 0.022;
    const v = Math.max(0.16, Math.min(0.84, spot.v + jitterV));
    const widthAtV = slot.topW + (slot.bottomW - slot.topW) * v;
    const usableW = widthAtV - 44 * slot.plantScale;
    const x = slot.centerX + (spot.u + jitterU) * usableW;
    const soilTop = slot.topY + 12 * slot.plantScale;
    const soilBottom = slot.bottomY - 12 * slot.plantScale;
    const y = soilTop + (soilBottom - soilTop) * v;
    const scaleJitter = 1 + ((((slot.bedIndex * 5 + idx * 7) % 7) - 3) * 0.045);
    const leanJitter = (((slot.bedIndex * 11 + idx * 17) % 9) - 4) * 1.4;
    return {
      x,
      y,
      scale: slot.plantScale * spot.scaleMul * scaleJitter,
      leanDeg: spot.lean + bedShift * 0.45 + leanJitter,
      variant: (slot.bedIndex * 5 + idx) % 6,
    };
  });
}

function fillTrapezoid(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  topY: number,
  bottomY: number,
  topW: number,
  bottomW: number,
): void {
  g.beginPath();
  g.moveTo(cx - topW / 2, topY);
  g.lineTo(cx + topW / 2, topY);
  g.lineTo(cx + bottomW / 2, bottomY);
  g.lineTo(cx - bottomW / 2, bottomY);
  g.closePath();
  g.fillPath();
}

function strokeTrapezoid(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  topY: number,
  bottomY: number,
  topW: number,
  bottomW: number,
): void {
  g.beginPath();
  g.moveTo(cx - topW / 2, topY);
  g.lineTo(cx + topW / 2, topY);
  g.lineTo(cx + bottomW / 2, bottomY);
  g.lineTo(cx - bottomW / 2, bottomY);
  g.closePath();
  g.strokePath();
}

/**
 * Draws a physical hand-drawn wooden raised garden bed with rich organic loamy soil,
 * wood grain, layered timber front planks, and soft grass shadow.
 */
export function drawRaisedGardenBed(
  g: Phaser.GameObjects.Graphics,
  slot: CourtyardBedSlot,
  opts: { highlighted: boolean; selected: boolean; readyGlow: boolean },
): void {
  const { centerX: cx, topY, bottomY, topW, bottomW, frontH } = slot;
  const rim = slot.row === 'front' ? 12 : 10;

  // 1. Soft dappled shadow beneath the wooden bed on the courtyard lawn
  g.fillStyle(0x2e451e, 0.24);
  g.fillRoundedRect(
    cx - bottomW / 2 - 8,
    bottomY + frontH - 8,
    bottomW + 16,
    18,
    9,
  );

  // Subtle selection / hover aura around timber base
  if (opts.selected || opts.highlighted || opts.readyGlow) {
    const auraColor = opts.readyGlow
      ? 0xf4c84b
      : opts.selected
        ? 0xfff5cb
        : 0xeaf7cf;
    const auraAlpha = opts.selected ? 0.55 : opts.readyGlow ? 0.42 : 0.34;
    g.lineStyle(5, auraColor, auraAlpha);
    strokeTrapezoid(g, cx, topY - 3, bottomY + 3, topW + 8, bottomW + 8);
  }

  // 2. Front layered timber planks face
  const frontLeft = cx - bottomW / 2;
  const frontTop = bottomY - 1;
  g.fillStyle(0xdca95d, 1);
  g.fillRoundedRect(frontLeft, frontTop, bottomW, frontH, {
    tl: 0,
    tr: 0,
    bl: 5,
    br: 5,
  });

  // Lower plank shadow strip for warmth & depth
  g.fillStyle(0xc58d46, 0.85);
  g.fillRect(frontLeft + 2, frontTop + Math.floor(frontH * 0.54), bottomW - 4, Math.floor(frontH * 0.44));

  // Horizontal plank seam & wood grain lines
  g.lineStyle(1.6, COLORS.PLUM_INK, 0.65);
  g.lineBetween(
    frontLeft + 2,
    frontTop + Math.floor(frontH * 0.52),
    frontLeft + bottomW - 2,
    frontTop + Math.floor(frontH * 0.52),
  );
  g.lineStyle(1.1, 0x9b642d, 0.42);
  g.lineBetween(frontLeft + 28, frontTop + 6, frontLeft + 112, frontTop + 6);
  g.lineBetween(frontLeft + bottomW - 120, frontTop + frontH - 6, frontLeft + bottomW - 24, frontTop + frontH - 6);

  // Corner post joinery lines on front face
  g.lineStyle(2, COLORS.PLUM_INK, 0.72);
  g.lineBetween(frontLeft + 14, frontTop, frontLeft + 14, frontTop + frontH);
  g.lineBetween(frontLeft + bottomW - 14, frontTop, frontLeft + bottomW - 14, frontTop + frontH);

  // Front face outline
  g.lineStyle(2.4, COLORS.PLUM_INK, 0.95);
  g.strokeRoundedRect(frontLeft, frontTop, bottomW, frontH, {
    tl: 0,
    tr: 0,
    bl: 5,
    br: 5,
  });

  // 3. Top wooden rim frame (perspective trapezoid)
  g.fillStyle(0xf1cf87, 1);
  fillTrapezoid(g, cx, topY, bottomY, topW, bottomW);

  // Subtle top bevel highlight
  g.lineStyle(1.5, 0xfff0c2, 0.7);
  g.lineBetween(cx - topW / 2 + 5, topY + 3, cx + topW / 2 - 5, topY + 3);
  g.lineBetween(cx - bottomW / 2 + 6, bottomY - 3, cx + bottomW / 2 - 6, bottomY - 3);

  // Outer frame outline
  g.lineStyle(2.4, COLORS.PLUM_INK, 0.95);
  strokeTrapezoid(g, cx, topY, bottomY, topW, bottomW);

  // 4. Inner recessed dark timber edge + rich organic loamy soil fill
  const innerTopY = topY + rim * 0.85;
  const innerBottomY = bottomY - rim * 0.9;
  const innerTopW = topW - rim * 2.2;
  const innerBottomW = bottomW - rim * 2.2;

  // Inner wood back-wall strip (gives true recessed bed depth!)
  g.fillStyle(0xb9823f, 1);
  fillTrapezoid(g, cx, innerTopY, innerTopY + 9, innerTopW, innerTopW + 8);

  // Base soil mound
  const soilTopY = innerTopY + 5;
  g.fillStyle(0x6b4235, 1);
  fillTrapezoid(g, cx, soilTopY, innerBottomY, innerTopW - 2, innerBottomW - 2);

  // Soft darker soil shadow near back wall
  g.fillStyle(0x553328, 0.65);
  fillTrapezoid(g, cx, soilTopY, soilTopY + 14, innerTopW - 3, innerTopW + 10);

  // Sculpted loamy soil mounds & organic tilled ripples
  const ridgeRows = slot.row === 'front' ? 4 : 3;
  for (let r = 0; r < ridgeRows; r += 1) {
    const t = (r + 0.6) / (ridgeRows + 0.35);
    const ry = soilTopY + (innerBottomY - soilTopY) * t;
    const rowW = innerTopW + (innerBottomW - innerTopW) * t - 26;
    const clumps = 5;
    for (let c = 0; c < clumps; c += 1) {
      const frac = c / (clumps - 1) - 0.5;
      const jitter = (((slot.bedIndex * 11 + r * 7 + c * 13) % 7) - 3) * 2.4;
      const rx = cx + frac * rowW + jitter;
      const rw = (rowW / clumps) * 0.72;
      g.fillStyle(r % 2 === 0 ? 0x7b4e3e : 0x5d382c, 0.55);
      g.fillEllipse(rx, ry, rw, 10 * slot.plantScale);
    }
    // Hand-drawn soil curve strokes
    g.lineStyle(1.4, 0x3e2219, 0.45);
    g.beginPath();
    g.moveTo(cx - rowW * 0.46, ry + 3);
    g.lineTo(cx - rowW * 0.14, ry + 1);
    g.lineTo(cx + rowW * 0.18, ry + 4);
    g.lineTo(cx + rowW * 0.46, ry + 1.5);
    g.strokePath();
  }

  // Tiny warm soil pebbles / organic flecks
  g.fillStyle(0x8e604c, 0.55);
  for (let p = 0; p < 8; p += 1) {
    const pv = 0.15 + ((p * 23 + slot.bedIndex * 11) % 70) / 100;
    const pu = (((p * 37 + slot.bedIndex * 17) % 80) - 40) / 100;
    const pw = innerTopW + (innerBottomW - innerTopW) * pv - 28;
    g.fillCircle(
      cx + pu * pw,
      soilTopY + (innerBottomY - soilTopY) * pv,
      2.1 * slot.plantScale,
    );
  }

  // Inner bed rim stroke
  g.lineStyle(2.1, COLORS.PLUM_INK, 0.88);
  strokeTrapezoid(g, cx, innerTopY, innerBottomY, innerTopW, innerBottomW);
}

/**
 * Draws a physical courtyard expansion space for an unbuilt 3rd or 4th garden bed:
 * soft cleared earth patch, wooden boundary stakes, stacked cedar planks,
 * and a charming hand-drawn wooden sign post with a brass/iron padlock.
 */
export function drawExpansionPlot(
  g: Phaser.GameObjects.Graphics,
  slot: CourtyardBedSlot,
  opts: { isNextExpandable: boolean; highlighted: boolean },
): void {
  const { centerX: cx, topY, bottomY, topW, bottomW, frontH } = slot;

  // Soft cleared earth patch on the lawn (slightly muted & rustic)
  g.fillStyle(0x7c5a44, opts.isNextExpandable ? 0.48 : 0.3);
  fillTrapezoid(g, cx, topY + 10, bottomY + 4, topW - 14, bottomW - 14);

  // Subtle highlight glow when hovered and buildable
  if (opts.highlighted && opts.isNextExpandable) {
    g.lineStyle(4, 0xf6cf63, 0.72);
    strokeTrapezoid(g, cx, topY + 6, bottomY + 6, topW - 6, bottomW - 6);
  }

  // Dashed garden twine outline marking where the raised bed will sit
  g.lineStyle(2, 0xd9c297, opts.isNextExpandable ? 0.92 : 0.58);
  strokeTrapezoid(g, cx, topY + 8, bottomY + 4, topW - 12, bottomW - 12);

  // Four corner wooden builder stakes
  const corners: readonly [number, number][] = [
    [cx - (topW - 12) / 2, topY + 8],
    [cx + (topW - 12) / 2, topY + 8],
    [cx - (bottomW - 12) / 2, bottomY + 4],
    [cx + (bottomW - 12) / 2, bottomY + 4],
  ];
  for (const [sx, sy] of corners) {
    g.fillStyle(0xa66f3e, 1);
    g.fillRoundedRect(sx - 4, sy - 14, 8, 18, 2);
    g.lineStyle(1.8, COLORS.PLUM_INK, 0.85);
    g.strokeRoundedRect(sx - 4, sy - 14, 8, 18, 2);
  }

  // Stacked wooden planks waiting on the bottom-left edge of buildable plots
  if (opts.isNextExpandable) {
    const px = cx - bottomW * 0.34;
    const py = bottomY - 4;
    for (let i = 0; i < 3; i += 1) {
      g.fillStyle(i % 2 === 0 ? 0xe5b86e : 0xcf9b51, 1);
      g.fillRoundedRect(px + i * 3, py - i * 7, 74, 8, 2);
      g.lineStyle(1.6, COLORS.PLUM_INK, 0.85);
      g.strokeRoundedRect(px + i * 3, py - i * 7, 74, 8, 2);
    }
  }

  // Tiny grass tufts peeking through the unbuilt patch
  const tufts: readonly [number, number][] = [
    [cx - 64, topY + 34],
    [cx + 58, topY + 44],
    [cx + 22, bottomY - 16],
  ];
  for (const [tx, ty] of tufts) {
    g.lineStyle(2, 0x4f7f38, 0.8);
    g.lineBetween(tx, ty, tx - 5, ty - 9);
    g.lineBetween(tx, ty, tx + 1, ty - 11);
    g.lineBetween(tx, ty, tx + 6, ty - 8);
  }

  // Charming rustic wooden sign post with padlock in center of patch
  const postX = cx;
  const postBaseY = (topY + bottomY) / 2 + 16;
  const signW = 74;
  const signH = 44;
  const signTopY = postBaseY - 56;

  // Post shadow
  g.fillStyle(0x2e451e, 0.25);
  g.fillEllipse(postX, postBaseY + 3, 28, 8);

  // Wooden post
  g.fillStyle(0x9a6236, 1);
  g.fillRect(postX - 5, signTopY + signH - 4, 10, 26);
  g.lineStyle(2, COLORS.PLUM_INK, 0.9);
  g.strokeRect(postX - 5, signTopY + signH - 4, 10, 26);

  // Wooden sign board (slightly rustic chamfered plank)
  g.fillStyle(opts.isNextExpandable ? 0xdeb073 : 0xc5aa8a, 1);
  g.fillRoundedRect(postX - signW / 2, signTopY, signW, signH, 6);
  g.lineStyle(1.2, 0xa87542, 0.5);
  g.lineBetween(postX - signW / 2 + 6, signTopY + 14, postX + signW / 2 - 6, signTopY + 14);
  g.lineBetween(postX - signW / 2 + 6, signTopY + 30, postX + signW / 2 - 6, signTopY + 30);
  g.lineStyle(2.2, COLORS.PLUM_INK, 0.92);
  g.strokeRoundedRect(postX - signW / 2, signTopY, signW, signH, 6);

  // Hand-drawn padlock emblem on sign
  const lockX = postX;
  const lockY = signTopY + 25;
  g.lineStyle(2.6, 0x5c6f7e, 1);
  g.strokeCircle(lockX, lockY - 9, 6);
  g.fillStyle(opts.isNextExpandable ? 0x7b98b0 : 0x8f9aa3, 1);
  g.fillRoundedRect(lockX - 9, lockY - 7, 18, 15, 3);
  g.lineStyle(1.8, COLORS.PLUM_INK, 0.92);
  g.strokeRoundedRect(lockX - 9, lockY - 7, 18, 15, 3);
  g.fillStyle(COLORS.PLUM_INK, 0.9);
  g.fillCircle(lockX, lockY, 2.2);
  g.fillRect(lockX - 1, lockY, 2, 4);

  // Subtle front height spacer hint so bed hit box aligns cleanly
  void frontH;
}

/**
 * Draws an individual hand-crafted botanical plant into a Container's local (0, 0) soil anchor.
 * Every crop has a distinct silhouette across seeded, seedling, growing, and mature stages,
 * and every individual planting spot carries organic variation in height, tilt, and foliage.
 */
export function drawBotanicalPlant(
  g: Phaser.GameObjects.Graphics,
  cropId: GardenCropId,
  stage: VisualCropStage,
  scale: number,
  variant: number,
): void {
  const s = scale;
  const flip = variant % 2 === 0 ? 1 : -1;

  // Soft soil tuck & shadow right at the plant's root base
  const shadowW = (20 + (variant % 3) * 3) * s;
  g.fillStyle(0x3a2017, 0.42);
  g.fillEllipse(0, 2 * s, shadowW, 7 * s);

  if (stage === 'seeded') {
    drawSeededSprout(g, cropId, s, variant, flip);
    return;
  }

  if (stage === 'seedling') {
    drawSeedlingPlant(g, cropId, s, variant, flip);
    return;
  }

  const isMature = stage === 'mature';
  const heightVar = 0.93 + (variant % 4) * 0.045;
  const hMul = (isMature ? 1.0 : 0.68) * heightVar;

  switch (cropId) {
    case 'cilantro':
      drawCilantroPlant(g, s * hMul, flip, isMature, variant);
      break;
    case 'chili':
      drawChiliPlant(g, s * hMul, flip, isMature, variant);
      break;
    case 'onion':
      drawRedOnionPlant(g, s * hMul, flip, isMature, variant);
      break;
    case 'fresh_mint':
      drawMintPlant(g, s * hMul, flip, isMature, variant);
      break;
    case 'lime':
      drawLimePlant(g, s * hMul, flip, isMature, variant);
      break;
    case 'crisp_cucumber':
      drawCucumberPlant(g, s * hMul, flip, isMature, variant);
      break;
  }
}

function drawSoilMound(
  g: Phaser.GameObjects.Graphics,
  s: number,
  variant: number,
  flip: number,
  seedColor?: number,
): void {
  const moundW = (18 + (variant % 3) * 3.5) * s;
  const moundH = (7.2 + ((variant + 1) % 2) * 1.6) * s;
  g.fillStyle(variant % 2 === 0 ? 0x523023 : 0x5b3627, 1);
  g.fillEllipse(0, 0.5 * s, moundW, moundH);
  // Secondary tiny dirt clod so mounds don't look stamp-copied
  if (variant % 3 !== 0) {
    g.fillStyle(0x633c2c, 0.95);
    g.fillEllipse(7 * s * flip, 2.2 * s, 6.5 * s, 3.6 * s);
  }
  g.lineStyle(1.5, COLORS.PLUM_INK, 0.72);
  g.strokeEllipse(0, 0.5 * s, moundW, moundH);

  if (seedColor !== undefined) {
    g.fillStyle(seedColor, 1);
    const seedCount = variant % 3 === 0 ? 2 : 3;
    const offsets: readonly [number, number][] = [
      [-5.2 * flip, 0.2],
      [4.5 * flip, 1.4],
      [-0.8 * flip, 2.2],
    ];
    for (let i = 0; i < seedCount; i += 1) {
      const pair = offsets[i];
      if (!pair) continue;
      g.fillEllipse(pair[0] * s, pair[1] * s, 3.8 * s, 2.5 * s);
      g.lineStyle(1, COLORS.PLUM_INK, 0.6);
      g.strokeEllipse(pair[0] * s, pair[1] * s, 3.8 * s, 2.5 * s);
    }
  }
}

/**
 * Draws freshly planted sprouts that are unmistakably distinct per crop species
 * AND organically varied across spots within the same bed (never mature or harvestable).
 */
function drawSeededSprout(
  g: Phaser.GameObjects.Graphics,
  cropId: GardenCropId,
  s: number,
  variant: number,
  flip: number,
): void {
  const v = variant % 6;
  const tall = 0.85 + (v % 3) * 0.16;

  switch (cropId) {
    case 'cilantro': {
      // Golden coriander seeds + delicate feathery chartreuse micro-sprigs
      drawSoilMound(g, s, v, flip, 0xd8b26a);
      const stems: readonly [number, number, number][] =
        v % 3 === 0
          ? [
              [-5 * flip, -12 * tall, 3.8],
              [4 * flip, -15 * tall, 4.3],
            ]
          : v % 3 === 1
            ? [
                [-8 * flip, -11 * tall, 3.6],
                [0, -16 * tall, 4.4],
                [7 * flip, -10 * tall, 3.4],
              ]
            : [
                [-6 * flip, -14 * tall, 4.1],
                [2 * flip, -12 * tall, 3.7],
                [8 * flip, -9 * tall, 3.2],
              ];
      for (const [tx, ty, rad] of stems) {
        g.lineStyle(1.8 * s, 0x458b3c, 1);
        g.lineBetween(0, 0, tx * s, ty * s);
        // Tiny 3-lobe feathery dhonepata baby leaflet
        g.fillStyle(0x74cb57, 1);
        g.fillCircle((tx - 2.3) * s, (ty + 1.2) * s, rad * 0.72 * s);
        g.fillCircle((tx + 2.3) * s, (ty + 1.2) * s, rad * 0.72 * s);
        g.fillStyle(0x95df6c, 1);
        g.fillCircle(tx * s, (ty - 1.5) * s, rad * 0.78 * s);
        g.lineStyle(1.2, COLORS.PLUM_INK, 0.82);
        g.strokeCircle(tx * s, (ty - 0.6) * s, rad * 0.92 * s);
      }
      break;
    }

    case 'chili': {
      // Pale chili seeds + slender upright stem with sharp pointed baby pepper leaves
      drawSoilMound(g, s, v, flip, 0xefe0b1);
      const stemH = (13 + (v % 3) * 3.5) * s;
      const leanX = (v % 3 === 2 ? 3.5 : v % 3 === 1 ? -2.5 : 1) * s * flip;
      g.lineStyle(2.1 * s, 0x356d2c, 1);
      g.lineBetween(0, 0, leanX, -stemH);

      if (v === 2) {
        // Playful newly emerging hooked hypocotyl arch!
        g.lineStyle(2.1 * s, 0x4ea13b, 1);
        g.lineBetween(leanX, -stemH, leanX + 5 * s * flip, -stemH + 3.5 * s);
        drawLeaf(
          g,
          leanX + 5 * s * flip,
          -stemH + 3 * s,
          9 * s,
          4.2 * s,
          38 * flip,
          0x489a38,
          0x78cb5b,
        );
      } else {
        // Pointed, narrow deep-green lance cotyledons
        const leafW = (10.5 + (v % 2) * 2) * s;
        drawLeaf(
          g,
          leanX - 5.2 * s * flip,
          -stemH + 1 * s,
          leafW,
          4.4 * s,
          (-22 - (v % 3) * 6) * flip,
          0x3f8c33,
          0x6ac051,
        );
        drawLeaf(
          g,
          leanX + 5.2 * s * flip,
          -stemH,
          leafW * 0.92,
          4.2 * s,
          (24 + (v % 2) * 8) * flip,
          0x4b9e3d,
          0x7cd162,
        );
        if (v % 2 === 0) {
          // Tiny central pointed true-leaf bud emerging
          drawLeaf(
            g,
            leanX,
            -stemH - 3.5 * s,
            6.5 * s,
            3.2 * s,
            -84 + flip * 6,
            0x71c754,
          );
        }
      }
      break;
    }

    case 'onion': {
      // Plump rosy-purple baby onion set bulb tucked in the soil + spiky tubular shoots!
      drawSoilMound(g, s, v, flip);
      const bulbW = (11.5 + (v % 3) * 1.8) * s;
      const bulbH = (8.8 + (v % 2) * 1.6) * s;
      g.fillStyle(0xa74569, 1);
      g.fillEllipse(0, -1.8 * s, bulbW, bulbH);
      g.fillStyle(0xd27095, 0.78);
      g.fillEllipse(-2.2 * s * flip, -3.2 * s, bulbW * 0.36, bulbH * 0.45);
      g.lineStyle(1.6, COLORS.PLUM_INK, 0.9);
      g.strokeEllipse(0, -1.8 * s, bulbW, bulbH);

      // Spiky bright-green tubular shoots (1 to 3 per bulb, some with a bent onion hook!)
      const bladeCount = v % 3 === 0 ? 1 : v % 3 === 1 ? 2 : 3;
      const blades: readonly [number, number, boolean][] = [
        [-2.5 * flip, -17 * tall, v % 2 === 1],
        [4.5 * flip, -14 * tall, false],
        [-7 * flip, -11 * tall, false],
      ];
      for (let i = 0; i < bladeCount; i += 1) {
        const b = blades[i];
        if (!b) continue;
        const [bx, by, hooked] = b;
        g.lineStyle(3.1 * s, 0x62b448, 1);
        g.lineBetween(0, -5 * s, bx * s, by * s);
        g.lineStyle(1.2, COLORS.PLUM_INK, 0.8);
        g.lineBetween(0, -5 * s, bx * s, by * s);
        if (hooked) {
          g.lineStyle(2.4 * s, 0x7acc5c, 1);
          g.lineBetween(bx * s, by * s, (bx + 4.5 * flip) * s, (by + 4) * s);
          g.lineStyle(1.1, COLORS.PLUM_INK, 0.78);
          g.lineBetween(bx * s, by * s, (bx + 4.5 * flip) * s, (by + 4) * s);
        }
      }
      break;
    }

    case 'fresh_mint': {
      // Signature plum-tinted low pudina stem with rounded emerald-teal opposite leaf buds
      drawSoilMound(g, s, v, flip, 0x82675a);
      const stemH = (9 + (v % 3) * 2.5) * s;
      g.lineStyle(2.3 * s, 0x704557, 1);
      g.lineBetween(0, 0, 1.2 * s * flip, -stemH);
      if (v % 2 === 1) {
        // Low spreading baby runner shoot
        g.lineBetween(0, -2 * s, -9 * s * flip, -6.5 * s);
        drawLeaf(
          g,
          -11 * s * flip,
          -7.5 * s,
          9 * s,
          6.2 * s,
          -26 * flip,
          0x2f9970,
          0x6cdcb0,
        );
      }
      // Plush rounded emerald-teal opposite leaves
      drawLeaf(
        g,
        -5.5 * s * flip,
        -stemH + 1 * s,
        10.5 * s,
        7.2 * s,
        -24 * flip,
        0x2e986e,
        0x72e0b4,
      );
      drawLeaf(
        g,
        6 * s * flip,
        -stemH + 0.5 * s,
        10.5 * s,
        7.2 * s,
        24 * flip,
        0x36a77b,
        0x7ce6bc,
      );
      if (v % 3 !== 2) {
        drawLeaf(
          g,
          1 * s * flip,
          -stemH - 3.8 * s,
          7.6 * s,
          5.6 * s,
          -8 * flip,
          0x48be8f,
          0x8fedc6,
        );
      }
      break;
    }

    case 'lime': {
      // Miniature woody citrus cutting anchored in soil with glossy lime-green teardrop buds
      drawSoilMound(g, s, v, flip);
      const twigH = (16 + (v % 3) * 3.5) * s;
      const tipX = ((v % 3) - 1) * 3 * s * flip;
      // Woody cinnamon-brown stem
      g.lineStyle(3.2 * s, 0x7d502d, 1);
      g.lineBetween(0, 1 * s, tipX, -twigH);
      g.lineStyle(1.3, COLORS.PLUM_INK, 0.85);
      g.lineBetween(-1.2 * s, 1 * s, tipX - 1.1 * s, -twigH);
      g.lineBetween(1.2 * s, 1 * s, tipX + 1.1 * s, -twigH);

      if (v % 2 === 0) {
        // Tiny side twig fork
        g.lineStyle(2.1 * s, 0x7d502d, 1);
        g.lineBetween(tipX * 0.5, -twigH * 0.55, tipX - 7 * s * flip, -twigH * 0.85);
        drawLeaf(
          g,
          tipX - 9.5 * s * flip,
          -twigH * 0.9,
          9.5 * s,
          5.8 * s,
          -34 * flip,
          0x4c9e35,
          0x9be04e,
        );
      }
      // Glossy citrus teardrop leaves at twig tip
      drawLeaf(
        g,
        tipX + 6 * s * flip,
        -twigH + 1 * s,
        10.5 * s,
        6.2 * s,
        28 * flip,
        0x3c8c2e,
        0x8ed646,
      );
      drawLeaf(
        g,
        tipX - 3.5 * s * flip,
        -twigH - 3 * s,
        9.5 * s,
        5.8 * s,
        -52 * flip,
        0x79c736,
        0xc7f067,
      );
      break;
    }

    case 'crisp_cucumber': {
      // Broad plump heart-rounded vine cotyledons + flat cream seed + curly baby tendril!
      drawSoilMound(g, s, v, flip, 0xf2e4bc);
      const stemH = (10 + (v % 3) * 2.4) * s;
      g.lineStyle(2.4 * s, 0x438738, 1);
      g.lineBetween(0, 0, 0, -stemH);

      // Broad, lush rounded cucumber cotyledons (distinctly wide & cozy)
      const spread = (7.2 + (v % 2) * 1.4) * s;
      drawLeaf(
        g,
        -spread * flip,
        -stemH,
        13.5 * s,
        9.2 * s,
        -16 * flip,
        0x489a3f,
        0x7ed168,
      );
      drawLeaf(
        g,
        spread * flip,
        -stemH + 0.8 * s,
        13 * s,
        8.8 * s,
        18 * flip,
        0x52a647,
        0x88d971,
      );

      // Playful tiny spiral green vine tendril uncurling on varied spots
      if (v % 3 !== 1) {
        const tx = (9 + (v % 2) * 3) * s * flip;
        const ty = (-stemH - 4) * s;
        g.lineStyle(1.7 * s, 0x62ba4e, 1);
        g.lineBetween(2 * s * flip, -stemH, tx, ty + 2 * s);
        g.strokeCircle(tx + 2 * s * flip, ty, 3.2 * s);
      }
      break;
    }
  }
}

/**
 * Draws the intermediate Day 1-2 seedling stage with unmistakable species character
 * and natural per-spot variety (bigger than seeded sprouts, still no mature fruit/blooms).
 */
function drawSeedlingPlant(
  g: Phaser.GameObjects.Graphics,
  cropId: GardenCropId,
  s: number,
  variant: number,
  flip: number,
): void {
  const v = variant % 6;
  const tall = 0.9 + (v % 3) * 0.12;

  switch (cropId) {
    case 'cilantro': {
      const fronds: readonly [number, number][] = [
        [-11 * flip, -17 * tall],
        [-3 * flip, -23 * tall],
        [5 * flip, -21 * tall],
        [12 * flip, -15 * tall],
      ];
      const count = v % 3 === 0 ? 3 : 4;
      g.lineStyle(2 * s, 0x3f8437, 1);
      for (let i = 0; i < count; i += 1) {
        const fr = fronds[i];
        if (!fr) continue;
        g.lineBetween(0, 0, fr[0] * s, fr[1] * s);
      }
      for (let i = 0; i < count; i += 1) {
        const fr = fronds[i];
        if (!fr) continue;
        const cx = fr[0] * s;
        const cy = fr[1] * s;
        g.fillStyle(0x52a244, 1);
        g.fillCircle(cx - 3.8 * s, cy + 1.5 * s, 4.4 * s);
        g.fillCircle(cx + 3.8 * s, cy + 1.5 * s, 4.4 * s);
        g.fillStyle(0x7dcf5e, 1);
        g.fillCircle(cx, cy - 2 * s, 4.8 * s);
        g.lineStyle(1.4, COLORS.PLUM_INK, 0.84);
        g.strokeCircle(cx, cy - 1 * s, 5.2 * s);
      }
      break;
    }

    case 'chili': {
      const h = 26 * tall * s;
      g.lineStyle(2.5 * s, 0x386a2c, 1);
      g.lineBetween(0, 1 * s, 0, -h);
      g.lineBetween(0, -h * 0.45, -10 * s * flip, -h * 0.72);
      g.lineBetween(0, -h * 0.55, 9 * s * flip, -h * 0.8);
      drawLeaf(g, -11 * s * flip, -h * 0.74, 13 * s, 6.2 * s, -28 * flip, 0x3b8632, 0x62b44e);
      drawLeaf(g, 10 * s * flip, -h * 0.82, 13 * s, 6.2 * s, 26 * flip, 0x45943a, 0x70c459);
      drawLeaf(g, -3 * s * flip, -h - 2 * s, 11 * s, 5.4 * s, -55 * flip, 0x55a846);
      if (v % 2 === 0) {
        drawLeaf(g, 5 * s * flip, -h - 1 * s, 10 * s, 5 * s, 42 * flip, 0x5fb34e);
      }
      break;
    }

    case 'onion': {
      // Young purple bulb + lively tubular onion greens
      const stalks: readonly [number, number][] = [
        [-10 * flip, -24 * tall],
        [-2 * flip, -31 * tall],
        [6 * flip, -28 * tall],
        [11 * flip, -20 * tall],
      ];
      const count = v % 3 === 0 ? 3 : 4;
      for (let i = 0; i < count; i += 1) {
        const st = stalks[i];
        if (!st) continue;
        g.lineStyle(3.4 * s, 0x5ca846, 1);
        g.lineBetween(0, -3 * s, st[0] * s, st[1] * s);
        g.lineStyle(1.3, COLORS.PLUM_INK, 0.8);
        g.lineBetween(0, -3 * s, st[0] * s, st[1] * s);
      }
      g.fillStyle(0xa74569, 1);
      g.fillEllipse(0, -2.5 * s, 14 * s, 10.5 * s);
      g.fillStyle(0xcf6d92, 0.75);
      g.fillEllipse(-2.5 * s * flip, -4 * s, 5 * s, 5 * s);
      g.lineStyle(1.6, COLORS.PLUM_INK, 0.9);
      g.strokeEllipse(0, -2.5 * s, 14 * s, 10.5 * s);
      break;
    }

    case 'fresh_mint': {
      g.lineStyle(2.4 * s, 0x6b4754, 1);
      g.lineBetween(0, 0, -9 * s * flip, -20 * tall * s);
      g.lineBetween(0, 0, 8 * s * flip, -22 * tall * s);
      drawLeaf(g, -11 * s * flip, -12 * s, 12.5 * s, 8 * s, -24 * flip, 0x2f9970, 0x6fd9ae);
      drawLeaf(g, 10 * s * flip, -13 * s, 12.5 * s, 8 * s, 24 * flip, 0x2f9970, 0x6fd9ae);
      drawLeaf(g, -8 * s * flip, -21 * tall * s, 11.5 * s, 7.5 * s, -30 * flip, 0x39ab7f, 0x7ee3bb);
      drawLeaf(g, 8 * s * flip, -23 * tall * s, 11.5 * s, 7.5 * s, 28 * flip, 0x39ab7f, 0x7ee3bb);
      break;
    }

    case 'lime': {
      const h = 25 * tall * s;
      g.lineStyle(3.4 * s, 0x7a4f2d, 1);
      g.lineBetween(0, 1 * s, 0, -h * 0.85);
      g.lineStyle(2.2 * s, 0x7a4f2d, 1);
      g.lineBetween(0, -h * 0.5, -10 * s * flip, -h * 0.85);
      g.lineBetween(0, -h * 0.58, 10 * s * flip, -h * 0.92);
      drawLeaf(g, -12 * s * flip, -h * 0.88, 13 * s, 7.5 * s, -24 * flip, 0x38822e, 0x6dc252);
      drawLeaf(g, 12 * s * flip, -h * 0.94, 13 * s, 7.5 * s, 24 * flip, 0x38822e, 0x6dc252);
      drawLeaf(g, 0, -h - 2 * s, 12 * s, 7 * s, -8 * flip, 0x65b839, 0xb2e65d);
      break;
    }

    case 'crisp_cucumber': {
      g.lineStyle(2.4 * s, 0x3f8236, 1);
      g.lineBetween(-14 * s * flip, -3 * s, 14 * s * flip, -9 * s);
      g.lineBetween(0, -5 * s, 2 * s * flip, -19 * tall * s);
      drawLeaf(g, -11 * s * flip, -12 * s, 16 * s, 11 * s, -18 * flip, 0x428f3d, 0x74c766);
      drawLeaf(g, 11 * s * flip, -14 * s, 15.5 * s, 10.5 * s, 20 * flip, 0x489a42, 0x7dcf6f);
      drawLeaf(g, 1 * s * flip, -21 * tall * s, 14 * s, 9.5 * s, 6 * flip, 0x52a84a, 0x8ad97a);
      // Curling vine tendril
      g.lineStyle(1.7 * s, 0x62ba4e, 1);
      g.strokeCircle(16 * s * flip, -18 * s, 3.8 * s);
      break;
    }
  }
}

function drawLeaf(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  angleDeg: number,
  fill: number,
  highlight?: number,
): void {
  const rad = degToRad(angleDeg);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const pts: [number, number][] = [
    [-w * 0.5, 0],
    [-w * 0.15, -h * 0.55],
    [w * 0.5, 0],
    [-w * 0.15, h * 0.55],
  ];
  g.fillStyle(fill, 1);
  g.beginPath();
  pts.forEach(([px, py], i) => {
    const rx = x + px * cos - py * sin;
    const ry = y + px * sin + py * cos;
    if (i === 0) g.moveTo(rx, ry);
    else g.lineTo(rx, ry);
  });
  g.closePath();
  g.fillPath();

  if (highlight !== undefined) {
    g.fillStyle(highlight, 0.55);
    g.fillCircle(x - w * 0.08 * cos, y - h * 0.14, Math.max(1.5, h * 0.24));
  }

  g.lineStyle(1.6, COLORS.PLUM_INK, 0.88);
  g.beginPath();
  pts.forEach(([px, py], i) => {
    const rx = x + px * cos - py * sin;
    const ry = y + px * sin + py * cos;
    if (i === 0) g.moveTo(rx, ry);
    else g.lineTo(rx, ry);
  });
  g.closePath();
  g.strokePath();
}

function drawCilantroPlant(
  g: Phaser.GameObjects.Graphics,
  s: number,
  flip: number,
  mature: boolean,
  variant = 0,
): void {
  const spread = 1 + ((variant % 3) - 1) * 0.09;
  // Multi-stem feathery dhonepata tuft
  const stems: readonly [number, number][] = [
    [-16 * flip * spread, -26],
    [-7 * flip * spread, -36 - (variant % 2) * 3],
    [2 * flip, -40 - ((variant + 1) % 3) * 2],
    [12 * flip * spread, -33],
    [19 * flip * spread, -24],
  ];
  g.lineStyle(2.2 * s, 0x3b7a34, 1);
  for (const [sx, sy] of stems) {
    g.lineBetween(0, 0, sx * s, sy * s);
  }
  // Scalloped layered bright cilantro leaf clusters
  for (const [sx, sy] of stems) {
    const cx = sx * s;
    const cy = sy * s;
    g.fillStyle(0x4b9940, 1);
    g.fillCircle(cx - 5 * s, cy + 2 * s, 6.2 * s);
    g.fillCircle(cx + 5 * s, cy + 2 * s, 6.2 * s);
    g.fillStyle(0x74c358, 1);
    g.fillCircle(cx, cy - 3 * s, 6.8 * s);
    g.lineStyle(1.6, COLORS.PLUM_INK, 0.86);
    g.strokeCircle(cx - 5 * s, cy + 2 * s, 6.2 * s);
    g.strokeCircle(cx + 5 * s, cy + 2 * s, 6.2 * s);
    g.strokeCircle(cx, cy - 3 * s, 6.8 * s);
  }
  // Delicate white cilantro umbel blossoms on mature herbs
  if (mature) {
    const blossoms: readonly [number, number][] = [
      [-6 * flip, -44 - (variant % 2) * 3],
      [8 * flip, -42],
    ];
    for (const [bx, by] of blossoms) {
      g.fillStyle(0xfffdf3, 0.96);
      g.fillCircle(bx * s, by * s, 3.2 * s);
      g.fillCircle((bx - 3) * s, (by + 2) * s, 2.4 * s);
      g.fillCircle((bx + 3) * s, (by + 2) * s, 2.4 * s);
      g.fillStyle(0xf2cf5c, 1);
      g.fillCircle(bx * s, by * s, 1.3 * s);
    }
  }
}

function drawChiliPlant(
  g: Phaser.GameObjects.Graphics,
  s: number,
  flip: number,
  mature: boolean,
  variant = 0,
): void {
  const crownLift = (variant % 3) * 2.5;
  // Upright branching woody pepper plant
  g.lineStyle(3 * s, 0x3c6b2d, 1);
  g.lineBetween(0, 1 * s, 0, (-44 - crownLift) * s);
  g.lineBetween(0, -18 * s, -17 * s * flip, -31 * s);
  g.lineBetween(0, -24 * s, 16 * s * flip, -36 * s);

  // Pointed green pepper leaves
  drawLeaf(g, -18 * s * flip, -32 * s, 18 * s, 9 * s, -25 * flip, 0x3b8532, 0x62b44e);
  drawLeaf(g, 17 * s * flip, -36 * s, 18 * s, 9 * s, 22 * flip, 0x3b8532, 0x62b44e);
  drawLeaf(g, -11 * s * flip, (-44 - crownLift * 0.5) * s, 16 * s, 8 * s, -40 * flip, 0x4b993e);
  drawLeaf(g, 10 * s * flip, (-47 - crownLift * 0.5) * s, 16 * s, 8 * s, 38 * flip, 0x4b993e);
  drawLeaf(g, 0, (-52 - crownLift) * s, 15 * s, 8 * s, -85 + (variant % 3) * 5, 0x56a847);

  if (mature) {
    // Glossy slender curved kacha morich (green chillies) dangling from branches
    const pods: readonly [number, number, number][] = [
      [-13 * flip, -24, 24 * flip],
      [11 * flip, -26, -20 * flip],
      [-2 * flip, -34 - crownLift * 0.5, 10 * flip],
    ];
    for (const [px, py, rot] of pods) {
      drawChiliPod(g, px * s, py * s, 16 * s, rot);
    }
    // Tiny white pepper blossom
    g.fillStyle(0xfffef5, 1);
    g.fillCircle(5 * s * flip, (-42 - crownLift * 0.6) * s, 3 * s);
    g.fillStyle(0xf5cd4a, 1);
    g.fillCircle(5 * s * flip, (-42 - crownLift * 0.6) * s, 1.3 * s);
  }
}

function drawChiliPod(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  len: number,
  angleDeg: number,
): void {
  const rad = degToRad(angleDeg);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const pts: [number, number][] = [
    [-3.2, 0],
    [3.2, 0],
    [2.6, len * 0.55],
    [0.8, len],
    [-2.4, len * 0.6],
  ];
  g.fillStyle(0x63c734, 1);
  g.beginPath();
  pts.forEach(([px, py], idx) => {
    const rx = x + px * cos - py * sin;
    const ry = y + px * sin + py * cos;
    if (idx === 0) g.moveTo(rx, ry);
    else g.lineTo(rx, ry);
  });
  g.closePath();
  g.fillPath();

  // Bright glossy highlight along chili pod
  g.fillStyle(0xaef26b, 0.8);
  g.fillCircle(x + 0.8 * cos - len * 0.25 * sin, y + 0.8 * sin + len * 0.25 * cos, 1.8);

  g.lineStyle(1.6, COLORS.PLUM_INK, 0.92);
  g.beginPath();
  pts.forEach(([px, py], idx) => {
    const rx = x + px * cos - py * sin;
    const ry = y + px * sin + py * cos;
    if (idx === 0) g.moveTo(rx, ry);
    else g.lineTo(rx, ry);
  });
  g.closePath();
  g.strokePath();
}

function drawRedOnionPlant(
  g: Phaser.GameObjects.Graphics,
  s: number,
  flip: number,
  mature: boolean,
  variant = 0,
): void {
  const lift = (variant % 3) * 3;
  // Tall tubular green onion stalks fanning upward
  const stalks: readonly [number, number][] = [
    [-14 * flip, -42 - (variant % 2) * 4],
    [-5 * flip, -54 - lift],
    [4 * flip, -56 - ((variant + 1) % 3) * 2],
    [13 * flip, -44],
  ];
  for (const [tx, ty] of stalks) {
    g.lineStyle(4.2 * s, 0x5ba345, 1);
    g.lineBetween(0, -4 * s, tx * s, ty * s);
    g.lineStyle(1.4, COLORS.PLUM_INK, 0.82);
    g.lineBetween(0, -4 * s, tx * s, ty * s);
  }

  // Plump reddish-purple Deshi Peyaj bulb peeking directly out of the soil
  const bulbR = (mature ? 12 : 8.5) * s;
  g.fillStyle(0xa74569, 1);
  g.fillEllipse(0, -3 * s, bulbR * 2.1, bulbR * 1.55);
  g.fillStyle(0xcf6d92, 0.72);
  g.fillEllipse(-3 * s, -5 * s, bulbR * 0.7, bulbR * 0.9);
  g.lineStyle(1.8, COLORS.PLUM_INK, 0.92);
  g.strokeEllipse(0, -3 * s, bulbR * 2.1, bulbR * 1.55);

  // Signature lavender-purple allium blooms on mature stalks
  if (mature) {
    const blooms: readonly [number, number][] =
      variant % 3 === 2
        ? [[-5 * flip, -56 - lift]]
        : [
            [-5 * flip, -56 - lift],
            [6 * flip, -58 - ((variant + 1) % 3) * 2],
          ];
    for (const [bx, by] of blooms) {
      const cx = bx * s;
      const cy = by * s;
      g.fillStyle(0xc75fb8, 1);
      g.fillCircle(cx, cy, 7.5 * s);
      g.fillStyle(0xe89ce0, 0.9);
      g.fillCircle(cx - 2.5 * s, cy - 2 * s, 3.2 * s);
      g.fillCircle(cx + 3 * s, cy + 1 * s, 2.8 * s);
      g.lineStyle(1.5, COLORS.PLUM_INK, 0.88);
      g.strokeCircle(cx, cy, 7.5 * s);
    }
  }
}

function drawMintPlant(
  g: Phaser.GameObjects.Graphics,
  s: number,
  flip: number,
  mature: boolean,
  variant = 0,
): void {
  const tipLift = (variant % 3) * 2.5;
  // Arching reddish-green pudina stems with opposite pairs of rich emerald leaves
  g.lineStyle(2.6 * s, 0x6b4754, 1);
  g.lineBetween(0, 0, -14 * s * flip, -34 * s);
  g.lineBetween(0, 0, 2 * s * flip, (-42 - tipLift) * s);
  g.lineBetween(0, 0, 16 * s * flip, -30 * s);

  const leafPairs: readonly [number, number, number][] = [
    [-10 * flip, -16, -24 * flip],
    [10 * flip, -16, 24 * flip],
    [-15 * flip, -28, -32 * flip],
    [15 * flip, -26, 30 * flip],
    [-6 * flip, -36 - tipLift * 0.5, -18 * flip],
    [8 * flip, -36 - tipLift * 0.5, 18 * flip],
    [1 * flip, -44 - tipLift, 0],
  ];
  for (const [lx, ly, ang] of leafPairs) {
    drawLeaf(g, lx * s, ly * s, 16 * s, 10 * s, ang, 0x2f9970, 0x6fd9ae);
  }
  if (mature) {
    // Soft pale-lilac mint tips
    g.fillStyle(0xd8c6f2, 0.96);
    g.fillEllipse(2 * s * flip, (-50 - tipLift) * s, 6 * s, 9 * s);
    g.lineStyle(1.4, COLORS.PLUM_INK, 0.78);
    g.strokeEllipse(2 * s * flip, (-50 - tipLift) * s, 6 * s, 9 * s);
  }
}

function drawLimePlant(
  g: Phaser.GameObjects.Graphics,
  s: number,
  flip: number,
  mature: boolean,
  variant = 0,
): void {
  const crownLift = (variant % 3) * 2.5;
  // Compact woody kagzi lime sapling bush
  g.lineStyle(4 * s, 0x7a4f2d, 1);
  g.lineBetween(0, 1 * s, 0, (-34 - crownLift) * s);
  g.lineStyle(2.6 * s, 0x7a4f2d, 1);
  g.lineBetween(0, -22 * s, -15 * s * flip, -34 * s);
  g.lineBetween(0, -24 * s, 15 * s * flip, -36 * s);

  // Glossy dark citrus canopy leaves
  drawLeaf(g, -16 * s * flip, -36 * s, 18 * s, 10 * s, -22 * flip, 0x357c2d, 0x5ab049);
  drawLeaf(g, 16 * s * flip, -38 * s, 18 * s, 10 * s, 22 * flip, 0x357c2d, 0x5ab049);
  drawLeaf(g, -8 * s * flip, (-46 - crownLift * 0.5) * s, 17 * s, 9.5 * s, -35 * flip, 0x439137);
  drawLeaf(g, 9 * s * flip, (-47 - crownLift * 0.5) * s, 17 * s, 9.5 * s, 35 * flip, 0x439137);
  drawLeaf(g, 0, (-51 - crownLift) * s, 16 * s, 9 * s, 0, 0x4ea33e);

  if (mature) {
    // Bright kagzi lebu fruits hanging in the canopy
    const fruits: readonly [number, number][] = [
      [-11 * flip, -29],
      [11 * flip, -31],
      [0, -39 - crownLift * 0.6],
    ];
    for (const [fx, fy] of fruits) {
      g.fillStyle(0xa7d930, 1);
      g.fillEllipse(fx * s, fy * s, 11 * s, 12.5 * s);
      g.fillStyle(0xdcf77a, 0.85);
      g.fillCircle((fx - 2) * s, (fy - 2.5) * s, 2.5 * s);
      g.lineStyle(1.7, COLORS.PLUM_INK, 0.92);
      g.strokeEllipse(fx * s, fy * s, 11 * s, 12.5 * s);
    }
  }
}

function drawCucumberPlant(
  g: Phaser.GameObjects.Graphics,
  s: number,
  flip: number,
  mature: boolean,
  variant = 0,
): void {
  const vineShift = ((variant % 3) - 1) * 3;
  // Sprawling vine stem with curly tendril
  g.lineStyle(2.8 * s, 0x3d7d34, 1);
  g.lineBetween(-22 * s * flip, -4 * s, 20 * s * flip, (-12 + vineShift * 0.5) * s);
  g.lineBetween(-4 * s * flip, -8 * s, (4 + vineShift) * s * flip, -30 * s);

  // Broad palmate cucumber leaves
  const leaves: readonly [number, number, number][] = [
    [-16 * flip, -18, -20 * flip],
    [14 * flip, -20, 20 * flip],
    [vineShift * 0.4, -28, 4 * flip],
  ];
  for (const [lx, ly, ang] of leaves) {
    drawLeaf(g, lx * s, ly * s, 22 * s, 15 * s, ang, 0x418d3d, 0x6ec062);
  }

  // Cheerful yellow cucumber blossom
  g.fillStyle(0xf5c83d, 1);
  g.fillCircle(12 * s * flip, -29 * s, 4.5 * s);
  g.lineStyle(1.4, COLORS.PLUM_INK, 0.8);
  g.strokeCircle(12 * s * flip, -29 * s, 4.5 * s);

  if (mature) {
    // Plump ribbed green Deshi Shosha resting right on the loamy soil!
    g.fillStyle(0x3b8435, 1);
    g.fillRoundedRect((-17 + vineShift * 0.6) * s, -9 * s, 28 * s, 11 * s, 5.5 * s);
    g.fillStyle(0x82cf65, 0.72);
    g.fillRoundedRect((-13 + vineShift * 0.6) * s, -7 * s, 19 * s, 3.5 * s, 2 * s);
    g.lineStyle(1.8, COLORS.PLUM_INK, 0.92);
    g.strokeRoundedRect((-17 + vineShift * 0.6) * s, -9 * s, 28 * s, 11 * s, 5.5 * s);
  }
}

/**
 * Draws the physical Wooden Seed Stand resting along the left courtyard edge.
 */
export function drawCourtyardSeedStand(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  hovered: boolean,
): void {
  // Soft lawn shadow
  g.fillStyle(0x2e451e, 0.28);
  g.fillEllipse(x, y + 62, 116, 22);

  if (hovered) {
    g.lineStyle(4, 0xfff0b5, 0.7);
    g.strokeRoundedRect(x - 58, y - 62, 116, 124, 14);
  }

  // Wooden frame legs & back board
  g.fillStyle(0x9a5d32, 1);
  g.fillRoundedRect(x - 46, y - 34, 92, 92, 6);
  g.lineStyle(2.4, COLORS.PLUM_INK, 0.95);
  g.strokeRoundedRect(x - 46, y - 34, 92, 92, 6);

  // Two recessed wooden shelf cubbies
  g.fillStyle(0x6e3d1e, 0.9);
  g.fillRoundedRect(x - 39, y - 24, 78, 30, 4);
  g.fillRoundedRect(x - 39, y + 14, 78, 30, 4);

  // Colorful miniature seed packets lined up neatly on both shelves
  const packetColors = [0x67b854, 0x4ca142, 0xb8587b, 0x49ad84, 0xafd442, 0x62b25c];
  for (let i = 0; i < 6; i += 1) {
    const row = i < 3 ? 0 : 1;
    const col = i % 3;
    const px = x - 33 + col * 24;
    const py = row === 0 ? y - 21 : y + 17;
    g.fillStyle(0xf9eed5, 1);
    g.fillRoundedRect(px, py, 18, 24, 3);
    g.fillStyle(packetColors[i] ?? 0x67b854, 1);
    g.fillCircle(px + 9, py + 11, 5.2);
    g.lineStyle(1.4, COLORS.PLUM_INK, 0.88);
    g.strokeRoundedRect(px, py, 18, 24, 3);
  }

  // Front shelf lips
  g.fillStyle(0xd8a35c, 1);
  g.fillRoundedRect(x - 48, y + 4, 96, 8, 3);
  g.fillRoundedRect(x - 48, y + 42, 96, 8, 3);
  g.lineStyle(2, COLORS.PLUM_INK, 0.9);
  g.strokeRoundedRect(x - 48, y + 4, 96, 8, 3);
  g.strokeRoundedRect(x - 48, y + 42, 96, 8, 3);

  // Striped Bengali green-and-cream canvas awning on top
  const awningW = 112;
  const awningX = x - awningW / 2;
  const awningY = y - 58;
  const stripes = 5;
  const sw = awningW / stripes;
  for (let i = 0; i < stripes; i += 1) {
    g.fillStyle(i % 2 === 0 ? 0x3b7b4c : 0xfbf2db, 1);
    g.fillRoundedRect(awningX + i * sw, awningY, sw + 1, 26, {
      tl: i === 0 ? 8 : 0,
      tr: i === stripes - 1 ? 8 : 0,
      bl: 6,
      br: 6,
    });
  }
  g.lineStyle(2.4, COLORS.PLUM_INK, 0.95);
  g.strokeRoundedRect(awningX, awningY, awningW, 26, 7);
}

/**
 * Draws the physical Woven Bamboo Harvest Basket resting along the right courtyard edge,
 * visually filling with freshly harvested herbs & produce when free kitchen credits > 0.
 */
export function drawCourtyardHarvestBasket(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  credits: Readonly<Record<GardenCropId, number>>,
  hovered: boolean,
): void {
  // Ground shadow
  g.fillStyle(0x2e451e, 0.28);
  g.fillEllipse(x, y + 36, 108, 22);

  if (hovered) {
    g.lineStyle(4, 0xfff0b5, 0.72);
    g.strokeEllipse(x, y + 4, 114, 78);
  }

  // Basket handle arch
  g.lineStyle(6, 0xb87c3e, 1);
  g.beginPath();
  g.arc(x, y - 4, 42, degToRad(192), degToRad(348), false);
  g.strokePath();
  g.lineStyle(2, COLORS.PLUM_INK, 0.9);
  g.beginPath();
  g.arc(x, y - 4, 45, degToRad(192), degToRad(348), false);
  g.strokePath();

  // Basket interior dark shadow
  g.fillStyle(0x6b4322, 1);
  g.fillEllipse(x, y - 4, 86, 26);

  // Peeking harvested produce inside the basket (driven by real credits!)
  if ((credits.cilantro ?? 0) > 0) {
    g.fillStyle(0x55a846, 1);
    g.fillCircle(x - 22, y - 10, 12);
    g.fillCircle(x - 12, y - 15, 11);
    g.lineStyle(1.6, COLORS.PLUM_INK, 0.85);
    g.strokeCircle(x - 22, y - 10, 12);
    g.strokeCircle(x - 12, y - 15, 11);
  }
  if ((credits.onion ?? 0) > 0) {
    g.fillStyle(0xa8466a, 1);
    g.fillCircle(x + 18, y - 10, 11);
    g.fillStyle(0xd27094, 0.75);
    g.fillCircle(x + 15, y - 13, 4);
    g.lineStyle(1.6, COLORS.PLUM_INK, 0.88);
    g.strokeCircle(x + 18, y - 10, 11);
  }
  if ((credits.chili ?? 0) > 0) {
    drawChiliPod(g, x + 2, y - 18, 16, 36);
    drawChiliPod(g, x - 4, y - 16, 15, -24);
  }
  if ((credits.fresh_mint ?? 0) > 0) {
    drawLeaf(g, x - 2, y - 18, 18, 11, -12, 0x329f74, 0x6cd8ae);
  }
  if ((credits.lime ?? 0) > 0) {
    g.fillStyle(0xaddb34, 1);
    g.fillCircle(x + 26, y - 4, 8);
    g.lineStyle(1.5, COLORS.PLUM_INK, 0.85);
    g.strokeCircle(x + 26, y - 4, 8);
  }
  if ((credits.crisp_cucumber ?? 0) > 0) {
    g.fillStyle(0x418c3a, 1);
    g.fillRoundedRect(x - 28, y - 12, 24, 9, 4.5);
    g.lineStyle(1.5, COLORS.PLUM_INK, 0.85);
    g.strokeRoundedRect(x - 28, y - 12, 24, 9, 4.5);
  }

  // Woven cane basket body (trapezoid bowl)
  g.fillStyle(0xdca75e, 1);
  fillTrapezoid(g, x, y - 4, y + 34, 90, 68);

  // Woven cross-hatch bands
  g.lineStyle(1.6, 0x9b642c, 0.65);
  g.lineBetween(x - 41, y + 8, x + 41, y + 8);
  g.lineBetween(x - 37, y + 20, x + 37, y + 20);
  for (let i = -2; i <= 2; i += 1) {
    g.lineBetween(x + i * 14, y - 2, x + i * 11, y + 33);
  }

  // Rolled rim collar
  g.fillStyle(0xebbf7a, 1);
  g.fillRoundedRect(x - 48, y - 9, 96, 11, 5.5);
  g.lineStyle(2.3, COLORS.PLUM_INK, 0.95);
  strokeTrapezoid(g, x, y - 4, y + 34, 90, 68);
  g.strokeRoundedRect(x - 48, y - 9, 96, 11, 5.5);
}

/**
 * Draws a charming brass/copper watering can & small garden trowel prop
 * resting naturally near the courtyard veranda (atmosphere only — no chores!).
 */
export function drawCourtyardWateringCan(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
): void {
  // Ground shadow
  g.fillStyle(0x2e451e, 0.24);
  g.fillEllipse(x, y + 24, 62, 14);

  // Curved handle on right
  g.lineStyle(4.5, 0x3b7a62, 1);
  g.strokeCircle(x + 17, y + 3, 12);
  g.lineStyle(1.6, COLORS.PLUM_INK, 0.85);
  g.strokeCircle(x + 17, y + 3, 14);

  // Angled pouring spout on left
  g.lineStyle(6, 0x488f73, 1);
  g.lineBetween(x - 14, y + 12, x - 34, y - 10);
  g.lineStyle(1.8, COLORS.PLUM_INK, 0.9);
  g.lineBetween(x - 14, y + 15, x - 34, y - 7);
  g.lineBetween(x - 14, y + 9, x - 34, y - 13);

  // Brass rose nozzle
  g.fillStyle(0xe5b14c, 1);
  g.fillEllipse(x - 36, y - 12, 11, 15);
  g.lineStyle(1.8, COLORS.PLUM_INK, 0.9);
  g.strokeEllipse(x - 36, y - 12, 11, 15);

  // Enamel sage-green watering can body
  g.fillStyle(0x4c9678, 1);
  g.fillRoundedRect(x - 18, y - 10, 36, 32, 6);
  g.fillStyle(0x74bda0, 0.55);
  g.fillRoundedRect(x - 14, y - 6, 8, 22, 3);
  g.lineStyle(2.2, COLORS.PLUM_INK, 0.92);
  g.strokeRoundedRect(x - 18, y - 10, 36, 32, 6);

  // Brass top rim
  g.fillStyle(0xe5b14c, 1);
  g.fillRoundedRect(x - 16, y - 14, 32, 6, 3);
  g.lineStyle(1.8, COLORS.PLUM_INK, 0.9);
  g.strokeRoundedRect(x - 16, y - 14, 32, 6, 3);
}

/**
 * Draws a charming kraft-paper illustrated seed packet emblem used in the
 * compact Seed Stand & Empty-Bed Planting Strip.
 */
export function drawIllustratedSeedPacket(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  cropId: GardenCropId,
  unlocked: boolean,
  scale = 1,
): void {
  const w = 44 * scale;
  const h = 54 * scale;

  // Kraft paper packet body
  g.fillStyle(unlocked ? 0xfbf0d7 : 0xe4ddd0, 1);
  g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 6 * scale);

  // Colored top crimp band
  const bandColor: Record<GardenCropId, number> = {
    cilantro: 0x4f9a43,
    chili: 0x3b8634,
    onion: 0xa44d6c,
    fresh_mint: 0x349b72,
    lime: 0x8dbd2e,
    crisp_cucumber: 0x469242,
  };
  g.fillStyle(unlocked ? bandColor[cropId] : 0xa9a194, 1);
  g.fillRoundedRect(x - w / 2, y - h / 2, w, 12 * scale, {
    tl: 6 * scale,
    tr: 6 * scale,
    bl: 0,
    br: 0,
  });

  // Circular botanical vignette window
  g.fillStyle(unlocked ? 0xfffdf6 : 0xede8de, 1);
  g.fillCircle(x, y + 6 * scale, 14 * scale);

  if (unlocked) {
    // Draw a crisp miniature botanical emblem inside the circle
    const emG = g;
    switch (cropId) {
      case 'cilantro':
        emG.fillStyle(0x4f9a43, 1);
        emG.fillCircle(x - 4 * scale, y + 8 * scale, 5 * scale);
        emG.fillCircle(x + 4 * scale, y + 8 * scale, 5 * scale);
        emG.fillStyle(0x7bc660, 1);
        emG.fillCircle(x, y + 2 * scale, 5.5 * scale);
        break;
      case 'chili':
        drawChiliPod(emG, x, y - 3 * scale, 16 * scale, 22);
        break;
      case 'onion':
        emG.fillStyle(0xa74569, 1);
        emG.fillCircle(x, y + 9 * scale, 7 * scale);
        emG.lineStyle(2.5 * scale, 0x5ba345, 1);
        emG.lineBetween(x, y + 3 * scale, x - 3 * scale, y - 6 * scale);
        emG.lineBetween(x, y + 3 * scale, x + 3 * scale, y - 5 * scale);
        break;
      case 'fresh_mint':
        drawLeaf(emG, x - 4 * scale, y + 6 * scale, 12 * scale, 7 * scale, -28, 0x329a70);
        drawLeaf(emG, x + 4 * scale, y + 6 * scale, 12 * scale, 7 * scale, 28, 0x5ec79c);
        break;
      case 'lime':
        emG.fillStyle(0xa4d630, 1);
        emG.fillEllipse(x, y + 7 * scale, 13 * scale, 15 * scale);
        emG.fillStyle(0xdff882, 0.8);
        emG.fillCircle(x - 2 * scale, y + 4 * scale, 3 * scale);
        break;
      case 'crisp_cucumber':
        emG.fillStyle(0x418c3a, 1);
        emG.fillRoundedRect(x - 9 * scale, y + 2 * scale, 18 * scale, 8 * scale, 4 * scale);
        emG.fillStyle(0x86cf6a, 0.8);
        emG.fillRoundedRect(x - 6 * scale, y + 3.5 * scale, 12 * scale, 2.5 * scale, 1.5 * scale);
        break;
    }
  } else {
    // Small soft padlock icon for shop-locked crops
    g.lineStyle(2 * scale, 0x877e73, 1);
    g.strokeCircle(x, y + 2 * scale, 4.5 * scale);
    g.fillStyle(0x9a9085, 1);
    g.fillRoundedRect(x - 6 * scale, y + 4 * scale, 12 * scale, 10 * scale, 2.5 * scale);
  }

  // Packet outline
  g.lineStyle(2, COLORS.PLUM_INK, unlocked ? 0.92 : 0.55);
  g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 6 * scale);
}

/**
 * Draws a flying produce token used during the tactile harvest-to-basket animation.
 */
export function drawHarvestProduceIcon(
  g: Phaser.GameObjects.Graphics,
  cropId: GardenCropId,
): void {
  switch (cropId) {
    case 'cilantro':
      g.fillStyle(0x4f9a43, 1);
      g.fillCircle(-6, 2, 7);
      g.fillCircle(6, 2, 7);
      g.fillStyle(0x7bc660, 1);
      g.fillCircle(0, -4, 8);
      g.lineStyle(1.8, COLORS.PLUM_INK, 0.9);
      g.strokeCircle(0, -4, 8);
      break;
    case 'chili':
      drawChiliPod(g, 0, -9, 18, 20);
      break;
    case 'onion':
      g.fillStyle(0xa74569, 1);
      g.fillCircle(0, 2, 9);
      g.lineStyle(2.4, 0x5ba345, 1);
      g.lineBetween(0, -6, -3, -13);
      g.lineBetween(0, -6, 3, -12);
      g.lineStyle(1.8, COLORS.PLUM_INK, 0.9);
      g.strokeCircle(0, 2, 9);
      break;
    case 'fresh_mint':
      drawLeaf(g, -5, 0, 14, 9, -25, 0x329a70, 0x6dd7ac);
      drawLeaf(g, 5, 0, 14, 9, 25, 0x329a70, 0x6dd7ac);
      break;
    case 'lime':
      g.fillStyle(0xa7d930, 1);
      g.fillEllipse(0, 0, 15, 17);
      g.lineStyle(1.8, COLORS.PLUM_INK, 0.9);
      g.strokeEllipse(0, 0, 15, 17);
      break;
    case 'crisp_cucumber':
      g.fillStyle(0x3f8a38, 1);
      g.fillRoundedRect(-11, -5, 22, 10, 5);
      g.lineStyle(1.8, COLORS.PLUM_INK, 0.9);
      g.strokeRoundedRect(-11, -5, 22, 10, 5);
      break;
  }
}
