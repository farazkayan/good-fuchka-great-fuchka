import {
  ACCENT_PALETTES,
  HAIR_COLOR_PALETTES,
  OUTFIT_PALETTES,
  SKIN_TONE_PALETTES,
} from './componentCatalog';
import {
  PORTRAIT_INK_HEX,
  type ModularAppearanceConfig,
  type ModularAssetEntry,
  type PaletteColorTriplet,
} from './characterArtTypes';

export interface RgbTuple {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/**
 * Canonical anchor hues authored inside the master transparent PNG layers on disk.
 * Each PNG looks like a finished warm storybook illustration on its own, while
 * allowing anti-aliased, ink-preserving palette remapping at runtime.
 */
export const CANONICAL_ANCHOR_COLORS = {
  ink: '#43252A',
  skin: {
    base: '#E7B68A',
    shadow: '#CA8E62',
    highlight: '#F3CB9F',
  },
  hair: {
    base: '#7F4D3B',
    shadow: '#5D3426',
    highlight: '#A06953',
  },
  outfitPrimary: {
    base: '#6E9A95', // calm slate-teal anchor (clearly separated in hue from warm cream secondary)
    shadow: '#4E7873',
    highlight: '#8BB5B0',
  },
  outfitSecondary: {
    base: '#F5EBD8',
    shadow: '#DDD0B8',
  },
  accent: {
    base: '#DFAA46', // warm marigold anchor
    shadow: '#B98327',
    highlight: '#F3C56B',
  },
} as const;

export function parseHexRgb(hex: string): RgbTuple {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return {
    r: (n >> 16) & 0xff,
    g: (n >> 8) & 0xff,
    b: n & 0xff,
  };
}

const INK_RGB = parseHexRgb(PORTRAIT_INK_HEX);
const SKIN_BASE_RGB = parseHexRgb(CANONICAL_ANCHOR_COLORS.skin.base);
const HAIR_BASE_RGB = parseHexRgb(CANONICAL_ANCHOR_COLORS.hair.base);
const OUTFIT_PRI_RGB = parseHexRgb(CANONICAL_ANCHOR_COLORS.outfitPrimary.base);
const OUTFIT_SEC_RGB = parseHexRgb(CANONICAL_ANCHOR_COLORS.outfitSecondary.base);
const ACCENT_BASE_RGB = parseHexRgb(CANONICAL_ANCHOR_COLORS.accent.base);

function rgbLuminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function colorDist(a: RgbTuple, b: RgbTuple): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function lerpRgb(a: RgbTuple, b: RgbTuple, t: number): RgbTuple {
  const c = Math.max(0, Math.min(1, t));
  return {
    r: a.r + (b.r - a.r) * c,
    g: a.g + (b.g - a.g) * c,
    b: a.b + (b.b - a.b) * c,
  };
}

/**
 * Computes how close a pixel is to the dark plum-brown outline ink (#43252A).
 * Returns 1 for pure ink, 0 for fill pixels, and smooth values in-between for AA edges.
 */
function computeInkWeight(r: number, g: number, b: number): number {
  const d = colorDist({ r, g, b }, INK_RGB);
  if (d <= 20) return 1;
  if (d >= 74) return 0;
  return 1 - (d - 20) / 54;
}

function remapToneTriplet(
  r: number,
  g: number,
  b: number,
  anchorBase: RgbTuple,
  target: PaletteColorTriplet,
): RgbTuple {
  const anchorLum = Math.max(1, rgbLuminance(anchorBase.r, anchorBase.g, anchorBase.b));
  const pixelLum = rgbLuminance(r, g, b);
  const ratio = pixelLum / anchorLum;

  const tBase = parseHexRgb(target.base);
  const tShadow = parseHexRgb(target.shadow);
  const tHigh = parseHexRgb(target.highlight);

  if (ratio < 1) {
    // Interpolate smoothly from base -> shadow (ratio 1.0 -> 0.72)
    const s = Math.max(0, Math.min(1, (1 - ratio) / 0.28));
    const shaded = lerpRgb(tBase, tShadow, s);
    if (ratio < 0.72) {
      // Deeper ambient crease approaching ink
      const deep = Math.max(0, Math.min(1, (0.72 - ratio) / 0.48));
      return lerpRgb(shaded, INK_RGB, deep * 0.75);
    }
    return shaded;
  }

  // Highlight region (ratio 1.0 -> 1.24)
  const h = Math.max(0, Math.min(1, (ratio - 1) / 0.24));
  return lerpRgb(tBase, tHigh, h);
}

/**
 * Resolves the target palette triplet for a given layer based on appearance config.
 */
export function resolveTargetPalette(
  recolorMode: ModularAssetEntry['recolorMode'],
  appearance: ModularAppearanceConfig,
): PaletteColorTriplet | null {
  switch (recolorMode) {
    case 'skin':
      return SKIN_TONE_PALETTES[appearance.skinTone];
    case 'hair':
      return HAIR_COLOR_PALETTES[appearance.hairColor];
    case 'outfit':
      return OUTFIT_PALETTES[appearance.outfitPalette];
    case 'accent':
      return ACCENT_PALETTES[appearance.accentColor];
    default:
      return null;
  }
}

/**
 * Recolors an RGBA pixel buffer (Uint8ClampedArray or Buffer) in-place while strictly
 * preserving dark plum-brown outlines (#43252A), specular whites, and smooth AA edges.
 * Used identically in browser Canvas2D compositing and offline Node.js QA contact sheets.
 */
export function recolorLayerPixelsInPlace(
  data: Uint8ClampedArray | Uint8Array,
  recolorMode: ModularAssetEntry['recolorMode'],
  appearance: ModularAppearanceConfig,
): void {
  if (recolorMode === 'none') {
    return;
  }

  const target = resolveTargetPalette(recolorMode, appearance);
  if (!target) {
    return;
  }

  const secTarget: PaletteColorTriplet | null =
    recolorMode === 'outfit' && target.secondary
      ? {
          base: target.secondary,
          shadow: target.secondaryShadow ?? target.secondary,
          highlight: '#FFFBF2',
        }
      : null;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] ?? 0;
    if (a < 4) continue;

    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;

    // Protect near-pure ink pixels immediately
    const inkW = computeInkWeight(r, g, b);
    if (inkW >= 0.96) continue;

    // Protect pure white specular glints / shirt buttons
    if (r > 246 && g > 244 && b > 240) continue;

    let remapped: RgbTuple | null = null;

    if (recolorMode === 'skin') {
      // Preserve subtle warm rosy cheek blush slightly if red-dominant
      const rosy = r - g > 38 && r > 170 && b > 100 && b < 165;
      const baseMapped = remapToneTriplet(r, g, b, SKIN_BASE_RGB, target);
      remapped = rosy
        ? lerpRgb(baseMapped, { r: 222, g: 122, b: 108 }, 0.34)
        : baseMapped;
    } else if (recolorMode === 'hair') {
      remapped = remapToneTriplet(r, g, b, HAIR_BASE_RGB, target);
    } else if (recolorMode === 'accent') {
      // Preserve neutral brass/metallic buttons or pure cream stripes if low saturation
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      if (sat < 14 && maxC > 215) continue;
      remapped = remapToneTriplet(r, g, b, ACCENT_BASE_RGB, target);
    } else if (recolorMode === 'outfit') {
      // Separate primary cool-teal fabric anchor (g >= r - 8 && b >= r - 12) from warm cream secondary anchor (r > b + 12)
      const isWarmCream = r > 180 && g > 165 && r - b >= 14 && g - b >= 8;
      const isWarmGoldTrim = r > 195 && g > 150 && b < 115 && r - b > 80;
      if (isWarmGoldTrim) {
        // Preserve embroidered brass/gold kurta thread & buttons!
        continue;
      }
      if (isWarmCream && secTarget) {
        remapped = remapToneTriplet(r, g, b, OUTFIT_SEC_RGB, secTarget);
      } else {
        remapped = remapToneTriplet(r, g, b, OUTFIT_PRI_RGB, target);
      }
    }

    if (!remapped) continue;

    // Blend smoothly back toward ink on anti-aliased edge pixels so strokes stay razor crisp
    const finalRgb =
      inkW > 0 ? lerpRgb(remapped, { r, g, b }, inkW) : remapped;

    data[i] = clampByte(finalRgb.r);
    data[i + 1] = clampByte(finalRgb.g);
    data[i + 2] = clampByte(finalRgb.b);
  }
}
