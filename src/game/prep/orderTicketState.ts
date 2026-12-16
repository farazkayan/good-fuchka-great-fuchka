import type { OrderTicketProgress } from './prepFeedbackLogic';

export interface CollapsibleOrderTicketState {
  readonly activeOrderId: number;
  readonly isExpanded: boolean;
}

export interface OrderTicketProgressSummary {
  readonly metCount: number;
  readonly totalCount: number;
  readonly hasMismatch: boolean;
  readonly allRequirementsMet: boolean;
  readonly badgeLabel: string;
}

/**
 * Creates the initial collapsible ticket state for a customer order.
 * Always starts collapsed so the golden-oak kitchen counter stays clean and spacious.
 */
export function createOrderTicketState(
  orderId: number,
): CollapsibleOrderTicketState {
  return {
    activeOrderId: orderId,
    isExpanded: false,
  };
}

/**
 * Synchronizes collapsible ticket state with the active customer order.
 * - When a new order arrives (different `orderId`), automatically resets to collapsed.
 * - When the same order remains active (e.g., pause/resume, opening Recipe Book/MyPad/Settings),
 *   preserves the player's current expanded/collapsed preference untouched.
 */
export function syncOrderTicketForOrder(
  state: CollapsibleOrderTicketState,
  orderId: number,
): CollapsibleOrderTicketState {
  if (state.activeOrderId !== orderId) {
    return {
      activeOrderId: orderId,
      isExpanded: false,
    };
  }
  return state;
}

export function toggleOrderTicketExpanded(
  state: CollapsibleOrderTicketState,
): CollapsibleOrderTicketState {
  return {
    ...state,
    isExpanded: !state.isExpanded,
  };
}

export function setOrderTicketExpanded(
  state: CollapsibleOrderTicketState,
  isExpanded: boolean,
): CollapsibleOrderTicketState {
  if (state.isExpanded === isExpanded) {
    return state;
  }
  return {
    ...state,
    isExpanded,
  };
}

/**
 * Summarizes live per-row progress into a compact badge for the collapsed order indicator.
 */
export function summarizeOrderTicketProgress(
  progress: OrderTicketProgress,
): OrderTicketProgressSummary {
  const totalCount = progress.rowStatuses.length;
  let metCount = 0;
  let hasMismatch = false;

  for (const status of progress.rowStatuses) {
    if (status === 'met') {
      metCount += 1;
    } else if (status === 'mismatch') {
      hasMismatch = true;
    }
  }

  let badgeLabel: string;
  if (progress.allRequirementsMet) {
    badgeLabel = 'READY ✓';
  } else if (hasMismatch) {
    badgeLabel = `! ${metCount}/${totalCount}`;
  } else {
    badgeLabel = `${metCount}/${totalCount}`;
  }

  return {
    metCount,
    totalCount,
    hasMismatch,
    allRequirementsMet: progress.allRequirementsMet,
    badgeLabel,
  };
}
