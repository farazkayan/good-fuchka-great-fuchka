import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ProceduralTextureBundle } from './proceduralTextures';
import { PENDANT_PLACEMENTS, WINDOW_BAYS_3D, type PrototypeTimeOfDay } from './roomModel';

export interface LightingRig {
  readonly lightsGroup: THREE.Group;
  readonly sunShaftsGroup: THREE.Group;
  setTimeOfDay(timeOfDay: PrototypeTimeOfDay): void;
  setLightingEnabled(enabled: boolean): void;
  setShadowsEnabled(enabled: boolean, isSoftwareGl: boolean): void;
  dispose(): void;
}

interface TimeOfDayLightingPreset {
  readonly hemiSky: number;
  readonly hemiGround: number;
  readonly hemiIntensity: number;
  readonly sunColor: number;
  readonly sunIntensity: number;
  readonly sunPos: readonly [number, number, number];
  readonly pendantColor: number;
  readonly pendantIntensity: number;
  readonly counterFillColor: number;
  readonly counterFillIntensity: number;
  readonly shaftOpacity: number;
  readonly shaftColor: number;
  readonly exposure: number;
  readonly envIntensity: number;
}

const LIGHTING_PRESETS: Readonly<Record<PrototypeTimeOfDay, TimeOfDayLightingPreset>> = {
  midday: {
    hemiSky: 0xfff8eb,
    hemiGround: 0xc29e7c,
    hemiIntensity: 1.48,
    sunColor: 0xfff1d4,
    sunIntensity: 1.42,
    sunPos: [-3.2, 4.6, -4.4],
    pendantColor: 0xffcf86,
    pendantIntensity: 0.42,
    counterFillColor: 0xfff0d4,
    counterFillIntensity: 0.25,
    shaftOpacity: 0.34,
    shaftColor: 0xfff2d2,
    exposure: 1.02,
    envIntensity: 0.36,
  },
  golden_hour: {
    hemiSky: 0xffd7a3,
    hemiGround: 0x996d4f,
    hemiIntensity: 1.24,
    sunColor: 0xffaa58,
    sunIntensity: 1.65,
    sunPos: [-5.2, 3.0, -3.5],
    pendantColor: 0xffb858,
    pendantIntensity: 1.45,
    counterFillColor: 0xffbe74,
    counterFillIntensity: 0.5,
    shaftOpacity: 0.44,
    shaftColor: 0xffc77a,
    exposure: 1.0,
    envIntensity: 0.3,
  },
  blue_hour: {
    hemiSky: 0x6c8db8,
    hemiGround: 0x523e35,
    hemiIntensity: 0.62,
    sunColor: 0x7694cc,
    sunIntensity: 0.32,
    sunPos: [-2.8, 3.6, -4.2],
    pendantColor: 0xffac48,
    pendantIntensity: 3.1,
    counterFillColor: 0xffba64,
    counterFillIntensity: 0.85,
    shaftOpacity: 0.05,
    shaftColor: 0x8eaad8,
    exposure: 0.96,
    envIntensity: 0.22,
  },
  night: {
    hemiSky: 0x3b5076,
    hemiGround: 0x382820,
    hemiIntensity: 0.36,
    sunColor: 0x566f9e,
    sunIntensity: 0.14,
    sunPos: [-2.4, 3.5, -4.0],
    pendantColor: 0xffa43c,
    pendantIntensity: 4.5,
    counterFillColor: 0xffb256,
    counterFillIntensity: 1.15,
    shaftOpacity: 0.0,
    shaftColor: 0x7089b8,
    exposure: 0.96,
    envIntensity: 0.16,
  },
};

/**
 * Coherent atmospheric lighting rig for the Maple Row hybrid 2.5D/3D café:
 * - Restrained PMREM RoomEnvironment IBL for realistic brass/marble/glass catchlights
 * - Warm/cool HemisphereLight bounce fill keeping hand-painted tones gentle & luminous
 * - Key storefront DirectionalLight angling from the 3 bay windows down-right
 * - 3 individual warm terracotta pendant PointLights casting localized evening pools
 * - Subtle warm counter overhead fill so the foreground oak/marble slab gleams softly at night
 * - Batched floor daylight shafts (1 draw call) aligned with the 3 bay windows
 */
export function buildLightingRig(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  textures: ProceduralTextureBundle,
  isSoftwareGl: boolean,
): LightingRig {
  const lightsGroup = new THREE.Group();
  lightsGroup.name = 'layer_lights';
  const sunShaftsGroup = new THREE.Group();
  sunShaftsGroup.name = 'layer_sun_shafts';
  scene.add(lightsGroup, sunShaftsGroup);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = LIGHTING_PRESETS.midday.envIntensity;

  // 1. Interior ambient bounce fill
  const hemiLight = new THREE.HemisphereLight(0xfff8eb, 0xc29e7c, 1.48);
  hemiLight.position.set(0, 4.2, 2.5);
  lightsGroup.add(hemiLight);

  // 2. Key storefront sunlight angling down-right across dining room
  const sunLight = new THREE.DirectionalLight(0xfff1d4, 1.42);
  sunLight.position.set(-3.2, 4.6, -4.4);
  sunLight.target.position.set(1.2, 0.2, 2.4);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 1.0;
  sunLight.shadow.camera.far = 16.0;
  sunLight.shadow.camera.left = -5.6;
  sunLight.shadow.camera.right = 5.6;
  sunLight.shadow.camera.top = 4.2;
  sunLight.shadow.camera.bottom = -2.6;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  lightsGroup.add(sunLight, sunLight.target);

  // 3. Individual warm pendant PointLights directly beneath each terracotta shade
  const pendantLights: THREE.PointLight[] = [];
  for (const p of PENDANT_PLACEMENTS) {
    const pl = new THREE.PointLight(0xffcf86, 0.42, 5.4, 1.65);
    pl.position.set(p.x, p.shadeCenterY - 0.16, p.z + 0.06);
    pl.name = `light_${p.id}`;
    lightsGroup.add(pl);
    pendantLights.push(pl);
  }

  // 4. Subtle warm foreground counter overhead accent fill (gives evening counter warmth)
  const counterFillLight = new THREE.PointLight(0xfff0d4, 0.25, 6.8, 1.65);
  counterFillLight.position.set(0.0, 2.32, 6.2);
  counterFillLight.name = 'light_counter_fill';
  lightsGroup.add(counterFillLight);

  // Flat debug/unlit fallback fill (only active when user disables Lighting toggle)
  const flatDebugLight = new THREE.AmbientLight(0xffffff, 2.35);
  flatDebugLight.visible = false;
  scene.add(flatDebugLight);

  // Batched floor daylight shafts angled down-right from all 3 storefront window bays (1 draw call!)
  const shaftParts: THREE.BufferGeometry[] = [];
  for (const bay of WINDOW_BAYS_3D) {
    const bayW = bay.xEnd - bay.xStart;
    const bayCx = (bay.xStart + bay.xEnd) / 2;
    const part = new THREE.PlaneGeometry(bayW * 1.02, 2.65).toNonIndexed();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(bayCx + 0.34, 0.004, 1.48),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, -0.22)),
      new THREE.Vector3(1, 1, 1),
    );
    part.applyMatrix4(m);
    shaftParts.push(part);
  }
  const mergedShaftGeo = mergeGeometries(shaftParts, false)!;
  for (const p of shaftParts) p.dispose();

  const shaftMat = new THREE.MeshBasicMaterial({
    map: textures.sunShaft,
    color: 0xfff2d2,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shaftMesh = new THREE.Mesh(mergedShaftGeo, shaftMat);
  shaftMesh.name = 'batched_sun_shafts';
  sunShaftsGroup.add(shaftMesh);

  let currentPreset: TimeOfDayLightingPreset = LIGHTING_PRESETS.midday;
  let lightingEnabled = true;

  const applyPreset = (p: TimeOfDayLightingPreset): void => {
    currentPreset = p;
    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;

    sunLight.color.setHex(p.sunColor);
    sunLight.intensity = p.sunIntensity;
    sunLight.position.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]);

    for (const pl of pendantLights) {
      pl.color.setHex(p.pendantColor);
      pl.intensity = p.pendantIntensity;
    }

    counterFillLight.color.setHex(p.counterFillColor);
    counterFillLight.intensity = p.counterFillIntensity;

    renderer.toneMappingExposure = p.exposure;
    scene.environmentIntensity = lightingEnabled ? p.envIntensity : 0.08;

    shaftMat.color.setHex(p.shaftColor);
    shaftMat.opacity = lightingEnabled ? p.shaftOpacity : 0;
    sunShaftsGroup.visible = lightingEnabled && p.shaftOpacity > 0.01;
  };

  applyPreset(LIGHTING_PRESETS.midday);

  return {
    lightsGroup,
    sunShaftsGroup,
    setTimeOfDay(timeOfDay: PrototypeTimeOfDay) {
      applyPreset(LIGHTING_PRESETS[timeOfDay]);
    },
    setLightingEnabled(enabled: boolean) {
      lightingEnabled = enabled;
      lightsGroup.visible = enabled;
      flatDebugLight.visible = !enabled;
      scene.environmentIntensity = enabled ? currentPreset.envIntensity : 0.05;
      sunShaftsGroup.visible = enabled && currentPreset.shaftOpacity > 0.01;
    },
    setShadowsEnabled(enabled: boolean, softwareGl: boolean) {
      sunLight.castShadow = enabled && !softwareGl;
      renderer.shadowMap.enabled = enabled && !softwareGl;
      renderer.shadowMap.needsUpdate = true;
    },
    dispose() {
      scene.environment = null;
      envTex.dispose();
      pmrem.dispose();
      mergedShaftGeo.dispose();
      shaftMat.dispose();
    },
  };
}
