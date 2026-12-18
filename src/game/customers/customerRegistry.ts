import { CUSTOMER_ROSTER } from './customerRoster';
import type { CustomerDefinition } from './customerTypes';
import {
  EXPANDED_SIGNATURE_BY_ID,
  EXPANDED_SIGNATURE_CUSTOMERS,
} from './signatureCustomers';
import {
  INITIAL_NEIGHBOURHOOD_RESIDENTS,
  INITIAL_RESIDENT_COUNT,
  getOrCreateResidentBySequence,
  parseResidentSequenceNumber,
  resolveProceduralResidentById,
} from './proceduralPopulation';

const ORIGINAL_CAST_BY_ID = new Map<string, CustomerDefinition>(
  CUSTOMER_ROSTER.map((c) => [c.id, c]),
);

/**
 * Complete handcrafted Signature Customer cast:
 * 12 original hand-illustrated regulars + 36 newly curated modular signature regulars = 48.
 */
export const ALL_SIGNATURE_CUSTOMERS: readonly CustomerDefinition[] = [
  ...CUSTOMER_ROSTER,
  ...EXPANDED_SIGNATURE_CUSTOMERS,
];

/**
 * Full initial persistent Maple Row population:
 * 48 Signature Customers + 500 Instantiated Persistent Neighbourhood Residents = 548 residents.
 * Beyond 548, new dynamic arrivals (res_0501+) expand the neighbourhood indefinitely.
 */
export const INITIAL_NEIGHBOURHOOD_POPULATION: readonly CustomerDefinition[] = [
  ...ALL_SIGNATURE_CUSTOMERS,
  ...INITIAL_NEIGHBOURHOOD_RESIDENTS,
];

export {
  EXPANDED_SIGNATURE_CUSTOMERS,
  INITIAL_NEIGHBOURHOOD_RESIDENTS,
  INITIAL_RESIDENT_COUNT,
  getOrCreateResidentBySequence,
  parseResidentSequenceNumber,
};

export function isKnownCustomerId(customerId: string): boolean {
  if (ORIGINAL_CAST_BY_ID.has(customerId)) return true;
  if (EXPANDED_SIGNATURE_BY_ID.has(customerId)) return true;
  return parseResidentSequenceNumber(customerId) !== null;
}

/**
 * Unified customer resolver supporting:
 * 1. Original 12 hand-illustrated cast (`clara`..`liam`)
 * 2. 36 curated modular signature regulars (`sig_*`)
 * 3. 500 persistent initial neighbourhood residents (`res_0001`..`res_0500`)
 * 4. Infinite deterministic dynamic neighbourhood arrivals (`res_0501+`)
 */
export function resolveCustomerById(customerId: string): CustomerDefinition {
  const original = ORIGINAL_CAST_BY_ID.get(customerId);
  if (original) return original;

  const signature = EXPANDED_SIGNATURE_BY_ID.get(customerId);
  if (signature) return signature;

  const resident = resolveProceduralResidentById(customerId);
  if (resident) return resident;

  return CUSTOMER_ROSTER[0]!;
}
