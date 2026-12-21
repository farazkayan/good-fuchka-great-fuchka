import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import {
  COLORS,
  FONTS,
  GAME_HEIGHT,
  GAME_WIDTH,
  TEXT_RESOLUTION,
} from '../constants';
import {
  formatClockMinutes,
  getEffectiveCloseMinutes,
  getShiftHoursLabel,
} from '../day/dayClock';
import { getDayReceiptSummary, type DayReceiptSummary } from '../day/dailyStats';
import { formatTaka } from '../day/economy';
import { getReadyHarvestCount } from '../garden/gardenManager';
import {
  DECORATION_CATEGORIES,
  DECORATION_COLLECTIONS,
  getDecorationsByCategory,
} from '../shop/decorationCatalog';
import {
  EQUIPMENT_CATALOG,
  getEquipmentNeedingRepair,
  isEquipmentNeedingRepair,
} from '../shop/equipmentManager';
import { HELPER_CATALOG } from '../shop/helperCatalog';
import { INGREDIENT_CATALOG } from '../shop/ingredientCatalog';
import {
  isHelperEnabled,
  isHelperOwned,
  isUnlockRequirementMet,
} from '../shop/shopManager';
import type {
  DecorationCategory,
  DecorationId,
  EquipmentId,
  HelperDefinition,
  HelperId,
  KitchenEquipmentId,
  ShopIngredientCategory,
  ShopIngredientDefinition,
  ShopIngredientId,
  ShopTabId,
  UpgradeDefinition,
  UpgradeId,
} from '../shop/shopTypes';
import {
  UPGRADE_CATALOG,
  getNextUpgradeTier,
  getUpgradeMaxLevel,
} from '../shop/upgradeCatalog';
import {
  getActiveEnabledHelpers,
  getActiveOwnedHelpers,
  getActiveShopModifiers,
} from '../state/restaurantState';
import {
  applyScreenPinnedScrollFactor,
  createScreenPinnedContainer,
} from '../utils/screenOverlay';
import type { RestaurantState } from '../types';
import { uiSound } from '../utils/audio';

export interface AfterHoursShopCallbacks {
  readonly onSelectTab: (tab: ShopTabId) => void;
  readonly onPurchaseUpgrade: (upgradeId: UpgradeId) => void;
  readonly onPurchaseHelper: (helperId: HelperId) => void;
  readonly onToggleHelper: (helperId: HelperId) => void;
  readonly onPurchaseKitchenEquipment?: (equipmentId: KitchenEquipmentId) => void;
  readonly onPurchaseIngredient: (ingredientId: ShopIngredientId) => void;
  readonly onPurchaseDecoration: (decorationId: DecorationId) => void;
  readonly onEquipDecoration: (decorationId: DecorationId) => void;
  readonly onRepairEquipment: (equipmentId: EquipmentId) => void;
  readonly onStartNextDay: () => void;
  readonly onOpenRecipeBook?: () => void;
  readonly onOpenGarden?: () => void;
  readonly onOpenLiveDecorate?: () => void;
}

// Cozy twilight & Bengali storybook palette aligned with Good Fuchka, Great Fuchka
const NIGHT_PLAQUE_FILL = 0x3b2548;
const NIGHT_PLAQUE_BORDER = 0x22122c;
const RAIL_BG = 0xf7ece0;
const SHELF_BG = 0xdcc7ba;
const SHELF_SHADOW = 0xc5ab9c;
const CARD_CREAM = 0xfffcf6;
const CARD_EQUIPPED_CREAM = 0xfff8e4;
const RIBBON_TINT = 0xf1dfd1;
const RIBBON_OWNED = 0xe3f0d9;
const RIBBON_EQUIPPED = 0xf9e5b8;
const RIBBON_ALERT = 0xfbe0d6;

const INCOME_GREEN = '#4A8443';
const EXPENSE_RED = '#B8453E';
const MUTED_INK = '#6E5256';
const ACCENT_AMBER = '#9D5A28';

const TRAY_TOP = 84;
const TRAY_BOTTOM = 624;
const TRAY_HEIGHT = TRAY_BOTTOM - TRAY_TOP;
const RAIL_WIDTH = 224;
const SHELF_X = RAIL_WIDTH;
const SHELF_WIDTH = GAME_WIDTH - RAIL_WIDTH;

type PlayableIngredientFilterId = 'all' | ShopIngredientCategory;

const RAIL_TABS: readonly {
  readonly id: Exclude<ShopTabId, 'results'>;
  readonly label: string;
}[] = [
  { id: 'upgrades', label: 'Upgrades' },
  { id: 'ingredients', label: 'Ingredients' },
  { id: 'decorations', label: 'Decorations' },
  { id: 'repairs', label: 'Repairs' },
];

const DECORATION_SPOT_LABELS: Readonly<Record<DecorationCategory, string>> = {
  interior: 'Dining Wall',
  counter: 'Front Counter',
  kitchen: 'Prep Bench',
  exterior: 'Storefront',
  tabletop: 'Plates & Tables',
};

/**
 * Illustrated After-Hours Restaurant Management Hub inspired by Good Pizza, Great Pizza,
 * tailored to the hand-drawn Bengali storybook identity of Good Fuchka, Great Fuchka.
 * Supports all five management views: Results, Upgrades, Ingredients, Decorations, and Repairs.
 * Strictly excludes any Garden / planting system.
 */
export class AfterHoursManagementOverlay {
  private readonly scene: Phaser.Scene;
  private readonly callbacks: AfterHoursShopCallbacks;
  private readonly root: Phaser.GameObjects.Container;
  private readonly nightDayText: Phaser.GameObjects.Text;
  private readonly nightTimeText: Phaser.GameObjects.Text;
  private readonly balancePlaqueGroup: Phaser.GameObjects.Container;
  private readonly balanceText: Phaser.GameObjects.Text;
  private readonly gardenTopBtn: Phaser.GameObjects.Container;
  private readonly gardenBadgeGroup: Phaser.GameObjects.Container;
  private readonly gardenBadgeText: Phaser.GameObjects.Text;
  private readonly navContainer: Phaser.GameObjects.Container;
  private readonly contentContainer: Phaser.GameObjects.Container;
  private readonly feedbackContainer: Phaser.GameObjects.Container;
  private readonly feedbackBg: Phaser.GameObjects.Graphics;
  private readonly feedbackText: Phaser.GameObjects.Text;

  // Bottom-left Results button (GPGP-inspired)
  private readonly resultsButton: Phaser.GameObjects.Container;
  private readonly resultsBg: Phaser.GameObjects.Graphics;
  private readonly resultsLabel: Phaser.GameObjects.Text;
  private readonly resultsHit: Phaser.GameObjects.Zone;

  // Bottom-right Next Day button (GPGP-inspired)
  private readonly nextDayButton: Phaser.GameObjects.Container;
  private readonly nextDayBg: Phaser.GameObjects.Graphics;
  private readonly nextDayLabel: Phaser.GameObjects.Text;
  private readonly nextDayHit: Phaser.GameObjects.Zone;

  private isOpen = false;
  private isResultsHovered = false;
  private isResultsPressed = false;
  private isNextHovered = false;
  private isNextPressed = false;
  private currentState: RestaurantState | null = null;
  private lastDisplayedMoney: number | null = null;

  // Sub-view UI state
  private upgradesSubTab: 'helpers' | 'restaurant' | 'tools' = 'helpers';
  private helpersPage = 0;
  private upgradesPage = 0;
  private ingredientsFilter: PlayableIngredientFilterId = 'all';
  private ingredientsPage = 0;
  private decorationsCategory: DecorationCategory = 'interior';
  private decorationsPage = 0;

  public constructor(scene: Phaser.Scene, callbacks: AfterHoursShopCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;

    this.root = createScreenPinnedContainer(scene, 170, false);

    // 1. Cozy twilight Dhaka street backdrop peeking cleanly above and below the shop tray
    const bg = scene.add
      .image(GAME_WIDTH / 2, GAME_HEIGHT / 2, ASSET_KEYS.DAYEND_TWILIGHT_BG)
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT);

    const scrim = scene.add
      .rectangle(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH,
        GAME_HEIGHT,
        0x1d102b,
        0.28,
      )
      .setInteractive(); // blocks clicks to underlying restaurant canvas

    // 2. Top-Left Shopkeeper Avatar Badge + Night/Time Plaque
    const avatarBadge = this.createShopkeeperAvatarBadge(24, 14, 56);

    const leftPlaque = this.drawNightPlaque(92, 14, 196, 56);
    const moonIcon = this.drawCrescentMoon(120, 42);
    this.nightDayText = scene.add
      .text(146, 21, 'NIGHT: 1', {
        fontFamily: FONTS.TITLE,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#E6D4F0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0);
    this.nightTimeText = scene.add
      .text(146, 37, '9:00 PM', {
        fontFamily: FONTS.TITLE,
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#FFF9F0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0);

    // 3. Subtle Top-Center Restaurant Nameplate (integrated over the twilight sky)
    const centerPlaque = this.drawNightPlaque(452, 18, 376, 48);
    const miniEmblem = scene.add
      .image(482, 42, ASSET_KEYS.TITLE_FUCHKA_EMBLEM)
      .setScale(0.095);
    const shopTitle = scene.add
      .text(650, 42, 'Good Fuchka, Great Fuchka', {
        fontFamily: FONTS.TITLE,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#FFF8EC',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    // 4. Top-Right Authoritative Taka Balance Plaque + Illustrated Recipe Book Button
    const balX = GAME_WIDTH - 310;
    const rightPlaque = this.drawNightPlaque(0, 0, 218, 56);
    const cashIcon = scene.add
      .image(20, 28, ASSET_KEYS.HUD_ICON_CASH)
      .setOrigin(0.5)
      .setScale(0.48)
      .setAngle(-7);
    this.balanceText = scene.add
      .text(124, 28, '৳25.00', {
        fontFamily: FONTS.TITLE,
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#FFF9F0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.balancePlaqueGroup = scene.add.container(balX, 14, [
      rightPlaque,
      cashIcon,
      this.balanceText,
    ]);

    // 4a. Optional Top-Bar Kitchen Garden Button (visible once Garden unlocks on Day 10+)
    const gardenBtnX = balX - 68;
    const gardenPlaque = scene.add.graphics();
    gardenPlaque.fillStyle(0x160a21, 0.34);
    gardenPlaque.fillRoundedRect(0, 4, 56, 56, 13);
    gardenPlaque.fillStyle(0x467241, 0.98);
    gardenPlaque.fillRoundedRect(0, 0, 56, 56, 13);
    gardenPlaque.lineStyle(3, NIGHT_PLAQUE_BORDER, 1);
    gardenPlaque.strokeRoundedRect(0, 0, 56, 56, 13);

    const gArt = scene.add.graphics();
    gArt.fillStyle(0xd2724b, 1);
    gArt.fillRoundedRect(19, 31, 18, 12, 3);
    gArt.lineStyle(1.8, COLORS.PLUM_INK, 1);
    gArt.strokeRoundedRect(19, 31, 18, 12, 3);
    gArt.lineStyle(2.4, 0xd8f5bd, 1);
    gArt.lineBetween(28, 31, 28, 21);
    gArt.fillStyle(0x9be06b, 1);
    gArt.fillEllipse(21, 22, 13, 8);
    gArt.fillEllipse(35, 20, 13, 8);
    gArt.lineStyle(1.5, COLORS.PLUM_INK, 0.95);
    gArt.strokeEllipse(21, 22, 13, 8);
    gArt.strokeEllipse(35, 20, 13, 8);

    const gBadgeBg = scene.add.graphics();
    gBadgeBg.fillStyle(0xf2b53b, 1);
    gBadgeBg.fillCircle(0, 0, 10);
    gBadgeBg.lineStyle(2, COLORS.PLUM_INK, 1);
    gBadgeBg.strokeCircle(0, 0, 10);
    this.gardenBadgeText = scene.add
      .text(0, 0, '', {
        fontFamily: FONTS.TITLE,
        fontSize: '11px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.gardenBadgeGroup = scene.add
      .container(50, 6, [gBadgeBg, this.gardenBadgeText])
      .setVisible(false);

    const gardenHit = scene.add
      .zone(28, 28, 56, 56)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.gardenTopBtn = scene.add
      .container(gardenBtnX, 14, [
        gardenPlaque,
        gArt,
        this.gardenBadgeGroup,
        gardenHit,
      ])
      .setVisible(false);
    gardenHit.on('pointerover', () => this.gardenTopBtn.setScale(1.04));
    gardenHit.on('pointerout', () => this.gardenTopBtn.setScale(1));
    gardenHit.on('pointerup', () => {
      if (this.gardenTopBtn.visible) {
        uiSound.playTap();
        this.callbacks.onOpenGarden?.();
      }
    });

    const bookBtnX = GAME_WIDTH - 80;
    const bookPlaque = this.drawNightPlaque(0, 0, 56, 56);
    const bookArt = scene.add.graphics();
    bookArt.fillStyle(0xb85549, 1);
    bookArt.fillRoundedRect(10, 14, 36, 28, 4);
    bookArt.lineStyle(1.8, NIGHT_PLAQUE_BORDER, 1);
    bookArt.strokeRoundedRect(10, 14, 36, 28, 4);
    bookArt.fillStyle(0xfff9ee, 1);
    bookArt.fillRoundedRect(13, 16, 15, 24, 2);
    bookArt.fillRoundedRect(28, 16, 15, 24, 2);
    bookArt.lineStyle(1.6, COLORS.PLUM_INK, 0.9);
    bookArt.lineBetween(28, 16, 28, 40);
    bookArt.fillStyle(0xe86d5a, 1);
    bookArt.fillRect(15, 19, 10, 3);
    bookArt.fillStyle(0xf2bd52, 1);
    bookArt.fillCircle(35, 26, 4.4);
    const bookHit = scene.add
      .zone(28, 28, 56, 56)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    const recipeBookBtn = scene.add.container(bookBtnX, 14, [
      bookPlaque,
      bookArt,
      bookHit,
    ]);
    bookHit.on('pointerover', () => recipeBookBtn.setScale(1.04));
    bookHit.on('pointerout', () => recipeBookBtn.setScale(1));
    bookHit.on('pointerup', () => {
      uiSound.playTap();
      this.callbacks.onOpenRecipeBook?.();
    });

    // 5. Full-Width Horizontal Illustrated Shop Tray (GPGP-inspired composition)
    const trayBg = scene.add.graphics();
    // Subtle cast shadow under tray onto twilight street
    trayBg.fillStyle(0x160a21, 0.38);
    trayBg.fillRect(0, TRAY_BOTTOM, GAME_WIDTH, 10);
    // Main shelf surface (warm dusty-taupe parchment so bright cream cards pop)
    trayBg.fillStyle(SHELF_BG, 1);
    trayBg.fillRect(SHELF_X, TRAY_TOP, SHELF_WIDTH, TRAY_HEIGHT);
    // Subtle top inner shading on shelf
    trayBg.fillStyle(SHELF_SHADOW, 0.45);
    trayBg.fillRect(SHELF_X, TRAY_TOP, SHELF_WIDTH, 12);
    // Left integrated category rail surface
    trayBg.fillStyle(RAIL_BG, 1);
    trayBg.fillRect(0, TRAY_TOP, RAIL_WIDTH, TRAY_HEIGHT);
    // Crisp dark plum-ink horizontal frame borders
    trayBg.lineStyle(3.6, COLORS.PLUM_INK, 1);
    trayBg.lineBetween(0, TRAY_TOP, GAME_WIDTH, TRAY_TOP);
    trayBg.lineBetween(0, TRAY_BOTTOM, GAME_WIDTH, TRAY_BOTTOM);
    // Crisp vertical divider between left rail and main shelf
    trayBg.lineStyle(3.4, COLORS.PLUM_INK, 1);
    trayBg.lineBetween(RAIL_WIDTH, TRAY_TOP, RAIL_WIDTH, TRAY_BOTTOM);

    // 6. Dynamic containers for Nav tabs & Section Content
    this.navContainer = scene.add.container(0, 0);
    this.contentContainer = scene.add.container(0, 0);

    // 7. Bottom-Left "Results" Button (prominent GPGP-inspired placement)
    this.resultsBg = scene.add.graphics();
    this.resultsLabel = scene.add
      .text(0, -2, 'Results', {
        fontFamily: FONTS.TITLE,
        fontSize: '23px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.resultsHit = scene.add
      .zone(0, 0, 214, 56)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.resultsButton = scene.add.container(132, 672, [
      this.resultsBg,
      this.resultsLabel,
      this.resultsHit,
    ]);
    this.bindResultsButton();

    // 8. Bottom-Center Live Feedback Toast Ribbon
    this.feedbackBg = scene.add.graphics();
    this.feedbackText = scene.add
      .text(0, 0, '', {
        fontFamily: FONTS.UI,
        fontSize: '14.5px',
        fontStyle: '700',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.feedbackContainer = scene.add
      .container(GAME_WIDTH / 2, 672, [this.feedbackBg, this.feedbackText])
      .setVisible(false);

    // 9. Bottom-Right Primary "Next Day" Button (prominent GPGP-inspired sage green)
    this.nextDayBg = scene.add.graphics();
    this.nextDayLabel = scene.add
      .text(0, -2, 'Next Day →', {
        fontFamily: FONTS.TITLE,
        fontSize: '23px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.nextDayHit = scene.add
      .zone(0, 0, 232, 56)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.nextDayButton = scene.add.container(1140, 672, [
      this.nextDayBg,
      this.nextDayLabel,
      this.nextDayHit,
    ]);
    this.redrawResultsButton();
    this.redrawNextDayButton();
    this.bindNextDayButton();

    this.root.add([
      bg,
      scrim,
      avatarBadge,
      leftPlaque,
      moonIcon,
      this.nightDayText,
      this.nightTimeText,
      centerPlaque,
      miniEmblem,
      shopTitle,
      this.gardenTopBtn,
      this.balancePlaqueGroup,
      recipeBookBtn,
      trayBg,
      this.contentContainer,
      this.navContainer, // above content so active-tab notch overlaps cleanly into shelf
      this.resultsButton,
      this.feedbackContainer,
      this.nextDayButton,
    ]);
    applyScreenPinnedScrollFactor(this.root);
  }

  public show(state: RestaurantState): void {
    this.isOpen = true;
    this.currentState = state;
    this.lastDisplayedMoney = state.money;
    this.upgradesSubTab = 'helpers';
    this.helpersPage = 0;
    this.upgradesPage = 0;
    this.ingredientsPage = 0;
    this.ingredientsFilter = 'all';
    this.decorationsCategory = 'interior';
    this.decorationsPage = 0;

    this.render(state);

    this.root.setVisible(true).setAlpha(0);
    this.scene.tweens.killTweensOf(this.root);
    this.scene.tweens.add({
      targets: this.root,
      alpha: 1,
      duration: 240,
      ease: 'Quad.easeOut',
    });
  }

  public sync(state: RestaurantState): void {
    this.currentState = state;
    if (!this.isOpen) {
      return;
    }
    this.render(state);
  }

  public hide(): void {
    this.isOpen = false;
    this.root.setVisible(false);
  }

  public isVisible(): boolean {
    return this.isOpen;
  }

  public destroy(): void {
    this.root.destroy(true);
  }

  private render(state: RestaurantState): void {
    const modifiers = getActiveShopModifiers(state);
    const closeMinutes = getEffectiveCloseMinutes(modifiers.extraShiftMinutes);
    this.nightDayText.setText(`NIGHT: ${state.dayNumber}`);
    this.nightTimeText.setText(
      formatClockMinutes(closeMinutes, 1, modifiers.extraShiftMinutes),
    );

    // Authoritative Taka balance with tactile pop on change
    this.balanceText.setText(formatTaka(state.money));
    if (
      this.lastDisplayedMoney !== null &&
      this.lastDisplayedMoney !== state.money
    ) {
      this.scene.tweens.killTweensOf(this.balancePlaqueGroup);
      this.balancePlaqueGroup.setScale(1);
      this.scene.tweens.add({
        targets: this.balancePlaqueGroup,
        scaleX: 1.06,
        scaleY: 1.06,
        duration: 110,
        yoyo: true,
        ease: 'Back.easeOut',
      });
    }
    this.lastDisplayedMoney = state.money;

    // Sync optional Kitchen Garden button in After-Hours top bar
    const gardenUnlocked = state.gardenProgress.unlocked;
    this.gardenTopBtn.setVisible(gardenUnlocked);
    if (gardenUnlocked) {
      const ready = getReadyHarvestCount(state.gardenProgress);
      this.gardenBadgeGroup.setVisible(ready > 0);
      if (ready > 0) {
        this.gardenBadgeText.setText(String(ready));
      }
    }

    this.nextDayLabel.setText(`Next Day · ${state.dayNumber + 1} →`);
    this.redrawResultsButton();
    this.redrawNextDayButton();
    this.renderFeedbackStrip(state.lastShopFeedback);
    this.renderNavigationTabs(state);
    this.renderActiveSection(state);
    applyScreenPinnedScrollFactor(this.root);
  }

  private renderFeedbackStrip(feedback: string | null): void {
    if (!feedback) {
      this.feedbackContainer.setVisible(false);
      return;
    }
    this.feedbackText.setText(feedback);
    const w = Math.min(680, Math.max(260, this.feedbackText.width + 38));
    const h = 42;
    this.feedbackBg.clear();
    this.feedbackBg.fillStyle(0x1b0e24, 0.32);
    this.feedbackBg.fillRoundedRect(-w / 2, -h / 2 + 4, w, h, 12);
    this.feedbackBg.fillStyle(0xfff7e2, 0.98);
    this.feedbackBg.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
    this.feedbackBg.lineStyle(2.6, COLORS.PLUM_INK, 1);
    this.feedbackBg.strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
    this.feedbackText.setPosition(0, 0);
    this.feedbackContainer.setVisible(true);
  }

  // =========================================================================
  // LEFT INTEGRATED CATEGORY RAIL (GPGP-inspired tabs with active notch)
  // =========================================================================
  private renderNavigationTabs(state: RestaurantState): void {
    this.navContainer.removeAll(true);

    const repairCount = getEquipmentNeedingRepair(state.shopProgress.equipment).length;
    const startY = TRAY_TOP + 86;
    const stepY = 122;

    RAIL_TABS.forEach((tab, idx) => {
      const y = startY + idx * stepY;
      const isActive = state.activeShopTab === tab.id;
      const w = 180;
      const h = 84;
      const x = 112;

      const g = this.scene.add.graphics();
      if (isActive) {
        // Active bright cream tab with right-pointing notch crossing the divider into the shelf
        g.fillStyle(COLORS.PLUM_INK, 0.16);
        g.fillRoundedRect(-w / 2 + 2, -h / 2 + 4, w, h, 12);
        g.fillStyle(CARD_CREAM, 1);
        g.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
        g.lineStyle(3.2, COLORS.PLUM_INK, 1);
        g.strokeRoundedRect(-w / 2, -h / 2, w, h, 12);

        // Seamless pointing notch connecting rail to shelf
        const notchBaseX = RAIL_WIDTH - x - 1;
        const notchTipX = notchBaseX + 18;
        g.fillStyle(RAIL_BG, 1);
        g.fillRect(notchBaseX - 8, -17, 10, 34);
        g.fillStyle(CARD_CREAM, 1);
        g.fillTriangle(
          notchBaseX - 2,
          -14,
          notchTipX,
          0,
          notchBaseX - 2,
          14,
        );
        g.lineStyle(3.2, COLORS.PLUM_INK, 1);
        g.lineBetween(notchBaseX - 1, -15, notchTipX, 0);
        g.lineBetween(notchTipX, 0, notchBaseX - 1, 15);
      } else {
        // Inactive warm beveled plum-taupe tab
        g.fillStyle(COLORS.PLUM_INK, 0.14);
        g.fillRoundedRect(-w / 2 + 1, -h / 2 + 4, w, h, 12);
        g.fillStyle(0xcfb5a4, 1);
        g.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
        g.fillStyle(0xe8d5c7, 1);
        g.fillRoundedRect(-w / 2, -h / 2, w, h - 6, 12);
        g.lineStyle(2.6, COLORS.PLUM_INK, 0.92);
        g.strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
      }

      const icon = this.drawNavTabIcon(tab.id, -58, -2, isActive);

      const label = this.scene.add
        .text(-32, -2, tab.label, {
          fontFamily: FONTS.TITLE,
          fontSize: '18.5px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const children: Phaser.GameObjects.GameObject[] = [g, icon, label];

      // Alert count badge on Repairs ONLY when equipment genuinely requires repair
      if (tab.id === 'repairs' && repairCount > 0) {
        const badge = this.scene.add.graphics();
        badge.fillStyle(0xd94e43, 1);
        badge.fillCircle(72, -26, 13);
        badge.lineStyle(2.2, COLORS.PLUM_INK, 1);
        badge.strokeCircle(72, -26, 13);
        const badgeTxt = this.scene.add
          .text(72, -26, String(repairCount), {
            fontFamily: FONTS.TITLE,
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#FFFDF7',
            resolution: TEXT_RESOLUTION,
          })
          .setOrigin(0.5);
        children.push(badge, badgeTxt);
      }

      const hit = this.scene.add
        .zone(0, 0, w + 16, h)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      const tabContainer = this.scene.add.container(x, y, [...children, hit]);

      hit.on('pointerover', () => {
        if (!isActive) {
          tabContainer.setScale(1.03);
        }
      });
      hit.on('pointerout', () => {
        tabContainer.setScale(1);
      });
      hit.on('pointerup', () => {
        if (state.activeShopTab !== tab.id) {
          uiSound.playTap();
          this.callbacks.onSelectTab(tab.id);
        }
      });

      this.navContainer.add(tabContainer);
    });
  }

  private drawNavTabIcon(
    tabId: Exclude<ShopTabId, 'results'>,
    cx: number,
    cy: number,
    isActive: boolean,
  ): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    const accent = isActive ? 0xd97d34 : 0x7d4c49;

    if (tabId === 'upgrades') {
      // Cozy shop roof / upward house icon
      g.fillStyle(accent, 1);
      g.fillTriangle(cx, cy - 13, cx - 13, cy - 1, cx + 13, cy - 1);
      g.fillRoundedRect(cx - 9, cy - 2, 18, 13, 3);
      g.fillStyle(CARD_CREAM, 1);
      g.fillRoundedRect(cx - 3, cy + 3, 6, 8, 2);
      g.lineStyle(2, COLORS.PLUM_INK, 1);
      g.strokeTriangle(cx, cy - 13, cx - 13, cy - 1, cx + 13, cy - 1);
      g.strokeRoundedRect(cx - 9, cy - 2, 18, 13, 3);
    } else if (tabId === 'ingredients') {
      // Hand-drawn spice bowl + leaf icon
      g.fillStyle(accent, 1);
      g.fillCircle(cx, cy + 1, 10);
      g.fillStyle(RAIL_BG, 1);
      g.fillRect(cx - 12, cy - 12, 24, 12);
      g.fillStyle(0x5d9a54, 1);
      g.fillEllipse(cx + 4, cy - 5, 11, 6);
      g.lineStyle(2, COLORS.PLUM_INK, 1);
      g.strokeCircle(cx, cy + 1, 10);
      g.lineBetween(cx - 11, cy, cx + 11, cy);
    } else if (tabId === 'decorations') {
      // Cozy Bengali marigold lantern icon
      g.fillStyle(isActive ? 0xe69538 : 0x8f564c, 1);
      g.fillRoundedRect(cx - 9, cy - 8, 18, 17, 7);
      g.lineStyle(2, COLORS.PLUM_INK, 1);
      g.strokeRoundedRect(cx - 9, cy - 8, 18, 17, 7);
      g.lineBetween(cx, cy - 13, cx, cy - 8);
      g.lineBetween(cx, cy + 9, cx, cy + 13);
      g.fillStyle(0xffe79b, 1);
      g.fillCircle(cx, cy + 1, 3.5);
    } else {
      // Crisp mechanic wrench icon
      g.lineStyle(5, accent, 1);
      g.lineBetween(cx - 9, cy + 9, cx + 6, cy - 6);
      g.fillStyle(accent, 1);
      g.fillCircle(cx + 7, cy - 7, 6);
      g.fillStyle(isActive ? CARD_CREAM : 0xe8d5c7, 1);
      g.fillCircle(cx + 9, cy - 9, 3);
      g.lineStyle(2, COLORS.PLUM_INK, 1);
      g.strokeCircle(cx - 9, cy + 9, 3.5);
    }
    return g;
  }

  private renderActiveSection(state: RestaurantState): void {
    this.contentContainer.removeAll(true);

    switch (state.activeShopTab) {
      case 'results':
        this.renderResultsSection(state);
        break;
      case 'upgrades':
        this.renderUpgradesSection(state);
        break;
      case 'ingredients':
        this.renderIngredientsSection(state);
        break;
      case 'decorations':
        this.renderDecorationsSection(state);
        break;
      case 'repairs':
        this.renderRepairsSection(state);
        break;
    }
  }

  // =========================================================================
  // 1. RESULTS SECTION (Frozen completed-day financial report)
  // =========================================================================
  private renderResultsSection(state: RestaurantState): void {
    const receipt: DayReceiptSummary =
      state.lastCompletedDayReceipt ??
      getDayReceiptSummary(state.dailyStats, state.money);
    const modifiers = getActiveShopModifiers(state);

    // Left panel: Frozen Day-End Financial Receipt Card
    const cardX = SHELF_X + 34;
    const cardY = TRAY_TOP + 28;
    const cardW = 486;
    const cardH = 480;

    const card = this.scene.add.graphics();
    card.fillStyle(COLORS.PLUM_INK, 0.16);
    card.fillRoundedRect(cardX + 3, cardY + 6, cardW, cardH, 14);
    card.fillStyle(CARD_CREAM, 1);
    card.fillRoundedRect(cardX, cardY, cardW, cardH, 14);
    card.lineStyle(3, COLORS.PLUM_INK, 1);
    card.strokeRoundedRect(cardX, cardY, cardW, cardH, 14);

    // Full-width coral-terracotta header band inside receipt
    card.fillStyle(0xe06d53, 1);
    card.fillRoundedRect(cardX + 16, cardY + 16, cardW - 32, 46, 10);
    card.lineStyle(2.4, COLORS.PLUM_INK, 1);
    card.strokeRoundedRect(cardX + 16, cardY + 16, cardW - 32, 46, 10);

    const ribbonTitle = this.scene.add
      .text(
        cardX + cardW / 2,
        cardY + 39,
        `DAY ${receipt.dayNumber} FINANCIAL RECEIPT`,
        {
          fontFamily: FONTS.TITLE,
          fontSize: '20px',
          fontStyle: 'bold',
          color: '#FFFDF7',
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0.5);

    const hoursNote = this.scene.add
      .text(
        cardX + cardW / 2,
        cardY + 78,
        `Completed Shift · ${getShiftHoursLabel(modifiers.extraShiftMinutes)}`,
        {
          fontFamily: FONTS.UI,
          fontSize: '13.5px',
          fontStyle: '700',
          color: MUTED_INK,
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0.5);

    this.contentContainer.add([card, ribbonTitle, hoursNote]);

    const hasGardenSavings = receipt.gardenSavings > 0;
    const hasShiftRewards = receipt.rewardsTotal > 0;
    const rows: readonly {
      label: string;
      value: string;
      color: string;
      subtext?: string;
    }[] = [
      {
        label: 'Sales Revenue',
        value: formatTaka(receipt.salesTotal, receipt.salesTotal > 0),
        color: INCOME_GREEN,
      },
      {
        label: 'Customer Tips',
        value: formatTaka(receipt.tipsTotal, receipt.tipsTotal > 0),
        color: INCOME_GREEN,
        subtext: hasShiftRewards
          ? `★ Goals & Milestones Claimed: ${formatTaka(receipt.rewardsTotal, true)}`
          : undefined,
      },
      {
        label: 'Refunds',
        value:
          receipt.refundsTotal > 0
            ? formatTaka(-receipt.refundsTotal)
            : formatTaka(0),
        color: receipt.refundsTotal > 0 ? EXPENSE_RED : COLORS.PLUM_INK_HEX,
      },
      {
        label: hasGardenSavings ? 'Net Ingredient Expense' : 'Ingredient Costs',
        value:
          receipt.ingredientCosts > 0
            ? formatTaka(-receipt.ingredientCosts)
            : formatTaka(0),
        color: receipt.ingredientCosts > 0 ? EXPENSE_RED : COLORS.PLUM_INK_HEX,
        subtext: hasGardenSavings
          ? `Regular ${formatTaka(receipt.grossIngredientCosts)} · 🌿 Garden Saved ${formatTaka(receipt.gardenSavings, true)}`
          : undefined,
      },
      {
        label: 'Daily Shop Rent',
        value:
          receipt.operatingExpenses > 0
            ? formatTaka(-receipt.operatingExpenses)
            : formatTaka(0),
        color: receipt.operatingExpenses > 0 ? EXPENSE_RED : COLORS.PLUM_INK_HEX,
      },
    ];

    rows.forEach((row, idx) => {
      const rewardShift = hasShiftRewards && idx >= 2 ? 6 : 0;
      const gardenShift = hasGardenSavings && idx === 4 ? 8 : 0;
      const ry = cardY + 110 + idx * 44 + rewardShift + gardenShift;
      const lbl = this.scene.add
        .text(cardX + 30, ry, row.label, {
          fontFamily: FONTS.UI,
          fontSize: '18px',
          fontStyle: '700',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);
      const val = this.scene.add
        .text(cardX + cardW - 30, ry, row.value, {
          fontFamily: FONTS.TITLE,
          fontSize: '20px',
          fontStyle: 'bold',
          color: row.color,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(1, 0.5);
      this.contentContainer.add([lbl, val]);
      if (row.subtext) {
        const sub = this.scene.add
          .text(cardX + 30, ry + 18, row.subtext, {
            fontFamily: FONTS.UI,
            fontSize: '12.5px',
            fontStyle: 'bold',
            color: INCOME_GREEN,
            resolution: TEXT_RESOLUTION,
          })
          .setOrigin(0, 0.5);
        this.contentContainer.add(sub);
      }
    });

    // Dashed ledger divider
    const divY = cardY + 346;
    const div = this.scene.add.graphics();
    div.lineStyle(2.6, 0xc3adbd, 0.9);
    for (let dx = cardX + 26; dx < cardX + cardW - 26; dx += 20) {
      div.lineBetween(dx, divY, Math.min(dx + 12, cardX + cardW - 26), divY);
    }

    const isLoss = receipt.netProfit < 0;
    const profitLabel = this.scene.add
      .text(cardX + 30, divY + 42, isLoss ? 'Net Loss' : 'Net Profit', {
        fontFamily: FONTS.TITLE,
        fontSize: '24px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const profitVal = this.scene.add
      .text(cardX + cardW - 30, divY + 42, formatTaka(receipt.netProfit, true), {
        fontFamily: FONTS.TITLE,
        fontSize: '27px',
        fontStyle: 'bold',
        color: isLoss ? EXPENSE_RED : INCOME_GREEN,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(1, 0.5);

    const balanceFoot = this.scene.add
      .text(
        cardX + cardW / 2,
        cardY + cardH - 30,
        `Opening: ${formatTaka(receipt.openingBalance)}  →  Day-End: ${formatTaka(receipt.closingBalance)}`,
        {
          fontFamily: FONTS.UI,
          fontSize: '13.5px',
          fontStyle: '700',
          color: MUTED_INK,
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0.5);

    this.contentContainer.add([div, profitLabel, profitVal, balanceFoot]);

    // Right column: Shift Performance + After-Hours Wallet & Shop Status
    const rightX = cardX + cardW + 28;
    const rightW = 474;

    const kpiBox = this.scene.add.graphics();
    kpiBox.fillStyle(COLORS.PLUM_INK, 0.14);
    kpiBox.fillRoundedRect(rightX + 3, cardY + 5, rightW, 152, 14);
    kpiBox.fillStyle(CARD_CREAM, 1);
    kpiBox.fillRoundedRect(rightX, cardY, rightW, 152, 14);
    kpiBox.fillStyle(RIBBON_TINT, 1);
    kpiBox.fillRoundedRect(rightX + 2, cardY + 2, rightW - 4, 38, {
      tl: 12,
      tr: 12,
      bl: 0,
      br: 0,
    });
    kpiBox.lineStyle(2.4, COLORS.PLUM_INK, 0.9);
    kpiBox.lineBetween(rightX, cardY + 40, rightX + rightW, cardY + 40);
    kpiBox.lineStyle(3, COLORS.PLUM_INK, 1);
    kpiBox.strokeRoundedRect(rightX, cardY, rightW, 152, 14);

    const kpiTitle = this.scene.add
      .text(rightX + rightW / 2, cardY + 21, 'SHIFT PERFORMANCE', {
        fontFamily: FONTS.TITLE,
        fontSize: '15px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const kpis: readonly { label: string; value: string; color: string }[] = [
      {
        label: 'Customers',
        value: String(receipt.customersServed),
        color: COLORS.PLUM_INK_HEX,
      },
      {
        label: 'Orders OK',
        value: `${receipt.successfulOrders}/${receipt.completedOrders}`,
        color: COLORS.PLUM_INK_HEX,
      },
      {
        label: 'Satisfaction',
        value: `${receipt.averageSatisfaction}%`,
        color: receipt.averageSatisfaction >= 75 ? INCOME_GREEN : EXPENSE_RED,
      },
    ];

    this.contentContainer.add([kpiBox, kpiTitle]);
    kpis.forEach((item, idx) => {
      const cx = rightX + 80 + idx * 156;
      const valTxt = this.scene.add
        .text(cx, cardY + 84, item.value, {
          fontFamily: FONTS.TITLE,
          fontSize: '28px',
          fontStyle: 'bold',
          color: item.color,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      const lblTxt = this.scene.add
        .text(cx, cardY + 122, item.label, {
          fontFamily: FONTS.UI,
          fontSize: '13.5px',
          fontStyle: '700',
          color: MUTED_INK,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      this.contentContainer.add([valTxt, lblTxt]);
    });

    // Bottom-Right Tonight's Shop Readiness & Wallet Card
    const statusY = cardY + 174;
    const statusH = 306;
    const statusBox = this.scene.add.graphics();
    statusBox.fillStyle(COLORS.PLUM_INK, 0.14);
    statusBox.fillRoundedRect(rightX + 3, statusY + 5, rightW, statusH, 14);
    statusBox.fillStyle(CARD_CREAM, 1);
    statusBox.fillRoundedRect(rightX, statusY, rightW, statusH, 14);
    statusBox.fillStyle(RIBBON_TINT, 1);
    statusBox.fillRoundedRect(rightX + 2, statusY + 2, rightW - 4, 38, {
      tl: 12,
      tr: 12,
      bl: 0,
      br: 0,
    });
    statusBox.lineStyle(2.4, COLORS.PLUM_INK, 0.9);
    statusBox.lineBetween(rightX, statusY + 40, rightX + rightW, statusY + 40);
    statusBox.lineStyle(3, COLORS.PLUM_INK, 1);
    statusBox.strokeRoundedRect(rightX, statusY, rightW, statusH, 14);

    const walletHeading = this.scene.add
      .text(rightX + rightW / 2, statusY + 21, 'AFTER-HOURS SHOP WALLET', {
        fontFamily: FONTS.TITLE,
        fontSize: '15px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const cashBadge = this.scene.add
      .image(rightX + 52, statusY + 86, ASSET_KEYS.HUD_ICON_CASH)
      .setScale(0.52)
      .setAngle(-6);

    const walletValue = this.scene.add
      .text(rightX + 92, statusY + 86, formatTaka(state.money), {
        fontFamily: FONTS.TITLE,
        fontSize: '36px',
        fontStyle: 'bold',
        color: INCOME_GREEN,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const upgradesPurchased = Object.values(
      state.shopProgress.upgradeLevels,
    ).reduce((sum, lvl) => sum + lvl, 0);
    const ownedHelpersCount = getActiveOwnedHelpers(state).length;
    const enabledHelpersCount = getActiveEnabledHelpers(state).length;
    const unlockedSpices = state.shopProgress.unlockedIngredients.length;
    const ownedDecor = state.shopProgress.ownedDecorations.length;
    const repairsNeeded = getEquipmentNeedingRepair(
      state.shopProgress.equipment,
    ).length;

    const overviewLines = [
      `• Prep helpers: ${enabledHelpersCount}/${ownedHelpersCount} active · Upgrades: ${upgradesPurchased}`,
      `• Active kitchen ingredients: ${unlockedSpices}`,
      `• Decorations owned: ${ownedDecor}`,
      repairsNeeded > 0
        ? `• Equipment alert: ${repairsNeeded} unit${repairsNeeded === 1 ? ' needs' : 's need'} repair!`
        : '• Equipment status: All units in great shape',
    ];

    const summaryText = this.scene.add
      .text(rightX + 28, statusY + 132, overviewLines.join('\n'), {
        fontFamily: FONTS.UI,
        fontSize: '15.5px',
        fontStyle: '700',
        color: COLORS.PLUM_INK_HEX,
        lineSpacing: 8,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0);

    const tipNote = this.scene.add
      .text(
        rightX + rightW / 2,
        statusY + statusH - 26,
        `Purchases tonight never alter your Day ${receipt.dayNumber} receipt.`,
        {
          fontFamily: FONTS.UI,
          fontSize: '13px',
          fontStyle: '700',
          color: MUTED_INK,
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0.5);

    this.contentContainer.add([
      statusBox,
      walletHeading,
      cashBadge,
      walletValue,
      summaryText,
      tipNote,
    ]);
  }

  // =========================================================================
  // 2. UPGRADES SECTION (Helpers · Restaurant Improvements · Equipment & Tools)
  // =========================================================================
  private renderUpgradesSection(state: RestaurantState): void {
    const subTabs: readonly {
      readonly id: 'helpers' | 'restaurant' | 'tools';
      readonly label: string;
    }[] = [
      { id: 'helpers', label: 'Helpers' },
      { id: 'restaurant', label: 'Restaurant' },
      { id: 'tools', label: 'Equipment & Tools' },
    ];
    this.renderSubFilterStrip(subTabs, this.upgradesSubTab, (nextSub) => {
      this.upgradesSubTab = nextSub;
      this.upgradesPage = 0;
      if (this.currentState) this.renderActiveSection(this.currentState);
    });

    const perPage = 4;
    const cardW = 224;
    const cardH = 414;
    const gap = 18;
    const cardY = TRAY_TOP + 62;

    if (this.upgradesSubTab === 'helpers') {
      const totalPages = Math.max(
        1,
        Math.ceil(HELPER_CATALOG.length / perPage),
      );
      this.helpersPage = Math.max(
        0,
        Math.min(totalPages - 1, this.helpersPage),
      );
      const slice = HELPER_CATALOG.slice(
        this.helpersPage * perPage,
        this.helpersPage * perPage + perPage,
      );
      const totalRowW = slice.length * cardW + (slice.length - 1) * gap;
      const startX = SHELF_X + Math.round((SHELF_WIDTH - totalRowW) / 2);

      slice.forEach((def, idx) => {
        const x = startX + idx * (cardW + gap);
        this.renderHelperPortraitCard(state, def, x, cardY, cardW, cardH);
      });

      if (totalPages > 1) {
        this.renderShelfPager(this.helpersPage, totalPages, (nextPage) => {
          this.helpersPage = nextPage;
          if (this.currentState) this.renderActiveSection(this.currentState);
        });
      }
      return;
    }

    const filteredUpgrades = UPGRADE_CATALOG.filter(
      (item) => item.category === this.upgradesSubTab,
    );
    const totalPages = Math.max(1, Math.ceil(filteredUpgrades.length / perPage));
    this.upgradesPage = Math.max(0, Math.min(totalPages - 1, this.upgradesPage));
    const slice = filteredUpgrades.slice(
      this.upgradesPage * perPage,
      this.upgradesPage * perPage + perPage,
    );

    const totalRowW = slice.length * cardW + (slice.length - 1) * gap;
    const startX = SHELF_X + Math.round((SHELF_WIDTH - totalRowW) / 2);

    slice.forEach((def, idx) => {
      const x = startX + idx * (cardW + gap);
      this.renderUpgradePortraitCard(state, def, x, cardY, cardW, cardH);
    });

    if (totalPages > 1) {
      this.renderShelfPager(this.upgradesPage, totalPages, (nextPage) => {
        this.upgradesPage = nextPage;
        if (this.currentState) this.renderActiveSection(this.currentState);
      });
    }
  }

  private renderHelperPortraitCard(
    state: RestaurantState,
    def: HelperDefinition,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    const owned = isHelperOwned(state.shopProgress, def.id);
    const enabled = isHelperEnabled(state.shopProgress, def.id);
    const isLocked =
      !owned &&
      !isUnlockRequirementMet(
        def.unlockRequirement,
        state.dayNumber,
        state.shopProgress.unlockedIngredients,
      );
    const canAfford = !isLocked && !owned && state.money >= def.cost;

    const artH = 148;
    const ribbonH = 40;

    const g = this.scene.add.graphics();
    // Cast shadow
    g.fillStyle(COLORS.PLUM_INK, 0.16);
    g.fillRoundedRect(x + 3, y + 6, w, h, 10);
    // Card cream body
    g.fillStyle(
      isLocked ? 0xf3ece4 : enabled ? CARD_EQUIPPED_CREAM : CARD_CREAM,
      1,
    );
    g.fillRoundedRect(x, y, w, h, 10);
    // Title banner ribbon across middle
    g.fillStyle(
      isLocked
        ? 0xe4d7cc
        : enabled
          ? RIBBON_OWNED
          : owned
            ? RIBBON_EQUIPPED
            : RIBBON_TINT,
      1,
    );
    g.fillRect(x + 2, y + artH, w - 4, ribbonH);
    g.lineStyle(2.4, COLORS.PLUM_INK, isLocked ? 0.65 : 0.95);
    g.lineBetween(x, y + artH, x + w, y + artH);
    g.lineBetween(x, y + artH + ribbonH, x + w, y + artH + ribbonH);
    // Outer crisp plum-ink outline
    g.lineStyle(
      3,
      enabled ? 0x5c9145 : owned ? 0xc88224 : COLORS.PLUM_INK,
      isLocked ? 0.65 : 1,
    );
    g.strokeRoundedRect(x, y, w, h, 10);

    // Soft tinted radial backdrop behind ingredient helper artwork
    g.fillStyle(def.accentColor, isLocked ? 0.08 : 0.14);
    g.fillCircle(x + w / 2, y + 76, 48);

    this.contentContainer.add(g);

    // Recognizable hand-painted ingredient/container icon
    if (this.scene.textures.exists(def.iconKey)) {
      const icon = this.scene.add.image(x + w / 2, y + 76, def.iconKey);
      const iconScale = Math.min(114 / icon.width, 98 / icon.height);
      icon.setScale(iconScale).setAlpha(isLocked ? 0.48 : 1);
      this.contentContainer.add(icon);
    }

    // Dish-specificity badge in top-left corner when Classic-only or Doi-only
    if (def.dishScope !== 'shared') {
      const scopeTag = this.createCornerTag(
        x + 10,
        y + 18,
        def.dishScope === 'doi_fuchka' ? 'DOI' : 'CLASSIC',
        def.dishScope === 'doi_fuchka' ? 0xc95a42 : 0x5e7c52,
        true,
      );
      this.contentContainer.add(scopeTag);
    }

    // Status or unlock tag in top-right corner
    const req = def.unlockRequirement;
    const lockTagText =
      req?.type === 'dish'
        ? 'DOI DISH'
        : req?.type === 'ingredient'
          ? 'INGREDIENT'
          : req?.minDay && state.dayNumber < req.minDay
            ? `DAY ${req.minDay}`
            : 'LOCKED';
    const statusBadge = this.createCornerTag(
      x + w - 10,
      y + 18,
      isLocked ? lockTagText : enabled ? 'ON ★' : owned ? 'PAUSED' : 'HELPER',
      isLocked ? 0x8b7274 : enabled ? 0x5c9145 : owned ? 0xa37b4b : 0x7b4740,
    );
    this.contentContainer.add(statusBadge);

    // Centered Title inside ribbon
    const title = this.scene.add
      .text(x + w / 2, y + artH + ribbonH / 2, def.name, {
        fontFamily: FONTS.TITLE,
        fontSize: '15.5px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        align: 'center',
        wordWrap: { width: w - 14 },
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    // Clear functional effect headline
    const effectHeadline = isLocked
      ? def.unlockRequirement?.label ?? 'Locked'
      : def.effectLabel;

    const effectText = this.scene.add
      .text(x + w / 2, y + artH + ribbonH + 14, effectHeadline, {
        fontFamily: FONTS.UI,
        fontSize: '12.5px',
        fontStyle: '800',
        color: isLocked ? MUTED_INK : enabled ? INCOME_GREEN : ACCENT_AMBER,
        align: 'center',
        wordWrap: { width: w - 22 },
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5, 0);

    // Concise plain-language description (plus free toggle hint once owned)
    const detailCopy = owned
      ? enabled
        ? `${def.shortDescription}\nTap below to pause anytime.`
        : `${def.shortDescription}\nPaused — manual prep active.`
      : def.shortDescription;

    const descText = this.scene.add
      .text(x + w / 2, y + artH + ribbonH + 58, detailCopy, {
        fontFamily: FONTS.UI,
        fontSize: '11.5px',
        fontStyle: '600',
        color: MUTED_INK,
        align: 'center',
        wordWrap: { width: w - 24 },
        lineSpacing: 3,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5, 0);

    this.contentContainer.add([title, effectText, descText]);

    // Bottom Taka Buy Button OR Free ON/OFF Toggle Button once owned
    const btn = this.createPriceActionButton({
      x: x + w / 2,
      y: y + h - 36,
      w: w - 34,
      h: 44,
      label: isLocked
        ? def.unlockRequirement?.label ?? 'Locked'
        : owned
          ? enabled
            ? 'Active · ON'
            : 'Paused · OFF'
          : formatTaka(def.cost),
      showCashIcon: !isLocked && !owned,
      variant: isLocked
        ? 'disabled'
        : owned
          ? enabled
            ? 'toggle_on'
            : 'toggle_off'
          : canAfford
            ? 'buy'
            : 'disabled',
      onClick: () => {
        if (isLocked) return;
        uiSound.playTap();
        if (owned) {
          this.callbacks.onToggleHelper(def.id);
        } else {
          this.callbacks.onPurchaseHelper(def.id);
        }
      },
    });
    this.contentContainer.add(btn);
  }

  private renderUpgradePortraitCard(
    state: RestaurantState,
    def: UpgradeDefinition,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    const currentLevel = state.shopProgress.upgradeLevels[def.id] ?? 0;
    const maxLevel = getUpgradeMaxLevel(def.id);
    const nextTier = getNextUpgradeTier(def.id, currentLevel);
    const isLocked = !isUnlockRequirementMet(def.unlockRequirement, state.dayNumber);
    const isMaxed = !isLocked && nextTier === null;
    const canAfford = !isLocked && nextTier !== null && state.money >= nextTier.cost;

    const artH = 148;
    const ribbonH = 40;

    const g = this.scene.add.graphics();
    // Cast shadow
    g.fillStyle(COLORS.PLUM_INK, 0.16);
    g.fillRoundedRect(x + 3, y + 6, w, h, 10);
    // Card cream body
    g.fillStyle(isLocked ? 0xf3ece4 : CARD_CREAM, 1);
    g.fillRoundedRect(x, y, w, h, 10);
    // Title banner ribbon across middle
    g.fillStyle(isLocked ? 0xe4d7cc : isMaxed ? RIBBON_OWNED : RIBBON_TINT, 1);
    g.fillRect(x + 2, y + artH, w - 4, ribbonH);
    g.lineStyle(2.4, COLORS.PLUM_INK, isLocked ? 0.65 : 0.95);
    g.lineBetween(x, y + artH, x + w, y + artH);
    g.lineBetween(x, y + artH + ribbonH, x + w, y + artH + ribbonH);
    // Outer crisp plum-ink outline
    g.lineStyle(3, isMaxed ? 0x5c9145 : COLORS.PLUM_INK, isLocked ? 0.65 : 1);
    g.strokeRoundedRect(x, y, w, h, 10);

    // Level progression pips neatly tucked at bottom of illustration zone
    const pipSpacing = 18;
    const pipsStartX = x + w / 2 - ((maxLevel - 1) * pipSpacing) / 2;
    const pipY = y + artH - 13;
    for (let i = 0; i < maxLevel; i += 1) {
      g.fillStyle(i < currentLevel ? 0xeaa238 : 0xe6d6c3, 1);
      g.fillCircle(pipsStartX + i * pipSpacing, pipY, 5.2);
      g.lineStyle(1.8, COLORS.PLUM_INK, isLocked ? 0.5 : 0.95);
      g.strokeCircle(pipsStartX + i * pipSpacing, pipY, 5.2);
    }

    this.contentContainer.add(g);

    // Level or Lock badge in top-right corner of art zone
    const lvlBadge = this.createCornerTag(
      x + w - 10,
      y + 18,
      isLocked ? 'LOCKED' : isMaxed ? 'MAX' : `Lv ${currentLevel}/${maxLevel}`,
      isLocked ? 0x8b7274 : isMaxed ? 0x6ea352 : 0x7b4740,
    );
    this.contentContainer.add(lvlBadge);

    // Large centered hand-drawn illustration
    const icon = this.scene.add.image(x + w / 2, y + 72, def.iconKey);
    const iconScale = Math.min(118 / icon.width, 104 / icon.height);
    icon.setScale(iconScale).setAlpha(isLocked ? 0.55 : 1);
    this.contentContainer.add(icon);

    // Centered Title inside ribbon
    const title = this.scene.add
      .text(x + w / 2, y + artH + ribbonH / 2, def.name, {
        fontFamily: FONTS.TITLE,
        fontSize: '16px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        align: 'center',
        wordWrap: { width: w - 16 },
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    // Concise gameplay effect + description
    const effectSummary = isLocked
      ? def.unlockRequirement?.label ?? 'Locked'
      : !nextTier
        ? def.levels[def.levels.length - 1]?.effectLabel ?? 'Max level active'
        : nextTier.effectLabel;

    const effectText = this.scene.add
      .text(x + w / 2, y + artH + ribbonH + 16, effectSummary, {
        fontFamily: FONTS.UI,
        fontSize: '13px',
        fontStyle: '800',
        color: isLocked ? MUTED_INK : isMaxed ? INCOME_GREEN : ACCENT_AMBER,
        align: 'center',
        wordWrap: { width: w - 26 },
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5, 0);

    const descText = this.scene.add
      .text(x + w / 2, y + artH + ribbonH + 62, def.shortDescription, {
        fontFamily: FONTS.UI,
        fontSize: '12px',
        fontStyle: '600',
        color: MUTED_INK,
        align: 'center',
        wordWrap: { width: w - 26 },
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5, 0);

    this.contentContainer.add([title, effectText, descText]);

    // Bottom GPGP-style Price / Owned / Locked Button
    const btn = this.createPriceActionButton({
      x: x + w / 2,
      y: y + h - 36,
      w: w - 34,
      h: 44,
      label: isLocked
        ? def.unlockRequirement?.label ?? 'Locked'
        : !nextTier
          ? 'Maxed ✓'
          : formatTaka(nextTier.cost),
      showCashIcon: !isLocked && !isMaxed,
      variant: isLocked
        ? 'disabled'
        : isMaxed
          ? 'owned'
          : canAfford
            ? 'buy'
            : 'disabled',
      onClick: () => {
        if (isLocked || isMaxed) return;
        uiSound.playTap();
        this.callbacks.onPurchaseUpgrade(def.id);
      },
    });
    this.contentContainer.add(btn);
  }

  // =========================================================================
  // 3. INGREDIENTS SECTION (Playable ingredients only · Unlock vs Per-Use)
  // =========================================================================
  private renderIngredientsSection(state: RestaurantState): void {
    const filters: readonly { id: PlayableIngredientFilterId; label: string }[] = [
      { id: 'all', label: 'All Ingredients' },
      { id: 'seasonings', label: 'Spices & Oil' },
      { id: 'special', label: 'Special & Tok' },
      { id: 'garnishes', label: 'Garnishes' },
      { id: 'fuchka', label: 'Fuchka Core' },
    ];
    this.renderSubFilterStrip(
      filters,
      this.ingredientsFilter,
      (nextId) => {
        this.ingredientsFilter = nextId;
        this.ingredientsPage = 0;
        if (this.currentState) this.renderActiveSection(this.currentState);
      },
    );

    // Only display ingredients genuinely supported in our recipe & kitchen systems
    const playableItems = INGREDIENT_CATALOG.filter((item) => item.playable);
    const filtered = playableItems
      .filter(
        (item) =>
          this.ingredientsFilter === 'all' ||
          item.category === this.ingredientsFilter,
      )
      .sort((a, b) => {
        const rank = (item: ShopIngredientDefinition): number => {
          const unlocked = state.shopProgress.unlockedIngredients.includes(
            item.id as never,
          );
          const reqMet = isUnlockRequirementMet(
            item.unlockRequirement,
            state.dayNumber,
            state.shopProgress.unlockedIngredients,
          );
          if (!unlocked && reqMet) return 0;
          if (!unlocked && !reqMet) return 1;
          if (!item.starterUnlocked) return 2;
          return 3;
        };
        const rDiff = rank(a) - rank(b);
        if (rDiff !== 0) return rDiff;
        const stageDiff = (a.progressionStage ?? 0) - (b.progressionStage ?? 0);
        if (stageDiff !== 0) return stageDiff;
        return (a.unlockRequirement?.minDay ?? 1) - (b.unlockRequirement?.minDay ?? 1);
      });

    const perPage = 4;
    const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
    this.ingredientsPage = Math.max(
      0,
      Math.min(totalPages - 1, this.ingredientsPage),
    );
    const slice = filtered.slice(
      this.ingredientsPage * perPage,
      this.ingredientsPage * perPage + perPage,
    );

    const cardW = 224;
    const cardH = 414;
    const gap = 18;
    const totalRowW = slice.length * cardW + (slice.length - 1) * gap;
    const startX = SHELF_X + Math.round((SHELF_WIDTH - totalRowW) / 2);
    const cardY = TRAY_TOP + 62;

    slice.forEach((def, idx) => {
      const x = startX + idx * (cardW + gap);
      this.renderIngredientPortraitCard(state, def, x, cardY, cardW, cardH);
    });

    if (totalPages > 1) {
      this.renderShelfPager(this.ingredientsPage, totalPages, (nextPage) => {
        this.ingredientsPage = nextPage;
        if (this.currentState) this.renderActiveSection(this.currentState);
      });
    }
  }

  private renderIngredientPortraitCard(
    state: RestaurantState,
    def: ShopIngredientDefinition,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    const isUnlocked = state.shopProgress.unlockedIngredients.includes(
      def.id as never,
    );
    const isLocked =
      !isUnlocked &&
      !isUnlockRequirementMet(
        def.unlockRequirement,
        state.dayNumber,
        state.shopProgress.unlockedIngredients,
      );
    const isBundledWithDoi =
      def.id === 'tamarind_chutney' && def.unlockCost === 0;
    const canAfford =
      !isUnlocked && !isLocked && !isBundledWithDoi && state.money >= def.unlockCost;
    const artH = 148;
    const ribbonH = 40;

    const g = this.scene.add.graphics();
    g.fillStyle(COLORS.PLUM_INK, 0.16);
    g.fillRoundedRect(x + 3, y + 6, w, h, 10);
    g.fillStyle(isLocked ? 0xf3ece4 : CARD_CREAM, 1);
    g.fillRoundedRect(x, y, w, h, 10);
    g.fillStyle(
      isLocked ? 0xe4d7cc : isUnlocked ? RIBBON_OWNED : RIBBON_TINT,
      1,
    );
    g.fillRect(x + 2, y + artH, w - 4, ribbonH);
    g.lineStyle(2.4, COLORS.PLUM_INK, isLocked ? 0.65 : 0.95);
    g.lineBetween(x, y + artH, x + w, y + artH);
    g.lineBetween(x, y + artH + ribbonH, x + w, y + artH + ribbonH);
    g.lineStyle(
      3,
      isUnlocked ? 0x62964a : COLORS.PLUM_INK,
      isLocked ? 0.65 : 1,
    );
    g.strokeRoundedRect(x, y, w, h, 10);
    this.contentContainer.add(g);

    // Top-right corner tag: DAY X / DOI DISH / NEW DISH / +৳bonus / CORE / UNLOCKED
    const req = def.unlockRequirement;
    const dayNotMet = Boolean(req?.minDay && state.dayNumber < req.minDay);
    const tagText = isLocked
      ? dayNotMet
        ? `DAY ${req?.minDay ?? 2}`
        : 'DOI DISH'
      : !isUnlocked
        ? def.unlocksDish === 'doi_fuchka'
          ? 'NEW DISH'
          : def.menuBonus > 0
            ? `+${formatTaka(def.menuBonus)}/order`
            : 'DOI DISH'
        : def.starterUnlocked
          ? 'CORE'
          : isBundledWithDoi
            ? 'INCLUDED'
            : 'UNLOCKED';
    const tagColor = isLocked
      ? 0x8b7274
      : !isUnlocked
        ? def.unlocksDish === 'doi_fuchka'
          ? 0xc95a42
          : 0xd66b3a
        : def.starterUnlocked
          ? 0x7b5649
          : 0x63984d;
    this.contentContainer.add(
      this.createCornerTag(x + w - 10, y + 18, tagText, tagColor),
    );

    // Appetizing centered ingredient illustration (positioned with clear headroom under corner tag)
    if (def.iconKey) {
      const img = this.scene.add.image(x + w / 2, y + 88, def.iconKey);
      const scale = Math.min(120 / img.width, 100 / img.height);
      img.setScale(scale).setAlpha(isLocked ? 0.55 : 1);
      this.contentContainer.add(img);
    }

    // Centered Title inside ribbon
    const title = this.scene.add
      .text(x + w / 2, y + artH + ribbonH / 2, def.name, {
        fontFamily: FONTS.TITLE,
        fontSize: '15.5px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        align: 'center',
        wordWrap: { width: w - 14 },
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    // Short appetizing description
    const desc = this.scene.add
      .text(x + w / 2, y + artH + ribbonH + 12, def.subtitle, {
        fontFamily: FONTS.UI,
        fontSize: '12px',
        fontStyle: '600',
        color: MUTED_INK,
        align: 'center',
        wordWrap: { width: w - 22 },
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5, 0);

    const cardNodes: Phaser.GameObjects.GameObject[] = [title, desc];

    // Recipe unlock highlight for specialty ingredients
    if (def.recipeUnlockName) {
      const recipeTxt = this.scene.add
        .text(
          x + w / 2,
          y + h - 116,
          `Recipe: ${def.recipeUnlockName}`,
          {
            fontFamily: FONTS.UI,
            fontSize: '11.5px',
            fontStyle: '800',
            color: isLocked ? MUTED_INK : ACCENT_AMBER,
            align: 'center',
            wordWrap: { width: w - 20 },
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(0.5);
      cardNodes.push(recipeTxt);
    }

    // Clear per-use kitchen consumption cost distinction
    const usagePill = this.scene.add.graphics();
    usagePill.fillStyle(0xf5e9d9, 1);
    usagePill.fillRoundedRect(x + 18, y + h - 98, w - 36, 25, 8);
    usagePill.lineStyle(1.6, COLORS.PLUM_INK, 0.45);
    usagePill.strokeRoundedRect(x + 18, y + h - 98, w - 36, 25, 8);

    const usageTxt = this.scene.add
      .text(x + w / 2, y + h - 85.5, `Shift usage: ${formatTaka(def.usageCost)} / use`, {
        fontFamily: FONTS.UI,
        fontSize: '11.5px',
        fontStyle: '800',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    cardNodes.push(usagePill, usageTxt);
    this.contentContainer.add(cardNodes);

    const lockLabel = isBundledWithDoi
      ? 'With Doi Fuchka'
      : dayNotMet && req?.minDay
        ? `Unlocks Day ${req.minDay}`
        : req?.requiresDish === 'doi_fuchka'
          ? 'Needs Doi Fuchka'
          : 'Locked';

    const btn = this.createPriceActionButton({
      x: x + w / 2,
      y: y + h - 38,
      w: w - 34,
      h: 46,
      label: isUnlocked
        ? 'In Kitchen ✓'
        : isLocked || isBundledWithDoi
          ? lockLabel
          : formatTaka(def.unlockCost),
      showCashIcon: !isUnlocked && !isLocked && !isBundledWithDoi,
      variant: isUnlocked ? 'owned' : canAfford ? 'buy' : 'disabled',
      onClick: () => {
        if (isUnlocked || isLocked || isBundledWithDoi) return;
        uiSound.playTap();
        this.callbacks.onPurchaseIngredient(def.id);
      },
    });
    this.contentContainer.add(btn);
  }

  // =========================================================================
  // 4. DECORATIONS SECTION (Visual collectible previews + Collections + Live Buy/Equip)
  // =========================================================================
  private renderDecorationsSection(state: RestaurantState): void {
    this.renderSubFilterStrip(
      DECORATION_CATEGORIES,
      this.decorationsCategory,
      (nextCat) => {
        this.decorationsCategory = nextCat;
        this.decorationsPage = 0;
        if (this.currentState) this.renderActiveSection(this.currentState);
      },
    );

    if (this.callbacks.onOpenLiveDecorate) {
      const btnW = 224;
      const btnH = 36;
      const btnX = SHELF_X + SHELF_WIDTH - btnW / 2 - 20;
      const btnY = TRAY_TOP + 31;

      const bg = this.scene.add.graphics();
      bg.fillStyle(COLORS.PLUM_INK, 0.18);
      bg.fillRoundedRect(-btnW / 2 + 1, -btnH / 2 + 3, btnW, btnH, 10);
      bg.fillStyle(0x1a6b48, 1);
      bg.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 10);
      bg.fillStyle(0x2c8c61, 0.42);
      bg.fillRoundedRect(-btnW / 2 + 3, -btnH / 2 + 3, btnW - 6, 10, 5);
      bg.lineStyle(2.4, COLORS.PLUM_INK, 1);
      bg.strokeRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 10);

      const label = this.scene.add
        .text(0, 0, 'Decorate Room Live →', {
          fontFamily: FONTS.TITLE,
          fontSize: '14.5px',
          fontStyle: 'bold',
          color: '#FFFDF7',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const hit = this.scene.add
        .zone(0, 0, btnW, btnH)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        uiSound.playTap();
        this.callbacks.onOpenLiveDecorate?.();
      });

      const cta = this.scene.add.container(btnX, btnY, [bg, label, hit]);
      this.contentContainer.add(cta);
    }

    const allItems = getDecorationsByCategory(this.decorationsCategory);
    const perPage = 3;
    const totalPages = Math.max(1, Math.ceil(allItems.length / perPage));
    this.decorationsPage = Math.max(
      0,
      Math.min(totalPages - 1, this.decorationsPage),
    );
    const items = allItems.slice(
      this.decorationsPage * perPage,
      this.decorationsPage * perPage + perPage,
    );

    const cardW = 306;
    const cardH = totalPages > 1 ? 412 : 424;
    const gap = 20;
    const totalRowW = items.length * cardW + (items.length - 1) * gap;
    const startX = SHELF_X + Math.round((SHELF_WIDTH - totalRowW) / 2);
    const cardY = TRAY_TOP + 62;

    items.forEach((def, idx) => {
      const x = startX + idx * (cardW + gap);
      const isOwned = state.shopProgress.ownedDecorations.includes(def.id);
      const isEquipped =
        state.shopProgress.equippedDecorations[def.category] === def.id;
      const isLocked =
        !isOwned && !isUnlockRequirementMet(def.unlockRequirement, state.dayNumber);
      const canAfford = !isOwned && !isLocked && state.money >= def.cost;
      const collectionMeta = DECORATION_COLLECTIONS[def.collection];

      const artH = 186;
      const ribbonH = 44;

      const g = this.scene.add.graphics();
      g.fillStyle(COLORS.PLUM_INK, 0.16);
      g.fillRoundedRect(x + 3, cardY + 6, cardW, cardH, 12);
      g.fillStyle(
        isLocked ? 0xf3ece4 : isEquipped ? CARD_EQUIPPED_CREAM : CARD_CREAM,
        1,
      );
      g.fillRoundedRect(x, cardY, cardW, cardH, 12);

      // Soft warm showcase backdrop inside top preview area
      g.fillStyle(0xf5e9d9, isLocked ? 0.5 : 0.72);
      g.fillRoundedRect(x + 12, cardY + 12, cardW - 24, artH - 22, 10);
      g.lineStyle(1.8, COLORS.PLUM_INK, 0.25);
      g.strokeRoundedRect(x + 12, cardY + 12, cardW - 24, artH - 22, 10);

      // Title banner ribbon across middle
      const ribbonColor = isLocked
        ? 0xe4d7cc
        : isEquipped
          ? RIBBON_EQUIPPED
          : isOwned
            ? RIBBON_OWNED
            : RIBBON_TINT;
      g.fillStyle(ribbonColor, 1);
      g.fillRect(x + 2, cardY + artH, cardW - 4, ribbonH);
      g.lineStyle(2.4, COLORS.PLUM_INK, isLocked ? 0.65 : 0.95);
      g.lineBetween(x, cardY + artH, x + cardW, cardY + artH);
      g.lineBetween(x, cardY + artH + ribbonH, x + cardW, cardY + artH + ribbonH);

      // Card border (golden amber glow when equipped!)
      g.lineStyle(
        isEquipped ? 3.6 : 3,
        isEquipped ? 0xc88224 : COLORS.PLUM_INK,
        isLocked ? 0.65 : 1,
      );
      g.strokeRoundedRect(x, cardY, cardW, cardH, 12);
      this.contentContainer.add(g);

      // Illustrated decoration preview object (positioned with clean breathing room below corner pills)
      if (def.previewKey) {
        const preview = this.scene.add.image(
          x + cardW / 2,
          cardY + artH / 2 + 12,
          def.previewKey,
        );
        const scale = Math.min(
          (cardW - 60) / preview.width,
          (artH - 58) / preview.height,
        );
        preview.setScale(scale).setAlpha(isLocked ? 0.55 : 1);
        this.contentContainer.add(preview);
      }

      // Top-left collection badge (Maple Row / Dhaka Heritage / After Rain)
      const collectionTag = this.createCornerTag(
        x + 18,
        cardY + 28,
        collectionMeta.shortLabel,
        collectionMeta.accentColor,
        true,
      );
      this.contentContainer.add(collectionTag);

      // Top-right status ribbon (LOCKED / EQUIPPED / OWNED)
      if (isLocked || isEquipped || isOwned) {
        const statusTag = this.createCornerTag(
          x + cardW - 18,
          cardY + 28,
          isLocked ? 'LOCKED' : isEquipped ? 'EQUIPPED' : 'OWNED',
          isLocked ? 0x8b7274 : isEquipped ? 0x62964a : 0xd69634,
        );
        this.contentContainer.add(statusTag);
      }

      // Centered Title inside ribbon
      const title = this.scene.add
        .text(x + cardW / 2, cardY + artH + ribbonH / 2, def.name, {
          fontFamily: FONTS.TITLE,
          fontSize: '17.5px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          align: 'center',
          wordWrap: { width: cardW - 22 },
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const spotNote = this.scene.add
        .text(
          x + cardW / 2,
          cardY + artH + ribbonH + 14,
          `${DECORATION_SPOT_LABELS[def.category]} · ${collectionMeta.name}`,
          {
            fontFamily: FONTS.UI,
            fontSize: '11.5px',
            fontStyle: '800',
            color: ACCENT_AMBER,
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(0.5, 0);

      const desc = this.scene.add
        .text(x + cardW / 2, cardY + artH + ribbonH + 34, def.description, {
          fontFamily: FONTS.UI,
          fontSize: '13px',
          fontStyle: '600',
          color: MUTED_INK,
          align: 'center',
          wordWrap: { width: cardW - 34 },
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5, 0);

      this.contentContainer.add([title, spotNote, desc]);

      const btn = this.createPriceActionButton({
        x: x + cardW / 2,
        y: cardY + cardH - 36,
        w: Math.min(220, cardW - 44),
        h: 46,
        label: isLocked
          ? def.unlockRequirement?.label ?? 'Locked'
          : isEquipped
            ? 'Equipped ✓'
            : isOwned
              ? 'Equip'
              : formatTaka(def.cost),
        showCashIcon: !isOwned && !isLocked,
        variant: isLocked
          ? 'disabled'
          : isEquipped
            ? 'owned'
            : isOwned
              ? 'equip'
              : canAfford
                ? 'buy'
                : 'disabled',
        onClick: () => {
          if (isLocked || isEquipped) return;
          uiSound.playTap();
          if (isOwned) {
            this.callbacks.onEquipDecoration(def.id);
          } else {
            this.callbacks.onPurchaseDecoration(def.id);
          }
        },
      });
      this.contentContainer.add(btn);
    });

    if (totalPages > 1) {
      this.renderShelfPager(this.decorationsPage, totalPages, (nextPage) => {
        this.decorationsPage = nextPage;
        if (this.currentState) this.renderActiveSection(this.currentState);
      });
    }
  }

  // =========================================================================
  // 5. REPAIRS SECTION (Illustrated healthy state + tall equipment cards)
  // =========================================================================
  private renderRepairsSection(state: RestaurantState): void {
    const needingRepair = getEquipmentNeedingRepair(
      state.shopProgress.equipment,
    );
    const allHealthy = needingRepair.length === 0;

    // Top Illustrated Maintenance Status Banner
    const bannerX = SHELF_X + 36;
    const bannerY = TRAY_TOP + 24;
    const bannerW = SHELF_WIDTH - 72;
    const bannerH = allHealthy ? 104 : 64;

    const bannerG = this.scene.add.graphics();
    bannerG.fillStyle(COLORS.PLUM_INK, 0.14);
    bannerG.fillRoundedRect(bannerX + 2, bannerY + 4, bannerW, bannerH, 12);
    bannerG.fillStyle(allHealthy ? 0xf3f9ec : 0xfeeae2, 1);
    bannerG.fillRoundedRect(bannerX, bannerY, bannerW, bannerH, 12);
    bannerG.lineStyle(2.8, allHealthy ? 0x5c943e : 0xc95542, 1);
    bannerG.strokeRoundedRect(bannerX, bannerY, bannerW, bannerH, 12);
    this.contentContainer.add(bannerG);

    if (allHealthy) {
      // Charming hand-drawn wrench & sparkle checkmark emblem
      const emblem = this.scene.add.image(
        bannerX + 64,
        bannerY + bannerH / 2,
        ASSET_KEYS.SHOP_REPAIR_ALL_HEALTHY,
      );
      const scale = Math.min(80 / emblem.width, 80 / emblem.height);
      emblem.setScale(scale);

      const heading = this.scene.add
        .text(
          bannerX + 120,
          bannerY + 34,
          'Kitchen & Counter Are Spotless!',
          {
            fontFamily: FONTS.TITLE,
            fontSize: '22px',
            fontStyle: 'bold',
            color: INCOME_GREEN,
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(0, 0.5);

      const sub = this.scene.add
        .text(
          bannerX + 120,
          bannerY + 68,
          'All equipment is in great condition — no repairs are needed tonight.',
          {
            fontFamily: FONTS.UI,
            fontSize: '14.5px',
            fontStyle: '700',
            color: COLORS.PLUM_INK_HEX,
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(0, 0.5);

      this.contentContainer.add([emblem, heading, sub]);
    } else {
      const alertTxt = this.scene.add
        .text(
          bannerX + bannerW / 2,
          bannerY + bannerH / 2,
          `! ${needingRepair.length} equipment unit${needingRepair.length > 1 ? 's' : ''} showing wear from service — repair now to avoid penalties tomorrow.`,
          {
            fontFamily: FONTS.UI,
            fontSize: '15.5px',
            fontStyle: '800',
            color: EXPENSE_RED,
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(0.5);
      this.contentContainer.add(alertTxt);
    }

    // 3 Tall Portrait Equipment Cards side-by-side
    const cardW = 306;
    const cardH = allHealthy ? 364 : 404;
    const gap = 20;
    const totalRowW =
      EQUIPMENT_CATALOG.length * cardW + (EQUIPMENT_CATALOG.length - 1) * gap;
    const startX = SHELF_X + Math.round((SHELF_WIDTH - totalRowW) / 2);
    const cardY = bannerY + bannerH + 22;

    EQUIPMENT_CATALOG.forEach((def, idx) => {
      const entry = state.shopProgress.equipment[def.id];
      const cond = entry?.condition ?? 100;
      const needsRepair = isEquipmentNeedingRepair(entry);
      const canAfford = needsRepair && state.money >= def.repairCost;

      const x = startX + idx * (cardW + gap);
      const artH = allHealthy ? 132 : 148;
      const ribbonH = 42;

      const g = this.scene.add.graphics();
      g.fillStyle(COLORS.PLUM_INK, 0.16);
      g.fillRoundedRect(x + 3, cardY + 6, cardW, cardH, 12);
      g.fillStyle(needsRepair ? 0xfff5f0 : CARD_CREAM, 1);
      g.fillRoundedRect(x, cardY, cardW, cardH, 12);
      g.fillStyle(needsRepair ? RIBBON_ALERT : RIBBON_OWNED, 1);
      g.fillRect(x + 2, cardY + artH, cardW - 4, ribbonH);
      g.lineStyle(2.4, COLORS.PLUM_INK, 0.95);
      g.lineBetween(x, cardY + artH, x + cardW, cardY + artH);
      g.lineBetween(x, cardY + artH + ribbonH, x + cardW, cardY + artH + ribbonH);
      g.lineStyle(3, needsRepair ? 0xc95542 : COLORS.PLUM_INK, 1);
      g.strokeRoundedRect(x, cardY, cardW, cardH, 12);

      // Condition bar inside lower-middle area
      const barW = cardW - 96;
      const barH = 14;
      const barX = x + 24;
      const barY = cardY + artH + ribbonH + 18;
      g.fillStyle(0xe5d6c2, 1);
      g.fillRoundedRect(barX, barY, barW, barH, 7);
      const fillColor =
        cond >= 70 ? 0x7cb25a : cond >= 50 ? 0xe5ae46 : 0xd94e43;
      g.fillStyle(fillColor, 1);
      g.fillRoundedRect(barX, barY, Math.max(10, (barW * cond) / 100), barH, 7);
      g.lineStyle(1.8, COLORS.PLUM_INK, 0.9);
      g.strokeRoundedRect(barX, barY, barW, barH, 7);

      this.contentContainer.add(g);

      // Equipment illustration
      const icon = this.scene.add.image(
        x + cardW / 2,
        cardY + artH / 2,
        def.iconKey,
      );
      const scale = Math.min(110 / icon.width, (artH - 26) / icon.height);
      icon.setScale(scale);
      this.contentContainer.add(icon);

      if (needsRepair) {
        this.contentContainer.add(
          this.createCornerTag(x + cardW - 12, cardY + 20, 'NEEDS REPAIR', 0xd94e43),
        );
      }

      const nameTxt = this.scene.add
        .text(x + cardW / 2, cardY + artH + ribbonH / 2, def.name, {
          fontFamily: FONTS.TITLE,
          fontSize: '17.5px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const pctTxt = this.scene.add
        .text(barX + barW + 10, barY + barH / 2, `${cond}%`, {
          fontFamily: FONTS.TITLE,
          fontSize: '15.5px',
          fontStyle: 'bold',
          color: needsRepair ? EXPENSE_RED : INCOME_GREEN,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const detailLine = needsRepair
        ? `${def.wornIssueTitle}.\n${def.wornConsequence}`
        : def.healthyDescription;

      const detailTxt = this.scene.add
        .text(x + cardW / 2, barY + 28, detailLine, {
          fontFamily: FONTS.UI,
          fontSize: '13px',
          fontStyle: '700',
          color: needsRepair ? EXPENSE_RED : MUTED_INK,
          align: 'center',
          wordWrap: { width: cardW - 36 },
          lineSpacing: 4,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5, 0);

      this.contentContainer.add([nameTxt, pctTxt, detailTxt]);

      const btn = this.createPriceActionButton({
        x: x + cardW / 2,
        y: cardY + cardH - 36,
        w: cardW - 54,
        h: 46,
        label: needsRepair ? `Repair · ${formatTaka(def.repairCost)}` : 'Good Shape ✓',
        showCashIcon: needsRepair,
        variant: needsRepair ? (canAfford ? 'repair' : 'disabled') : 'owned',
        onClick: () => {
          if (!needsRepair) return;
          uiSound.playTap();
          this.callbacks.onRepairEquipment(def.id);
        },
      });
      this.contentContainer.add(btn);
    });
  }

  // =========================================================================
  // SHARED ILLUSTRATED UI HELPERS
  // =========================================================================
  private createShopkeeperAvatarBadge(
    x: number,
    y: number,
    size: number,
  ): Phaser.GameObjects.Container {
    const cx = x + size / 2;
    const cy = y + size / 2;
    const g = this.scene.add.graphics();
    g.fillStyle(0x180b22, 0.4);
    g.fillRoundedRect(-size / 2, -size / 2 + 4, size, size, 11);
    g.fillStyle(0xfff5e4, 1);
    g.fillRoundedRect(-size / 2, -size / 2, size, size, 11);
    g.lineStyle(3, NIGHT_PLAQUE_BORDER, 1);
    g.strokeRoundedRect(-size / 2, -size / 2, size, size, 11);

    const mascot = this.scene.add.image(0, 2, ASSET_KEYS.TITLE_MASCOT_MAMA);
    const scale = Math.min((size - 10) / mascot.width, (size - 8) / mascot.height);
    mascot.setScale(scale);

    return this.scene.add.container(cx, cy, [g, mascot]);
  }

  private createCornerTag(
    anchorX: number,
    centerY: number,
    text: string,
    fillColor: number,
    alignLeft = false,
  ): Phaser.GameObjects.Container {
    const lbl = this.scene.add
      .text(0, 0, text, {
        fontFamily: FONTS.TITLE,
        fontSize: '11.5px',
        fontStyle: 'bold',
        color: '#FFFDF7',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const w = Math.max(58, lbl.width + 16);
    const h = 23;
    const bg = this.scene.add.graphics();
    bg.fillStyle(fillColor, 1);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 7);
    bg.lineStyle(1.8, COLORS.PLUM_INK, 0.95);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 7);
    const cx = alignLeft ? anchorX + w / 2 : anchorX - w / 2;
    return this.scene.add.container(cx, centerY, [bg, lbl]);
  }

  private renderSubFilterStrip<T extends string>(
    items: readonly { readonly id: T; readonly label: string }[],
    activeId: T,
    onSelect: (id: T) => void,
  ): void {
    const y = TRAY_TOP + 31;
    // Pre-measure total width so sub-tabs sit cleanly centered over the shelf
    const widths = items.map((item) => Math.max(96, item.label.length * 9 + 30));
    const gap = 10;
    const totalW =
      widths.reduce((sum, w) => sum + w, 0) + (items.length - 1) * gap;
    let cursorX = SHELF_X + Math.round((SHELF_WIDTH - totalW) / 2);

    items.forEach((item, idx) => {
      const isActive = item.id === activeId;
      const w = widths[idx] ?? 100;
      const h = 34;

      const bg = this.scene.add.graphics();
      bg.fillStyle(COLORS.PLUM_INK, 0.14);
      bg.fillRoundedRect(-w / 2 + 1, -h / 2 + 3, w, h, 10);
      bg.fillStyle(isActive ? 0x6f3e3b : 0xf6eadc, 1);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
      bg.lineStyle(2.4, COLORS.PLUM_INK, 1);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);

      const label = this.scene.add
        .text(0, 0, item.label, {
          fontFamily: FONTS.TITLE,
          fontSize: '14.5px',
          fontStyle: 'bold',
          color: isActive ? '#FFFDF7' : COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const hit = this.scene.add
        .zone(0, 0, w, h)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      const chip = this.scene.add.container(cursorX + w / 2, y, [bg, label, hit]);

      hit.on('pointerover', () => {
        if (!isActive) chip.setScale(1.03);
      });
      hit.on('pointerout', () => chip.setScale(1));
      hit.on('pointerup', () => {
        if (!isActive) {
          uiSound.playTap();
          onSelect(item.id);
        }
      });

      this.contentContainer.add(chip);
      cursorX += w + gap;
    });
  }

  private renderShelfPager(
    pageIndex: number,
    totalPages: number,
    onChangePage: (next: number) => void,
  ): void {
    const centerX = SHELF_X + SHELF_WIDTH / 2;
    const y = TRAY_BOTTOM - 26;

    const prevBtn = this.createPriceActionButton({
      x: centerX - 114,
      y,
      w: 94,
      h: 34,
      label: '‹ Prev',
      showCashIcon: false,
      variant: pageIndex > 0 ? 'equip' : 'disabled',
      onClick: () => {
        if (pageIndex > 0) {
          uiSound.playTap();
          onChangePage(pageIndex - 1);
        }
      },
    });

    // Tactile page indicator dots
    const dotsG = this.scene.add.graphics();
    const dotSpacing = 18;
    const startDotX = centerX - ((totalPages - 1) * dotSpacing) / 2;
    for (let i = 0; i < totalPages; i += 1) {
      const dx = startDotX + i * dotSpacing;
      const active = i === pageIndex;
      dotsG.fillStyle(active ? 0x6f3e3b : 0xf6eadc, 1);
      dotsG.fillCircle(dx, y, active ? 6.5 : 5);
      dotsG.lineStyle(2, COLORS.PLUM_INK, 0.9);
      dotsG.strokeCircle(dx, y, active ? 6.5 : 5);
    }

    const nextBtn = this.createPriceActionButton({
      x: centerX + 114,
      y,
      w: 94,
      h: 34,
      label: 'Next ›',
      showCashIcon: false,
      variant: pageIndex < totalPages - 1 ? 'equip' : 'disabled',
      onClick: () => {
        if (pageIndex < totalPages - 1) {
          uiSound.playTap();
          onChangePage(pageIndex + 1);
        }
      },
    });

    this.contentContainer.add([prevBtn, dotsG, nextBtn]);
  }

  private createPriceActionButton(opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    label: string;
    showCashIcon: boolean;
    variant:
      | 'buy'
      | 'equip'
      | 'repair'
      | 'owned'
      | 'disabled'
      | 'toggle_on'
      | 'toggle_off';
    onClick: () => void;
  }): Phaser.GameObjects.Container {
    const { x, y, w, h, label, showCashIcon, variant, onClick } = opts;
    const hw = w / 2;
    const hh = h / 2;
    const palette: Record<
      typeof variant,
      { face: number; bevel: number; text: string }
    > = {
      buy: { face: 0xf4e8dc, bevel: 0xd8c3b1, text: COLORS.PLUM_INK_HEX },
      equip: { face: 0xf5c969, bevel: 0xcf9b36, text: COLORS.PLUM_INK_HEX },
      repair: { face: 0xe87b56, bevel: 0xbe5536, text: '#FFFDF7' },
      owned: { face: 0xe3f1da, bevel: 0xc2d8b4, text: INCOME_GREEN },
      toggle_on: { face: 0x7cb563, bevel: 0x568940, text: '#FFFDF7' },
      toggle_off: { face: 0xefe1cc, bevel: 0xcbb69b, text: COLORS.PLUM_INK_HEX },
      disabled: { face: 0xe6dcd1, bevel: 0xcabca9, text: '#8C7476' },
    };

    const colors = palette[variant];
    const bg = this.scene.add.graphics();
    const draw = (pressed: boolean): void => {
      const py = pressed ? 2 : 0;
      bg.clear();
      if (!pressed && variant !== 'disabled' && variant !== 'owned') {
        bg.fillStyle(COLORS.PLUM_INK, 0.16);
        bg.fillRoundedRect(-hw + 1, -hh + 3, w, h, 10);
      }
      bg.fillStyle(colors.bevel, 1);
      bg.fillRoundedRect(-hw, -hh + py, w, h, 10);
      bg.fillStyle(colors.face, 1);
      bg.fillRoundedRect(-hw, -hh + py, w, h - 5, 10);
      bg.lineStyle(2.5, COLORS.PLUM_INK, variant === 'disabled' ? 0.55 : 1);
      bg.strokeRoundedRect(-hw, -hh + py, w, h, 10);
    };
    draw(false);

    const children: Phaser.GameObjects.GameObject[] = [bg];

    const txt = this.scene.add
      .text(showCashIcon ? 14 : 0, -2, label, {
        fontFamily: FONTS.TITLE,
        fontSize: h <= 36 ? '14.5px' : '16.5px',
        fontStyle: 'bold',
        color: colors.text,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    let cashImg: Phaser.GameObjects.Image | null = null;
    if (showCashIcon) {
      cashImg = this.scene.add
        .image(-txt.width / 2 - 6, -2, ASSET_KEYS.HUD_ICON_CASH)
        .setScale(0.32)
        .setAngle(-6)
        .setAlpha(variant === 'disabled' ? 0.55 : 1);
      children.push(cashImg);
    }
    children.push(txt);

    const container = this.scene.add.container(x, y, children);
    const interactive =
      variant === 'buy' ||
      variant === 'equip' ||
      variant === 'repair' ||
      variant === 'toggle_on' ||
      variant === 'toggle_off';

    if (interactive) {
      const hit = this.scene.add
        .zone(0, 0, w, h)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      container.add(hit);

      hit.on('pointerover', () => container.setScale(1.03));
      hit.on('pointerout', () => {
        container.setScale(1);
        draw(false);
        txt.setY(-2);
        cashImg?.setY(-2);
      });
      hit.on('pointerdown', () => {
        draw(true);
        txt.setY(0);
        cashImg?.setY(0);
      });
      hit.on('pointerup', () => {
        draw(false);
        txt.setY(-2);
        cashImg?.setY(-2);
        container.setScale(1);
        onClick();
      });
    }

    return container;
  }

  private bindResultsButton(): void {
    this.resultsHit.on('pointerover', () => {
      if (!this.isOpen) return;
      this.isResultsHovered = true;
      this.redrawResultsButton();
      this.resultsButton.setScale(1.03);
    });
    this.resultsHit.on('pointerout', () => {
      this.isResultsHovered = false;
      this.isResultsPressed = false;
      this.redrawResultsButton();
      this.resultsButton.setScale(1);
    });
    this.resultsHit.on('pointerdown', () => {
      if (!this.isOpen) return;
      this.isResultsPressed = true;
      this.redrawResultsButton();
      this.resultsButton.setScale(0.97);
    });
    this.resultsHit.on('pointerup', () => {
      if (!this.isOpen || !this.isResultsPressed) return;
      this.isResultsPressed = false;
      this.redrawResultsButton();
      this.resultsButton.setScale(1);
      if (this.currentState?.activeShopTab !== 'results') {
        uiSound.playTap();
        this.callbacks.onSelectTab('results');
      }
    });
  }

  private redrawResultsButton(): void {
    const isResultsActive = this.currentState?.activeShopTab === 'results';
    const w = 214;
    const h = 56;
    const hw = w / 2;
    const hh = h / 2;
    const py = this.isResultsPressed ? 2.5 : 0;

    const faceFill = isResultsActive
      ? 0xf7cf74
      : this.isResultsPressed
        ? 0xd6968b
        : this.isResultsHovered
          ? 0xf1b9ae
          : 0xe8a89d;
    const bevelFill = isResultsActive ? 0xd4a03c : 0xc27c71;

    this.resultsBg.clear();
    if (!this.isResultsPressed) {
      this.resultsBg.fillStyle(0x1f1126, 0.36);
      this.resultsBg.fillRoundedRect(-hw + 2, -hh + 5, w, h, 12);
    }
    this.resultsBg.fillStyle(bevelFill, 1);
    this.resultsBg.fillRoundedRect(-hw, -hh + py, w, h, 12);
    this.resultsBg.fillStyle(faceFill, 1);
    this.resultsBg.fillRoundedRect(-hw, -hh + py, w, h - 6, 12);
    this.resultsBg.lineStyle(3.2, COLORS.PLUM_INK, 1);
    this.resultsBg.strokeRoundedRect(-hw, -hh + py, w, h, 12);
    this.resultsLabel.setY(-2 + py);
  }

  private bindNextDayButton(): void {
    this.nextDayHit.on('pointerover', () => {
      if (!this.isOpen) return;
      this.isNextHovered = true;
      this.redrawNextDayButton();
      this.nextDayButton.setScale(1.03);
    });
    this.nextDayHit.on('pointerout', () => {
      this.isNextHovered = false;
      this.isNextPressed = false;
      this.redrawNextDayButton();
      this.nextDayButton.setScale(1);
    });
    this.nextDayHit.on('pointerdown', () => {
      if (!this.isOpen) return;
      this.isNextPressed = true;
      this.redrawNextDayButton();
      this.nextDayButton.setScale(0.97);
    });
    this.nextDayHit.on('pointerup', () => {
      if (!this.isOpen || !this.isNextPressed) return;
      this.isNextPressed = false;
      this.redrawNextDayButton();
      this.nextDayButton.setScale(1);
      this.callbacks.onStartNextDay();
    });
  }

  private redrawNextDayButton(): void {
    const w = 232;
    const h = 56;
    const hw = w / 2;
    const hh = h / 2;
    const py = this.isNextPressed ? 2.5 : 0;

    const faceFill = this.isNextPressed
      ? 0x85b168
      : this.isNextHovered
        ? 0xb1d790
        : 0x9ec87d;
    const bevelFill = 0x719b54;

    this.nextDayBg.clear();
    if (!this.isNextPressed) {
      this.nextDayBg.fillStyle(0x1f1126, 0.36);
      this.nextDayBg.fillRoundedRect(-hw + 2, -hh + 5, w, h, 12);
    }
    this.nextDayBg.fillStyle(bevelFill, 1);
    this.nextDayBg.fillRoundedRect(-hw, -hh + py, w, h, 12);
    this.nextDayBg.fillStyle(faceFill, 1);
    this.nextDayBg.fillRoundedRect(-hw, -hh + py, w, h - 6, 12);
    this.nextDayBg.lineStyle(3.2, COLORS.PLUM_INK, 1);
    this.nextDayBg.strokeRoundedRect(-hw, -hh + py, w, h, 12);
    this.nextDayLabel.setY(-2 + py);
  }

  private drawNightPlaque(
    x: number,
    y: number,
    w: number,
    h: number,
  ): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    g.fillStyle(0x180b22, 0.4);
    g.fillRoundedRect(x, y + 4, w, h, 11);
    g.fillStyle(NIGHT_PLAQUE_FILL, 0.96);
    g.fillRoundedRect(x, y, w, h, 11);
    g.lineStyle(3, NIGHT_PLAQUE_BORDER, 1);
    g.strokeRoundedRect(x, y, w, h, 11);
    return g;
  }

  private drawCrescentMoon(cx: number, cy: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    g.fillStyle(0xffeeb8, 1);
    g.fillCircle(cx, cy, 13.5);
    g.lineStyle(2.4, NIGHT_PLAQUE_BORDER, 1);
    g.strokeCircle(cx, cy, 13.5);
    g.fillStyle(NIGHT_PLAQUE_FILL, 1);
    g.fillCircle(cx + 6.5, cy - 2, 10.5);
    return g;
  }
}
