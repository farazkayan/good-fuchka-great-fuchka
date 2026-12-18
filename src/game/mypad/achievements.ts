import type { CustomerVisitRecord } from '../customers/customerTypes';
import { roundCurrency } from '../day/economy';
import { ACHIEVEMENT_REWARDS } from '../day/economyConfig';
import type { ShopProgressState } from '../shop/shopTypes';
import type {
  AchievementCategoryId,
  AchievementDefinition,
  AchievementMetric,
  LifetimeStats,
} from './mypadTypes';

export const ACHIEVEMENT_CATEGORIES: readonly {
  readonly id: AchievementCategoryId;
  readonly label: string;
}[] = [
  { id: 'journey', label: 'Journey' },
  { id: 'service', label: 'Service' },
  { id: 'craft', label: 'Fuchka Craft' },
  { id: 'growth', label: 'Growth' },
];

export const ACHIEVEMENT_CATALOG: readonly AchievementDefinition[] = [
  // Restaurant Journey
  {
    id: 'ach_first_shift',
    category: 'journey',
    title: 'Opening Day',
    description: 'Complete your first full business day at the fuchka cafe.',
    metric: 'days_completed',
    target: 1,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_first_shift ?? 8,
    badgeColor: 0xe5a638,
  },
  {
    id: 'ach_5_days',
    category: 'journey',
    title: 'Neighborhood Staple',
    description: 'Complete 5 business days serving the local community.',
    metric: 'days_completed',
    target: 5,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_5_days ?? 18,
    badgeColor: 0xd97d34,
  },
  {
    id: 'ach_10_days',
    category: 'journey',
    title: 'Beloved Cafe',
    description: 'Complete 10 business days of warm fuchka service.',
    metric: 'days_completed',
    target: 10,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_10_days ?? 35,
    badgeColor: 0xc95a42,
  },

  // Customer Service
  {
    id: 'ach_meet_4',
    category: 'service',
    title: 'Friendly Faces',
    description: 'Meet 4 different neighborhood regulars at your counter.',
    metric: 'customers_met',
    target: 4,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_meet_4 ?? 8,
    badgeColor: 0x5c9b72,
  },
  {
    id: 'ach_meet_8',
    category: 'service',
    title: 'Word of Mouth',
    description: 'Welcome 8 distinct neighborhood customers to your shop.',
    metric: 'customers_met',
    target: 8,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_meet_8 ?? 16,
    badgeColor: 0x2f7c58,
  },
  {
    id: 'ach_tips_25',
    category: 'service',
    title: 'Warm Hospitality',
    description: 'Earn ৳25.00 in cumulative customer tips.',
    metric: 'total_tips_earned',
    target: 25,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_tips_25 ?? 15,
    badgeColor: 0x4f8c9a,
  },
  {
    id: 'ach_regulars_10',
    category: 'service',
    title: 'Neighbourhood Regulars',
    description: 'Welcome returning neighbours back for 10 repeat visits.',
    metric: 'total_returning_orders',
    target: 10,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_regulars_10 ?? 14,
    badgeColor: 0x3b846b,
  },

  // Fuchka Craft
  {
    id: 'ach_orders_10',
    category: 'craft',
    title: 'First Ten Plates',
    description: 'Complete 10 customer fuchka orders.',
    metric: 'total_orders_completed',
    target: 10,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_orders_10 ?? 10,
    badgeColor: 0xd98a32,
  },
  {
    id: 'ach_perfect_5',
    category: 'craft',
    title: 'Golden Crunch',
    description: 'Deliver 5 perfect fuchka plates with zero mistakes.',
    metric: 'total_perfect_orders',
    target: 5,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_perfect_5 ?? 12,
    badgeColor: 0xe5a638,
  },
  {
    id: 'ach_perfect_20',
    category: 'craft',
    title: 'Artisan Fuchkawala',
    description: 'Deliver 20 perfect fuchka plates across your career.',
    metric: 'total_perfect_orders',
    target: 20,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_perfect_20 ?? 28,
    badgeColor: 0xc26e28,
  },
  {
    id: 'ach_doi_first',
    category: 'craft',
    title: 'Sweet & Tangy Debut',
    description: 'Serve your very first platter of chilled Bengali Doi Fuchka.',
    metric: 'total_doi_fuchka_served',
    target: 1,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_doi_first ?? 12,
    badgeColor: 0xde8d63,
  },
  {
    id: 'ach_doi_perfect_5',
    category: 'craft',
    title: 'Chilled Yogurt Artisan',
    description: 'Deliver 5 perfect Doi Fuchka platters with balanced doi & chutney.',
    metric: 'total_doi_fuchka_perfect',
    target: 5,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_doi_perfect_5 ?? 22,
    badgeColor: 0xd9843b,
  },

  // Business Growth
  {
    id: 'ach_revenue_100',
    category: 'growth',
    title: 'First Hundred Taka',
    description: 'Earn ৳100.00 in cumulative fuchka sales revenue.',
    metric: 'total_revenue_earned',
    target: 100,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_revenue_100 ?? 14,
    badgeColor: 0x62964a,
  },
  {
    id: 'ach_upgrade_3',
    category: 'growth',
    title: 'Modernized Kitchen',
    description: 'Install 3 total restaurant upgrade levels.',
    metric: 'upgrades_installed',
    target: 3,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_upgrade_3 ?? 18,
    badgeColor: 0x547082,
  },
  {
    id: 'ach_decor_8',
    category: 'growth',
    title: 'Interior Stylist',
    description: 'Own 8 restaurant decorations (including starting defaults).',
    metric: 'decorations_owned',
    target: 8,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_decor_8 ?? 20,
    badgeColor: 0x9b5a72,
  },
  {
    id: 'ach_doi_served_15',
    category: 'growth',
    title: 'Doi Fuchka House',
    description: 'Serve 15 platters of Doi Fuchka to delighted neighborhood regulars.',
    metric: 'total_doi_fuchka_served',
    target: 15,
    rewardTaka: ACHIEVEMENT_REWARDS.ach_doi_served_15 ?? 26,
    badgeColor: 0xb85e46,
  },
];

export const ACHIEVEMENT_CATALOG_BY_ID: Readonly<
  Record<string, AchievementDefinition>
> = ACHIEVEMENT_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, AchievementDefinition>,
);

export interface AchievementEvaluationContext {
  readonly lifetimeStats: LifetimeStats;
  readonly customerRecords: Readonly<Record<string, CustomerVisitRecord>>;
  readonly shopProgress: ShopProgressState;
}

export function readAchievementMetric(
  metric: AchievementMetric,
  ctx: AchievementEvaluationContext,
): number {
  switch (metric) {
    case 'days_completed':
      return ctx.lifetimeStats.daysCompleted;
    case 'total_orders_completed':
      return ctx.lifetimeStats.totalOrdersCompleted;
    case 'total_perfect_orders':
      return ctx.lifetimeStats.totalPerfectOrders;
    case 'total_tips_earned':
      return roundCurrency(ctx.lifetimeStats.totalTipsEarned);
    case 'total_revenue_earned':
      return roundCurrency(ctx.lifetimeStats.totalRevenueEarned);
    case 'customers_met':
      return Object.values(ctx.customerRecords).filter((r) => r.visitCount > 0).length;
    case 'upgrades_installed': {
      const shopUpgrades = Object.values(ctx.shopProgress.upgradeLevels).reduce(
        (sum, lvl) => sum + lvl,
        0,
      );
      const ownedHelpersCount = (ctx.shopProgress.ownedHelpers ?? []).length;
      if (ownedHelpersCount > 0) {
        return shopUpgrades + ownedHelpersCount;
      }
      const kitchenEquip = Object.values(
        ctx.shopProgress.kitchenEquipmentLevels ?? {},
      ).reduce((sum, lvl) => sum + lvl, 0);
      return shopUpgrades + kitchenEquip;
    }
    case 'decorations_owned':
      return ctx.shopProgress.ownedDecorations.length;
    case 'total_doi_fuchka_served':
      return ctx.lifetimeStats.totalDoiFuchkaServed ?? 0;
    case 'total_doi_fuchka_perfect':
      return ctx.lifetimeStats.totalDoiFuchkaPerfect ?? 0;
    case 'total_returning_orders':
      return ctx.lifetimeStats.totalReturningOrdersServed ?? 0;
  }
}
