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
import type { DayReceiptSummary } from '../day/dailyStats';
import { formatTaka } from '../day/economy';
import {
  applyScreenPinnedScrollFactor,
  createScreenPinnedContainer,
} from '../utils/screenOverlay';

const INCOME_GREEN = '#4E8946';
const EXPENSE_RED = '#BA4B43';
const MUTED_INK = '#7D5C62';
const NIGHT_PLAQUE_FILL = 0x3f294d;
const NIGHT_PLAQUE_BORDER = 0x261530;

function formatSignedCurrency(amount: number, showPlus = false): string {
  return formatTaka(amount, showPlus);
}

function formatExpenseCurrency(amount: number): string {
  return amount > 0 ? formatTaka(-Math.abs(amount)) : formatTaka(0);
}

/**
 * Hand-drawn Day-End Financial Receipt screen inspired by Good Pizza, Great Pizza's
 * twilight closing receipt, styled authentically for Good Fuchka, Great Fuchka.
 */
export class DayEndReceiptOverlay {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly backdropImage: Phaser.GameObjects.Image;
  private readonly twilightVeil: Phaser.GameObjects.Rectangle;
  private readonly nightDayText: Phaser.GameObjects.Text;
  private readonly nightTimeText: Phaser.GameObjects.Text;
  private readonly nightBalanceText: Phaser.GameObjects.Text;
  private readonly shiftHoursText: Phaser.GameObjects.Text;
  private readonly receiptGroup: Phaser.GameObjects.Container;
  private readonly ribbonDayText: Phaser.GameObjects.Text;
  private readonly activityServedText: Phaser.GameObjects.Text;
  private readonly activitySuccessText: Phaser.GameObjects.Text;
  private readonly activitySatisfactionText: Phaser.GameObjects.Text;
  private readonly salesValueText: Phaser.GameObjects.Text;
  private readonly tipsValueText: Phaser.GameObjects.Text;
  private readonly rewardsNoteText: Phaser.GameObjects.Text;
  private readonly refundsValueText: Phaser.GameObjects.Text;
  private readonly suppliesValueText: Phaser.GameObjects.Text;
  private readonly gardenSavingsNoteText: Phaser.GameObjects.Text;
  private readonly rentValueText: Phaser.GameObjects.Text;
  private readonly netProfitLabelText: Phaser.GameObjects.Text;
  private readonly netProfitValueText: Phaser.GameObjects.Text;
  private readonly netProfitCashIcon: Phaser.GameObjects.Image;
  private readonly endingBalanceText: Phaser.GameObjects.Text;
  private readonly nextDayButton: Phaser.GameObjects.Container;
  private readonly nextDayButtonBg: Phaser.GameObjects.Graphics;
  private readonly nextDayButtonLabel: Phaser.GameObjects.Text;
  private readonly nextDayHitZone: Phaser.GameObjects.Zone;

  private isOpen = false;
  private isButtonHovered = false;
  private isButtonPressed = false;
  private onStartNextDay?: () => void;

  public constructor(scene: Phaser.Scene) {
    this.scene = scene;

    this.root = createScreenPinnedContainer(scene, 160, false);

    // 1. Cozy twilight exterior street backdrop + gentle indigo depth scrim
    this.backdropImage = scene.add
      .image(GAME_WIDTH / 2, GAME_HEIGHT / 2, ASSET_KEYS.DAYEND_TWILIGHT_BG)
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT);

    this.twilightVeil = scene.add
      .rectangle(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH,
        GAME_HEIGHT,
        0x221433,
        0.34,
      )
      .setInteractive(); // blocks clicks to underlying counter/prep views

    // 2. Top-Left Night HUD Plaque (crescent moon + NIGHT: N · 9:00 PM)
    const leftPlaque = this.drawNightPlaque(18, 14, 198, 54);
    const moonIcon = this.drawCrescentMoon(48, 41);
    this.nightDayText = scene.add
      .text(78, 22, 'NIGHT: 1', {
        fontFamily: FONTS.TITLE,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#E5D3EE',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0);
    this.nightTimeText = scene.add
      .text(78, 37, '9:00 PM', {
        fontFamily: FONTS.TITLE,
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#FFF9F0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0);

    // 3. Top-Right Cash HUD Plaque (ending balance)
    const rightPlaque = this.drawNightPlaque(GAME_WIDTH - 216, 14, 196, 54);
    const hudCashIcon = scene.add
      .image(GAME_WIDTH - 196, 42, ASSET_KEYS.HUD_ICON_CASH)
      .setOrigin(0.5)
      .setScale(0.45)
      .setAngle(-6);
    this.nightBalanceText = scene.add
      .text(GAME_WIDTH - 104, 41, '৳25.00', {
        fontFamily: FONTS.TITLE,
        fontSize: '23px',
        fontStyle: 'bold',
        color: '#FFF9F0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    // 4. Centered Paper Receipt with Torn Serrated Bottom Edge
    this.receiptGroup = scene.add.container(GAME_WIDTH / 2, 358);
    const paperW = 544;
    const paperH = 568;
    const paperGraphics = this.drawTornReceiptPaper(paperW, paperH);

    // Tiny top restaurant brand stamp + shift hours
    const topY = -paperH / 2;
    const miniEmblem = scene.add
      .image(-124, topY + 26, ASSET_KEYS.TITLE_FUCHKA_EMBLEM)
      .setOrigin(0.5)
      .setScale(0.115);

    const brandTitle = scene.add
      .text(14, topY + 20, 'GOOD FUCHKA, GREAT FUCHKA', {
        fontFamily: FONTS.TITLE,
        fontSize: '14px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.shiftHoursText = scene.add
      .text(14, topY + 37, `Daily Shift Receipt · ${getShiftHoursLabel()}`, {
        fontFamily: FONTS.UI,
        fontSize: '12px',
        fontStyle: '700',
        color: MUTED_INK,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    // Coral Swallowtail Ribbon Banner ("DAY: N") inspired by reference
    const ribbonY = topY + 56;
    const ribbonGraphic = this.drawCoralRibbon(0, ribbonY, 276, 40);
    this.ribbonDayText = scene.add
      .text(0, ribbonY + 20, 'DAY: 1', {
        fontFamily: FONTS.TITLE,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#FFFDF7',
        stroke: COLORS.PLUM_INK_HEX,
        strokeThickness: 3.5,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    // Daily Activity Summary Band (3 crisp columns inside warm paper inset)
    const activityY = topY + 114;
    const activityBox = scene.add.graphics();
    activityBox.fillStyle(0xf3e8d7, 0.86);
    activityBox.fillRoundedRect(-234, activityY, 468, 56, 12);
    activityBox.lineStyle(2, 0xd8c3aa, 1);
    activityBox.strokeRoundedRect(-234, activityY, 468, 56, 12);

    const colXs = [-154, 0, 154] as const;
    const activityHeaders = ['CUSTOMERS', 'ORDERS OK', 'SATISFACTION'] as const;
    const activityHeaderTexts = activityHeaders.map((label, idx) =>
      scene.add
        .text(colXs[idx]!, activityY + 14, label, {
          fontFamily: FONTS.UI,
          fontSize: '10.5px',
          fontStyle: '800',
          color: MUTED_INK,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5),
    );

    this.activityServedText = scene.add
      .text(colXs[0]!, activityY + 38, '0', {
        fontFamily: FONTS.TITLE,
        fontSize: '19px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.activitySuccessText = scene.add
      .text(colXs[1]!, activityY + 38, '0 / 0', {
        fontFamily: FONTS.TITLE,
        fontSize: '19px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.activitySatisfactionText = scene.add
      .text(colXs[2]!, activityY + 38, '100%', {
        fontFamily: FONTS.TITLE,
        fontSize: '19px',
        fontStyle: 'bold',
        color: INCOME_GREEN,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    // Financial Breakdown Rows (strictly aligned left labels + right tabular figures)
    const leftX = -226;
    const rightX = 226;
    const rowStyleLabel: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: FONTS.UI,
      fontSize: '21px',
      fontStyle: '700',
      color: COLORS.PLUM_INK_HEX,
      resolution: TEXT_RESOLUTION,
    };
    const rowStyleValue: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: FONTS.TITLE,
      fontSize: '22px',
      fontStyle: 'bold',
      color: INCOME_GREEN,
      resolution: TEXT_RESOLUTION,
    };

    const row1Y = topY + 202;
    const row2Y = topY + 238;
    const row3Y = topY + 286;
    const row4Y = topY + 322;
    const row5Y = topY + 358;

    const salesLabel = scene.add
      .text(leftX, row1Y, 'Sales', rowStyleLabel)
      .setOrigin(0, 0.5);
    this.salesValueText = scene.add
      .text(rightX, row1Y, '৳0.00', { ...rowStyleValue, color: INCOME_GREEN })
      .setOrigin(1, 0.5);

    const tipsLabel = scene.add
      .text(leftX, row2Y, 'Tips', rowStyleLabel)
      .setOrigin(0, 0.5);
    this.tipsValueText = scene.add
      .text(rightX, row2Y, '৳0.00', { ...rowStyleValue, color: INCOME_GREEN })
      .setOrigin(1, 0.5);

    this.rewardsNoteText = scene.add
      .text(leftX, row2Y + 21, '', {
        fontFamily: FONTS.UI,
        fontSize: '12.5px',
        fontStyle: 'bold',
        color: INCOME_GREEN,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5)
      .setVisible(false);

    const refundsLabel = scene.add
      .text(leftX, row3Y, 'Refunds', rowStyleLabel)
      .setOrigin(0, 0.5);
    this.refundsValueText = scene.add
      .text(rightX, row3Y, '৳0.00', { ...rowStyleValue, color: COLORS.PLUM_INK_HEX })
      .setOrigin(1, 0.5);

    const suppliesLabel = scene.add
      .text(leftX, row4Y - 3, 'Ingredient Costs', rowStyleLabel)
      .setOrigin(0, 0.5);
    this.suppliesValueText = scene.add
      .text(rightX, row4Y - 3, '৳0.00', { ...rowStyleValue, color: EXPENSE_RED })
      .setOrigin(1, 0.5);

    this.gardenSavingsNoteText = scene.add
      .text(leftX, row4Y + 15, '', {
        fontFamily: FONTS.UI,
        fontSize: '12.5px',
        fontStyle: 'bold',
        color: INCOME_GREEN,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5)
      .setVisible(false);

    const rentLabel = scene.add
      .text(leftX, row5Y + 4, 'Daily Rent', rowStyleLabel)
      .setOrigin(0, 0.5);
    this.rentValueText = scene.add
      .text(rightX, row5Y + 4, '-৳5.00', { ...rowStyleValue, color: EXPENSE_RED })
      .setOrigin(1, 0.5);

    // Perforated dashed divider line matching GPGP receipt
    const dividerY = topY + 402;
    const dashedLine = this.drawDashedDivider(-230, 230, dividerY);

    // Prominent Net Profit / Loss row with hand-drawn cash icon
    const profitY = topY + 446;
    this.netProfitLabelText = scene.add
      .text(leftX, profitY, 'Net Profit:', {
        fontFamily: FONTS.TITLE,
        fontSize: '27px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    this.netProfitValueText = scene.add
      .text(rightX, profitY, '+৳0.00', {
        fontFamily: FONTS.TITLE,
        fontSize: '29px',
        fontStyle: 'bold',
        color: INCOME_GREEN,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(1, 0.5);

    this.netProfitCashIcon = scene.add
      .image(rightX - 118, profitY + 1, ASSET_KEYS.HUD_ICON_CASH)
      .setOrigin(0.5)
      .setScale(0.35)
      .setAngle(-8);

    this.endingBalanceText = scene.add
      .text(0, topY + 492, 'Ending Register Balance: ৳25.00', {
        fontFamily: FONTS.UI,
        fontSize: '14.5px',
        fontStyle: '700',
        color: MUTED_INK,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.receiptGroup.add([
      paperGraphics,
      miniEmblem,
      brandTitle,
      this.shiftHoursText,
      ribbonGraphic,
      this.ribbonDayText,
      activityBox,
      ...activityHeaderTexts,
      this.activityServedText,
      this.activitySuccessText,
      this.activitySatisfactionText,
      salesLabel,
      this.salesValueText,
      tipsLabel,
      this.tipsValueText,
      this.rewardsNoteText,
      refundsLabel,
      this.refundsValueText,
      suppliesLabel,
      this.suppliesValueText,
      this.gardenSavingsNoteText,
      rentLabel,
      this.rentValueText,
      dashedLine,
      this.netProfitLabelText,
      this.netProfitCashIcon,
      this.netProfitValueText,
      this.endingBalanceText,
    ]);

    // 5. Matte Pistachio "After-Hours Shop →" Button in bottom-right corner
    this.nextDayButtonBg = scene.add.graphics();
    this.nextDayButtonLabel = scene.add
      .text(0, -2, 'After-Hours Shop →', {
        fontFamily: FONTS.TITLE,
        fontSize: '21px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.nextDayHitZone = scene.add
      .zone(0, 0, 256, 58)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    this.nextDayButton = scene.add.container(1112, 658, [
      this.nextDayButtonBg,
      this.nextDayButtonLabel,
      this.nextDayHitZone,
    ]);
    this.redrawNextDayButton();
    this.bindButtonEvents();

    this.root.add([
      this.backdropImage,
      this.twilightVeil,
      leftPlaque,
      moonIcon,
      this.nightDayText,
      this.nightTimeText,
      rightPlaque,
      hudCashIcon,
      this.nightBalanceText,
      this.receiptGroup,
      this.nextDayButton,
    ]);
    applyScreenPinnedScrollFactor(this.root);
  }

  public show(
    summary: DayReceiptSummary,
    onContinueToShop: () => void,
    extraShiftMinutes = 0,
  ): void {
    this.isOpen = true;
    this.isButtonHovered = false;
    this.isButtonPressed = false;
    this.onStartNextDay = onContinueToShop;

    // Populate real tracked values from gameplay
    this.nightDayText.setText(`NIGHT: ${summary.dayNumber}`);
    const closeMinutes = getEffectiveCloseMinutes(extraShiftMinutes);
    this.nightTimeText.setText(formatClockMinutes(closeMinutes, 1, extraShiftMinutes));
    this.shiftHoursText.setText(
      `Daily Shift Receipt · ${getShiftHoursLabel(extraShiftMinutes)}`,
    );
    this.nightBalanceText.setText(formatSignedCurrency(summary.closingBalance));
    this.ribbonDayText.setText(`DAY: ${summary.dayNumber}`);

    this.activityServedText.setText(String(summary.customersServed));
    this.activitySuccessText.setText(
      `${summary.successfulOrders} / ${summary.completedOrders}`,
    );
    this.activitySatisfactionText.setText(`${summary.averageSatisfaction}%`);
    this.activitySatisfactionText.setColor(
      summary.averageSatisfaction >= 75 ? INCOME_GREEN : EXPENSE_RED,
    );

    this.salesValueText.setText(
      formatSignedCurrency(summary.salesTotal, summary.salesTotal > 0),
    );
    this.tipsValueText.setText(
      formatSignedCurrency(summary.tipsTotal, summary.tipsTotal > 0),
    );
    if (summary.rewardsTotal > 0) {
      this.rewardsNoteText
        .setText(`★ Goals & Milestones Claimed: ${formatTaka(summary.rewardsTotal, true)}`)
        .setVisible(true);
    } else {
      this.rewardsNoteText.setVisible(false);
    }

    this.refundsValueText.setText(formatExpenseCurrency(summary.refundsTotal));
    this.refundsValueText.setColor(
      summary.refundsTotal > 0 ? EXPENSE_RED : COLORS.PLUM_INK_HEX,
    );

    this.suppliesValueText.setText(
      formatExpenseCurrency(summary.ingredientCosts),
    );
    this.suppliesValueText.setColor(
      summary.ingredientCosts > 0 ? EXPENSE_RED : COLORS.PLUM_INK_HEX,
    );

    if (summary.gardenSavings > 0) {
      this.gardenSavingsNoteText
        .setText(
          `🌿 Regular ${formatTaka(summary.grossIngredientCosts)} · Garden Saved ${formatTaka(summary.gardenSavings, true)}`,
        )
        .setVisible(true);
    } else {
      this.gardenSavingsNoteText.setVisible(false);
    }

    this.rentValueText.setText(formatExpenseCurrency(summary.operatingExpenses));
    this.rentValueText.setColor(
      summary.operatingExpenses > 0 ? EXPENSE_RED : COLORS.PLUM_INK_HEX,
    );

    const isNegativeProfit = summary.netProfit < 0;
    this.netProfitLabelText.setText(isNegativeProfit ? 'Net Loss:' : 'Net Profit:');
    this.netProfitValueText.setText(formatSignedCurrency(summary.netProfit, true));
    this.netProfitValueText.setColor(isNegativeProfit ? EXPENSE_RED : INCOME_GREEN);

    // Position the hand-drawn cash icon snugly to the left of the right-aligned profit value
    const valueWidth = this.netProfitValueText.width;
    this.netProfitCashIcon.setX(226 - valueWidth - 26);

    this.endingBalanceText.setText(
      `Ending Register Balance: ${formatSignedCurrency(summary.closingBalance)}`,
    );

    this.nextDayButtonLabel.setText('After-Hours Shop →');
    this.redrawNextDayButton();

    // Satisfying "just-printed" receipt slide-down reveal animation
    this.root.setVisible(true).setAlpha(0);
    this.receiptGroup.setY(282).setAlpha(0).setScale(0.96);
    this.nextDayButton.setAlpha(0).setScale(0.92);

    this.scene.tweens.killTweensOf(this.root);
    this.scene.tweens.killTweensOf(this.receiptGroup);
    this.scene.tweens.killTweensOf(this.nextDayButton);

    this.scene.tweens.add({
      targets: this.root,
      alpha: 1,
      duration: 280,
      ease: 'Quad.easeOut',
    });

    this.scene.tweens.add({
      targets: this.receiptGroup,
      y: 358,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      delay: 90,
      duration: 420,
      ease: 'Back.easeOut',
    });

    this.scene.tweens.add({
      targets: this.nextDayButton,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      delay: 320,
      duration: 240,
      ease: 'Back.easeOut',
    });
  }

  public hide(): void {
    this.isOpen = false;
    this.root.setVisible(false);
  }

  public isVisible(): boolean {
    return this.isOpen;
  }

  public triggerStartNextDay(): void {
    if (!this.isOpen) return;
    const cb = this.onStartNextDay;
    this.onStartNextDay = undefined;
    this.hide();
    cb?.();
  }

  public destroy(): void {
    this.root.destroy(true);
  }

  private bindButtonEvents(): void {
    this.nextDayHitZone.on('pointerover', () => {
      if (!this.isOpen) return;
      this.isButtonHovered = true;
      this.redrawNextDayButton();
      this.scene.tweens.killTweensOf(this.nextDayButton);
      this.scene.tweens.add({
        targets: this.nextDayButton,
        scaleX: 1.03,
        scaleY: 1.03,
        duration: 90,
        ease: 'Back.easeOut',
      });
    });

    this.nextDayHitZone.on('pointerout', () => {
      this.isButtonHovered = false;
      this.isButtonPressed = false;
      this.redrawNextDayButton();
      this.scene.tweens.killTweensOf(this.nextDayButton);
      this.scene.tweens.add({
        targets: this.nextDayButton,
        scaleX: 1,
        scaleY: 1,
        duration: 90,
        ease: 'Quad.easeOut',
      });
    });

    this.nextDayHitZone.on('pointerdown', () => {
      if (!this.isOpen) return;
      this.isButtonPressed = true;
      this.redrawNextDayButton();
      this.scene.tweens.killTweensOf(this.nextDayButton);
      this.scene.tweens.add({
        targets: this.nextDayButton,
        scaleX: 0.96,
        scaleY: 0.96,
        duration: 75,
        ease: 'Quad.easeOut',
      });
    });

    this.nextDayHitZone.on('pointerup', () => {
      if (!this.isOpen || !this.isButtonPressed) return;
      this.isButtonPressed = false;
      this.redrawNextDayButton();
      this.triggerStartNextDay();
    });
  }

  private redrawNextDayButton(): void {
    const w = 256;
    const h = 58;
    const hw = w / 2;
    const hh = h / 2;
    const pressY = this.isButtonPressed ? 3 : 0;

    // Matte pistachio green button matching GPGP "Okay" without any glossy reflections
    const faceFill = this.isButtonPressed
      ? 0x89b36b
      : this.isButtonHovered
        ? 0xb5da94
        : 0xa4cb84;
    const bevelFill = 0x769f59;

    this.nextDayButtonBg.clear();
    if (!this.isButtonPressed) {
      this.nextDayButtonBg.fillStyle(0x1f1126, 0.34);
      this.nextDayButtonBg.fillRoundedRect(-hw + 2, -hh + 6, w, h, 14);
    }
    this.nextDayButtonBg.fillStyle(bevelFill, 1);
    this.nextDayButtonBg.fillRoundedRect(-hw, -hh + pressY, w, h, 14);
    this.nextDayButtonBg.fillStyle(faceFill, 1);
    this.nextDayButtonBg.fillRoundedRect(-hw, -hh + pressY, w, h - 6, 14);
    this.nextDayButtonBg.lineStyle(3.2, COLORS.PLUM_INK, 1);
    this.nextDayButtonBg.strokeRoundedRect(-hw, -hh + pressY, w, h, 14);

    this.nextDayButtonLabel.setY(-2 + pressY);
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
    // Crisp hand-drawn crescent moon
    g.fillStyle(0xfff1c9, 1);
    g.fillCircle(cx, cy, 14);
    g.lineStyle(2.5, NIGHT_PLAQUE_BORDER, 1);
    g.strokeCircle(cx, cy, 14);
    // Cut out right crescent bite matching plaque background
    g.fillStyle(NIGHT_PLAQUE_FILL, 1);
    g.fillCircle(cx + 7, cy - 2, 11.5);
    return g;
  }

  private drawTornReceiptPaper(w: number, h: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    const hw = w / 2;
    const hh = h / 2;

    // Build an authentic hand-drawn jagged torn bottom edge (matching GPGP receipt!)
    const tornTeeth: [number, number][] = [
      [hw, hh - 10],
      [hw - 22, hh - 2],
      [hw - 48, hh - 14],
      [hw - 76, hh - 4],
      [hw - 108, hh - 16],
      [hw - 144, hh - 3],
      [hw - 178, hh - 15],
      [hw - 210, hh - 5],
      [hw - 246, hh - 14],
      [hw - 278, hh - 2],
      [hw - 314, hh - 16],
      [hw - 350, hh - 4],
      [hw - 386, hh - 15],
      [hw - 422, hh - 3],
      [hw - 458, hh - 14],
      [hw - 494, hh - 4],
      [-hw + 24, hh - 13],
      [-hw, hh - 2],
    ];

    const buildPaperPath = (dx: number, dy: number): Phaser.Math.Vector2[] => {
      const pts: Phaser.Math.Vector2[] = [
        new Phaser.Math.Vector2(-hw + dx, -hh + dy),
        new Phaser.Math.Vector2(hw + dx, -hh + dy),
      ];
      for (const [tx, ty] of tornTeeth) {
        pts.push(new Phaser.Math.Vector2(tx + dx, ty + dy));
      }
      return pts;
    };

    // Soft cast drop shadow
    g.fillStyle(0x1d0f28, 0.34);
    g.fillPoints(buildPaperPath(5, 10), true);

    // Warm matte off-white textured receipt paper
    const paperPts = buildPaperPath(0, 0);
    g.fillStyle(0xfdf8ef, 1);
    g.fillPoints(paperPts, true);

    // Subtle paper grain creases (hand-drawn cozy feel)
    g.lineStyle(1.5, 0xeee3d1, 0.55);
    g.lineBetween(-hw + 16, -hh + 140, hw - 24, -hh + 104);
    g.lineBetween(-hw + 32, hh - 120, hw - 18, hh - 152);
    g.lineBetween(-hw + 18, hh - 62, hw - 44, hh - 88);

    // Warm plum-brown hand-drawn outline
    g.lineStyle(3.4, COLORS.PLUM_INK, 1);
    g.strokePoints(paperPts, true, true);

    return g;
  }

  private drawCoralRibbon(
    cx: number,
    topY: number,
    w: number,
    h: number,
  ): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    const hw = w / 2;

    const pts = [
      new Phaser.Math.Vector2(cx - hw - 16, topY),
      new Phaser.Math.Vector2(cx + hw + 16, topY),
      new Phaser.Math.Vector2(cx + hw + 2, topY + h / 2),
      new Phaser.Math.Vector2(cx + hw + 16, topY + h),
      new Phaser.Math.Vector2(cx - hw - 16, topY + h),
      new Phaser.Math.Vector2(cx - hw - 2, topY + h / 2),
    ];

    // Subtle ribbon shadow on paper
    g.fillStyle(COLORS.PLUM_INK, 0.14);
    g.fillPoints(
      pts.map((p) => new Phaser.Math.Vector2(p.x, p.y + 4)),
      true,
    );

    // Matte coral ribbon body
    g.fillStyle(0xe56b52, 1);
    g.fillPoints(pts, true);

    // Clean warm inner stitch line
    g.lineStyle(1.6, 0xfff3e0, 0.65);
    g.lineBetween(cx - hw + 6, topY + 6, cx + hw - 6, topY + 6);
    g.lineBetween(cx - hw + 6, topY + h - 6, cx + hw - 6, topY + h - 6);

    g.lineStyle(2.8, COLORS.PLUM_INK, 1);
    g.strokePoints(pts, true, true);

    return g;
  }

  private drawDashedDivider(
    x1: number,
    x2: number,
    y: number,
  ): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    g.lineStyle(3.2, 0xc3adbd, 0.9);
    const dashLen = 14;
    const gapLen = 10;
    for (let x = x1; x < x2; x += dashLen + gapLen) {
      g.lineBetween(x, y, Math.min(x + dashLen, x2), y);
    }
    return g;
  }
}
