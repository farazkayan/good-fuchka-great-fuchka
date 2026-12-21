import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  COUNTER_MATERIAL_LIST,
  FLOOR_MATERIAL_LIST,
  MATERIAL_BY_ID,
  MATERIAL_DEFINITIONS,
  METAL_ATLAS_REGIONS,
  WALL_MATERIAL_LIST,
  WOOD_ARCHITECTURE_THEMES,
  estimateTextureMemoryBytes,
  getMaterialDefinition,
} from './materialCatalog';

const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');

describe('Modular Material Catalog (Task 017.6)', () => {
  it('defines unique material IDs and valid PBR parameter bounds', () => {
    assert.equal(MATERIAL_BY_ID.size, MATERIAL_DEFINITIONS.length);
    for (const def of MATERIAL_DEFINITIONS) {
      assert.ok(def.id.length > 0);
      assert.ok(def.roughness >= 0.05 && def.roughness <= 1.0, `${def.id} roughness in [0.05, 1]`);
      assert.ok(def.metalness >= 0.0 && def.metalness <= 1.0, `${def.id} metalness in [0, 1]`);
      assert.ok(def.normalScale >= 0 && def.normalScale <= 2.0, `${def.id} normalScale reasonable`);
      assert.ok(def.repeatU > 0 && def.repeatV > 0, `${def.id} repeats positive`);
      assert.ok(
        def.resolution === 512 || def.resolution === 1024,
        `${def.id} uses power-of-two GPU-friendly resolution`,
      );
    }
  });

  it('references existing files on disk for every albedo, normal, and roughness URL', () => {
    for (const def of MATERIAL_DEFINITIONS) {
      const urls = [def.albedoUrl, def.normalUrl, def.roughnessUrl].filter(
        (u): u is string => Boolean(u),
      );
      for (const url of urls) {
        assert.ok(url.startsWith('/assets/restaurant/'), `URL under restaurant library: ${url}`);
        const diskPath = path.join(PUBLIC_ROOT, url);
        assert.ok(fs.existsSync(diskPath), `Asset exists on disk: ${diskPath}`);
      }
    }
  });

  it('resolves every WoodArchitectureTheme to valid wood & wainscoting material IDs', () => {
    assert.ok(WOOD_ARCHITECTURE_THEMES.length >= 3);
    for (const theme of WOOD_ARCHITECTURE_THEMES) {
      const primary = getMaterialDefinition(theme.primaryWoodId);
      const dark = getMaterialDefinition(theme.darkWoodId);
      const wainscot = getMaterialDefinition(theme.wainscotingId);
      assert.equal(primary.category, 'wood');
      assert.equal(dark.category, 'wood');
      assert.equal(wainscot.category, 'wood');
      assert.equal(wainscot.wrapT, 'clamp', 'Wainscoting clamps vertically to avoid panel stacking');
    }
  });

  it('enforces generous non-overlapping UV gutters in the Metal & Ceramic Accents Atlas', () => {
    const regions = Object.values(METAL_ATLAS_REGIONS);
    assert.equal(regions.length, 4);
    for (const r of regions) {
      assert.ok(r.gutterPx >= 16, `${r.id} has >= 16px mipmap gutter`);
      assert.ok(r.u0 > 0 && r.u1 < 1 && r.u1 > r.u0, `${r.id} valid U bounds`);
      assert.ok(r.v0 > 0 && r.v1 < 1 && r.v1 > r.v0, `${r.id} valid V bounds`);
    }
    // Check pairwise non-overlap
    for (let i = 0; i < regions.length; i++) {
      for (let j = i + 1; j < regions.length; j++) {
        const a = regions[i]!;
        const b = regions[j]!;
        const overlapU = a.u0 < b.u1 && a.u1 > b.u0;
        const overlapV = a.v0 < b.v1 && a.v1 > b.v0;
        assert.equal(overlapU && overlapV, false, `Atlas regions ${a.id} and ${b.id} must not overlap`);
      }
    }
  });

  it('includes generated flagship walls, floors, and counters in curated switcher lists', () => {
    assert.ok(WALL_MATERIAL_LIST.some((m) => m.id === 'plaster_aged_lime'));
    assert.ok(WALL_MATERIAL_LIST.some((m) => m.id === 'brick_maple_heritage'));
    assert.ok(FLOOR_MATERIAL_LIST.some((m) => m.id === 'floor_warm_quarry_tile'));
    assert.ok(COUNTER_MATERIAL_LIST.some((m) => m.id === 'counter_slab_oak_default'));
  });

  it('computes accurate mipmapped RGBA8 GPU texture memory estimates', () => {
    const bytes1024 = estimateTextureMemoryBytes(1024, 1024, true);
    const mb1024 = bytes1024 / (1024 * 1024);
    assert.ok(mb1024 > 5.2 && mb1024 < 5.4, `1024x1024 RGBA8 + mipmaps ~5.33MB, got ${mb1024}`);
    const bytesNoMip = estimateTextureMemoryBytes(512, 512, false);
    assert.equal(bytesNoMip, 512 * 512 * 4);
  });
});
