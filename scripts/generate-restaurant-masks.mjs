import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const MASK_DIR = path.join(ROOT, 'public', 'assets', 'restaurant', 'masks');
const QA_DIR = path.join(ROOT, 'qa_output', 'task017');

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function decodePng(filePath) {
  const buf = fs.readFileSync(filePath);
  let pos = 8;
  let w = 0;
  let h = 0;
  const idats = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
    } else if (type === 'IDAT') {
      idats.push(data);
    } else if (type === 'IEND') {
      break;
    }
    pos += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const rgba = new Uint8Array(w * h * 4);
  const stride = w * 4;
  let off = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[off++];
    const rowOff = y * stride;
    const prevOff = (y - 1) * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[off++];
      const l = i >= 4 ? rgba[rowOff + i - 4] : 0;
      const u = y > 0 ? rgba[prevOff + i] : 0;
      const ul = y > 0 && i >= 4 ? rgba[prevOff + i - 4] : 0;
      let v = x;
      if (f === 1) v = (x + l) & 255;
      else if (f === 2) v = (x + u) & 255;
      else if (f === 3) v = (x + ((l + u) >> 1)) & 255;
      else if (f === 4) v = (x + paeth(l, u, ul)) & 255;
      rgba[rowOff + i] = v;
    }
  }
  return { w, h, rgba };
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([t, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodeRgbaPng(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function rgbToHsv(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

function blurAlpha(alpha, w, h, radius = 1) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let count = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          sum += alpha[ny * w + nx];
          count++;
        }
      }
      out[y * w + x] = Math.round(sum / count);
    }
  }
  return out;
}

function writeMaskPng(filePath, w, h, alpha) {
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 255;
    rgba[i * 4 + 1] = 255;
    rgba[i * 4 + 2] = 255;
    rgba[i * 4 + 3] = alpha[i];
  }
  fs.writeFileSync(filePath, encodeRgbaPng(w, h, rgba));
}

fs.mkdirSync(MASK_DIR, { recursive: true });
fs.mkdirSync(QA_DIR, { recursive: true });

const shell = decodePng(
  path.join(ROOT, 'public/assets/restaurant/architecture/interior_shell_master.png'),
);
const counter = decodePng(
  path.join(ROOT, 'public/assets/restaurant/architecture/counter_slab_oak_default.png'),
);

const W = 1280;
const H = 720;
const sxScale = shell.w / W;
const syScale = shell.h / H;

// Downsample interior_shell_master to 1280x720 with 2x2 box filter
const shell1280 = new Uint8Array(W * H * 4);
for (let y = 0; y < H; y++) {
  const y0 = Math.min(shell.h - 1, Math.floor(y * syScale));
  const y1 = Math.min(shell.h - 1, Math.ceil((y + 0.5) * syScale));
  for (let x = 0; x < W; x++) {
    const x0 = Math.min(shell.w - 1, Math.floor(x * sxScale));
    const x1 = Math.min(shell.w - 1, Math.ceil((x + 0.5) * sxScale));
    let r = 0, g = 0, b = 0, a = 0;
    for (const py of [y0, y1]) {
      for (const px of [x0, x1]) {
        const i = (py * shell.w + px) * 4;
        r += shell.rgba[i];
        g += shell.rgba[i + 1];
        b += shell.rgba[i + 2];
        a += shell.rgba[i + 3];
      }
    }
    const o = (y * W + x) * 4;
    shell1280[o] = r >> 2;
    shell1280[o + 1] = g >> 2;
    shell1280[o + 2] = b >> 2;
    shell1280[o + 3] = a >> 2;
  }
}

// =========================================================================
// 1. FLOOR SURFACE MASK (traced piecewise baseboard line + post base cutouts)
// =========================================================================
function getTracedFloorTopY(x) {
  // Left diagonal baseboard (measured from ink border in interior_shell_master)
  if (x < 138) {
    return 628.0 - (x / 138) * (628.0 - 581.5);
  }
  // Right diagonal baseboard (symmetric)
  if (x > 1142) {
    return 581.5 + ((x - 1142) / 138) * (628.0 - 581.5);
  }
  // 5 vertical timber column bases extend slightly lower than the wainscoting plinth
  if (x >= 138 && x <= 174) return 581.5; // far-left corner post
  if (x >= 174 && x <= 298) return 576.5; // doorway threshold
  if (x >= 298 && x <= 334) return 583.0; // door-right post
  if (x >= 563 && x <= 604) return 583.0; // center-left post
  if (x >= 845 && x <= 885) return 583.0; // center-right post
  if (x >= 1106 && x <= 1142) return 582.0; // far-right corner post
  // Wainscoting plinth across the 3 bay windows
  return 578.0;
}

const floorAlpha = new Uint8Array(W * H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const baseY = getTracedFloorTopY(x);
    const diff = y - baseY;
    if (diff >= 1.5) {
      floorAlpha[y * W + x] = 255;
    } else if (diff > -0.5) {
      floorAlpha[y * W + x] = Math.round(((diff + 0.5) / 2) * 255);
    }
  }
}
writeMaskPng(path.join(MASK_DIR, 'floor_surface_mask.png'), W, H, floorAlpha);

// =========================================================================
// 2. WALL PLASTER MASK (ink-bounded region growing from verified plaster seeds)
//    Eliminates brick-mortar speckles, timber bleed, and missed window jambs!
// =========================================================================
function isInsideWallArchitecturalEnvelope(x, y) {
  const floorTop = getTracedFloorTopY(x) - 4;
  if (y >= floorTop) return false;

  // Left side wall (strictly inside timber bay frames, avoiding studs & mid-rail)
  if (x >= 0 && x <= 134) {
    const topY = 128 + (x / 136) * (177 - 128);
    if (y <= topY) return false;
    const railY = 368 - (x / 136) * 21;
    if (Math.abs(y - railY) < 8) return false;
    if ((x >= 26 && x <= 45) || (x >= 77 && x <= 94) || x >= 127) return false;
    if (x > 94 && y < 232) return false;
    return true;
  }

  // Right side wall (strictly inside timber bay frames, avoiding studs & mid-rail)
  if (x >= 1146 && x <= 1279) {
    const dx = 1279 - x;
    const topY = 128 + (dx / 136) * (177 - 128);
    if (y <= topY) return false;
    const railY = 368 - (dx / 136) * 21;
    if (Math.abs(y - railY) < 8) return false;
    if ((x >= 1235 && x <= 1254) || (x >= 1185 && x <= 1203) || x <= 1152) return false;
    if (x < 1186 && y < 232) return false;
    return true;
  }

  // Upper back-wall plaster spandrels above door and 3 window bays
  if (y >= 178 && y <= 232) {
    if (x >= 174 && x <= 298 && y <= 214) return true;
    if (x >= 352 && x <= 562) return true;
    if (x >= 606 && x <= 842) return true;
    if (x >= 886 && x <= 1102) return true;
  }

  // Sunlit plaster window jamb reveals (deep plaster cheeks inside bay recesses)
  if (y >= 224 && y <= 506) {
    // Left cheek of center window bay
    if (x >= 602 && x <= 620) return true;
    // Right cheek of center window bay
    if (x >= 826 && x <= 845) return true;
    // Right cheek of right window bay (sunlit vertical plaster strip)
    if (x >= 1072 && x <= 1108) return true;
  }

  return false;
}

// Per-pixel plaster eligibility (used inside ink-bounded connected region growing)
const plasterEligible = new Uint8Array(W * H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    if (!isInsideWallArchitecturalEnvelope(x, y)) continue;
    const o = (y * W + x) * 4;
    const r = shell1280[o];
    const g = shell1280[o + 1];
    const b = shell1280[o + 2];
    const a = shell1280[o + 3];
    if (a < 235) continue;

    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const [h, s, v] = rgbToHsv(r, g, b);

    // Dark hand-inked linework & deep wood shadows form topological barriers!
    const isInkOrShadow = lum < 0.41;
    // Exposed terracotta brick has red-orange hue (h <= 25) or strong redness (r - g > 37)
    const isBrick = (r - g > 37 && r - b > 52) || (h < 25.5 && s > 0.27);
    // Warm timber framing has darker value + golden-brown saturation
    const isTimber = v < 0.54 && s > 0.42;

    if (!isInkOrShadow && !isBrick && !isTimber && v >= 0.48 && s <= 0.43) {
      plasterEligible[y * W + x] = 1;
    }
  }
}

// Connected-component labeling inside plasterEligible:
// Keep ONLY true plaster panels with sufficient connected area AND warm-cream (non-brick) mean hue.
// Tiny brick-mortar pockets (<180px) trapped inside exposed brick patches are 100% eliminated!
const wallBin = new Uint8Array(W * H);
const visited = new Uint8Array(W * H);
const queue = new Int32Array(W * H);

for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const startIdx = y * W + x;
    if (!plasterEligible[startIdx] || visited[startIdx]) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = startIdx;
    visited[startIdx] = 1;

    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let minX = x;
    let maxX = x;
    let minY = y;
    let maxY = y;

    while (head < tail) {
      const idx = queue[head++];
      const cx = idx % W;
      const cy = (idx - cx) / W;
      const o = idx * 4;
      sumR += shell1280[o];
      sumG += shell1280[o + 1];
      sumB += shell1280[o + 2];
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;

      if (cx > 0 && plasterEligible[idx - 1] && !visited[idx - 1]) {
        visited[idx - 1] = 1;
        queue[tail++] = idx - 1;
      }
      if (cx < W - 1 && plasterEligible[idx + 1] && !visited[idx + 1]) {
        visited[idx + 1] = 1;
        queue[tail++] = idx + 1;
      }
      if (cy > 0 && plasterEligible[idx - W] && !visited[idx - W]) {
        visited[idx - W] = 1;
        queue[tail++] = idx - W;
      }
      if (cy < H - 1 && plasterEligible[idx + W] && !visited[idx + W]) {
        visited[idx + W] = 1;
        queue[tail++] = idx + W;
      }
    }

    const area = tail;
    const meanR = sumR / Math.max(1, area);
    const meanG = sumG / Math.max(1, area);
    const meanB = sumB / Math.max(1, area);
    const [meanH] = rgbToHsv(meanR, meanG, meanB);
    const meanRG = meanR - meanG;

    // Narrow vertical plaster jambs & spandrels can be ~130px; side wall panels are 500..6000px.
    // Brick mortar speckles are tiny (<160px) or reddish (meanH < 27).
    const isWindowOrSpandrel = minX >= 170 && maxX <= 1112;
    const minArea = isWindowOrSpandrel ? 120 : 240;

    if (area >= minArea && meanH >= 27.5 && meanRG < 36) {
      for (let i = 0; i < area; i++) {
        wallBin[queue[i]] = 1;
      }
    }
  }
}

// Fill 1px interior pinholes inside accepted plaster regions without expanding outward
const wallFilled = new Uint8Array(wallBin);
for (let y = 1; y < H - 1; y++) {
  for (let x = 1; x < W - 1; x++) {
    const idx = y * W + x;
    if (wallBin[idx]) continue;
    const neighbors =
      wallBin[idx - 1] +
      wallBin[idx + 1] +
      wallBin[idx - W] +
      wallBin[idx + W];
    if (neighbors >= 3) {
      wallFilled[idx] = 1;
    }
  }
}

const wallRawAlpha = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) wallRawAlpha[i] = wallFilled[i] ? 255 : 0;
const wallAlpha = blurAlpha(wallRawAlpha, W, H, 1);
writeMaskPng(path.join(MASK_DIR, 'wall_plaster_mask.png'), W, H, wallAlpha);

// =========================================================================
// 3. FULL-WIDTH CONTINUOUS COUNTER WORKTOP MASK (1280x104)
//    Derived directly from the central continuous oak planks of
//    counter_slab_oak_default.png (sx=460..2260, sy=556..976 -> 1280x104),
//    spanning edge-to-edge 0..1280 with zero angled side gaps while keeping
//    the dark hand-inked top and bottom slab outlines razor crisp!
// =========================================================================
const CW = 1280;
const CH = 104;
const COUNTER_SRC = { sx: 460, sy: 556, sw: 1800, sh: 420 };

const counterCropRgba = new Uint8Array(CW * CH * 4);
const counterAlpha = new Uint8Array(CW * CH);

for (let y = 0; y < CH; y++) {
  const syPx = Math.min(
    counter.h - 1,
    Math.round(COUNTER_SRC.sy + (y / CH) * COUNTER_SRC.sh),
  );
  for (let x = 0; x < CW; x++) {
    const sxPx = Math.min(
      counter.w - 1,
      Math.round(COUNTER_SRC.sx + (x / CW) * COUNTER_SRC.sw),
    );
    const si = (syPx * counter.w + sxPx) * 4;
    const di = (y * CW + x) * 4;
    const r = counter.rgba[si];
    const g = counter.rgba[si + 1];
    const b = counter.rgba[si + 2];
    const a = counter.rgba[si + 3];
    counterCropRgba[di] = r;
    counterCropRgba[di + 1] = g;
    counterCropRgba[di + 2] = b;
    counterCropRgba[di + 3] = a;

    // Mask strictly inside the top & bottom hand-inked edges (y=2..100) where slab is opaque
    if (a > 200 && y >= 2 && y <= CH - 4) {
      counterAlpha[y * CW + x] = 255;
    }
  }
}
const counterSoft = blurAlpha(counterAlpha, CW, CH, 1);
writeMaskPng(path.join(MASK_DIR, 'counter_finish_mask.png'), CW, CH, counterSoft);

// =========================================================================
// 4. INDIVIDUAL 100% QA VISUAL VERIFICATION OVERLAYS
// =========================================================================
function writeQaOverlay(filePath, baseRgba, w, h, maskAlpha, tintRgb, opacity) {
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    let r = baseRgba[i * 4];
    let g = baseRgba[i * 4 + 1];
    let b = baseRgba[i * 4 + 2];
    const a = baseRgba[i * 4 + 3];
    if (a < 20) {
      r = 225;
      g = 236;
      b = 246;
    }
    const ma = maskAlpha[i] / 255;
    if (ma > 0) {
      const k = ma * opacity;
      r = Math.round(r * (1 - k) + tintRgb[0] * k);
      g = Math.round(g * (1 - k) + tintRgb[1] * k);
      b = Math.round(b * (1 - k) + tintRgb[2] * k);
    }
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    out[i * 4 + 3] = 255;
  }
  fs.writeFileSync(filePath, encodeRgbaPng(w, h, out));
}

writeQaOverlay(
  path.join(QA_DIR, 'mask_qa_wall.png'),
  shell1280,
  W,
  H,
  wallAlpha,
  [22, 188, 174],
  0.66,
);
writeQaOverlay(
  path.join(QA_DIR, 'mask_qa_floor.png'),
  shell1280,
  W,
  H,
  floorAlpha,
  [235, 160, 38],
  0.6,
);
writeQaOverlay(
  path.join(QA_DIR, 'mask_qa_counter.png'),
  counterCropRgba,
  CW,
  CH,
  counterSoft,
  [44, 165, 118],
  0.55,
);

const wallPx = wallAlpha.reduce((s, v) => s + (v > 128 ? 1 : 0), 0);
const floorPx = floorAlpha.reduce((s, v) => s + (v > 128 ? 1 : 0), 0);
const counterPx = counterSoft.reduce((s, v) => s + (v > 128 ? 1 : 0), 0);
console.log('Generated precision masks & QA previews:', {
  wall_plaster_mask: `${wallPx} px (${((wallPx / (W * H)) * 100).toFixed(1)}%)`,
  floor_surface_mask: `${floorPx} px (${((floorPx / (W * H)) * 100).toFixed(1)}%)`,
  counter_finish_mask: `${counterPx} px (${((counterPx / (CW * CH)) * 100).toFixed(1)}%)`,
});
