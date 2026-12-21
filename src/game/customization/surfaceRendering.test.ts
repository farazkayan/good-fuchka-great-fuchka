import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import {
  buildShadowCacheKey,
  computeShadowSpec,
  quantizeShadowWidth,
  resolveShadowTimeBand,
  SHADOW_CAST_DIRECTION,
} from './ShadowRenderer.ts';
import {
  computeLowFreqFloorIllumination,
  getCompositeCacheKey,
  getCounterMaterialProfile,
  getFloorMaterialProfile,
  getWallMaterialProfile,
} from './SurfaceCompositor.ts';
import { RENDER_BANDS } from './renderBands.ts';
import {
  computeAnchorRenderDepth,
  getAnchorById,
} from './restaurantAnchors.ts';
import {
  AUTHORED_WALL_PANELS,
  LOGICAL_SHELL_HEIGHT,
  LOGICAL_SHELL_WIDTH,
  PROTECTED_STRUCTURE_REGIONS,
  applyHomography,
  buildWallPlaneHomographies,
  decodeWallPlaneFromGreen,
  getTracedFloorTopY,
  pointInPolygon,
  solveQuadHomography,
} from './wallGeometry.ts';

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function decodePng(filePath: string): { w: number; h: number; rgba: Uint8Array } {
  const buf = fs.readFileSync(filePath);
  let pos = 8;
  let w = 0;
  let h = 0;
  const idats: Buffer[] = [];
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
    const f = raw[off++]!;
    const rowOff = y * stride;
    const prevOff = (y - 1) * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[off++]!;
      const l = i >= 4 ? rgba[rowOff + i - 4]! : 0;
      const u = y > 0 ? rgba[prevOff + i]! : 0;
      const ul = y > 0 && i >= 4 ? rgba[prevOff + i - 4]! : 0;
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

const ROOT = process.cwd();
const MASK_DIR = path.join(ROOT, 'public/assets/restaurant/masks');
const SHELL_PATH = path.join(
  ROOT,
  'public/assets/restaurant/architecture/interior_shell_master.png',
);

const wallMask = decodePng(path.join(MASK_DIR, 'wall_plaster_mask.png'));
const floorMask = decodePng(path.join(MASK_DIR, 'floor_surface_mask.png'));
const counterMask = decodePng(path.join(MASK_DIR, 'counter_finish_mask.png'));
const masterShell = decodePng(SHELL_PATH);

test('Task 017.5: All 19 authored wall panels have complete interior coverage (>= 92%) in wall_plaster_mask.png', () => {
  assert.equal(wallMask.w, LOGICAL_SHELL_WIDTH);
  assert.equal(wallMask.h, LOGICAL_SHELL_HEIGHT);
  assert.equal(AUTHORED_WALL_PANELS.length, 19);

  for (const panel of AUTHORED_WALL_PANELS) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of panel.polygon) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }

    let totalInside = 0;
    let covered = 0;
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      if (y < 0 || y >= wallMask.h) continue;
      for (let x = Math.floor(minX); x <= Math.ceil(maxX); x++) {
        if (x < 0 || x >= wallMask.w) continue;
        if (!pointInPolygon(x + 0.5, y + 0.5, panel.polygon)) continue;
        totalInside++;
        const pxIdx: number = (y * wallMask.w + x) * 4;
        const a: number = wallMask.rgba[pxIdx + 3]!;
        if (a >= 128) {
          covered++;
          const decodedPlane = decodeWallPlaneFromGreen(wallMask.rgba[pxIdx + 1]!);
          assert.equal(
            decodedPlane,
            panel.planeId,
            `Panel ${panel.id} pixel (${x},${y}) plane code mismatch`,
          );
          const encodedLight: number = wallMask.rgba[pxIdx]!;
          assert.ok(
            encodedLight >= 120 && encodedLight <= 245,
            `Panel ${panel.id} pixel (${x},${y}) smooth AO lighting out of bounds: ${encodedLight}`,
          );
        }
      }
    }

    const ratio = covered / Math.max(1, totalInside);
    assert.ok(
      ratio >= 0.92,
      `Authored wall panel "${panel.id}" coverage too low: ${(ratio * 100).toFixed(1)}% (${covered}/${totalInside})`,
    );
  }
});

test('Task 017.5: Zero structural leakage across all 14 protected timber, beam, frame, and wainscoting regions', () => {
  assert.equal(PROTECTED_STRUCTURE_REGIONS.length, 14);

  for (const region of PROTECTED_STRUCTURE_REGIONS) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of region.polygon) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }

    let solidLeakPx = 0;
    let aaEdgePx = 0;
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      if (y < 0 || y >= wallMask.h) continue;
      for (let x = Math.floor(minX); x <= Math.ceil(maxX); x++) {
        if (x < 0 || x >= wallMask.w) continue;
        if (!pointInPolygon(x + 0.5, y + 0.5, region.polygon)) continue;
        const a = wallMask.rgba[(y * wallMask.w + x) * 4 + 3]!;
        if (a > 128) solidLeakPx++;
        else if (a > 0) aaEdgePx++;
      }
    }

    assert.equal(
      solidLeakPx,
      0,
      `Protected region "${region.id}" has ${solidLeakPx} solid wall-mask leak pixels`,
    );
    assert.equal(
      aaEdgePx,
      0,
      `Protected region "${region.id}" has ${aaEdgePx} AA edge overlap pixels`,
    );
  }
});

test('Task 017.5: Zero wall or floor mask fill inside transparent door and window glass openings', () => {
  const sxScale = masterShell.w / LOGICAL_SHELL_WIDTH;
  const syScale = masterShell.h / LOGICAL_SHELL_HEIGHT;
  let transparentWindowPx = 0;
  let wallOverlap = 0;
  let floorOverlap = 0;

  for (let y = 0; y < LOGICAL_SHELL_HEIGHT; y++) {
    const py = Math.min(masterShell.h - 1, Math.floor((y + 0.5) * syScale));
    for (let x = 0; x < LOGICAL_SHELL_WIDTH; x++) {
      const px = Math.min(masterShell.w - 1, Math.floor((x + 0.5) * sxScale));
      const shellA = masterShell.rgba[(py * masterShell.w + px) * 4 + 3]!;
      if (shellA < 20) {
        transparentWindowPx++;
        const idx = (y * LOGICAL_SHELL_WIDTH + x) * 4;
        if (wallMask.rgba[idx + 3]! > 0) wallOverlap++;
        if (floorMask.rgba[idx + 3]! > 0) floorOverlap++;
      }
    }
  }

  assert.ok(transparentWindowPx > 100000, 'Expected substantial transparent exterior cutouts');
  assert.equal(wallOverlap, 0, `Wall mask leaked onto ${wallOverlap} transparent glass pixels`);
  assert.equal(floorOverlap, 0, `Floor mask leaked onto ${floorOverlap} transparent glass pixels`);
});

test('Task 017.5: Floor and counter masks respect traced boundaries and hand-inked borders', () => {
  assert.equal(floorMask.w, LOGICAL_SHELL_WIDTH);
  assert.equal(floorMask.h, LOGICAL_SHELL_HEIGHT);
  let bleedAboveBaseboard = 0;
  for (let y = 0; y < LOGICAL_SHELL_HEIGHT; y++) {
    for (let x = 0; x < LOGICAL_SHELL_WIDTH; x++) {
      const a = floorMask.rgba[(y * LOGICAL_SHELL_WIDTH + x) * 4 + 3]!;
      if (a > 0 && y < getTracedFloorTopY(x) - 1.0) {
        bleedAboveBaseboard++;
      }
    }
  }
  assert.equal(bleedAboveBaseboard, 0, 'Floor mask bled above traced baseboard/post boundary');

  assert.equal(counterMask.w, 1280);
  assert.equal(counterMask.h, 104);
  // Top hand-inked rim (y=0) & bottom rim (y=103) remain strictly clear of opaque fill
  for (let x = 0; x < 1280; x += 16) {
    assert.ok(counterMask.rgba[(0 * 1280 + x) * 4 + 3]! < 128);
    assert.ok(counterMask.rgba[(103 * 1280 + x) * 4 + 3]! < 128);
  }
});

test('Task 017.5: Projective quad homography maps corners accurately and keeps side-wall verticals vertical', () => {
  const src = [
    { x: 0, y: 132 },
    { x: 136, y: 180 },
    { x: 136, y: 580 },
    { x: 0, y: 626 },
  ] as const;
  const dst = [
    { x: 0, y: 0 },
    { x: 1.55, y: 0 },
    { x: 1.55, y: 2.25 },
    { x: 0, y: 2.25 },
  ] as const;
  const H = solveQuadHomography(src, dst);

  for (let i = 0; i < 4; i++) {
    const [u, v] = applyHomography(H, src[i]!.x, src[i]!.y);
    assert.ok(Math.abs(u - dst[i]!.x) < 1e-4, `Corner ${i} U mismatch: ${u}`);
    assert.ok(Math.abs(v - dst[i]!.y) < 1e-4, `Corner ${i} V mismatch: ${v}`);
  }

  // On left & right side walls, vertical columns (fixed x, varying y) MUST keep u constant
  // so Dusty Blue Beadboard vertical grooves stay strictly upright!
  const planes = buildWallPlaneHomographies(1.0);
  const [uLeftTop] = applyHomography(planes.left_wall, 60, 210);
  const [uLeftBot] = applyHomography(planes.left_wall, 60, 520);
  assert.ok(
    Math.abs(uLeftTop - uLeftBot) < 0.015,
    `Left wall vertical drifted horizontally: ${uLeftTop} vs ${uLeftBot}`,
  );

  const [uRightTop] = applyHomography(planes.right_wall, 1220, 210);
  const [uRightBot] = applyHomography(planes.right_wall, 1220, 520);
  assert.ok(
    Math.abs(uRightTop - uRightBot) < 0.015,
    `Right wall vertical drifted horizontally: ${uRightTop} vs ${uRightBot}`,
  );
});

test('Task 017.5: Low-frequency floor illumination removes narrow oak plank seams while preserving broad sun shafts', () => {
  const w = 160;
  const h = 40;
  const shell = new Uint8ClampedArray(w * h * 4);
  const mask = new Uint8ClampedArray(w * h * 4);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      mask[idx + 3] = 255;
      // Broad bright sunlit window shaft on right half (x >= 90), shaded left half (x < 70)
      let lum = x >= 90 ? 210 : 140;
      // Inject sharp 2px dark oak floorboard plank seam every 20px
      if (x % 20 === 0 || x % 20 === 1) {
        lum -= 90;
      }
      shell[idx] = lum;
      shell[idx + 1] = lum;
      shell[idx + 2] = lum;
      shell[idx + 3] = 255;
    }
  }

  const smooth = computeLowFreqFloorIllumination(shell, mask, w, h, 0);
  const midY = 20;
  // Compare seam pixel (x=40) vs adjacent plank center (x=48) -> seam ripple must be suppressed >85%
  const seamVal = smooth[midY * w + 40]!;
  const plankVal = smooth[midY * w + 48]!;
  const rawRipple = 90 / 255;
  const smoothRipple = Math.abs(plankVal - seamVal);
  assert.ok(
    smoothRipple < rawRipple * 0.15,
    `Oak seam ripple was not sufficiently smoothed: ${smoothRipple.toFixed(4)} vs raw ${rawRipple.toFixed(4)}`,
  );

  // Broad sun shaft difference between left shade (x=30) and right sun shaft (x=130) must remain clear
  const shadeVal = smooth[midY * w + 30]!;
  const sunVal = smooth[midY * w + 130]!;
  assert.ok(
    sunVal - shadeVal > 0.2,
    `Broad sunlit window shaft was lost: sun=${sunVal.toFixed(3)}, shade=${shadeVal.toFixed(3)}`,
  );
});

test('Task 017.5: Material profiles, render bands, and cached shadow specs obey lighting and depth invariants', () => {
  // Floor matte vs satin differentiation
  const slate = getFloorMaterialProfile('interior_floor_charcoal_slate');
  const terracotta = getFloorMaterialProfile('interior_floor_terracotta_quarry');
  const herringbone = getFloorMaterialProfile('interior_floor_honey_oak_herringbone');
  assert.equal(slate.satinSheen, 0);
  assert.equal(slate.matteMineral, true);
  assert.equal(terracotta.satinSheen, 0);
  assert.ok(herringbone.satinSheen > 0.04);

  // Counter polished marble vs honed soapstone differentiation
  const marble = getCounterMaterialProfile('counter_finish_ivory_marble');
  const soapstone = getCounterMaterialProfile('counter_finish_charcoal_soapstone');
  assert.ok(marble.specularStrength > soapstone.specularStrength * 4);
  assert.ok(getWallMaterialProfile('interior_wall_dusty_blue_beadboard').horizontalSupersampleSideWalls);

  // Composite cache key determinism
  assert.equal(
    getCompositeCacheKey('wall', 'interior_wall_sage_botanical'),
    'rc_comp_wall_interior_wall_sage_botanical',
  );

  // Authoritative RENDER_BANDS strictly ordered back-to-front
  assert.ok(RENDER_BANDS.EXTERIOR_PLATE < RENDER_BANDS.WINDOW_GLASS_REFLECTION);
  assert.ok(RENDER_BANDS.WINDOW_GLASS_REFLECTION < RENDER_BANDS.ARCHITECTURAL_SHELL);
  assert.ok(RENDER_BANDS.ARCHITECTURAL_SHELL < RENDER_BANDS.WALL_MATERIAL);
  assert.ok(RENDER_BANDS.WALL_MATERIAL < RENDER_BANDS.FLOOR_MATERIAL);
  assert.ok(RENDER_BANDS.FLOOR_MATERIAL < RENDER_BANDS.FLOOR_RUGS);
  assert.ok(RENDER_BANDS.FLOOR_RUGS < RENDER_BANDS.WINDOW_TREATMENTS);
  assert.ok(RENDER_BANDS.WINDOW_TREATMENTS < RENDER_BANDS.WALL_DECOR);
  assert.ok(RENDER_BANDS.WALL_DECOR < RENDER_BANDS.FLOOR_FURNITURE_BASE);
  assert.ok(RENDER_BANDS.FLOOR_FURNITURE_BASE < RENDER_BANDS.SEASONAL_GARLANDS);
  assert.ok(RENDER_BANDS.SEASONAL_GARLANDS < RENDER_BANDS.CEILING_LIGHTS);
  assert.ok(RENDER_BANDS.CEILING_LIGHTS < RENDER_BANDS.CUSTOMER_CHARACTER);
  assert.ok(RENDER_BANDS.CUSTOMER_CHARACTER < RENDER_BANDS.COUNTER_CABINET_BASE);
  assert.ok(RENDER_BANDS.COUNTER_CABINET_BASE < RENDER_BANDS.COUNTER_WORKTOP_BASE);
  assert.ok(RENDER_BANDS.COUNTER_WORKTOP_BASE < RENDER_BANDS.COUNTER_PROPS);

  // Front-row table strictly occludes rear-row table; tabletop strictly above parent table
  const rearTable = getAnchorById('table_right_bay')!;
  const frontTable = getAnchorById('table_center_front')!;
  const centerTop = getAnchorById('tabletop_center_l')!;
  assert.ok(computeAnchorRenderDepth(frontTable) > computeAnchorRenderDepth(rearTable));
  assert.ok(computeAnchorRenderDepth(centerTop) > computeAnchorRenderDepth(frontTable));

  // Coherent storefront down-right cast shadow & caching quantization
  assert.ok(SHADOW_CAST_DIRECTION.dx > 0 && SHADOW_CAST_DIRECTION.dy > 0);
  assert.equal(resolveShadowTimeBand('midday'), 'daylight');
  assert.equal(resolveShadowTimeBand('blue_hour'), 'evening');
  assert.equal(resolveShadowTimeBand('night'), 'evening');
  assert.equal(quantizeShadowWidth(119), 120);
  assert.equal(
    buildShadowCacheKey('table_round', 119, 'daylight'),
    buildShadowCacheKey('table_round', 121, 'daylight'),
  );
  const daySpec = computeShadowSpec('table_round', 120, 'daylight');
  const eveSpec = computeShadowSpec('table_round', 120, 'evening');
  assert.ok(daySpec.castOffsetX > eveSpec.castOffsetX);
  assert.ok(daySpec.castAlphaScale > eveSpec.castAlphaScale);
});
