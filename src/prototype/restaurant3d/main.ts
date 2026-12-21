import {
  Restaurant3DPrototype,
  type PrototypeLayersState,
  type PrototypeRenderMetrics,
  type PrototypeSceneState,
} from './Restaurant3DPrototype';
import { WOOD_ARCHITECTURE_THEMES } from './materialCatalog';
import {
  COUNTER_FINISH_OPTIONS,
  CURTAIN_OPTIONS,
  FLOOR_FINISH_OPTIONS,
  WALL_FINISH_OPTIONS,
  type FinishOption,
  type PrototypeDecorPreset,
  type PrototypeTimeOfDay,
} from './roomModel';

type CompareMode = 'three' | 'existing' | 'split';

interface PrototypeDebugHandle {
  isReady(): boolean;
  getMetrics(): PrototypeRenderMetrics;
  getState(): PrototypeSceneState;
  setState(
    patch: Partial<PrototypeSceneState> & {
      compareMode?: CompareMode;
      hudCollapsed?: boolean;
      materialSheetOpen?: boolean;
    },
  ): Promise<void>;
}

declare global {
  interface Window {
    __PROTOTYPE_3D__?: PrototypeDebugHandle;
  }
}

function mountPrototypeApp(): void {
  const stage = document.getElementById('proto-stage');
  const threeSlot = document.getElementById('three-slot');
  const existingSlot = document.getElementById('existing-slot');
  const existingFrame = document.getElementById('existing-iframe') as HTMLIFrameElement | null;
  const hud = document.getElementById('proto-hud');
  const hudToggleBtn = document.getElementById('btn-toggle-hud');
  const hudBody = document.getElementById('proto-hud-body');
  const metricsEl = document.getElementById('proto-metrics');
  const matModal = document.getElementById('material-sheet-modal');
  const matOpenBtn = document.getElementById('btn-open-materials');
  const matCloseBtn = document.getElementById('btn-close-materials');

  if (!stage || !threeSlot || !existingSlot || !hud || !hudToggleBtn || !hudBody) {
    throw new Error('Missing prototype DOM mount elements.');
  }

  let hudCollapsed = false;
  let existingLoaded = false;

  const updateMetricsDisplay = (m: PrototypeRenderMetrics) => {
    document.body.setAttribute('data-proto-ready', String(m.ready));
    document.body.setAttribute('data-draw-calls', String(m.drawCalls));
    document.body.setAttribute('data-triangles', String(m.triangles));
    document.body.setAttribute('data-textures', String(m.textures));
    document.body.setAttribute('data-vram-mb', String(m.estimatedVramMB));
    document.body.setAttribute('data-render-count', String(m.renderCount));
    document.body.setAttribute('data-software-gl', String(m.isSoftwareGl));
    if (metricsEl) {
      metricsEl.textContent = `${m.drawCalls} calls · ${m.triangles.toLocaleString()} tris · ${m.textures} tex (~${m.estimatedVramMB} MB) · ${m.stageWidth}×${m.stageHeight}`;
    }
  };

  const proto = new Restaurant3DPrototype(threeSlot, updateMetricsDisplay);

  const syncStageSafeArea = () => {
    const hudHeight = hudCollapsed ? 0 : Math.ceil(hud.getBoundingClientRect().height);
    stage.style.setProperty('--hud-h', `${hudHeight}px`);
    proto.setReservedBottomPx(0);
    proto.resize();
  };

  const setHudCollapsed = (collapsed: boolean) => {
    hudCollapsed = collapsed;
    hud.classList.toggle('is-collapsed', collapsed);
    hudToggleBtn.textContent = collapsed ? 'Controls ▲' : 'Hide ▲';
    hudToggleBtn.setAttribute('aria-expanded', String(!collapsed));
    document.body.setAttribute('data-hud-collapsed', String(collapsed));
    syncStageSafeArea();
  };

  const setMaterialSheetOpen = (open: boolean) => {
    if (!matModal) return;
    matModal.classList.toggle('is-open', open);
    matModal.setAttribute('aria-hidden', String(!open));
    matOpenBtn?.classList.toggle('is-active', open);
  };

  matOpenBtn?.addEventListener('click', () => {
    const isOpen = matModal?.classList.contains('is-open') ?? false;
    setMaterialSheetOpen(!isOpen);
  });
  matCloseBtn?.addEventListener('click', () => setMaterialSheetOpen(false));
  matModal?.addEventListener('click', (e) => {
    if (e.target === matModal) setMaterialSheetOpen(false);
  });

  window.addEventListener('resize', () => syncStageSafeArea());

  const setCompareMode = (mode: CompareMode) => {
    stage.setAttribute('data-compare-mode', mode);
    if ((mode === 'existing' || mode === 'split') && existingFrame && !existingLoaded) {
      existingFrame.src = '/index.html';
      existingLoaded = true;
    }
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-compare]')) {
      btn.classList.toggle('is-active', btn.dataset.compare === mode);
    }
    requestAnimationFrame(() => proto.resize());
  };

  hudToggleBtn.addEventListener('click', () => setHudCollapsed(!hudCollapsed));

  window.addEventListener('keydown', (e) => {
    if (e.key === 'h' || e.key === 'H') {
      setHudCollapsed(!hudCollapsed);
    } else if (e.key === 'Escape') {
      setMaterialSheetOpen(false);
    }
  });

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-compare]')) {
    btn.addEventListener('click', () => {
      const m = btn.dataset.compare as CompareMode | undefined;
      if (m) setCompareMode(m);
    });
  }

  const populateSwatches = (
    containerId: string,
    options: readonly { readonly id: string; readonly label: string; readonly swatchHex: string }[],
    initialId: string,
    onSelect: (id: string) => Promise<void> | void,
  ) => {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '';
    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn' + (opt.id === initialId ? ' is-active' : '');
      btn.dataset.value = opt.id;
      btn.title = opt.label;
      btn.innerHTML = `<span class="swatch-dot" style="background:${opt.swatchHex}"></span><span>${opt.label}</span>`;
      btn.addEventListener('click', async () => {
        for (const sib of container.querySelectorAll<HTMLButtonElement>('.swatch-btn')) {
          sib.classList.toggle('is-active', sib === btn);
        }
        await onSelect(opt.id);
      });
      container.appendChild(btn);
    }
  };

  const initial = proto.getState();
  populateSwatches(
    'wall-swatches',
    WALL_FINISH_OPTIONS as readonly FinishOption[],
    initial.wallFinishId,
    (id) => proto.setWallFinish(id),
  );
  populateSwatches(
    'wood-swatches',
    WOOD_ARCHITECTURE_THEMES,
    initial.woodThemeId,
    (id) => proto.setWoodTheme(id),
  );
  populateSwatches(
    'floor-swatches',
    FLOOR_FINISH_OPTIONS as readonly FinishOption[],
    initial.floorFinishId,
    (id) => proto.setFloorFinish(id),
  );
  populateSwatches(
    'counter-swatches',
    COUNTER_FINISH_OPTIONS as readonly FinishOption[],
    initial.counterFinishId,
    (id) => proto.setCounterFinish(id),
  );

  // Window curtains selector
  const curtainContainer = document.getElementById('curtain-options');
  if (curtainContainer) {
    for (const opt of CURTAIN_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn' + (opt.id === initial.curtainId ? ' is-active' : '');
      btn.dataset.value = opt.id;
      btn.textContent = opt.label;
      btn.addEventListener('click', async () => {
        for (const sib of curtainContainer.querySelectorAll<HTMLButtonElement>('.chip-btn')) {
          sib.classList.toggle('is-active', sib === btn);
        }
        await proto.setCurtains(opt.id);
      });
      curtainContainer.appendChild(btn);
    }
  }

  // Time of day selector
  const todOptions: readonly { id: PrototypeTimeOfDay; label: string }[] = [
    { id: 'midday', label: 'Midday' },
    { id: 'golden_hour', label: 'Golden Hour' },
    { id: 'blue_hour', label: 'Blue Hour' },
    { id: 'night', label: 'Night' },
  ];
  const todContainer = document.getElementById('tod-options');
  if (todContainer) {
    for (const opt of todOptions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn' + (opt.id === initial.timeOfDay ? ' is-active' : '');
      btn.dataset.value = opt.id;
      btn.textContent = opt.label;
      btn.addEventListener('click', async () => {
        for (const sib of todContainer.querySelectorAll<HTMLButtonElement>('.chip-btn')) {
          sib.classList.toggle('is-active', sib === btn);
        }
        await proto.setTimeOfDay(opt.id);
      });
      todContainer.appendChild(btn);
    }
  }

  // Decor preset selector (Lived-In Bengali Café vs Minimal)
  const decorOptions: readonly { id: PrototypeDecorPreset; label: string }[] = [
    { id: 'lived_in', label: 'Lived-In Café' },
    { id: 'minimal', label: 'Minimal Shell' },
  ];
  const decorContainer = document.getElementById('decor-options');
  if (decorContainer) {
    for (const opt of decorOptions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn' + (opt.id === initial.decorPreset ? ' is-active' : '');
      btn.dataset.value = opt.id;
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        for (const sib of decorContainer.querySelectorAll<HTMLButtonElement>('.chip-btn')) {
          sib.classList.toggle('is-active', sib === btn);
        }
        proto.setDecorPreset(opt.id);
      });
      decorContainer.appendChild(btn);
    }
  }

  const bindToggle = (id: string, initialVal: boolean, onChange: (val: boolean) => void) => {
    const btn = document.getElementById(id) as HTMLButtonElement | null;
    if (!btn) return;
    let val = initialVal;
    const sync = () => {
      btn.classList.toggle('is-active', val);
      btn.setAttribute('aria-pressed', String(val));
    };
    sync();
    btn.addEventListener('click', () => {
      val = !val;
      sync();
      onChange(val);
    });
    return (next: boolean) => {
      val = next;
      sync();
      onChange(next);
    };
  };

  const setWireframeUi = bindToggle('toggle-wireframe', false, (v) => proto.setWireframe(v));
  const setLightingUi = bindToggle('toggle-lighting', true, (v) => proto.setLightingEnabled(v));
  const setShadowsUi = bindToggle('toggle-shadows', true, (v) => proto.setShadowsEnabled(v));

  const layerIds: readonly (keyof PrototypeLayersState)[] = [
    'walls',
    'structure',
    'floor',
    'counter',
    'glass',
    'furniture',
  ];
  const layerSetters = new Map<keyof PrototypeLayersState, (v: boolean) => void>();
  for (const layer of layerIds) {
    const setter = bindToggle(`layer-${layer}`, true, (v) => proto.setLayerVisible(layer, v));
    if (setter) layerSetters.set(layer, setter);
  }

  const syncGroupActive = (containerId: string, activeValue: string) => {
    const el = document.getElementById(containerId);
    if (!el) return;
    for (const btn of el.querySelectorAll<HTMLButtonElement>('button')) {
      btn.classList.toggle('is-active', btn.dataset.value === activeValue);
    }
  };

  window.__PROTOTYPE_3D__ = {
    isReady: () => proto.getMetrics().ready,
    getMetrics: () => proto.getMetrics(),
    getState: () => proto.getState(),
    async setState(patch) {
      if (patch.compareMode) setCompareMode(patch.compareMode);
      if (patch.hudCollapsed !== undefined) setHudCollapsed(patch.hudCollapsed);
      if (patch.materialSheetOpen !== undefined) setMaterialSheetOpen(patch.materialSheetOpen);
      if (patch.wallFinishId) {
        syncGroupActive('wall-swatches', patch.wallFinishId);
        await proto.setWallFinish(patch.wallFinishId);
      }
      if (patch.woodThemeId) {
        syncGroupActive('wood-swatches', patch.woodThemeId);
        await proto.setWoodTheme(patch.woodThemeId);
      }
      if (patch.floorFinishId) {
        syncGroupActive('floor-swatches', patch.floorFinishId);
        await proto.setFloorFinish(patch.floorFinishId);
      }
      if (patch.counterFinishId) {
        syncGroupActive('counter-swatches', patch.counterFinishId);
        await proto.setCounterFinish(patch.counterFinishId);
      }
      if (patch.curtainId) {
        syncGroupActive('curtain-options', patch.curtainId);
        await proto.setCurtains(patch.curtainId);
      }
      if (patch.decorPreset) {
        syncGroupActive('decor-options', patch.decorPreset);
        proto.setDecorPreset(patch.decorPreset);
      }
      if (patch.timeOfDay) {
        syncGroupActive('tod-options', patch.timeOfDay);
        await proto.setTimeOfDay(patch.timeOfDay);
      }
      if (patch.wireframe !== undefined) setWireframeUi?.(patch.wireframe);
      if (patch.lightingEnabled !== undefined) setLightingUi?.(patch.lightingEnabled);
      if (patch.shadowsEnabled !== undefined) setShadowsUi?.(patch.shadowsEnabled);
      if (patch.layers) {
        for (const [k, v] of Object.entries(patch.layers) as [
          keyof PrototypeLayersState,
          boolean,
        ][]) {
          layerSetters.get(k)?.(v);
        }
      }
      proto.renderNow();
    },
  };

  setHudCollapsed(false);
  requestAnimationFrame(() => syncStageSafeArea());
  void proto.init().then(() => {
    const splash = document.getElementById('proto-loading');
    if (splash) splash.remove();
    syncStageSafeArea();
  });

  window.addEventListener('beforeunload', () => proto.dispose());
}

mountPrototypeApp();
