import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const MASK_DIR = path.join(ROOT, 'public', 'assets', 'restaurant', 'masks');
const QA_DIR = path.join(ROOT, 'qa_output');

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
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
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

function morphClose(bin, w, h) {
  // Dilate then erode 1px to remove 1px speckle holes without leaking across timber beams
  const dil = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let m = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (bin[(y + dy) * w + (x + dx)]) {
            m = 1;
            break;
          }
        }
        if (m) break;
      }
      dil[y * w + x] = m;
    }
  }
  const ero = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let m = 1;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dil[(y + dy) * w + (x + dx)]) {
            m = 0;
            break;
          }
        }
        if (!m) break;
      }
      ero[y * w + x] = m;
    }
  }
  return ero;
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

const shell = decodePng(path.join(ROOT, 'public/assets/restaurant/architecture/interior_shell_master.png'));
const counter = decodePng(path.join(ROOT, 'public/assets/restaurant/architecture/counter_slab_oak_default.png'));

const W = 1280;
const H = 720;
const sx = shell.w / W;
const sy = shell.h / H;

// Sample shell at 1280x720 with 2x2 box average for clean antialiasing
const shell1280 = new Uint8Array(W * H * 4);
for (let y = 0; y < H; y++) {
  const y0 = Math.min(shell.h - 1, Math.floor(y * sy));
  const y1 = Math.min(shell.h - 1, Math.ceil((y + 0.5) * sy));
  for (let x = 0; x < W; x++) {
    const x0 = Math.min(shell.w - 1, Math.floor(x * sx));
    const x1 = Math.min(shell.w - 1, Math.ceil((x + 0.5) * sx));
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
// 1. FLOOR SURFACE MASK (exact trapezoid below baseboard, excluding post bases)
// =========================================================================
const floorAlpha = new Uint8Array(W * H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    // Baseboard line in 1280x720 space (measured directly from shell ink lines)
    let baseY = 578.5;
    if (x < 140) {
      baseY = 624.5 - (x / 140) * (624.5 - 578.5);
    } else if (x > 1140) {
      baseY = 578.5 + ((x - 1140) / 140) * (624.5 - 578.5);
    }

    // Timber posts extend slightly lower (~3-4px) onto the floor at their bases
    if ((x >= 139 && x <= 174) || (x >= 299 && x <= 333) || (x >= 565 && x <= 603) || (x >= 847 && x <= 885) || (x >= 1107 && x <= 1143)) {
      baseY += 3.5;
    }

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
// 2. WALL PLASTER MASK (strictly plaster regions: excludes brick, timber, window cutouts, floor)
// =========================================================================
// Side wall bays (between timber studs, above baseboard, below ceiling wall-beam)
// Plus upper back-wall plaster spandrel above windows/door (between timber columns/corbels)
// Plus sunlit plaster jamb reveals inside window recesses
function isInWallCandidateZone(x, y) {
  // Baseboard floor ceiling guard
  let baseY = 574;
  if (x < 140) baseY = 618 - (x / 140) * (618 - 574);
  else if (x > 1140) baseY = 574 + ((x - 1140) / 140) * (618 - 574);
  if (y >= baseY) return false;

  // Left side wall (strictly inside ceiling-to-floor wall plane, excluding vertical timber studs & horizontal wood rail)
  if (x >= 0 && x <= 136) {
    const topY = 126 + (x / 136) * (175 - 126);
    if (y <= topY) return false;
    // Exclude vertical timber studs (measured at x≈30..44, x≈79..93) and horizontal mid-rail (y≈352..372 sloping slightly)
    const railY = 368 - (x / 136) * 22;
    if (Math.abs(y - railY) < 9) return false;
    if ((x >= 27 && x <= 45) || (x >= 77 && x <= 94) || x >= 127) return false;
    // Exclude curved corbel top-right corner of left wall
    if (x > 94 && y < 236) return false;
    return true;
  }

  // Right side wall (symmetric mirror)
  if (x >= 1144 && x <= 1279) {
    const dx = 1279 - x;
    const topY = 126 + (dx / 136) * (175 - 126);
    if (y <= topY) return false;
    const railY = 368 - (dx / 136) * 22;
    if (Math.abs(y - railY) < 9) return false;
    if ((x >= 1235 && x <= 1254) || (x >= 1185 && x <= 1203) || x <= 1152) return false;
    if (x < 1186 && y < 236) return false;
    return true;
  }

  // Back-wall upper plaster spandrels (above door and 3 window bays, strictly between columns & corbels)
  if (y >= 179 && y <= 228) {
    // Above door (174..300)
    if (x >= 174 && x <= 298 && y <= 214) return true;
    // Above left window bay (358..552)
    if (x >= 354 && x <= 558) return true;
    // Above center window bay (614..836)
    if (x >= 612 && x <= 838) return true;
    // Above right window bay (894..1094)
    if (x >= 892 && x <= 1094) return true;
  }

  // Rightmost window recess plaster reveal (sunlit plaster cheek beside right bay window, x≈1075..1109, y≈226..505)
  if (x >= 1074 && x <= 1109 && y >= 224 && y <= 506) return true;
  // Left recess plaster cheek beside center/right columns (x≈362..378, y≈224..502; x≈604..620; x≈874..884)
  if (x >= 604 && x <= 621 && y >= 224 && y <= 504) return true;
  if (x >= 872 && x <= 885 && y >= 224 && y <= 504) return true;

  return false;
}

// Classify pixels inside candidate wall zones: keep warm cream plaster, EXCLUDE red brick, dark wood timber, and transparent glass!
const wallBin = new Uint8Array(W * H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    if (!isInWallCandidateZone(x, y)) continue;
    const o = (y * W + x) * 4;
    const r = shell1280[o];
    const g = shell1280[o + 1];
    const b = shell1280[o + 2];
    const a = shell1280[o + 3];
    if (a < 235) continue; // exclude transparent glass cutouts

    const [h, s, v] = rgbToHsv(r, g, b);
    // Warm cream plaster in this illustration has:
    // High luminance (v >= 0.56), low-to-moderate saturation (s <= 0.36), and warm cream/tan hue (h 25..55)
    // Exposed red brick has lower hue (h < 25) and/or higher redness (r - g > 38) and higher saturation!
    // Timber wood framing has lower value (v < 0.62) and higher saturation (s > 0.36)!
    const isBrick = (r - g > 34 && r - b > 52) || (h < 24 && s > 0.28);
    const isDarkTimber = v < 0.52 || (v < 0.66 && s > 0.38);
    const isPlaster = !isBrick && !isDarkTimber && v >= 0.52 && s <= 0.40;
    if (isPlaster) {
      wallBin[y * W + x] = 1;
    }
  }
}

const wallClosed = morphClose(wallBin, W, H);
const wallRawAlpha = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) wallRawAlpha[i] = wallClosed[i] ? 255 : 0;
const wallAlpha = blurAlpha(wallRawAlpha, W, H, 1);
writeMaskPng(path.join(MASK_DIR, 'wall_plaster_mask.png'), W, H, wallAlpha);

// =========================================================================
// 3. COUNTER FINISH MASK (derived strictly from counter_slab_oak_default.png)
// =========================================================================
// Counter bbox in 2720x1530 was x: 102..2617, y: 553..978 (2516x426)
// Export a crisp 1280x218 mask aligned to the exact cropped slab silhouette (excluding dark outer ink border)
const CW = 1280;
const CH = 218;
const srcX0 = 102;
const srcY0 = 553;
const srcW = 2516;
const srcH = 426;
const counterAlpha = new Uint8Array(CW * CH);
const counterBin = new Uint8Array(CW * CH);
for (let y = 0; y < CH; y++) {
  const syPx = Math.min(counter.h - 1, Math.round(srcY0 + (y / CH) * srcH));
  for (let x = 0; x < CW; x++) {
    const sxPx = Math.min(counter.w - 1, Math.round(srcX0 + (x / CW) * srcW));
    const idx = (syPx * counter.w + sxPx) * 4;
    const a = counter.rgba[idx + 3];
    if (a > 180) {
      counterBin[y * CW + x] = 1;
    }
  }
}
// Inset by 2px so the dark hand-inked outline of counter_slab_oak_default remains untouched!
for (let y = 2; y < CH - 2; y++) {
  for (let x = 2; x < CW - 2; x++) {
    if (
      counterBin[y * CW + x] &&
      counterBin[(y - 2) * CW + x] &&
      counterBin[(y + 2) * CW + x] &&
      counterBin[y * CW + (x - 2)] &&
      counterBin[y * CW + (x + 2)]
    ) {
      counterAlpha[y * CW + x] = 255;
    }
  }
}
const counterSoft = blurAlpha(counterAlpha, CW, CH, 1);
writeMaskPng(path.join(MASK_DIR, 'counter_finish_mask.png'), CW, CH, counterSoft);

// =========================================================================
// 4. QA PREVIEW OVERLAY (verify zero leaks over brick, timber, or windows!)
// =========================================================================
const qa = new Uint8Array(shell1280);
for (let i = 0; i < W * H; i++) {
  const wa = wallAlpha[i] / 255;
  const fa = floorAlpha[i] / 255;
  if (wa > 0) {
    // Tint wall mask teal (40, 175, 160)
    const k = wa * 0.58;
    qa[i * 4] = Math.round(qa[i * 4] * (1 - k) + 40 * k);
    qa[i * 4 + 1] = Math.round(qa[i * 4 + 1] * (1 - k) + 175 * k);
    qa[i * 4 + 2] = Math.round(qa[i * 4 + 2] * (1 - k) + 160 * k);
    qa[i * 4 + 3] = 255;
  }
  if (fa > 0) {
    // Tint floor mask warm gold (225, 165, 50)
    const k = fa * 0.55;
    qa[i * 4] = Math.round(qa[i * 4] * (1 - k) + 225 * k);
    qa[i * 4 + 1] = Math.round(qa[i * 4 + 1] * (1 - k) + 165 * k);
    qa[i * 4 + 2] = Math.round(qa[i * 4 + 2] * (1 - k) + 50 * k);
    qa[i * 4 + 3] = 255;
  }
}
fs.writeFileSync(path.join(QA_DIR, 'mask_qa_preview.png'), encodeRgbaPng(W, H, qa));

const wallPx = wallAlpha.reduce((s, v) => s + (v > 128 ? 1 : 0), 0);
const floorPx = floorAlpha.reduce((s, v) => s + (v > 128 ? 1 : 0), 0);
const counterPx = counterSoft.reduce((s, v) => s + (v > 128 ? 1 : 0), 0);
console.log('Generated precision masks:', {
  wall_plaster_mask: `${wallPx} px (${((wallPx / (W * H)) * 100).toFixed(1)}%)`,
  floor_surface_mask: `${floorPx} px (${((floorPx / (W * H)) * 100).toFixed(1)}%)`,
  counter_finish_mask: `${counterPx} px (${((counterPx / (CW * CH)) * 100).toFixed(1)}%)`,
});
