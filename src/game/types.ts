import { SCENE_KEYS } from './constants';

export type SceneKey = (typeof SCENE_KEYS)[keyof typeof SCENE_KEYS];

export type RestaurantViewMode = 'counter' | 'prep';

export type OrderStatus = 'pending' | 'accepted';

export interface CustomerOrder {
  readonly id: number;
  readonly customerName: string;
  readonly summary: string;
  readonly requestDialogue: string;
  readonly waitingDialogue: string;
}

export interface RestaurantState {
  readonly activeView: RestaurantViewMode;
  readonly targetView: RestaurantViewMode;
  readonly orderStatus: OrderStatus;
  readonly isTransitioning: boolean;
  readonly activeOrder: CustomerOrder;
}

export type RestaurantAction =
  | { readonly type: 'ACCEPT_ORDER' }
  | { readonly type: 'OPEN_PREP' }
  | { readonly type: 'RETURN_TO_COUNTER' }
  | { readonly type: 'COMPLETE_TRANSITION' };

export type AppDomState = 'boot' | 'preload' | 'title' | 'playing';
export type AppDomScene = 'boot' | 'preload' | 'menu' | 'restaurant';
