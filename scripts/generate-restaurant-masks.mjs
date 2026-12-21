import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  AUTHORED_WALL_PANELS,
  LOGICAL_SHELL_HEIGHT,
  LOGICAL_SHELL_WIDTH,
  PROTECTED_STRUCTURE_REGIONS,
  WALL_PLANE_CODE,
  getTracedFloorTopY,
  pointInPolygon,
} from '../src/game/customization/wallGeometry.ts';

const ROOT = process.cwd();
const MASK_DIR = path.join(ROOT, 'public', 'assets', 'restaurant', 'masks');
const QA_DIR_0175 = path.join(ROOT, 'qa_output', 'task017_5');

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

function writeWhiteAlphaMaskPng(filePath, w, h, alpha) {
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 255;
    rgba[i * 4 + 1] = 255;
    rgba[i * 4 + 2] = 255;
    rgba[i * 4 + 3] = alpha[i];
  }
  fs.writeFileSync(filePath, encodeRgbaPng(w, h, rgba));
}

/**
 * Two-pass Chamfer distance transform computing distance (in pixels, capped at maxDist)
 * from the nearest non-wall pixel (`alpha < 128`). Used to bake smooth architectural
 * contact ambient occlusion along timber studs, rails, ceiling beams, and corbels
 * without copying any old brick seams or plaster cracks!
 */
function computeEdgeDistance(alpha, w, h, maxDist = 28) {
  const dist = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    dist[i] = alpha[i] >= 128 ? maxDist : 0;
  }
  // Forward pass
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const idx = row + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x > 0) d = Math.min(d, dist[idx - 1] + 1);
      if (y > 0) d = Math.min(d, dist[idx - w] + 1);
      if (x > 0 && y > 0) d = Math.min(d, dist[idx - w - 1] + 1.414);
      if (x < w - 1 && y > 0) d = Math.min(d, dist[idx - w + 1] + 1.414);
      dist[idx] = d;
    }
  }
  // Backward pass
  for (let y = h - 1; y >= 0; y--) {
    const row = y * w;
    for (let x = w - 1; x >= 0; x--) {
      const idx = row + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x < w - 1) d = Math.min(d, dist[idx + 1] + 1);
      if (y < h - 1) d = Math.min(d, dist[idx + w] + 1);
      if (x < w - 1 && y < h - 1) d = Math.min(d, dist[idx + w + 1] + 1.414);
      if (x > 0 && y < h - 1) d = Math.min(d, dist[idx + w - 1] + 1.414);
      dist[idx] = Math.min(maxDist, d);
    }
  }
  return dist;
}

fs.mkdirSync(MASK_DIR, { recursive: true });
fs.mkdirSync(QA_DIR_0175, { recursive: true });

const shell = decodePng(
  path.join(ROOT, 'public/assets/restaurant/architecture/interior_shell_master.png'),
);
const counter = decodePng(
  path.join(ROOT, 'public/assets/restaurant/architecture/counter_slab_oak_default.png'),
);

const W = LOGICAL_SHELL_WIDTH;
const H = LOGICAL_SHELL_HEIGHT;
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
const floorAlpha = new Uint8Array(W * H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const shellA = shell1280[(y * W + x) * 4 + 3];
    if (shellA < 235) continue;
    const baseY = getTracedFloorTopY(x);
    const diff = y - baseY;
    if (diff >= 1.5) {
      floorAlpha[y * W + x] = 255;
    } else if (diff > -0.5) {
      floorAlpha[y * W + x] = Math.round(((diff + 0.5) / 2) * 255);
    }
  }
}
writeWhiteAlphaMaskPng(path.join(MASK_DIR, 'floor_surface_mask.png'), W, H, floorAlpha);

// =========================================================================
// 2. AUTHORED ARCHITECTURAL WALL MASK (Task 017.5 — 19 Explicit Wall Panels)
//    Channel packing:
//      A = 2x2 supersampled anti-aliased wall coverage (0..255)
//          strictly 0 on transparent glass cutouts & protected structure regions
//      G = WALL_PLANE_CODE[planeId] * 40 (40=left, 80=right, 120=back, 160=revL, 200=revR)
//      R = smooth low-frequency architectural edge AO + daylight gradient (neutral = 200)
//          ZERO old brick seams or old peeling-plaster cracks!
//      B = panel subtle warm-sunlight factor (200 neutral, slightly warmer on reveals)
// =========================================================================
const SUB_OFFSETS = [
  [0.25, 0.25],
  [0.75, 0.25],
  [0.25, 0.75],
  [0.75, 0.75],
];

// Precompute bounding boxes for fast rasterization
const panelBounds = AUTHORED_WALL_PANELS.map((panel) => {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const pt of panel.polygon) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  return { panel, minX: Math.floor(minX) - 1, maxX: Math.ceil(maxX) + 1, minY: Math.floor(minY) - 1, maxY: Math.ceil(maxY) + 1 };
});

const protectedBounds = PROTECTED_STRUCTURE_REGIONS.map((region) => {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const pt of region.polygon) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  return { region, minX: Math.floor(minX) - 1, maxX: Math.ceil(maxX) + 1, minY: Math.floor(minY) - 1, maxY: Math.ceil(maxY) + 1 };
});

function isPointProtected(px, py) {
  for (const pb of protectedBounds) {
    if (px < pb.minX || px > pb.maxX || py < pb.minY || py > pb.maxY) continue;
    if (pointInPolygon(px, py, pb.region.polygon)) return true;
  }
  return false;
}

const wallAlpha = new Uint8Array(W * H);
const wallPlaneCode = new Uint8Array(W * H);
const protectedMask = new Uint8Array(W * H);

for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const idx = y * W + x;
    if (isPointProtected(x + 0.5, y + 0.5)) {
      protectedMask[idx] = 255;
      continue;
    }

    const shellA = shell1280[idx * 4 + 3];
    // Never paint onto transparent exterior window/door cutouts
    if (shellA < 235) continue;
    // Never paint below traced floor boundary
    if (y >= getTracedFloorTopY(x) - 1.5) continue;

    // Quick bounding-box precheck across panels
    let candidatePanels = null;
    for (const pb of panelBounds) {
      if (x >= pb.minX && x <= pb.maxX && y >= pb.minY && y <= pb.maxY) {
        if (!candidatePanels) candidatePanels = [];
        candidatePanels.push(pb.panel);
      }
    }
    if (!candidatePanels) continue;

    let hits = 0;
    let matchedPlane = 0;
    for (const [ox, oy] of SUB_OFFSETS) {
      const sx = x + ox;
      const sy = y + oy;
      if (isPointProtected(sx, sy)) continue;
      for (const panel of candidatePanels) {
        if (pointInPolygon(sx, sy, panel.polygon)) {
          hits++;
          matchedPlane = WALL_PLANE_CODE[panel.planeId];
          break;
        }
      }
    }

    if (hits > 0) {
      wallAlpha[idx] = Math.round((hits / 4) * 255);
      wallPlaneCode[idx] = matchedPlane;
    }
  }
}

// Compute smooth architectural contact AO inside each authored panel
const wallEdgeDist = computeEdgeDistance(wallAlpha, W, H, 26);

const wallMaskRgba = new Uint8Array(W * H * 4);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const idx = y * W + x;
    const a = wallAlpha[idx];
    if (a === 0) continue;

    const plane = wallPlaneCode[idx];
    const d = wallEdgeDist[idx];

    // Smooth contact AO along timber studs, rails, ceiling beams, and curved corbels:
    // t=0 right next to timber -> 0.80 shading; ramps smoothly over 14px to 1.00 inside panel
    const aoT = Math.min(1, d / 14);
    const smoothAo = aoT * aoT * (3 - 2 * aoT);
    let lightFactor = 0.81 + 0.19 * smoothAo;

    // Gentle room daylight falloff (matches Maple Row's bright storefront windows):
    if (plane === WALL_PLANE_CODE.left_wall) {
      // Slightly brighter near the back storefront window corner (x=132), softly cozier near outer edge (x=0)
      const depthGrad = 0.93 + (x / 136) * 0.08;
      // Subtle vertical shadow under upper ceiling beam & near floor baseboard
      const vertGrad = y < 220 ? 0.94 + ((y - 135) / 85) * 0.06 : y > 530 ? 0.98 - ((y - 530) / 90) * 0.06 : 1.0;
      lightFactor *= depthGrad * vertGrad;
    } else if (plane === WALL_PLANE_CODE.right_wall) {
      const rx = 1280 - x;
      const depthGrad = 0.95 + (rx / 136) * 0.07;
      const vertGrad = y < 220 ? 0.94 + ((y - 135) / 85) * 0.06 : y > 530 ? 0.98 - ((y - 530) / 90) * 0.06 : 1.0;
      lightFactor *= depthGrad * vertGrad;
    } else if (plane === WALL_PLANE_CODE.back_wall) {
      // Back wall upper spandrels sit gently beneath the ceiling overhang
      const spandrelVert = 0.89 + Math.min(1, Math.max(0, (y - 180) / 46)) * 0.11;
      lightFactor *= spandrelVert;
    } else if (plane === WALL_PLANE_CODE.reveal_left || plane === WALL_PLANE_CODE.reveal_right) {
      // Sunlit window jamb reveals catch soft warm daylight
      lightFactor *= 1.07;
    }

    // Encode lighting around neutral=200 (1.00) so SurfaceCompositor can decode `r / 200`
    const encodedLight = Math.max(120, Math.min(245, Math.round(lightFactor * 200)));
    const encodedWarmth =
      plane === WALL_PLANE_CODE.reveal_left || plane === WALL_PLANE_CODE.reveal_right
        ? 222
        : 200;

    wallMaskRgba[idx * 4] = encodedLight;
    wallMaskRgba[idx * 4 + 1] = plane * 40;
    wallMaskRgba[idx * 4 + 2] = encodedWarmth;
    wallMaskRgba[idx * 4 + 3] = a;
  }
}

fs.writeFileSync(
  path.join(MASK_DIR, 'wall_plaster_mask.png'),
  encodeRgbaPng(W, H, wallMaskRgba),
);

// =========================================================================
// 3. FULL-WIDTH CONTINUOUS COUNTER WORKTOP MASK (1280x104)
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
writeWhiteAlphaMaskPng(path.join(MASK_DIR, 'counter_finish_mask.png'), CW, CH, counterSoft);

// =========================================================================
// 4. TASK 017.5 QA OVERLAYS (wall regions, structure protection, floor, counter)
// =========================================================================
const PLANE_TINTS = {
  1: [16, 185, 168], // left_wall: teal
  2: [242, 164, 34], // right_wall: warm amber
  3: [56, 152, 236], // back_wall spandrels: sky blue
  4: [176, 88, 224], // reveal_left: violet
  5: [176, 88, 224], // reveal_right: violet
};

// 4a. wall_mask_regions.png
{
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      let r = shell1280[idx * 4];
      let g = shell1280[idx * 4 + 1];
      let b = shell1280[idx * 4 + 2];
      const a = shell1280[idx * 4 + 3];
      if (a < 20) {
        r = 222;
        g = 234;
        b = 244;
      }
      const ma = wallAlpha[idx] / 255;
      if (ma > 0) {
        const tint = PLANE_TINTS[wallPlaneCode[idx]] || [22, 188, 174];
        const isBorder = wallEdgeDist[idx] <= 1.6;
        const k = isBorder ? 0.92 : ma * 0.62;
        r = Math.round(r * (1 - k) + tint[0] * k);
        g = Math.round(g * (1 - k) + tint[1] * k);
        b = Math.round(b * (1 - k) + tint[2] * k);
      }
      out[idx * 4] = r;
      out[idx * 4 + 1] = g;
      out[idx * 4 + 2] = b;
      out[idx * 4 + 3] = 255;
    }
  }
  fs.writeFileSync(path.join(QA_DIR_0175, 'wall_mask_regions.png'), encodeRgbaPng(W, H, out));
}

// 4b. wall_structure_protection.png
{
  const out = new Uint8Array(W * H * 4);
  let overlapPx = 0;
  for (let i = 0; i < W * H; i++) {
    let r = shell1280[i * 4];
    let g = shell1280[i * 4 + 1];
    let b = shell1280[i * 4 + 2];
    const a = shell1280[i * 4 + 3];
    if (a < 20) {
      r = 222;
      g = 234;
      b = 244;
    }
    const isWall = wallAlpha[i] > 0;
    const isProt = protectedMask[i] > 0;
    if (isWall && isProt) {
      overlapPx++;
      r = 255;
      g = 240;
      b = 30;
    } else if (isProt) {
      const k = 0.45;
      r = Math.round(r * (1 - k) + 235 * k);
      g = Math.round(g * (1 - k) + 64 * k);
      b = Math.round(b * (1 - k) + 52 * k);
    } else if (isWall) {
      const k = (wallAlpha[i] / 255) * 0.58;
      r = Math.round(r * (1 - k) + 18 * k);
      g = Math.round(g * (1 - k) + 186 * k);
      b = Math.round(b * (1 - k) + 168 * k);
    }
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    out[i * 4 + 3] = 255;
  }
  fs.writeFileSync(
    path.join(QA_DIR_0175, 'wall_structure_protection.png'),
    encodeRgbaPng(W, H, out),
  );
  console.log(`Structure overlap check: ${overlapPx} pixels`);
}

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
  path.join(QA_DIR_0175, 'floor_mask_qa.png'),
  shell1280,
  W,
  H,
  floorAlpha,
  [235, 160, 38],
  0.58,
);
writeQaOverlay(
  path.join(QA_DIR_0175, 'counter_mask_qa.png'),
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
console.log('Task 017.5 authored masks & QA overlays generated:', {
  authored_wall_panels: AUTHORED_WALL_PANELS.length,
  protected_structure_regions: PROTECTED_STRUCTURE_REGIONS.length,
  wall_plaster_mask: `${wallPx} px (${((wallPx / (W * H)) * 100).toFixed(2)}%)`,
  floor_surface_mask: `${floorPx} px (${((floorPx / (W * H)) * 100).toFixed(2)}%)`,
  counter_finish_mask: `${counterPx} px (${((counterPx / (CW * CH)) * 100).toFixed(2)}%)`,
});
