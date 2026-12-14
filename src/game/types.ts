import { SCENE_KEYS } from './constants';

export type SceneKey = (typeof SCENE_KEYS)[keyof typeof SCENE_KEYS];

export type RestaurantViewMode = 'counter' | 'prep';

export type OrderStatus = 'pending' | 'accepted';

export type DialogueStage = 'initial' | 'clarified' | 'accepted';

export interface CustomerOrder {
  readonly id: number;
  readonly customerName: string;
  readonly summary: string;
  readonly requestDialogue: string;
  readonly clarificationDialogue: string;
  readonly waitingDialogue: string;
}

export interface RestaurantState {
  readonly activeView: RestaurantViewMode;
  readonly targetView: RestaurantViewMode;
  readonly orderStatus: OrderStatus;
  readonly dialogueStage: DialogueStage;
  readonly isTransitioning: boolean;
  readonly dayNumber: number;
  readonly timeLabel: string;
  readonly customerHappiness: number;
  readonly money: number;
  readonly activeOrder: CustomerOrder;
}

export type RestaurantAction =
  | { readonly type: 'CLARIFY_ORDER' }
  | { readonly type: 'ACCEPT_ORDER' }
  | { readonly type: 'OPEN_PREP' }
  | { readonly type: 'RETURN_TO_COUNTER' }
  | { readonly type: 'COMPLETE_TRANSITION' };

export type AppDomState = 'boot' | 'preload' | 'title' | 'playing';
export type AppDomScene = 'boot' | 'preload' | 'menu' | 'restaurant';
