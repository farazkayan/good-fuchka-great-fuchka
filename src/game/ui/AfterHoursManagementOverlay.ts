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
import {
  DECORATION_CATEGORIES,
  getDecorationsByCategory,
} from '../shop/decorationCatalog';
import {
  EQUIPMENT_CATALOG,
  getEquipmentNeedingRepair,
  isEquipmentNeedingRepair,
} from '../shop/equipmentManager';
import {
  INGREDIENT_CATALOG,
  INGREDIENT_CATEGORY_LABELS,
} from '../shop/ingredientCatalog';
import {
  SHOP_TABS,
  type DecorationCategory,
  type DecorationId,
  type EquipmentId,
  type ShopIngredientCategory,
  type ShopIngredientDefinition,
  type ShopIngredientId,
  type ShopTabId,
  type UpgradeDefinition,
  type UpgradeId,
} from '../shop/shopTypes';
import {
  UPGRADE_CATALOG,
  getNextUpgradeTier,
  getUpgradeMaxLevel,
} from '../shop/upgradeCatalog';
import { getActiveShopModifiers } from '../state/restaurantState';
import type { RestaurantState } from '../types';
import { uiSound } from '../utils/audio';

export interface AfterHoursShopCallbacks {
  readonly onSelectTab: (tab: ShopTabId) => void;
  readonly onPurchaseUpgrade: (upgradeId: UpgradeId) => void;
  readonly onPurchaseIngredient: (ingredientId: ShopIngredientId) => void;
  readonly onPurchaseDecoration: (decorationId: DecorationId) => void;
  readonly onEquipDecoration: (decorationId: DecorationId) => void;
  readonly onRepairEquipment: (equipmentId: EquipmentId) => void;
  readonly onStartNextDay: () => void;
}

const NIGHT_PLAQUE_FILL = 0x3f294d;
const NIGHT_PLAQUE_BORDER = 0x261530;
const INCOME_GREEN = '#4E8946';
const EXPENSE_RED = '#BA4B43';
const MUTED_INK = '#7D5C62';

type IngredientFilterId = 'all' | ShopIngredientCategory;

/**
 * Hand-drawn After-Hours Restaurant Management Hub inspired by Good Pizza, Great Pizza.
 * Provides 5 focused sections: Results, Upgrades, Ingredients, Decorations, and Repairs.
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
  private readonly navContainer: Phaser.GameObjects.Container;
  private readonly contentContainer: Phaser.GameObjects.Container;
  private readonly feedbackContainer: Phaser.GameObjects.Container;
  private readonly feedbackBg: Phaser.GameObjects.Graphics;
  private readonly feedbackText: Phaser.GameObjects.Text;
  private readonly nextDayButton: Phaser.GameObjects.Container;
  private readonly nextDayBg: Phaser.GameObjects.Graphics;
  private readonly nextDayLabel: Phaser.GameObjects.Text;
  private readonly nextDayHit: Phaser.GameObjects.Zone;

  private isOpen = false;
  private isNextHovered = false;
  private isNextPressed = false;
  private currentState: RestaurantState | null = null;
  private lastDisplayedMoney: number | null = null;

  // Sub-view UI state
  private upgradesPage = 0;
  private ingredientsFilter: IngredientFilterId = 'all';
  private ingredientsPage = 0;
  private decorationsCategory: DecorationCategory = 'interior';

  public constructor(scene: Phaser.Scene, callbacks: AfterHoursShopCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;

    this.root = scene.add.container(0, 0).setDepth(170).setVisible(false);
    this.root.setScrollFactor(0);

    // 1. Cozy twilight street backdrop + indigo depth scrim
    const bg = scene.add
      .image(GAME_WIDTH / 2, GAME_HEIGHT / 2, ASSET_KEYS.DAYEND_TWILIGHT_BG)
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT);

    const scrim = scene.add
      .rectangle(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH,
        GAME_HEIGHT,
        0x221433,
        0.46,
      )
      .setInteractive(); // blocks clicks to underlying restaurant canvas

    // 2. Top-Left Night Plaque
    const leftPlaque = this.drawNightPlaque(18, 14, 214, 54);
    const moonIcon = this.drawCrescentMoon(46, 41);
    this.nightDayText = scene.add
      .text(74, 21, 'AFTER HOURS · DAY 1', {
        fontFamily: FONTS.TITLE,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#E5D3EE',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0);
    this.nightTimeText = scene.add
      .text(74, 37, '9:00 PM', {
        fontFamily: FONTS.TITLE,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#FFF9F0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0);

    // 3. Top-Center Warm Ledger Banner
    const titleBanner = scene.add.graphics();
    titleBanner.fillStyle(0x1b0e24, 0.34);
    titleBanner.fillRoundedRect(248, 18, 770, 50, 14);
    titleBanner.fillStyle(0x733f3b, 0.96);
    titleBanner.fillRoundedRect(248, 14, 770, 50, 14);
    titleBanner.lineStyle(3, COLORS.PLUM_INK, 1);
    titleBanner.strokeRoundedRect(248, 14, 770, 50, 14);

    const miniEmblem = scene.add
      .image(284, 39, ASSET_KEYS.TITLE_FUCHKA_EMBLEM)
      .setScale(0.115);

    const headerTitle = scene.add
      .text(644, 39, 'AFTER-HOURS RESTAURANT MANAGEMENT', {
        fontFamily: FONTS.TITLE,
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#FFF9EE',
        stroke: COLORS.PLUM_INK_HEX,
        strokeThickness: 3,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    // 4. Top-Right Authoritative Taka Balance Plaque
    const balX = GAME_WIDTH - 234;
    const rightPlaque = this.drawNightPlaque(0, 0, 216, 54);
    const cashIcon = scene.add
      .image(22, 28, ASSET_KEYS.HUD_ICON_CASH)
      .setOrigin(0.5)
      .setScale(0.45)
      .setAngle(-6);
    this.balanceText = scene.add
      .text(122, 27, '৳25.00', {
        fontFamily: FONTS.TITLE,
        fontSize: '23px',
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

    // 5. Main Parchment & Terracotta Management Board (1232 x 552)
    const boardBg = scene.add.graphics();
    // Cast shadow
    boardBg.fillStyle(0x1a0d24, 0.38);
    boardBg.fillRoundedRect(28, 86, 1232, 550, 22);
    // Warm wooden outer frame
    boardBg.fillStyle(0x7c453e, 1);
    boardBg.fillRoundedRect(24, 80, 1232, 550, 22);
    boardBg.lineStyle(3.8, COLORS.PLUM_INK, 1);
    boardBg.strokeRoundedRect(24, 80, 1232, 550, 22);
    // Left warm cream sidebar recess
    boardBg.fillStyle(0xf3e4cd, 1);
    boardBg.fillRoundedRect(38, 94, 188, 522, 16);
    boardBg.lineStyle(2.4, COLORS.PLUM_INK, 0.78);
    boardBg.strokeRoundedRect(38, 94, 188, 522, 16);
    // Right parchment content canvas
    boardBg.fillStyle(0xfdf6e8, 1);
    boardBg.fillRoundedRect(238, 94, 1004, 522, 16);
    boardBg.lineStyle(2.4, COLORS.PLUM_INK, 0.78);
    boardBg.strokeRoundedRect(238, 94, 1004, 522, 16);

    // 6. Dynamic containers for Nav tabs & Section Content
    this.navContainer = scene.add.container(0, 0);
    this.contentContainer = scene.add.container(0, 0);

    // 7. Bottom-Left Live Feedback Banner
    this.feedbackBg = scene.add.graphics();
    this.feedbackText = scene.add
      .text(0, 0, '', {
        fontFamily: FONTS.UI,
        fontSize: '15px',
        fontStyle: '700',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);
    this.feedbackContainer = scene.add
      .container(36, 676, [this.feedbackBg, this.feedbackText])
      .setVisible(false);

    // 8. Bottom-Right Primary Matte Pistachio "Start Day N+1 →" Button
    this.nextDayBg = scene.add.graphics();
    this.nextDayLabel = scene.add
      .text(0, -2, 'Start Day 2 →', {
        fontFamily: FONTS.TITLE,
        fontSize: '22px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.nextDayHit = scene.add
      .zone(0, 0, 260, 54)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.nextDayButton = scene.add.container(1126, 676, [
      this.nextDayBg,
      this.nextDayLabel,
      this.nextDayHit,
    ]);
    this.redrawNextDayButton();
    this.bindNextDayButton();

    this.root.add([
      bg,
      scrim,
      leftPlaque,
      moonIcon,
      this.nightDayText,
      this.nightTimeText,
      titleBanner,
      miniEmblem,
      headerTitle,
      this.balancePlaqueGroup,
      boardBg,
      this.navContainer,
      this.contentContainer,
      this.feedbackContainer,
      this.nextDayButton,
    ]);
  }

  public show(state: RestaurantState): void {
    this.isOpen = true;
    this.currentState = state;
    this.lastDisplayedMoney = state.money;
    this.upgradesPage = 0;
    this.ingredientsPage = 0;
    this.ingredientsFilter = 'all';
    this.decorationsCategory = 'interior';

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
    this.nightDayText.setText(`AFTER HOURS · DAY ${state.dayNumber}`);
    this.nightTimeText.setText(
      formatClockMinutes(closeMinutes, 1, modifiers.extraShiftMinutes),
    );

    // Update authoritative Taka balance with tactile pop if changed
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

    // Next Day button label
    this.nextDayLabel.setText(`Start Day ${state.dayNumber + 1} →`);
    this.redrawNextDayButton();

    // Feedback strip
    this.renderFeedbackStrip(state.lastShopFeedback);

    // Rebuild sidebar nav tabs + active section panel cleanly
    this.renderNavigationTabs(state);
    this.renderActiveSection(state);
  }

  private renderFeedbackStrip(feedback: string | null): void {
    if (!feedback) {
      this.feedbackContainer.setVisible(false);
      return;
    }
    this.feedbackText.setText(feedback);
    const w = Math.min(720, Math.max(260, this.feedbackText.width + 36));
    const h = 40;
    this.feedbackBg.clear();
    this.feedbackBg.fillStyle(0x1a0d24, 0.28);
    this.feedbackBg.fillRoundedRect(0, -h / 2 + 3, w, h, 12);
    this.feedbackBg.fillStyle(0xfff6dd, 0.98);
    this.feedbackBg.fillRoundedRect(0, -h / 2, w, h, 12);
    this.feedbackBg.lineStyle(2.4, COLORS.PLUM_INK, 1);
    this.feedbackBg.strokeRoundedRect(0, -h / 2, w, h, 12);
    this.feedbackText.setPosition(18, 0);
    this.feedbackContainer.setVisible(true);
  }

  private renderNavigationTabs(state: RestaurantState): void {
    this.navContainer.removeAll(true);

    const repairCount = getEquipmentNeedingRepair(state.shopProgress.equipment).length;
    const startY = 148;
    const stepY = 82;

    SHOP_TABS.forEach((tab, idx) => {
      const y = startY + idx * stepY;
      const isActive = state.activeShopTab === tab.id;
      const x = isActive ? 136 : 132;
      const w = isActive ? 168 : 160;
      const h = 64;

      const g = this.scene.add.graphics();
      const fillColor = isActive ? 0xf6c667 : 0xfff8eb;
      const bevelColor = isActive ? 0xd99e3a : 0xe4d2b8;

      g.fillStyle(COLORS.PLUM_INK, isActive ? 0.24 : 0.14);
      g.fillRoundedRect(-w / 2 + 1, -h / 2 + 4, w, h, 14);
      g.fillStyle(bevelColor, 1);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, 14);
      g.fillStyle(fillColor, 1);
      g.fillRoundedRect(-w / 2, -h / 2, w, h - 5, 14);
      g.lineStyle(isActive ? 3.2 : 2.4, COLORS.PLUM_INK, 1);
      g.strokeRoundedRect(-w / 2, -h / 2, w, h, 14);

      const label = this.scene.add
        .text(tab.id === 'repairs' && repairCount > 0 ? -12 : 0, -2, tab.label, {
          fontFamily: FONTS.TITLE,
          fontSize: '19px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const children: Phaser.GameObjects.GameObject[] = [g, label];

      // Subtle alert dot on Repairs ONLY when equipment genuinely requires repair
      if (tab.id === 'repairs' && repairCount > 0) {
        const badge = this.scene.add.graphics();
        badge.fillStyle(0xd94e43, 1);
        badge.fillCircle(58, -2, 12);
        badge.lineStyle(2, COLORS.PLUM_INK, 1);
        badge.strokeCircle(58, -2, 12);
        const badgeTxt = this.scene.add
          .text(58, -2, String(repairCount), {
            fontFamily: FONTS.TITLE,
            fontSize: '12px',
            fontStyle: 'bold',
            color: '#FFFDF7',
            resolution: TEXT_RESOLUTION,
          })
          .setOrigin(0.5);
        children.push(badge, badgeTxt);
      }

      const hit = this.scene.add
        .zone(0, 0, w, h)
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

    this.addSectionHeader(
      `Day ${receipt.dayNumber} Financial Results`,
      `Completed shift report · ${getShiftHoursLabel(modifiers.extraShiftMinutes)}`,
    );

    // Left panel: Frozen Day-End Financial Receipt Card
    const cardX = 262;
    const cardY = 166;
    const cardW = 474;
    const cardH = 428;

    const card = this.scene.add.graphics();
    card.fillStyle(COLORS.PLUM_INK, 0.12);
    card.fillRoundedRect(cardX + 3, cardY + 5, cardW, cardH, 16);
    card.fillStyle(0xfffaf0, 1);
    card.fillRoundedRect(cardX, cardY, cardW, cardH, 16);
    card.lineStyle(2.8, COLORS.PLUM_INK, 1);
    card.strokeRoundedRect(cardX, cardY, cardW, cardH, 16);

    // Coral header ribbon inside receipt card
    card.fillStyle(0xe56b52, 1);
    card.fillRoundedRect(cardX + 18, cardY + 16, cardW - 36, 38, 10);
    card.lineStyle(2.2, COLORS.PLUM_INK, 1);
    card.strokeRoundedRect(cardX + 18, cardY + 16, cardW - 36, 38, 10);

    const ribbonTitle = this.scene.add
      .text(
        cardX + cardW / 2,
        cardY + 35,
        `DAY ${receipt.dayNumber} SHIFT RECEIPT`,
        {
          fontFamily: FONTS.TITLE,
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#FFFDF7',
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0.5);

    this.contentContainer.add([card, ribbonTitle]);

    const rows: readonly {
      label: string;
      value: string;
      color: string;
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
        label: 'Ingredient Costs',
        value:
          receipt.ingredientCosts > 0
            ? formatTaka(-receipt.ingredientCosts)
            : formatTaka(0),
        color: receipt.ingredientCosts > 0 ? EXPENSE_RED : COLORS.PLUM_INK_HEX,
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
      const ry = cardY + 86 + idx * 42;
      const lbl = this.scene.add
        .text(cardX + 28, ry, row.label, {
          fontFamily: FONTS.UI,
          fontSize: '18px',
          fontStyle: '700',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);
      const val = this.scene.add
        .text(cardX + cardW - 28, ry, row.value, {
          fontFamily: FONTS.TITLE,
          fontSize: '19px',
          fontStyle: 'bold',
          color: row.color,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(1, 0.5);
      this.contentContainer.add([lbl, val]);
    });

    // Dashed divider
    const divY = cardY + 300;
    const div = this.scene.add.graphics();
    div.lineStyle(2.6, 0xc3adbd, 0.9);
    for (let dx = cardX + 24; dx < cardX + cardW - 24; dx += 20) {
      div.lineBetween(dx, divY, Math.min(dx + 12, cardX + cardW - 24), divY);
    }

    const isLoss = receipt.netProfit < 0;
    const profitLabel = this.scene.add
      .text(cardX + 28, divY + 38, isLoss ? 'Net Loss' : 'Net Profit', {
        fontFamily: FONTS.TITLE,
        fontSize: '23px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const profitVal = this.scene.add
      .text(cardX + cardW - 28, divY + 38, formatTaka(receipt.netProfit, true), {
        fontFamily: FONTS.TITLE,
        fontSize: '25px',
        fontStyle: 'bold',
        color: isLoss ? EXPENSE_RED : INCOME_GREEN,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(1, 0.5);

    const balanceFoot = this.scene.add
      .text(
        cardX + cardW / 2,
        cardY + cardH - 28,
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

    // Right panel: Shift Summary + After-Hours Wallet & Readiness Overview
    const rightX = 758;
    const rightW = 460;

    // Top-right KPI Box
    const kpiBox = this.scene.add.graphics();
    kpiBox.fillStyle(0xf5e8d3, 1);
    kpiBox.fillRoundedRect(rightX, cardY, rightW, 134, 16);
    kpiBox.lineStyle(2.4, COLORS.PLUM_INK, 0.85);
    kpiBox.strokeRoundedRect(rightX, cardY, rightW, 134, 16);

    const kpiTitle = this.scene.add
      .text(rightX + 22, cardY + 24, 'SHIFT PERFORMANCE', {
        fontFamily: FONTS.UI,
        fontSize: '12px',
        fontStyle: '800',
        color: MUTED_INK,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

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
      const cx = rightX + 78 + idx * 152;
      const valTxt = this.scene.add
        .text(cx, cardY + 68, item.value, {
          fontFamily: FONTS.TITLE,
          fontSize: '26px',
          fontStyle: 'bold',
          color: item.color,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      const lblTxt = this.scene.add
        .text(cx, cardY + 104, item.label, {
          fontFamily: FONTS.UI,
          fontSize: '13px',
          fontStyle: '700',
          color: MUTED_INK,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      this.contentContainer.add([valTxt, lblTxt]);
    });

    // Bottom-right Shop Status & Quick Overview Box
    const statusY = cardY + 154;
    const statusH = 274;
    const statusBox = this.scene.add.graphics();
    statusBox.fillStyle(0xfffaf0, 1);
    statusBox.fillRoundedRect(rightX, statusY, rightW, statusH, 16);
    statusBox.lineStyle(2.4, COLORS.PLUM_INK, 0.85);
    statusBox.strokeRoundedRect(rightX, statusY, rightW, statusH, 16);

    const walletHeading = this.scene.add
      .text(rightX + 24, statusY + 28, 'AVAILABLE TO SPEND TONIGHT', {
        fontFamily: FONTS.UI,
        fontSize: '12px',
        fontStyle: '800',
        color: MUTED_INK,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const walletValue = this.scene.add
      .text(rightX + 24, statusY + 66, formatTaka(state.money), {
        fontFamily: FONTS.TITLE,
        fontSize: '34px',
        fontStyle: 'bold',
        color: INCOME_GREEN,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const upgradesPurchased = Object.values(
      state.shopProgress.upgradeLevels,
    ).reduce((sum, lvl) => sum + lvl, 0);
    const unlockedSpices = state.shopProgress.unlockedIngredients.length;
    const ownedDecor = state.shopProgress.ownedDecorations.length;
    const repairsNeeded = getEquipmentNeedingRepair(
      state.shopProgress.equipment,
    ).length;

    const overviewLines = [
      `• Upgrades installed: ${upgradesPurchased}`,
      `• Kitchen ingredients active: ${unlockedSpices}`,
      `• Decorations owned: ${ownedDecor}`,
      repairsNeeded > 0
        ? `• Equipment alerts: ${repairsNeeded} unit${repairsNeeded === 1 ? ' needs' : 's need'} repair!`
        : '• Equipment status: All units in great shape',
    ];

    const summaryText = this.scene.add
      .text(rightX + 24, statusY + 110, overviewLines.join('\n'), {
        fontFamily: FONTS.UI,
        fontSize: '15px',
        fontStyle: '700',
        color: COLORS.PLUM_INK_HEX,
        lineSpacing: 7,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0);

    const tipNote = this.scene.add
      .text(
        rightX + 24,
        statusY + statusH - 28,
        'Tip: Purchases tonight never alter your Day ' +
          receipt.dayNumber +
          ' receipt.',
        {
          fontFamily: FONTS.UI,
          fontSize: '12.5px',
          fontStyle: '700',
          color: MUTED_INK,
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0, 0.5);

    this.contentContainer.add([
      statusBox,
      walletHeading,
      walletValue,
      summaryText,
      tipNote,
    ]);
  }

  // =========================================================================
  // 2. UPGRADES SECTION (Multi-level operational improvements)
  // =========================================================================
  private renderUpgradesSection(state: RestaurantState): void {
    const perPage = 4;
    const totalPages = Math.ceil(UPGRADE_CATALOG.length / perPage);
    this.upgradesPage = Math.max(0, Math.min(totalPages - 1, this.upgradesPage));
    const slice = UPGRADE_CATALOG.slice(
      this.upgradesPage * perPage,
      this.upgradesPage * perPage + perPage,
    );

    this.addSectionHeader(
      'Restaurant Upgrades',
      'Permanent operational improvements that carry into every future shift',
    );

    slice.forEach((def, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 262 + col * 484;
      const y = 168 + row * 194;
      this.renderUpgradeCard(state, def, x, y, 472, 180);
    });

    if (totalPages > 1) {
      this.addPaginationBar(
        this.upgradesPage,
        totalPages,
        (nextPage) => {
          this.upgradesPage = nextPage;
          if (this.currentState) this.renderActiveSection(this.currentState);
        },
      );
    }
  }

  private renderUpgradeCard(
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
    const isMaxed = nextTier === null;
    const canAfford = nextTier !== null && state.money >= nextTier.cost;

    const g = this.scene.add.graphics();
    g.fillStyle(COLORS.PLUM_INK, 0.12);
    g.fillRoundedRect(x + 2, y + 4, w, h, 16);
    g.fillStyle(0xfffaf0, 1);
    g.fillRoundedRect(x, y, w, h, 16);
    g.lineStyle(2.6, COLORS.PLUM_INK, 1);
    g.strokeRoundedRect(x, y, w, h, 16);

    // Illustrated icon medallion
    const iconBoxX = x + 56;
    const iconBoxY = y + 66;
    g.fillStyle(0xf6ead6, 1);
    g.fillRoundedRect(iconBoxX - 42, iconBoxY - 42, 84, 84, 14);
    g.lineStyle(2.2, COLORS.PLUM_INK, 0.85);
    g.strokeRoundedRect(iconBoxX - 42, iconBoxY - 42, 84, 84, 14);

    const icon = this.scene.add.image(iconBoxX, iconBoxY, def.iconKey);
    const iconScale = Math.min(68 / icon.width, 68 / icon.height);
    icon.setScale(iconScale);

    const nameText = this.scene.add
      .text(x + 114, y + 26, def.name, {
        fontFamily: FONTS.TITLE,
        fontSize: '19px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    // Level indicator pips
    const lvlLabel = this.scene.add
      .text(x + w - 18, y + 26, `Lv ${currentLevel}/${maxLevel}`, {
        fontFamily: FONTS.TITLE,
        fontSize: '14px',
        fontStyle: 'bold',
        color: isMaxed ? INCOME_GREEN : '#9B5630',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(1, 0.5);

    for (let i = 0; i < maxLevel; i += 1) {
      const pipX = x + 122 + i * 18;
      const pipY = y + 48;
      g.fillStyle(i < currentLevel ? 0xeaa238 : 0xe4d5c0, 1);
      g.fillCircle(pipX, pipY, 5.5);
      g.lineStyle(1.6, COLORS.PLUM_INK, 0.9);
      g.strokeCircle(pipX, pipY, 5.5);
    }

    const descText = this.scene.add
      .text(x + 114, y + 62, def.shortDescription, {
        fontFamily: FONTS.UI,
        fontSize: '13.5px',
        fontStyle: '600',
        color: MUTED_INK,
        wordWrap: { width: w - 132 },
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0);

    const effectSummary = isMaxed
      ? def.levels[def.levels.length - 1]?.effectLabel ?? 'Max level active'
      : nextTier.effectLabel;

    const effectText = this.scene.add
      .text(x + 20, y + h - 34, effectSummary, {
        fontFamily: FONTS.UI,
        fontSize: '13px',
        fontStyle: '800',
        color: isMaxed ? INCOME_GREEN : COLORS.PLUM_INK_HEX,
        wordWrap: { width: w - 190 },
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    this.contentContainer.add([g, icon, nameText, lvlLabel, descText, effectText]);

    const btnLabel = isMaxed
      ? 'Maxed ✓'
      : currentLevel === 0
        ? `Buy ${formatTaka(nextTier.cost)}`
        : `Upgrade ${formatTaka(nextTier.cost)}`;
    const btnVariant = isMaxed ? 'owned' : canAfford ? 'buy' : 'disabled';

    const btn = this.createCardButton(
      x + w - 88,
      y + h - 34,
      148,
      38,
      btnLabel,
      btnVariant,
      () => {
        if (isMaxed) return;
        uiSound.playTap();
        this.callbacks.onPurchaseUpgrade(def.id);
      },
    );
    this.contentContainer.add(btn);
  }

  // =========================================================================
  // 3. INGREDIENTS SECTION (Unlock-once vs Per-Use Cost + Story-Locked Clarity)
  // =========================================================================
  private renderIngredientsSection(state: RestaurantState): void {
    this.addSectionHeader(
      'Ingredients Catalogue',
      'Unlock new authentic Bengali spices once · Per-use costs apply during shifts',
    );

    const filters: readonly { id: IngredientFilterId; label: string }[] = [
      { id: 'all', label: 'All' },
      { id: 'seasonings', label: 'Seasonings' },
      { id: 'fuchka', label: 'Fuchka Core' },
      { id: 'garnishes', label: 'Garnishes' },
      { id: 'special', label: 'Special' },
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

    // Order playable unlockables FIRST on 'all' so players immediately discover purchasable spices
    const filtered = INGREDIENT_CATALOG.filter(
      (item) =>
        this.ingredientsFilter === 'all' ||
        item.category === this.ingredientsFilter,
    ).sort((a, b) => {
      const rank = (item: ShopIngredientDefinition): number => {
        const unlocked = state.shopProgress.unlockedIngredients.includes(
          item.id as never,
        );
        if (item.playable && !unlocked) return 0;
        if (item.playable && unlocked) return 1;
        return 2;
      };
      return rank(a) - rank(b);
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

    slice.forEach((def, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 262 + col * 484;
      const y = 204 + row * 174;
      this.renderIngredientCard(state, def, x, y, 472, 162);
    });

    if (totalPages > 1) {
      this.addPaginationBar(
        this.ingredientsPage,
        totalPages,
        (nextPage) => {
          this.ingredientsPage = nextPage;
          if (this.currentState) this.renderActiveSection(this.currentState);
        },
      );
    }
  }

  private renderIngredientCard(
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
    const isStoryLocked = !def.playable;
    const canAfford =
      def.playable && !isUnlocked && state.money >= def.unlockCost;

    const g = this.scene.add.graphics();
    g.fillStyle(COLORS.PLUM_INK, 0.12);
    g.fillRoundedRect(x + 2, y + 4, w, h, 16);
    g.fillStyle(isStoryLocked ? 0xf2eae0 : 0xfffaf0, 1);
    g.fillRoundedRect(x, y, w, h, 16);
    g.lineStyle(2.5, COLORS.PLUM_INK, isStoryLocked ? 0.65 : 1);
    g.strokeRoundedRect(x, y, w, h, 16);

    // Icon box
    const iconBoxX = x + 54;
    const iconBoxY = y + 60;
    g.fillStyle(isStoryLocked ? 0xe5dacb : 0xf6ead6, 1);
    g.fillRoundedRect(iconBoxX - 40, iconBoxY - 40, 80, 80, 14);
    g.lineStyle(2, COLORS.PLUM_INK, 0.8);
    g.strokeRoundedRect(iconBoxX - 40, iconBoxY - 40, 80, 80, 14);

    if (!def.iconKey) {
      // Crisp lock emblem for future story-locked items
      g.fillStyle(def.accentColor, 0.65);
      g.fillCircle(iconBoxX, iconBoxY, 24);
      g.lineStyle(2.4, COLORS.PLUM_INK, 0.8);
      g.strokeCircle(iconBoxX, iconBoxY, 24);
    }

    // Add card & icon frame graphics FIRST so icon art and text always render above the card
    this.contentContainer.add(g);

    if (def.iconKey) {
      const img = this.scene.add.image(iconBoxX, iconBoxY, def.iconKey);
      const scale = Math.min(68 / img.width, 68 / img.height);
      img.setScale(scale);
      this.contentContainer.add(img);
    } else {
      const lockTxt = this.scene.add
        .text(iconBoxX, iconBoxY, 'LOCK', {
          fontFamily: FONTS.TITLE,
          fontSize: '12px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      this.contentContainer.add(lockTxt);
    }

    const nameText = this.scene.add
      .text(x + 110, y + 24, def.name, {
        fontFamily: FONTS.TITLE,
        fontSize: '18.5px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const catText = this.scene.add
      .text(x + w - 16, y + 24, INGREDIENT_CATEGORY_LABELS[def.category], {
        fontFamily: FONTS.UI,
        fontSize: '11.5px',
        fontStyle: '800',
        color: MUTED_INK,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(1, 0.5);

    const subText = this.scene.add
      .text(x + 110, y + 42, def.subtitle, {
        fontFamily: FONTS.UI,
        fontSize: '13px',
        fontStyle: '600',
        color: MUTED_INK,
        wordWrap: { width: w - 126 },
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0);

    const usageLine = isStoryLocked
      ? def.storyLockNote ?? 'Unlocks via Story Progression'
      : `Per-use cost: ${formatTaka(def.usageCost)} / use`;

    const usageText = this.scene.add
      .text(x + 18, y + h - 28, usageLine, {
        fontFamily: FONTS.UI,
        fontSize: '13px',
        fontStyle: '800',
        color: isStoryLocked ? MUTED_INK : COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    this.contentContainer.add([nameText, catText, subText, usageText]);

    let btnLabel: string;
    let btnVariant: 'buy' | 'owned' | 'disabled';
    if (isStoryLocked) {
      btnLabel = 'Story Locked';
      btnVariant = 'disabled';
    } else if (isUnlocked) {
      btnLabel = 'Unlocked ✓';
      btnVariant = 'owned';
    } else {
      btnLabel = `Unlock ${formatTaka(def.unlockCost)}`;
      btnVariant = canAfford ? 'buy' : 'disabled';
    }

    const btn = this.createCardButton(
      x + w - 84,
      y + h - 28,
      142,
      36,
      btnLabel,
      btnVariant,
      () => {
        if (isStoryLocked || isUnlocked) return;
        uiSound.playTap();
        this.callbacks.onPurchaseIngredient(def.id);
      },
    );
    this.contentContainer.add(btn);
  }

  // =========================================================================
  // 4. DECORATIONS SECTION (5 categories with live Buy / Equip / Equipped)
  // =========================================================================
  private renderDecorationsSection(state: RestaurantState): void {
    this.addSectionHeader(
      'Restaurant Decorations',
      'Customize your Dhaka fuchka cafe · Equipped items appear live in your shop',
    );

    this.renderSubFilterStrip(
      DECORATION_CATEGORIES,
      this.decorationsCategory,
      (nextCat) => {
        this.decorationsCategory = nextCat;
        if (this.currentState) this.renderActiveSection(this.currentState);
      },
    );

    const items = getDecorationsByCategory(this.decorationsCategory);
    const cardW = items.length <= 2 ? 468 : 308;
    const gap = 16;
    const startX = 262;
    const cardY = 208;
    const cardH = 382;

    items.forEach((def, idx) => {
      const x = startX + idx * (cardW + gap);
      const isOwned = state.shopProgress.ownedDecorations.includes(def.id);
      const isEquipped =
        state.shopProgress.equippedDecorations[def.category] === def.id;
      const canAfford = !isOwned && state.money >= def.cost;

      const g = this.scene.add.graphics();
      g.fillStyle(COLORS.PLUM_INK, 0.12);
      g.fillRoundedRect(x + 2, cardY + 5, cardW, cardH, 16);
      g.fillStyle(isEquipped ? 0xfff7df : 0xfffaf0, 1);
      g.fillRoundedRect(x, cardY, cardW, cardH, 16);
      g.lineStyle(isEquipped ? 3.2 : 2.5, isEquipped ? 0xc47e26 : COLORS.PLUM_INK, 1);
      g.strokeRoundedRect(x, cardY, cardW, cardH, 16);

      // Visual Preview Showcase Window
      const prevPad = 18;
      const prevW = cardW - prevPad * 2;
      const prevH = 164;
      const prevX = x + prevPad;
      const prevY = cardY + 18;
      g.fillStyle(0xf3e5d0, 1);
      g.fillRoundedRect(prevX, prevY, prevW, prevH, 12);
      g.lineStyle(2, COLORS.PLUM_INK, 0.75);
      g.strokeRoundedRect(prevX, prevY, prevW, prevH, 12);

      this.contentContainer.add(g);

      if (def.previewKey) {
        const preview = this.scene.add.image(
          prevX + prevW / 2,
          prevY + prevH / 2,
          def.previewKey,
        );
        const scale = Math.min((prevW - 24) / preview.width, (prevH - 20) / preview.height);
        preview.setScale(scale);
        this.contentContainer.add(preview);
      } else {
        // Illustrated handcrafted swatch preview for procedural decor pieces
        const swatch = this.drawDecorationSwatch(
          def.id,
          prevX + prevW / 2,
          prevY + prevH / 2,
          def.accentColor,
        );
        this.contentContainer.add(swatch);
      }

      // Status ribbon pill in top-right of preview
      const statusText = isEquipped
        ? 'EQUIPPED'
        : isOwned
          ? 'OWNED'
          : formatTaka(def.cost);
      const statusFill = isEquipped
        ? 0x7cb25a
        : isOwned
          ? 0xe8b959
          : 0xe56b52;

      const statusLbl = this.scene.add
        .text(0, 0, statusText, {
          fontFamily: FONTS.TITLE,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#FFFDF7',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      const sw = Math.max(76, statusLbl.width + 18);
      const sbg = this.scene.add.graphics();
      sbg.fillStyle(statusFill, 1);
      sbg.fillRoundedRect(-sw / 2, -13, sw, 26, 9);
      sbg.lineStyle(2, COLORS.PLUM_INK, 1);
      sbg.strokeRoundedRect(-sw / 2, -13, sw, 26, 9);
      const statusPill = this.scene.add.container(
        prevX + prevW - sw / 2 - 8,
        prevY + 20,
        [sbg, statusLbl],
      );

      const title = this.scene.add
        .text(x + cardW / 2, cardY + 206, def.name, {
          fontFamily: FONTS.TITLE,
          fontSize: '18.5px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          align: 'center',
          wordWrap: { width: cardW - 28 },
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5, 0);

      const desc = this.scene.add
        .text(x + cardW / 2, cardY + 240, def.description, {
          fontFamily: FONTS.UI,
          fontSize: '13.5px',
          fontStyle: '600',
          color: MUTED_INK,
          align: 'center',
          wordWrap: { width: cardW - 34 },
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5, 0);

      this.contentContainer.add([statusPill, title, desc]);

      const ctaLabel = isEquipped
        ? 'Equipped ✓'
        : isOwned
          ? 'Equip'
          : `Buy ${formatTaka(def.cost)}`;
      const ctaVariant = isEquipped
        ? 'owned'
        : isOwned
          ? 'equip'
          : canAfford
            ? 'buy'
            : 'disabled';

      const btn = this.createCardButton(
        x + cardW / 2,
        cardY + cardH - 36,
        Math.min(200, cardW - 44),
        42,
        ctaLabel,
        ctaVariant,
        () => {
          if (isEquipped) return;
          uiSound.playTap();
          if (isOwned) {
            this.callbacks.onEquipDecoration(def.id);
          } else {
            this.callbacks.onPurchaseDecoration(def.id);
          }
        },
      );
      this.contentContainer.add(btn);
    });
  }

  private drawDecorationSwatch(
    id: DecorationId,
    cx: number,
    cy: number,
    accentColor: number,
  ): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    if (id === 'counter_jamdani_runner') {
      g.fillStyle(0xb64342, 1);
      g.fillRoundedRect(cx - 88, cy - 28, 176, 56, 10);
      g.lineStyle(2.6, COLORS.PLUM_INK, 1);
      g.strokeRoundedRect(cx - 88, cy - 28, 176, 56, 10);
      g.lineStyle(1.8, 0xfdf2dc, 0.9);
      g.strokeRoundedRect(cx - 80, cy - 20, 160, 40, 6);
      g.fillStyle(0xf8cf7d, 1);
      for (let dx = cx - 54; dx <= cx + 54; dx += 36) {
        g.fillPoints(
          [
            new Phaser.Math.Vector2(dx, cy - 9),
            new Phaser.Math.Vector2(dx + 9, cy),
            new Phaser.Math.Vector2(dx, cy + 9),
            new Phaser.Math.Vector2(dx - 9, cy),
          ],
          true,
        );
      }
      return g;
    }

    if (id === 'kitchen_terracotta_mat') {
      g.fillStyle(0xc96548, 1);
      g.fillRoundedRect(cx - 80, cy - 48, 160, 96, 16);
      g.lineStyle(2.8, COLORS.PLUM_INK, 1);
      g.strokeRoundedRect(cx - 80, cy - 48, 160, 96, 16);
      g.lineStyle(2, 0xfdf1dc, 0.9);
      g.strokeRoundedRect(cx - 70, cy - 38, 140, 76, 11);
      return g;
    }

    if (id === 'tabletop_flower_vase') {
      g.fillStyle(0xc86442, 1);
      g.fillRoundedRect(cx - 18, cy - 4, 36, 40, 8);
      g.lineStyle(2.5, COLORS.PLUM_INK, 1);
      g.strokeRoundedRect(cx - 18, cy - 4, 36, 40, 8);
      g.fillStyle(0x4f944f, 1);
      g.fillEllipse(cx - 16, cy - 12, 22, 12);
      g.fillEllipse(cx + 16, cy - 12, 22, 12);
      g.fillStyle(0xf39c2b, 1);
      g.fillCircle(cx, cy - 22, 16);
      g.fillStyle(0xffc952, 1);
      g.fillCircle(cx - 10, cy - 14, 10);
      g.fillCircle(cx + 10, cy - 14, 10);
      g.lineStyle(2, COLORS.PLUM_INK, 1);
      g.strokeCircle(cx, cy - 22, 16);
      return g;
    }

    // Default clean architectural swatch badge
    g.fillStyle(accentColor, 1);
    g.fillRoundedRect(cx - 64, cy - 40, 128, 80, 14);
    g.lineStyle(2.5, COLORS.PLUM_INK, 0.9);
    g.strokeRoundedRect(cx - 64, cy - 40, 128, 80, 14);
    return g;
  }

  // =========================================================================
  // 5. REPAIRS SECTION (Real equipment condition & honest maintenance)
  // =========================================================================
  private renderRepairsSection(state: RestaurantState): void {
    const needingRepair = getEquipmentNeedingRepair(
      state.shopProgress.equipment,
    );
    const allHealthy = needingRepair.length === 0;

    this.addSectionHeader(
      'Equipment Repairs & Maintenance',
      'Inspect real kitchen & counter wear from daily service',
    );

    // Honest status banner (clear healthy confirmation when nothing needs repair!)
    const bannerX = 262;
    const bannerY = 166;
    const bannerW = 956;
    const bannerH = 54;
    const bannerG = this.scene.add.graphics();
    bannerG.fillStyle(allHealthy ? 0xe7f4dc : 0xfce7dc, 1);
    bannerG.fillRoundedRect(bannerX, bannerY, bannerW, bannerH, 14);
    bannerG.lineStyle(2.4, allHealthy ? 0x5c943e : 0xc95542, 1);
    bannerG.strokeRoundedRect(bannerX, bannerY, bannerW, bannerH, 14);

    const bannerMsg = allHealthy
      ? '✓ All restaurant equipment is in good condition — no repairs needed tonight!'
      : `! ${needingRepair.length} equipment unit${needingRepair.length > 1 ? 's' : ''} showing wear from service — repair now to avoid penalties tomorrow.`;

    const bannerTxt = this.scene.add
      .text(bannerX + 22, bannerY + bannerH / 2, bannerMsg, {
        fontFamily: FONTS.UI,
        fontSize: '15.5px',
        fontStyle: '800',
        color: allHealthy ? INCOME_GREEN : EXPENSE_RED,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    this.contentContainer.add([bannerG, bannerTxt]);

    EQUIPMENT_CATALOG.forEach((def, idx) => {
      const entry = state.shopProgress.equipment[def.id];
      const cond = entry?.condition ?? 100;
      const needsRepair = isEquipmentNeedingRepair(entry);
      const canAfford = needsRepair && state.money >= def.repairCost;

      const x = 262;
      const y = 236 + idx * 122;
      const w = 956;
      const h = 108;

      const g = this.scene.add.graphics();
      g.fillStyle(COLORS.PLUM_INK, 0.1);
      g.fillRoundedRect(x + 2, y + 4, w, h, 16);
      g.fillStyle(needsRepair ? 0xfff4ee : 0xfffaf0, 1);
      g.fillRoundedRect(x, y, w, h, 16);
      g.lineStyle(2.5, needsRepair ? 0xc95542 : COLORS.PLUM_INK, 1);
      g.strokeRoundedRect(x, y, w, h, 16);

      // Equipment icon frame
      g.fillStyle(0xf5e8d3, 1);
      g.fillRoundedRect(x + 16, y + 16, 76, 76, 14);
      g.lineStyle(2, COLORS.PLUM_INK, 0.8);
      g.strokeRoundedRect(x + 16, y + 16, 76, 76, 14);

      const icon = this.scene.add.image(x + 54, y + 54, def.iconKey);
      const scale = Math.min(62 / icon.width, 62 / icon.height);
      icon.setScale(scale);

      const nameTxt = this.scene.add
        .text(x + 110, y + 26, def.name, {
          fontFamily: FONTS.TITLE,
          fontSize: '19px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      // Condition bar
      const barX = x + 364;
      const barY = y + 20;
      const barW = 190;
      const barH = 14;
      g.fillStyle(0xe5d6c2, 1);
      g.fillRoundedRect(barX, barY, barW, barH, 7);
      const fillColor =
        cond >= 70 ? 0x7cb25a : cond >= 50 ? 0xe5ae46 : 0xd94e43;
      const fillW = Math.max(8, (barW * cond) / 100);
      g.fillStyle(fillColor, 1);
      g.fillRoundedRect(barX, barY, fillW, barH, 7);
      g.lineStyle(1.8, COLORS.PLUM_INK, 0.9);
      g.strokeRoundedRect(barX, barY, barW, barH, 7);

      const pctTxt = this.scene.add
        .text(barX + barW + 12, y + 26, `${cond}%`, {
          fontFamily: FONTS.TITLE,
          fontSize: '16px',
          fontStyle: 'bold',
          color: needsRepair ? EXPENSE_RED : INCOME_GREEN,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const detailLine = needsRepair
        ? `${def.wornIssueTitle} — ${def.wornConsequence}`
        : def.healthyDescription;

      const detailTxt = this.scene.add
        .text(x + 110, y + 52, detailLine, {
          fontFamily: FONTS.UI,
          fontSize: '14px',
          fontStyle: '700',
          color: needsRepair ? EXPENSE_RED : MUTED_INK,
          wordWrap: { width: 640 },
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0);

      this.contentContainer.add([g, icon, nameTxt, pctTxt, detailTxt]);

      const btn = this.createCardButton(
        x + w - 98,
        y + h / 2,
        164,
        44,
        needsRepair ? `Repair ${formatTaka(def.repairCost)}` : 'Good Shape ✓',
        needsRepair ? (canAfford ? 'repair' : 'disabled') : 'owned',
        () => {
          if (!needsRepair) return;
          uiSound.playTap();
          this.callbacks.onRepairEquipment(def.id);
        },
      );
      this.contentContainer.add(btn);
    });
  }

  // =========================================================================
  // SHARED HAND-DRAWN UI HELPERS
  // =========================================================================
  private addSectionHeader(title: string, subtitle: string): void {
    const titleTxt = this.scene.add
      .text(262, 118, title, {
        fontFamily: FONTS.TITLE,
        fontSize: '25px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const subTxt = this.scene.add
      .text(262, 144, subtitle, {
        fontFamily: FONTS.UI,
        fontSize: '13.5px',
        fontStyle: '700',
        color: MUTED_INK,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    this.contentContainer.add([titleTxt, subTxt]);
  }

  private renderSubFilterStrip<T extends string>(
    items: readonly { readonly id: T; readonly label: string }[],
    activeId: T,
    onSelect: (id: T) => void,
  ): void {
    let cursorX = 262;
    const y = 178;

    for (const item of items) {
      const isActive = item.id === activeId;
      const label = this.scene.add
        .text(0, 0, item.label, {
          fontFamily: FONTS.TITLE,
          fontSize: '14px',
          fontStyle: 'bold',
          color: isActive ? '#FFFDF7' : COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const w = Math.max(84, label.width + 26);
      const h = 30;
      const bg = this.scene.add.graphics();
      bg.fillStyle(isActive ? 0x733f3b : 0xf1e3cd, 1);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
      bg.lineStyle(2, COLORS.PLUM_INK, 0.95);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);

      const hit = this.scene.add
        .zone(0, 0, w, h)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      const chip = this.scene.add.container(cursorX + w / 2, y, [bg, label, hit]);

      hit.on('pointerup', () => {
        if (!isActive) {
          uiSound.playTap();
          onSelect(item.id);
        }
      });

      this.contentContainer.add(chip);
      cursorX += w + 10;
    }
  }

  private addPaginationBar(
    pageIndex: number,
    totalPages: number,
    onChangePage: (next: number) => void,
  ): void {
    const centerX = 740;
    const y = 582;

    const prevBtn = this.createCardButton(
      centerX - 110,
      y,
      96,
      34,
      '‹ Prev',
      pageIndex > 0 ? 'equip' : 'disabled',
      () => {
        if (pageIndex > 0) {
          uiSound.playTap();
          onChangePage(pageIndex - 1);
        }
      },
    );

    const pageLbl = this.scene.add
      .text(centerX, y, `Page ${pageIndex + 1} / ${totalPages}`, {
        fontFamily: FONTS.TITLE,
        fontSize: '15px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const nextBtn = this.createCardButton(
      centerX + 110,
      y,
      96,
      34,
      'Next ›',
      pageIndex < totalPages - 1 ? 'equip' : 'disabled',
      () => {
        if (pageIndex < totalPages - 1) {
          uiSound.playTap();
          onChangePage(pageIndex + 1);
        }
      },
    );

    this.contentContainer.add([prevBtn, pageLbl, nextBtn]);
  }

  private createCardButton(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    variant: 'buy' | 'equip' | 'repair' | 'owned' | 'disabled',
    onClick: () => void,
  ): Phaser.GameObjects.Container {
    const hw = w / 2;
    const hh = h / 2;
    const palette: Record<
      typeof variant,
      { face: number; bevel: number; text: string }
    > = {
      buy: { face: 0x8cc06a, bevel: 0x629245, text: COLORS.PLUM_INK_HEX },
      equip: { face: 0xf4c462, bevel: 0xcf9834, text: COLORS.PLUM_INK_HEX },
      repair: { face: 0xe87b56, bevel: 0xbe5536, text: '#FFFDF7' },
      owned: { face: 0xe6f2dc, bevel: 0xc5d9b6, text: INCOME_GREEN },
      disabled: { face: 0xe3d7c6, bevel: 0xc9b9a3, text: '#8C7476' },
    };

    const colors = palette[variant];
    const bg = this.scene.add.graphics();
    const draw = (pressed: boolean): void => {
      const py = pressed ? 2 : 0;
      bg.clear();
      if (!pressed && variant !== 'disabled' && variant !== 'owned') {
        bg.fillStyle(COLORS.PLUM_INK, 0.18);
        bg.fillRoundedRect(-hw + 1, -hh + 3, w, h, 11);
      }
      bg.fillStyle(colors.bevel, 1);
      bg.fillRoundedRect(-hw, -hh + py, w, h, 11);
      bg.fillStyle(colors.face, 1);
      bg.fillRoundedRect(-hw, -hh + py, w, h - 4, 11);
      bg.lineStyle(2.4, COLORS.PLUM_INK, variant === 'disabled' ? 0.55 : 1);
      bg.strokeRoundedRect(-hw, -hh + py, w, h, 11);
    };
    draw(false);

    const txt = this.scene.add
      .text(0, -1, label, {
        fontFamily: FONTS.TITLE,
        fontSize: '15px',
        fontStyle: 'bold',
        color: colors.text,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const container = this.scene.add.container(x, y, [bg, txt]);
    const interactive = variant === 'buy' || variant === 'equip' || variant === 'repair';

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
        txt.setY(-1);
      });
      hit.on('pointerdown', () => {
        draw(true);
        txt.setY(1);
      });
      hit.on('pointerup', () => {
        draw(false);
        txt.setY(-1);
        container.setScale(1);
        onClick();
      });
    }

    return container;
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
    const w = 260;
    const h = 54;
    const hw = w / 2;
    const hh = h / 2;
    const py = this.isNextPressed ? 2.5 : 0;

    const faceFill = this.isNextPressed
      ? 0x89b36b
      : this.isNextHovered
        ? 0xb5da94
        : 0xa4cb84;
    const bevelFill = 0x769f59;

    this.nextDayBg.clear();
    if (!this.isNextPressed) {
      this.nextDayBg.fillStyle(0x1f1126, 0.34);
      this.nextDayBg.fillRoundedRect(-hw + 2, -hh + 5, w, h, 14);
    }
    this.nextDayBg.fillStyle(bevelFill, 1);
    this.nextDayBg.fillRoundedRect(-hw, -hh + py, w, h, 14);
    this.nextDayBg.fillStyle(faceFill, 1);
    this.nextDayBg.fillRoundedRect(-hw, -hh + py, w, h - 5, 14);
    this.nextDayBg.lineStyle(3.2, COLORS.PLUM_INK, 1);
    this.nextDayBg.strokeRoundedRect(-hw, -hh + py, w, h, 14);
    this.nextDayLabel.setY(-2 + py);
  }

  private drawNightPlaque(
    x: number,
    y: number,
    w: number,
    h: number,
  ): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    g.fillStyle(0x1b0e24, 0.36);
    g.fillRoundedRect(x, y + 4, w, h, 12);
    g.fillStyle(NIGHT_PLAQUE_FILL, 0.96);
    g.fillRoundedRect(x, y, w, h, 12);
    g.lineStyle(3, NIGHT_PLAQUE_BORDER, 1);
    g.strokeRoundedRect(x, y, w, h, 12);
    return g;
  }

  private drawCrescentMoon(cx: number, cy: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    g.fillStyle(0xfff1c9, 1);
    g.fillCircle(cx, cy, 13);
    g.lineStyle(2.4, NIGHT_PLAQUE_BORDER, 1);
    g.strokeCircle(cx, cy, 13);
    g.fillStyle(NIGHT_PLAQUE_FILL, 1);
    g.fillCircle(cx + 6.5, cy - 2, 10.5);
    return g;
  }
}
