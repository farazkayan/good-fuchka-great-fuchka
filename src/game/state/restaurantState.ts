import type {
  CustomerOrder,
  RestaurantAction,
  RestaurantState,
  RestaurantViewMode,
} from '../types';
import { GAME_WIDTH } from '../constants';

export const DEFAULT_CUSTOMER_ORDER: CustomerOrder = {
  id: 1,
  customerName: 'Tariq',
  summary: '1× Classic Crispy Fuchka · Extra Spicy Tamarind Tok',
  requestDialogue:
    'Assalamu Alaikum! One plate of crispy fuchka with extra spicy tamarind tok, please.',
  waitingDialogue:
    'Take your time, bhai! The tamarind tok already smells wonderful.',
};

export function createInitialRestaurantState(
  order: CustomerOrder = DEFAULT_CUSTOMER_ORDER,
): RestaurantState {
  return {
    activeView: 'counter',
    targetView: 'counter',
    orderStatus: 'pending',
    isTransitioning: false,
    activeOrder: order,
  };
}

export function getCameraScrollXForView(view: RestaurantViewMode): number {
  return view === 'counter' ? 0 : GAME_WIDTH;
}

export function canAcceptOrder(state: RestaurantState): boolean {
  return (
    !state.isTransitioning &&
    state.activeView === 'counter' &&
    state.orderStatus === 'pending'
  );
}

export function canOpenPrep(state: RestaurantState): boolean {
  return (
    !state.isTransitioning &&
    state.activeView === 'counter' &&
    state.orderStatus === 'accepted'
  );
}

export function canReturnToCounter(state: RestaurantState): boolean {
  return !state.isTransitioning && state.activeView === 'prep';
}

export function transitionRestaurantState(
  state: RestaurantState,
  action: RestaurantAction,
): RestaurantState {
  switch (action.type) {
    case 'ACCEPT_ORDER': {
      if (!canAcceptOrder(state)) {
        return state;
      }
      return {
        ...state,
        orderStatus: 'accepted',
        targetView: 'prep',
        isTransitioning: true,
      };
    }

    case 'OPEN_PREP': {
      if (!canOpenPrep(state)) {
        return state;
      }
      return {
        ...state,
        targetView: 'prep',
        isTransitioning: true,
      };
    }

    case 'RETURN_TO_COUNTER': {
      if (!canReturnToCounter(state)) {
        return state;
      }
      return {
        ...state,
        targetView: 'counter',
        isTransitioning: true,
      };
    }

    case 'COMPLETE_TRANSITION': {
      if (!state.isTransitioning) {
        return state;
      }
      return {
        ...state,
        activeView: state.targetView,
        isTransitioning: false,
      };
    }
  }
}
