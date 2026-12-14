import type {
  AppDomScene,
  AppDomState,
  OrderStatus,
  RestaurantViewMode,
} from '../types';

export interface DomStatePatch {
  state?: AppDomState;
  scene?: AppDomScene;
  view?: RestaurantViewMode;
  orderState?: OrderStatus;
  transitioning?: boolean;
  loadProgress?: number;
  loadError?: boolean;
}

export function syncDomGameState(patch: DomStatePatch): void {
  if (typeof document === 'undefined' || !document.body) {
    return;
  }

  const { dataset } = document.body;
  if (patch.state !== undefined) {
    dataset.state = patch.state;
  }
  if (patch.scene !== undefined) {
    dataset.scene = patch.scene;
  }
  if (patch.view !== undefined) {
    dataset.view = patch.view;
  }
  if (patch.orderState !== undefined) {
    dataset.orderState = patch.orderState;
  }
  if (patch.transitioning !== undefined) {
    dataset.transitioning = patch.transitioning ? 'true' : 'false';
  }
  if (patch.loadProgress !== undefined) {
    dataset.loadProgress = String(Math.round(Math.max(0, Math.min(1, patch.loadProgress)) * 100));
  }
  if (patch.loadError !== undefined) {
    dataset.loadError = patch.loadError ? 'true' : 'false';
  }
}

export function dismissBootSplash(): void {
  if (typeof document === 'undefined') {
    return;
  }
  const splash = document.getElementById('boot-splash');
  if (!splash || splash.classList.contains('is-hidden')) {
    return;
  }
  splash.classList.add('is-hidden');
  window.setTimeout(() => {
    splash.remove();
  }, 240);
}

export function shouldAutostartFromQuery(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}
