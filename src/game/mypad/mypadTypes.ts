import type { OrderEvaluationTier } from '../prep/recipeEvaluator';

export type MyPadAppId =
  | 'daily_goals'
  | 'achievements'
  | 'reviews'
  | 'neighbourhood'
  | 'recipes';

export type DailyGoalMetric =
  | 'customers_served'
  | 'perfect_orders'
  | 'successful_orders'
  | 'tips_earned'
  | 'sales_revenue'
  | 'returning_customers'
  | 'customised_orders';

export interface DailyGoalDefinition {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly metric: DailyGoalMetric;
  readonly target: number;
  readonly rewardTaka: number;
}

export interface DailyGoalProgressEntry {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly metric: DailyGoalMetric;
  readonly target: number;
  readonly current: number;
  readonly rewardTaka: number;
  readonly completed: boolean;
  readonly claimed: boolean;
}

export type AchievementCategoryId =
  | 'journey'
  | 'service'
  | 'craft'
  | 'growth';

export type AchievementMetric =
  | 'days_completed'
  | 'total_orders_completed'
  | 'total_perfect_orders'
  | 'total_tips_earned'
  | 'total_revenue_earned'
  | 'customers_met'
  | 'upgrades_installed'
  | 'decorations_owned'
  | 'total_doi_fuchka_served'
  | 'total_doi_fuchka_perfect'
  | 'total_returning_orders';

export interface AchievementDefinition {
  readonly id: string;
  readonly category: AchievementCategoryId;
  readonly title: string;
  readonly description: string;
  readonly metric: AchievementMetric;
  readonly target: number;
  readonly rewardTaka: number;
  readonly badgeColor: number;
}

export interface CustomerReviewRecord {
  /** Stable id `rev_d{day}_o{orderId}` so save/restore never duplicates a review. */
  readonly id: string;
  readonly dayNumber: number;
  readonly orderId: number;
  readonly customerId: string;
  readonly customerName: string;
  readonly customerTag: string;
  readonly orderSummary: string;
  readonly tier: OrderEvaluationTier;
  readonly accuracyPercent: number;
  /** Star rating 1..5 derived honestly from accuracy & patience tier. */
  readonly stars: 1 | 2 | 3 | 4 | 5;
  readonly comment: string;
}

export interface LifetimeStats {
  readonly daysCompleted: number;
  readonly totalOrdersCompleted: number;
  readonly totalPerfectOrders: number;
  readonly totalTipsEarned: number;
  readonly totalRevenueEarned: number;
  readonly totalDoiFuchkaServed?: number;
  readonly totalDoiFuchkaPerfect?: number;
  readonly totalReturningOrdersServed?: number;
}

export interface MyPadProgressState {
  readonly goalsDayNumber: number;
  readonly dailyGoals: readonly DailyGoalProgressEntry[];
  readonly lifetimeStats: LifetimeStats;
  /** Achievement IDs whose completion day has been recorded. */
  readonly completedAchievementDays: Readonly<Record<string, number>>;
  /** Achievement IDs whose Taka reward has already been claimed (strictly one-time). */
  readonly claimedAchievementIds: readonly string[];
  /** Authentic customer review records (newest last, capped cleanly at 60). */
  readonly reviews: readonly CustomerReviewRecord[];
  /** Read/seen counters for notification badges. */
  readonly seenReviewCount: number;
  readonly seenCustomerIds: readonly string[];
}

export interface MyPadNotificationCounts {
  readonly daily_goals: number;
  readonly achievements: number;
  readonly reviews: number;
  readonly neighbourhood: number;
  readonly total: number;
}
