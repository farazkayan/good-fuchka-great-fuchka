import type { PatienceTier } from './patienceConfig';

export interface CustomerPatienceState {
  /** Authoritative remaining patience percentage (0..100 float). */
  readonly current: number;
  /** Integer display percentage (0..100) kept strictly synchronized with `current`. */
  readonly displayPercent: number;
  /** Behavioral threshold band derived from `displayPercent`. */
  readonly tier: PatienceTier;
  /** Total patience budget in seconds for this specific customer + order complexity. */
  readonly totalBudgetSeconds: number;
  /** Effective decay rate in percentage points per real second. */
  readonly decayPerSecond: number;
  /** Guard ensuring "What?" clarification deducts patience at most once per order. */
  readonly clarificationPenaltyApplied: boolean;
  /** Guard ensuring 0% abandonment triggers at most once per customer. */
  readonly abandoned: boolean;
  /** True while the active customer's wait timer is frozen (pause, reaction, opening, closing). */
  readonly frozen: boolean;
}
