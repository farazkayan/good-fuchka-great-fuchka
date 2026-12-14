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
}

export function shouldAutostartFromQuery(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}
