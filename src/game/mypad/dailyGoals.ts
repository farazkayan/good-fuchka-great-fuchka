import type { DailyStats } from '../day/dailyStats';
import { roundCurrency } from '../day/economy';
import { DAILY_GOAL_REWARDS } from '../day/economyConfig';
import type {
  DailyGoalDefinition,
  DailyGoalMetric,
  DailyGoalProgressEntry,
} from './mypadTypes';

/**
 * Data-driven pool of real gameplay-backed daily goals.
 * Balanced against Good Fuchka, Great Fuchka's rebalanced Taka economy:
 * each claimed goal adds a helpful ৳2.50–৳5.00 bonus without distorting progression.
 */
export const DAILY_GOAL_POOL: readonly DailyGoalDefinition[] = [
  {
    id: 'goal_serve_3',
    title: 'Warm Welcome',
    description: 'Serve 3 customers during today’s shift.',
    metric: 'customers_served',
    target: 3,
    rewardTaka: DAILY_GOAL_REWARDS.goal_serve_3 ?? 2.5,
  },
  {
    id: 'goal_perfect_2',
    title: 'Crispy Perfection',
    description: 'Deliver 2 perfect fuchka plates today.',
    metric: 'perfect_orders',
    target: 2,
    rewardTaka: DAILY_GOAL_REWARDS.goal_perfect_2 ?? 3.0,
  },
  {
    id: 'goal_tips_5',
    title: 'Generous Regulars',
    description: 'Earn ৳5.00 or more in customer tips today.',
    metric: 'tips_earned',
    target: 5,
    rewardTaka: DAILY_GOAL_REWARDS.goal_tips_5 ?? 3.0,
  },
  {
    id: 'goal_sales_24',
    title: 'Busy Counter',
    description: 'Ring up ৳24.00 in fuchka sales today.',
    metric: 'sales_revenue',
    target: 24,
    rewardTaka: DAILY_GOAL_REWARDS.goal_sales_24 ?? 3.5,
  },
  {
    id: 'goal_success_4',
    title: 'Steady Hands',
    description: 'Complete 4 successful (Good or Perfect) orders today.',
    metric: 'successful_orders',
    target: 4,
    rewardTaka: DAILY_GOAL_REWARDS.goal_success_4 ?? 3.5,
  },
  {
    id: 'goal_perfect_3',
    title: 'Master Fuchkawala',
    description: 'Deliver 3 perfect fuchka plates in one shift.',
    metric: 'perfect_orders',
    target: 3,
    rewardTaka: DAILY_GOAL_REWARDS.goal_perfect_3 ?? 4.0,
  },
  {
    id: 'goal_tips_8',
    title: 'Tip Jar Overflowing',
    description: 'Earn ৳8.00 in customer tips today.',
    metric: 'tips_earned',
    target: 8,
    rewardTaka: DAILY_GOAL_REWARDS.goal_tips_8 ?? 4.5,
  },
  {
    id: 'goal_sales_36',
    title: 'Evening Rush Star',
    description: 'Reach ৳36.00 in fuchka sales today.',
    metric: 'sales_revenue',
    target: 36,
    rewardTaka: DAILY_GOAL_REWARDS.goal_sales_36 ?? 5.0,
  },
  {
    id: 'goal_returning_2',
    title: 'Familiar Faces',
    description: 'Serve 2 returning neighbourhood regulars today.',
    metric: 'returning_customers',
    target: 2,
    rewardTaka: DAILY_GOAL_REWARDS.goal_returning_2 ?? 3.5,
  },
  {
    id: 'goal_customised_2',
    title: 'Craft to Order',
    description: 'Complete 2 customised or specialty orders today.',
    metric: 'customised_orders',
    target: 2,
    rewardTaka: DAILY_GOAL_REWARDS.goal_customised_2 ?? 4.0,
  },
];

/**
 * Generates 3 deterministic, non-overlapping daily goals for a given business day.
 * Early days favor approachable goals; later days mix in higher targets.
 */
export function generateDailyGoalsForDay(
  dayNumber: number,
): readonly DailyGoalProgressEntry[] {
  const safeDay = Math.max(1, Math.floor(dayNumber));
  const eligible =
    safeDay <= 2 ? DAILY_GOAL_POOL.slice(0, 5) : DAILY_GOAL_POOL;

  const picked: DailyGoalDefinition[] = [];
  const usedMetrics = new Set<DailyGoalMetric>();
  const startIdx = ((safeDay - 1) * 3) % eligible.length;

  for (let offset = 0; offset < eligible.length && picked.length < 3; offset += 1) {
    const candidate = eligible[(startIdx + offset) % eligible.length];
    if (!candidate) continue;
    if (!usedMetrics.has(candidate.metric)) {
      usedMetrics.add(candidate.metric);
      picked.push(candidate);
    }
  }

  return picked.map((def) => ({
    id: `${def.id}_d${safeDay}`,
    title: def.title,
    description: def.description,
    metric: def.metric,
    target: def.target,
    current: 0,
    rewardTaka: def.rewardTaka,
    completed: false,
    claimed: false,
  }));
}

export function readDailyGoalMetric(
  metric: DailyGoalMetric,
  dailyStats: DailyStats,
): number {
  switch (metric) {
    case 'customers_served':
      return dailyStats.customersServed;
    case 'perfect_orders':
      return dailyStats.perfectOrders;
    case 'successful_orders':
      return dailyStats.perfectOrders + dailyStats.goodOrders;
    case 'tips_earned':
      return roundCurrency(dailyStats.tipsTotal);
    case 'sales_revenue':
      return roundCurrency(dailyStats.salesTotal);
    case 'returning_customers':
      return dailyStats.returningCustomersServed ?? 0;
    case 'customised_orders':
      return (
        (dailyStats.customisedOrdersCompleted ?? 0) +
        (dailyStats.specialtyOrdersCompleted ?? 0)
      );
  }
}

export function evaluateDailyGoalsProgress(
  goals: readonly DailyGoalProgressEntry[],
  dailyStats: DailyStats,
): readonly DailyGoalProgressEntry[] {
  return goals.map((goal) => {
    const rawCurrent = readDailyGoalMetric(goal.metric, dailyStats);
    const current = Math.max(goal.current, rawCurrent);
    const completed = goal.completed || current >= goal.target;
    return {
      ...goal,
      current,
      completed,
    };
  });
}
