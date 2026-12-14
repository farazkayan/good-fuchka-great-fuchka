import type { CustomerOrder } from '../types';
import { CUSTOMER_ROSTER } from '../customers/customerRoster';
import { buildOrderForCustomer } from '../customers/customerSpawner';

/**
 * Deterministic order factory preserved for unit tests and initial Day 1 greeting.
 * Uses the full 12-character illustrated customer roster.
 */
export function createCustomerOrder(orderId: number): CustomerOrder {
  const safeId = Math.max(1, Math.floor(orderId));
  const character =
    CUSTOMER_ROSTER[(safeId - 1) % CUSTOMER_ROSTER.length] ??
    CUSTOMER_ROSTER[0]!;
  return buildOrderForCustomer(character, {
    orderId: safeId,
    random: () => 0,
  });
}

export const DEFAULT_CUSTOMER_ORDER: CustomerOrder = createCustomerOrder(1);

export function formatShopTimeForCompletedOrders(completedCount: number): string {
  const totalMinutes = 12 * 60 + completedCount * 15;
  const hours24 = Math.floor(totalMinutes / 60) % 24;
  const minutes = totalMinutes % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, '0')} ${period}`;
}
