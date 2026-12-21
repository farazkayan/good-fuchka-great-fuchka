import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PrototypeAssetPool } from './assetPool';
import type { ProceduralTextureBundle, ShadowFootprintKind } from './proceduralTextures';
import {
  COUNTER_PROP_PLACEMENTS,
  CURTAIN_OPTIONS,
  FLOOR_FURNITURE_PLACEMENTS,
  LIVED_IN_ATLAS_PROPS,
  PENDANT_PLACEMENTS,
  ROOM_METRICS,
  WINDOW_BAYS_3D,
  logicalSizeToWorldAtZ,
  unprojectLogicalToHorizontalPlane,
  type PrototypeDecorPreset,
  type PrototypeTimeOfDay,
} from './roomModel';

export interface IllustratedPropsRig {
  readonly root: THREE.Group;
  readonly furnitureGroup: THREE.Group;
  readonly shadowDecalsGroup: THREE.Group;
  readonly counterPropsGroup: THREE.Group;
  readonly curtainsGroup: THREE.Group;
  readonly livedInDecorGroup: THREE.Group;
  loadAll(): Promise<void>;
  setCurtains(curtainId: string): Promise<void>;
  setDecorPreset(preset: PrototypeDecorPreset): void;
  setShadowsVisible(visible: boolean): void;
  setTimeOfDay(timeOfDay: PrototypeTimeOfDay): void;
  setWireframe(enabled: boolean): void;
  dispose(): void;
}

function mergeNormalized(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = geos.map((src) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') {
        g.deleteAttribute(k);
      }
    }
    src.dispose();
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) throw new Error('Failed to merge illustrated prop batch.');
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Places Maple Row's curated hand-painted illustrated assets cleanly inside real 3D space:
 * - Varied dining room furniture grounded strictly on y = 0 with batched footprint-specific soft shadows
 * - Braided jute rug lying flat in true perspective on y = 0.006
 * - Crisp Canvas-lettered Chalkboard Specials Menu & "GOOD FUCHKA • MAPLE ROW" wooden transom sign
 * - Curated lived-in Bengali café storytelling (atlas-extracted tabletop props, window sill
 *   botanicals & spice jars, framed thali art, fern print, spice shelf, trailing ivy, brass wall sconces)
 * - 3 batched terracotta pendant lamps with forged iron rods & localized warm glow pools
 * - Optional batched window curtains fitted across all 3 bay windows
 */
export function buildIllustratedProps(
  textures: ProceduralTextureBundle,
  assetPool: PrototypeAssetPool,
): IllustratedPropsRig {
  const root = new THREE.Group();
  root.name = 'illustrated_props_root';

  const furnitureGroup = new THREE.Group();
  furnitureGroup.name = 'layer_illustrated_furniture';
  const livedInDecorGroup = new THREE.Group();
  livedInDecorGroup.name = 'layer_lived_in_decor';
  const shadowDecalsGroup = new THREE.Group();
  shadowDecalsGroup.name = 'layer_contact_shadows';
  const counterPropsGroup = new THREE.Group();
  counterPropsGroup.name = 'layer_counter_props';
  const curtainsGroup = new THREE.Group();
  curtainsGroup.name = 'layer_window_curtains';

  root.add(
    shadowDecalsGroup,
    curtainsGroup,
    furnitureGroup,
    livedInDecorGroup,
    counterPropsGroup,
  );

  const trackedGeometries: THREE.BufferGeometry[] = [];
  const trackedMaterials: THREE.Material[] = [];
  const lampGlowMaterials: THREE.MeshBasicMaterial[] = [];
  const sconceGlowMaterials: THREE.MeshBasicMaterial[] = [];
  const shadowMaterials: THREE.MeshBasicMaterial[] = [];
  const livedInOnlyNodes: THREE.Object3D[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    trackedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    trackedMaterials.push(m);
    return m;
  };

  const createCutoutMesh = (
    texture: THREE.Texture,
    width: number,
    height: number,
    options?: {
      readonly flipX?: boolean;
      readonly bottomAnchored?: boolean;
      readonly castShadow?: boolean;
      readonly lit?: boolean;
    },
  ): THREE.Mesh => {
    const geo = trackGeo(new THREE.PlaneGeometry(width, height));
    if (options?.bottomAnchored) {
      geo.translate(0, height / 2, 0);
    }
    if (options?.flipX) {
      const uv = geo.attributes.uv;
      if (uv) {
        for (let i = 0; i < uv.count; i++) {
          uv.setX(i, 1 - uv.getX(i));
        }
        uv.needsUpdate = true;
      }
    }

    const mat = trackMat(
      options?.lit === false
        ? new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            alphaTest: 0.2,
            side: THREE.DoubleSide,
          })
        : new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: texture,
            transparent: true,
            alphaTest: 0.24,
            roughness: 0.94,
            metalness: 0.0,
            side: THREE.DoubleSide,
          }),
    );

    const mesh = new THREE.Mesh(geo, mat);
    if (options?.castShadow) {
      mesh.castShadow = true;
      const depthMat = trackMat(
        new THREE.MeshDepthMaterial({
          depthPacking: THREE.RGBADepthPacking,
          map: texture,
          alphaTest: 0.45,
        }),
      );
      mesh.customDepthMaterial = depthMat;
    }
    mesh.receiveShadow = false;
    return mesh;
  };

  // Share 1 shadow material per footprint kind & batch decals into 1 merged mesh per (kind, livedInOnly)!
  const sharedShadowMats = new Map<ShadowFootprintKind, THREE.MeshBasicMaterial>();
  const getShadowMat = (kind: ShadowFootprintKind, baseOpacity: number): THREE.MeshBasicMaterial => {
    const existing = sharedShadowMats.get(kind);
    if (existing) return existing;
    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        map: textures.shadowDecals[kind],
        transparent: true,
        opacity: baseOpacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    sharedShadowMats.set(kind, mat);
    shadowMaterials.push(mat);
    return mat;
  };

  interface PendingShadowDecal {
    readonly kind: ShadowFootprintKind;
    readonly opacity: number;
    readonly livedInOnly: boolean;
    readonly geo: THREE.BufferGeometry;
  }
  const pendingShadowDecals: PendingShadowDecal[] = [];

  const queueGroundedShadowDecal = (
    kind: ShadowFootprintKind,
    x: number,
    y: number,
    z: number,
    radiusX: number,
    radiusZ: number,
    opacity: number,
    livedInOnly = false,
  ): void => {
    const geo = new THREE.PlaneGeometry(radiusX * 2.4, radiusZ * 2.4).toNonIndexed();
    const offset = kind === 'counter_prop' ? 0.004 : 0.055;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x + offset, y, z + offset * 0.7),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    geo.applyMatrix4(m);
    pendingShadowDecals.push({ kind, opacity, livedInOnly, geo });
  };

  const flushBatchedShadowDecals = (): void => {
    const buckets = new Map<
      string,
      { kind: ShadowFootprintKind; opacity: number; livedInOnly: boolean; geos: THREE.BufferGeometry[] }
    >();
    for (const item of pendingShadowDecals) {
      const key = `${item.kind}::${item.livedInOnly ? 'lived' : 'base'}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          kind: item.kind,
          opacity: item.opacity,
          livedInOnly: item.livedInOnly,
          geos: [],
        };
        buckets.set(key, bucket);
      }
      bucket.geos.push(item.geo);
    }
    pendingShadowDecals.length = 0;

    for (const [key, bucket] of buckets.entries()) {
      const mergedGeo = trackGeo(mergeNormalized(bucket.geos));
      const mat = getShadowMat(bucket.kind, bucket.opacity);
      const mesh = new THREE.Mesh(mergedGeo, mat);
      mesh.name = `batched_shadows_${key}`;
      shadowDecalsGroup.add(mesh);
      if (bucket.livedInOnly) livedInOnlyNodes.push(mesh);
    }
  };

  const cordMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x382721,
      roughness: 0.56,
      metalness: 0.55,
    }),
  );

  let loaded = false;
  let currentDecorPreset: PrototypeDecorPreset = 'lived_in';

  const loadAll = async (): Promise<void> => {
    if (loaded) return;
    loaded = true;

    // 1. Braided Jute Rug flat in true floor perspective beneath Center Hero Table
    const rugSprite = await assetPool.loadTrimmedSprite(
      '/assets/restaurant/decorations/floor/rug_jute_default.png',
    );
    if (rugSprite) {
      const rugWorld = unprojectLogicalToHorizontalPlane(734, 550, 0);
      const rugGeo = trackGeo(new THREE.PlaneGeometry(2.14, 1.28));
      const rugMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: rugSprite.texture,
          transparent: true,
          alphaTest: 0.15,
          roughness: 0.96,
          metalness: 0.0,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        }),
      );
      const rugMesh = new THREE.Mesh(rugGeo, rugMat);
      rugMesh.rotation.x = -Math.PI / 2;
      rugMesh.position.set(rugWorld.x, 0.006, rugWorld.z);
      rugMesh.receiveShadow = true;
      rugMesh.name = 'rug_jute_default';
      furnitureGroup.add(rugMesh);
    }

    // 2. Varied Dining Room Floor Furniture grounded strictly on y = 0
    await Promise.all(
      FLOOR_FURNITURE_PLACEMENTS.map(async (spec) => {
        const sprite = await assetPool.loadTrimmedSprite(
          spec.assetUrl,
          spec.runtimeCropPart,
        );
        if (!sprite) return;

        const targetSize = logicalSizeToWorldAtZ(
          spec.fitWidthPx,
          spec.fitHeightPx,
          spec.worldPos.z,
        );
        let w = targetSize.width;
        let h = w / sprite.aspectRatio;
        if (h > targetSize.height) {
          h = targetSize.height;
          w = h * sprite.aspectRatio;
        }

        const mesh = createCutoutMesh(sprite.texture, w, h, {
          flipX: spec.flipX,
          bottomAnchored: true,
          castShadow: true,
        });
        const zBias = spec.kind === 'table' ? 0.06 : 0;
        mesh.position.set(spec.worldPos.x, 0, spec.worldPos.z + zBias);
        mesh.name = spec.id;
        furnitureGroup.add(mesh);
        if (spec.livedInOnly) livedInOnlyNodes.push(mesh);

        queueGroundedShadowDecal(
          spec.shadowKind,
          spec.worldPos.x,
          0.009,
          spec.worldPos.z + zBias,
          spec.shadowRadiusX,
          spec.shadowRadiusZ,
          spec.kind === 'table' || spec.kind === 'bench' ? 0.76 : 0.66,
          Boolean(spec.livedInOnly),
        );
      }),
    );

    // 3. Crisp Canvas-Lettered Right Wall Chalkboard Menu (2 draw calls vs 6!)
    {
      const boardFrameGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.96, 0.78));
      const boardFrameMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x6c4327,
          roughness: 0.76,
          metalness: 0.02,
        }),
      );
      const boardFrame = new THREE.Mesh(boardFrameGeo, boardFrameMat);
      boardFrame.position.set(ROOM_METRICS.width / 2 - 0.035, 2.1, 1.08);
      boardFrame.castShadow = true;
      boardFrame.name = 'chalkboard_menu_frame';

      const boardFaceGeo = trackGeo(new THREE.PlaneGeometry(0.76, 0.94));
      const boardFaceMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: textures.chalkboardMenu,
          roughness: 0.88,
          metalness: 0.02,
        }),
      );
      const boardFace = new THREE.Mesh(boardFaceGeo, boardFaceMat);
      boardFace.position.set(ROOM_METRICS.width / 2 - 0.052, 2.1, 1.08);
      boardFace.rotation.y = -Math.PI / 2;
      boardFace.name = 'chalkboard_menu_face';

      furnitureGroup.add(boardFrame, boardFace);
    }

    // 4. Crisp Hand-Painted Wooden Café Name Transom Plaque ("GOOD FUCHKA • MAPLE ROW")
    // Positioned cleanly on the upper spandrel (y = 3.18) with clear separation above the center pendant dome!
    {
      const plaqueW = 1.44;
      const plaqueH = 0.255;
      const plaqueFrameGeo = trackGeo(new THREE.BoxGeometry(plaqueW, plaqueH, 0.032));
      const plaqueSideMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x472816,
          roughness: 0.74,
          metalness: 0.04,
        }),
      );
      const plaqueFrame = new THREE.Mesh(plaqueFrameGeo, plaqueSideMat);
      plaqueFrame.position.set(0.69, 3.18, 0.14);
      plaqueFrame.name = 'cafe_transom_plaque_frame';

      const plaqueFaceGeo = trackGeo(new THREE.PlaneGeometry(plaqueW - 0.01, plaqueH - 0.01));
      const plaqueFaceMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: textures.cafeNamePlaque,
          roughness: 0.66,
          metalness: 0.06,
        }),
      );
      const plaqueFace = new THREE.Mesh(plaqueFaceGeo, plaqueFaceMat);
      plaqueFace.position.set(0.69, 3.18, 0.158);
      plaqueFace.name = 'cafe_transom_name_plaque';

      livedInDecorGroup.add(plaqueFrame, plaqueFace);
    }

    // 5. Pair of Antique Brass Wall Sconces + Warm Evening Halos (batched into 2 draw calls total!)
    const sconceSprite = await assetPool.loadTrimmedSprite(
      '/assets/restaurant/lighting/wall/lighting_antique_brass_wall_sconce.png',
    );
    if (sconceSprite) {
      const sconceConfigs: readonly { x: number; rotY: number }[] = [
        { x: -ROOM_METRICS.width / 2 + 0.06, rotY: Math.PI / 2 },
        { x: ROOM_METRICS.width / 2 - 0.06, rotY: -Math.PI / 2 },
      ];
      const sh = 0.48;
      const sw = sh * sconceSprite.aspectRatio;
      const sconceGeos: THREE.BufferGeometry[] = [];
      const haloGeos: THREE.BufferGeometry[] = [];

      for (const sc of sconceConfigs) {
        const sg = new THREE.PlaneGeometry(sw, sh).toNonIndexed();
        sg.applyMatrix4(
          new THREE.Matrix4().compose(
            new THREE.Vector3(sc.x, 2.26, 0.44),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0, sc.rotY, 0)),
            new THREE.Vector3(1, 1, 1),
          ),
        );
        sconceGeos.push(sg);

        const hg = new THREE.PlaneGeometry(0.74, 0.74).toNonIndexed();
        hg.applyMatrix4(
          new THREE.Matrix4().compose(
            new THREE.Vector3(sc.x + (sc.x < 0 ? 0.025 : -0.025), 2.34, 0.44),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0, sc.rotY, 0)),
            new THREE.Vector3(1, 1, 1),
          ),
        );
        haloGeos.push(hg);
      }

      const sconceMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: sconceSprite.texture,
          transparent: true,
          alphaTest: 0.24,
          roughness: 0.9,
          metalness: 0.05,
          side: THREE.DoubleSide,
        }),
      );
      const sconceMesh = new THREE.Mesh(trackGeo(mergeNormalized(sconceGeos)), sconceMat);
      sconceMesh.name = 'batched_wall_sconces';

      const haloMat = trackMat(
        new THREE.MeshBasicMaterial({
          map: textures.sconceGlow,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      sconceGlowMaterials.push(haloMat);
      const haloMesh = new THREE.Mesh(trackGeo(mergeNormalized(haloGeos)), haloMat);
      haloMesh.name = 'batched_sconce_halos';

      livedInDecorGroup.add(sconceMesh, haloMesh);
    }

    // 6. Curated Atlas Storytelling Props (tabletop fuchka/chai/vases, window sill pots, wall art)
    await Promise.all(
      LIVED_IN_ATLAS_PROPS.map(async (prop) => {
        const sprite = await assetPool.loadAtlasCellSprite(
          prop.atlasUrl,
          prop.cellKey,
          prop.crop,
        );
        if (!sprite) return;

        let w = prop.widthM;
        let h = w / sprite.aspectRatio;
        if (h > prop.heightM) {
          h = prop.heightM;
          w = h * sprite.aspectRatio;
        }

        const mesh = createCutoutMesh(sprite.texture, w, h, {
          bottomAnchored: prop.bottomAnchored,
          castShadow: false,
        });
        mesh.position.set(prop.pos.x, prop.pos.y, prop.pos.z);
        mesh.rotation.y = prop.rotY;
        mesh.name = prop.id;
        livedInDecorGroup.add(mesh);
      }),
    );

    // 7. Three Terracotta Pendant Lamps (batched into 3 draw calls total: shades + rods + glow pools!)
    const pendantSprite = await assetPool.loadTrimmedSprite(
      '/assets/restaurant/lighting/ceiling/pendant_lamps_terracotta_default.png',
    );
    if (pendantSprite) {
      const shadeGeos: THREE.BufferGeometry[] = [];
      const rodGeos: THREE.BufferGeometry[] = [];
      const glowGeos: THREE.BufferGeometry[] = [];

      for (const p of PENDANT_PLACEMENTS) {
        const h = p.heightM;
        const w = Math.min(p.widthM, h * pendantSprite.aspectRatio);

        const sg = new THREE.PlaneGeometry(w, h).toNonIndexed();
        sg.applyMatrix4(new THREE.Matrix4().makeTranslation(p.x, p.shadeCenterY, p.z));
        shadeGeos.push(sg);

        const rodLen = Math.max(0.08, p.cordTopY - (p.shadeCenterY + h * 0.44));
        const rg = new THREE.CylinderGeometry(0.01, 0.01, rodLen, 6).toNonIndexed();
        rg.applyMatrix4(
          new THREE.Matrix4().makeTranslation(p.x, p.cordTopY - rodLen / 2, p.z - 0.015),
        );
        rodGeos.push(rg);

        const gg = new THREE.PlaneGeometry(1.22, 1.08).toNonIndexed();
        gg.applyMatrix4(new THREE.Matrix4().makeTranslation(p.x, p.shadeCenterY - 0.28, p.z - 0.02));
        glowGeos.push(gg);
      }

      const shadeMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: pendantSprite.texture,
          transparent: true,
          alphaTest: 0.24,
          roughness: 0.92,
          metalness: 0.0,
          side: THREE.DoubleSide,
        }),
      );
      const shadesMesh = new THREE.Mesh(trackGeo(mergeNormalized(shadeGeos)), shadeMat);
      shadesMesh.name = 'batched_terracotta_pendants';

      const rodsMesh = new THREE.Mesh(trackGeo(mergeNormalized(rodGeos)), cordMat);
      rodsMesh.name = 'batched_pendant_rods';

      const glowMat = trackMat(
        new THREE.MeshBasicMaterial({
          map: textures.lampGlow,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      lampGlowMaterials.push(glowMat);
      const glowsMesh = new THREE.Mesh(trackGeo(mergeNormalized(glowGeos)), glowMat);
      glowsMesh.name = 'batched_pendant_glows';

      furnitureGroup.add(shadesMesh, rodsMesh, glowsMesh);
    }

    // 8. Foreground Counter Props grounded strictly on y = counter.topY (0.88m)
    await Promise.all(
      COUNTER_PROP_PLACEMENTS.map(async (prop) => {
        const sprite = prop.atlasCrop
          ? await assetPool.loadAtlasCellSprite(
              prop.assetUrl,
              prop.atlasCrop.cellKey,
              prop.atlasCrop,
            )
          : await assetPool.loadTrimmedSprite(prop.assetUrl);
        if (!sprite) return;

        const targetSize = logicalSizeToWorldAtZ(
          prop.fitWidthPx,
          prop.fitHeightPx,
          prop.worldPos.z,
        );
        let w = targetSize.width;
        let h = w / sprite.aspectRatio;
        if (h > targetSize.height) {
          h = targetSize.height;
          w = h * sprite.aspectRatio;
        }

        const mesh = createCutoutMesh(sprite.texture, w, h, {
          bottomAnchored: true,
          castShadow: false,
        });
        const yOffset = prop.id === 'counter_napkin_holder' ? -0.002 : 0.002;
        mesh.position.set(prop.worldPos.x, ROOM_METRICS.counter.topY + yOffset, prop.worldPos.z);
        mesh.name = prop.id;
        counterPropsGroup.add(mesh);
        if (prop.livedInOnly) livedInOnlyNodes.push(mesh);

        // Tight centered contact shadow directly beneath prop base on counter slab
        queueGroundedShadowDecal(
          'counter_prop',
          prop.worldPos.x,
          ROOM_METRICS.counter.topY + 0.002,
          prop.worldPos.z,
          prop.shadowWidthM * 0.5,
          prop.shadowWidthM * 0.22,
          0.64,
          Boolean(prop.livedInOnly),
        );
      }),
    );

    // Flush all floor & counter contact shadows into minimal batched draw calls!
    flushBatchedShadowDecals();
    applyDecorPresetVisibility();
  };

  const applyDecorPresetVisibility = () => {
    const showLivedIn = currentDecorPreset === 'lived_in';
    livedInDecorGroup.visible = showLivedIn;
    for (const node of livedInOnlyNodes) {
      node.visible = showLivedIn;
    }
  };

  let activeCurtainId = 'none';
  let curtainMesh: THREE.Mesh | null = null;

  const setCurtains = async (curtainId: string): Promise<void> => {
    activeCurtainId = curtainId;
    if (curtainMesh) {
      curtainsGroup.remove(curtainMesh);
      curtainMesh = null;
    }

    const opt = CURTAIN_OPTIONS.find((c) => c.id === curtainId);
    if (!opt || !opt.url || opt.mountStyle === 'none') return;

    const sprite = await assetPool.loadTrimmedSprite(opt.url);
    if (!sprite || activeCurtainId !== curtainId) return;

    // Batch all 3 bay window curtains into 1 single draw call!
    const parts: THREE.BufferGeometry[] = [];
    for (const bay of WINDOW_BAYS_3D) {
      const bayW = bay.xEnd - bay.xStart - 0.08;
      const bayCx = (bay.xStart + bay.xEnd) / 2;
      const fullH = bay.glassTopY - bay.glassBottomY - 0.04;

      let height = fullH;
      let centerY = (bay.glassTopY + bay.glassBottomY) / 2;
      if (opt.mountStyle === 'cafe_half') {
        height = fullH * 0.46;
        centerY = bay.glassBottomY + height / 2 + 0.02;
      } else if (opt.mountStyle === 'roman_blind') {
        height = fullH * 0.44;
        centerY = bay.glassTopY - height / 2 - 0.02;
      }

      const g = new THREE.PlaneGeometry(bayW, height).toNonIndexed();
      g.applyMatrix4(new THREE.Matrix4().makeTranslation(bayCx, centerY, -0.1));
      parts.push(g);
    }

    const mergedGeo = trackGeo(mergeNormalized(parts));
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: sprite.texture,
        transparent: true,
        alphaTest: 0.24,
        roughness: 0.94,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
    );
    curtainMesh = new THREE.Mesh(mergedGeo, mat);
    curtainMesh.name = `batched_curtains_${curtainId}`;
    curtainsGroup.add(curtainMesh);
  };

  const setDecorPreset = (preset: PrototypeDecorPreset): void => {
    currentDecorPreset = preset;
    applyDecorPresetVisibility();
  };

  const setShadowsVisible = (visible: boolean): void => {
    shadowDecalsGroup.visible = visible;
  };

  const setTimeOfDay = (timeOfDay: PrototypeTimeOfDay): void => {
    const glowAlpha =
      timeOfDay === 'night'
        ? 0.86
        : timeOfDay === 'blue_hour'
          ? 0.68
          : timeOfDay === 'golden_hour'
            ? 0.4
            : 0.14;
    for (const mat of lampGlowMaterials) mat.opacity = glowAlpha;
    for (const mat of sconceGlowMaterials) mat.opacity = glowAlpha * 0.92;

    const shadowScale =
      timeOfDay === 'night'
        ? 0.54
        : timeOfDay === 'blue_hour'
          ? 0.64
          : timeOfDay === 'golden_hour'
            ? 0.88
            : 0.78;
    for (const mat of shadowMaterials) mat.opacity = shadowScale;
  };

  const setWireframe = (enabled: boolean): void => {
    for (const mat of trackedMaterials) {
      if ('wireframe' in mat) {
        (mat as THREE.MeshStandardMaterial).wireframe = enabled;
      }
    }
  };

  return {
    root,
    furnitureGroup,
    livedInDecorGroup,
    shadowDecalsGroup,
    counterPropsGroup,
    curtainsGroup,
    loadAll,
    setCurtains,
    setDecorPreset,
    setShadowsVisible,
    setTimeOfDay,
    setWireframe,
    dispose() {
      for (const geo of trackedGeometries) geo.dispose();
      for (const mat of trackedMaterials) mat.dispose();
    },
  };
}
