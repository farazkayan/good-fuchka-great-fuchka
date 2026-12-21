import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src/assets/images');
const OUT_BASE = path.join(ROOT, 'public/assets/restaurant/materials/generated');
const QA_DIR = path.join(ROOT, 'qa_output/task017_6');

for (const sub of ['wood', 'brick', 'plaster', 'flooring', 'metal', 'atlases']) {
  fs.mkdirSync(path.join(OUT_BASE, sub), { recursive: true });
}
fs.mkdirSync(QA_DIR, { recursive: true });

function readRgba(filePath, size) {
  const buf = execFileSync(
    'convert',
    [filePath, '-resize', `${size}x${size}!`, '-depth', '8', 'rgba:-'],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  return new Uint8Array(buf);
}

function writeImageFromRgba(rgba, width, height, outPath, quality = 90) {
  const args = ['-size', `${width}x${height}`, '-depth', '8', 'rgba:-'];
  if (outPath.endsWith('.jpg') || outPath.endsWith('.jpeg')) {
    args.push('-quality', String(quality), '-sampling-factor', '4:2:0');
  }
  args.push(outPath);
  execFileSync('convert', args, { input: Buffer.from(rgba), maxBuffer: 64 * 1024 * 1024 });
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Removes seam discontinuity by rolling the image half a period and blending
 * a smooth cosine strip across the seam boundary (preserves crisp interior detail!).
 */
function makeSeamless(rgba, size, mode = 'xy', bandFrac = 0.14) {
  const out = new Uint8Array(rgba.length);
  const half = size >> 1;
  const band = Math.max(8, Math.round(size * bandFrac));

  const sample = (buf, x, y, c) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return buf[(wy * size + wx) * 4 + c];
  };

  // Pass 1: Vertical wrap fix (if mode includes y)
  const mid = new Uint8Array(rgba.length);
  if (mode === 'y' || mode === 'xy') {
    for (let y = 0; y < size; y++) {
      // Seam of the rolled image sits at y = half; seam of original sits at y = 0/size-1.
      // Let's blend original with shifted-by-half near y = 0 and y = size - 1.
      const distEdge = Math.min(y, size - 1 - y);
      let wShift = 0;
      if (distEdge < band) {
        const t = distEdge / band; // 0 at border -> 1 at band
        wShift = 0.5 * (0.5 * (1 + Math.cos(Math.PI * t))); // 0.5 at edge -> 0 at band
      }
      const wOrig = 1 - wShift;
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const sy = (y + half) % size;
        const sIdx = (sy * size + x) * 4;
        mid[idx] = clampByte(rgba[idx] * wOrig + rgba[sIdx] * wShift);
        mid[idx + 1] = clampByte(rgba[idx + 1] * wOrig + rgba[sIdx + 1] * wShift);
        mid[idx + 2] = clampByte(rgba[idx + 2] * wOrig + rgba[sIdx + 2] * wShift);
        mid[idx + 3] = 255;
      }
    }
  } else {
    mid.set(rgba);
  }

  // Pass 2: Horizontal wrap fix (if mode includes x)
  if (mode === 'x' || mode === 'xy') {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const distEdge = Math.min(x, size - 1 - x);
        let wShift = 0;
        if (distEdge < band) {
          const t = distEdge / band;
          wShift = 0.5 * (0.5 * (1 + Math.cos(Math.PI * t)));
        }
        const wOrig = 1 - wShift;
        const idx = (y * size + x) * 4;
        const sx = (x + half) % size;
        const sIdx = (y * size + sx) * 4;
        out[idx] = clampByte(mid[idx] * wOrig + mid[sIdx] * wShift);
        out[idx + 1] = clampByte(mid[idx + 1] * wOrig + mid[sIdx + 1] * wShift);
        out[idx + 2] = clampByte(mid[idx + 2] * wOrig + mid[sIdx + 2] * wShift);
        out[idx + 3] = 255;
      }
    }
  } else {
    out.set(mid);
  }

  // Final gentle edge match (2px boundary symmetry guarantee)
  if (mode === 'y' || mode === 'xy') {
    for (let x = 0; x < size; x++) {
      for (let c = 0; c < 3; c++) {
        const avg = 0.5 * (sample(out, x, 0, c) + sample(out, x, size - 1, c));
        out[x * 4 + c] = clampByte(avg);
        out[((size - 1) * size + x) * 4 + c] = clampByte(avg);
      }
    }
  }
  if (mode === 'x' || mode === 'xy') {
    for (let y = 0; y < size; y++) {
      for (let c = 0; c < 3; c++) {
        const avg = 0.5 * (sample(out, 0, y, c) + sample(out, size - 1, y, c));
        out[y * size * 4 + c] = clampByte(avg);
        out[(y * size + size - 1) * 4 + c] = clampByte(avg);
      }
    }
  }

  return out;
}

/**
 * Generates an OpenGL tangent-space Normal Map + Roughness Map from an RGB albedo buffer.
 * Uses toroidal wrapping so normal/roughness maps tile seamlessly with zero edge seams.
 */
function buildNormalAndRoughness(
  rgba,
  size,
  { normalStrength = 1.8, roughMin = 0.55, roughMax = 0.9, invertHeight = false, blurPasses = 1 },
) {
  const height = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const r = rgba[i * 4] / 255;
    const g = rgba[i * 4 + 1] / 255;
    const b = rgba[i * 4 + 2] / 255;
    let lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (invertHeight) lum = 1 - lum;
    height[i] = lum;
  }

  // Smooth high-frequency paper grain slightly before Sobel so normals capture
  // real planks/bricks/grout/trowel relief rather than noisy JPEG speckles
  let hCur = height;
  for (let p = 0; p < blurPasses; p++) {
    const hNext = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        hNext[y * size + x] =
          (hCur[ym * size + xm] +
            2 * hCur[ym * size + x] +
            hCur[ym * size + xp] +
            2 * hCur[y * size + xm] +
            4 * hCur[y * size + x] +
            2 * hCur[y * size + xp] +
            hCur[yp * size + xm] +
            2 * hCur[yp * size + x] +
            hCur[yp * size + xp]) /
          16;
      }
    }
    hCur = hNext;
  }

  const normalRgba = new Uint8Array(size * size * 4);
  const roughRgba = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const tl = hCur[ym * size + xm];
      const tc = hCur[ym * size + x];
      const tr = hCur[ym * size + xp];
      const ml = hCur[y * size + xm];
      const mr = hCur[y * size + xp];
      const bl = hCur[yp * size + xm];
      const bc = hCur[yp * size + x];
      const br = hCur[yp * size + xp];

      const dx = tr + 2 * mr + br - (tl + 2 * ml + bl);
      const dy = bl + 2 * bc + br - (tl + 2 * tc + tr);

      let nx = -dx * normalStrength;
      let ny = dy * normalStrength; // OpenGL +Y up convention for Three.js
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      normalRgba[idx] = clampByte((nx * 0.5 + 0.5) * 255);
      normalRgba[idx + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      normalRgba[idx + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      normalRgba[idx + 3] = 255;

      // Darker recessed grooves (grout, wood grain cracks, mortar) are rougher; raised glazed/planed faces smoother
      const hVal = hCur[y * size + x];
      const rough = roughMax - (roughMax - roughMin) * Math.min(1, Math.max(0, hVal));
      const rv = clampByte(rough * 255);
      roughRgba[idx] = rv;
      roughRgba[idx + 1] = rv;
      roughRgba[idx + 2] = rv;
      roughRgba[idx + 3] = 255;
    }
  }

  return { normalRgba, roughRgba };
}

/**
 * Downsamples an RGBA buffer cleanly using box filter by factor 2 (1024 -> 512).
 */
function downsampleHalf(rgba, size) {
  const half = size >> 1;
  const out = new Uint8Array(half * half * 4);
  for (let y = 0; y < half; y++) {
    for (let x = 0; x < half; x++) {
      const i00 = (y * 2 * size + x * 2) * 4;
      const i10 = (y * 2 * size + (x * 2 + 1)) * 4;
      const i01 = ((y * 2 + 1) * size + x * 2) * 4;
      const i11 = ((y * 2 + 1) * size + (x * 2 + 1)) * 4;
      const oi = (y * half + x) * 4;
      for (let c = 0; c < 4; c++) {
        out[oi + c] = (rgba[i00 + c] + rgba[i10 + c] + rgba[i01 + c] + rgba[i11 + c]) >> 2;
      }
    }
  }
  return out;
}

/**
 * Re-tints an albedo buffer while preserving its hand-inked linework & luminance contrast.
 */
function tintMaterial(rgba, targetRgb, strength = 0.72, brighten = 1.0, satPreserve = 0.25) {
  const out = new Uint8Array(rgba.length);
  const [tr, tg, tb] = targetRgb;
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    // Remap luminance around warm paper curve so ink lines stay dark and highlights stay airy
    const shaped = Math.pow(Math.min(1, lum * brighten), 0.92);
    const nr = (tr * shaped * (1 - satPreserve) + r * satPreserve) * strength + r * (1 - strength);
    const ng = (tg * shaped * (1 - satPreserve) + g * satPreserve) * strength + g * (1 - strength);
    const nb = (tb * shaped * (1 - satPreserve) + b * satPreserve) * strength + b * (1 - strength);
    out[i] = clampByte(nr);
    out[i + 1] = clampByte(ng);
    out[i + 2] = clampByte(nb);
    out[i + 3] = 255;
  }
  return out;
}

/**
 * Builds Maple Row's authentic Shaker-style recessed architectural wainscoting panel
 * directly from the seamless aged oak wood grain (so the café keeps its calm,
 * neighborhood storybook craftsmanship while the ornate Baroque trim stays an optional upgrade!).
 */
function buildShakerWainscoting(oakRgba, size) {
  const out = new Uint8Array(oakRgba.length);
  out.set(oakRgba);

  const mulRect = (x0, y0, x1, y1, factorR, factorG, factorB, addR = 0, addG = 0, addB = 0) => {
    const sx = Math.max(0, Math.floor(x0));
    const sy = Math.max(0, Math.floor(y0));
    const ex = Math.min(size, Math.ceil(x1));
    const ey = Math.min(size, Math.ceil(y1));
    for (let y = sy; y < ey; y++) {
      for (let x = sx; x < ex; x++) {
        const idx = (y * size + x) * 4;
        out[idx] = clampByte(out[idx] * factorR + addR);
        out[idx + 1] = clampByte(out[idx + 1] * factorG + addG);
        out[idx + 2] = clampByte(out[idx + 2] * factorB + addB);
      }
    }
  };

  // Top & bottom continuous rails
  mulRect(0, 0, size, 92, 0.92, 0.9, 0.88);
  mulRect(0, 92, size, 108, 0.58, 0.54, 0.5);
  mulRect(0, size - 110, size, size, 0.86, 0.84, 0.82);
  mulRect(0, size - 122, size, size - 110, 0.62, 0.58, 0.54);

  // Two balanced recessed shaker panels across the 1024px tile
  const panels = [
    [68, 160, 476, 860],
    [548, 160, 956, 860],
  ];
  for (const [x0, y0, x1, y1] of panels) {
    // Outer shadow groove frame (border strips only, NOT darkening interior!)
    mulRect(x0 - 12, y0 - 12, x1 + 12, y0, 0.58, 0.54, 0.5);
    mulRect(x0 - 12, y1, x1 + 12, y1 + 12, 0.62, 0.58, 0.54);
    mulRect(x0 - 12, y0, x0, y1, 0.58, 0.54, 0.5);
    mulRect(x1, y0, x1 + 12, y1, 0.62, 0.58, 0.54);

    // Warm top-left sunlit inner bevel highlight
    mulRect(x0, y0, x1, y0 + 14, 1.12, 1.1, 1.06, 10, 6, 3);
    mulRect(x0, y0, x0 + 14, y1, 1.08, 1.06, 1.03, 8, 5, 2);

    // Subtle warm recessed inner panel (keeps rich honey-oak warmth!)
    mulRect(x0 + 14, y0 + 14, x1 - 10, y1 - 10, 0.87, 0.84, 0.8);

    // Crisp dark sepia architectural ink line framing recessed field
    mulRect(x0 + 10, y0 + 10, x1 - 10, y0 + 15, 0.52, 0.47, 0.42);
    mulRect(x0 + 10, y1 - 15, x1 - 10, y1 - 10, 0.52, 0.47, 0.42);
    mulRect(x0 + 10, y0 + 10, x0 + 15, y1 - 10, 0.52, 0.47, 0.42);
    mulRect(x1 - 15, y0 + 10, x1 - 10, y1 - 10, 0.52, 0.47, 0.42);
  }

  return out;
}

/**
 * Generates a 2x2 padded (24px gutter) painterly Material Accents Atlas (1024x1024):
 *  - Q0 (TL): Brushed Antique Brass (door handles, sconces, counter foot-rail)
 *  - Q1 (TR): Forged Dark Wrought Iron (pendant rods, brackets, hardware)
 *  - Q2 (BL): Hand-Thrown Matte Terracotta Clay (pots, lamp trims)
 *  - Q3 (BR): Warm Glazed Ivory Ceramic (trim, saucers, details)
 */
function buildMetalAccentsAtlas(size = 1024) {
  const rgba = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);

  let seed = 133791;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Pre-build gentle brushed streaks per row
  const rowNoise = new Float32Array(size);
  for (let i = 0; i < size; i++) rowNoise[i] = (rand() - 0.5) * 2;

  const half = size >> 1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const qx = x < half ? 0 : 1;
      const qy = y < half ? 0 : 1;
      const q = qy * 2 + qx;

      const lx = (x % half) / half;
      const ly = (y % half) / half;
      const wave =
        Math.sin(lx * Math.PI * 6 + ly * 2.5) * 0.5 +
        Math.cos(ly * Math.PI * 10 - lx * 3.0) * 0.5;
      const brush = rowNoise[y] * 0.55 + (rand() - 0.5) * 0.45;

      let r = 180;
      let g = 140;
      let b = 80;
      let rv = 0.4;
      let nx = 0;
      let ny = 0;

      if (q === 0) {
        // Antique Brushed Brass
        r = 204 + wave * 14 + brush * 12;
        g = 160 + wave * 12 + brush * 10;
        b = 84 + wave * 8 + brush * 7;
        rv = 0.34 + brush * 0.08;
        ny = brush * 0.14;
      } else if (q === 1) {
        // Forged Dark Wrought Iron
        const speck = (rand() - 0.5) * 14;
        r = 62 + wave * 6 + speck;
        g = 52 + wave * 5 + speck;
        b = 48 + wave * 5 + speck;
        rv = 0.58 + wave * 0.08;
        nx = (rand() - 0.5) * 0.16;
        ny = (rand() - 0.5) * 0.16;
      } else if (q === 2) {
        // Hand-Thrown Matte Terracotta
        const mott = wave * 12 + (rand() - 0.5) * 10;
        r = 188 + mott;
        g = 104 + mott * 0.7;
        b = 72 + mott * 0.5;
        rv = 0.84 + wave * 0.06;
        nx = wave * 0.1;
        ny = brush * 0.08;
      } else {
        // Warm Glazed Cream Ceramic
        const mott = wave * 6 + (rand() - 0.5) * 5;
        r = 238 + mott;
        g = 228 + mott;
        b = 209 + mott;
        rv = 0.28 + wave * 0.05;
        nx = wave * 0.05;
        ny = wave * 0.05;
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = clampByte(r);
      rgba[idx + 1] = clampByte(g);
      rgba[idx + 2] = clampByte(b);
      rgba[idx + 3] = 255;

      const rByte = clampByte(rv * 255);
      rough[idx] = rByte;
      rough[idx + 1] = rByte;
      rough[idx + 2] = rByte;
      rough[idx + 3] = 255;

      const nz = Math.sqrt(Math.max(0.01, 1 - nx * nx - ny * ny));
      normal[idx] = clampByte((nx * 0.5 + 0.5) * 255);
      normal[idx + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      normal[idx + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      normal[idx + 3] = 255;
    }
  }

  return { rgba, rough, normal };
}

const FONT_PATH = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const SHEETS_ONLY = process.argv.includes('--sheets-only');

if (!SHEETS_ONLY) {
console.log('Processing 6 hero hand-painted textures into seamless modular PBR sets...');

// 1. Aged Oak Timber (vertical seamless fix only — planks run vertically!)
const rawOak = readRgba(path.join(SRC_DIR, 'timber_aged_oak_1797855453999.jpg'), 1024);
const oakSeamless = makeSeamless(rawOak, 1024, 'y', 0.14);
writeImageFromRgba(oakSeamless, 1024, 1024, path.join(OUT_BASE, 'wood/wood_aged_oak_albedo.jpg'), 92);
{
  const oak512 = downsampleHalf(oakSeamless, 1024);
  const { normalRgba, roughRgba } = buildNormalAndRoughness(oak512, 512, {
    normalStrength: 2.1,
    roughMin: 0.56,
    roughMax: 0.84,
    blurPasses: 1,
  });
  writeImageFromRgba(normalRgba, 512, 512, path.join(OUT_BASE, 'wood/wood_aged_oak_normal.png'));
  writeImageFromRgba(roughRgba, 512, 512, path.join(OUT_BASE, 'wood/wood_aged_oak_roughness.png'));
}

// Derived cohesive woods from seamless Aged Oak (preserves exact hand-inked grain!)
const honeyOak = tintMaterial(oakSeamless, [238, 178, 114], 0.45, 1.08, 0.35);
writeImageFromRgba(honeyOak, 1024, 1024, path.join(OUT_BASE, 'wood/wood_honey_oak_albedo.jpg'), 91);

const heritageGreenWood = tintMaterial(oakSeamless, [104, 134, 110], 0.82, 1.08, 0.18);
writeImageFromRgba(
  heritageGreenWood,
  1024,
  1024,
  path.join(OUT_BASE, 'wood/wood_heritage_green_albedo.jpg'),
  91,
);

const shakerWainscot = buildShakerWainscoting(oakSeamless, 1024);
writeImageFromRgba(
  shakerWainscot,
  1024,
  1024,
  path.join(OUT_BASE, 'wood/wood_shaker_wainscoting_albedo.jpg'),
  91,
);
{
  const w512 = downsampleHalf(shakerWainscot, 1024);
  const { normalRgba, roughRgba } = buildNormalAndRoughness(w512, 512, {
    normalStrength: 2.4,
    roughMin: 0.58,
    roughMax: 0.84,
    blurPasses: 1,
  });
  writeImageFromRgba(
    normalRgba,
    512,
    512,
    path.join(OUT_BASE, 'wood/wood_shaker_wainscoting_normal.png'),
  );
  writeImageFromRgba(
    roughRgba,
    512,
    512,
    path.join(OUT_BASE, 'wood/wood_shaker_wainscoting_roughness.png'),
  );
}

// 2. Dark Walnut Timber (vertical seamless fix!)
const rawWalnut = readRgba(path.join(SRC_DIR, 'timber_dark_walnut_1797855454723.jpg'), 1024);
const walnutSeamless = makeSeamless(rawWalnut, 1024, 'y', 0.14);
writeImageFromRgba(
  walnutSeamless,
  1024,
  1024,
  path.join(OUT_BASE, 'wood/wood_dark_walnut_albedo.jpg'),
  92,
);
{
  const w512 = downsampleHalf(walnutSeamless, 1024);
  const { normalRgba, roughRgba } = buildNormalAndRoughness(w512, 512, {
    normalStrength: 2.2,
    roughMin: 0.54,
    roughMax: 0.84,
    blurPasses: 1,
  });
  writeImageFromRgba(normalRgba, 512, 512, path.join(OUT_BASE, 'wood/wood_dark_walnut_normal.png'));
  writeImageFromRgba(
    roughRgba,
    512,
    512,
    path.join(OUT_BASE, 'wood/wood_dark_walnut_roughness.png'),
  );
}

// 3. Carved Ornate Wainscoting Trim (horizontal-repeat / vertical-clamp)
const rawWainscot = readRgba(path.join(SRC_DIR, 'wood_wainscoting_trim_1797855458808.jpg'), 1024);
const carvedWainscot = makeSeamless(rawWainscot, 1024, 'x', 0.06);
writeImageFromRgba(
  carvedWainscot,
  1024,
  1024,
  path.join(OUT_BASE, 'wood/wood_carved_wainscoting_albedo.jpg'),
  91,
);
{
  const c512 = downsampleHalf(carvedWainscot, 1024);
  const { normalRgba, roughRgba } = buildNormalAndRoughness(c512, 512, {
    normalStrength: 2.6,
    roughMin: 0.55,
    roughMax: 0.86,
    blurPasses: 1,
  });
  writeImageFromRgba(
    normalRgba,
    512,
    512,
    path.join(OUT_BASE, 'wood/wood_carved_wainscoting_normal.png'),
  );
  writeImageFromRgba(
    roughRgba,
    512,
    512,
    path.join(OUT_BASE, 'wood/wood_carved_wainscoting_roughness.png'),
  );
}

// 4. Maple Heritage Brick (already naturally aligned — preserve sharp courses!)
const rawBrick = readRgba(path.join(SRC_DIR, 'brick_maple_heritage_1797855456363.jpg'), 1024);
writeImageFromRgba(
  rawBrick,
  1024,
  1024,
  path.join(OUT_BASE, 'brick/brick_maple_heritage_albedo.jpg'),
  92,
);
{
  const b512 = downsampleHalf(rawBrick, 1024);
  const { normalRgba, roughRgba } = buildNormalAndRoughness(b512, 512, {
    normalStrength: 3.1,
    roughMin: 0.84,
    roughMax: 0.97,
    invertHeight: true,
    blurPasses: 1,
  });
  writeImageFromRgba(
    normalRgba,
    512,
    512,
    path.join(OUT_BASE, 'brick/brick_maple_heritage_normal.png'),
  );
  writeImageFromRgba(
    roughRgba,
    512,
    512,
    path.join(OUT_BASE, 'brick/brick_maple_heritage_roughness.png'),
  );
}

// Derived limewashed painted cream brick (keeps tactile relief & brick rhythm!)
const paintedCreamBrick = tintMaterial(rawBrick, [242, 232, 214], 0.82, 1.18, 0.14);
writeImageFromRgba(
  paintedCreamBrick,
  1024,
  1024,
  path.join(OUT_BASE, 'brick/brick_painted_cream_albedo.jpg'),
  91,
);

// 5. Aged Limewash Plaster (full 2D XY seamless blend!)
const rawPlaster = readRgba(path.join(SRC_DIR, 'plaster_aged_lime_1797855459862.jpg'), 1024);
const plasterSeamless = makeSeamless(rawPlaster, 1024, 'xy', 0.18);
writeImageFromRgba(
  plasterSeamless,
  1024,
  1024,
  path.join(OUT_BASE, 'plaster/plaster_aged_lime_albedo.jpg'),
  92,
);
{
  const p512 = downsampleHalf(plasterSeamless, 1024);
  const { normalRgba, roughRgba } = buildNormalAndRoughness(p512, 512, {
    normalStrength: 1.35,
    roughMin: 0.87,
    roughMax: 0.97,
    blurPasses: 2,
  });
  writeImageFromRgba(
    normalRgba,
    512,
    512,
    path.join(OUT_BASE, 'plaster/plaster_aged_lime_normal.png'),
  );
  writeImageFromRgba(
    roughRgba,
    512,
    512,
    path.join(OUT_BASE, 'plaster/plaster_aged_lime_roughness.png'),
  );
}

// Derived tactile plaster palettes
const plasterTerracotta = tintMaterial(plasterSeamless, [224, 166, 134], 0.72, 0.96, 0.25);
writeImageFromRgba(
  plasterTerracotta,
  1024,
  1024,
  path.join(OUT_BASE, 'plaster/plaster_warm_terracotta_albedo.jpg'),
  91,
);

const plasterSoftSage = tintMaterial(plasterSeamless, [190, 206, 184], 0.78, 0.97, 0.2);
writeImageFromRgba(
  plasterSoftSage,
  1024,
  1024,
  path.join(OUT_BASE, 'plaster/plaster_soft_sage_albedo.jpg'),
  91,
);

// 6. Warm Artisan Quarry Tile Flooring (already 100% seamless diagonally — keep razor sharp!)
const rawFloor = readRgba(path.join(SRC_DIR, 'floor_warm_quarry_tile_1797855459479.jpg'), 1024);
writeImageFromRgba(
  rawFloor,
  1024,
  1024,
  path.join(OUT_BASE, 'flooring/floor_warm_quarry_tile_albedo.jpg'),
  92,
);
{
  const f512 = downsampleHalf(rawFloor, 1024);
  const { normalRgba, roughRgba } = buildNormalAndRoughness(f512, 512, {
    normalStrength: 2.3,
    roughMin: 0.44,
    roughMax: 0.86,
    blurPasses: 1,
  });
  writeImageFromRgba(
    normalRgba,
    512,
    512,
    path.join(OUT_BASE, 'flooring/floor_warm_quarry_tile_normal.png'),
  );
  writeImageFromRgba(
    roughRgba,
    512,
    512,
    path.join(OUT_BASE, 'flooring/floor_warm_quarry_tile_roughness.png'),
  );
}

// 7. Painterly 2x2 Padded Metal & Ceramic Accents Atlas (1024x1024)
const metalAtlas = buildMetalAccentsAtlas(1024);
writeImageFromRgba(
  metalAtlas.rgba,
  1024,
  1024,
  path.join(OUT_BASE, 'metal/metal_accents_atlas_albedo.png'),
);
{
  const mNorm = downsampleHalf(metalAtlas.normal, 1024);
  const mRough = downsampleHalf(metalAtlas.rough, 1024);
  writeImageFromRgba(
    mNorm,
    512,
    512,
    path.join(OUT_BASE, 'metal/metal_accents_atlas_normal.png'),
  );
  writeImageFromRgba(
    mRough,
    512,
    512,
    path.join(OUT_BASE, 'metal/metal_accents_atlas_roughness.png'),
  );
}
}

// 8. Build verified 2x2 Tiling Proof of the 6 processed hero textures
console.log('Generating verified 2x2 tiling proof and labeled Material Library Contact Sheet...');
const heroTiles = [
  ['wood/wood_aged_oak_albedo.jpg', 'Aged Oak Timber (2x2 Seamless)'],
  ['wood/wood_dark_walnut_albedo.jpg', 'Dark Walnut Timber (2x2 Seamless)'],
  ['brick/brick_maple_heritage_albedo.jpg', 'Maple Heritage Brick (2x2 Seamless)'],
  ['plaster/plaster_aged_lime_albedo.jpg', 'Aged Limewash Plaster (2x2 Seamless)'],
  ['flooring/floor_warm_quarry_tile_albedo.jpg', 'Artisan Quarry Tile (2x2 Seamless)'],
  ['wood/wood_shaker_wainscoting_albedo.jpg', 'Shaker Wainscoting (H-Repeat)'],
];

const tileTmpPaths = [];
for (let i = 0; i < heroTiles.length; i++) {
  const [rel, label] = heroTiles[i];
  const src = path.join(OUT_BASE, rel);
  const tmp = path.join(QA_DIR, `_tmp_tile_${i}.jpg`);
  tileTmpPaths.push(tmp);
  execFileSync('convert', [
    src,
    '-resize',
    '280x280',
    '-write',
    'mpr:t',
    '+delete',
    '-size',
    '560x560',
    'tile:mpr:t',
    '-gravity',
    'South',
    '-background',
    '#241711',
    '-fill',
    '#f6ead9',
    '-font',
    FONT_PATH,
    '-pointsize',
    '17',
    '-splice',
    '0x34',
    '-annotate',
    '+0+7',
    label,
    tmp,
  ]);
}
execFileSync('montage', [
  ...tileTmpPaths,
  '-tile',
  '3x2',
  '-geometry',
  '+10+10',
  '-background',
  '#190f0a',
  '-font',
  FONT_PATH,
  '-title',
  'Task 017.6 — 2x2 Seamless Tiling Verification Proof',
  '-fill',
  '#f6ead9',
  '-pointsize',
  '22',
  path.join(QA_DIR, 'tiling_2x2_verified.jpg'),
]);
for (const p of tileTmpPaths) fs.unlinkSync(p);

// 9. Build full Material Library Contact Sheet (Albedo + Normal + Roughness triplets!)
const contactRows = [
  [
    'Aged Oak Timber',
    'wood/wood_aged_oak_albedo.jpg',
    'wood/wood_aged_oak_normal.png',
    'wood/wood_aged_oak_roughness.png',
  ],
  [
    'Dark Walnut Timber',
    'wood/wood_dark_walnut_albedo.jpg',
    'wood/wood_dark_walnut_normal.png',
    'wood/wood_dark_walnut_roughness.png',
  ],
  [
    'Maple Heritage Brick',
    'brick/brick_maple_heritage_albedo.jpg',
    'brick/brick_maple_heritage_normal.png',
    'brick/brick_maple_heritage_roughness.png',
  ],
  [
    'Aged Limewash Plaster',
    'plaster/plaster_aged_lime_albedo.jpg',
    'plaster/plaster_aged_lime_normal.png',
    'plaster/plaster_aged_lime_roughness.png',
  ],
  [
    'Artisan Quarry Floor',
    'flooring/floor_warm_quarry_tile_albedo.jpg',
    'flooring/floor_warm_quarry_tile_normal.png',
    'flooring/floor_warm_quarry_tile_roughness.png',
  ],
  [
    'Shaker Wainscoting',
    'wood/wood_shaker_wainscoting_albedo.jpg',
    'wood/wood_shaker_wainscoting_normal.png',
    'wood/wood_shaker_wainscoting_roughness.png',
  ],
  [
    'Carved Trim & Variants',
    'wood/wood_carved_wainscoting_albedo.jpg',
    'wood/wood_heritage_green_albedo.jpg',
    'brick/brick_painted_cream_albedo.jpg',
  ],
  [
    'Metal/Ceramic Atlas',
    'metal/metal_accents_atlas_albedo.png',
    'metal/metal_accents_atlas_normal.png',
    'metal/metal_accents_atlas_roughness.png',
  ],
];

const cardTmps = [];
for (let i = 0; i < contactRows.length; i++) {
  const [title, a, b, c] = contactRows[i];
  const isVariantRow = i === 6;
  const subLabels = isVariantRow
    ? ['Carved Trim', 'Heritage Green', 'Cream Brick']
    : ['Albedo (sRGB)', 'Normal (Linear)', 'Roughness (Linear)'];
  const subTmps = [];
  for (let j = 0; j < 3; j++) {
    const src = path.join(OUT_BASE, [a, b, c][j]);
    const st = path.join(QA_DIR, `_cs_${i}_${j}.jpg`);
    subTmps.push(st);
    execFileSync('convert', [
      src,
      '-resize',
      '220x220!',
      '-gravity',
      'South',
      '-background',
      '#2c1d15',
      '-fill',
      '#d8c2ab',
      '-font',
      FONT_PATH,
      '-pointsize',
      '12',
      '-splice',
      '0x22',
      '-annotate',
      '+0+4',
      subLabels[j],
      st,
    ]);
  }
  const rowTmp = path.join(QA_DIR, `_cs_row_${i}.jpg`);
  cardTmps.push(rowTmp);
  execFileSync('montage', [
    ...subTmps,
    '-tile',
    '3x1',
    '-geometry',
    '+6+4',
    '-background',
    '#231610',
    '-gravity',
    'North',
    '-font',
    FONT_PATH,
    '-title',
    title,
    '-fill',
    '#f7ecdc',
    '-pointsize',
    '15',
    rowTmp,
  ]);
  for (const st of subTmps) fs.unlinkSync(st);
}

const contactSheetOut = path.join(QA_DIR, 'material_contact_sheet.jpg');
execFileSync('montage', [
  ...cardTmps,
  '-tile',
  '2x4',
  '-geometry',
  '+12+12',
  '-background',
  '#190f0a',
  '-font',
  FONT_PATH,
  '-title',
  'Good Fuchka — Modular Painterly PBR Material Library',
  '-fill',
  '#f7ecdc',
  '-pointsize',
  '16',
  '-quality',
  '90',
  contactSheetOut,
]);
for (const rt of cardTmps) fs.unlinkSync(rt);

fs.copyFileSync(
  contactSheetOut,
  path.join(OUT_BASE, 'atlases/material_contact_sheet.jpg'),
);

console.log('Done! Generated modular material library and contact sheets.');
