import {
  CANONICAL_PORTRAIT_ANCHORS,
  CANONICAL_PORTRAIT_HEIGHT,
  CANONICAL_PORTRAIT_WIDTH,
  PORTRAIT_INK_HEX,
  type AgePresentationId,
  type AnatomicalBrowId,
  type CheekStructureId,
  type DistinguishingMarkId,
  type EarStyleId,
  type EyeScaleId,
  type EyeShapeId,
  type EyeSpacingId,
  type FaceAsymmetryPresetId,
  type FacialBlueprint,
  type HairColorId,
  type ModularExpressionId,
  type MouthDesignId,
  type NoseDesignId,
  type PaletteColorTriplet,
  type SkinToneId,
} from './characterArtTypes';
import { getFaceFoundation, type FaceFoundationGeometry } from './faceFoundations';
import { HAIR_COLOR_PALETTES, SKIN_TONE_PALETTES } from './componentCatalog';

/**
 * Shared vector primitive representation that renders 100% identically via:
 * 1) SVG serialization (offline @resvg/resvg-js QA sheets & asset previews)
 * 2) Direct Canvas2D Path2D drawing (live Phaser runtime ModularPortraitRenderer)
 */
export type FaceVectorPrimitive =
  | {
      readonly kind: 'path';
      readonly d: string;
      readonly fill?: string;
      readonly fillOpacity?: number;
      readonly stroke?: string;
      readonly strokeWidth?: number;
      readonly strokeOpacity?: number;
      readonly lineCap?: 'round' | 'butt' | 'square';
      readonly lineJoin?: 'round' | 'miter' | 'bevel';
    }
  | {
      readonly kind: 'ellipse';
      readonly cx: number;
      readonly cy: number;
      readonly rx: number;
      readonly ry: number;
      readonly rotDeg?: number;
      readonly fill?: string;
      readonly fillOpacity?: number;
      readonly stroke?: string;
      readonly strokeWidth?: number;
      readonly strokeOpacity?: number;
    };

export interface FaceAnatomyRenderResult {
  readonly primitives: readonly FaceVectorPrimitive[];
  readonly eyeY: number;
  readonly eyeYOffset: number;
  readonly chinY: number;
  readonly chinYOffset: number;
  readonly mouthY: number;
  readonly hairScaleX: number;
}

// ============================================================================
// COLOR HARMONY HELPERS (Original-12 storybook palette alignment)
// ============================================================================

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseHexRgb(a);
  const [br, bg, bb] = parseHexRgb(b);
  return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

interface DerivedFaceColors {
  readonly skin: PaletteColorTriplet;
  readonly hair: PaletteColorTriplet;
  readonly ink: string;
  readonly eyeInk: string;
  readonly noseInk: string;
  readonly noseRosy: string;
  readonly lipFill: string;
  readonly lipShade: string;
  readonly lipHighlight: string;
  readonly blush: string;
  readonly deepShadow: string;
  readonly creaseInk: string;
  readonly sclera: string;
  readonly iris: string;
  readonly mouthInterior: string;
  readonly teeth: string;
  readonly freckle: string;
}

function deriveFaceColors(
  skinTone: SkinToneId,
  hairColor: HairColorId,
): DerivedFaceColors {
  const skin = SKIN_TONE_PALETTES[skinTone] ?? SKIN_TONE_PALETTES.warm_tan;
  const hair = HAIR_COLOR_PALETTES[hairColor] ?? HAIR_COLOR_PALETTES.espresso_dark;
  const ink = PORTRAIT_INK_HEX;
  const eyeInk = '#3A2026';
  const noseInk = mixHex(skin.shadow, ink, 0.68);
  const noseRosy = mixHex(skin.shadow, '#DC796E', 0.36);
  const lipFill = mixHex(skin.base, '#C76861', 0.44);
  const lipShade = mixHex(lipFill, ink, 0.30);
  const lipHighlight = mixHex(lipFill, '#FFF6ED', 0.36);
  const blush = mixHex(skin.base, '#E37A6E', 0.32);
  const deepShadow = mixHex(skin.shadow, ink, 0.24);
  const creaseInk = mixHex(skin.shadow, ink, 0.50);
  const sclera = '#FFF7EC';
  const iris = mixHex(hair.base, '#3B2026', 0.72);
  const mouthInterior = '#7C393E';
  const teeth = '#FFFBF2';
  const freckle = mixHex(skin.shadow, '#7D4A36', 0.52);

  return {
    skin,
    hair,
    ink,
    eyeInk,
    noseInk,
    noseRosy,
    lipFill,
    lipShade,
    lipHighlight,
    blush,
    deepShadow,
    creaseInk,
    sclera,
    iris,
    mouthInterior,
    teeth,
    freckle,
  };
}

interface AsymmetryOffsets {
  readonly leftBrowDy: number;
  readonly rightBrowDy: number;
  readonly leftEyeDy: number;
  readonly rightEyeDy: number;
  readonly mouthAsym: number;
  readonly hairlineBiasX: number;
}

function resolveAsymmetry(preset?: FaceAsymmetryPresetId): AsymmetryOffsets {
  switch (preset) {
    case 'left_brow_poise':
      return { leftBrowDy: -2.4, rightBrowDy: 0.7, leftEyeDy: -0.4, rightEyeDy: 0.3, mouthAsym: -0.9, hairlineBiasX: -9 };
    case 'right_brow_curious':
      return { leftBrowDy: 0.7, rightBrowDy: -2.6, leftEyeDy: 0.3, rightEyeDy: -0.4, mouthAsym: 1.0, hairlineBiasX: 9 };
    case 'warm_left_smirk':
      return { leftBrowDy: -1.1, rightBrowDy: 0.5, leftEyeDy: -0.2, rightEyeDy: 0.2, mouthAsym: -2.3, hairlineBiasX: -7 };
    case 'warm_right_smirk':
      return { leftBrowDy: 0.5, rightBrowDy: -1.1, leftEyeDy: 0.2, rightEyeDy: -0.2, mouthAsym: 2.3, hairlineBiasX: 7 };
    case 'gentle_head_tilt_feel':
      return { leftBrowDy: -1.3, rightBrowDy: 1.1, leftEyeDy: -0.8, rightEyeDy: 0.8, mouthAsym: 1.4, hairlineBiasX: -11 };
    case 'balanced_organic':
    default:
      return { leftBrowDy: -0.5, rightBrowDy: 0.4, leftEyeDy: 0, rightEyeDy: 0, mouthAsym: 0.5, hairlineBiasX: -4 };
  }
}

const f = (n: number): string => (Math.round(n * 10) / 10).toString();

// ============================================================================
// 1. EARS (5 distinct organic silhouettes with warm storybook inner ear curve)
// ============================================================================

function appendEars(
  out: FaceVectorPrimitive[],
  geom: FaceFoundationGeometry,
  earStyle: EarStyleId,
  colors: DerivedFaceColors,
): void {
  const cx = CANONICAL_PORTRAIT_ANCHORS.centerX;
  const earY = CANONICAL_PORTRAIT_ANCHORS.earY + geom.eyeYOffset * 0.55 + 2;
  const baseHalfW = geom.templeHalfW * 0.52 + geom.cheekHalfW * 0.48 - 2.5;

  let rx = 14.0;
  let ry = 19.5;
  let offsetX = 0;
  let tilt = 4;
  let lobeDrop = 0;

  switch (earStyle) {
    case 'small_tucked':
      rx = 11.2;
      ry = 16.0;
      offsetX = -2;
      tilt = 2;
      break;
    case 'rounded_prominent':
      rx = 16.8;
      ry = 20.8;
      offsetX = 3.2;
      tilt = 7;
      break;
    case 'long_lobed':
      rx = 13.5;
      ry = 23.8;
      offsetX = 0.8;
      tilt = 3;
      lobeDrop = 3.5;
      break;
    case 'angled_neat':
      rx = 12.6;
      ry = 18.8;
      offsetX = 0.8;
      tilt = 11;
      break;
    case 'classic_medium':
    default:
      break;
  }

  for (const side of [-1, 1] as const) {
    const ex = cx + side * (baseHalfW + offsetX);
    const ey = earY + lobeDrop * 0.35;
    out.push({
      kind: 'ellipse',
      cx: ex,
      cy: ey,
      rx,
      ry,
      rotDeg: side * -tilt,
      fill: colors.skin.base,
      stroke: colors.ink,
      strokeWidth: 4.8,
    });
    // Warm recessed inner ear plane
    out.push({
      kind: 'ellipse',
      cx: ex - side * (rx * 0.08),
      cy: ey + 1,
      rx: rx * 0.56,
      ry: ry * 0.58,
      rotDeg: side * -tilt,
      fill: colors.skin.shadow,
      fillOpacity: 0.72,
    });
    // Warm inner helix stroke
    const ix1 = ex - side * (rx * 0.22);
    const ix2 = ex + side * (rx * 0.30);
    const ix3 = ex - side * (rx * 0.10);
    out.push({
      kind: 'path',
      d: `M${f(ix1)},${f(ey - ry * 0.38)} C${f(ix2)},${f(ey - ry * 0.22)} ${f(ix2)},${f(ey + ry * 0.24)} ${f(ix3)},${f(ey + ry * 0.38)}`,
      fill: 'none',
      stroke: colors.noseInk,
      strokeWidth: 2.5,
      strokeOpacity: 0.74,
      lineCap: 'round',
    });
  }
}

// ============================================================================
// 2. HEAD SILHOUETTE, CHIN-NECK INTEGRATION, CHEEKS & MARKS
// ============================================================================

function buildHeadOutlinePath(geom: FaceFoundationGeometry): string {
  const cx = CANONICAL_PORTRAIT_ANCHORS.centerX;
  const topY = geom.crownY;
  const foreW = geom.foreheadHalfW;
  const tempW = geom.templeHalfW;
  const cheekW = geom.cheekHalfW;
  const cheekY = geom.cheekY;
  const jawW = geom.jawHalfW;
  const jawY = geom.jawY;
  const chinW = geom.chinHalfW;
  const chinY = geom.chinY;
  const sharp = geom.jawCornerSharpness;
  const flat = geom.chinFlatness;

  const smoothForeW = Math.max(foreW, cheekW - 10);
  const smoothTempW = Math.max(tempW, cheekW - 6);
  const foreY = topY + 26;
  const tempY = topY + 74;
  const jawCtrlY = cheekY + (jawY - cheekY) * (0.50 + sharp * 0.28);
  const chinCtrlX = chinW + (jawW - chinW) * (0.40 - sharp * 0.12);
  const chinCtrlY = jawY + (chinY - jawY) * (0.68 + flat * 0.20);
  const chinBottomCtrlX = chinW * (0.58 + flat * 0.32);

  return [
    `M${f(cx)},${f(topY)}`,
    `C${f(cx + smoothForeW * 0.72)},${f(topY)} ${f(cx + smoothForeW)},${f(foreY)} ${f(cx + smoothTempW)},${f(tempY)}`,
    `C${f(cx + smoothTempW + (cheekW - smoothTempW) * 0.58)},${f((tempY + cheekY) * 0.52)} ${f(cx + cheekW)},${f(cheekY - 16)} ${f(cx + cheekW)},${f(cheekY)}`,
    `C${f(cx + cheekW)},${f(jawCtrlY)} ${f(cx + jawW + (cheekW - jawW) * (0.28 - sharp * 0.16))},${f(jawY - 12 * (1 - sharp * 0.42))} ${f(cx + jawW)},${f(jawY)}`,
    `C${f(cx + chinCtrlX)},${f(chinCtrlY)} ${f(cx + chinW)},${f(chinY - 4 * (1 - flat))} ${f(cx + chinBottomCtrlX)},${f(chinY)}`,
    `Q${f(cx)},${f(chinY + (1 - flat) * 3.8)} ${f(cx - chinBottomCtrlX)},${f(chinY)}`,
    `C${f(cx - chinW)},${f(chinY - 4 * (1 - flat))} ${f(cx - chinCtrlX)},${f(chinCtrlY)} ${f(cx - jawW)},${f(jawY)}`,
    `C${f(cx - jawW - (cheekW - jawW) * (0.28 - sharp * 0.16))},${f(jawY - 12 * (1 - sharp * 0.42))} ${f(cx - cheekW)},${f(jawCtrlY)} ${f(cx - cheekW)},${f(cheekY)}`,
    `C${f(cx - cheekW)},${f(cheekY - 16)} ${f(cx - smoothTempW - (cheekW - smoothTempW) * 0.58)},${f((tempY + cheekY) * 0.52)} ${f(cx - smoothTempW)},${f(tempY)}`,
    `C${f(cx - smoothForeW)},${f(foreY)} ${f(cx - smoothForeW * 0.72)},${f(topY)} ${f(cx)},${f(topY)}`,
    'Z',
  ].join(' ');
}

function appendHeadAndCheeks(
  out: FaceVectorPrimitive[],
  geom: FaceFoundationGeometry,
  cheek: CheekStructureId,
  age: AgePresentationId,
  mark: DistinguishingMarkId,
  expression: ModularExpressionId,
  asym: AsymmetryOffsets,
  colors: DerivedFaceColors,
): void {
  const cx = CANONICAL_PORTRAIT_ANCHORS.centerX;
  const outlineD = buildHeadOutlinePath(geom);

  // Soft cast shadow grounding the chin onto the neck (matches original 12 busts)
  out.push({
    kind: 'ellipse',
    cx,
    cy: geom.chinY + 7,
    rx: Math.min(34, geom.chinHalfW * 0.88 + 6),
    ry: 10.5,
    fill: colors.deepShadow,
    fillOpacity: 0.42,
  });

  // Base face fill + warm dark plum-brown outline matching original 12 line weight
  out.push({
    kind: 'path',
    d: outlineD,
    fill: colors.skin.base,
    stroke: colors.ink,
    strokeWidth: 4.9,
    lineJoin: 'round',
  });

  // Soft painterly forehead hairline shadow band (integrates head with hair_front)
  const hairShadeY = geom.crownY + 34;
  const fhw = geom.foreheadHalfW * 0.84;
  out.push({
    kind: 'path',
    d: `M${f(cx - fhw)},${f(hairShadeY + 2)} Q${f(cx + asym.hairlineBiasX)},${f(hairShadeY - 14)} ${f(cx + fhw)},${f(hairShadeY + 2)} Q${f(cx + asym.hairlineBiasX)},${f(hairShadeY + 12)} ${f(cx - fhw)},${f(hairShadeY + 2)} Z`,
    fill: colors.skin.shadow,
    fillOpacity: 0.28,
  });

  // Soft warm center-forehead & cheekbone bounce light
  out.push({
    kind: 'ellipse',
    cx: cx - asym.hairlineBiasX * 0.3,
    cy: geom.crownY + 52,
    rx: geom.foreheadHalfW * 0.36,
    ry: 12,
    fill: colors.skin.highlight,
    fillOpacity: 0.36,
  });

  // Soft lower-chin / jawline warm plane shadow (subtle volume, never double-chin)
  const chinShadeY = geom.chinY - 10;
  out.push({
    kind: 'path',
    d: `M${f(cx - geom.jawHalfW * 0.64)},${f(geom.jawY + 5)} Q${f(cx)},${f(geom.chinY + 1)} ${f(cx + geom.jawHalfW * 0.64)},${f(geom.jawY + 5)} Q${f(cx)},${f(chinShadeY)} ${f(cx - geom.jawHalfW * 0.64)},${f(geom.jawY + 5)} Z`,
    fill: colors.skin.shadow,
    fillOpacity: 0.22,
  });

  // Editorial warm cheek blush & subtle structural highlight (eliminating harsh brown contour stripes)
  const blushBoost =
    expression === 'happy' || expression === 'excited' ? 0.14 : 0;
  const cheekXOff = geom.cheekHalfW * 0.61;
  const cheekPosY = geom.cheekY + 4;

  for (const side of [-1, 1] as const) {
    const chx = cx + side * cheekXOff;
    if (cheek === 'high_sculpted') {
      out.push({
        kind: 'ellipse',
        cx: chx,
        cy: cheekPosY + 1,
        rx: 15.5,
        ry: 8.8,
        rotDeg: side * -12,
        fill: colors.blush,
        fillOpacity: 0.26 + blushBoost,
      });
      out.push({
        kind: 'ellipse',
        cx: chx + side * 2,
        cy: cheekPosY - 7,
        rx: 12.5,
        ry: 4.8,
        rotDeg: side * -14,
        fill: colors.skin.highlight,
        fillOpacity: 0.36,
      });
    } else if (cheek === 'full_apple') {
      out.push({
        kind: 'ellipse',
        cx: chx,
        cy: cheekPosY,
        rx: 18.5,
        ry: 11.8,
        fill: colors.blush,
        fillOpacity: 0.34 + blushBoost,
      });
      out.push({
        kind: 'ellipse',
        cx: chx - side * 2,
        cy: cheekPosY - 4,
        rx: 8.5,
        ry: 4.5,
        fill: colors.skin.highlight,
        fillOpacity: 0.30,
      });
    } else if (cheek === 'broad_warm') {
      out.push({
        kind: 'ellipse',
        cx: chx,
        cy: cheekPosY + 2,
        rx: 17.5,
        ry: 9.8,
        fill: colors.blush,
        fillOpacity: 0.28 + blushBoost,
      });
    } else if (cheek === 'hollow_mature') {
      out.push({
        kind: 'ellipse',
        cx: chx,
        cy: cheekPosY,
        rx: 14.5,
        ry: 8.2,
        fill: colors.blush,
        fillOpacity: 0.20 + blushBoost,
      });
      out.push({
        kind: 'path',
        d: `M${f(chx + side * 11)},${f(cheekPosY + 5)} Q${f(chx - side * 1)},${f(cheekPosY + 14)} ${f(chx - side * 7)},${f(cheekPosY + 23)}`,
        fill: 'none',
        stroke: colors.skin.shadow,
        strokeWidth: 3.0,
        strokeOpacity: 0.52,
        lineCap: 'round',
      });
    } else if (cheek === 'lean_flat') {
      out.push({
        kind: 'ellipse',
        cx: chx,
        cy: cheekPosY + 1,
        rx: 13.5,
        ry: 7.4,
        fill: colors.blush,
        fillOpacity: 0.19 + blushBoost,
      });
    } else {
      out.push({
        kind: 'ellipse',
        cx: chx,
        cy: cheekPosY + 1,
        rx: 16.0,
        ry: 9.2,
        fill: colors.blush,
        fillOpacity: 0.28 + blushBoost,
      });
    }
  }

  // Natural age presentation cues (matching Eleanor / Amara warmth)
  const mouthY = CANONICAL_PORTRAIT_ANCHORS.mouthY + geom.mouthYOffset;
  if (age === 'mature' || age === 'older_adult') {
    const foldOpacity = age === 'older_adult' ? 0.50 : 0.30;
    const foldW = age === 'older_adult' ? 2.4 : 1.9;
    for (const side of [-1, 1] as const) {
      out.push({
        kind: 'path',
        d: `M${f(cx + side * 25)},${f(mouthY - 21)} Q${f(cx + side * 34)},${f(mouthY - 4)} ${f(cx + side * 29)},${f(mouthY + 10)}`,
        fill: 'none',
        stroke: colors.creaseInk,
        strokeWidth: foldW,
        strokeOpacity: foldOpacity,
        lineCap: 'round',
      });
    }
  }
  if (age === 'older_adult') {
    const fhY = geom.crownY + 52;
    out.push({
      kind: 'path',
      d: `M${f(cx - 24)},${f(fhY)} Q${f(cx)},${f(fhY - 2.8)} ${f(cx + 24)},${f(fhY)}`,
      fill: 'none',
      stroke: colors.creaseInk,
      strokeWidth: 2.0,
      strokeOpacity: 0.36,
      lineCap: 'round',
    });
    out.push({
      kind: 'path',
      d: `M${f(cx - 16)},${f(fhY + 8.5)} Q${f(cx)},${f(fhY + 6.5)} ${f(cx + 16)},${f(fhY + 8.5)}`,
      fill: 'none',
      stroke: colors.creaseInk,
      strokeWidth: 1.8,
      strokeOpacity: 0.28,
      lineCap: 'round',
    });
  }

  // Organic distinguishing marks (freckles like Clara/Hannah, moles, dimples, chin cleft)
  const eyeY = CANONICAL_PORTRAIT_ANCHORS.eyeY + geom.eyeYOffset;
  if (mark === 'freckles_bridge' || mark === 'freckles_full') {
    const spots: Array<[number, number, number]> = [
      [cx - 33, eyeY + 22, 1.9],
      [cx - 25, eyeY + 26, 1.7],
      [cx - 18, eyeY + 21, 1.5],
      [cx + 18, eyeY + 21, 1.5],
      [cx + 25, eyeY + 26, 1.7],
      [cx + 33, eyeY + 22, 1.9],
      [cx - 6, eyeY + 19, 1.4],
      [cx + 6, eyeY + 19, 1.4],
    ];
    if (mark === 'freckles_full') {
      spots.push(
        [cx - 42, eyeY + 26, 1.7],
        [cx - 36, eyeY + 31, 1.5],
        [cx + 42, eyeY + 26, 1.7],
        [cx + 36, eyeY + 31, 1.5],
        [cx, eyeY + 22, 1.5],
      );
    }
    for (const [sx, sy, r] of spots) {
      out.push({
        kind: 'ellipse',
        cx: sx,
        cy: sy,
        rx: r,
        ry: r,
        fill: colors.freckle,
        fillOpacity: 0.72,
      });
    }
  } else if (mark === 'mole_cheek_l') {
    out.push({
      kind: 'ellipse',
      cx: cx - 34,
      cy: eyeY + 29,
      rx: 2.3,
      ry: 2.3,
      fill: colors.ink,
      fillOpacity: 0.84,
    });
  } else if (mark === 'mole_cheek_r') {
    out.push({
      kind: 'ellipse',
      cx: cx + 35,
      cy: eyeY + 27,
      rx: 2.3,
      ry: 2.3,
      fill: colors.ink,
      fillOpacity: 0.84,
    });
  } else if (mark === 'mole_lip') {
    out.push({
      kind: 'ellipse',
      cx: cx + 22,
      cy: mouthY - 8,
      rx: 2.2,
      ry: 2.2,
      fill: colors.ink,
      fillOpacity: 0.86,
    });
  } else if (mark === 'dimples') {
    for (const side of [-1, 1] as const) {
      out.push({
        kind: 'path',
        d: `M${f(cx + side * 32)},${f(mouthY - 2)} Q${f(cx + side * 35)},${f(mouthY + 3)} ${f(cx + side * 31)},${f(mouthY + 8)}`,
        fill: 'none',
        stroke: colors.creaseInk,
        strokeWidth: 2.0,
        strokeOpacity: 0.56,
        lineCap: 'round',
      });
    }
  } else if (mark === 'chin_cleft') {
    out.push({
      kind: 'path',
      d: `M${f(cx)},${f(geom.chinY - 12)} L${f(cx)},${f(geom.chinY - 5)}`,
      fill: 'none',
      stroke: colors.creaseInk,
      strokeWidth: 2.4,
      strokeOpacity: 0.58,
      lineCap: 'round',
    });
  }
}

// ============================================================================
// 3. NOSES (12 WARM SCULPTED 3D STORYBOOK CONSTRUCTIONS WITH REAL PRESENCE)
// ============================================================================

function appendNose(
  out: FaceVectorPrimitive[],
  geom: FaceFoundationGeometry,
  noseDesign: NoseDesignId,
  colors: DerivedFaceColors,
): void {
  const cx = CANONICAL_PORTRAIT_ANCHORS.centerX;
  const eyeY = CANONICAL_PORTRAIT_ANCHORS.eyeY + geom.eyeYOffset;
  const len = 26.5 * geom.noseLengthScale;
  const wid = 11.4 * geom.noseWidthScale;
  const topY = eyeY + 1;
  const tipY = Math.min(CANONICAL_PORTRAIT_ANCHORS.mouthY + geom.mouthYOffset - 14, topY + len);
  const nInk = colors.noseInk;
  const sh = colors.skin.shadow;
  const hi = colors.skin.highlight;

  switch (noseDesign) {
    case 'button_petite': {
      const y = tipY - 2;
      // Soft bridge warmth + cozy rosy rounded tip
      out.push({
        kind: 'path',
        d: `M${f(cx + 1)},${f(topY + 6)} Q${f(cx + 5)},${f(y - 6)} ${f(cx + wid * 0.72)},${f(y)} Q${f(cx)},${f(y + 6.5)} ${f(cx - wid * 0.72)},${f(y)} Q${f(cx - 2)},${f(y - 5)} ${f(cx + 1)},${f(topY + 6)} Z`,
        fill: colors.noseRosy,
        fillOpacity: 0.44,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - 1.2)},${f(topY + 9)} Q${f(cx - 3.6)},${f(y - 4)} ${f(cx - wid * 0.62)},${f(y)} Q${f(cx)},${f(y + 6.2)} ${f(cx + wid * 0.68)},${f(y - 0.8)}`,
        fill: 'none',
        stroke: nInk,
        strokeWidth: 2.9,
        lineCap: 'round',
      });
      out.push({
        kind: 'ellipse',
        cx: cx - 1,
        cy: y - 3.6,
        rx: 3.4,
        ry: 2.2,
        fill: hi,
        fillOpacity: 0.70,
      });
      break;
    }

    case 'straight_slender': {
      // Soft painterly right-side bridge shadow + crisp slender line (Julian/Priya poise)
      out.push({
        kind: 'path',
        d: `M${f(cx + 1.5)},${f(topY + 1)} L${f(cx + wid * 0.56)},${f(tipY - 1)} Q${f(cx)},${f(tipY + 5.2)} ${f(cx - wid * 0.42)},${f(tipY - 1)} Z`,
        fill: sh,
        fillOpacity: 0.55,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - 1.5)},${f(topY)} L${f(cx - wid * 0.44)},${f(tipY - 2.5)} Q${f(cx)},${f(tipY + 4.2)} ${f(cx + wid * 0.54)},${f(tipY - 1.2)}`,
        fill: 'none',
        stroke: nInk,
        strokeWidth: 3.0,
        lineCap: 'round',
        lineJoin: 'round',
      });
      out.push({
        kind: 'ellipse',
        cx: cx - 1.2,
        cy: tipY - 5,
        rx: 2.4,
        ry: 3.8,
        fill: hi,
        fillOpacity: 0.45,
      });
      break;
    }

    case 'broad_soft': {
      // Warm broad sculpted nose (Amara-inspired fullness & grace)
      const w = wid * 1.24;
      out.push({
        kind: 'path',
        d: `M${f(cx - w * 0.44)},${f(topY + 3)} Q${f(cx - w * 0.65)},${f(tipY - 4)} ${f(cx - w * 0.96)},${f(tipY - 1)} Q${f(cx)},${f(tipY + 7.5)} ${f(cx + w * 0.96)},${f(tipY - 1)} Q${f(cx + w * 0.65)},${f(tipY - 4)} ${f(cx + w * 0.44)},${f(topY + 3)} Z`,
        fill: sh,
        fillOpacity: 0.54,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - w * 0.96)},${f(tipY - 2.5)} C${f(cx - w * 1.04)},${f(tipY + 3.2)} ${f(cx - w * 0.44)},${f(tipY + 5.2)} ${f(cx)},${f(tipY + 3.8)} C${f(cx + w * 0.44)},${f(tipY + 5.2)} ${f(cx + w * 1.04)},${f(tipY + 3.2)} ${f(cx + w * 0.96)},${f(tipY - 2.5)}`,
        fill: 'none',
        stroke: nInk,
        strokeWidth: 3.0,
        lineCap: 'round',
      });
      out.push({
        kind: 'ellipse',
        cx,
        cy: tipY - 5,
        rx: w * 0.34,
        ry: 2.8,
        fill: hi,
        fillOpacity: 0.55,
      });
      break;
    }

    case 'aquiline_sculpted': {
      // Distinguished gentle curved bridge with warm 3D side shading
      out.push({
        kind: 'path',
        d: `M${f(cx + 1)},${f(topY)} C${f(cx + 7)},${f(topY + len * 0.38)} ${f(cx + wid * 0.72)},${f(tipY - 4)} ${f(cx + wid * 0.68)},${f(tipY - 0.5)} Q${f(cx)},${f(tipY + 5.8)} ${f(cx - wid * 0.42)},${f(tipY)} Z`,
        fill: sh,
        fillOpacity: 0.56,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - 2)},${f(topY - 1)} C${f(cx - 5.5)},${f(topY + len * 0.36)} ${f(cx - wid * 0.68)},${f(tipY - 4.5)} ${f(cx - wid * 0.25)},${f(tipY + 2.4)} Q${f(cx + wid * 0.2)},${f(tipY + 4.8)} ${f(cx + wid * 0.70)},${f(tipY - 1.5)}`,
        fill: 'none',
        stroke: nInk,
        strokeWidth: 3.1,
        lineCap: 'round',
        lineJoin: 'round',
      });
      break;
    }

    case 'rounded_bulb': {
      // Cozy plush rounded nose with warm rosy glow (Liam-inspired!)
      const w = wid * 1.12;
      out.push({
        kind: 'path',
        d: `M${f(cx + 1.5)},${f(topY + 2)} Q${f(cx + w * 0.55)},${f(tipY - 10)} ${f(cx + w * 0.85)},${f(tipY - 2)} Q${f(cx)},${f(tipY + 7.5)} ${f(cx - w * 0.75)},${f(tipY - 2)} Q${f(cx - 3)},${f(tipY - 10)} ${f(cx + 1.5)},${f(topY + 2)} Z`,
        fill: colors.noseRosy,
        fillOpacity: 0.48,
      });
      out.push({
        kind: 'ellipse',
        cx,
        cy: tipY - 2.5,
        rx: w * 0.84,
        ry: 7.4,
        fill: sh,
        fillOpacity: 0.48,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - w * 0.82)},${f(tipY - 3)} C${f(cx - w * 0.94)},${f(tipY + 5.2)} ${f(cx + w * 0.94)},${f(tipY + 5.2)} ${f(cx + w * 0.82)},${f(tipY - 3)}`,
        fill: 'none',
        stroke: nInk,
        strokeWidth: 3.1,
        lineCap: 'round',
      });
      out.push({
        kind: 'ellipse',
        cx: cx - 1.5,
        cy: tipY - 6,
        rx: 4.5,
        ry: 2.8,
        fill: hi,
        fillOpacity: 0.62,
      });
      break;
    }

    case 'long_narrow': {
      const lowTip = Math.min(CANONICAL_PORTRAIT_ANCHORS.mouthY + geom.mouthYOffset - 12, tipY + 2.5);
      out.push({
        kind: 'path',
        d: `M${f(cx + 1.5)},${f(topY - 1)} L${f(cx + 6.8)},${f(lowTip - 2)} Q${f(cx)},${f(lowTip + 5.0)} ${f(cx - 5.2)},${f(lowTip - 2)} Z`,
        fill: sh,
        fillOpacity: 0.56,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - 2)},${f(topY - 1)} L${f(cx - 5.4)},${f(lowTip - 3.5)} Q${f(cx)},${f(lowTip + 4.2)} ${f(cx + 6.4)},${f(lowTip - 2.2)}`,
        fill: 'none',
        stroke: nInk,
        strokeWidth: 2.9,
        lineCap: 'round',
      });
      break;
    }

    case 'upturned_retro': {
      const y = tipY - 1.5;
      out.push({
        kind: 'path',
        d: `M${f(cx + 1)},${f(topY + 4)} Q${f(cx + 6.5)},${f(y - 4)} ${f(cx + wid * 0.68)},${f(y - 0.5)} Q${f(cx)},${f(y + 5.2)} ${f(cx - wid * 0.58)},${f(y - 0.5)} Z`,
        fill: sh,
        fillOpacity: 0.50,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - 1.5)},${f(topY + 4)} Q${f(cx - 6.2)},${f(y - 3)} ${f(cx - 2.0)},${f(y + 2.0)} Q${f(cx + 3.5)},${f(y + 3.4)} ${f(cx + wid * 0.68)},${f(y - 1.8)}`,
        fill: 'none',
        stroke: nInk,
        strokeWidth: 2.9,
        lineCap: 'round',
      });
      out.push({
        kind: 'ellipse',
        cx: cx + 0.5,
        cy: y - 3.6,
        rx: 3.6,
        ry: 2.4,
        fill: hi,
        fillOpacity: 0.66,
      });
      break;
    }

    case 'wide_flat_bridge': {
      // Grounded wide sculpted nose (Marcus-inspired strong natural breadth)
      const w = wid * 1.30;
      out.push({
        kind: 'path',
        d: `M${f(cx - w * 0.42)},${f(topY + 5)} L${f(cx - w * 0.92)},${f(tipY - 1)} Q${f(cx)},${f(tipY + 7.2)} ${f(cx + w * 0.92)},${f(tipY - 1)} L${f(cx + w * 0.42)},${f(topY + 5)} Z`,
        fill: sh,
        fillOpacity: 0.54,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - w)},${f(tipY - 3.5)} C${f(cx - w * 1.08)},${f(tipY + 2.6)} ${f(cx - w * 0.42)},${f(tipY + 4.8)} ${f(cx - w * 0.22)},${f(tipY + 2.6)}`,
        fill: 'none',
        stroke: nInk,
        strokeWidth: 3.0,
        lineCap: 'round',
      });
      out.push({
        kind: 'path',
        d: `M${f(cx + w)},${f(tipY - 3.5)} C${f(cx + w * 1.08)},${f(tipY + 2.6)} ${f(cx + w * 0.42)},${f(tipY + 4.8)} ${f(cx + w * 0.22)},${f(tipY + 2.6)}`,
        fill: 'none',
        stroke: nInk,
        strokeWidth: 3.0,
        lineCap: 'round',
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - w * 0.24)},${f(tipY + 3.0)} Q${f(cx)},${f(tipY + 5.2)} ${f(cx + w * 0.24)},${f(tipY + 3.0)}`,
        fill: 'none',
        stroke: nInk,
        strokeWidth: 2.8,
        lineCap: 'round',
      });
      break;
    }

    case 'prominent_angular': {
      const w = wid * 1.06;
      out.push({
        kind: 'path',
        d: `M${f(cx + 1)},${f(topY)} L${f(cx + w * 0.74)},${f(tipY - 0.8)} Q${f(cx)},${f(tipY + 6.2)} ${f(cx - w * 0.52)},${f(tipY - 0.8)} Z`,
        fill: sh,
        fillOpacity: 0.60,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - 2)},${f(topY - 1)} L${f(cx - w * 0.56)},${f(tipY - 1.2)} Q${f(cx)},${f(tipY + 5.2)} ${f(cx + w * 0.68)},${f(tipY - 1.2)}`,
        fill: 'none',
        stroke: nInk,
        strokeWidth: 3.0,
        lineCap: 'round',
        lineJoin: 'round',
      });
      break;
    }

    case 'hooked_character': {
      const lowTip = Math.min(CANONICAL_PORTRAIT_ANCHORS.mouthY + geom.mouthYOffset - 12, tipY + 2);
      out.push({
        kind: 'path',
        d: `M${f(cx - 1)},${f(topY - 1)} C${f(cx - 6.8)},${f(topY + len * 0.35)} ${f(cx - 7.8)},${f(lowTip - 4)} ${f(cx - 1)},${f(lowTip + 3.8)} C${f(cx + 5)},${f(lowTip + 4.4)} ${f(cx + 9.2)},${f(lowTip - 1.5)} ${f(cx + 7.5)},${f(lowTip - 6)} Z`,
        fill: sh,
        fillOpacity: 0.52,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - 1)},${f(topY - 1)} C${f(cx - 6.8)},${f(topY + len * 0.35)} ${f(cx - 7.8)},${f(lowTip - 4)} ${f(cx - 1)},${f(lowTip + 3.8)} C${f(cx + 5)},${f(lowTip + 4.4)} ${f(cx + 9.2)},${f(lowTip - 1.5)} ${f(cx + 7.5)},${f(lowTip - 6)}`,
        fill: 'none',
        stroke: nInk,
        strokeWidth: 3.0,
        lineCap: 'round',
      });
      break;
    }

    case 'compact_nub': {
      // Clean Kenji-inspired warm compact storybook nose (shadow plane + confident lower curve)
      const y = tipY - 2;
      out.push({
        kind: 'path',
        d: `M${f(cx + 1.5)},${f(topY + 6)} Q${f(cx + 5.5)},${f(y - 4)} ${f(cx + wid * 0.72)},${f(y + 1)} Q${f(cx)},${f(y + 6.5)} ${f(cx - wid * 0.66)},${f(y + 1)} Z`,
        fill: sh,
        fillOpacity: 0.56,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - wid * 0.68)},${f(y + 0.5)} Q${f(cx)},${f(y + 6.0)} ${f(cx + wid * 0.68)},${f(y + 0.5)}`,
        fill: 'none',
        stroke: nInk,
        strokeWidth: 2.9,
        lineCap: 'round',
      });
      break;
    }

    case 'classic_teardrop':
    default: {
      // Priya/Clara warm classic bridge shadow + soft teardrop tip
      out.push({
        kind: 'path',
        d: `M${f(cx + 0.8)},${f(topY + 2)} Q${f(cx + 5.8)},${f(tipY - 6)} ${f(cx + wid * 0.70)},${f(tipY - 1)} Q${f(cx)},${f(tipY + 5.8)} ${f(cx - wid * 0.56)},${f(tipY - 1)} Z`,
        fill: sh,
        fillOpacity: 0.52,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - 2)},${f(topY + 3)} Q${f(cx - wid * 0.66)},${f(tipY - 2.5)} ${f(cx - wid * 0.25)},${f(tipY + 2.8)} Q${f(cx + 2)},${f(tipY + 4.6)} ${f(cx + wid * 0.64)},${f(tipY - 1.2)}`,
        fill: 'none',
        stroke: nInk,
        strokeWidth: 2.9,
        lineCap: 'round',
      });
      out.push({
        kind: 'ellipse',
        cx: cx - 1,
        cy: tipY - 4.5,
        rx: 2.8,
        ry: 2.2,
        fill: hi,
        fillOpacity: 0.55,
      });
      break;
    }
  }
}

// ============================================================================
// 4. EYES (ORIGINAL-12 WARM SCULPTED DARK EYES + TASTEFUL SCLERA SUBSET)
// ============================================================================

function getEyeMetrics(
  spacing: EyeSpacingId,
  scale: EyeScaleId,
): { readonly halfSpacing: number; readonly sx: number; readonly sy: number } {
  const halfSpacing =
    spacing === 'close' ? 32.5 : spacing === 'wide' ? 40.5 : 36.5;
  // Conservative human proportions matching original 12 (never mannequin saucers!)
  const scaleFactor =
    scale === 'compact' ? 0.88 : scale === 'large' ? 1.09 : 1.0;
  return { halfSpacing, sx: scaleFactor, sy: scaleFactor };
}

function appendEyes(
  out: FaceVectorPrimitive[],
  geom: FaceFoundationGeometry,
  eyeShape: EyeShapeId,
  spacing: EyeSpacingId,
  scale: EyeScaleId,
  age: AgePresentationId,
  mark: DistinguishingMarkId,
  expression: ModularExpressionId,
  asym: AsymmetryOffsets,
  colors: DerivedFaceColors,
): void {
  const cx = CANONICAL_PORTRAIT_ANCHORS.centerX;
  const baseEyeY = CANONICAL_PORTRAIT_ANCHORS.eyeY + geom.eyeYOffset;
  const { halfSpacing, sx, sy } = getEyeMetrics(spacing, scale);

  // Per-shape styling closely aligned with the 12 original hand-illustrated cast
  let rx = 9.0 * sx;
  let ry = 7.8 * sy;
  let tiltDeg = 0;
  let hoodFrac = 0; // 0..0.42 upper skin lid hood (relaxed/hooded/impatient)
  let useSubtleSclera = false; // Only ~15% of characters (Sofia-style warm cream rim)
  let hasDoubleCrease = true;
  let creaseGap = 4.2;
  let upperStroke = 3.8;
  let wingLen = 1.6;
  let wingLift = 0.8;
  let flatUpperLid = false;
  let hasUnderEyePouch = false;
  let orbitalShade = false;
  let happyCrescent = false;

  switch (eyeShape) {
    case 'wide_round':
      // Clara-style warm dark round eye + floating upper lid arc
      rx = 8.6 * sx;
      ry = 9.4 * sy;
      creaseGap = 4.6;
      upperStroke = 3.5;
      wingLen = 1.2;
      happyCrescent = true;
      break;
    case 'narrow_hooded':
      // Julian-style sleek calm horizontal lid over focused dark eye
      rx = 10.4 * sx;
      ry = 6.2 * sy;
      hoodFrac = 0.22;
      flatUpperLid = true;
      creaseGap = 3.2;
      upperStroke = 4.0;
      wingLen = 2.0;
      break;
    case 'upturned_bright':
      // Priya-inspired lively winged upturned dark almond
      rx = 9.6 * sx;
      ry = 8.0 * sy;
      tiltDeg = 10;
      creaseGap = 4.2;
      upperStroke = 4.1;
      wingLen = 3.8;
      wingLift = 2.8;
      break;
    case 'downturned_gentle':
      // Amara/Hannah-style warm gentle slope with empathetic lower contour
      rx = 9.2 * sx;
      ry = 8.4 * sy;
      tiltDeg = -7;
      creaseGap = 4.0;
      upperStroke = 3.5;
      hasUnderEyePouch = true;
      break;
    case 'deep_set_focused':
      // Marcus-style clean upright dark ovals with subtle warm brow-ridge shadow
      rx = 7.5 * sx;
      ry = 9.4 * sy;
      hasDoubleCrease = false;
      orbitalShade = true;
      upperStroke = 3.6;
      wingLen = 0.6;
      break;
    case 'monolid_sleek':
      // Kenji-style clean sleek horizontal monolid (NO heavy skin bar, always lively!)
      rx = 10.4 * sx;
      ry = 6.4 * sy;
      tiltDeg = 4;
      flatUpperLid = true;
      hasDoubleCrease = false;
      upperStroke = 4.1;
      wingLen = 2.4;
      wingLift = 1.2;
      break;
    case 'heavy_lid_relaxed':
      // Theo-style laid-back half-lidded warm dark eye (crisp catchlight visible!)
      rx = 9.6 * sx;
      ry = 8.0 * sy;
      hoodFrac = 0.30;
      flatUpperLid = true;
      creaseGap = 4.2;
      upperStroke = 3.7;
      wingLen = 1.4;
      break;
    case 'compact_warm':
      // Liam-style cozy compact dark round eye
      rx = 7.3 * sx;
      ry = 8.0 * sy;
      creaseGap = 3.6;
      upperStroke = 3.2;
      wingLen = 0.8;
      happyCrescent = true;
      break;
    case 'wide_oval_open':
      // Sofia-style proportionate warm-cream sclera ring with generous 74% dark iris
      rx = 11.4 * sx;
      ry = 8.8 * sy;
      useSubtleSclera = true;
      creaseGap = 4.5;
      upperStroke = 3.9;
      wingLen = 2.2;
      wingLift = 1.4;
      break;
    case 'angular_sharp':
      // Poised editorial narrow almond with subtle warm sclera corner glint
      rx = 11.4 * sx;
      ry = 7.0 * sy;
      tiltDeg = 6;
      useSubtleSclera = true;
      flatUpperLid = true;
      creaseGap = 3.6;
      upperStroke = 4.0;
      wingLen = 3.2;
      wingLift = 2.2;
      break;
    case 'mature_kind':
      // Eleanor-style warm mature dark eye + gentle under-eye pouch + crow's-feet
      rx = 8.8 * sx;
      ry = 7.4 * sy;
      tiltDeg = -4;
      hoodFrac = 0.16;
      creaseGap = 3.5;
      upperStroke = 3.4;
      orbitalShade = true;
      hasUnderEyePouch = true;
      break;
    case 'almond_classic':
    default:
      // Warm classic Priya-balanced sculpted dark almond
      rx = 9.4 * sx;
      ry = 8.2 * sy;
      creaseGap = 4.1;
      upperStroke = 3.9;
      wingLen = 2.4;
      wingLift = 1.6;
      break;
  }

  // Natural, identity-preserving expression adjustments
  let gazeX = 0;
  let gazeY = 0;
  let exprHood = hoodFrac;
  let exprRyScale = 1.0;
  let showSurpriseSclera = false;

  switch (expression) {
    case 'happy':
      exprRyScale = 0.90;
      break;
    case 'excited':
      exprHood = Math.max(0, exprHood - 0.16);
      exprRyScale = 1.08;
      break;
    case 'surprised':
      exprHood = 0;
      exprRyScale = 1.18;
      showSurpriseSclera = true;
      break;
    case 'impatient':
      exprHood = Math.min(0.52, Math.max(0.32, exprHood + 0.24));
      gazeX = 2.2;
      exprRyScale = 0.88;
      break;
    case 'disappointed':
      exprHood = Math.min(0.42, exprHood + 0.16);
      gazeY = 1.4;
      exprRyScale = 0.88;
      break;
    case 'explaining':
      gazeX = 1.8;
      gazeY = -0.6;
      break;
    case 'neutral':
    default:
      break;
  }

  const effRy = Math.max(4.8, ry * exprRyScale);

  for (const side of [-1, 1] as const) {
    const ex = cx + side * halfSpacing;
    const eyeY = baseEyeY + (side === -1 ? asym.leftEyeDy : asym.rightEyeDy);
    const tiltRad = (side * -tiltDeg * Math.PI) / 180;
    const cosT = Math.cos(tiltRad);
    const sinT = Math.sin(tiltRad);

    const pt = (lx: number, ly: number): [number, number] => [
      ex + lx * cosT - ly * sinT,
      eyeY + lx * sinT + ly * cosT,
    ];

    if (orbitalShade) {
      out.push({
        kind: 'ellipse',
        cx: ex,
        cy: eyeY - 1,
        rx: rx * 1.24,
        ry: effRy * 1.22,
        rotDeg: side * -tiltDeg,
        fill: colors.skin.shadow,
        fillOpacity: 0.34,
      });
    }

    // Happy joyful crescent eyes for cozy round archetypes (Clara/Liam charm)
    if (expression === 'happy' && happyCrescent) {
      const [cL_x, cL_y] = pt(-side * rx * 1.05, 1.8);
      const [cM_x, cM_y] = pt(0, -effRy * 0.72);
      const [cR_x, cR_y] = pt(side * rx * 1.05, 1.4);
      out.push({
        kind: 'path',
        d: `M${f(cL_x)},${f(cL_y)} Q${f(cM_x)},${f(cM_y)} ${f(cR_x)},${f(cR_y)}`,
        fill: 'none',
        stroke: colors.eyeInk,
        strokeWidth: 4.0,
        lineCap: 'round',
      });
      if (hasDoubleCrease) {
        const [kL_x, kL_y] = pt(-side * rx * 0.7, -effRy * 0.65 - 2.6);
        const [kM_x, kM_y] = pt(0, -effRy * 0.95 - 3.0);
        const [kR_x, kR_y] = pt(side * rx * 0.7, -effRy * 0.65 - 2.6);
        out.push({
          kind: 'path',
          d: `M${f(kL_x)},${f(kL_y)} Q${f(kM_x)},${f(kM_y)} ${f(kR_x)},${f(kR_y)}`,
          fill: 'none',
          stroke: colors.creaseInk,
          strokeWidth: 1.8,
          strokeOpacity: 0.52,
          lineCap: 'round',
        });
      }
      continue;
    }

    const useScleraNow = useSubtleSclera || showSurpriseSclera;
    const drawRx = showSurpriseSclera && !useSubtleSclera ? rx * 1.18 : rx;
    const innerX = -side * drawRx;
    const outerX = side * drawRx;

    if (useScleraNow) {
      // Tasteful Sofia-style warm-cream sclera with generous ~74% dark plum iris
      const topPeakY = -effRy * (1 - exprHood * 0.65);
      const botPeakY = effRy * (expression === 'happy' ? 0.68 : 0.95);

      const [pInX, pInY] = pt(innerX, 0.6);
      const [pOutX, pOutY] = pt(outerX, -0.4);
      const [pTopL_X, pTopL_Y] = pt(innerX * 0.44, topPeakY * (flatUpperLid ? 1.06 : 1.24));
      const [pTopR_X, pTopR_Y] = pt(outerX * 0.44, topPeakY * (flatUpperLid ? 1.08 : 1.20));
      const [pBotR_X, pBotR_Y] = pt(outerX * 0.45, botPeakY * 1.14);
      const [pBotL_X, pBotL_Y] = pt(innerX * 0.45, botPeakY * 1.14);

      out.push({
        kind: 'path',
        d: `M${f(pInX)},${f(pInY)} C${f(pTopL_X)},${f(pTopL_Y)} ${f(pTopR_X)},${f(pTopR_Y)} ${f(pOutX)},${f(pOutY)} C${f(pBotR_X)},${f(pBotR_Y)} ${f(pBotL_X)},${f(pBotL_Y)} ${f(pInX)},${f(pInY)} Z`,
        fill: colors.sclera,
      });

      // Generous warm dark-plum iris filling most of the eye (never tiny bullseye!)
      const [ix, iy] = pt(gazeX * 0.85, gazeY * 0.85 + (topPeakY + botPeakY) * 0.08);
      const irisRx = showSurpriseSclera
        ? Math.min(drawRx * 0.56, effRy * 0.68)
        : Math.min(drawRx * 0.68, effRy * 0.88);
      const irisRy = showSurpriseSclera
        ? irisRx
        : Math.min(effRy * 0.86, (botPeakY - topPeakY) * 0.47);

      out.push({
        kind: 'ellipse',
        cx: ix,
        cy: iy,
        rx: irisRx,
        ry: Math.max(4.0, irisRy),
        fill: colors.eyeInk,
      });
      // Subtle warm chestnut iris glow at lower rim
      out.push({
        kind: 'ellipse',
        cx: ix,
        cy: iy + irisRy * 0.22,
        rx: irisRx * 0.62,
        ry: Math.max(2.0, irisRy * 0.44),
        fill: colors.iris,
        fillOpacity: 0.48,
      });
      // Soft luminous catchlight
      out.push({
        kind: 'ellipse',
        cx: ix - irisRx * 0.34,
        cy: iy - Math.max(1.8, irisRy * 0.34),
        rx: Math.max(1.8, irisRx * 0.27),
        ry: Math.max(1.8, irisRy * 0.27),
        fill: '#FFFDF8',
      });
      if (expression === 'excited') {
        out.push({
          kind: 'ellipse',
          cx: ix + irisRx * 0.30,
          cy: iy + irisRy * 0.26,
          rx: 1.4,
          ry: 1.4,
          fill: '#FFFDF8',
        });
      }

      // Upper lash line with crisp outer wing
      const [wX, wY] = pt(outerX + side * wingLen, -wingLift);
      out.push({
        kind: 'path',
        d: `M${f(pInX)},${f(pInY)} C${f(pTopL_X)},${f(pTopL_Y)} ${f(pTopR_X)},${f(pTopR_Y)} ${f(pOutX)},${f(pOutY)} L${f(wX)},${f(wY)}`,
        fill: 'none',
        stroke: colors.eyeInk,
        strokeWidth: upperStroke,
        lineCap: 'round',
        lineJoin: 'round',
      });
      // Soft lower lid hint
      out.push({
        kind: 'path',
        d: `M${f(pInX + side * 2)},${f(pInY + 1)} C${f(pBotL_X)},${f(pBotL_Y)} ${f(pBotR_X)},${f(pBotR_Y)} ${f(pOutX - side * 1)},${f(pOutY + 0.5)}`,
        fill: 'none',
        stroke: colors.noseInk,
        strokeWidth: 1.8,
        strokeOpacity: 0.52,
        lineCap: 'round',
      });

      if (hasDoubleCrease) {
        const [c1X, c1Y] = pt(innerX * 0.72, topPeakY - creaseGap * 0.55);
        const [c2X, c2Y] = pt(0, topPeakY - creaseGap);
        const [c3X, c3Y] = pt(outerX * 0.80, topPeakY - creaseGap * 0.45);
        out.push({
          kind: 'path',
          d: `M${f(c1X)},${f(c1Y)} Q${f(c2X)},${f(c2Y)} ${f(c3X)},${f(c3Y)}`,
          fill: 'none',
          stroke: colors.creaseInk,
          strokeWidth: 1.9,
          strokeOpacity: 0.56,
          lineCap: 'round',
        });
      }
    } else {
      // SIGNATURE ORIGINAL-12 WARM SCULPTED DARK-PLUM EYE
      const [ecx, ecy] = pt(gazeX * 0.45, gazeY * 0.45);
      const eyeRy = effRy * (1 - exprHood * 0.18);

      // Core dark-plum eye silhouette
      out.push({
        kind: 'ellipse',
        cx: ecx,
        cy: ecy,
        rx: drawRx * 0.88,
        ry: eyeRy,
        rotDeg: side * -tiltDeg,
        fill: colors.eyeInk,
      });

      // Subtle warm chestnut depth inside lower half of dark eye (adds life, never neon)
      out.push({
        kind: 'ellipse',
        cx: ecx + gazeX * 0.2,
        cy: ecy + eyeRy * 0.22,
        rx: drawRx * 0.52,
        ry: Math.max(2.0, eyeRy * 0.42),
        rotDeg: side * -tiltDeg,
        fill: colors.iris,
        fillOpacity: 0.40,
      });

      // Relaxed / hooded / impatient upper skin-lid overlay (drawn BEFORE catchlight so sparkle stays crisp!)
      const topPeakY = -eyeRy * (1 - exprHood * 1.05);
      if (exprHood > 0.14) {
        const [hlInX, hlInY] = pt(innerX * 1.04, topPeakY + 0.5);
        const [hlOutX, hlOutY] = pt(outerX * 1.04, topPeakY - 0.5);
        const [hlTopL_X, hlTopL_Y] = pt(innerX * 0.5, -effRy * 1.45);
        const [hlTopR_X, hlTopR_Y] = pt(outerX * 0.5, -effRy * 1.45);
        out.push({
          kind: 'path',
          d: `M${f(hlInX)},${f(hlInY)} Q${f((hlInX + hlOutX) * 0.5)},${f(topPeakY - (flatUpperLid ? 0.5 : 1.8))} ${f(hlOutX)},${f(hlOutY)} C${f(hlTopR_X)},${f(hlTopR_Y)} ${f(hlTopL_X)},${f(hlTopL_Y)} ${f(hlInX)},${f(hlInY)} Z`,
          fill: colors.skin.base,
        });
      }

      // Warm storybook catchlight (always stays clearly visible below any upper lid hood!)
      const catchLocalY =
        exprHood > 0.14
          ? Math.max(topPeakY + 2.6, gazeY * 0.45 - eyeRy * 0.06)
          : gazeY * 0.45 - eyeRy * 0.24;
      const [spX, spY] = pt(gazeX * 0.45 - drawRx * 0.24, catchLocalY);
      const spR = Math.max(1.8, Math.min(2.7, Math.min(drawRx, eyeRy) * 0.29));
      out.push({
        kind: 'ellipse',
        cx: spX,
        cy: spY,
        rx: spR,
        ry: spR,
        fill: '#FFFDF8',
        fillOpacity: 0.95,
      });
      if (expression === 'excited') {
        const [sp2X, sp2Y] = pt(drawRx * 0.24, eyeRy * 0.28);
        out.push({
          kind: 'ellipse',
          cx: sp2X,
          cy: sp2Y,
          rx: 1.4,
          ry: 1.4,
          fill: '#FFFDF8',
        });
      }

      // Happy lower-cheek warm lift (sculpts bottom of eye into a gentle smile!)
      if (expression === 'happy') {
        const [chInX, chInY] = pt(innerX * 0.96, eyeRy * 0.42);
        const [chOutX, chOutY] = pt(outerX * 0.96, eyeRy * 0.38);
        const [chMidX, chMidY] = pt(0, eyeRy * 0.16);
        const [chBotX, chBotY] = pt(0, eyeRy * 1.45);
        out.push({
          kind: 'path',
          d: `M${f(chInX)},${f(chInY)} Q${f(chMidX)},${f(chMidY)} ${f(chOutX)},${f(chOutY)} Q${f(chBotX)},${f(chBotY)} ${f(chInX)},${f(chInY)} Z`,
          fill: colors.skin.base,
        });
        out.push({
          kind: 'path',
          d: `M${f(chInX)},${f(chInY)} Q${f(chMidX)},${f(chMidY)} ${f(chOutX)},${f(chOutY)}`,
          fill: 'none',
          stroke: colors.creaseInk,
          strokeWidth: 2.0,
          strokeOpacity: 0.62,
          lineCap: 'round',
        });
      }

      // Sculpted upper lash / lid contour defining the exact eye archetype
      const lidEdgeY = exprHood > 0.14 ? topPeakY : -eyeRy * (flatUpperLid ? 0.88 : 0.94);
      const [uInX, uInY] = pt(innerX * 0.98, exprHood > 0.14 ? lidEdgeY + 1.0 : -eyeRy * 0.10);
      const [uMid1X, uMid1Y] = pt(innerX * 0.40, lidEdgeY - (flatUpperLid ? 0.5 : 2.0));
      const [uMid2X, uMid2Y] = pt(outerX * 0.40, lidEdgeY - (flatUpperLid ? 0.6 : 1.8));
      const [uOutX, uOutY] = pt(outerX * 0.98, exprHood > 0.14 ? lidEdgeY + 0.2 : -eyeRy * 0.18);
      const [wX, wY] = pt(outerX + side * wingLen, (exprHood > 0.14 ? lidEdgeY : -eyeRy * 0.2) - wingLift);

      out.push({
        kind: 'path',
        d: `M${f(uInX)},${f(uInY)} C${f(uMid1X)},${f(uMid1Y)} ${f(uMid2X)},${f(uMid2Y)} ${f(uOutX)},${f(uOutY)} L${f(wX)},${f(wY)}`,
        fill: 'none',
        stroke: colors.eyeInk,
        strokeWidth: upperStroke,
        lineCap: 'round',
        lineJoin: 'round',
      });

      // Soft floating upper eyelid crease (omitted on Kenji monolid & Marcus upright!)
      if (hasDoubleCrease) {
        const crY = (exprHood > 0.14 ? -eyeRy : lidEdgeY) - creaseGap;
        const [c1X, c1Y] = pt(innerX * 0.70, crY + creaseGap * 0.42);
        const [c2X, c2Y] = pt(0, crY);
        const [c3X, c3Y] = pt(outerX * 0.78, crY + creaseGap * 0.45);
        out.push({
          kind: 'path',
          d: `M${f(c1X)},${f(c1Y)} Q${f(c2X)},${f(c2Y)} ${f(c3X)},${f(c3Y)}`,
          fill: 'none',
          stroke: colors.creaseInk,
          strokeWidth: 1.9,
          strokeOpacity: 0.56,
          lineCap: 'round',
        });
      }
    }

    // Soft under-eye pouch / aegyo-sal warmth (Eleanor / Amara / under_eye_charm)
    if (hasUnderEyePouch || mark === 'under_eye_charm') {
      const [u1X, u1Y] = pt(innerX * 0.52, effRy + 3.0);
      const [u2X, u2Y] = pt(0, effRy + 4.8);
      const [u3X, u3Y] = pt(outerX * 0.58, effRy + 2.8);
      out.push({
        kind: 'path',
        d: `M${f(u1X)},${f(u1Y)} Q${f(u2X)},${f(u2Y)} ${f(u3X)},${f(u3Y)}`,
        fill: 'none',
        stroke: colors.creaseInk,
        strokeWidth: 1.8,
        strokeOpacity: hasUnderEyePouch ? 0.44 : 0.36,
        lineCap: 'round',
      });
    }

    // Warm mature crow's-feet crinkles
    if (age === 'older_adult' || eyeShape === 'mature_kind') {
      const crinkleOp = age === 'older_adult' ? 0.54 : 0.38;
      const [k0X, k0Y] = pt(outerX + side * 2.5, 0.5);
      out.push({
        kind: 'path',
        d: `M${f(k0X)},${f(k0Y - 2)} L${f(k0X + side * 6.5)},${f(k0Y - 3.8)} M${f(k0X)},${f(k0Y + 2)} L${f(k0X + side * 6.5)},${f(k0Y + 3.8)}`,
        fill: 'none',
        stroke: colors.creaseInk,
        strokeWidth: 1.9,
        strokeOpacity: crinkleOp,
        lineCap: 'round',
      });
    }
  }
}

// ============================================================================
// 5. EYEBROWS (10 EXPRESSIVE SHAPES + INTENTIONAL ASYMMETRY)
// ============================================================================

function appendBrows(
  out: FaceVectorPrimitive[],
  geom: FaceFoundationGeometry,
  browDesign: AnatomicalBrowId,
  eyeSpacing: EyeSpacingId,
  mark: DistinguishingMarkId,
  expression: ModularExpressionId,
  asym: AsymmetryOffsets,
  colors: DerivedFaceColors,
): void {
  const cx = CANONICAL_PORTRAIT_ANCHORS.centerX;
  const eyeY = CANONICAL_PORTRAIT_ANCHORS.eyeY + geom.eyeYOffset;
  const { halfSpacing } = getEyeMetrics(eyeSpacing, 'medium');
  const baseBrowY = eyeY - 25.0 - geom.browGapOffset;

  let innerDy = 0;
  let outerDy = 0;
  let exprRightAsym = 0;
  switch (expression) {
    case 'happy':
      innerDy = -1.8;
      outerDy = -1.4;
      break;
    case 'excited':
      innerDy = -4.8;
      outerDy = -4.2;
      break;
    case 'surprised':
      innerDy = -7.5;
      outerDy = -6.2;
      break;
    case 'impatient':
      innerDy = 4.6;
      outerDy = -2.0;
      break;
    case 'disappointed':
      innerDy = -3.4;
      outerDy = 3.8;
      break;
    case 'explaining':
      innerDy = -1.2;
      outerDy = -0.8;
      exprRightAsym = -3.2;
      break;
    case 'neutral':
    default:
      break;
  }

  let halfLen = 17.5;
  let thickness = 5.4;
  let archH = 4.0;
  let innerOffsetY = 0;
  let outerOffsetY = 1.0;
  let peakBias = 0.25;
  let isTapered = false;
  let isBushy = false;

  switch (browDesign) {
    case 'thick_straight':
      halfLen = 19.0;
      thickness = 7.4;
      archH = 1.3;
      outerOffsetY = 0;
      break;
    case 'high_arched':
      halfLen = 17.8;
      thickness = 4.5;
      archH = 8.4;
      peakBias = 0.32;
      isTapered = true;
      break;
    case 'bushy_expressive':
      halfLen = 19.8;
      thickness = 9.0;
      archH = 3.4;
      isBushy = true;
      break;
    case 'thin_tapered':
      halfLen = 17.2;
      thickness = 3.4;
      archH = 4.8;
      peakBias = 0.28;
      isTapered = true;
      break;
    case 'sharp_angled':
      halfLen = 18.6;
      thickness = 5.2;
      archH = 6.6;
      peakBias = 0.42;
      outerOffsetY = 2.2;
      break;
    case 'short_compact':
      halfLen = 13.6;
      thickness = 6.0;
      archH = 2.8;
      break;
    case 'long_sweeping':
      halfLen = 21.2;
      thickness = 4.8;
      archH = 4.6;
      peakBias = 0.20;
      outerOffsetY = 2.2;
      break;
    case 'low_heavy':
      halfLen = 19.4;
      thickness = 8.0;
      archH = 0.8;
      innerOffsetY = 3.8;
      outerOffsetY = 2.0;
      break;
    case 'soft_mature':
      halfLen = 19.2;
      thickness = 5.8;
      archH = 3.4;
      outerOffsetY = 3.2;
      isBushy = true;
      break;
    case 'soft_curved':
    default:
      break;
  }

  const browColor = colors.hair.base;

  for (const side of [-1, 1] as const) {
    const bx = cx + side * halfSpacing;
    const naturalAsym = side === -1 ? asym.leftBrowDy : asym.rightBrowDy;
    const sideDy = naturalAsym + (side === 1 ? exprRightAsym : 0);
    const xIn = bx - side * (halfLen * 0.90);
    const xOut = bx + side * (halfLen * 1.04);
    const xPeak = bx + side * (halfLen * peakBias);
    const yIn = baseBrowY + innerOffsetY + innerDy + sideDy;
    const yOut = baseBrowY + outerOffsetY + outerDy + sideDy * 0.7;
    const yPeak = Math.min(yIn, yOut) - archH;

    if (isTapered) {
      const halfT = thickness * 0.56;
      out.push({
        kind: 'path',
        d: `M${f(xIn)},${f(yIn - halfT * 0.72)} Q${f(xPeak)},${f(yPeak - halfT * 0.80)} ${f(xOut)},${f(yOut)} Q${f(xPeak)},${f(yPeak + halfT * 0.62)} ${f(xIn)},${f(yIn + halfT * 0.72)} Z`,
        fill: browColor,
        stroke: colors.ink,
        strokeWidth: 1.5,
        lineJoin: 'round',
      });
    } else {
      out.push({
        kind: 'path',
        d: `M${f(xIn)},${f(yIn)} Q${f(xPeak)},${f(yPeak)} ${f(xOut)},${f(yOut)}`,
        fill: 'none',
        stroke: colors.ink,
        strokeWidth: thickness + 2.0,
        lineCap: 'round',
      });
      out.push({
        kind: 'path',
        d: `M${f(xIn)},${f(yIn)} Q${f(xPeak)},${f(yPeak)} ${f(xOut)},${f(yOut)}`,
        fill: 'none',
        stroke: browColor,
        strokeWidth: thickness,
        lineCap: 'round',
      });
      if (isBushy) {
        out.push({
          kind: 'path',
          d: `M${f(xIn + side * 4)},${f(yIn - thickness * 0.34)} L${f(xIn + side * 7.5)},${f(yIn - thickness * 0.58)} M${f(xPeak)},${f(yPeak - thickness * 0.24)} L${f(xPeak + side * 4.5)},${f(yPeak - thickness * 0.42)}`,
          fill: 'none',
          stroke: colors.hair.highlight,
          strokeWidth: 1.8,
          strokeOpacity: 0.52,
          lineCap: 'round',
        });
      }
    }

    if (mark === 'brow_notch' && side === 1) {
      const nx = xPeak + 3;
      const ny = (yPeak + yOut) * 0.5;
      out.push({
        kind: 'path',
        d: `M${f(nx - 1.4)},${f(ny - 5.2)} L${f(nx + 1.8)},${f(ny + 5.2)}`,
        fill: 'none',
        stroke: colors.skin.base,
        strokeWidth: 3.0,
        lineCap: 'round',
      });
    }
  }
}

// ============================================================================
// 6. MOUTHS & LIPS (CONFIDENT PROPORTIONS + CHARACTER-MATCHED EXPRESSIONS)
// ============================================================================

function appendMouth(
  out: FaceVectorPrimitive[],
  geom: FaceFoundationGeometry,
  mouthDesign: MouthDesignId,
  expression: ModularExpressionId,
  asym: AsymmetryOffsets,
  colors: DerivedFaceColors,
): void {
  const cx = CANONICAL_PORTRAIT_ANCHORS.centerX;
  const my = CANONICAL_PORTRAIT_ANCHORS.mouthY + geom.mouthYOffset;
  const ws = geom.mouthWidthScale;

  // Confident storybook mouth proportions (16.5..25.5px half-width, never tiny dots!)
  let halfW = 20.5 * ws;
  let upperFull = 4.6;
  let lowerFull = 5.6;
  let restCurve = 0.6;
  let cupidsBow = 0.45;
  let asymLift = asym.mouthAsym;
  let showLipFill = true;
  let reservedSmiler = false; // Uses warm closed curve on happy instead of identical open grin

  switch (mouthDesign) {
    case 'full_cupid_bow':
      halfW = 21.5 * ws;
      upperFull = 6.8;
      lowerFull = 7.4;
      cupidsBow = 1.0;
      restCurve = 1.4;
      break;
    case 'wide_warm_rest':
      halfW = 25.0 * ws;
      upperFull = 4.8;
      lowerFull = 5.6;
      restCurve = 3.2;
      break;
    case 'narrow_neat_bow':
      halfW = 17.2 * ws;
      upperFull = 5.8;
      lowerFull = 6.4;
      cupidsBow = 0.92;
      restCurve = 1.0;
      break;
    case 'thin_composed':
      halfW = 21.5 * ws;
      upperFull = 2.6;
      lowerFull = 3.2;
      showLipFill = false;
      restCurve = 0.2;
      reservedSmiler = true;
      break;
    case 'soft_downturn_rest':
      halfW = 19.8 * ws;
      upperFull = 4.5;
      lowerFull = 5.4;
      restCurve = -2.2;
      reservedSmiler = true;
      break;
    case 'asym_wry_rest':
      halfW = 21.0 * ws;
      upperFull = 4.2;
      lowerFull = 5.0;
      restCurve = 1.2;
      asymLift = asym.mouthAsym >= 0 ? 3.8 : -3.8;
      reservedSmiler = true;
      break;
    case 'plump_lower_lip':
      halfW = 19.6 * ws;
      upperFull = 4.0;
      lowerFull = 8.4;
      cupidsBow = 0.6;
      restCurve = 0.8;
      break;
    case 'broad_defined_lips':
      halfW = 25.2 * ws;
      upperFull = 6.4;
      lowerFull = 7.2;
      cupidsBow = 0.72;
      restCurve = 0.8;
      break;
    case 'gentle_closed_smile':
      halfW = 22.0 * ws;
      upperFull = 4.4;
      lowerFull = 5.2;
      restCurve = 4.6;
      break;
    case 'pursed_thoughtful':
      halfW = 16.5 * ws;
      upperFull = 5.0;
      lowerFull = 6.0;
      cupidsBow = 0.72;
      restCurve = -0.4;
      reservedSmiler = true;
      break;
    case 'soft_mature_line':
      halfW = 22.5 * ws;
      upperFull = 3.4;
      lowerFull = 4.2;
      showLipFill = false;
      restCurve = 0.4;
      reservedSmiler = true;
      break;
    case 'neutral_relaxed':
    default:
      halfW = 20.5 * ws;
      upperFull = 4.6;
      lowerFull = 5.4;
      restCurve = 0.6;
      break;
  }

  // Character-matched Happy & Excited smiles (closed warm smile for reserved archetypes on happy!)
  if (expression === 'happy' && reservedSmiler) {
    const smW = halfW * 1.12;
    const lx = cx - smW;
    const rx = cx + smW;
    const ly = my - 2.6;
    const ry = my - 2.6 - asymLift * 0.45;
    const midY = my + 3.6;

    if (showLipFill) {
      out.push({
        kind: 'path',
        d: `M${f(lx + 1.5)},${f(ly)} Q${f(cx)},${f(midY + 0.6)} ${f(rx - 1.5)},${f(ry)} C${f(cx + smW * 0.56)},${f(midY + lowerFull + 1.0)} ${f(cx - smW * 0.56)},${f(midY + lowerFull + 1.0)} ${f(lx + 1.5)},${f(ly)} Z`,
        fill: colors.lipFill,
        fillOpacity: 0.76,
      });
    }
    out.push({
      kind: 'path',
      d: `M${f(lx)},${f(ly)} Q${f(cx)},${f(midY + 1.0)} ${f(rx)},${f(ry)}`,
      fill: 'none',
      stroke: colors.ink,
      strokeWidth: 3.4,
      lineCap: 'round',
    });
    // Subtle smile corner dimples
    out.push({
      kind: 'path',
      d: `M${f(lx - 1.5)},${f(ly - 1.5)} Q${f(lx - 2.8)},${f(ly + 0.5)} ${f(lx - 1.0)},${f(ly + 2.0)} M${f(rx + 1.5)},${f(ry - 1.5)} Q${f(rx + 2.8)},${f(ry + 0.5)} ${f(rx + 1.0)},${f(ry + 2.0)}`,
      fill: 'none',
      stroke: colors.creaseInk,
      strokeWidth: 1.8,
      strokeOpacity: 0.55,
      lineCap: 'round',
    });
    return;
  }

  if (expression === 'happy' || expression === 'excited') {
    const openDepth = expression === 'excited' ? 14.2 : 9.8;
    const smileW = halfW * (expression === 'excited' ? 1.15 : 1.08);
    const cornerY = my - (expression === 'excited' ? 3.0 : 2.2);
    const bottomY = my + openDepth + lowerFull * 0.18;

    out.push({
      kind: 'path',
      d: `M${f(cx - smileW)},${f(cornerY)} Q${f(cx)},${f(cornerY + 2.2)} ${f(cx + smileW)},${f(cornerY)} C${f(cx + smileW * 0.72)},${f(bottomY)} ${f(cx - smileW * 0.72)},${f(bottomY)} ${f(cx - smileW)},${f(cornerY)} Z`,
      fill: colors.mouthInterior,
      stroke: colors.ink,
      strokeWidth: 3.3,
      lineJoin: 'round',
    });
    // Warm cream upper teeth curve
    out.push({
      kind: 'path',
      d: `M${f(cx - smileW * 0.76)},${f(cornerY + 1.2)} Q${f(cx)},${f(cornerY + 3.0)} ${f(cx + smileW * 0.76)},${f(cornerY + 1.2)} L${f(cx + smileW * 0.64)},${f(cornerY + 5.2)} Q${f(cx)},${f(cornerY + 6.4)} ${f(cx - smileW * 0.64)},${f(cornerY + 5.2)} Z`,
      fill: colors.teeth,
    });
    if (showLipFill) {
      out.push({
        kind: 'path',
        d: `M${f(cx - smileW * 0.60)},${f(bottomY - 0.5)} Q${f(cx)},${f(bottomY + lowerFull * 0.70)} ${f(cx + smileW * 0.60)},${f(bottomY - 0.5)}`,
        fill: colors.lipFill,
        fillOpacity: 0.76,
        stroke: colors.lipShade,
        strokeWidth: 1.5,
        lineCap: 'round',
      });
    }
    return;
  }

  if (expression === 'surprised') {
    const ovalRx = Math.max(7.2, halfW * 0.40);
    const ovalRy = Math.max(8.2, 8.6 + lowerFull * 0.30);
    if (showLipFill) {
      out.push({
        kind: 'ellipse',
        cx,
        cy: my + 2.8,
        rx: ovalRx + 2.8,
        ry: ovalRy + 2.4,
        fill: colors.lipFill,
        fillOpacity: 0.70,
      });
    }
    out.push({
      kind: 'ellipse',
      cx,
      cy: my + 2.8,
      rx: ovalRx,
      ry: ovalRy,
      fill: colors.mouthInterior,
      stroke: colors.ink,
      strokeWidth: 3.4,
    });
    return;
  }

  if (expression === 'explaining') {
    // Conversational friendly speaking mouth (wider gentle curve + slight upper teeth glint)
    const speakW = halfW * 0.86;
    const openH = 5.8 + lowerFull * 0.16;
    if (showLipFill) {
      out.push({
        kind: 'path',
        d: `M${f(cx - speakW - 1.5)},${f(my)} Q${f(cx)},${f(my - upperFull * 0.65)} ${f(cx + speakW + 1.5)},${f(my)} Q${f(cx)},${f(my + openH + lowerFull * 0.55)} ${f(cx - speakW - 1.5)},${f(my)} Z`,
        fill: colors.lipFill,
        fillOpacity: 0.58,
      });
    }
    out.push({
      kind: 'path',
      d: `M${f(cx - speakW)},${f(my - 0.5)} Q${f(cx)},${f(my + 0.8)} ${f(cx + speakW)},${f(my - 0.8)} Q${f(cx)},${f(my + openH + 2.2)} ${f(cx - speakW)},${f(my - 0.5)} Z`,
      fill: colors.mouthInterior,
      stroke: colors.ink,
      strokeWidth: 3.1,
      lineJoin: 'round',
    });
    out.push({
      kind: 'path',
      d: `M${f(cx - speakW * 0.68)},${f(my + 0.4)} Q${f(cx)},${f(my + 1.4)} ${f(cx + speakW * 0.68)},${f(my + 0.2)} L${f(cx + speakW * 0.55)},${f(my + 3.0)} Q${f(cx)},${f(my + 3.6)} ${f(cx - speakW * 0.55)},${f(my + 3.0)} Z`,
      fill: colors.teeth,
    });
    return;
  }

  // Sculpted resting / disappointed / impatient mouth
  let exprCurve = restCurve + (expression === 'neutral' ? 0.9 : 0);
  let exprW = halfW;
  let exprAsym = asymLift;
  if (expression === 'disappointed') {
    exprCurve = Math.min(restCurve - 4.8, -4.0);
    exprW = halfW * 0.92;
    exprAsym = 0;
  } else if (expression === 'impatient') {
    exprCurve = -1.8;
    exprW = halfW * 0.96;
    exprAsym = -2.4;
  }

  const lx = cx - exprW;
  const rx = cx + exprW;
  const ly = my - exprCurve * 0.50;
  const ry = my - exprCurve * 0.50 - exprAsym;
  const midY = my + exprCurve * 0.44;

  if (showLipFill) {
    const bowDip = cupidsBow * 2.0;
    out.push({
      kind: 'path',
      d: `M${f(lx)},${f(ly)} Q${f(cx - exprW * 0.34)},${f(midY - upperFull * 0.92)} ${f(cx)},${f(midY - upperFull * 0.92 + bowDip)} Q${f(cx + exprW * 0.34)},${f(midY - upperFull * 0.92)} ${f(rx)},${f(ry)} Q${f(cx)},${f(midY + 0.8)} ${f(lx)},${f(ly)} Z`,
      fill: colors.lipShade,
      fillOpacity: 0.56,
    });
    out.push({
      kind: 'path',
      d: `M${f(lx + 1.5)},${f(ly)} Q${f(cx)},${f(midY + 0.6)} ${f(rx - 1.5)},${f(ry)} C${f(cx + exprW * 0.58)},${f(midY + lowerFull + 0.8)} ${f(cx - exprW * 0.58)},${f(midY + lowerFull + 0.8)} ${f(lx + 1.5)},${f(ly)} Z`,
      fill: colors.lipFill,
      fillOpacity: 0.70,
    });
    out.push({
      kind: 'ellipse',
      cx,
      cy: midY + lowerFull * 0.44,
      rx: Math.max(4, exprW * 0.26),
      ry: Math.max(1.4, lowerFull * 0.20),
      fill: colors.lipHighlight,
      fillOpacity: 0.38,
    });
  }

  // Crisp expressive mouth parting line
  out.push({
    kind: 'path',
    d: `M${f(lx)},${f(ly)} Q${f(cx)},${f(midY + 0.8)} ${f(rx)},${f(ry)}`,
    fill: 'none',
    stroke: colors.ink,
    strokeWidth: showLipFill ? 3.0 : 3.3,
    lineCap: 'round',
  });

  // Delicate, short lower-lip dimple shadow (never reads like a double chin!)
  out.push({
    kind: 'path',
    d: `M${f(cx - exprW * 0.24)},${f(midY + lowerFull + 1.8)} Q${f(cx)},${f(midY + lowerFull + 3.2)} ${f(cx + exprW * 0.24)},${f(midY + lowerFull + 1.8)}`,
    fill: 'none',
    stroke: colors.creaseInk,
    strokeWidth: 1.6,
    strokeOpacity: 0.28,
    lineCap: 'round',
  });
}

// ============================================================================
// PUBLIC SHARED BUILDER (USED BY BOTH CANVAS2D RUNTIME & SVG QA/ASSETS)
// ============================================================================

export function buildFaceAnatomyRender(
  blueprint: FacialBlueprint,
  expression: ModularExpressionId,
  skinTone: SkinToneId,
  hairColor: HairColorId,
): FaceAnatomyRenderResult {
  const foundation = getFaceFoundation(blueprint.foundationId);
  const geom = foundation.geometry;
  const colors = deriveFaceColors(skinTone, hairColor);
  const asym = resolveAsymmetry(
    blueprint.asymmetryPreset ?? foundation.defaultBlueprint.asymmetryPreset,
  );

  const primitives: FaceVectorPrimitive[] = [];
  appendEars(primitives, geom, blueprint.earStyle, colors);
  appendHeadAndCheeks(
    primitives,
    geom,
    blueprint.cheekStructure,
    blueprint.agePresentation,
    blueprint.distinguishingMark,
    expression,
    asym,
    colors,
  );
  appendNose(primitives, geom, blueprint.noseDesign, colors);
  appendEyes(
    primitives,
    geom,
    blueprint.eyeShape,
    blueprint.eyeSpacing,
    blueprint.eyeScale,
    blueprint.agePresentation,
    blueprint.distinguishingMark,
    expression,
    asym,
    colors,
  );
  appendBrows(
    primitives,
    geom,
    blueprint.browDesign,
    blueprint.eyeSpacing,
    blueprint.distinguishingMark,
    expression,
    asym,
    colors,
  );
  appendMouth(primitives, geom, blueprint.mouthDesign, expression, asym, colors);

  const smoothTempW = Math.max(geom.templeHalfW, geom.cheekHalfW - 6);
  const hairScaleX = Math.max(0.90, Math.min(1.06, smoothTempW / 75));

  return {
    primitives,
    eyeY: CANONICAL_PORTRAIT_ANCHORS.eyeY + geom.eyeYOffset,
    eyeYOffset: geom.eyeYOffset,
    chinY: geom.chinY,
    chinYOffset: geom.chinY - CANONICAL_PORTRAIT_ANCHORS.chinY,
    mouthY: CANONICAL_PORTRAIT_ANCHORS.mouthY + geom.mouthYOffset,
    hairScaleX,
  };
}

/**
 * Renders the facial anatomy directly onto a Canvas2D context using native Path2D.
 * Pixel-identical to `buildFaceAnatomySvg` and executes in <1 ms per portrait.
 */
export function drawFaceAnatomyToCanvas(
  ctx: CanvasRenderingContext2D,
  blueprint: FacialBlueprint,
  expression: ModularExpressionId,
  skinTone: SkinToneId,
  hairColor: HairColorId,
): FaceAnatomyRenderResult {
  const result = buildFaceAnatomyRender(blueprint, expression, skinTone, hairColor);

  ctx.save();
  for (const prim of result.primitives) {
    if (prim.kind === 'path') {
      const path2d = new Path2D(prim.d);
      if (prim.fill && prim.fill !== 'none') {
        ctx.globalAlpha = prim.fillOpacity ?? 1;
        ctx.fillStyle = prim.fill;
        ctx.fill(path2d);
      }
      if (prim.stroke && prim.stroke !== 'none' && (prim.strokeWidth ?? 0) > 0) {
        ctx.globalAlpha = prim.strokeOpacity ?? 1;
        ctx.strokeStyle = prim.stroke;
        ctx.lineWidth = prim.strokeWidth ?? 1;
        ctx.lineCap = prim.lineCap ?? 'butt';
        ctx.lineJoin = prim.lineJoin ?? 'miter';
        ctx.stroke(path2d);
      }
    } else {
      ctx.save();
      ctx.translate(prim.cx, prim.cy);
      if (prim.rotDeg) {
        ctx.rotate((prim.rotDeg * Math.PI) / 180);
      }
      ctx.beginPath();
      ctx.ellipse(0, 0, prim.rx, prim.ry, 0, 0, Math.PI * 2);
      if (prim.fill && prim.fill !== 'none') {
        ctx.globalAlpha = prim.fillOpacity ?? 1;
        ctx.fillStyle = prim.fill;
        ctx.fill();
      }
      if (prim.stroke && prim.stroke !== 'none' && (prim.strokeWidth ?? 0) > 0) {
        ctx.globalAlpha = prim.strokeOpacity ?? 1;
        ctx.strokeStyle = prim.stroke;
        ctx.lineWidth = prim.strokeWidth ?? 1;
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.restore();

  return result;
}

/**
 * Serializes the exact same facial anatomy primitives into a standalone 450x490 SVG
 * for Node.js @resvg/resvg-js rasterization, QA contact sheets, and standalone foundation PNGs.
 */
export function buildFaceAnatomySvg(
  blueprint: FacialBlueprint,
  expression: ModularExpressionId,
  skinTone: SkinToneId,
  hairColor: HairColorId,
): string {
  const result = buildFaceAnatomyRender(blueprint, expression, skinTone, hairColor);
  const parts: string[] = [];

  for (const prim of result.primitives) {
    if (prim.kind === 'path') {
      const attrs = [
        `d="${prim.d}"`,
        `fill="${prim.fill ?? 'none'}"`,
        prim.fillOpacity !== undefined ? `fill-opacity="${prim.fillOpacity}"` : '',
        prim.stroke ? `stroke="${prim.stroke}"` : '',
        prim.strokeWidth !== undefined ? `stroke-width="${prim.strokeWidth}"` : '',
        prim.strokeOpacity !== undefined ? `stroke-opacity="${prim.strokeOpacity}"` : '',
        prim.lineCap ? `stroke-linecap="${prim.lineCap}"` : '',
        prim.lineJoin ? `stroke-linejoin="${prim.lineJoin}"` : '',
      ]
        .filter(Boolean)
        .join(' ');
      parts.push(`<path ${attrs}/>`);
    } else {
      const attrs = [
        `cx="${f(prim.cx)}"`,
        `cy="${f(prim.cy)}"`,
        `rx="${f(prim.rx)}"`,
        `ry="${f(prim.ry)}"`,
        prim.rotDeg ? `transform="rotate(${f(prim.rotDeg)} ${f(prim.cx)} ${f(prim.cy)})"` : '',
        `fill="${prim.fill ?? 'none'}"`,
        prim.fillOpacity !== undefined ? `fill-opacity="${prim.fillOpacity}"` : '',
        prim.stroke ? `stroke="${prim.stroke}"` : '',
        prim.strokeWidth !== undefined ? `stroke-width="${prim.strokeWidth}"` : '',
        prim.strokeOpacity !== undefined ? `stroke-opacity="${prim.strokeOpacity}"` : '',
      ]
        .filter(Boolean)
        .join(' ');
      parts.push(`<ellipse ${attrs}/>`);
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CANONICAL_PORTRAIT_WIDTH}" height="${CANONICAL_PORTRAIT_HEIGHT}" viewBox="0 0 ${CANONICAL_PORTRAIT_WIDTH} ${CANONICAL_PORTRAIT_HEIGHT}">${parts.join('')}</svg>`;
}
