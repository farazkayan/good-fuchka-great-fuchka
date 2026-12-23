import * as THREE from 'three';
import {
  buildRestaurantArchitecture,
  type ArchitectureRig,
} from '../../prototype/restaurant3d/architectureBuilder';
import { PrototypeAssetPool } from '../../prototype/restaurant3d/assetPool';
import { buildLightingRig, type LightingRig } from '../../prototype/restaurant3d/lightingRig';
import { MaterialRegistry } from '../../prototype/restaurant3d/materialLibrary';
import {
  createProceduralTextureBundle,
  type ProceduralTextureBundle,
} from '../../prototype/restaurant3d/proceduralTextures';
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  ROOM_METRICS,
} from '../../prototype/restaurant3d/roomModel';
import {
  buildDynamicLayoutProps,
  type DynamicLayoutPropsRig,
} from './dynamicLayoutProps';
import {
  computeThreeStageViewport,
  resolveProductionPixelRatio,
  resolveRenderBufferSize,
  transitionRendererStatus,
  type Production3DSceneSnapshot,
  type ProductionRendererStatus,
  type StageBoxRect,
} from './productionStateAdapter';

export interface Production3DMetrics {
  readonly status: ProductionRendererStatus;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
  readonly cachedAssets: number;
  readonly estimatedVramMB: number;
  readonly isSoftwareGl: boolean;
  readonly stageWidth: number;
  readonly stageHeight: number;
  readonly pixelRatio: number;
  readonly renderCount: number;
  readonly counterPassCount: number;
  readonly paused: boolean;
  readonly visibleInViewport: boolean;
  readonly ready: boolean;
  readonly wallMaterialId: string;
  readonly floorMaterialId: string;
  readonly counterMaterialId: string;
  readonly woodThemeId: string;
  readonly timeOfDay: string;
}

export interface ProductionRestaurant3DOptions {
  readonly stageContainer: HTMLElement;
  readonly onCounterOverlayUpdated: (sourceCanvas: HTMLCanvasElement) => void;
  readonly onReady?: () => void;
  readonly onFallbackRequired?: (reason: string) => void;
}

export interface GoodFuchka3DDiagnosticHandle {
  readonly getMetrics: () => Production3DMetrics;
  readonly getSnapshot: () => Production3DSceneSnapshot | null;
  readonly getStatus: () => ProductionRendererStatus;
}

declare global {
  interface Window {
    __GOOD_FUCHKA_3D__?: GoodFuchka3DDiagnosticHandle;
  }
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

export function isWebGLAvailable(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ??
      canvas.getContext('webgl') ??
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    return gl !== null;
  } catch {
    return false;
  }
}

/**
 * Production Hybrid 2.5D/3D Three.js Restaurant Renderer for Good Fuchka, Great Fuchka.
 *
 * Architecture:
 * - Mounted directly inside `#phaser-stage` behind Phaser's transparent canvas (`z-index: 1`).
 * - Single `WebGLRenderer` performing demand-driven 2-pass compositing (0 idle GPU frames):
 *     * Pass 1 (only when counter finish / wood theme / lighting / size changes):
 *       renders ONLY the 3D foreground service counter (`architecture.counterGroup`) on alpha 0
 *       and updates Phaser's `depth = 30` overlay so customers (`depth = 20`) stand cleanly
 *       BEHIND the real 3D counter while POS, tip jar, spice caddy, plates & UI sit ABOVE it!
 *     * Pass 2: renders the full 3D dining room (walls, floor, timber columns/beams/corbels,
 *       window bays, exterior Maple Row plate, glass, lighting, and all 30+ customizable props)
 *       with `counterGroup` hidden directly to the visible WebGL canvas behind Phaser.
 * - Atomic readiness: remains hidden until all initial materials, exterior plate, and props
 *   complete loading and Frame 1 renders, preventing any legacy 2D flash or half-loaded pop-in.
 */
export class ProductionRestaurant3DRenderer {
  private readonly stageContainer: HTMLElement;
  private readonly layerEl: HTMLDivElement;
  private readonly onCounterOverlayUpdated: (sourceCanvas: HTMLCanvasElement) => void;
  private readonly onReady?: () => void;
  private readonly onFallbackRequired?: (reason: string) => void;

  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly roomBgColor = new THREE.Color('#21150F');
  private readonly camera: THREE.PerspectiveCamera;
  private readonly proceduralTextures: ProceduralTextureBundle;
  private readonly assetPool: PrototypeAssetPool;
  private readonly materialRegistry: MaterialRegistry;
  private readonly architecture: ArchitectureRig;
  private readonly props: DynamicLayoutPropsRig;
  private readonly lighting: LightingRig;

  private status: ProductionRendererStatus = 'uninitialized';
  private snapshot: Production3DSceneSnapshot | null = null;
  private appliedSurfacesSig = '';
  private appliedExteriorSig = '';
  private appliedCurtainsSig = '';
  private appliedPropsSig = '';
  private appliedCounterSig = '';

  private stageWidth = LOGICAL_WIDTH;
  private stageHeight = LOGICAL_HEIGHT;
  private pixelRatio = 1;
  private visibleInViewport = true;
  private paused = false;
  private contextLost = false;
  private counterPassDirty = true;
  private renderScheduled = false;
  private rafId = 0;
  private renderCount = 0;
  private counterPassCount = 0;
  private syncEpoch = 0;

  private lastViewportKey = '';
  private readonly boundContextLost: (e: Event) => void;
  private readonly boundContextRestored: () => void;
  private readonly boundVisibilityChange: () => void;

  public constructor(options: ProductionRestaurant3DOptions) {
    this.stageContainer = options.stageContainer;
    this.onCounterOverlayUpdated = options.onCounterOverlayUpdated;
    this.onReady = options.onReady;
    this.onFallbackRequired = options.onFallbackRequired;

    this.isSoftwareGl = detectSoftwareWebGl();

    // Remove any stale layer left over from hot reload or interrupted shutdown
    const existing = this.stageContainer.querySelector('#restaurant-3d-layer');
    if (existing) {
      existing.remove();
    }

    this.layerEl = document.createElement('div');
    this.layerEl.id = 'restaurant-3d-layer';
    this.layerEl.className = 'restaurant-3d-layer is-initializing';
    this.layerEl.setAttribute('aria-hidden', 'true');

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x21150f, 1);

    this.pixelRatio = resolveProductionPixelRatio(
      window.devicePixelRatio || 1,
      this.isSoftwareGl,
      this.stageWidth,
    );
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.stageWidth, this.stageHeight, false);

    const canvas = this.renderer.domElement;
    canvas.className = 'restaurant-3d-canvas';
    canvas.setAttribute('data-testid', 'production-3d-canvas');
    canvas.setAttribute(
      'aria-label',
      'Good Fuchka, Great Fuchka 3D Restaurant Interior',
    );
    this.layerEl.appendChild(canvas);

    // Insert as FIRST child of #phaser-stage so Phaser canvas stays layered above it
    if (this.stageContainer.firstChild) {
      this.stageContainer.insertBefore(this.layerEl, this.stageContainer.firstChild);
    } else {
      this.stageContainer.appendChild(this.layerEl);
    }

    this.scene = new THREE.Scene();
    this.scene.background = this.roomBgColor;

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
    this.props = buildDynamicLayoutProps(this.proceduralTextures, this.assetPool);
    this.scene.add(this.architecture.root, this.props.root);

    this.lighting = buildLightingRig(
      this.scene,
      this.renderer,
      this.proceduralTextures,
      this.isSoftwareGl,
    );

    this.boundContextLost = (event: Event) => {
      event.preventDefault();
      this.contextLost = true;
      this.status = transitionRendererStatus(this.status, 'context_lost_fatal');
      this.onFallbackRequired?.('webgl_context_lost');
    };
    this.boundContextRestored = () => {
      if (this.status === 'disposed') return;
      this.contextLost = false;
      this.counterPassDirty = true;
      this.requestRender();
    };
    this.boundVisibilityChange = () => {
      if (this.status === 'disposed') return;
      this.setPaused(document.hidden);
    };

    canvas.addEventListener('webglcontextlost', this.boundContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.boundContextRestored, false);
    document.addEventListener('visibilitychange', this.boundVisibilityChange);

    window.__GOOD_FUCHKA_3D__ = {
      getMetrics: () => this.getMetrics(),
      getSnapshot: () => this.snapshot,
      getStatus: () => this.status,
    };
  }

  public getStatus(): ProductionRendererStatus {
    return this.status;
  }

  public isReady(): boolean {
    return this.status === 'ready';
  }

  /**
   * Loads initial materials, exterior backdrop, curtains, and layout props,
   * then executes the first complete dual-pass render BEFORE revealing the 3D layer.
   */
  public async init(initialSnapshot: Production3DSceneSnapshot): Promise<boolean> {
    if (this.status === 'disposed') return false;
    this.status = transitionRendererStatus(this.status, 'start_init');
    this.snapshot = initialSnapshot;

    try {
      await this.applySnapshotInternal(initialSnapshot, true);
      if (this.status !== 'initializing') return false;

      this.counterPassDirty = true;
      this.renderNow();

      this.status = transitionRendererStatus(this.status, 'init_success');
      this.layerEl.classList.remove('is-initializing');
      this.layerEl.classList.add('is-ready');
      this.onReady?.();
      return true;
    } catch (err) {
      if (this.status === 'disposed') return false;
      this.status = transitionRendererStatus(this.status, 'init_fail');
      this.layerEl.classList.add('is-hidden');
      const reason = err instanceof Error ? err.message : String(err);
      this.onFallbackRequired?.(reason);
      return false;
    }
  }

  /**
   * Incrementally synchronizes any live customization or time-of-day change
   * (wall, floor, counter, wood theme, exterior season/time, curtains, or props)
   * and triggers a single demand-driven re-render.
   */
  public async syncSnapshot(next: Production3DSceneSnapshot): Promise<void> {
    if (this.status === 'disposed' || this.status === 'fallback_2d') return;
    this.snapshot = next;
    if (this.status === 'uninitialized') {
      await this.init(next);
      return;
    }
    if (this.status === 'initializing') {
      return;
    }
    const epoch = ++this.syncEpoch;
    const changed = await this.applySnapshotInternal(next, false);
    if (this.status !== 'ready' || epoch !== this.syncEpoch) return;
    if (changed) {
      this.requestRender();
    }
  }

  private async applySnapshotInternal(
    snap: Production3DSceneSnapshot,
    forceAll: boolean,
  ): Promise<boolean> {
    const tasks: Promise<void>[] = [];
    let changed = false;

    const counterSig = `${snap.counterMaterialId}|${snap.woodThemeId}|${snap.timeOfDay}`;
    if (forceAll || counterSig !== this.appliedCounterSig) {
      this.appliedCounterSig = counterSig;
      this.counterPassDirty = true;
    }

    if (forceAll || snap.surfacesSignature !== this.appliedSurfacesSig) {
      this.appliedSurfacesSig = snap.surfacesSignature;
      changed = true;
      tasks.push(
        this.architecture.setWoodTheme(snap.woodThemeId),
        this.architecture.setWallFinish(snap.wallMaterialId),
        this.architecture.setFloorFinish(snap.floorMaterialId),
        this.architecture.setCounterFinish(snap.counterMaterialId),
      );
    }

    if (forceAll || snap.exteriorSignature !== this.appliedExteriorSig) {
      this.appliedExteriorSig = snap.exteriorSignature;
      changed = true;
      this.lighting.setTimeOfDay(snap.timeOfDay);
      this.props.setTimeOfDay(snap.timeOfDay);
      tasks.push(
        this.architecture.setExteriorPlate(snap.exteriorUrl, snap.timeOfDay),
      );
    }

    if (forceAll || snap.curtainsSignature !== this.appliedCurtainsSig) {
      this.appliedCurtainsSig = snap.curtainsSignature;
      changed = true;
      tasks.push(this.props.syncCurtains(snap.curtains));
    }

    if (forceAll || snap.propsSignature !== this.appliedPropsSig) {
      this.appliedPropsSig = snap.propsSignature;
      changed = true;
      tasks.push(this.props.syncAnchorProps(snap.anchorProps));
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
    return changed;
  }

  /**
   * Aligns the Three.js clipping container and canvas pixel-for-pixel with Phaser's
   * fitted canvas and horizontal Counter <-> Prep camera scroll.
   */
  public syncViewport(
    phaserCanvasRect: StageBoxRect,
    cameraScrollX: number,
  ): void {
    if (this.status === 'disposed') return;
    const stageRect = this.stageContainer.getBoundingClientRect();
    const layout = computeThreeStageViewport(
      phaserCanvasRect,
      {
        left: stageRect.left,
        top: stageRect.top,
        width: stageRect.width,
        height: stageRect.height,
      },
      cameraScrollX,
      LOGICAL_WIDTH,
    );

    const key = `${layout.leftPx}|${layout.topPx}|${layout.widthPx}|${layout.heightPx}|${layout.canvasTranslateXPx}|${layout.visibleInViewport ? 1 : 0}`;
    if (key === this.lastViewportKey) return;
    this.lastViewportKey = key;

    this.visibleInViewport = layout.visibleInViewport;
    this.layerEl.style.left = `${layout.leftPx}px`;
    this.layerEl.style.top = `${layout.topPx}px`;
    this.layerEl.style.width = `${layout.widthPx}px`;
    this.layerEl.style.height = `${layout.heightPx}px`;
    this.layerEl.classList.toggle('is-offscreen', !layout.visibleInViewport);

    const canvas = this.renderer.domElement;
    canvas.style.transform = `translate3d(${layout.canvasTranslateXPx}px, 0, 0)`;

    const buf = resolveRenderBufferSize(layout.widthPx, layout.heightPx);
    const nextDpr = resolveProductionPixelRatio(
      window.devicePixelRatio || 1,
      this.isSoftwareGl,
      buf.width,
    );

    const expectedBackingW = Math.max(1, Math.round(buf.width * nextDpr));
    const expectedBackingH = Math.max(1, Math.round(buf.height * nextDpr));

    if (
      buf.width !== this.stageWidth ||
      buf.height !== this.stageHeight ||
      nextDpr !== this.pixelRatio ||
      canvas.width !== expectedBackingW ||
      canvas.height !== expectedBackingH
    ) {
      this.stageWidth = buf.width;
      this.stageHeight = buf.height;
      this.pixelRatio = nextDpr;
      this.renderer.setPixelRatio(this.pixelRatio);
      this.renderer.setSize(this.stageWidth, this.stageHeight, false);
      this.counterPassDirty = true;
      if (this.status === 'ready' && this.visibleInViewport && !this.paused) {
        this.requestRender();
      }
    }
  }

  public setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (!paused && this.status === 'ready' && this.visibleInViewport) {
      this.requestRender();
    }
  }

  public requestRender(): void {
    if (
      this.status === 'disposed' ||
      this.status === 'fallback_2d' ||
      this.paused ||
      this.contextLost ||
      !this.visibleInViewport ||
      this.renderScheduled
    ) {
      return;
    }
    this.renderScheduled = true;
    this.rafId = requestAnimationFrame(() => {
      this.renderScheduled = false;
      this.renderNow();
    });
  }

  public renderNow(): void {
    if (
      this.status === 'disposed' ||
      this.status === 'fallback_2d' ||
      this.contextLost
    ) {
      return;
    }
    if (this.status === 'ready' && (!this.visibleInViewport || this.paused)) {
      return;
    }

    const sunShaftsWereVisible = this.lighting.sunShaftsGroup.visible;

    // PASS 1 (on-demand): Render ONLY the 3D foreground service counter on alpha 0
    // so Phaser displays it at depth = 30 (occluding customers at depth = 20 while
    // keeping POS register, tip jar, spice caddy, served plates & UI cleanly above).
    if (this.counterPassDirty) {
      this.counterPassDirty = false;
      this.scene.background = null;
      this.architecture.wallBackingGroup.visible = false;
      this.architecture.floorGroup.visible = false;
      this.architecture.timberStructureGroup.visible = false;
      this.architecture.glassAndExteriorGroup.visible = false;
      this.props.root.visible = false;
      this.lighting.sunShaftsGroup.visible = false;
      this.architecture.counterGroup.visible = true;

      this.renderer.setClearColor(0x000000, 0);
      this.renderer.clear();
      this.renderer.render(this.scene, this.camera);
      if (this.isSoftwareGl) {
        this.renderer.getContext().finish();
      }
      this.counterPassCount++;
      this.onCounterOverlayUpdated(this.renderer.domElement);
    }

    // PASS 2: Render the full 3D dining room behind customers (with counterGroup hidden
    // because Phaser draws Pass 1's counter cleanly at depth = 30!).
    this.scene.background = this.roomBgColor;
    this.architecture.wallBackingGroup.visible = true;
    this.architecture.floorGroup.visible = true;
    this.architecture.timberStructureGroup.visible = true;
    this.architecture.glassAndExteriorGroup.visible = true;
    this.props.root.visible = true;
    this.lighting.sunShaftsGroup.visible = sunShaftsWereVisible;
    this.architecture.counterGroup.visible = false;

    this.renderer.setClearColor(0x21150f, 1);
    this.renderer.render(this.scene, this.camera);
    if (this.isSoftwareGl) {
      this.renderer.getContext().finish();
    }
    this.renderCount++;
  }

  public getMetrics(): Production3DMetrics {
    const info = this.renderer.info;
    const vramMB = Number(
      (
        this.materialRegistry.getEstimatedTextureMemoryMB() +
        this.assetPool.getEstimatedTextureMemoryMB() +
        3.2
      ).toFixed(1),
    );
    return {
      status: this.status,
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
      pixelRatio: this.pixelRatio,
      renderCount: this.renderCount,
      counterPassCount: this.counterPassCount,
      paused: this.paused,
      visibleInViewport: this.visibleInViewport,
      ready: this.status === 'ready',
      wallMaterialId: this.snapshot?.wallMaterialId ?? '',
      floorMaterialId: this.snapshot?.floorMaterialId ?? '',
      counterMaterialId: this.snapshot?.counterMaterialId ?? '',
      woodThemeId: this.snapshot?.woodThemeId ?? '',
      timeOfDay: this.snapshot?.timeOfDay ?? 'midday',
    };
  }

  public dispose(): void {
    if (this.status === 'disposed') return;
    this.status = transitionRendererStatus(this.status, 'dispose');
    this.syncEpoch++;

    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.renderScheduled = false;

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.boundContextLost);
    canvas.removeEventListener('webglcontextrestored', this.boundContextRestored);
    document.removeEventListener('visibilitychange', this.boundVisibilityChange);

    this.lighting.dispose();
    this.props.dispose();
    this.architecture.dispose();
    this.materialRegistry.dispose();
    this.proceduralTextures.dispose();
    this.assetPool.dispose();
    this.renderer.dispose();
    this.layerEl.remove();

    if (window.__GOOD_FUCHKA_3D__) {
      delete window.__GOOD_FUCHKA_3D__;
    }
  }
}
