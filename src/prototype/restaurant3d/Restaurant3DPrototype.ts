import * as THREE from 'three';
import { buildRestaurantArchitecture, type ArchitectureRig } from './architectureBuilder';
import { PrototypeAssetPool } from './assetPool';
import { buildIllustratedProps, type IllustratedPropsRig } from './illustratedProps';
import { buildLightingRig, type LightingRig } from './lightingRig';
import { WOOD_ARCHITECTURE_THEMES } from './materialCatalog';
import { MaterialRegistry } from './materialLibrary';
import {
  createProceduralTextureBundle,
  type ProceduralTextureBundle,
} from './proceduralTextures';
import {
  COUNTER_FINISH_OPTIONS,
  FLOOR_FINISH_OPTIONS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  ROOM_METRICS,
  WALL_FINISH_OPTIONS,
  computeFittedStageRect,
  type PrototypeDecorPreset,
  type PrototypeTimeOfDay,
} from './roomModel';

export interface PrototypeLayersState {
  walls: boolean;
  structure: boolean;
  floor: boolean;
  counter: boolean;
  glass: boolean;
  furniture: boolean;
}

export interface PrototypeSceneState {
  wallFinishId: string;
  floorFinishId: string;
  counterFinishId: string;
  woodThemeId: string;
  curtainId: string;
  decorPreset: PrototypeDecorPreset;
  timeOfDay: PrototypeTimeOfDay;
  wireframe: boolean;
  lightingEnabled: boolean;
  shadowsEnabled: boolean;
  layers: PrototypeLayersState;
}

export interface PrototypeRenderMetrics {
  readonly drawCalls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
  readonly cachedAssets: number;
  readonly estimatedVramMB: number;
  readonly isSoftwareGl: boolean;
  readonly stageWidth: number;
  readonly stageHeight: number;
  readonly renderCount: number;
  readonly ready: boolean;
}

function detectSoftwareWebGl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ??
      canvas.getContext('webgl') ??
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '')
      : String(gl.getParameter(gl.RENDERER) ?? '');
    return /SwiftShader|llvmpipe|Software|Mesa OffScreen/i.test(rendererStr);
  } catch {
    return false;
  }
}

/**
 * Isolated Hybrid 2.5D/3D Three.js Restaurant Prototype Renderer (Task 017.6).
 *
 * - Minecraft-inspired modular material pipeline (`MaterialRegistry` + `MaterialCatalog`)
 * - Statically batched architectural geometry (zero geometry rebuilds on finish swaps)
 * - Coalesced on-demand render loop (0 idle GPU frames when scene is static)
 */
export class Restaurant3DPrototype {
  private readonly host: HTMLElement;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly proceduralTextures: ProceduralTextureBundle;
  private readonly assetPool: PrototypeAssetPool;
  private readonly materialRegistry: MaterialRegistry;
  private readonly architecture: ArchitectureRig;
  private readonly props: IllustratedPropsRig;
  private readonly lighting: LightingRig;

  private readonly state: PrototypeSceneState = {
    wallFinishId: WALL_FINISH_OPTIONS[0]!.id, // plaster_aged_lime
    floorFinishId: FLOOR_FINISH_OPTIONS[0]!.id, // floor_warm_quarry_tile
    counterFinishId: COUNTER_FINISH_OPTIONS[0]!.id, // counter_slab_oak_default
    woodThemeId: WOOD_ARCHITECTURE_THEMES[0]!.id, // aged_oak
    curtainId: 'none',
    decorPreset: 'lived_in',
    timeOfDay: 'midday',
    wireframe: false,
    lightingEnabled: true,
    shadowsEnabled: true,
    layers: {
      walls: true,
      structure: true,
      floor: true,
      counter: true,
      glass: true,
      furniture: true,
    },
  };

  private ready = false;
  private disposed = false;
  private renderScheduled = false;
  private rafId = 0;
  private renderCount = 0;
  private stageWidth = LOGICAL_WIDTH;
  private stageHeight = LOGICAL_HEIGHT;
  private reservedBottomPx = 0;
  private readonly onMetricsChange?: (metrics: PrototypeRenderMetrics) => void;
  private readonly boundResize: () => void;

  public constructor(
    host: HTMLElement,
    onMetricsChange?: (metrics: PrototypeRenderMetrics) => void,
  ) {
    this.host = host;
    this.onMetricsChange = onMetricsChange;
    this.isSoftwareGl = detectSoftwareWebGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.domElement.setAttribute('data-testid', 'prototype-3d-canvas');
    this.renderer.domElement.setAttribute(
      'aria-label',
      'Good Fuchka, Great Fuchka Three.js Hybrid 2.5D/3D Prototype',
    );
    this.renderer.domElement.style.display = 'block';
    this.host.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#21150F');

    this.camera = new THREE.PerspectiveCamera(
      ROOM_METRICS.fovDeg,
      LOGICAL_WIDTH / LOGICAL_HEIGHT,
      0.1,
      40,
    );
    this.camera.position.set(0, ROOM_METRICS.eyeY, ROOM_METRICS.cameraZ);
    this.camera.lookAt(0, ROOM_METRICS.eyeY, 0);
    this.camera.setViewOffset(
      LOGICAL_WIDTH,
      LOGICAL_HEIGHT,
      0,
      ROOM_METRICS.viewOffsetY,
      LOGICAL_WIDTH,
      LOGICAL_HEIGHT,
    );
    this.camera.updateProjectionMatrix();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.proceduralTextures = createProceduralTextureBundle(maxAniso);
    this.assetPool = new PrototypeAssetPool(maxAniso);
    this.materialRegistry = new MaterialRegistry(maxAniso);

    this.architecture = buildRestaurantArchitecture(
      this.proceduralTextures,
      this.assetPool,
      this.materialRegistry,
    );
    this.props = buildIllustratedProps(this.proceduralTextures, this.assetPool);
    this.scene.add(this.architecture.root, this.props.root);

    this.lighting = buildLightingRig(
      this.scene,
      this.renderer,
      this.proceduralTextures,
      this.isSoftwareGl,
    );

    this.boundResize = () => this.resize();
    window.addEventListener('resize', this.boundResize);
    this.resize();
  }

  public async init(): Promise<void> {
    await Promise.all([
      this.architecture.setWoodTheme(this.state.woodThemeId),
      this.architecture.setWallFinish(this.state.wallFinishId),
      this.architecture.setFloorFinish(this.state.floorFinishId),
      this.architecture.setCounterFinish(this.state.counterFinishId),
      this.architecture.setExteriorTimeOfDay(this.state.timeOfDay),
      this.props.loadAll(),
    ]);
    this.props.setDecorPreset(this.state.decorPreset);
    this.lighting.setTimeOfDay(this.state.timeOfDay);
    this.props.setTimeOfDay(this.state.timeOfDay);
    this.ready = true;
    this.renderNow();
  }

  public getState(): PrototypeSceneState {
    return {
      ...this.state,
      layers: { ...this.state.layers },
    };
  }

  public setReservedBottomPx(px: number): void {
    this.reservedBottomPx = Math.max(0, px);
    this.resize();
  }

  public resize(): void {
    if (this.disposed) return;
    const rect = this.host.getBoundingClientRect();
    const availW = rect.width > 0 ? rect.width : window.innerWidth;
    const availH = rect.height > 0 ? rect.height : window.innerHeight;
    const fitted = computeFittedStageRect(availW, availH, this.reservedBottomPx);

    this.stageWidth = fitted.width;
    this.stageHeight = fitted.height;
    this.renderer.setSize(this.stageWidth, this.stageHeight, true);
    this.requestRender();
  }

  public async setWallFinish(finishId: string): Promise<void> {
    this.state.wallFinishId = finishId;
    await this.architecture.setWallFinish(finishId);
    this.requestRender();
  }

  public async setFloorFinish(finishId: string): Promise<void> {
    this.state.floorFinishId = finishId;
    await this.architecture.setFloorFinish(finishId);
    this.requestRender();
  }

  public async setCounterFinish(finishId: string): Promise<void> {
    this.state.counterFinishId = finishId;
    await this.architecture.setCounterFinish(finishId);
    this.requestRender();
  }

  public async setWoodTheme(themeId: string): Promise<void> {
    this.state.woodThemeId = themeId;
    await this.architecture.setWoodTheme(themeId);
    this.requestRender();
  }

  public async setCurtains(curtainId: string): Promise<void> {
    this.state.curtainId = curtainId;
    await this.props.setCurtains(curtainId);
    this.requestRender();
  }

  public setDecorPreset(preset: PrototypeDecorPreset): void {
    this.state.decorPreset = preset;
    this.props.setDecorPreset(preset);
    this.requestRender();
  }

  public async setTimeOfDay(timeOfDay: PrototypeTimeOfDay): Promise<void> {
    this.state.timeOfDay = timeOfDay;
    this.lighting.setTimeOfDay(timeOfDay);
    this.props.setTimeOfDay(timeOfDay);
    await this.architecture.setExteriorTimeOfDay(timeOfDay);
    this.requestRender();
  }

  public setWireframe(enabled: boolean): void {
    this.state.wireframe = enabled;
    this.architecture.setWireframe(enabled);
    this.props.setWireframe(enabled);
    this.requestRender();
  }

  public setLightingEnabled(enabled: boolean): void {
    this.state.lightingEnabled = enabled;
    this.lighting.setLightingEnabled(enabled);
    this.requestRender();
  }

  public setShadowsEnabled(enabled: boolean): void {
    this.state.shadowsEnabled = enabled;
    this.lighting.setShadowsEnabled(enabled, this.isSoftwareGl);
    this.props.setShadowsVisible(enabled);
    this.requestRender();
  }

  public setLayerVisible(layer: keyof PrototypeLayersState, visible: boolean): void {
    this.state.layers[layer] = visible;
    switch (layer) {
      case 'walls':
        this.architecture.wallBackingGroup.visible = visible;
        break;
      case 'structure':
        this.architecture.timberStructureGroup.visible = visible;
        break;
      case 'floor':
        this.architecture.floorGroup.visible = visible;
        this.lighting.sunShaftsGroup.visible = visible && this.state.lightingEnabled;
        break;
      case 'counter':
        this.architecture.counterGroup.visible = visible;
        this.props.counterPropsGroup.visible = visible && this.state.layers.furniture;
        break;
      case 'glass':
        this.architecture.glassAndExteriorGroup.visible = visible;
        break;
      case 'furniture':
        this.props.furnitureGroup.visible = visible;
        this.props.livedInDecorGroup.visible = visible && this.state.decorPreset === 'lived_in';
        this.props.curtainsGroup.visible = visible;
        this.props.counterPropsGroup.visible = visible && this.state.layers.counter;
        this.props.shadowDecalsGroup.visible = visible && this.state.shadowsEnabled;
        break;
    }
    this.requestRender();
  }

  public getMetrics(): PrototypeRenderMetrics {
    const info = this.renderer.info;
    const vramMB = Number(
      (
        this.materialRegistry.getEstimatedTextureMemoryMB() +
        this.assetPool.getEstimatedTextureMemoryMB() +
        3.2 // procedural utility canvases + PMREM env map
      ).toFixed(1),
    );
    return {
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      cachedAssets:
        this.assetPool.getLoadedTextureCount() +
        this.materialRegistry.getCachedTextureCount(),
      estimatedVramMB: vramMB,
      isSoftwareGl: this.isSoftwareGl,
      stageWidth: this.stageWidth,
      stageHeight: this.stageHeight,
      renderCount: this.renderCount,
      ready: this.ready,
    };
  }

  public requestRender(): void {
    if (this.disposed || this.renderScheduled) return;
    this.renderScheduled = true;
    this.rafId = requestAnimationFrame(() => {
      this.renderScheduled = false;
      this.renderNow();
    });
  }

  public renderNow(): void {
    if (this.disposed) return;
    this.renderCount++;
    this.renderer.render(this.scene, this.camera);
    if (this.isSoftwareGl) {
      this.renderer.getContext().finish();
    }
    this.onMetricsChange?.(this.getMetrics());
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    window.removeEventListener('resize', this.boundResize);
    this.lighting.dispose();
    this.props.dispose();
    this.architecture.dispose();
    this.materialRegistry.dispose();
    this.proceduralTextures.dispose();
    this.assetPool.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
