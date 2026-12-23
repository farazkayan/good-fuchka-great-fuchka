import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../game/constants';
import {
  COUNTER_FINISH_CHOICES,
  FLOOR_FINISH_CHOICES,
  Restaurant25DScene,
  WALL_FINISH_CHOICES,
  type Prototype25DMetrics,
  type Prototype25DStateSnapshot,
} from './Restaurant25DScene';
import type { PrototypeAtmosphereMode } from './atmosphere25d';
import type { FloorObjectRuntimeState } from './floorModel25d';

export interface GoodFuchka25DHandle {
  readonly getMetrics: () => Prototype25DMetrics;
  readonly getState: () => Prototype25DStateSnapshot;
  readonly getFloorObjects: () => readonly FloorObjectRuntimeState[];
  readonly setAtmosphere: (mode: PrototypeAtmosphereMode) => Promise<void>;
  readonly setWallFinish: (id: string) => Promise<void>;
  readonly setFloorFinish: (id: string) => Promise<void>;
  readonly setCounterFinish: (id: string) => Promise<void>;
  readonly setDebugAnchors: (enabled: boolean) => void;
  readonly setDecorateMode: (enabled: boolean) => void;
  readonly selectObject: (id: string | null) => void;
  readonly setAnimatedActivity: (enabled: boolean) => void;
  readonly setDialogueVisible: (enabled: boolean) => void;
  readonly moveObject: (id: string, x: number, y: number) => boolean;
  readonly resetFurniture: () => void;
}

declare global {
  interface Window {
    __GOOD_FUCHKA_25D__?: GoodFuchka25DHandle;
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

function bootstrapPrototype25D(): void {
  const params = new URLSearchParams(window.location.search);
  const startClean = params.get('clean') === '1';
  const startCollapsed = params.get('collapsed') === '1';
  const startEvening = params.get('mode') === 'evening';
  const startDebug = params.get('debug') === '1';
  const startDecorate = params.get('decorate') === '1';
  const startReset = params.get('reset') === '1';
  const startAnimated = params.get('animated') === '1';
  const startDialogueHidden = params.get('dialogue') === '0';
  const forcedRenderer = params.get('renderer'); // 'canvas' | 'webgl' | null

  const loadingEl = document.getElementById('proto25d-loading');
  const hostEl = document.getElementById('phaser-25d-host');
  const panelEl = document.getElementById('proto25d-panel');
  const metricsEl = document.getElementById('proto25d-metrics');
  const wallControlsEl = document.getElementById('wall-controls');
  const floorControlsEl = document.getElementById('floor-controls');
  const counterControlsEl = document.getElementById('counter-controls');

  const btnDay = document.getElementById('btn-atmosphere-day') as HTMLButtonElement | null;
  const btnEvening = document.getElementById('btn-atmosphere-evening') as HTMLButtonElement | null;
  const btnDecorate = document.getElementById('btn-toggle-decorate') as HTMLButtonElement | null;
  const btnActivity = document.getElementById('btn-toggle-activity') as HTMLButtonElement | null;
  const btnDialogue = document.getElementById('btn-toggle-dialogue') as HTMLButtonElement | null;
  const btnDebug = document.getElementById('btn-toggle-debug') as HTMLButtonElement | null;
  const btnReset = document.getElementById('btn-reset-furniture') as HTMLButtonElement | null;
  const btnTogglePanel = document.getElementById('btn-toggle-panel') as HTMLButtonElement | null;

  if (!hostEl) return;

  let activeScene: Restaurant25DScene | null = null;
  let game: Phaser.Game | null = null;

  const syncPanelHeightVar = (): void => {
    if (!panelEl) return;
    const isCollapsedOrHidden =
      panelEl.classList.contains('is-collapsed') ||
      panelEl.classList.contains('is-hidden');
    const h = isCollapsedOrHidden ? 0 : Math.ceil(panelEl.getBoundingClientRect().height);
    document.documentElement.style.setProperty('--panel-h', `${h}px`);
    game?.scale.refresh();
  };

  if (panelEl) {
    if (startClean) {
      panelEl.classList.add('is-hidden');
    } else if (startCollapsed) {
      panelEl.classList.add('is-collapsed');
      if (btnTogglePanel) {
        btnTogglePanel.textContent = 'Controls ▼';
        btnTogglePanel.setAttribute('aria-expanded', 'false');
      }
    }
  }

  const updateControlHighlights = (snap: Prototype25DStateSnapshot): void => {
    document.body.dataset.proto25dReady = String(snap.ready);
    document.body.dataset.atmosphere = snap.atmosphere;
    document.body.dataset.debugAnchors = String(snap.debugAnchors);
    document.body.dataset.decorateMode = String(snap.decorateMode);

    btnDay?.classList.toggle('is-active', snap.atmosphere === 'daylight');
    btnEvening?.classList.toggle('is-active', snap.atmosphere === 'evening');

    if (btnDecorate) {
      btnDecorate.classList.toggle('is-active', snap.decorateMode);
      btnDecorate.setAttribute('aria-pressed', String(snap.decorateMode));
    }
    if (btnActivity) {
      btnActivity.classList.toggle('is-active', snap.animatedActivity);
      btnActivity.setAttribute('aria-pressed', String(snap.animatedActivity));
    }
    if (btnDialogue) {
      btnDialogue.classList.toggle('is-active', snap.dialogueVisible);
      btnDialogue.setAttribute('aria-pressed', String(snap.dialogueVisible));
    }
    if (btnDebug) {
      btnDebug.classList.toggle('is-active', snap.debugAnchors);
      btnDebug.setAttribute('aria-pressed', String(snap.debugAnchors));
    }

    wallControlsEl?.querySelectorAll<HTMLButtonElement>('button[data-id]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.id === snap.wallFinishId);
    });
    floorControlsEl?.querySelectorAll<HTMLButtonElement>('button[data-id]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.id === snap.floorFinishId);
    });
    counterControlsEl?.querySelectorAll<HTMLButtonElement>('button[data-id]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.id === snap.counterFinishId);
    });
  };

  const renderSwatchButtons = (
    container: HTMLElement | null,
    items: readonly { readonly id: string; readonly label: string; readonly swatch: string }[],
    onPick: (id: string) => void,
  ): void => {
    if (!container) return;
    container.innerHTML = '';
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.id = item.id;
      const dot = document.createElement('span');
      dot.className = 'swatch-dot';
      dot.style.backgroundColor = item.swatch;
      btn.appendChild(dot);
      btn.appendChild(document.createTextNode(item.label));
      btn.addEventListener('click', () => onPick(item.id));
      container.appendChild(btn);
    }
  };

  renderSwatchButtons(wallControlsEl, WALL_FINISH_CHOICES, (id) => {
    void activeScene?.setWallFinish(id);
  });
  renderSwatchButtons(floorControlsEl, FLOOR_FINISH_CHOICES, (id) => {
    void activeScene?.setFloorFinish(id);
  });
  renderSwatchButtons(counterControlsEl, COUNTER_FINISH_CHOICES, (id) => {
    void activeScene?.setCounterFinish(id);
  });

  btnDay?.addEventListener('click', () => void activeScene?.setAtmosphere('daylight'));
  btnEvening?.addEventListener('click', () => void activeScene?.setAtmosphere('evening'));
  btnDecorate?.addEventListener('click', () => {
    if (!activeScene) return;
    activeScene.setDecorateMode(!activeScene.getStateSnapshot().decorateMode);
  });
  btnActivity?.addEventListener('click', () => {
    if (!activeScene) return;
    activeScene.setAnimatedActivity(!activeScene.getStateSnapshot().animatedActivity);
  });
  btnDialogue?.addEventListener('click', () => {
    if (!activeScene) return;
    activeScene.setDialogueVisible(!activeScene.getStateSnapshot().dialogueVisible);
  });
  btnDebug?.addEventListener('click', () => {
    if (!activeScene) return;
    activeScene.setDebugAnchors(!activeScene.getStateSnapshot().debugAnchors);
  });
  btnReset?.addEventListener('click', () => {
    activeScene?.resetFurnitureLayout();
  });
  btnTogglePanel?.addEventListener('click', () => {
    if (!panelEl || !btnTogglePanel) return;
    const collapsed = panelEl.classList.toggle('is-collapsed');
    btnTogglePanel.textContent = collapsed ? 'Controls ▼' : 'Hide ▲';
    btnTogglePanel.setAttribute('aria-expanded', String(!collapsed));
    syncPanelHeightVar();
  });

  const scene = new Restaurant25DScene({
    ignorePersistedLayout: startReset,
    onReady: async (readyScene) => {
      activeScene = readyScene;

      if (startEvening) {
        await readyScene.setAtmosphere('evening');
      }
      if (startDecorate) {
        readyScene.setDecorateMode(true);
      }
      if (startDebug) {
        readyScene.setDebugAnchors(true);
      }
      if (startAnimated) {
        readyScene.setAnimatedActivity(true);
      }
      if (startDialogueHidden) {
        readyScene.setDialogueVisible(false);
      }

      updateControlHighlights(readyScene.getStateSnapshot());
      if (loadingEl) {
        loadingEl.style.display = 'none';
      }
      syncPanelHeightVar();

      window.__GOOD_FUCHKA_25D__ = {
        getMetrics: () => readyScene.getMetrics(),
        getState: () => readyScene.getStateSnapshot(),
        getFloorObjects: () => readyScene.getFloorObjectsSnapshot(),
        setAtmosphere: (mode) => readyScene.setAtmosphere(mode),
        setWallFinish: (id) => readyScene.setWallFinish(id),
        setFloorFinish: (id) => readyScene.setFloorFinish(id),
        setCounterFinish: (id) => readyScene.setCounterFinish(id),
        setDebugAnchors: (enabled) => readyScene.setDebugAnchors(enabled),
        setDecorateMode: (enabled) => readyScene.setDecorateMode(enabled),
        selectObject: (id) => readyScene.selectFloorObject(id),
        setAnimatedActivity: (enabled) => readyScene.setAnimatedActivity(enabled),
        setDialogueVisible: (enabled) => readyScene.setDialogueVisible(enabled),
        moveObject: (id, x, y) => readyScene.moveFloorObjectById(id, x, y),
        resetFurniture: () => readyScene.resetFurnitureLayout(),
      };
    },
    onStateChanged: (snap) => {
      updateControlHighlights(snap);
    },
  });

  // Match production Phaser backend policy (Canvas on SwiftShader, Auto/WebGL on GPU)
  // WITHOUT artificial 15fps capping so benchmarks measure true renderer throughput!
  const softwareGl = detectSoftwareWebGl();
  const rendererType =
    forcedRenderer === 'webgl'
      ? Phaser.WEBGL
      : forcedRenderer === 'canvas'
        ? Phaser.CANVAS
        : softwareGl
          ? Phaser.CANVAS
          : Phaser.AUTO;

  syncPanelHeightVar();

  game = new Phaser.Game({
    type: rendererType,
    parent: hostEl,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: '#21150f',
    antialias: true,
    roundPixels: false,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: GAME_WIDTH,
      height: GAME_HEIGHT,
    },
    input: {
      activePointers: 2,
    },
    scene: [scene],
  });

  window.addEventListener('resize', syncPanelHeightVar);

  // Lightweight 2Hz metrics ticker outside Phaser's update loop (zero DOM thrash at 60Hz)
  window.setInterval(() => {
    if (!activeScene || !metricsEl) return;
    const m = activeScene.getMetrics();
    metricsEl.textContent =
      `${m.rendererType} · ${m.recentFps.avgFps.toFixed(1)} FPS ` +
      `(med ${m.recentFps.medianFrameMs.toFixed(1)}ms / p95 ${m.recentFps.p95FrameMs.toFixed(1)}ms) · ` +
      `${m.activeGameObjects} objs · ${m.textureCount} tex (~${m.estimatedTextureMemoryMB} MB)`;
  }, 500);
}

bootstrapPrototype25D();
