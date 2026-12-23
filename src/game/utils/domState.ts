import type {
  AppDomScene,
  AppDomState,
  DayPhase,
  OrderStatus,
  RestaurantViewMode,
} from '../types';
import type { PatienceTier } from '../patience/patienceConfig';

export interface DomStatePatch {
  state?: AppDomState;
  scene?: AppDomScene;
  view?: RestaurantViewMode;
  dayPhase?: DayPhase;
  dayNumber?: number;
  timeLabel?: string;
  closingReached?: boolean;
  paused?: boolean;
  orderState?: OrderStatus;
  transitioning?: boolean;
  loadProgress?: number;
  loadError?: boolean;
  activeDish?: string;
  plateDish?: string;
  plateHasPlate?: boolean;
  plateShells?: number;
  plateFilled?: number;
  plateTok?: number;
  plateDoi?: number;
  plateChutney?: number;
  orderTicketExpanded?: boolean;
  evaluationTier?: string;
  customerId?: number;
  customerKey?: string;
  customerName?: string;
  money?: number;
  happiness?: number;
  patiencePercent?: number;
  patienceTier?: PatienceTier;
  patienceAbandoned?: boolean;
  customersServedToday?: number;
  netProfitToday?: number;
  shopOpen?: boolean;
  shopTab?: string;
  shopFeedback?: string;
  upgradesInstalled?: number;
  kitchenEquipmentInstalled?: number;
  helpersOwned?: number;
  helpersEnabled?: number;
  unlockedIngredients?: string;
  equippedInterior?: string;
  equippedCounter?: string;
  repairsNeeded?: number;
  gardenUnlocked?: boolean;
  gardenOpen?: boolean;
  gardenReadyCount?: number;
  gardenCreditsTotal?: number;
  dailyIngredientCosts?: number;
  dailyGardenSavings?: number;
  decorating?: boolean;
  savedWall?: string;
  savedFloor?: string;
  savedCounter?: string;
  renderer?: 'threejs' | 'legacy_2d';
  rendererReady?: boolean;
}

export function syncDomGameState(patch: DomStatePatch): void {
  if (typeof document === 'undefined' || !document.body) {
    return;
  }

  const { dataset } = document.body;
  if (patch.state !== undefined) {
    dataset.state = patch.state;
  }
  if (patch.scene !== undefined) {
    dataset.scene = patch.scene;
  }
  if (patch.view !== undefined) {
    dataset.view = patch.view;
  }
  if (patch.dayPhase !== undefined) {
    dataset.dayPhase = patch.dayPhase;
  }
  if (patch.dayNumber !== undefined) {
    dataset.dayNumber = String(patch.dayNumber);
  }
  if (patch.timeLabel !== undefined) {
    dataset.timeLabel = patch.timeLabel;
  }
  if (patch.closingReached !== undefined) {
    dataset.closingReached = patch.closingReached ? 'true' : 'false';
  }
  if (patch.paused !== undefined) {
    dataset.paused = patch.paused ? 'true' : 'false';
  }
  if (patch.orderState !== undefined) {
    dataset.orderState = patch.orderState;
  }
  if (patch.transitioning !== undefined) {
    dataset.transitioning = patch.transitioning ? 'true' : 'false';
  }
  if (patch.loadProgress !== undefined) {
    dataset.loadProgress = String(
      Math.round(Math.max(0, Math.min(1, patch.loadProgress)) * 100),
    );
  }
  if (patch.loadError !== undefined) {
    dataset.loadError = patch.loadError ? 'true' : 'false';
  }
  if (patch.activeDish !== undefined) {
    dataset.activeDish = patch.activeDish;
  }
  if (patch.plateDish !== undefined) {
    dataset.plateDish = patch.plateDish;
  }
  if (patch.plateHasPlate !== undefined) {
    dataset.plateHasPlate = patch.plateHasPlate ? 'true' : 'false';
  }
  if (patch.plateShells !== undefined) {
    dataset.plateShells = String(patch.plateShells);
  }
  if (patch.plateFilled !== undefined) {
    dataset.plateFilled = String(patch.plateFilled);
  }
  if (patch.plateTok !== undefined) {
    dataset.plateTok = String(patch.plateTok);
  }
  if (patch.plateDoi !== undefined) {
    dataset.plateDoi = String(patch.plateDoi);
  }
  if (patch.plateChutney !== undefined) {
    dataset.plateChutney = String(patch.plateChutney);
  }
  if (patch.orderTicketExpanded !== undefined) {
    dataset.orderTicketExpanded = patch.orderTicketExpanded ? 'true' : 'false';
  }
  if (patch.evaluationTier !== undefined) {
    dataset.evaluationTier = patch.evaluationTier;
  }
  if (patch.customerId !== undefined) {
    dataset.customerId = String(patch.customerId);
  }
  if (patch.customerKey !== undefined) {
    dataset.customerKey = patch.customerKey;
  }
  if (patch.customerName !== undefined) {
    dataset.customerName = patch.customerName;
  }
  if (patch.money !== undefined) {
    dataset.money = patch.money.toFixed(2);
  }
  if (patch.happiness !== undefined) {
    dataset.happiness = String(patch.happiness);
  }
  if (patch.patiencePercent !== undefined) {
    dataset.patiencePercent = String(patch.patiencePercent);
  }
  if (patch.patienceTier !== undefined) {
    dataset.patienceTier = patch.patienceTier;
  }
  if (patch.patienceAbandoned !== undefined) {
    dataset.patienceAbandoned = patch.patienceAbandoned ? 'true' : 'false';
  }
  if (patch.customersServedToday !== undefined) {
    dataset.customersServedToday = String(patch.customersServedToday);
  }
  if (patch.netProfitToday !== undefined) {
    dataset.netProfitToday = patch.netProfitToday.toFixed(2);
  }
  if (patch.shopOpen !== undefined) {
    dataset.shopOpen = patch.shopOpen ? 'true' : 'false';
  }
  if (patch.shopTab !== undefined) {
    dataset.shopTab = patch.shopTab;
  }
  if (patch.shopFeedback !== undefined) {
    dataset.shopFeedback = patch.shopFeedback;
  }
  if (patch.upgradesInstalled !== undefined) {
    dataset.upgradesInstalled = String(patch.upgradesInstalled);
  }
  if (patch.kitchenEquipmentInstalled !== undefined) {
    dataset.kitchenEquipmentInstalled = String(patch.kitchenEquipmentInstalled);
  }
  if (patch.helpersOwned !== undefined) {
    dataset.helpersOwned = String(patch.helpersOwned);
  }
  if (patch.helpersEnabled !== undefined) {
    dataset.helpersEnabled = String(patch.helpersEnabled);
  }
  if (patch.unlockedIngredients !== undefined) {
    dataset.unlockedIngredients = patch.unlockedIngredients;
  }
  if (patch.equippedInterior !== undefined) {
    dataset.equippedInterior = patch.equippedInterior;
  }
  if (patch.equippedCounter !== undefined) {
    dataset.equippedCounter = patch.equippedCounter;
  }
  if (patch.repairsNeeded !== undefined) {
    dataset.repairsNeeded = String(patch.repairsNeeded);
  }
  if (patch.gardenUnlocked !== undefined) {
    dataset.gardenUnlocked = patch.gardenUnlocked ? 'true' : 'false';
  }
  if (patch.gardenOpen !== undefined) {
    dataset.gardenOpen = patch.gardenOpen ? 'true' : 'false';
  }
  if (patch.gardenReadyCount !== undefined) {
    dataset.gardenReadyCount = String(patch.gardenReadyCount);
  }
  if (patch.gardenCreditsTotal !== undefined) {
    dataset.gardenCreditsTotal = String(patch.gardenCreditsTotal);
  }
  if (patch.dailyIngredientCosts !== undefined) {
    dataset.dailyIngredientCosts = patch.dailyIngredientCosts.toFixed(2);
  }
  if (patch.dailyGardenSavings !== undefined) {
    dataset.dailyGardenSavings = patch.dailyGardenSavings.toFixed(2);
  }
  if (patch.decorating !== undefined) {
    dataset.decorating = patch.decorating ? 'true' : 'false';
  }
  if (patch.savedWall !== undefined) {
    dataset.savedWall = patch.savedWall;
  }
  if (patch.savedFloor !== undefined) {
    dataset.savedFloor = patch.savedFloor;
  }
  if (patch.savedCounter !== undefined) {
    dataset.savedCounter = patch.savedCounter;
  }
  if (patch.renderer !== undefined) {
    dataset.renderer = patch.renderer;
  }
  if (patch.rendererReady !== undefined) {
    dataset.rendererReady = patch.rendererReady ? 'true' : 'false';
  }
}

export function dismissBootSplash(): void {
  if (typeof document === 'undefined') {
    return;
  }
  const splash = document.getElementById('boot-splash');
  if (!splash || splash.classList.contains('is-hidden')) {
    return;
  }
  splash.classList.add('is-hidden');
  window.setTimeout(() => {
    splash.remove();
  }, 240);
}

export function shouldAutostartFromQuery(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

export function getClockSpeedFromQuery(): number {
  if (typeof window === 'undefined') {
    return 1;
  }
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('clockScale');
  if (!raw) {
    return 1;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 1;
  }
  return Math.min(40, Math.max(0.25, parsed));
}

export function getPatienceSpeedFromQuery(): number {
  if (typeof window === 'undefined') {
    return 1;
  }
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('patienceScale');
  if (!raw) {
    return 1;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 1;
  }
  return Math.min(600, Math.max(0.1, parsed));
}

export interface ShopTestQueryParams {
  readonly openShop: boolean;
  readonly openGarden: boolean;
  readonly openDecor: boolean;
  readonly testDay: number | null;
  readonly testClockMinutes: number | null;
  readonly bonusFunds: number;
  readonly testRepair: boolean;
  readonly equipLevel: number | null;
  readonly helpersMode: 'all' | 'off' | null;
  readonly testDish: 'classic_fuchka' | 'doi_fuchka' | null;
}

export function getShopTestQueryParams(): ShopTestQueryParams {
  if (typeof window === 'undefined') {
    return {
      openShop: false,
      openGarden: false,
      openDecor: false,
      testDay: null,
      testClockMinutes: null,
      bonusFunds: 0,
      testRepair: false,
      equipLevel: null,
      helpersMode: null,
      testDish: null,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const openShop = params.get('openShop') === '1';
  const openGarden = params.get('openGarden') === '1';
  const openDecor = params.get('openDecor') === '1';
  const rawDay = Number(params.get('day') ?? '');
  const testDay =
    Number.isFinite(rawDay) && rawDay >= 1 ? Math.min(99, Math.floor(rawDay)) : null;
  const rawClock = params.get('clock');
  const parsedClock = rawClock !== null && rawClock !== '' ? Number(rawClock) : NaN;
  const testClockMinutes =
    Number.isFinite(parsedClock) && parsedClock >= 540
      ? Math.min(1380, Math.floor(parsedClock))
      : null;
  const rawBonus = Number(params.get('bonusFunds') ?? '0');
  const bonusFunds =
    Number.isFinite(rawBonus) && rawBonus > 0 ? Math.min(500, rawBonus) : 0;
  const testRepair = params.get('testRepair') === '1';
  const rawEquip = params.get('equip');
  const parsedEquip = rawEquip !== null && rawEquip !== '' ? Number(rawEquip) : NaN;
  const equipLevel =
    Number.isFinite(parsedEquip) && parsedEquip >= 0
      ? Math.min(3, Math.floor(parsedEquip))
      : null;
  const rawHelpers = params.get('helpers');
  const helpersMode =
    rawHelpers === 'all' || rawHelpers === 'on'
      ? 'all'
      : rawHelpers === 'off'
        ? 'off'
        : null;
  const rawDish = params.get('dish');
  const testDish =
    rawDish === 'doi_fuchka' || rawDish === 'classic_fuchka' ? rawDish : null;
  return {
    openShop,
    openGarden,
    openDecor,
    testDay,
    testClockMinutes,
    bonusFunds,
    testRepair,
    equipLevel,
    helpersMode,
    testDish,
  };
}
