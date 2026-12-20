import {
  CANONICAL_FACE_BY_ID,
  CANONICAL_FACE_CUSTOMERS,
} from './faceCatalogue';
import type { CustomerDefinition } from './customerTypes';

/**
 * Single authoritative neighbourhood catalogue: strictly the 180 user-authored
 * canonical identities (`FACE_001`–`FACE_180`).
 */
export const CANONICAL_CUSTOMERS: readonly CustomerDefinition[] =
  CANONICAL_FACE_CUSTOMERS;

export const UNIFIED_NEIGHBOURHOOD_CATALOGUE: readonly CustomerDefinition[] =
  CANONICAL_FACE_CUSTOMERS;

export const ILLUSTRATED_FACE_CUSTOMERS: readonly CustomerDefinition[] =
  CANONICAL_FACE_CUSTOMERS;

export function isKnownCustomerId(customerId: string): boolean {
  return CANONICAL_FACE_BY_ID.has(customerId);
}

export function isCanonicalCustomerId(customerId: string): boolean {
  return CANONICAL_FACE_BY_ID.has(customerId);
}

/**
 * Read-only lookup that returns null for retired legacy IDs (`clara`, `sig_*`, `res_*`)
 * so archived reviews and legacy history never silently cross-assign to another person.
 */
export function resolveCustomerOrNull(
  customerId: string,
): CustomerDefinition | null {
  return CANONICAL_FACE_BY_ID.get(customerId) ?? null;
}

/**
 * Authoritative live resolver supporting strictly `FACE_001`–`FACE_180`.
 * Fails fast on any unknown or retired ID so non-canonical characters can never spawn.
 */
export function resolveCustomerById(customerId: string): CustomerDefinition {
  const canonical = CANONICAL_FACE_BY_ID.get(customerId);
  if (canonical) {
    return canonical;
  }
  throw new Error(
    `[CustomerRegistry] Refusing to resolve non-canonical customer ID "${customerId}". Only FACE_001–FACE_180 are active.`,
  );
}
