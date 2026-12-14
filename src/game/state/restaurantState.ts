import type {
  CustomerOrder,
  RestaurantAction,
  RestaurantState,
  RestaurantViewMode,
} from '../types';
import { GAME_WIDTH } from '../constants';

export const DEFAULT_CUSTOMER_ORDER: CustomerOrder = {
  id: 1,
  customerName: 'Clara',
  summary: '1× Classic Crispy Fuchka · Extra Tamarind Tok',
  requestDialogue:
    "Hi! I've been craving your fuchka all week—can I get a classic plate with extra tangy tamarind tok?",
  clarificationDialogue:
    'Six crispy shells stuffed with spiced potato & chickpeas, fresh cilantro, and plenty of that sour-spicy tamarind tok!',
  waitingDialogue:
    'Awesome, thank you so much! Take your time—it always smells amazing in here.',
};

export function createInitialRestaurantState(
  order: CustomerOrder = DEFAULT_CUSTOMER_ORDER,
): RestaurantState {
  return {
    activeView: 'counter',
    targetView: 'counter',
    orderStatus: 'pending',
    dialogueStage: 'initial',
    isTransitioning: false,
    dayNumber: 1,
    timeLabel: '12:00 PM',
    customerHappiness: 100,
    money: 25.0,
    activeOrder: order,
  };
}

export function getCameraScrollXForView(view: RestaurantViewMode): number {
  return view === 'counter' ? 0 : GAME_WIDTH;
}

export function canClarifyOrder(state: RestaurantState): boolean {
  return (
    !state.isTransitioning &&
    state.activeView === 'counter' &&
    state.orderStatus === 'pending' &&
    state.dialogueStage === 'initial'
  );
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
    case 'CLARIFY_ORDER': {
      if (!canClarifyOrder(state)) {
        return state;
      }
      return {
        ...state,
        dialogueStage: 'clarified',
      };
    }

    case 'ACCEPT_ORDER': {
      if (!canAcceptOrder(state)) {
        return state;
      }
      return {
        ...state,
        orderStatus: 'accepted',
        dialogueStage: 'accepted',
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
