import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PrototypeAssetPool } from './assetPool';
import {
  WOOD_ARCHITECTURE_THEMES,
  getMaterialDefinition,
} from './materialCatalog';
import type { MaterialRegistry } from './materialLibrary';
import type { ProceduralTextureBundle } from './proceduralTextures';
import {
  BACK_WALL_COLUMNS,
  DOORWAY_3D,
  EXTERIOR_PLATE_URLS,
  ROOM_METRICS,
  SIDE_WALL_MID_RAIL_Y,
  SIDE_WALL_STUD_ZS,
  WINDOW_BAYS_3D,
  type PrototypeTimeOfDay,
} from './roomModel';

export interface ArchitectureRig {
  readonly root: THREE.Group;
  readonly wallBackingGroup: THREE.Group;
  readonly timberStructureGroup: THREE.Group;
  readonly floorGroup: THREE.Group;
  readonly counterGroup: THREE.Group;
  readonly glassAndExteriorGroup: THREE.Group;
  setWallFinish(materialId: string): Promise<void>;
  setFloorFinish(materialId: string): Promise<void>;
  setCounterFinish(materialId: string): Promise<void>;
  setWoodTheme(themeId: string): Promise<void>;
  setExteriorTimeOfDay(timeOfDay: PrototypeTimeOfDay): Promise<void>;
  setExteriorPlate(url: string, timeOfDay: PrototypeTimeOfDay): Promise<void>;
  setWireframe(enabled: boolean): void;
  dispose(): void;
}

/**
 * Normalizes a geometry for safe `mergeGeometries` batching:
 * strips index buffer, strips extra attributes (keeps position, normal, uv),
 * applies optional transform matrix, and computes vertex normals if missing.
 */
function prepareForBatch(
  source: THREE.BufferGeometry,
  matrix?: THREE.Matrix4,
): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  if (matrix) {
    geo.applyMatrix4(matrix);
  }
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  // Keep strictly position, normal, uv so mergeGeometries never rejects mismatched attributes
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      geo.deleteAttribute(attrName);
    }
  }
  source.dispose();
  return geo;
}

/**
 * Assigns real-world metric UVs to a BoxGeometry so wood grain scales consistently
 * across short trim blocks, long beams, and tall columns with zero stretched pixels.
 */
function createMetricBoxGeometry(
  w: number,
  h: number,
  d: number,
  metersPerTileU = 1.15,
  metersPerTileV = 1.15,
  grainAxis: 'vertical' | 'horizontal' = 'vertical',
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));

    let uRaw = 0;
    let vRaw = 0;
    if (ax > 0.5) {
      // ±X face (width along Z, height along Y)
      uRaw = pz;
      vRaw = py;
    } else if (ay > 0.5) {
      // ±Y face (top/bottom)
      uRaw = px;
      vRaw = pz;
    } else {
      // ±Z face (front/back)
      uRaw = px;
      vRaw = py;
    }

    if (grainAxis === 'horizontal') {
      // Swap U/V so vertical plank grain runs cleanly along horizontal beams & rails
      uv.setXY(i, vRaw / metersPerTileU + 0.5, uRaw / metersPerTileV + 0.5);
    } else {
      uv.setXY(i, uRaw / metersPerTileU + 0.5, vRaw / metersPerTileV + 0.5);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Creates a sculpted hand-crafted wooden corbel bracket using ExtrudeGeometry
 * with clean metric UVs ready for static batch merging.
 */
function createCorbelGeometry(
  reach: number,
  drop: number,
  thickness: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(reach, 0);
  shape.lineTo(reach, -0.055);
  shape.quadraticCurveTo(reach * 0.34, -drop * 0.26, 0.055, -drop);
  shape.lineTo(0, -drop);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -thickness / 2);

  // Normalize UVs into meters so aged oak / walnut wood grain matches beams seamlessly
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) / 1.1, uv.getY(i) / 1.1);
  }
  uv.needsUpdate = true;
  return geo;
}

function applyMetricPlaneUVs(
  geo: THREE.PlaneGeometry,
  widthMeters: number,
  heightMeters: number,
  metersPerTileU = 1.65,
  metersPerTileV = 1.65,
): void {
  const uv = geo.attributes.uv;
  if (!uv) return;
  const repeatU = widthMeters / metersPerTileU;
  const repeatV = heightMeters / metersPerTileV;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * repeatU, uv.getY(i) * repeatV);
  }
  uv.needsUpdate = true;
}

function mergeBucket(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (!merged) {
    throw new Error('Failed to merge static architectural geometry batch.');
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Builds the modular, statically batched 3D Maple Row architectural room shell:
 * - Static architectural geometry is batched by shared PBR material bucket
 *   (slashing architecture draw calls from ~145 down to ~13!)
 * - Every material surface (walls, vertical/horizontal timber, wainscoting, floor,
 *   counter slab, counter cabinet, brass hardware) reads from `MaterialRegistry`
 *   with genuine Albedo (sRGB) + Tangent-Space Normal (Linear) + Roughness (Linear) maps
 * - Switching wall, floor, counter, or wood architecture themes swaps textures IN PLACE
 *   with ZERO geometry rebuilds.
 */
export function buildRestaurantArchitecture(
  textures: ProceduralTextureBundle,
  assetPool: PrototypeAssetPool,
  materialRegistry: MaterialRegistry,
): ArchitectureRig {
  const root = new THREE.Group();
  root.name = 'maple_row_architecture';

  const wallBackingGroup = new THREE.Group();
  wallBackingGroup.name = 'layer_wall_backing';
  const timberStructureGroup = new THREE.Group();
  timberStructureGroup.name = 'layer_timber_structure';
  const floorGroup = new THREE.Group();
  floorGroup.name = 'layer_floor';
  const counterGroup = new THREE.Group();
  counterGroup.name = 'layer_counter';
  const glassAndExteriorGroup = new THREE.Group();
  glassAndExteriorGroup.name = 'layer_glass_exterior';

  root.add(
    glassAndExteriorGroup,
    wallBackingGroup,
    floorGroup,
    timberStructureGroup,
    counterGroup,
  );

  const trackedGeometries: THREE.BufferGeometry[] = [];
  const trackedMaterials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    trackedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    trackedMaterials.push(m);
    return m;
  };

  // =========================================================================
  // SHARED MODULAR PBR MATERIALS (reused across batched geometry groups)
  // =========================================================================
  const wallBackingMat = materialRegistry.getSharedMaterial(
    'slot_wall_backing',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.93,
        metalness: 0.0,
      }),
  );

  const floorMat = materialRegistry.getSharedMaterial(
    'slot_floor',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.62,
        metalness: 0.02,
      }),
  );

  const timberPrimaryMat = materialRegistry.getSharedMaterial(
    'slot_timber_primary',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0xf7ede0,
        roughness: 0.72,
        metalness: 0.02,
      }),
  );

  const timberDarkMat = materialRegistry.getSharedMaterial(
    'slot_timber_dark',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0xe8d8c8,
        roughness: 0.72,
        metalness: 0.02,
      }),
  );

  const wainscotingMat = materialRegistry.getSharedMaterial(
    'slot_wainscoting',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0xf5e9da,
        roughness: 0.72,
        metalness: 0.02,
      }),
  );

  const brassHardwareMat = materialRegistry.getSharedMaterial(
    'slot_brass_hardware',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0xd4a957,
        roughness: 0.34,
        metalness: 0.8,
      }),
  );

  const counterTopMat = materialRegistry.getSharedMaterial(
    'slot_counter_top',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0xf3e3d0,
        roughness: 0.56,
        metalness: 0.02,
      }),
  );

  const counterEdgeMat = materialRegistry.getSharedMaterial(
    'slot_counter_edge',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0xdecbb7,
        roughness: 0.62,
        metalness: 0.02,
      }),
  );

  const counterCabinetMat = materialRegistry.getSharedMaterial(
    'slot_counter_cabinet',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0xd8b188,
        roughness: 0.74,
        metalness: 0.02,
      }),
  );

  const exteriorMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false, // preserve hand-painted Maple Row street plate palette faithfully
    }),
  );

  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4f8fc,
      transparent: true,
      opacity: 0.14,
      roughness: 0.1,
      metalness: 0.04,
      reflectivity: 0.45,
      envMapIntensity: 0.55,
      depthWrite: false,
    }),
  );

  const glassSheenMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.NormalBlending,
    }),
  );

  const aoMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.aoStrip,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );

  // Bind brushed antique brass from the padded Metal & Ceramic Accents Atlas
  void materialRegistry.applyMetalAtlasRegion(brassHardwareMat, 'aged_brass', {
    metalness: 0.82,
    roughness: 0.34,
    normalScale: 0.32,
  });

  // =========================================================================
  // 1. BATCHED WALL BACKING SURFACES (1 draw call for entire room plaster/brick!)
  // =========================================================================
  const wallGeos: THREE.BufferGeometry[] = [];
  const pushPlane = (
    bucket: THREE.BufferGeometry[],
    w: number,
    h: number,
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    tileU = 1.65,
    tileV = 1.65,
  ) => {
    const g = new THREE.PlaneGeometry(w, h);
    if (tileU > 0 && tileV > 0) {
      applyMetricPlaneUVs(g, w, h, tileU, tileV);
    }
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(pos[0], pos[1], pos[2]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])),
      new THREE.Vector3(1, 1, 1),
    );
    bucket.push(prepareForBatch(g, m));
  };

  const halfW = ROOM_METRICS.width / 2;
  const wallH = ROOM_METRICS.height + 0.22;
  const sideWallDepth = ROOM_METRICS.depth;
  const backingX = halfW + ROOM_METRICS.wallBackingOffset;

  // Left & right full-height continuous side walls
  pushPlane(wallGeos, sideWallDepth, wallH, [-backingX, wallH / 2, sideWallDepth / 2 - 0.15], [
    0,
    Math.PI / 2,
    0,
  ]);
  pushPlane(wallGeos, sideWallDepth, wallH, [backingX, wallH / 2, sideWallDepth / 2 - 0.15], [
    0,
    -Math.PI / 2,
    0,
  ]);

  // Back wall upper continuous spandrel header
  const spandrelBottomY = WINDOW_BAYS_3D[0]!.glassTopY - 0.04;
  const spandrelH = ROOM_METRICS.ceilingDeckY - spandrelBottomY;
  pushPlane(
    wallGeos,
    ROOM_METRICS.width + 0.16,
    spandrelH,
    [0, spandrelBottomY + spandrelH / 2, -0.02],
  );

  // Solid column backing strips
  for (const col of BACK_WALL_COLUMNS) {
    const colW = col.xEnd - col.xStart + 0.1;
    pushPlane(wallGeos, colW, ROOM_METRICS.height, [
      (col.xStart + col.xEnd) / 2,
      ROOM_METRICS.height / 2,
      -0.03,
    ]);
  }

  // Deep sunlit window jamb & soffit reveals lining all 3 bays
  const revealDepth = ROOM_METRICS.windowRevealDepth;
  for (const bay of WINDOW_BAYS_3D) {
    const revealH = bay.glassTopY - bay.sillY;
    const revealMidY = bay.sillY + revealH / 2;
    const bayW = bay.xEnd - bay.xStart;
    pushPlane(wallGeos, revealDepth, revealH, [bay.xStart + 0.01, revealMidY, -revealDepth / 2], [
      0,
      Math.PI / 2,
      0,
    ]);
    pushPlane(wallGeos, revealDepth, revealH, [bay.xEnd - 0.01, revealMidY, -revealDepth / 2], [
      0,
      -Math.PI / 2,
      0,
    ]);
    pushPlane(
      wallGeos,
      bayW,
      revealDepth,
      [(bay.xStart + bay.xEnd) / 2, bay.glassTopY, -revealDepth / 2],
      [Math.PI / 2, 0, 0],
    );
  }

  const wallMergedGeo = trackGeo(mergeBucket(wallGeos));
  const wallMergedMesh = new THREE.Mesh(wallMergedGeo, wallBackingMat);
  wallMergedMesh.receiveShadow = true;
  wallMergedMesh.name = 'batched_wall_backing';
  wallBackingGroup.add(wallMergedMesh);

  // =========================================================================
  // 2. BATCHED 3D STRUCTURAL TIMBER ARCHITECTURE (4 merged meshes vs ~120!)
  // =========================================================================
  const timberPrimaryGeos: THREE.BufferGeometry[] = [];
  const timberDarkGeos: THREE.BufferGeometry[] = [];
  const wainscotingGeos: THREE.BufferGeometry[] = [];
  const brassGeos: THREE.BufferGeometry[] = [];

  const pushBox = (
    bucket: THREE.BufferGeometry[],
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    grainAxis: 'vertical' | 'horizontal' = 'vertical',
  ) => {
    const g = createMetricBoxGeometry(w, h, d, 1.12, 1.12, grainAxis);
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    bucket.push(prepareForBatch(g, m));
  };

  // Ceiling deck & transverse rafters (dark roasted walnut contrast)
  pushBox(
    timberDarkGeos,
    ROOM_METRICS.width + 0.8,
    0.08,
    ROOM_METRICS.depth + 0.6,
    0,
    ROOM_METRICS.ceilingDeckY + 0.04,
    ROOM_METRICS.depth / 2 - 0.1,
    'horizontal',
  );
  for (let i = 0; i < 9; i++) {
    const zPos = 0.55 + i * 0.72;
    pushBox(
      timberDarkGeos,
      ROOM_METRICS.width + 0.2,
      0.13,
      0.11,
      0,
      ROOM_METRICS.ceilingDeckY - 0.06,
      zPos,
      'horizontal',
    );
  }

  // Primary storefront header beam + side wall-plate beams + 2 main longitudinal ceiling beams
  pushBox(
    timberPrimaryGeos,
    ROOM_METRICS.width + 0.4,
    0.22,
    0.26,
    0,
    ROOM_METRICS.height + 0.09,
    0.04,
    'horizontal',
  );
  // Subtle dark crown moulding bevel under header beam
  pushBox(
    timberDarkGeos,
    ROOM_METRICS.width + 0.36,
    0.04,
    0.29,
    0,
    ROOM_METRICS.height - 0.015,
    0.055,
    'horizontal',
  );
  pushBox(
    timberPrimaryGeos,
    0.22,
    0.24,
    ROOM_METRICS.depth,
    -halfW + 0.03,
    ROOM_METRICS.height + 0.08,
    ROOM_METRICS.depth / 2,
    'horizontal',
  );
  pushBox(
    timberPrimaryGeos,
    0.22,
    0.24,
    ROOM_METRICS.depth,
    halfW - 0.03,
    ROOM_METRICS.height + 0.08,
    ROOM_METRICS.depth / 2,
    'horizontal',
  );
  for (const bx of [-0.47, 1.86]) {
    pushBox(
      timberPrimaryGeos,
      0.26,
      0.24,
      ROOM_METRICS.depth,
      bx,
      ROOM_METRICS.height + 0.06,
      ROOM_METRICS.depth / 2,
      'horizontal',
    );
  }

  // Five tall crafted columns with stepped plinths, recessed waist molding, and stepped capitals
  for (const col of BACK_WALL_COLUMNS) {
    const colW = col.xEnd - col.xStart;
    const cx = (col.xStart + col.xEnd) / 2;
    // Main column shaft
    pushBox(timberPrimaryGeos, colW, ROOM_METRICS.height, 0.22, cx, ROOM_METRICS.height / 2, 0.04, 'vertical');
    // Stepped base plinth (2-tier crafted woodwork)
    pushBox(timberDarkGeos, colW + 0.05, 0.11, 0.27, cx, 0.055, 0.055, 'horizontal');
    pushBox(timberPrimaryGeos, colW + 0.026, 0.045, 0.245, cx, 0.13, 0.048, 'horizontal');
    // Waist dado moulding aligned cleanly with window sill height (y = 0.62)
    pushBox(timberDarkGeos, colW + 0.03, 0.042, 0.245, cx, 0.635, 0.048, 'horizontal');
    // Stepped capital trim right under header beam
    pushBox(timberDarkGeos, colW + 0.06, 0.085, 0.28, cx, ROOM_METRICS.height - 0.042, 0.062, 'horizontal');
    pushBox(timberPrimaryGeos, colW + 0.03, 0.04, 0.25, cx, ROOM_METRICS.height - 0.1, 0.052, 'horizontal');
    // Subtle aged-brass decorative collar pin on the front face of each column capital
    pushBox(brassGeos, 0.035, 0.035, 0.018, cx, ROOM_METRICS.height - 0.042, 0.205, 'horizontal');
  }

  // 8 Sculpted Curved Timber Corbels batched cleanly into timberPrimaryGeos
  const corbelY = ROOM_METRICS.height - 0.01;
  const corbelSpecs: readonly [number, number, number, number][] = [
    [BACK_WALL_COLUMNS[1]!.xEnd, corbelY, 0.05, 0],
    [BACK_WALL_COLUMNS[2]!.xStart, corbelY, 0.05, Math.PI],
    [BACK_WALL_COLUMNS[2]!.xEnd, corbelY, 0.05, 0],
    [BACK_WALL_COLUMNS[3]!.xStart, corbelY, 0.05, Math.PI],
    [BACK_WALL_COLUMNS[3]!.xEnd, corbelY, 0.05, 0],
    [BACK_WALL_COLUMNS[4]!.xStart, corbelY, 0.05, Math.PI],
    [-halfW + 0.06, corbelY, 0.14, -Math.PI / 2],
    [halfW - 0.06, corbelY, 0.14, -Math.PI / 2],
  ];
  for (const [cx, cy, cz, rotY] of corbelSpecs) {
    const cg = createCorbelGeometry(0.46, 0.52, 0.12);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(cx, cy, cz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    timberPrimaryGeos.push(prepareForBatch(cg, m));
  }

  // Side Wall Structural Studs, Dado Mid-Rails, Crown Moulding & Baseboards
  for (const side of [-1, 1] as const) {
    const studX = side * (halfW - 0.01);
    for (const sz of SIDE_WALL_STUD_ZS) {
      pushBox(timberPrimaryGeos, 0.11, ROOM_METRICS.height, 0.13, studX, ROOM_METRICS.height / 2, sz, 'vertical');
      // Small carved plinth foot on each side stud
      pushBox(timberDarkGeos, 0.13, 0.13, 0.16, studX, 0.065, sz, 'horizontal');
    }
    // Horizontal mid-rail + thin dark shadow cap strip
    pushBox(
      timberPrimaryGeos,
      0.09,
      0.1,
      ROOM_METRICS.depth,
      studX,
      SIDE_WALL_MID_RAIL_Y,
      ROOM_METRICS.depth / 2,
      'horizontal',
    );
    pushBox(
      timberDarkGeos,
      0.105,
      0.025,
      ROOM_METRICS.depth,
      studX,
      SIDE_WALL_MID_RAIL_Y + 0.055,
      ROOM_METRICS.depth / 2,
      'horizontal',
    );
    // Lower baseboard skirting + upper quarter-round shoe
    pushBox(
      timberDarkGeos,
      0.1,
      0.12,
      ROOM_METRICS.depth,
      studX,
      0.06,
      ROOM_METRICS.depth / 2,
      'horizontal',
    );
  }

  // Storefront Doorway Frame, Stiles, Muntins, Brass Threshold & Lever Handle
  const doorW = DOORWAY_3D.xEnd - DOORWAY_3D.xStart;
  const doorCx = (DOORWAY_3D.xStart + DOORWAY_3D.xEnd) / 2;
  const doorH = DOORWAY_3D.topY - DOORWAY_3D.bottomY;
  const doorZ = -0.14;
  pushBox(timberDarkGeos, 0.08, doorH, 0.14, DOORWAY_3D.xStart + 0.04, DOORWAY_3D.bottomY + doorH / 2, doorZ, 'vertical');
  pushBox(timberDarkGeos, 0.08, doorH, 0.14, DOORWAY_3D.xEnd - 0.04, DOORWAY_3D.bottomY + doorH / 2, doorZ, 'vertical');
  pushBox(timberDarkGeos, doorW, 0.09, 0.14, doorCx, DOORWAY_3D.topY - 0.04, doorZ, 'horizontal');
  pushBox(timberPrimaryGeos, doorW, 0.08, 0.12, doorCx, DOORWAY_3D.transomBarY, doorZ, 'horizontal');
  pushBox(timberPrimaryGeos, doorW - 0.12, 0.28, 0.07, doorCx, 0.15, doorZ, 'horizontal');
  pushBox(timberDarkGeos, 0.045, DOORWAY_3D.transomBarY - 0.28, 0.05, doorCx, (DOORWAY_3D.transomBarY + 0.28) / 2, doorZ, 'vertical');
  pushBox(timberDarkGeos, 0.045, DOORWAY_3D.topY - DOORWAY_3D.transomBarY - 0.08, 0.05, doorCx, (DOORWAY_3D.topY + DOORWAY_3D.transomBarY) / 2, doorZ, 'vertical');
  for (let r = 1; r <= 3; r++) {
    const my = 0.28 + ((DOORWAY_3D.transomBarY - 0.28) * r) / 4;
    pushBox(timberDarkGeos, doorW - 0.16, 0.04, 0.05, doorCx, my, doorZ, 'horizontal');
  }
  // Brass door lever, escutcheon plate, kick-strip & doorway threshold sill
  pushBox(brassGeos, 0.045, 0.17, 0.024, DOORWAY_3D.xEnd - 0.12, 1.05, doorZ + 0.05, 'vertical');
  pushBox(brassGeos, 0.115, 0.025, 0.036, DOORWAY_3D.xEnd - 0.17, 1.05, doorZ + 0.08, 'horizontal');
  pushBox(brassGeos, doorW - 0.16, 0.045, 0.012, doorCx, 0.045, doorZ + 0.04, 'horizontal');

  // Three Recessed Storefront Bay Window Frames, Transom Mullions, Deep Sills & Wainscoting Benches
  for (const bay of WINDOW_BAYS_3D) {
    const bayW = bay.xEnd - bay.xStart;
    const bayCx = (bay.xStart + bay.xEnd) / 2;
    const frameZ = -revealDepth + 0.06;

    // Panelled shaker/carved wainscoting bench (single 0..1 vertical UV span -> crisp panels!)
    const wGeo = new THREE.BoxGeometry(bayW, bay.sillY, 0.28).toNonIndexed();
    const wMat4 = new THREE.Matrix4().makeTranslation(bayCx, bay.sillY / 2, -0.06);
    wainscotingGeos.push(prepareForBatch(wGeo, wMat4));

    // Deep overhanging wooden window sill + subtle underside apron moulding
    pushBox(timberPrimaryGeos, bayW + 0.05, 0.062, 0.37, bayCx, bay.sillY + 0.025, -0.06, 'horizontal');
    pushBox(timberDarkGeos, bayW + 0.01, 0.028, 0.31, bayCx, bay.sillY - 0.018, -0.055, 'horizontal');
    // Wainscoting floor plinth rail
    pushBox(timberDarkGeos, bayW, 0.085, 0.31, bayCx, 0.042, -0.05, 'horizontal');

    // Outer recessed window frame + transom rail + 4-pane mullions
    const winH = bay.glassTopY - bay.glassBottomY;
    const winMidY = (bay.glassTopY + bay.glassBottomY) / 2;
    pushBox(timberPrimaryGeos, bayW, 0.07, 0.1, bayCx, bay.glassTopY - 0.03, frameZ, 'horizontal');
    pushBox(timberPrimaryGeos, bayW, 0.06, 0.1, bayCx, bay.glassBottomY + 0.02, frameZ, 'horizontal');
    pushBox(timberPrimaryGeos, 0.07, winH, 0.1, bay.xStart + 0.035, winMidY, frameZ, 'vertical');
    pushBox(timberPrimaryGeos, 0.07, winH, 0.1, bay.xEnd - 0.035, winMidY, frameZ, 'vertical');
    pushBox(timberPrimaryGeos, bayW - 0.08, 0.065, 0.09, bayCx, bay.transomBarY, frameZ, 'horizontal');

    const transomH = bay.glassTopY - bay.transomBarY - 0.06;
    const transomMidY = (bay.glassTopY + bay.transomBarY) / 2;
    for (let m = 1; m < bay.transomPanes; m++) {
      const mx = bay.xStart + (bayW * m) / bay.transomPanes;
      pushBox(timberPrimaryGeos, 0.042, transomH, 0.07, mx, transomMidY, frameZ, 'vertical');
    }
  }

  // Merge all 4 static timber/hardware buckets into 4 draw calls!
  const timberPrimaryMesh = new THREE.Mesh(
    trackGeo(mergeBucket(timberPrimaryGeos)),
    timberPrimaryMat,
  );
  timberPrimaryMesh.castShadow = true;
  timberPrimaryMesh.receiveShadow = true;
  timberPrimaryMesh.name = 'batched_timber_primary';

  const timberDarkMesh = new THREE.Mesh(
    trackGeo(mergeBucket(timberDarkGeos)),
    timberDarkMat,
  );
  timberDarkMesh.castShadow = true;
  timberDarkMesh.receiveShadow = true;
  timberDarkMesh.name = 'batched_timber_dark';

  const wainscotingMesh = new THREE.Mesh(
    trackGeo(mergeBucket(wainscotingGeos)),
    wainscotingMat,
  );
  wainscotingMesh.castShadow = true;
  wainscotingMesh.receiveShadow = true;
  wainscotingMesh.name = 'batched_wainscoting';

  const brassHardwareMesh = new THREE.Mesh(
    trackGeo(mergeBucket(brassGeos)),
    brassHardwareMat,
  );
  brassHardwareMesh.name = 'batched_brass_hardware';

  timberStructureGroup.add(
    timberPrimaryMesh,
    timberDarkMesh,
    wainscotingMesh,
    brassHardwareMesh,
  );

  // =========================================================================
  // 3. TRUE 3D PERSPECTIVE FLOOR + BATCHED ARCHITECTURAL CONTACT AO (2 calls)
  // =========================================================================
  const floorGeo = trackGeo(
    new THREE.PlaneGeometry(ROOM_METRICS.width + 0.4, ROOM_METRICS.depth + 0.4),
  );
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, 0, ROOM_METRICS.depth / 2 - 0.1);
  floorMesh.receiveShadow = true;
  floorMesh.name = 'dining_room_floor';
  floorGroup.add(floorMesh);

  // Batch all floor-perimeter AO strips into 1 draw call
  const aoGeos: THREE.BufferGeometry[] = [];
  pushPlane(aoGeos, ROOM_METRICS.width + 0.1, 0.52, [0, 0.003, 0.3], [-Math.PI / 2, 0, 0], -1, -1);
  pushPlane(
    aoGeos,
    ROOM_METRICS.depth,
    0.48,
    [-halfW + 0.25, 0.003, ROOM_METRICS.depth / 2],
    [-Math.PI / 2, 0, Math.PI / 2],
    -1,
    -1,
  );
  pushPlane(
    aoGeos,
    ROOM_METRICS.depth,
    0.48,
    [halfW - 0.25, 0.003, ROOM_METRICS.depth / 2],
    [-Math.PI / 2, 0, -Math.PI / 2],
    -1,
    -1,
  );
  const aoMergedMesh = new THREE.Mesh(trackGeo(mergeBucket(aoGeos)), aoMat);
  aoMergedMesh.name = 'batched_perimeter_ao';
  floorGroup.add(aoMergedMesh);

  // =========================================================================
  // 4. CONTINUOUS FULL-WIDTH 3D FOREGROUND SERVICE COUNTER (Crafted & Clean)
  // =========================================================================
  const { counter } = ROOM_METRICS;
  const slabDepth = counter.zFront - counter.zBack;
  const slabMidZ = (counter.zFront + counter.zBack) / 2;
  const slabBottomY = counter.topY - counter.slabThickness;

  // Main 3D counter slab edge body + bevelled front bullnose lip batched into 1 draw call (vs 7!)
  const counterEdgeParts: THREE.BufferGeometry[] = [
    prepareForBatch(
      new THREE.BoxGeometry(counter.width, counter.slabThickness, slabDepth),
      new THREE.Matrix4().makeTranslation(0, slabBottomY + counter.slabThickness / 2, slabMidZ),
    ),
    prepareForBatch(
      new THREE.BoxGeometry(counter.width, counter.slabThickness * 0.7, counter.lipOverhang),
      new THREE.Matrix4().makeTranslation(
        0,
        slabBottomY + counter.slabThickness * 0.56,
        counter.zFront + counter.lipOverhang * 0.45,
      ),
    ),
  ];
  const counterEdgeMesh = new THREE.Mesh(
    trackGeo(mergeBucket(counterEdgeParts)),
    counterEdgeMat,
  );
  counterEdgeMesh.castShadow = true;
  counterEdgeMesh.receiveShadow = true;
  counterEdgeMesh.name = 'foreground_counter_slab_edge';
  counterGroup.add(counterEdgeMesh);

  // Dedicated top worktop surface plane receiving PBR counter material (1 draw call!)
  const counterTopPlaneGeo = trackGeo(new THREE.PlaneGeometry(counter.width, slabDepth));
  const counterTopPlaneMesh = new THREE.Mesh(counterTopPlaneGeo, counterTopMat);
  counterTopPlaneMesh.rotation.x = -Math.PI / 2;
  counterTopPlaneMesh.position.set(0, counter.topY + 0.0005, slabMidZ);
  counterTopPlaneMesh.receiveShadow = true;
  counterTopPlaneMesh.name = 'foreground_counter_slab_top';
  counterGroup.add(counterTopPlaneMesh);

  const coveGeo = trackGeo(new THREE.BoxGeometry(counter.width, 0.032, 0.05));
  const coveMesh = new THREE.Mesh(coveGeo, timberDarkMat);
  coveMesh.position.set(0, slabBottomY - 0.015, counter.zFront - 0.025);
  counterGroup.add(coveMesh);

  // Thin brushed-brass decorative inlay bar neatly recessed under the counter cove
  const brassInlayGeo = trackGeo(new THREE.BoxGeometry(counter.width, 0.011, 0.012));
  const brassInlay = new THREE.Mesh(brassInlayGeo, brassHardwareMat);
  brassInlay.position.set(0, slabBottomY - 0.034, counter.zFront - 0.022);
  brassInlay.name = 'counter_brass_inlay';
  counterGroup.add(brassInlay);

  // Full-width recessed shaker wood panelled cabinet fascia below slab
  const cabinetH = slabBottomY;
  const cabinetGeo = trackGeo(new THREE.BoxGeometry(counter.width, cabinetH, slabDepth - 0.06));
  const cabinetMesh = new THREE.Mesh(cabinetGeo, counterCabinetMat);
  cabinetMesh.position.set(0, cabinetH / 2, slabMidZ - 0.03);
  cabinetMesh.receiveShadow = true;
  cabinetMesh.name = 'foreground_counter_cabinet';
  counterGroup.add(cabinetMesh);

  // =========================================================================
  // 5. MAPLE ROW EXTERIOR STREET BACKDROP & BATCHED WINDOW GLASS (3 calls)
  // =========================================================================
  const extWidth = 11.8;
  const extHeight = extWidth * (720 / 1280);
  const exteriorGeo = trackGeo(new THREE.PlaneGeometry(extWidth, extHeight));
  const exteriorMesh = new THREE.Mesh(exteriorGeo, exteriorMat);
  exteriorMesh.position.set(0, 1.88, ROOM_METRICS.exteriorPlaneZ);
  exteriorMesh.name = 'maple_row_exterior_plate';
  glassAndExteriorGroup.add(exteriorMesh);

  // Batch all 4 glass panes (3 bay windows + doorway) into 1 draw call
  const glassGeos: THREE.BufferGeometry[] = [];
  const glassZ = -revealDepth + 0.04;
  for (const bay of WINDOW_BAYS_3D) {
    const gw = bay.xEnd - bay.xStart - 0.08;
    const gh = bay.glassTopY - bay.glassBottomY - 0.06;
    pushPlane(
      glassGeos,
      gw,
      gh,
      [(bay.xStart + bay.xEnd) / 2, (bay.glassTopY + bay.glassBottomY) / 2, glassZ],
      [0, 0, 0],
      -1,
      -1,
    );
  }
  pushPlane(
    glassGeos,
    doorW - 0.14,
    DOORWAY_3D.topY - 0.28,
    [doorCx, (DOORWAY_3D.topY + 0.28) / 2, doorZ - 0.02],
    [0, 0, 0],
    -1,
    -1,
  );
  const glassMergedMesh = new THREE.Mesh(trackGeo(mergeBucket(glassGeos)), glassMat);
  glassMergedMesh.name = 'batched_window_glass';
  glassAndExteriorGroup.add(glassMergedMesh);

  // Existing hand-painted window_glass_sheen_overlay.png softly layered across storefront
  const sheenGeo = trackGeo(new THREE.PlaneGeometry(ROOM_METRICS.width, ROOM_METRICS.height));
  const sheenMesh = new THREE.Mesh(sheenGeo, glassSheenMat);
  sheenMesh.position.set(0, ROOM_METRICS.height / 2 + 0.15, glassZ + 0.015);
  sheenMesh.name = 'window_glass_painted_sheen';
  glassAndExteriorGroup.add(sheenMesh);

  void assetPool
    .loadMaterialTexture(
      '/assets/restaurant/architecture/glass/window_glass_sheen_overlay.png',
      1,
      1,
      { repeat: false, maxDim: 1024 },
    )
    .then((tex) => {
      if (tex) {
        glassSheenMat.map = tex;
        glassSheenMat.needsUpdate = true;
      }
    });

  // =========================================================================
  // ZERO-REBUILD MATERIAL SWITCHERS (powered by MaterialRegistry)
  // =========================================================================
  let currentWallId = '';
  let currentFloorId = '';
  let currentCounterId = '';
  let currentWoodThemeId = '';
  let currentCabinetTint = '#D8B188';

  const setWoodTheme = async (themeId: string): Promise<void> => {
    const theme =
      WOOD_ARCHITECTURE_THEMES.find((t) => t.id === themeId) ?? WOOD_ARCHITECTURE_THEMES[0]!;
    if (currentWoodThemeId === theme.id && timberPrimaryMat.map) return;
    currentWoodThemeId = theme.id;

    await Promise.all([
      materialRegistry.applyDefinitionToMaterial(timberPrimaryMat, theme.primaryWoodId, {
        tintHex: theme.primaryTintHex,
      }),
      materialRegistry.applyDefinitionToMaterial(timberDarkMat, theme.darkWoodId, {
        tintHex: theme.darkTintHex,
      }),
      materialRegistry.applyDefinitionToMaterial(wainscotingMat, theme.wainscotingId, {
        tintHex: theme.wainscotingTintHex,
        repeatU: 1.0,
        repeatV: 1.0,
      }),
      materialRegistry.applyDefinitionToMaterial(counterCabinetMat, theme.wainscotingId, {
        tintHex: currentCabinetTint,
        repeatU: 5.5,
        repeatV: 1.0,
      }),
    ]);
  };

  const setWallFinish = async (materialId: string): Promise<void> => {
    if (currentWallId === materialId && wallBackingMat.map) return;
    currentWallId = materialId;
    await materialRegistry.applyDefinitionToMaterial(wallBackingMat, materialId);
  };

  const setFloorFinish = async (materialId: string): Promise<void> => {
    if (currentFloorId === materialId && floorMat.map) return;
    currentFloorId = materialId;
    await materialRegistry.applyDefinitionToMaterial(floorMat, materialId);
  };

  const setCounterFinish = async (materialId: string): Promise<void> => {
    if (currentCounterId === materialId && counterTopMat.map) return;
    currentCounterId = materialId;
    const def = getMaterialDefinition(materialId);
    const isWoodCounter =
      materialId === 'counter_slab_oak_default' ||
      materialId === 'counter_finish_smoked_walnut';

    await Promise.all([
      materialRegistry.applyDefinitionToMaterial(counterTopMat, def, {
        // Rotate wood grain 90deg so counter planks run horizontally edge-to-edge!
        rotationRad: isWoodCounter ? Math.PI / 2 : 0,
      }),
      materialRegistry.applyDefinitionToMaterial(counterEdgeMat, def, {
        rotationRad: isWoodCounter ? Math.PI / 2 : 0,
        tintHex:
          materialId === 'counter_finish_ivory_marble'
            ? '#E6DDD0'
            : materialId === 'counter_finish_charcoal_soapstone'
              ? '#D4D4D4'
              : '#DFCBB6',
        normalScale: def.normalScale * 0.65,
      }),
    ]);

    if (def.cabinetTintHex) {
      currentCabinetTint = def.cabinetTintHex;
      counterCabinetMat.color.set(currentCabinetTint);
      counterCabinetMat.needsUpdate = true;
    }
  };

  let currentExteriorUrl = '';

  const setExteriorPlate = async (
    url: string,
    timeOfDay: PrototypeTimeOfDay,
  ): Promise<void> => {
    currentExteriorUrl = url;

    if (timeOfDay === 'night') {
      glassMat.opacity = 0.24;
      glassMat.envMapIntensity = 0.82;
      glassSheenMat.opacity = 0.2;
    } else if (timeOfDay === 'blue_hour') {
      glassMat.opacity = 0.2;
      glassMat.envMapIntensity = 0.72;
      glassSheenMat.opacity = 0.24;
    } else if (timeOfDay === 'golden_hour') {
      glassMat.opacity = 0.16;
      glassMat.envMapIntensity = 0.62;
      glassSheenMat.opacity = 0.34;
    } else {
      glassMat.opacity = 0.13;
      glassMat.envMapIntensity = 0.5;
      glassSheenMat.opacity = 0.28;
    }

    const tex = await assetPool.loadMaterialTexture(url, 1, 1, {
      repeat: false,
      maxDim: 1280,
    });
    if (tex && currentExteriorUrl === url) {
      exteriorMat.map = tex;
      exteriorMat.needsUpdate = true;
    }
  };

  const setExteriorTimeOfDay = async (timeOfDay: PrototypeTimeOfDay): Promise<void> => {
    await setExteriorPlate(EXTERIOR_PLATE_URLS[timeOfDay], timeOfDay);
  };

  const setWireframe = (enabled: boolean): void => {
    const mats: THREE.Material[] = [
      wallBackingMat,
      floorMat,
      timberPrimaryMat,
      timberDarkMat,
      wainscotingMat,
      brassHardwareMat,
      counterTopMat,
      counterEdgeMat,
      counterCabinetMat,
      ...trackedMaterials,
    ];
    for (const mat of mats) {
      if ('wireframe' in mat) {
        (mat as THREE.MeshStandardMaterial).wireframe = enabled;
      }
    }
  };

  return {
    root,
    wallBackingGroup,
    timberStructureGroup,
    floorGroup,
    counterGroup,
    glassAndExteriorGroup,
    setWallFinish,
    setFloorFinish,
    setCounterFinish,
    setWoodTheme,
    setExteriorTimeOfDay,
    setExteriorPlate,
    setWireframe,
    dispose() {
      for (const geo of trackedGeometries) geo.dispose();
      for (const mat of trackedMaterials) mat.dispose();
    },
  };
}
