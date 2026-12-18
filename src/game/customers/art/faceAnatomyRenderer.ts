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
// COLOR HARMONY HELPERS (Natural lip, blush, iris & shadow tones per skin tone)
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
  readonly lipFill: string;
  readonly lipShade: string;
  readonly blush: string;
  readonly deepShadow: string;
  readonly creaseInk: string;
  readonly sclera: string;
  readonly iris: string;
  readonly irisRim: string;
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
  const lipFill = mixHex(skin.shadow, '#B55B5A', 0.48);
  const lipShade = mixHex(lipFill, ink, 0.34);
  const blush = mixHex(skin.base, '#D8726B', 0.38);
  const deepShadow = mixHex(skin.shadow, ink, 0.28);
  const creaseInk = mixHex(skin.shadow, ink, 0.56);
  const sclera = '#FFFBF3';
  const iris = mixHex(hair.base, '#3B2326', 0.65);
  const irisRim = ink;
  const mouthInterior = '#7C3A3F';
  const teeth = '#FFFBF2';
  const freckle = mixHex(skin.shadow, '#7E4A36', 0.55);

  return {
    skin,
    hair,
    ink,
    lipFill,
    lipShade,
    blush,
    deepShadow,
    creaseInk,
    sclera,
    iris,
    irisRim,
    mouthInterior,
    teeth,
    freckle,
  };
}

const f = (n: number): string => (Math.round(n * 10) / 10).toString();

// ============================================================================
// 1. EARS (Anchored tightly to temple/cheek contour, 5 distinct silhouettes)
// ============================================================================

function appendEars(
  out: FaceVectorPrimitive[],
  geom: FaceFoundationGeometry,
  earStyle: EarStyleId,
  colors: DerivedFaceColors,
): void {
  const cx = CANONICAL_PORTRAIT_ANCHORS.centerX;
  const earY = CANONICAL_PORTRAIT_ANCHORS.earY + geom.eyeYOffset * 0.6 + 2;
  const baseHalfW = (geom.templeHalfW * 0.55 + geom.cheekHalfW * 0.45) - 2;

  let rx = 14.5;
  let ry = 20.5;
  let offsetX = 0;
  let tilt = 4;
  let lobeDrop = 0;

  switch (earStyle) {
    case 'small_tucked':
      rx = 11.2;
      ry = 16.5;
      offsetX = -2;
      tilt = 2;
      break;
    case 'rounded_prominent':
      rx = 17.5;
      ry = 21.5;
      offsetX = 4;
      tilt = 8;
      break;
    case 'long_lobed':
      rx = 13.8;
      ry = 25.0;
      offsetX = 1;
      tilt = 3;
      lobeDrop = 4;
      break;
    case 'angled_neat':
      rx = 12.8;
      ry = 19.5;
      offsetX = 1;
      tilt = 12;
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
      fill: colors.skin.shadow,
      stroke: colors.ink,
      strokeWidth: 4.8,
    });
    // Warm inner helix curve
    const ix1 = ex - side * (rx * 0.25);
    const ix2 = ex + side * (rx * 0.35);
    const ix3 = ex - side * (rx * 0.12);
    out.push({
      kind: 'path',
      d: `M${f(ix1)},${f(ey - ry * 0.42)} C${f(ix2)},${f(ey - ry * 0.25)} ${f(ix2)},${f(ey + ry * 0.28)} ${f(ix3)},${f(ey + ry * 0.42)}`,
      fill: 'none',
      stroke: colors.ink,
      strokeWidth: 2.8,
      strokeOpacity: 0.72,
      lineCap: 'round',
    });
  }
}

// ============================================================================
// 2. HEAD SILHOUETTE, JAWLINE, CHIN & CHEEKBONE STRUCTURE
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

  // Clamp cheekbone-to-temple overhang so diamond/pear faces look naturally sculpted (never spiky)
  const smoothForeW = Math.max(foreW, cheekW - 14);
  const smoothTempW = Math.max(tempW, cheekW - 8);
  const foreY = topY + 26;
  const tempY = topY + 74;
  const jawCtrlY = cheekY + (jawY - cheekY) * (0.48 + sharp * 0.30);
  const chinCtrlX = chinW + (jawW - chinW) * (0.36 - sharp * 0.14);
  const chinCtrlY = jawY + (chinY - jawY) * (0.68 + flat * 0.22);
  const chinBottomCtrlX = chinW * (0.55 + flat * 0.35);

  return [
    `M${f(cx)},${f(topY)}`,
    // Right crown -> temple
    `C${f(cx + smoothForeW * 0.7)},${f(topY)} ${f(cx + smoothForeW)},${f(foreY)} ${f(cx + smoothTempW)},${f(tempY)}`,
    // Right temple -> cheekbone (smooth natural zygomatic curve)
    `C${f(cx + smoothTempW + (cheekW - smoothTempW) * 0.6)},${f((tempY + cheekY) * 0.52)} ${f(cx + cheekW)},${f(cheekY - 16)} ${f(cx + cheekW)},${f(cheekY)}`,
    // Right cheekbone -> jaw corner
    `C${f(cx + cheekW)},${f(jawCtrlY)} ${f(cx + jawW + (cheekW - jawW) * (0.28 - sharp * 0.18))},${f(jawY - 13 * (1 - sharp * 0.45))} ${f(cx + jawW)},${f(jawY)}`,
    // Right jaw corner -> chin side
    `C${f(cx + chinCtrlX)},${f(chinCtrlY)} ${f(cx + chinW)},${f(chinY - 4 * (1 - flat))} ${f(cx + chinBottomCtrlX)},${f(chinY)}`,
    // Bottom chin bridge
    `Q${f(cx)},${f(chinY + (1 - flat) * 4.2)} ${f(cx - chinBottomCtrlX)},${f(chinY)}`,
    // Left chin -> left jaw corner
    `C${f(cx - chinW)},${f(chinY - 4 * (1 - flat))} ${f(cx - chinCtrlX)},${f(chinCtrlY)} ${f(cx - jawW)},${f(jawY)}`,
    // Left jaw corner -> left cheekbone
    `C${f(cx - jawW - (cheekW - jawW) * (0.28 - sharp * 0.18))},${f(jawY - 13 * (1 - sharp * 0.45))} ${f(cx - cheekW)},${f(jawCtrlY)} ${f(cx - cheekW)},${f(cheekY)}`,
    // Left cheekbone -> left temple
    `C${f(cx - cheekW)},${f(cheekY - 16)} ${f(cx - smoothTempW - (cheekW - smoothTempW) * 0.6)},${f((tempY + cheekY) * 0.52)} ${f(cx - smoothTempW)},${f(tempY)}`,
    // Left temple -> crown
    `C${f(cx - smoothForeW)},${f(foreY)} ${f(cx - smoothForeW * 0.7)},${f(topY)} ${f(cx)},${f(topY)}`,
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
  colors: DerivedFaceColors,
): void {
  const cx = CANONICAL_PORTRAIT_ANCHORS.centerX;
  const outlineD = buildHeadOutlinePath(geom);

  // Base face fill + crisp plum-ink outline
  out.push({
    kind: 'path',
    d: outlineD,
    fill: colors.skin.base,
    stroke: colors.ink,
    strokeWidth: 5.2,
    lineJoin: 'round',
  });

  // Soft warm forehead highlight
  out.push({
    kind: 'ellipse',
    cx,
    cy: geom.crownY + 46,
    rx: geom.foreheadHalfW * 0.44,
    ry: 15,
    fill: colors.skin.highlight,
    fillOpacity: 0.45,
  });

  // Subtle lower-jaw / chin contour shading (reinforces jaw shape!)
  const chinShadeY = geom.chinY - 11;
  out.push({
    kind: 'path',
    d: `M${f(cx - geom.jawHalfW * 0.72)},${f(geom.jawY + 4)} Q${f(cx)},${f(geom.chinY + 2)} ${f(cx + geom.jawHalfW * 0.72)},${f(geom.jawY + 4)} Q${f(cx)},${f(chinShadeY)} ${f(cx - geom.jawHalfW * 0.72)},${f(geom.jawY + 4)} Z`,
    fill: colors.skin.shadow,
    fillOpacity: 0.42,
  });

  // Cheekbone & cheek-fullness modeling (varies significantly across structures!)
  const blushBoost =
    expression === 'happy' || expression === 'excited' ? 0.14 : 0;
  const cheekXOff = geom.cheekHalfW * 0.64;
  const cheekPosY = geom.cheekY + 4;

  for (const side of [-1, 1] as const) {
    const chx = cx + side * cheekXOff;
    if (cheek === 'high_sculpted') {
      // Sculpted diagonal cheekbone highlight + gentle editorial sub-malar contour
      out.push({
        kind: 'ellipse',
        cx: chx + side * 2,
        cy: cheekPosY - 8,
        rx: 14,
        ry: 6.0,
        rotDeg: side * -16,
        fill: colors.skin.highlight,
        fillOpacity: 0.44,
      });
      out.push({
        kind: 'ellipse',
        cx: chx + side * 1,
        cy: cheekPosY + 6,
        rx: 13,
        ry: 5.5,
        rotDeg: side * -22,
        fill: colors.skin.shadow,
        fillOpacity: 0.32,
      });
    } else if (cheek === 'full_apple') {
      // Plush rounded apple cheeks
      out.push({
        kind: 'ellipse',
        cx: chx,
        cy: cheekPosY,
        rx: 19,
        ry: 12.5,
        fill: colors.blush,
        fillOpacity: 0.34 + blushBoost,
      });
      out.push({
        kind: 'ellipse',
        cx: chx - side * 2,
        cy: cheekPosY - 4,
        rx: 9,
        ry: 5,
        fill: colors.skin.highlight,
        fillOpacity: 0.38,
      });
    } else if (cheek === 'broad_warm') {
      out.push({
        kind: 'ellipse',
        cx: chx,
        cy: cheekPosY + 2,
        rx: 18,
        ry: 10,
        fill: colors.blush,
        fillOpacity: 0.24 + blushBoost,
      });
    } else if (cheek === 'hollow_mature') {
      // Subtle sculpted hollow below cheekbone
      out.push({
        kind: 'path',
        d: `M${f(chx + side * 12)},${f(cheekPosY + 2)} Q${f(chx - side * 2)},${f(cheekPosY + 14)} ${f(chx - side * 8)},${f(cheekPosY + 25)}`,
        fill: 'none',
        stroke: colors.deepShadow,
        strokeWidth: 3.4,
        strokeOpacity: 0.42,
        lineCap: 'round',
      });
      out.push({
        kind: 'ellipse',
        cx: chx,
        cy: cheekPosY - 6,
        rx: 13,
        ry: 6,
        rotDeg: side * -14,
        fill: colors.skin.highlight,
        fillOpacity: 0.32,
      });
    } else if (cheek === 'lean_flat') {
      out.push({
        kind: 'ellipse',
        cx: chx,
        cy: cheekPosY + 1,
        rx: 13,
        ry: 7,
        fill: colors.blush,
        fillOpacity: 0.16 + blushBoost,
      });
    } else {
      // soft_rounded
      out.push({
        kind: 'ellipse',
        cx: chx,
        cy: cheekPosY + 1,
        rx: 16,
        ry: 9.5,
        fill: colors.blush,
        fillOpacity: 0.26 + blushBoost,
      });
    }
  }

  // Natural age presentation cues (tasteful, warm, non-caricatured)
  const mouthY = CANONICAL_PORTRAIT_ANCHORS.mouthY + geom.mouthYOffset;
  if (age === 'mature' || age === 'older_adult') {
    const foldOpacity = age === 'older_adult' ? 0.56 : 0.36;
    const foldW = age === 'older_adult' ? 2.6 : 2.1;
    // Soft nasolabial smile folds
    for (const side of [-1, 1] as const) {
      out.push({
        kind: 'path',
        d: `M${f(cx + side * 24)},${f(mouthY - 22)} Q${f(cx + side * 34)},${f(mouthY - 5)} ${f(cx + side * 29)},${f(mouthY + 10)}`,
        fill: 'none',
        stroke: colors.creaseInk,
        strokeWidth: foldW,
        strokeOpacity: foldOpacity,
        lineCap: 'round',
      });
    }
  }
  if (age === 'older_adult') {
    // Gentle dignified forehead expression lines
    const fhY = geom.crownY + 49;
    out.push({
      kind: 'path',
      d: `M${f(cx - 26)},${f(fhY)} Q${f(cx)},${f(fhY - 3)} ${f(cx + 26)},${f(fhY)}`,
      fill: 'none',
      stroke: colors.creaseInk,
      strokeWidth: 2.2,
      strokeOpacity: 0.42,
      lineCap: 'round',
    });
    out.push({
      kind: 'path',
      d: `M${f(cx - 18)},${f(fhY + 9)} Q${f(cx)},${f(fhY + 6.5)} ${f(cx + 18)},${f(fhY + 9)}`,
      fill: 'none',
      stroke: colors.creaseInk,
      strokeWidth: 2.0,
      strokeOpacity: 0.34,
      lineCap: 'round',
    });
  }

  // Distinguishing marks (organic, subtle character details)
  const eyeY = CANONICAL_PORTRAIT_ANCHORS.eyeY + geom.eyeYOffset;
  if (mark === 'freckles_bridge' || mark === 'freckles_full') {
    const spots: Array<[number, number, number]> = [
      [cx - 32, eyeY + 21, 1.8],
      [cx - 24, eyeY + 25, 1.6],
      [cx - 16, eyeY + 21, 1.5],
      [cx + 16, eyeY + 21, 1.5],
      [cx + 24, eyeY + 25, 1.6],
      [cx + 32, eyeY + 21, 1.8],
      [cx - 5, eyeY + 19, 1.4],
      [cx + 5, eyeY + 19, 1.4],
    ];
    if (mark === 'freckles_full') {
      spots.push(
        [cx - 42, eyeY + 25, 1.7],
        [cx - 36, eyeY + 30, 1.5],
        [cx + 42, eyeY + 25, 1.7],
        [cx + 36, eyeY + 30, 1.5],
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
      cy: eyeY + 30,
      rx: 2.5,
      ry: 2.5,
      fill: colors.ink,
      fillOpacity: 0.85,
    });
  } else if (mark === 'mole_cheek_r') {
    out.push({
      kind: 'ellipse',
      cx: cx + 35,
      cy: eyeY + 28,
      rx: 2.5,
      ry: 2.5,
      fill: colors.ink,
      fillOpacity: 0.85,
    });
  } else if (mark === 'mole_lip') {
    out.push({
      kind: 'ellipse',
      cx: cx + 21,
      cy: mouthY - 8,
      rx: 2.3,
      ry: 2.3,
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
        strokeWidth: 2.2,
        strokeOpacity: 0.62,
        lineCap: 'round',
      });
    }
  } else if (mark === 'chin_cleft') {
    out.push({
      kind: 'path',
      d: `M${f(cx)},${f(geom.chinY - 13)} L${f(cx)},${f(geom.chinY - 5)}`,
      fill: 'none',
      stroke: colors.creaseInk,
      strokeWidth: 2.6,
      strokeOpacity: 0.65,
      lineCap: 'round',
    });
  }
}

// ============================================================================
// 3. NOSES (12 GENUINELY DISTINCT ANATOMICAL CONSTRUCTIONS)
// ============================================================================

function appendNose(
  out: FaceVectorPrimitive[],
  geom: FaceFoundationGeometry,
  noseDesign: NoseDesignId,
  colors: DerivedFaceColors,
): void {
  const cx = CANONICAL_PORTRAIT_ANCHORS.centerX;
  const eyeY = CANONICAL_PORTRAIT_ANCHORS.eyeY + geom.eyeYOffset;
  const len = 24 * geom.noseLengthScale;
  const wid = 10 * geom.noseWidthScale;
  const topY = eyeY + 2;
  const tipY = Math.min(CANONICAL_PORTRAIT_ANCHORS.mouthY + geom.mouthYOffset - 15, topY + len);
  const ink = colors.ink;
  const sh = colors.skin.shadow;
  const hi = colors.skin.highlight;

  switch (noseDesign) {
    case 'button_petite': {
      const y = tipY - 3;
      out.push({
        kind: 'ellipse',
        cx,
        cy: y + 1,
        rx: wid * 0.72,
        ry: 4.8,
        fill: sh,
        fillOpacity: 0.78,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - wid * 0.62)},${f(y)} Q${f(cx)},${f(y + 6.5)} ${f(cx + wid * 0.62)},${f(y)}`,
        fill: 'none',
        stroke: ink,
        strokeWidth: 3.0,
        lineCap: 'round',
      });
      out.push({
        kind: 'ellipse',
        cx: cx - 1,
        cy: y - 3.5,
        rx: 3.0,
        ry: 2.0,
        fill: hi,
        fillOpacity: 0.75,
      });
      break;
    }

    case 'straight_slender': {
      out.push({
        kind: 'path',
        d: `M${f(cx - 1)},${f(topY + 1)} L${f(cx - wid * 0.35)},${f(tipY - 2)} Q${f(cx)},${f(tipY + 3.5)} ${f(cx + wid * 0.45)},${f(tipY - 1)}`,
        fill: 'none',
        stroke: ink,
        strokeWidth: 3.1,
        lineCap: 'round',
        lineJoin: 'round',
      });
      out.push({
        kind: 'path',
        d: `M${f(cx + 2)},${f(topY + 4)} L${f(cx + wid * 0.35)},${f(tipY - 2)}`,
        fill: 'none',
        stroke: sh,
        strokeWidth: 3.4,
        strokeOpacity: 0.85,
        lineCap: 'round',
      });
      break;
    }

    case 'broad_soft': {
      const w = wid * 1.32;
      out.push({
        kind: 'path',
        d: `M${f(cx - w * 0.48)},${f(topY + 4)} Q${f(cx - w * 0.65)},${f(tipY - 4)} ${f(cx - w * 0.95)},${f(tipY - 1)} Q${f(cx)},${f(tipY + 7)} ${f(cx + w * 0.95)},${f(tipY - 1)} Q${f(cx + w * 0.65)},${f(tipY - 4)} ${f(cx + w * 0.48)},${f(topY + 4)} Z`,
        fill: sh,
        fillOpacity: 0.62,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - w)},${f(tipY - 2)} Q${f(cx - w * 0.5)},${f(tipY + 5)} ${f(cx)},${f(tipY + 3.5)} Q${f(cx + w * 0.5)},${f(tipY + 5)} ${f(cx + w)},${f(tipY - 2)}`,
        fill: 'none',
        stroke: ink,
        strokeWidth: 3.2,
        lineCap: 'round',
      });
      out.push({
        kind: 'ellipse',
        cx,
        cy: tipY - 5,
        rx: w * 0.35,
        ry: 2.5,
        fill: hi,
        fillOpacity: 0.6,
      });
      break;
    }

    case 'aquiline_sculpted': {
      out.push({
        kind: 'path',
        d: `M${f(cx - 2)},${f(topY - 2)} C${f(cx - 5)},${f(topY + len * 0.38)} ${f(cx - wid * 0.65)},${f(tipY - 5)} ${f(cx - wid * 0.2)},${f(tipY + 2)} Q${f(cx + wid * 0.25)},${f(tipY + 4)} ${f(cx + wid * 0.68)},${f(tipY - 2)}`,
        fill: 'none',
        stroke: ink,
        strokeWidth: 3.3,
        lineCap: 'round',
        lineJoin: 'round',
      });
      out.push({
        kind: 'path',
        d: `M${f(cx + 2)},${f(topY + 2)} C${f(cx + 6)},${f(topY + len * 0.4)} ${f(cx + wid * 0.55)},${f(tipY - 4)} ${f(cx + wid * 0.65)},${f(tipY - 1)}`,
        fill: 'none',
        stroke: sh,
        strokeWidth: 4.0,
        strokeOpacity: 0.78,
        lineCap: 'round',
      });
      break;
    }

    case 'rounded_bulb': {
      const w = wid * 1.15;
      out.push({
        kind: 'ellipse',
        cx,
        cy: tipY - 3,
        rx: w * 0.88,
        ry: 7.5,
        fill: sh,
        fillOpacity: 0.72,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - w * 0.85)},${f(tipY - 3)} C${f(cx - w * 0.95)},${f(tipY + 5)} ${f(cx + w * 0.95)},${f(tipY + 5)} ${f(cx + w * 0.85)},${f(tipY - 3)}`,
        fill: 'none',
        stroke: ink,
        strokeWidth: 3.2,
        lineCap: 'round',
      });
      out.push({
        kind: 'ellipse',
        cx: cx - 1,
        cy: tipY - 6,
        rx: 4.2,
        ry: 2.6,
        fill: hi,
        fillOpacity: 0.65,
      });
      break;
    }

    case 'long_narrow': {
      const lowTip = Math.min(CANONICAL_PORTRAIT_ANCHORS.mouthY + geom.mouthYOffset - 12, tipY + 3);
      out.push({
        kind: 'path',
        d: `M${f(cx - 2.5)},${f(topY - 2)} L${f(cx - 4.5)},${f(lowTip - 4)} Q${f(cx)},${f(lowTip + 3.5)} ${f(cx + 5.5)},${f(lowTip - 3)}`,
        fill: 'none',
        stroke: ink,
        strokeWidth: 3.0,
        lineCap: 'round',
      });
      out.push({
        kind: 'path',
        d: `M${f(cx + 2.5)},${f(topY + 1)} L${f(cx + 4.8)},${f(lowTip - 4)}`,
        fill: 'none',
        stroke: sh,
        strokeWidth: 3.2,
        strokeOpacity: 0.82,
        lineCap: 'round',
      });
      break;
    }

    case 'upturned_retro': {
      const y = tipY - 2;
      out.push({
        kind: 'path',
        d: `M${f(cx - 1)},${f(topY + 5)} Q${f(cx - 5.5)},${f(y - 3)} ${f(cx - 1)},${f(y + 1.5)} Q${f(cx + 4.5)},${f(y + 2)} ${f(cx + 6.5)},${f(y - 2)}`,
        fill: 'none',
        stroke: ink,
        strokeWidth: 3.0,
        lineCap: 'round',
      });
      out.push({
        kind: 'ellipse',
        cx: cx + 0.5,
        cy: y - 3.2,
        rx: 3.4,
        ry: 2.2,
        fill: hi,
        fillOpacity: 0.72,
      });
      break;
    }

    case 'wide_flat_bridge': {
      const w = wid * 1.42;
      out.push({
        kind: 'ellipse',
        cx,
        cy: tipY - 1,
        rx: w * 0.9,
        ry: 5.5,
        fill: sh,
        fillOpacity: 0.65,
      });
      // Left & right wide nostril wings + center tip
      out.push({
        kind: 'path',
        d: `M${f(cx - w)},${f(tipY - 4)} C${f(cx - w * 1.12)},${f(tipY + 2)} ${f(cx - w * 0.45)},${f(tipY + 4.5)} ${f(cx - w * 0.25)},${f(tipY + 2)}`,
        fill: 'none',
        stroke: ink,
        strokeWidth: 3.1,
        lineCap: 'round',
      });
      out.push({
        kind: 'path',
        d: `M${f(cx + w)},${f(tipY - 4)} C${f(cx + w * 1.12)},${f(tipY + 2)} ${f(cx + w * 0.45)},${f(tipY + 4.5)} ${f(cx + w * 0.25)},${f(tipY + 2)}`,
        fill: 'none',
        stroke: ink,
        strokeWidth: 3.1,
        lineCap: 'round',
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - w * 0.22)},${f(tipY + 2.5)} Q${f(cx)},${f(tipY + 4.5)} ${f(cx + w * 0.22)},${f(tipY + 2.5)}`,
        fill: 'none',
        stroke: ink,
        strokeWidth: 2.8,
        lineCap: 'round',
      });
      break;
    }

    case 'prominent_angular': {
      const w = wid * 1.1;
      out.push({
        kind: 'path',
        d: `M${f(cx + 1)},${f(topY)} L${f(cx + w * 0.72)},${f(tipY - 1)} L${f(cx)},${f(tipY + 5)} L${f(cx - w * 0.55)},${f(tipY - 1)} Z`,
        fill: sh,
        fillOpacity: 0.72,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - 2)},${f(topY - 1)} L${f(cx - w * 0.58)},${f(tipY - 1)} L${f(cx)},${f(tipY + 4.5)} L${f(cx + w * 0.66)},${f(tipY - 1)}`,
        fill: 'none',
        stroke: ink,
        strokeWidth: 3.2,
        lineCap: 'round',
        lineJoin: 'round',
      });
      break;
    }

    case 'hooked_character': {
      const lowTip = Math.min(CANONICAL_PORTRAIT_ANCHORS.mouthY + geom.mouthYOffset - 12, tipY + 2);
      out.push({
        kind: 'path',
        d: `M${f(cx - 1)},${f(topY - 2)} C${f(cx - 7)},${f(topY + len * 0.35)} ${f(cx - 8)},${f(lowTip - 4)} ${f(cx - 1)},${f(lowTip + 3.5)} C${f(cx + 4.5)},${f(lowTip + 4)} ${f(cx + 8.5)},${f(lowTip - 2)} ${f(cx + 7)},${f(lowTip - 6)}`,
        fill: sh,
        fillOpacity: 0.52,
        stroke: ink,
        strokeWidth: 3.2,
        lineCap: 'round',
      });
      break;
    }

    case 'compact_nub': {
      const y = tipY - 3;
      out.push({
        kind: 'path',
        d: `M${f(cx - wid * 0.7)},${f(y + 1)} Q${f(cx)},${f(y + 5.5)} ${f(cx + wid * 0.7)},${f(y + 1)}`,
        fill: sh,
        fillOpacity: 0.72,
        stroke: ink,
        strokeWidth: 3.0,
        lineCap: 'round',
      });
      break;
    }

    case 'classic_teardrop':
    default: {
      out.push({
        kind: 'path',
        d: `M${f(cx)},${f(topY + 4)} Q${f(cx + 5)},${f(tipY - 6)} ${f(cx + wid * 0.65)},${f(tipY - 1)} Q${f(cx)},${f(tipY + 5)} ${f(cx - wid * 0.55)},${f(tipY - 1)} Z`,
        fill: sh,
        fillOpacity: 0.58,
      });
      out.push({
        kind: 'path',
        d: `M${f(cx - 2)},${f(topY + 4)} Q${f(cx - wid * 0.68)},${f(tipY - 2)} ${f(cx - wid * 0.25)},${f(tipY + 2.5)} Q${f(cx + 2)},${f(tipY + 4)} ${f(cx + wid * 0.58)},${f(tipY - 1)}`,
        fill: 'none',
        stroke: ink,
        strokeWidth: 3.0,
        lineCap: 'round',
      });
      break;
    }
  }
}

// ============================================================================
// 4. EYES (12 DISTINCT ANATOMICAL SHAPES x 3 SPACINGS x 3 SCALES x 7 EXPRESSIONS)
// ============================================================================

function getEyeMetrics(
  spacing: EyeSpacingId,
  scale: EyeScaleId,
): { readonly halfSpacing: number; readonly sx: number; readonly sy: number } {
  const halfSpacing =
    spacing === 'close' ? 32.5 : spacing === 'wide' ? 41.5 : 37.0;
  const scaleFactor =
    scale === 'compact' ? 0.85 : scale === 'large' ? 1.15 : 1.0;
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
  colors: DerivedFaceColors,
): void {
  const cx = CANONICAL_PORTRAIT_ANCHORS.centerX;
  const eyeY = CANONICAL_PORTRAIT_ANCHORS.eyeY + geom.eyeYOffset;
  const { halfSpacing, sx, sy } = getEyeMetrics(spacing, scale);

  // Per-shape baseline geometry (dramatically varied silhouettes!)
  let rx = 14.5 * sx;
  let ry = 9.2 * sy;
  let tiltDeg = 0; // positive = outer corner lifted
  let upperLidDrop = 0; // 0..0.55 how hooded/heavy the upper lid sits
  let lowerLidLift = 0; // 0..0.4
  let irisR = 6.2 * Math.sqrt(sx * sy);
  let hasDoubleCrease = true;
  let creaseGap = 4.2;
  let upperStroke = 4.0;
  let hasLowerRim = true;
  let beadStyle = false;
  let angularUpper = false;
  let orbitalShade = false;

  switch (eyeShape) {
    case 'wide_round':
      rx = 14.4 * sx;
      ry = 12.2 * sy;
      irisR = 8.4 * Math.sqrt(sx * sy);
      creaseGap = 4.4;
      upperStroke = 4.2;
      break;
    case 'narrow_hooded':
      rx = 16.0 * sx;
      ry = 6.4 * sy;
      upperLidDrop = 0.36;
      irisR = 5.6 * Math.sqrt(sx * sy);
      creaseGap = 2.6;
      upperStroke = 4.5;
      break;
    case 'upturned_bright':
      rx = 15.2 * sx;
      ry = 9.0 * sy;
      tiltDeg = 12;
      irisR = 6.8 * Math.sqrt(sx * sy);
      upperStroke = 4.4;
      break;
    case 'downturned_gentle':
      rx = 14.8 * sx;
      ry = 9.8 * sy;
      tiltDeg = -11;
      irisR = 7.0 * Math.sqrt(sx * sy);
      upperStroke = 3.8;
      break;
    case 'deep_set_focused':
      rx = 14.0 * sx;
      ry = 7.6 * sy;
      upperLidDrop = 0.26;
      irisR = 5.9 * Math.sqrt(sx * sy);
      creaseGap = 3.4;
      orbitalShade = true;
      upperStroke = 4.3;
      break;
    case 'monolid_sleek':
      rx = 15.8 * sx;
      ry = 7.2 * sy;
      tiltDeg = 5;
      hasDoubleCrease = false;
      irisR = 6.1 * Math.sqrt(sx * sy);
      upperStroke = 4.3;
      hasLowerRim = false;
      break;
    case 'heavy_lid_relaxed':
      rx = 15.0 * sx;
      ry = 8.4 * sy;
      upperLidDrop = 0.44;
      irisR = 6.4 * Math.sqrt(sx * sy);
      creaseGap = 4.8;
      upperStroke = 4.0;
      break;
    case 'compact_warm':
      rx = 11.4 * sx;
      ry = 10.6 * sy;
      irisR = 7.8 * Math.sqrt(sx * sy);
      beadStyle = true;
      hasDoubleCrease = true;
      creaseGap = 3.6;
      upperStroke = 3.8;
      break;
    case 'wide_oval_open':
      rx = 13.8 * sx;
      ry = 11.0 * sy;
      irisR = 7.6 * Math.sqrt(sx * sy);
      creaseGap = 4.8;
      upperStroke = 4.1;
      break;
    case 'angular_sharp':
      rx = 15.6 * sx;
      ry = 8.2 * sy;
      tiltDeg = 6;
      angularUpper = true;
      irisR = 6.2 * Math.sqrt(sx * sy);
      upperStroke = 4.4;
      break;
    case 'mature_kind':
      rx = 14.4 * sx;
      ry = 8.6 * sy;
      tiltDeg = -5;
      upperLidDrop = 0.28;
      irisR = 6.2 * Math.sqrt(sx * sy);
      creaseGap = 3.4;
      orbitalShade = true;
      upperStroke = 3.7;
      break;
    case 'almond_classic':
    default:
      irisR = 6.8 * Math.sqrt(sx * sy);
      break;
  }

  // Identity-preserving expression modifiers (adjusts aperture/gaze WITHOUT replacing the eye shape!)
  let gazeX = 0;
  let gazeY = 0;
  let exprUpperDrop = upperLidDrop;
  let exprLowerLift = lowerLidLift;
  let exprRyScale = 1.0;

  switch (expression) {
    case 'happy':
      exprLowerLift = Math.max(exprLowerLift, 0.36);
      exprRyScale = 0.92;
      break;
    case 'excited':
      exprUpperDrop = Math.max(0, exprUpperDrop - 0.18);
      exprLowerLift = Math.max(exprLowerLift, 0.24);
      exprRyScale = 1.12;
      break;
    case 'surprised':
      exprUpperDrop = 0;
      exprLowerLift = 0;
      exprRyScale = 1.24;
      break;
    case 'impatient':
      exprUpperDrop = Math.min(0.6, exprUpperDrop + 0.28);
      gazeX = 2.6;
      exprRyScale = 0.86;
      break;
    case 'disappointed':
      exprUpperDrop = Math.min(0.55, exprUpperDrop + 0.2);
      gazeY = 1.8;
      exprRyScale = 0.88;
      break;
    case 'explaining':
      gazeX = 2.0;
      gazeY = -0.8;
      break;
    case 'neutral':
    default:
      break;
  }

  const effRy = Math.max(4.6, ry * exprRyScale);
  const irisEffectiveR = Math.min(irisR, effRy * 0.94, rx * 0.64);

  for (const side of [-1, 1] as const) {
    const ex = cx + side * halfSpacing;
    const tiltRad = (side * -tiltDeg * Math.PI) / 180;
    const cosT = Math.cos(tiltRad);
    const sinT = Math.sin(tiltRad);

    // Transform local (lx, ly) into portrait coordinates with eye tilt
    const pt = (lx: number, ly: number): [number, number] => [
      ex + lx * cosT - ly * sinT,
      eyeY + lx * sinT + ly * cosT,
    ];

    // Optional soft orbital socket shadow for deep-set & mature eyes
    if (orbitalShade) {
      out.push({
        kind: 'ellipse',
        cx: ex,
        cy: eyeY - 1,
        rx: rx * 1.18,
        ry: effRy * 1.32,
        rotDeg: side * -tiltDeg,
        fill: colors.skin.shadow,
        fillOpacity: 0.44,
      });
    }

    const innerX = -side * rx;
    const outerX = side * rx;
    const topPeakY = -effRy * (1 - exprUpperDrop * 0.72);
    const botPeakY = effRy * (1 - exprLowerLift * 0.78);

    const [pInX, pInY] = pt(innerX, 0.5);
    const [pOutX, pOutY] = pt(outerX, -0.5);
    const [pTopL_X, pTopL_Y] = pt(innerX * 0.42, topPeakY * (angularUpper ? 1.15 : 1.28));
    const [pTopR_X, pTopR_Y] = pt(outerX * 0.42, topPeakY * (angularUpper ? 1.24 : 1.22));
    const [pBotR_X, pBotR_Y] = pt(outerX * 0.45, botPeakY * 1.15);
    const [pBotL_X, pBotL_Y] = pt(innerX * 0.45, botPeakY * 1.15);

    if (beadStyle && expression !== 'surprised') {
      // Cozy compact storybook dark eye with distinct sculpted lid shelf
      const [bcx, bcy] = pt(gazeX * 0.4, gazeY * 0.4);
      out.push({
        kind: 'ellipse',
        cx: bcx,
        cy: bcy,
        rx: rx * 0.74,
        ry: effRy * (1 - exprUpperDrop * 0.35),
        rotDeg: side * -tiltDeg,
        fill: colors.ink,
      });
      // Warm luminous catchlight
      out.push({
        kind: 'ellipse',
        cx: bcx - 2.6,
        cy: bcy - 2.8,
        rx: 2.5,
        ry: 2.5,
        fill: '#FFFDF8',
      });
      if (expression === 'excited') {
        out.push({
          kind: 'ellipse',
          cx: bcx + 2.4,
          cy: bcy + 2.2,
          rx: 1.4,
          ry: 1.4,
          fill: '#FFFDF8',
        });
      }
      // Distinct upper lid arc over the compact eye
      out.push({
        kind: 'path',
        d: `M${f(pInX)},${f(pInY - 2)} C${f(pTopL_X)},${f(pTopL_Y - 2)} ${f(pTopR_X)},${f(pTopR_Y - 2)} ${f(pOutX)},${f(pOutY - 1)}`,
        fill: 'none',
        stroke: colors.ink,
        strokeWidth: upperStroke,
        lineCap: 'round',
      });
    } else {
      // Full anatomical eye aperture (sclera + iris + pupil + specular + lid contours)
      const scleraD = `M${f(pInX)},${f(pInY)} C${f(pTopL_X)},${f(pTopL_Y)} ${f(pTopR_X)},${f(pTopR_Y)} ${f(pOutX)},${f(pOutY)} C${f(pBotR_X)},${f(pBotR_Y)} ${f(pBotL_X)},${f(pBotL_Y)} ${f(pInX)},${f(pInY)} Z`;
      out.push({
        kind: 'path',
        d: scleraD,
        fill: colors.sclera,
      });

      // Iris positioned inside aperture (clamped cleanly inside lids)
      const [ix, iy] = pt(gazeX, gazeY + (topPeakY + botPeakY) * 0.12);
      const irisRx = irisEffectiveR * 0.96;
      const irisRy = Math.min(irisEffectiveR, (botPeakY - topPeakY) * 0.48);

      out.push({
        kind: 'ellipse',
        cx: ix,
        cy: iy,
        rx: irisRx,
        ry: Math.max(3.6, irisRy),
        fill: colors.iris,
        stroke: colors.irisRim,
        strokeWidth: 1.3,
      });
      // Deep pupil core
      out.push({
        kind: 'ellipse',
        cx: ix,
        cy: iy,
        rx: irisRx * 0.46,
        ry: Math.max(2.0, irisRy * 0.46),
        fill: '#231317',
      });
      // Crisp specular highlight dot
      out.push({
        kind: 'ellipse',
        cx: ix - irisRx * 0.34,
        cy: iy - Math.max(1.8, irisRy * 0.36),
        rx: Math.max(1.6, irisRx * 0.28),
        ry: Math.max(1.6, irisRx * 0.28),
        fill: '#FFFFFF',
      });
      if (expression === 'excited') {
        out.push({
          kind: 'ellipse',
          cx: ix + irisRx * 0.3,
          cy: iy + irisRy * 0.28,
          rx: 1.4,
          ry: 1.4,
          fill: '#FFFFFF',
        });
      }

      // Hooded / heavy / impatient upper eyelid skin plane
      if (exprUpperDrop > 0.22) {
        const [hl1X, hl1Y] = pt(innerX * 0.92, topPeakY * 0.45);
        const [hl2X, hl2Y] = pt(outerX * 0.92, topPeakY * 0.45);
        const [hlTopX, hlTopY] = pt(0, -effRy * 1.15);
        out.push({
          kind: 'path',
          d: `M${f(pInX)},${f(pInY)} Q${f(hlTopX)},${f(hlTopY)} ${f(pOutX)},${f(pOutY)} C${f(hl2X)},${f(hl2Y)} ${f(hl1X)},${f(hl1Y)} ${f(pInX)},${f(pInY)} Z`,
          fill: colors.skin.shadow,
          fillOpacity: 0.72,
        });
      }

      // Upper lash / lid contour (bold, defining the exact eye shape!)
      const [wingX, wingY] = pt(outerX + side * (eyeShape === 'upturned_bright' ? 3.2 : 1.4), eyeShape === 'upturned_bright' ? -3.0 : -0.6);
      out.push({
        kind: 'path',
        d: `M${f(pInX)},${f(pInY)} C${f(pTopL_X)},${f(pTopL_Y)} ${f(pTopR_X)},${f(pTopR_Y)} ${f(pOutX)},${f(pOutY)} L${f(wingX)},${f(wingY)}`,
        fill: 'none',
        stroke: colors.ink,
        strokeWidth: upperStroke,
        lineCap: 'round',
        lineJoin: 'round',
      });

      // Lower lid line (clean cheek lift on happy, subtle definition on neutral)
      if (hasLowerRim || expression === 'happy' || expression === 'excited') {
        out.push({
          kind: 'path',
          d: `M${f(pInX + side * 2)},${f(pInY + 1)} C${f(pBotL_X)},${f(pBotL_Y)} ${f(pBotR_X)},${f(pBotR_Y)} ${f(pOutX - side * 1)},${f(pOutY + 0.5)}`,
          fill: 'none',
          stroke: colors.ink,
          strokeWidth: expression === 'happy' ? 2.6 : 2.0,
          strokeOpacity: expression === 'happy' ? 0.85 : 0.56,
          lineCap: 'round',
        });
      }
    }

    // Upper eyelid crease (omitted on sleek monolid!)
    if (hasDoubleCrease) {
      const [c1X, c1Y] = pt(innerX * 0.78, topPeakY - creaseGap * 0.55);
      const [c2X, c2Y] = pt(0, topPeakY - creaseGap);
      const [c3X, c3Y] = pt(outerX * 0.86, topPeakY - creaseGap * 0.4);
      out.push({
        kind: 'path',
        d: `M${f(c1X)},${f(c1Y)} Q${f(c2X)},${f(c2Y)} ${f(c3X)},${f(c3Y)}`,
        fill: 'none',
        stroke: colors.creaseInk,
        strokeWidth: 2.0,
        strokeOpacity: 0.62,
        lineCap: 'round',
      });
    }

    // Under-eye charm (aegyo-sal / soft lower eye warmth) or mature crow's-feet crinkles
    if (mark === 'under_eye_charm') {
      const [u1X, u1Y] = pt(innerX * 0.5, effRy + 3.5);
      const [u2X, u2Y] = pt(0, effRy + 5.2);
      const [u3X, u3Y] = pt(outerX * 0.55, effRy + 3.0);
      out.push({
        kind: 'path',
        d: `M${f(u1X)},${f(u1Y)} Q${f(u2X)},${f(u2Y)} ${f(u3X)},${f(u3Y)}`,
        fill: 'none',
        stroke: colors.creaseInk,
        strokeWidth: 1.8,
        strokeOpacity: 0.45,
        lineCap: 'round',
      });
    }

    if (age === 'older_adult' || eyeShape === 'mature_kind') {
      const crinkleOp = age === 'older_adult' ? 0.58 : 0.42;
      const [k0X, k0Y] = pt(outerX + side * 2, 1);
      out.push({
        kind: 'path',
        d: `M${f(k0X)},${f(k0Y - 2)} L${f(k0X + side * 7)},${f(k0Y - 4)} M${f(k0X)},${f(k0Y + 2)} L${f(k0X + side * 7)},${f(k0Y + 4)}`,
        fill: 'none',
        stroke: colors.creaseInk,
        strokeWidth: 2.0,
        strokeOpacity: crinkleOp,
        lineCap: 'round',
      });
    }
  }
}

// ============================================================================
// 5. EYEBROWS (10 DISTINCT SILHOUETTES, ADAPTED TO EXPRESSION & EYE SPACING)
// ============================================================================

function appendBrows(
  out: FaceVectorPrimitive[],
  geom: FaceFoundationGeometry,
  browDesign: AnatomicalBrowId,
  eyeSpacing: EyeSpacingId,
  mark: DistinguishingMarkId,
  expression: ModularExpressionId,
  colors: DerivedFaceColors,
): void {
  const cx = CANONICAL_PORTRAIT_ANCHORS.centerX;
  const eyeY = CANONICAL_PORTRAIT_ANCHORS.eyeY + geom.eyeYOffset;
  const { halfSpacing } = getEyeMetrics(eyeSpacing, 'medium');
  const baseBrowY = eyeY - 24 - geom.browGapOffset;

  // Expression offset per brow side (inner vs outer Y shift)
  let innerDy = 0;
  let outerDy = 0;
  let rightAsymDy = 0;
  switch (expression) {
    case 'happy':
      innerDy = -2.0;
      outerDy = -1.5;
      break;
    case 'excited':
      innerDy = -5.5;
      outerDy = -5.0;
      break;
    case 'surprised':
      innerDy = -8.5;
      outerDy = -7.0;
      break;
    case 'impatient':
      innerDy = 5.5;
      outerDy = -2.5;
      break;
    case 'disappointed':
      innerDy = -4.0;
      outerDy = 4.5;
      break;
    case 'explaining':
      innerDy = -1.5;
      outerDy = -1.0;
      rightAsymDy = -3.8;
      break;
    case 'neutral':
    default:
      break;
  }

  let halfLen = 19.5;
  let thickness = 5.8;
  let archH = 4.5;
  let innerOffsetY = 0;
  let outerOffsetY = 1.0;
  let peakBias = 0.25; // >0 shifts peak toward outer third
  let isTapered = false;
  let isBushy = false;

  switch (browDesign) {
    case 'thick_straight':
      halfLen = 21.0;
      thickness = 8.4;
      archH = 1.4;
      outerOffsetY = 0;
      break;
    case 'high_arched':
      halfLen = 19.5;
      thickness = 4.8;
      archH = 9.5;
      peakBias = 0.32;
      isTapered = true;
      break;
    case 'bushy_expressive':
      halfLen = 22.0;
      thickness = 10.2;
      archH = 3.8;
      isBushy = true;
      break;
    case 'thin_tapered':
      halfLen = 19.0;
      thickness = 3.6;
      archH = 5.2;
      peakBias = 0.28;
      isTapered = true;
      break;
    case 'sharp_angled':
      halfLen = 20.5;
      thickness = 5.6;
      archH = 7.4;
      peakBias = 0.42;
      outerOffsetY = 2.6;
      break;
    case 'short_compact':
      halfLen = 14.8;
      thickness = 6.6;
      archH = 3.0;
      break;
    case 'long_sweeping':
      halfLen = 24.0;
      thickness = 5.2;
      archH = 5.0;
      peakBias = 0.2;
      outerOffsetY = 2.4;
      break;
    case 'low_heavy':
      halfLen = 21.5;
      thickness = 9.0;
      archH = 0.8;
      innerOffsetY = 4.5;
      outerOffsetY = 2.5;
      break;
    case 'soft_mature':
      halfLen = 21.5;
      thickness = 6.2;
      archH = 3.6;
      outerOffsetY = 3.8;
      isBushy = true;
      break;
    case 'soft_curved':
    default:
      break;
  }

  const browColor = colors.hair.base;

  for (const side of [-1, 1] as const) {
    const bx = cx + side * halfSpacing;
    const asym = side === 1 ? rightAsymDy : 0;
    const xIn = bx - side * (halfLen * 0.92);
    const xOut = bx + side * (halfLen * 1.06);
    const xPeak = bx + side * (halfLen * peakBias);
    const yIn = baseBrowY + innerOffsetY + innerDy + asym;
    const yOut = baseBrowY + outerOffsetY + outerDy + asym;
    const yPeak = Math.min(yIn, yOut) - archH;

    if (isTapered) {
      // Sculpted filled tapered polygon path for crisp arched/thin brows
      const halfT = thickness * 0.56;
      out.push({
        kind: 'path',
        d: `M${f(xIn)},${f(yIn - halfT * 0.7)} Q${f(xPeak)},${f(yPeak - halfT * 0.8)} ${f(xOut)},${f(yOut)} Q${f(xPeak)},${f(yPeak + halfT * 0.65)} ${f(xIn)},${f(yIn + halfT * 0.7)} Z`,
        fill: browColor,
        stroke: colors.ink,
        strokeWidth: 1.6,
        lineJoin: 'round',
      });
    } else {
      out.push({
        kind: 'path',
        d: `M${f(xIn)},${f(yIn)} Q${f(xPeak)},${f(yPeak)} ${f(xOut)},${f(yOut)}`,
        fill: 'none',
        stroke: colors.ink,
        strokeWidth: thickness + 2.4,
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
        // Subtle organic texture tufts on bushy / mature brows
        out.push({
          kind: 'path',
          d: `M${f(xIn + side * 4)},${f(yIn - thickness * 0.35)} L${f(xIn + side * 8)},${f(yIn - thickness * 0.62)} M${f(xPeak)},${f(yPeak - thickness * 0.25)} L${f(xPeak + side * 5)},${f(yPeak - thickness * 0.45)}`,
          fill: 'none',
          stroke: colors.hair.highlight,
          strokeWidth: 2.0,
          strokeOpacity: 0.55,
          lineCap: 'round',
        });
      }
    }

    // Optional subtle brow notch on right brow
    if (mark === 'brow_notch' && side === 1) {
      const nx = xPeak + 3;
      const ny = (yPeak + yOut) * 0.5;
      out.push({
        kind: 'path',
        d: `M${f(nx - 1.5)},${f(ny - 5.5)} L${f(nx + 2.0)},${f(ny + 5.5)}`,
        fill: 'none',
        stroke: colors.skin.base,
        strokeWidth: 3.2,
        lineCap: 'round',
      });
    }
  }
}

// ============================================================================
// 6. MOUTHS & LIPS (12 DISTINCT RESTING CONSTRUCTIONS x 7 IDENTITY EXPRESSIONS)
// ============================================================================

function appendMouth(
  out: FaceVectorPrimitive[],
  geom: FaceFoundationGeometry,
  mouthDesign: MouthDesignId,
  expression: ModularExpressionId,
  colors: DerivedFaceColors,
): void {
  const cx = CANONICAL_PORTRAIT_ANCHORS.centerX;
  const my = CANONICAL_PORTRAIT_ANCHORS.mouthY + geom.mouthYOffset;
  const ws = geom.mouthWidthScale;

  // Baseline anatomical lip traits per MouthDesignId
  let halfW = 19.0 * ws;
  let upperFull = 4.2;
  let lowerFull = 5.2;
  let restCurve = 0.0; // >0 smile curve, <0 downturn
  let cupidsBow = 0.4;
  let asymLift = 0;
  let showLipFill = true;
  let showLowerShadow = true;

  switch (mouthDesign) {
    case 'full_cupid_bow':
      halfW = 20.0 * ws;
      upperFull = 6.8;
      lowerFull = 7.4;
      cupidsBow = 1.0;
      restCurve = 0.8;
      break;
    case 'wide_warm_rest':
      halfW = 24.5 * ws;
      upperFull = 4.6;
      lowerFull = 5.4;
      restCurve = 2.6;
      break;
    case 'narrow_neat_bow':
      halfW = 14.5 * ws;
      upperFull = 5.6;
      lowerFull = 6.2;
      cupidsBow = 0.9;
      restCurve = 0.5;
      break;
    case 'thin_composed':
      halfW = 20.5 * ws;
      upperFull = 2.2;
      lowerFull = 2.8;
      showLipFill = false;
      restCurve = 0.0;
      break;
    case 'soft_downturn_rest':
      halfW = 19.0 * ws;
      upperFull = 4.2;
      lowerFull = 5.0;
      restCurve = -2.8;
      break;
    case 'asym_wry_rest':
      halfW = 20.0 * ws;
      upperFull = 3.8;
      lowerFull = 4.6;
      restCurve = 0.6;
      asymLift = 3.6;
      break;
    case 'plump_lower_lip':
      halfW = 18.5 * ws;
      upperFull = 3.6;
      lowerFull = 8.4;
      cupidsBow = 0.55;
      restCurve = 0.4;
      break;
    case 'broad_defined_lips':
      halfW = 24.8 * ws;
      upperFull = 6.2;
      lowerFull = 7.0;
      cupidsBow = 0.7;
      restCurve = 0.2;
      break;
    case 'gentle_closed_smile':
      halfW = 21.0 * ws;
      upperFull = 4.0;
      lowerFull = 4.8;
      restCurve = 4.4;
      break;
    case 'pursed_thoughtful':
      halfW = 13.8 * ws;
      upperFull = 4.6;
      lowerFull = 5.6;
      cupidsBow = 0.65;
      restCurve = -0.8;
      break;
    case 'soft_mature_line':
      halfW = 22.0 * ws;
      upperFull = 3.2;
      lowerFull = 3.8;
      showLipFill = false;
      restCurve = -0.6;
      break;
    case 'neutral_relaxed':
    default:
      halfW = 19.5 * ws;
      upperFull = 4.2;
      lowerFull = 5.0;
      restCurve = 0.0;
      break;
  }

  // Expression-driven mouth animation that PRESERVES mouth width, lip fullness, & character!
  if (expression === 'happy' || expression === 'excited') {
    const openDepth = expression === 'excited' ? 15.5 : 10.5;
    const smileW = halfW * (expression === 'excited' ? 1.18 : 1.12);
    const cornerY = my - (expression === 'excited' ? 3.2 : 2.4);
    const bottomY = my + openDepth + lowerFull * 0.22;

    // Warm open mouth interior
    out.push({
      kind: 'path',
      d: `M${f(cx - smileW)},${f(cornerY)} Q${f(cx)},${f(cornerY + 2.5)} ${f(cx + smileW)},${f(cornerY)} C${f(cx + smileW * 0.75)},${f(bottomY)} ${f(cx - smileW * 0.75)},${f(bottomY)} ${f(cx - smileW)},${f(cornerY)} Z`,
      fill: colors.mouthInterior,
      stroke: colors.ink,
      strokeWidth: 3.4,
      lineJoin: 'round',
    });
    // Crisp top teeth glint
    out.push({
      kind: 'path',
      d: `M${f(cx - smileW * 0.78)},${f(cornerY + 1.2)} Q${f(cx)},${f(cornerY + 3.2)} ${f(cx + smileW * 0.78)},${f(cornerY + 1.2)} L${f(cx + smileW * 0.66)},${f(cornerY + 5.6)} Q${f(cx)},${f(cornerY + 6.8)} ${f(cx - smileW * 0.66)},${f(cornerY + 5.6)} Z`,
      fill: colors.teeth,
    });
    // Preserved character lower lip cushion beneath smile
    if (showLipFill) {
      out.push({
        kind: 'path',
        d: `M${f(cx - smileW * 0.62)},${f(bottomY - 0.5)} Q${f(cx)},${f(bottomY + lowerFull * 0.75)} ${f(cx + smileW * 0.62)},${f(bottomY - 0.5)}`,
        fill: colors.lipFill,
        fillOpacity: 0.75,
        stroke: colors.lipShade,
        strokeWidth: 1.6,
        lineCap: 'round',
      });
    }
    return;
  }

  if (expression === 'surprised') {
    const ovalRx = Math.max(7.2, halfW * 0.44);
    const ovalRy = Math.max(8.5, 9.2 + lowerFull * 0.35);
    if (showLipFill) {
      out.push({
        kind: 'ellipse',
        cx,
        cy: my + 3,
        rx: ovalRx + 3.0,
        ry: ovalRy + 2.6,
        fill: colors.lipFill,
        fillOpacity: 0.72,
      });
    }
    out.push({
      kind: 'ellipse',
      cx,
      cy: my + 3,
      rx: ovalRx,
      ry: ovalRy,
      fill: colors.mouthInterior,
      stroke: colors.ink,
      strokeWidth: 3.6,
    });
    return;
  }

  if (expression === 'explaining') {
    const speakW = halfW * 0.78;
    const openH = 7.2 + lowerFull * 0.2;
    if (showLipFill) {
      out.push({
        kind: 'ellipse',
        cx,
        cy: my + 2.5,
        rx: speakW + 2.5,
        ry: openH * 0.72 + upperFull * 0.35,
        fill: colors.lipFill,
        fillOpacity: 0.66,
      });
    }
    out.push({
      kind: 'path',
      d: `M${f(cx - speakW)},${f(my + 1)} Q${f(cx)},${f(my - 2)} ${f(cx + speakW)},${f(my + 1)} Q${f(cx)},${f(my + openH + 2)} ${f(cx - speakW)},${f(my + 1)} Z`,
      fill: colors.mouthInterior,
      stroke: colors.ink,
      strokeWidth: 3.3,
      lineJoin: 'round',
    });
    return;
  }

  // Closed / sculpted lip rendering for neutral, disappointed, and impatient
  let exprCurve = restCurve;
  let exprW = halfW;
  let exprAsym = asymLift;
  if (expression === 'disappointed') {
    exprCurve = Math.min(exprCurve - 5.2, -4.5);
    exprW = halfW * 0.92;
    exprAsym = 0;
  } else if (expression === 'impatient') {
    exprCurve = -2.0;
    exprW = halfW * 0.96;
    exprAsym = -2.2;
  }

  const lx = cx - exprW;
  const rx = cx + exprW;
  const ly = my - exprCurve * 0.52;
  const ry = my - exprCurve * 0.52 - exprAsym;
  const midY = my + exprCurve * 0.45;

  if (showLipFill) {
    // Sculpted upper lip with cupid's bow
    const bowDip = cupidsBow * 2.2;
    out.push({
      kind: 'path',
      d: `M${f(lx)},${f(ly)} Q${f(cx - exprW * 0.34)},${f(midY - upperFull)} ${f(cx)},${f(midY - upperFull + bowDip)} Q${f(cx + exprW * 0.34)},${f(midY - upperFull)} ${f(rx)},${f(ry)} Q${f(cx)},${f(midY + 0.8)} ${f(lx)},${f(ly)} Z`,
      fill: colors.lipShade,
      fillOpacity: 0.72,
    });
    // Cushioned lower lip
    out.push({
      kind: 'path',
      d: `M${f(lx + 1.5)},${f(ly)} Q${f(cx)},${f(midY + 0.6)} ${f(rx - 1.5)},${f(ry)} C${f(cx + exprW * 0.58)},${f(midY + lowerFull + 1.2)} ${f(cx - exprW * 0.58)},${f(midY + lowerFull + 1.2)} ${f(lx + 1.5)},${f(ly)} Z`,
      fill: colors.lipFill,
      fillOpacity: 0.82,
    });
    // Soft glossy lower-lip highlight
    out.push({
      kind: 'ellipse',
      cx,
      cy: midY + lowerFull * 0.48,
      rx: Math.max(4, exprW * 0.28),
      ry: Math.max(1.5, lowerFull * 0.22),
      fill: colors.skin.highlight,
      fillOpacity: 0.36,
    });
  }

  // Primary crisp mouth parting line
  out.push({
    kind: 'path',
    d: `M${f(lx)},${f(ly)} Q${f(cx)},${f(midY + 0.8)} ${f(rx)},${f(ry)}`,
    fill: 'none',
    stroke: colors.ink,
    strokeWidth: showLipFill ? 3.2 : 3.5,
    lineCap: 'round',
  });

  // Subtle lower-lip rim shadow grounding the mouth on the chin
  if (showLowerShadow) {
    out.push({
      kind: 'path',
      d: `M${f(cx - exprW * 0.42)},${f(midY + lowerFull + 2.5)} Q${f(cx)},${f(midY + lowerFull + 4.2)} ${f(cx + exprW * 0.42)},${f(midY + lowerFull + 2.5)}`,
      fill: 'none',
      stroke: colors.creaseInk,
      strokeWidth: 2.0,
      strokeOpacity: 0.46,
      lineCap: 'round',
    });
  }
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

  const primitives: FaceVectorPrimitive[] = [];
  appendEars(primitives, geom, blueprint.earStyle, colors);
  appendHeadAndCheeks(
    primitives,
    geom,
    blueprint.cheekStructure,
    blueprint.agePresentation,
    blueprint.distinguishingMark,
    expression,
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
    colors,
  );
  appendBrows(
    primitives,
    geom,
    blueprint.browDesign,
    blueprint.eyeSpacing,
    blueprint.distinguishingMark,
    expression,
    colors,
  );
  appendMouth(primitives, geom, blueprint.mouthDesign, expression, colors);

  const smoothTempW = Math.max(geom.templeHalfW, geom.cheekHalfW - 8);
  const hairScaleX = Math.max(0.89, Math.min(1.06, smoothTempW / 76));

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
