import { isClosingTime } from '../day/dayClock';
import { getSeasonForDay, type GameSeason } from '../day/seasonCalendar';
import { getActiveShopModifiers } from '../state/restaurantState';
import type { RestaurantState } from '../types';
import { selectNextCustomerDefinition } from './customerSpawner';
import type { CustomerDefinition } from './customerTypes';

export interface PredictedNextCustomer {
  readonly customer: CustomerDefinition;
  readonly faceId: string;
  readonly season: GameSeason;
  readonly nextOrderId: number;
  readonly dayNumber: number;
}

/**
 * Pure, read-only deterministic prediction of the exact next customer who will
 * arrive when `SPAWN_NEXT_CUSTOMER` runs after the current customer leaves.
 *
 * Guarantees:
 * - Zero state mutation: never spawns a customer, never consumes an order,
 *   never starts a patience timer, never modifies `visitRecords` or save data.
 * - Returns `null` when no next customer will arrive (shift not open or
 *   closing time already reached).
 * - Matches `SPAWN_NEXT_CUSTOMER` 100% identically whether the current
 *   customer is served or abandons at 0% patience, because the active customer
 *   is already excluded via `todayCustomerIds` in both paths.
 */
export function predictNextCustomerForState(
  state: RestaurantState,
): PredictedNextCustomer | null {
  if (state.dayPhase !== 'open') {
    return null;
  }

  const modifiers = getActiveShopModifiers(state);
  if (
    state.isClosingTimeReached ||
    isClosingTime(state.clockMinutes, modifiers.extraShiftMinutes)
  ) {
    return null;
  }

  const currentTodayIds = Array.from(
    new Set([
      ...(state.todayCustomerIds ?? []),
      state.activeOrder.customerId,
    ]),
  );

  const nextOrderId = state.activeOrder.id + 1;
  const nextCustomer = selectNextCustomerDefinition({
    orderId: nextOrderId,
    dayNumber: state.dayNumber,
    recentCustomerIds: state.recentCustomerIds,
    todayCustomerIds: currentTodayIds,
    visitRecords: state.customerRecords,
    neighbourhoodState: state.neighbourhoodState,
    foodieSpawnBonus: modifiers.foodieSpawnBonus,
  });

  return {
    customer: nextCustomer,
    faceId: nextCustomer.faceId,
    season: getSeasonForDay(state.dayNumber),
    nextOrderId,
    dayNumber: state.dayNumber,
  };
}
