import * as THREE from 'three';
import type { PrototypeAssetPool } from '../../prototype/restaurant3d/assetPool';
import type {
  ProceduralTextureBundle,
  ShadowFootprintKind as ProceduralShadowKind,
} from '../../prototype/restaurant3d/proceduralTextures';
import {
  PENDANT_PLACEMENTS,
  ROOM_METRICS,
  WINDOW_BAYS_3D,
  logicalSizeToWorldAtZ,
  unprojectLogicalToHorizontalPlane,
  type Point3D,
  type PrototypeTimeOfDay,
} from '../../prototype/restaurant3d/roomModel';
import type {
  ProductionAnchorPropSpec,
  ProductionCurtainBaySpec,
} from './productionStateAdapter';

export interface DynamicLayoutPropsRig {
  readonly root: THREE.Group;
  readonly furnitureGroup: THREE.Group;
  readonly shadowDecalsGroup: THREE.Group;
  readonly curtainsGroup: THREE.Group;
  readonly lightingPropsGroup: THREE.Group;
  syncCurtains(curtains: readonly ProductionCurtainBaySpec[]): Promise<void>;
  syncAnchorProps(props: readonly ProductionAnchorPropSpec[]): Promise<void>;
  setTimeOfDay(timeOfDay: PrototypeTimeOfDay): void;
  setShadowsVisible(visible: boolean): void;
  dispose(): void;
}

const PENDANT_BY_ANCHOR_ID: Readonly<Record<string, (typeof PENDANT_PLACEMENTS)[number]>> = {
  ceiling_light_left: PENDANT_PLACEMENTS[0]!,
  ceiling_light_center: PENDANT_PLACEMENTS[1]!,
  ceiling_light_right: PENDANT_PLACEMENTS[2]!,
};

interface WallMount3DTransform {
  readonly pos: Point3D;
  readonly rotY: number;
  readonly maxWidthM: number;
  readonly maxHeightM: number;
}

const WALL_MOUNT_TRANSFORMS: Readonly<Record<string, WallMount3DTransform>> = {
  wall_art_right_main: {
    pos: { x: ROOM_METRICS.width / 2 - 0.04, y: 2.12, z: 1.08 },
    rotY: -Math.PI / 2,
    maxWidthM: 0.78,
    maxHeightM: 0.96,
  },
  wall_art_left_upper: {
    pos: { x: -ROOM_METRICS.width / 2 + 0.04, y: 2.14, z: 1.35 },
    rotY: Math.PI / 2,
    maxWidthM: 0.68,
    maxHeightM: 0.82,
  },
  wall_art_center_spandrel: {
    pos: { x: -0.47, y: 2.02, z: 0.165 },
    rotY: 0,
    maxWidthM: 0.36,
    maxHeightM: 0.56,
  },
  wall_art_right_pillar: {
    pos: { x: 1.86, y: 2.02, z: 0.165 },
    rotY: 0,
    maxWidthM: 0.36,
    maxHeightM: 0.56,
  },
  wall_sconce_left: {
    pos: { x: -ROOM_METRICS.width / 2 + 0.06, y: 2.26, z: 0.44 },
    rotY: Math.PI / 2,
    maxWidthM: 0.42,
    maxHeightM: 0.48,
  },
  wall_sconce_right: {
    pos: { x: ROOM_METRICS.width / 2 - 0.06, y: 2.26, z: 0.44 },
    rotY: -Math.PI / 2,
    maxWidthM: 0.42,
    maxHeightM: 0.48,
  },
};

function disposeObjectTree(group: THREE.Group): void {
  const toRemove = [...group.children];
  for (const child of toRemove) {
    group.remove(child);
    child.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.geometry.dispose();
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const m of mats) {
          m.dispose();
        }
        if (node.customDepthMaterial) {
          node.customDepthMaterial.dispose();
        }
      }
    });
  }
}

function mapShadowKind(
  kind: ProductionAnchorPropSpec['shadowKind'],
): ProceduralShadowKind | null {
  switch (kind) {
    case 'table_round':
      return 'table_round';
    case 'table_square':
      return 'table_square';
    case 'chair':
      return 'chair';
    case 'bench':
      return 'bench';
    case 'plant':
      return 'plant';
    default:
      return null;
  }
}

/**
 * Dynamic, layout-driven 3D prop rig for production gameplay.
 *
 * Unlike the prototype's hardcoded props, every table, chair, bench, rug, plant,
 * ceiling pendant, wall sconce, wall art piece, chalkboard, tabletop accent,
 * window treatment (linked or per-bay), and seasonal garland comes directly from
 * the player's live `RestaurantLayoutData` (including Decoration Mode previews!).
 */
export function buildDynamicLayoutProps(
  textures: ProceduralTextureBundle,
  assetPool: PrototypeAssetPool,
): DynamicLayoutPropsRig {
  const root = new THREE.Group();
  root.name = 'production_dynamic_props_root';

  const shadowDecalsGroup = new THREE.Group();
  shadowDecalsGroup.name = 'layer_contact_shadows';
  const curtainsGroup = new THREE.Group();
  curtainsGroup.name = 'layer_window_curtains';
  const furnitureGroup = new THREE.Group();
  furnitureGroup.name = 'layer_dynamic_furniture';
  const lightingPropsGroup = new THREE.Group();
  lightingPropsGroup.name = 'layer_dynamic_lighting_props';
  const permanentDecorGroup = new THREE.Group();
  permanentDecorGroup.name = 'layer_cafe_signage';

  root.add(
    shadowDecalsGroup,
    curtainsGroup,
    furnitureGroup,
    lightingPropsGroup,
    permanentDecorGroup,
  );

  // Permanent Maple Row wooden transom sign cleanly centered on the upper spandrel
  const plaqueW = 1.44;
  const plaqueH = 0.255;
  const plaqueFrameGeo = new THREE.BoxGeometry(plaqueW, plaqueH, 0.032);
  const plaqueSideMat = new THREE.MeshStandardMaterial({
    color: 0x472816,
    roughness: 0.74,
    metalness: 0.04,
  });
  const plaqueFrame = new THREE.Mesh(plaqueFrameGeo, plaqueSideMat);
  plaqueFrame.position.set(0.69, 3.18, 0.14);
  plaqueFrame.name = 'cafe_transom_plaque_frame';

  const plaqueFaceGeo = new THREE.PlaneGeometry(plaqueW - 0.01, plaqueH - 0.01);
  const plaqueFaceMat = new THREE.MeshStandardMaterial({
    map: textures.cafeNamePlaque,
    roughness: 0.66,
    metalness: 0.06,
  });
  const plaqueFace = new THREE.Mesh(plaqueFaceGeo, plaqueFaceMat);
  plaqueFace.position.set(0.69, 3.18, 0.158);
  plaqueFace.name = 'cafe_transom_name_plaque';
  permanentDecorGroup.add(plaqueFrame, plaqueFace);

  let currentTimeOfDay: PrototypeTimeOfDay = 'midday';
  let lampGlowMaterials: THREE.MeshBasicMaterial[] = [];
  let sconceGlowMaterials: THREE.MeshBasicMaterial[] = [];
  let shadowMaterials: THREE.MeshBasicMaterial[] = [];
  let curtainGeneration = 0;
  let propGeneration = 0;

  const getGlowAlpha = (tod: PrototypeTimeOfDay): number => {
    if (tod === 'night') return 0.86;
    if (tod === 'blue_hour') return 0.68;
    if (tod === 'golden_hour') return 0.4;
    return 0.14;
  };

  const getShadowScale = (tod: PrototypeTimeOfDay): number => {
    if (tod === 'night') return 0.54;
    if (tod === 'blue_hour') return 0.64;
    if (tod === 'golden_hour') return 0.88;
    return 0.78;
  };

  const createCutoutMesh = (
    texture: THREE.Texture,
    width: number,
    height: number,
    options?: {
      readonly flipX?: boolean;
      readonly bottomAnchored?: boolean;
      readonly castShadow?: boolean;
    },
  ): THREE.Mesh => {
    const geo = new THREE.PlaneGeometry(width, height);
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

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texture,
      transparent: true,
      alphaTest: 0.24,
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geo, mat);
    if (options?.castShadow) {
      mesh.castShadow = true;
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: texture,
        alphaTest: 0.45,
      });
    }
    mesh.receiveShadow = false;
    return mesh;
  };

  const loadPropSprite = async (spec: ProductionAnchorPropSpec) => {
    if (spec.atlasCell) {
      return assetPool.loadAtlasCellSprite(spec.atlasCell.atlasUrl, spec.itemId, {
        x: spec.atlasCell.x,
        y: spec.atlasCell.y,
        width: spec.atlasCell.width,
        height: spec.atlasCell.height,
        localBounds: spec.atlasCell.localBounds,
      });
    }
    return assetPool.loadTrimmedSprite(spec.publicUrl, spec.runtimeCropPart);
  };

  const syncCurtains = async (
    curtains: readonly ProductionCurtainBaySpec[],
  ): Promise<void> => {
    const gen = ++curtainGeneration;
    const loaded = await Promise.all(
      curtains.map(async (spec) => {
        if (!spec.assetUrl || spec.mountStyle === 'none') {
          return { spec, sprite: null };
        }
        const sprite = await assetPool.loadTrimmedSprite(spec.assetUrl);
        return { spec, sprite };
      }),
    );

    if (gen !== curtainGeneration) return;
    disposeObjectTree(curtainsGroup);

    for (const { spec, sprite } of loaded) {
      if (!sprite || spec.mountStyle === 'none') continue;
      const bay = WINDOW_BAYS_3D[spec.bayIndex];
      if (!bay) continue;

      const bayW = bay.xEnd - bay.xStart - 0.08;
      const bayCx = (bay.xStart + bay.xEnd) / 2;
      const fullH = bay.glassTopY - bay.glassBottomY - 0.04;

      let height = fullH;
      let centerY = (bay.glassTopY + bay.glassBottomY) / 2;
      if (spec.mountStyle === 'cafe_half') {
        height = fullH * 0.46;
        centerY = bay.glassBottomY + height / 2 + 0.02;
      } else if (spec.mountStyle === 'roman_blind') {
        height = fullH * 0.44;
        centerY = bay.glassTopY - height / 2 - 0.02;
      }

      const geo = new THREE.PlaneGeometry(bayW, height);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: sprite.texture,
        transparent: true,
        alphaTest: 0.24,
        roughness: 0.94,
        metalness: 0.0,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(bayCx, centerY, -0.1);
      mesh.name = `curtain_${spec.anchorId}_${spec.itemId ?? 'none'}`;
      curtainsGroup.add(mesh);
    }
  };

  const syncAnchorProps = async (
    props: readonly ProductionAnchorPropSpec[],
  ): Promise<void> => {
    const gen = ++propGeneration;

    // Preload all sprites in parallel before swapping the scene graph atomically
    const resolvedEntries = await Promise.all(
      props.map(async (spec) => {
        // Default chalkboard on right main wall uses our crisp 3D-framed high-res Canvas menu!
        if (
          spec.anchorId === 'wall_art_right_main' &&
          spec.itemId === 'wall_chalkboard_menu_default'
        ) {
          return { spec, sprite: null, useProceduralChalkboard: true };
        }
        const sprite = await loadPropSprite(spec);
        return { spec, sprite, useProceduralChalkboard: false };
      }),
    );

    if (gen !== propGeneration) return;

    disposeObjectTree(furnitureGroup);
    disposeObjectTree(shadowDecalsGroup);
    disposeObjectTree(lightingPropsGroup);
    lampGlowMaterials = [];
    sconceGlowMaterials = [];
    shadowMaterials = [];

    const glowAlpha = getGlowAlpha(currentTimeOfDay);
    const shadowAlpha = getShadowScale(currentTimeOfDay);

    // Track 3D positions of tables so parented tabletop items sit accurately on top of them
    const tableWorldPosByAnchorId = new Map<string, Point3D>();
    for (const { spec } of resolvedEntries) {
      if (spec.category === 'tables') {
        const pos = unprojectLogicalToHorizontalPlane(spec.logicalX, spec.logicalY, 0);
        tableWorldPosByAnchorId.set(spec.anchorId, pos);
      }
    }

    const addShadowDecal = (
      kind: ProceduralShadowKind,
      x: number,
      z: number,
      radiusX: number,
      radiusZ: number,
      opacityMul: number,
    ): void => {
      const geo = new THREE.PlaneGeometry(radiusX * 2.4, radiusZ * 2.4);
      const mat = new THREE.MeshBasicMaterial({
        map: textures.shadowDecals[kind],
        transparent: true,
        opacity: shadowAlpha * opacityMul,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      shadowMaterials.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x + 0.055, 0.009, z + 0.038);
      mesh.name = `shadow_${kind}`;
      shadowDecalsGroup.add(mesh);
    };

    for (const { spec, sprite, useProceduralChalkboard } of resolvedEntries) {
      // 1. Crisp 3D-framed Canvas Chalkboard on Right Main Wall
      if (useProceduralChalkboard) {
        const frameGeo = new THREE.BoxGeometry(0.032, 0.96, 0.78);
        const frameMat = new THREE.MeshStandardMaterial({
          color: 0x6c4327,
          roughness: 0.76,
          metalness: 0.02,
        });
        const frameMesh = new THREE.Mesh(frameGeo, frameMat);
        frameMesh.position.set(ROOM_METRICS.width / 2 - 0.035, 2.1, 1.08);
        frameMesh.name = 'chalkboard_menu_frame';

        const faceGeo = new THREE.PlaneGeometry(0.76, 0.94);
        const faceMat = new THREE.MeshStandardMaterial({
          map: textures.chalkboardMenu,
          roughness: 0.88,
          metalness: 0.02,
        });
        const faceMesh = new THREE.Mesh(faceGeo, faceMat);
        faceMesh.position.set(ROOM_METRICS.width / 2 - 0.052, 2.1, 1.08);
        faceMesh.rotation.y = -Math.PI / 2;
        faceMesh.name = 'chalkboard_menu_face';

        furnitureGroup.add(frameMesh, faceMesh);
        continue;
      }

      if (!sprite) continue;

      // 2. Ceiling Pendants (with iron rod & warm evening glow pool)
      if (spec.category === 'ceiling_lights') {
        const p = PENDANT_BY_ANCHOR_ID[spec.anchorId];
        if (!p) continue;
        const h = p.heightM * spec.scaleAdjust;
        const w = Math.min(p.widthM * spec.scaleAdjust * 1.15, h * sprite.aspectRatio);

        const shadeMesh = createCutoutMesh(sprite.texture, w, h, {
          bottomAnchored: false,
          castShadow: false,
        });
        shadeMesh.position.set(p.x, p.shadeCenterY, p.z);
        shadeMesh.name = `pendant_${spec.anchorId}`;

        const rodLen = Math.max(0.08, p.cordTopY - (p.shadeCenterY + h * 0.42));
        const rodGeo = new THREE.CylinderGeometry(0.01, 0.01, rodLen, 6);
        const rodMat = new THREE.MeshStandardMaterial({
          color: 0x382721,
          roughness: 0.56,
          metalness: 0.55,
        });
        const rodMesh = new THREE.Mesh(rodGeo, rodMat);
        rodMesh.position.set(p.x, p.cordTopY - rodLen / 2, p.z - 0.015);
        rodMesh.name = `pendant_rod_${spec.anchorId}`;

        const glowGeo = new THREE.PlaneGeometry(1.22, 1.08);
        const glowMat = new THREE.MeshBasicMaterial({
          map: textures.lampGlow,
          transparent: true,
          opacity: glowAlpha,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        lampGlowMaterials.push(glowMat);
        const glowMesh = new THREE.Mesh(glowGeo, glowMat);
        glowMesh.position.set(p.x, p.shadeCenterY - 0.28, p.z - 0.02);
        glowMesh.name = `pendant_glow_${spec.anchorId}`;

        lightingPropsGroup.add(shadeMesh, rodMesh, glowMesh);
        continue;
      }

      // 3. Wall Sconces (flush on side walls + additive warm wall halo)
      if (spec.category === 'wall_lights') {
        const mount = WALL_MOUNT_TRANSFORMS[spec.anchorId];
        if (!mount) continue;
        const h = mount.maxHeightM * spec.scaleAdjust;
        const w = Math.min(mount.maxWidthM * 1.2, h * sprite.aspectRatio);

        const sconceMesh = createCutoutMesh(sprite.texture, w, h, {
          bottomAnchored: false,
          castShadow: false,
        });
        sconceMesh.position.set(mount.pos.x, mount.pos.y, mount.pos.z);
        sconceMesh.rotation.y = mount.rotY;
        sconceMesh.name = `sconce_${spec.anchorId}`;

        const haloGeo = new THREE.PlaneGeometry(0.74, 0.74);
        const haloMat = new THREE.MeshBasicMaterial({
          map: textures.sconceGlow,
          transparent: true,
          opacity: glowAlpha * 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        sconceGlowMaterials.push(haloMat);
        const haloMesh = new THREE.Mesh(haloGeo, haloMat);
        const inwardOffset = mount.pos.x < 0 ? 0.025 : -0.025;
        haloMesh.position.set(mount.pos.x + inwardOffset, mount.pos.y + 0.08, mount.pos.z);
        haloMesh.rotation.y = mount.rotY;
        haloMesh.name = `sconce_halo_${spec.anchorId}`;

        lightingPropsGroup.add(sconceMesh, haloMesh);
        continue;
      }

      // 4. Wall Decor (side walls & architectural pillars)
      if (spec.category === 'wall_decor') {
        const mount = WALL_MOUNT_TRANSFORMS[spec.anchorId];
        if (!mount) continue;
        let w = mount.maxWidthM * spec.scaleAdjust;
        let h = w / sprite.aspectRatio;
        if (h > mount.maxHeightM * spec.scaleAdjust) {
          h = mount.maxHeightM * spec.scaleAdjust;
          w = h * sprite.aspectRatio;
        }
        const mesh = createCutoutMesh(sprite.texture, w, h, {
          bottomAnchored: false,
          castShadow: false,
        });
        mesh.position.set(mount.pos.x, mount.pos.y, mount.pos.z);
        mesh.rotation.y = mount.rotY;
        mesh.name = `wall_decor_${spec.anchorId}`;
        furnitureGroup.add(mesh);
        continue;
      }

      // 5. Seasonal Window Beam Garlands
      if (spec.category === 'seasonal') {
        const bayIndex =
          spec.anchorId === 'seasonal_bay_left'
            ? 0
            : spec.anchorId === 'seasonal_bay_center'
              ? 1
              : 2;
        const bay = WINDOW_BAYS_3D[bayIndex];
        if (!bay) continue;
        const bayW = (bay.xEnd - bay.xStart) * 0.98;
        const bayCx = (bay.xStart + bay.xEnd) / 2;
        const h = Math.min(0.62, bayW / sprite.aspectRatio);
        const mesh = createCutoutMesh(sprite.texture, bayW, h, {
          bottomAnchored: false,
          castShadow: false,
        });
        mesh.position.set(bayCx, bay.glassTopY + 0.02, 0.12);
        mesh.name = `seasonal_${spec.anchorId}`;
        furnitureGroup.add(mesh);
        continue;
      }

      // 6. Floor Rugs & Floor Decor (flat perspective rugs vs upright poufs/baskets/A-frames)
      if (spec.category === 'floor_decor') {
        const floorPos = unprojectLogicalToHorizontalPlane(spec.logicalX, spec.logicalY, 0);
        if (spec.shadowKind === 'none') {
          // Flat textile rug lying cleanly on the 3D perspective floor
          const rugW = spec.anchorId === 'rug_dining_center' ? 2.16 : 1.65;
          const rugD = spec.anchorId === 'rug_dining_center' ? 1.28 : 1.02;
          const rugGeo = new THREE.PlaneGeometry(rugW * spec.scaleAdjust, rugD * spec.scaleAdjust);
          const rugMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: sprite.texture,
            transparent: true,
            alphaTest: 0.15,
            roughness: 0.96,
            metalness: 0.0,
            polygonOffset: true,
            polygonOffsetFactor: -1,
          });
          const rugMesh = new THREE.Mesh(rugGeo, rugMat);
          rugMesh.rotation.x = -Math.PI / 2;
          rugMesh.position.set(floorPos.x, 0.006, floorPos.z);
          rugMesh.receiveShadow = true;
          rugMesh.name = `rug_${spec.anchorId}`;
          furnitureGroup.add(rugMesh);
        } else {
          // Upright floor accent (A-frame stand, pouf, linen basket)
          const target = logicalSizeToWorldAtZ(
            spec.fitWidth * spec.scaleAdjust * 0.65,
            spec.fitHeight * spec.scaleAdjust * 1.15,
            floorPos.z,
          );
          let w = target.width;
          let h = w / sprite.aspectRatio;
          if (h > target.height) {
            h = target.height;
            w = h * sprite.aspectRatio;
          }
          const mesh = createCutoutMesh(sprite.texture, w, h, {
            bottomAnchored: true,
            castShadow: true,
          });
          mesh.position.set(floorPos.x, 0, floorPos.z);
          mesh.name = `floor_decor_${spec.anchorId}`;
          furnitureGroup.add(mesh);
          addShadowDecal('plant', floorPos.x, floorPos.z, w * 0.45, w * 0.3, 0.78);
        }
        continue;
      }

      // 7. Tabletop Decor (parented to its 3D dining table surface)
      if (spec.category === 'tabletop_decor') {
        const parentTable = spec.parentAnchorId
          ? tableWorldPosByAnchorId.get(spec.parentAnchorId)
          : undefined;
        if (!parentTable) continue;
        const isLeftSlot = spec.anchorId.endsWith('_l');
        const xOffset = isLeftSlot ? -0.13 : 0.13;
        const zOffset = isLeftSlot ? 0.085 : 0.095;
        const maxM = 0.22 * spec.scaleAdjust;
        let w = maxM;
        let h = w / sprite.aspectRatio;
        if (h > maxM) {
          h = maxM;
          w = h * sprite.aspectRatio;
        }
        const mesh = createCutoutMesh(sprite.texture, w, h, {
          bottomAnchored: true,
          castShadow: false,
        });
        mesh.position.set(parentTable.x + xOffset, 0.54, parentTable.z + zOffset);
        mesh.name = `tabletop_${spec.anchorId}`;
        furnitureGroup.add(mesh);
        continue;
      }

      // 8. Grounded Floor Furniture & Plants (tables, chairs, benches, potted plants)
      const floorPos = unprojectLogicalToHorizontalPlane(spec.logicalX, spec.logicalY, 0);
      const targetSize = logicalSizeToWorldAtZ(
        spec.fitWidth * spec.scaleAdjust,
        spec.fitHeight * spec.scaleAdjust,
        floorPos.z,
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
      const zBias = spec.category === 'tables' ? 0.06 : 0;
      mesh.position.set(floorPos.x, 0, floorPos.z + zBias);
      mesh.name = `prop_${spec.anchorId}`;
      furnitureGroup.add(mesh);

      const proceduralShadow = mapShadowKind(spec.shadowKind);
      if (proceduralShadow) {
        const radiusX =
          spec.category === 'benches'
            ? w * 0.48
            : spec.category === 'tables'
              ? w * 0.45
              : spec.category === 'plants'
                ? w * 0.36
                : w * 0.42;
        const radiusZ = radiusX * (spec.category === 'benches' ? 0.4 : 0.78);
        const opacityMul =
          spec.category === 'tables' || spec.category === 'benches' ? 0.96 : 0.84;
        addShadowDecal(
          proceduralShadow,
          floorPos.x,
          floorPos.z + zBias,
          radiusX,
          radiusZ,
          opacityMul,
        );
      }
    }
  };

  const setTimeOfDay = (timeOfDay: PrototypeTimeOfDay): void => {
    currentTimeOfDay = timeOfDay;
    const glowAlpha = getGlowAlpha(timeOfDay);
    for (const mat of lampGlowMaterials) mat.opacity = glowAlpha;
    for (const mat of sconceGlowMaterials) mat.opacity = glowAlpha * 0.92;

    const shadowScale = getShadowScale(timeOfDay);
    for (const mat of shadowMaterials) mat.opacity = shadowScale * 0.9;
  };

  const setShadowsVisible = (visible: boolean): void => {
    shadowDecalsGroup.visible = visible;
  };

  return {
    root,
    furnitureGroup,
    shadowDecalsGroup,
    curtainsGroup,
    lightingPropsGroup,
    syncCurtains,
    syncAnchorProps,
    setTimeOfDay,
    setShadowsVisible,
    dispose() {
      curtainGeneration++;
      propGeneration++;
      disposeObjectTree(furnitureGroup);
      disposeObjectTree(shadowDecalsGroup);
      disposeObjectTree(curtainsGroup);
      disposeObjectTree(lightingPropsGroup);
      disposeObjectTree(permanentDecorGroup);
    },
  };
}
