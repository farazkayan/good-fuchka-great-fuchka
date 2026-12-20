import {
  CANONICAL_FACE_BY_ID,
  CANONICAL_FACE_CUSTOMERS,
} from './faceCatalogue';
import type { CustomerDefinition } from './customerTypes';

/**
 * Authoritative 180-character canonical neighbourhood roster (FACE_001–FACE_180).
 * Replaces the retired 12-character placeholder cast and procedural resident pools.
 */
export const CUSTOMER_ROSTER: readonly CustomerDefinition[] =
  CANONICAL_FACE_CUSTOMERS;

/**
 * Resolves a canonical customer definition by exact FACE ID (FACE_001–FACE_180).
 * Returns undefined for retired legacy IDs (`clara`, `sig_*`, `res_*`) so read-only
 * history UIs can render archived entries without cross-assigning another character.
 */
export function getCustomerOrNull(
  customerId: string,
): CustomerDefinition | undefined {
  return CANONICAL_FACE_BY_ID.get(customerId);
}

/**
 * Authoritative lookup for live gameplay systems.
 * Enforces strict canonical identity integrity: fails fast if a non-canonical ID
 * attempts to enter live spawning or rendering.
 */
export function getCustomerById(customerId: string): CustomerDefinition {
  const canonical = CANONICAL_FACE_BY_ID.get(customerId);
  if (canonical) {
    return canonical;
  }
  throw new Error(
    `[CanonicalRoster] Non-canonical or retired customer ID "${customerId}" cannot enter live gameplay. Only FACE_001–FACE_180 are permitted.`,
  );
}
