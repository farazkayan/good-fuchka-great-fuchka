import type { CustomerVisitRecord } from '../customers/customerTypes';
import type { DailyStats } from '../day/dailyStats';
import { formatTaka, roundCurrency } from '../day/economy';
import type { PatienceTier } from '../patience/patienceConfig';
import type { OrderEvaluationResult } from '../prep/recipeEvaluator';
import type { ShopProgressState } from '../shop/shopTypes';
import type { CustomerOrder } from '../types';
import {
  ACHIEVEMENT_CATALOG,
  ACHIEVEMENT_CATALOG_BY_ID,
  readAchievementMetric,
  type AchievementEvaluationContext,
} from './achievements';
import {
  evaluateDailyGoalsProgress,
  generateDailyGoalsForDay,
} from './dailyGoals';
import type {
  CustomerReviewRecord,
  MyPadAppId,
  MyPadNotificationCounts,
  MyPadProgressState,
} from './mypadTypes';
import { createCustomerReviewRecord } from './reviews';

export function createInitialMyPadProgress(
  dayNumber = 1,
  initialOrdersCompleted = 0,
): MyPadProgressState {
  const safeDay = Math.max(1, Math.floor(dayNumber));
  return {
    goalsDayNumber: safeDay,
    dailyGoals: generateDailyGoalsForDay(safeDay),
    lifetimeStats: {
      daysCompleted: Math.max(0, safeDay - 1),
      totalOrdersCompleted: Math.max(0, Math.floor(initialOrdersCompleted)),
      totalPerfectOrders: 0,
      totalTipsEarned: 0,
      totalRevenueEarned: 0,
      totalDoiFuchkaServed: 0,
      totalDoiFuchkaPerfect: 0,
      totalReturningOrdersServed: 0,
    },
    completedAchievementDays: {},
    claimedAchievementIds: [],
    reviews: [],
    seenReviewCount: 0,
    seenCustomerIds: [],
  };
}

export function ensureDailyGoalsForDay(
  mypad: MyPadProgressState,
  dayNumber: number,
): MyPadProgressState {
  const safeDay = Math.max(1, Math.floor(dayNumber));
  if (mypad.goalsDayNumber === safeDay && mypad.dailyGoals.length > 0) {
    return mypad;
  }
  return {
    ...mypad,
    goalsDayNumber: safeDay,
    dailyGoals: generateDailyGoalsForDay(safeDay),
  };
}

export function evaluateAchievementCompletions(
  mypad: MyPadProgressState,
  ctx: AchievementEvaluationContext,
  dayNumber: number,
): MyPadProgressState {
  let changed = false;
  const nextCompleted = { ...mypad.completedAchievementDays };

  for (const def of ACHIEVEMENT_CATALOG) {
    if (nextCompleted[def.id] !== undefined) {
      continue;
    }
    const current = readAchievementMetric(def.metric, ctx);
    if (current >= def.target) {
      nextCompleted[def.id] = dayNumber;
      changed = true;
    }
  }

  return changed
    ? { ...mypad, completedAchievementDays: nextCompleted }
    : mypad;
}

export function recordCompletedOrderInMyPad(params: {
  readonly mypad: MyPadProgressState;
  readonly dayNumber: number;
  readonly order: CustomerOrder;
  readonly evaluation: OrderEvaluationResult;
  readonly patienceTier: PatienceTier;
  readonly dailyStats: DailyStats;
  readonly customerRecords: Readonly<Record<string, CustomerVisitRecord>>;
  /** Optional customer visit record BEFORE this visit completed, for strictly honest review history. */
  readonly priorVisitRecord?: CustomerVisitRecord;
  readonly shopProgress: ShopProgressState;
}): MyPadProgressState {
  const {
    dayNumber,
    order,
    evaluation,
    patienceTier,
    dailyStats,
    customerRecords,
    priorVisitRecord,
    shopProgress,
  } = params;

  const base = ensureDailyGoalsForDay(params.mypad, dayNumber);
  const review = createCustomerReviewRecord({
    dayNumber,
    order,
    evaluation,
    patienceTier,
    priorVisitRecord,
  });

  // Deduplicate by stable review id so save/restore never duplicates a review
  const hasExisting = base.reviews.some((r) => r.id === review.id);
  const nextReviews = hasExisting
    ? base.reviews
    : [...base.reviews, review].slice(-60);

  const isDoiOrder = order.spec.dish === 'doi_fuchka';
  const nextLifetime = hasExisting
    ? base.lifetimeStats
    : {
        ...base.lifetimeStats,
        totalOrdersCompleted: base.lifetimeStats.totalOrdersCompleted + 1,
        totalPerfectOrders:
          base.lifetimeStats.totalPerfectOrders +
          (evaluation.tier === 'perfect' ? 1 : 0),
        totalTipsEarned: roundCurrency(
          base.lifetimeStats.totalTipsEarned + evaluation.tipAmount,
        ),
        totalRevenueEarned: roundCurrency(
          base.lifetimeStats.totalRevenueEarned + evaluation.salesAmount,
        ),
        totalDoiFuchkaServed:
          (base.lifetimeStats.totalDoiFuchkaServed ?? 0) + (isDoiOrder ? 1 : 0),
        totalDoiFuchkaPerfect:
          (base.lifetimeStats.totalDoiFuchkaPerfect ?? 0) +
          (isDoiOrder && evaluation.tier === 'perfect' ? 1 : 0),
        totalReturningOrdersServed:
          (base.lifetimeStats.totalReturningOrdersServed ?? 0) +
          (order.isReturningCustomer ? 1 : 0),
      };

  const nextGoals = evaluateDailyGoalsProgress(base.dailyGoals, dailyStats);

  const updated: MyPadProgressState = {
    ...base,
    dailyGoals: nextGoals,
    lifetimeStats: nextLifetime,
    reviews: nextReviews,
  };

  return evaluateAchievementCompletions(
    updated,
    {
      lifetimeStats: updated.lifetimeStats,
      customerRecords,
      shopProgress,
    },
    dayNumber,
  );
}

export function recordDaySettledInMyPad(params: {
  readonly mypad: MyPadProgressState;
  readonly dayNumber: number;
  readonly dailyStats: DailyStats;
  readonly customerRecords: Readonly<Record<string, CustomerVisitRecord>>;
  readonly shopProgress: ShopProgressState;
}): MyPadProgressState {
  const base = ensureDailyGoalsForDay(params.mypad, params.dayNumber);
  const nextGoals = evaluateDailyGoalsProgress(base.dailyGoals, params.dailyStats);
  const nextLifetime = {
    ...base.lifetimeStats,
    daysCompleted: Math.max(base.lifetimeStats.daysCompleted + 1, params.dayNumber),
  };
  const updated: MyPadProgressState = {
    ...base,
    dailyGoals: nextGoals,
    lifetimeStats: nextLifetime,
  };

  return evaluateAchievementCompletions(
    updated,
    {
      lifetimeStats: updated.lifetimeStats,
      customerRecords: params.customerRecords,
      shopProgress: params.shopProgress,
    },
    params.dayNumber,
  );
}

export interface MyPadClaimResult {
  readonly ok: boolean;
  readonly message: string;
  readonly money: number;
  readonly rewardAmount: number;
  readonly mypad: MyPadProgressState;
}

export function claimDailyGoalReward(
  money: number,
  mypad: MyPadProgressState,
  goalId: string,
): MyPadClaimResult {
  const target = mypad.dailyGoals.find((g) => g.id === goalId);
  if (!target) {
    return { ok: false, message: 'Goal not found.', money, rewardAmount: 0, mypad };
  }
  if (!target.completed) {
    return { ok: false, message: 'Goal is not completed yet.', money, rewardAmount: 0, mypad };
  }
  if (target.claimed) {
    return { ok: false, message: 'Reward already claimed.', money, rewardAmount: 0, mypad };
  }

  const nextMoney = roundCurrency(money + target.rewardTaka);
  const nextGoals = mypad.dailyGoals.map((g) =>
    g.id === goalId ? { ...g, claimed: true } : g,
  );

  return {
    ok: true,
    message: `Claimed ${formatTaka(target.rewardTaka)} for "${target.title}"!`,
    money: nextMoney,
    rewardAmount: target.rewardTaka,
    mypad: {
      ...mypad,
      dailyGoals: nextGoals,
    },
  };
}

export function claimAchievementReward(
  money: number,
  mypad: MyPadProgressState,
  achievementId: string,
): MyPadClaimResult {
  const def = ACHIEVEMENT_CATALOG_BY_ID[achievementId];
  if (!def) {
    return { ok: false, message: 'Achievement not found.', money, rewardAmount: 0, mypad };
  }
  if (mypad.completedAchievementDays[achievementId] === undefined) {
    return {
      ok: false,
      message: 'Achievement is not completed yet.',
      money,
      rewardAmount: 0,
      mypad,
    };
  }
  if (mypad.claimedAchievementIds.includes(achievementId)) {
    return {
      ok: false,
      message: 'Achievement reward already claimed.',
      money,
      rewardAmount: 0,
      mypad,
    };
  }

  const nextMoney = roundCurrency(money + def.rewardTaka);
  return {
    ok: true,
    message: `Claimed ${formatTaka(def.rewardTaka)} for "${def.title}"!`,
    money: nextMoney,
    rewardAmount: def.rewardTaka,
    mypad: {
      ...mypad,
      claimedAchievementIds: [...mypad.claimedAchievementIds, achievementId],
    },
  };
}

export function markMyPadAppSeen(
  mypad: MyPadProgressState,
  app: MyPadAppId,
  customerRecords: Readonly<Record<string, CustomerVisitRecord>>,
): MyPadProgressState {
  if (app === 'reviews') {
    if (mypad.seenReviewCount === mypad.reviews.length) {
      return mypad;
    }
    return { ...mypad, seenReviewCount: mypad.reviews.length };
  }
  if (app === 'neighbourhood') {
    const discoveredIds = Object.values(customerRecords)
      .filter((r) => r.visitCount > 0)
      .map((r) => r.customerId);
    const merged = Array.from(new Set([...mypad.seenCustomerIds, ...discoveredIds]));
    if (merged.length === mypad.seenCustomerIds.length) {
      return mypad;
    }
    return { ...mypad, seenCustomerIds: merged };
  }
  return mypad;
}

export function getMyPadNotificationCounts(
  mypad: MyPadProgressState,
  customerRecords: Readonly<Record<string, CustomerVisitRecord>>,
): MyPadNotificationCounts {
  const daily_goals = mypad.dailyGoals.filter(
    (g) => g.completed && !g.claimed,
  ).length;
  const achievements = Object.keys(mypad.completedAchievementDays).filter(
    (id) => !mypad.claimedAchievementIds.includes(id),
  ).length;
  const reviews = Math.max(0, mypad.reviews.length - mypad.seenReviewCount);
  const seenSet = new Set(mypad.seenCustomerIds);
  const neighbourhood = Object.values(customerRecords).filter(
    (r) => r.visitCount > 0 && !seenSet.has(r.customerId),
  ).length;

  return {
    daily_goals,
    achievements,
    reviews,
    neighbourhood,
    total: daily_goals + achievements + reviews + neighbourhood,
  };
}

export function sanitizeMyPadProgress(
  raw: unknown,
  dayNumber: number,
  fallbackOrdersCompleted = 0,
): MyPadProgressState {
  const defaults = createInitialMyPadProgress(dayNumber, fallbackOrdersCompleted);
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }
  const obj = raw as Partial<MyPadProgressState>;

  const goalsDayNumber =
    typeof obj.goalsDayNumber === 'number' && Number.isFinite(obj.goalsDayNumber)
      ? Math.max(1, Math.floor(obj.goalsDayNumber))
      : dayNumber;

  const dailyGoals =
    Array.isArray(obj.dailyGoals) && obj.dailyGoals.length > 0
      ? obj.dailyGoals.filter(
          (g) =>
            g &&
            typeof g === 'object' &&
            typeof g.id === 'string' &&
            typeof g.title === 'string' &&
            typeof g.target === 'number',
        )
      : generateDailyGoalsForDay(goalsDayNumber);

  const rawLife = obj.lifetimeStats;
  const lifetimeStats = {
    daysCompleted:
      typeof rawLife?.daysCompleted === 'number' &&
      Number.isFinite(rawLife.daysCompleted)
        ? Math.max(0, Math.floor(rawLife.daysCompleted))
        : defaults.lifetimeStats.daysCompleted,
    totalOrdersCompleted:
      typeof rawLife?.totalOrdersCompleted === 'number' &&
      Number.isFinite(rawLife.totalOrdersCompleted)
        ? Math.max(0, Math.floor(rawLife.totalOrdersCompleted))
        : defaults.lifetimeStats.totalOrdersCompleted,
    totalPerfectOrders:
      typeof rawLife?.totalPerfectOrders === 'number' &&
      Number.isFinite(rawLife.totalPerfectOrders)
        ? Math.max(0, Math.floor(rawLife.totalPerfectOrders))
        : 0,
    totalTipsEarned:
      typeof rawLife?.totalTipsEarned === 'number' &&
      Number.isFinite(rawLife.totalTipsEarned)
        ? roundCurrency(Math.max(0, rawLife.totalTipsEarned))
        : 0,
    totalRevenueEarned:
      typeof rawLife?.totalRevenueEarned === 'number' &&
      Number.isFinite(rawLife.totalRevenueEarned)
        ? roundCurrency(Math.max(0, rawLife.totalRevenueEarned))
        : 0,
    totalDoiFuchkaServed:
      typeof rawLife?.totalDoiFuchkaServed === 'number' &&
      Number.isFinite(rawLife.totalDoiFuchkaServed)
        ? Math.max(0, Math.floor(rawLife.totalDoiFuchkaServed))
        : 0,
    totalDoiFuchkaPerfect:
      typeof rawLife?.totalDoiFuchkaPerfect === 'number' &&
      Number.isFinite(rawLife.totalDoiFuchkaPerfect)
        ? Math.max(0, Math.floor(rawLife.totalDoiFuchkaPerfect))
        : 0,
    totalReturningOrdersServed:
      typeof rawLife?.totalReturningOrdersServed === 'number' &&
      Number.isFinite(rawLife.totalReturningOrdersServed)
        ? Math.max(0, Math.floor(rawLife.totalReturningOrdersServed))
        : 0,
  };

  const completedAchievementDays: Record<string, number> = {};
  if (
    obj.completedAchievementDays &&
    typeof obj.completedAchievementDays === 'object'
  ) {
    for (const [id, day] of Object.entries(obj.completedAchievementDays)) {
      if (
        ACHIEVEMENT_CATALOG_BY_ID[id] &&
        typeof day === 'number' &&
        Number.isFinite(day)
      ) {
        completedAchievementDays[id] = Math.max(1, Math.floor(day));
      }
    }
  }

  const claimedAchievementIds = Array.isArray(obj.claimedAchievementIds)
    ? Array.from(
        new Set(
          obj.claimedAchievementIds.filter(
            (id): id is string =>
              typeof id === 'string' && Boolean(ACHIEVEMENT_CATALOG_BY_ID[id]),
          ),
        ),
      )
    : [];

  const reviews: CustomerReviewRecord[] = Array.isArray(obj.reviews)
    ? obj.reviews
        .filter(
          (r): r is CustomerReviewRecord =>
            Boolean(r) &&
            typeof r === 'object' &&
            typeof r.id === 'string' &&
            typeof r.customerName === 'string' &&
            typeof r.stars === 'number' &&
            r.stars >= 1 &&
            r.stars <= 5,
        )
        .slice(-60)
    : [];

  const seenReviewCount =
    typeof obj.seenReviewCount === 'number' &&
    Number.isFinite(obj.seenReviewCount)
      ? Math.max(0, Math.min(reviews.length, Math.floor(obj.seenReviewCount)))
      : 0;

  const seenCustomerIds = Array.isArray(obj.seenCustomerIds)
    ? Array.from(
        new Set(obj.seenCustomerIds.filter((id): id is string => typeof id === 'string')),
      )
    : [];

  return {
    goalsDayNumber,
    dailyGoals,
    lifetimeStats,
    completedAchievementDays,
    claimedAchievementIds,
    reviews,
    seenReviewCount,
    seenCustomerIds,
  };
}
