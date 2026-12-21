import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import { COLORS, FONTS, GAME_WIDTH, TEXT_RESOLUTION } from '../constants';
import { formatTaka } from '../day/economy';
import { getReadyHarvestCount } from '../garden/gardenManager';
import { getMyPadNotificationCounts } from '../mypad/mypadManager';
import type { PatienceTier } from '../patience/patienceConfig';
import type { RestaurantState } from '../types';

const PLAQUE_FILL = 0x733f3b;
const PLAQUE_INNER_HIGHLIGHT = 0x8a514c;
const PLAQUE_HEIGHT = 54;
const PLAQUE_Y = 14;
const PLAQUE_RADIUS = 13;

interface PatienceVisualStyle {
  readonly barColor: number;
  readonly tintColor: number;
  readonly tintAlpha: number;
  readonly textColor: string;
}

const PATIENCE_TIER_STYLES: Readonly<Record<PatienceTier, PatienceVisualStyle>> = {
  happy: {
    barColor: 0x7cc160,
    tintColor: 0x7cc160,
    tintAlpha: 0.14,
    textColor: '#FFF9EE',
  },
  waiting: {
    barColor: 0xe5ae46,
    tintColor: 0xe5ae46,
    tintAlpha: 0.15,
    textColor: '#FFF9EE',
  },
  impatient: {
    barColor: 0xe37c39,
    tintColor: 0xe37c39,
    tintAlpha: 0.2,
    textColor: '#FFE5BD',
  },
  very_impatient: {
    barColor: 0xd94b45,
    tintColor: 0xd94b45,
    tintAlpha: 0.28,
    textColor: '#FFD1CA',
  },
  left: {
    barColor: 0xa64945,
    tintColor: 0xa64945,
    tintAlpha: 0.24,
    textColor: '#E8B2AC',
  },
};

/**
 * Clean, understated top HUD inspired by Good Pizza, Great Pizza and Good Coffee, Great Coffee.
 * Displays Day & Time, live Customer Patience inside the existing mood plaque, and Available Money.
 */
export class RestaurantHud {
  private readonly scene: Phaser.Scene;
  private readonly dayText: Phaser.GameObjects.Text;
  private readonly timeText: Phaser.GameObjects.Text;
  private readonly happinessText: Phaser.GameObjects.Text;
  private readonly moneyText: Phaser.GameObjects.Text;
  private readonly moodIcon: Phaser.GameObjects.Image;
  private readonly patienceMeterGraphics: Phaser.GameObjects.Graphics;
  private readonly mypadBadgeContainer: Phaser.GameObjects.Container;
  private readonly mypadBadgeText: Phaser.GameObjects.Text;
  private readonly gardenContainer: Phaser.GameObjects.Container;
  private readonly gardenBadgeContainer: Phaser.GameObjects.Container;
  private readonly gardenBadgeText: Phaser.GameObjects.Text;
  private readonly moodX: number;
  private readonly moodW = 128;
  private readonly moodIconBaseX: number;
  private readonly moodIconBaseY: number;
  private readonly hudStaticObjects: (
    | Phaser.GameObjects.Graphics
    | Phaser.GameObjects.Image
    | Phaser.GameObjects.Text
    | Phaser.GameObjects.Zone
    | Phaser.GameObjects.Container
  )[] = [];

  private targetRatio = 1;
  private displayedRatio = 1;
  private currentTier: PatienceTier = 'happy';
  private isPaused = false;
  private pulseClockMs = 0;
  private lastCustomerOrderId = -1;
  private hudVisible = true;
  private lastBadgeTotal = 0;
  private lastGardenUnlocked = false;
  private lastGardenReadyCount = 0;

  public constructor(
    scene: Phaser.Scene,
    initialState: RestaurantState,
    offsetX = 0,
    onPauseClick?: () => void,
    onMyPadClick?: () => void,
    onRecipeBookClick?: () => void,
    onGardenClick?: () => void,
    onDecorateClick?: () => void,
  ) {
    this.scene = scene;
    const ox = offsetX;

    // 1. Top-Left Plaque: Day & Time
    const dayX = ox + 20;
    const dayW = 206;
    this.drawPlaque(scene, dayX, PLAQUE_Y, dayW, PLAQUE_HEIGHT);

    this.hudStaticObjects.push(
      scene.add
        .image(dayX + 30, PLAQUE_Y + PLAQUE_HEIGHT / 2, ASSET_KEYS.HUD_ICON_SUN)
        .setOrigin(0.5)
        .setScale(0.36)
        .setDepth(52),
    );

    this.dayText = scene.add
      .text(dayX + 64, PLAQUE_Y + 9, '', {
        fontFamily: FONTS.TITLE,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#FAD79B',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0)
      .setDepth(52);

    this.timeText = scene.add
      .text(dayX + 64, PLAQUE_Y + 24, '', {
        fontFamily: FONTS.TITLE,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#FFF9EE',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0)
      .setDepth(52);

    // 2. Adjacent Top-Left Plaque: Customer Patience Meter (reusing existing mood plaque)
    this.moodX = dayX + dayW + 14;
    this.drawPlaque(scene, this.moodX, PLAQUE_Y, this.moodW, PLAQUE_HEIGHT);

    this.patienceMeterGraphics = scene.add.graphics().setDepth(51);

    this.moodIconBaseX = this.moodX + 30;
    this.moodIconBaseY = PLAQUE_Y + PLAQUE_HEIGHT / 2 - 3;
    this.moodIcon = scene.add
      .image(this.moodIconBaseX, this.moodIconBaseY, ASSET_KEYS.HUD_ICON_MOOD)
      .setOrigin(0.5)
      .setScale(0.32)
      .setDepth(52);

    this.happinessText = scene.add
      .text(this.moodX + 58, PLAQUE_Y + PLAQUE_HEIGHT / 2 - 3, '', {
        fontFamily: FONTS.TITLE,
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#FFF9EE',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5)
      .setDepth(52);

    // 3. Top-Right Pause Button Plaque (hand-drawn || control, desktop & touch friendly)
    const pauseW = 54;
    const pauseX = ox + GAME_WIDTH - pauseW - 20;
    this.drawPlaque(scene, pauseX, PLAQUE_Y, pauseW, PLAQUE_HEIGHT);
    const pauseBars = scene.add.graphics().setDepth(52);
    this.hudStaticObjects.push(pauseBars);
    pauseBars.fillStyle(0xfff9ee, 1);
    pauseBars.fillRoundedRect(pauseX + 17, PLAQUE_Y + 15, 7, 24, 3);
    pauseBars.fillRoundedRect(pauseX + 30, PLAQUE_Y + 15, 7, 24, 3);
    pauseBars.lineStyle(1.8, COLORS.PLUM_INK, 0.9);
    pauseBars.strokeRoundedRect(pauseX + 17, PLAQUE_Y + 15, 7, 24, 3);
    pauseBars.strokeRoundedRect(pauseX + 30, PLAQUE_Y + 15, 7, 24, 3);

    if (onPauseClick) {
      const pauseHit = scene.add
        .zone(pauseX + pauseW / 2, PLAQUE_Y + PLAQUE_HEIGHT / 2, pauseW, PLAQUE_HEIGHT)
        .setOrigin(0.5)
        .setDepth(55)
        .setInteractive({ useHandCursor: true });
      pauseHit.on('pointerup', () => onPauseClick());
      this.hudStaticObjects.push(pauseHit);
    }

    // 3b. Adjacent Top-Right MyPad Tablet Button Plaque (with live notification badge)
    const mypadW = 54;
    const mypadX = pauseX - mypadW - 10;
    this.drawPlaque(scene, mypadX, PLAQUE_Y, mypadW, PLAQUE_HEIGHT);
    const padIcon = scene.add.graphics().setDepth(52);
    this.hudStaticObjects.push(padIcon);
    padIcon.fillStyle(0xfff9ee, 1);
    padIcon.fillRoundedRect(mypadX + 12, PLAQUE_Y + 13, 30, 28, 6);
    padIcon.lineStyle(2, COLORS.PLUM_INK, 1);
    padIcon.strokeRoundedRect(mypadX + 12, PLAQUE_Y + 13, 30, 28, 6);
    padIcon.fillStyle(0xb85549, 1);
    padIcon.fillRect(mypadX + 14, PLAQUE_Y + 15, 26, 6);
    padIcon.fillStyle(0xf5c452, 1);
    padIcon.fillCircle(mypadX + 21, PLAQUE_Y + 28, 3.2);
    padIcon.fillStyle(0x79b2c4, 1);
    padIcon.fillCircle(mypadX + 33, PLAQUE_Y + 28, 3.2);

    const badgeG = scene.add.graphics();
    badgeG.fillStyle(0xd9453c, 1);
    badgeG.fillCircle(0, 0, 10);
    badgeG.lineStyle(2, COLORS.PLUM_INK, 1);
    badgeG.strokeCircle(0, 0, 10);
    this.mypadBadgeText = scene.add
      .text(0, 0, '', {
        fontFamily: FONTS.TITLE,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#FFFDF7',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.mypadBadgeContainer = scene.add
      .container(mypadX + mypadW - 4, PLAQUE_Y + 6, [badgeG, this.mypadBadgeText])
      .setDepth(56)
      .setVisible(false);

    if (onMyPadClick) {
      const padHit = scene.add
        .zone(mypadX + mypadW / 2, PLAQUE_Y + PLAQUE_HEIGHT / 2, mypadW, PLAQUE_HEIGHT)
        .setOrigin(0.5)
        .setDepth(55)
        .setInteractive({ useHandCursor: true });
      padHit.on('pointerup', () => onMyPadClick());
      this.hudStaticObjects.push(padHit);
    }

    // 3c. Adjacent Top-Right Illustrated Open Recipe Book Plaque
    const bookW = 54;
    const bookX = mypadX - bookW - 10;
    this.drawPlaque(scene, bookX, PLAQUE_Y, bookW, PLAQUE_HEIGHT);
    const bookIcon = scene.add.graphics().setDepth(52);
    this.hudStaticObjects.push(bookIcon);
    // Terracotta hardcover backing
    bookIcon.fillStyle(0xb85549, 1);
    bookIcon.fillRoundedRect(bookX + 9, PLAQUE_Y + 14, 36, 26, 4);
    bookIcon.lineStyle(1.8, COLORS.PLUM_INK, 1);
    bookIcon.strokeRoundedRect(bookX + 9, PLAQUE_Y + 14, 36, 26, 4);
    // Open cream left & right pages
    bookIcon.fillStyle(0xfff9ee, 1);
    bookIcon.fillRoundedRect(bookX + 12, PLAQUE_Y + 16, 15, 22, 2);
    bookIcon.fillRoundedRect(bookX + 27, PLAQUE_Y + 16, 15, 22, 2);
    bookIcon.lineStyle(1.6, COLORS.PLUM_INK, 0.9);
    bookIcon.lineBetween(bookX + 27, PLAQUE_Y + 16, bookX + 27, PLAQUE_Y + 38);
    // Tiny recipe bookmark & page lines
    bookIcon.fillStyle(0xe86d5a, 1);
    bookIcon.fillRect(bookX + 14, PLAQUE_Y + 19, 10, 3);
    bookIcon.fillStyle(0xd4a45e, 1);
    bookIcon.fillCircle(bookX + 34, PLAQUE_Y + 25, 4.2);
    bookIcon.lineStyle(1.4, 0x8b6a64, 0.8);
    bookIcon.lineBetween(bookX + 14, PLAQUE_Y + 26, bookX + 24, PLAQUE_Y + 26);
    bookIcon.lineBetween(bookX + 14, PLAQUE_Y + 31, bookX + 22, PLAQUE_Y + 31);
    bookIcon.lineBetween(bookX + 30, PLAQUE_Y + 33, bookX + 39, PLAQUE_Y + 33);

    if (onRecipeBookClick) {
      const bookHit = scene.add
        .zone(bookX + bookW / 2, PLAQUE_Y + PLAQUE_HEIGHT / 2, bookW, PLAQUE_HEIGHT)
        .setOrigin(0.5)
        .setDepth(55)
        .setInteractive({ useHandCursor: true });
      bookHit.on('pointerup', () => onRecipeBookClick());
      this.hudStaticObjects.push(bookHit);
    }

    // 4. Top-Right Plaque: Available Money with overlapping hand-drawn cash icon
    const moneyW = 186;
    const moneyX = bookX - moneyW - 12;
    this.drawPlaque(scene, moneyX, PLAQUE_Y, moneyW, PLAQUE_HEIGHT);

    this.hudStaticObjects.push(
      scene.add
        .image(moneyX + 18, PLAQUE_Y + PLAQUE_HEIGHT / 2 + 1, ASSET_KEYS.HUD_ICON_CASH)
        .setOrigin(0.5)
        .setScale(0.45)
        .setAngle(-6)
        .setDepth(53),
    );

    this.moneyText = scene.add
      .text(moneyX + 114, PLAQUE_Y + PLAQUE_HEIGHT / 2, '', {
        fontFamily: FONTS.TITLE,
        fontSize: '23px',
        fontStyle: 'bold',
        color: '#FFF9EE',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5)
      .setDepth(52);

    // 4b. Optional Kitchen Garden Plaque (shown left of Money plaque once unlocked on Day 10+)
    const gardenW = 54;
    const gardenX = moneyX - gardenW - 10;
    this.gardenContainer = scene.add
      .container(0, 0)
      .setDepth(52)
      .setVisible(false);

    const gardenBg = scene.add.graphics();
    gardenBg.fillStyle(COLORS.PLUM_INK, 0.24);
    gardenBg.fillRoundedRect(gardenX, PLAQUE_Y + 4, gardenW, PLAQUE_HEIGHT, PLAQUE_RADIUS);
    gardenBg.fillStyle(0x4a7745, 0.98);
    gardenBg.fillRoundedRect(gardenX, PLAQUE_Y, gardenW, PLAQUE_HEIGHT, PLAQUE_RADIUS);
    gardenBg.fillStyle(0x6ca063, 0.4);
    gardenBg.fillRoundedRect(gardenX + 4, PLAQUE_Y + 4, gardenW - 8, 12, 6);
    gardenBg.lineStyle(3.2, COLORS.PLUM_INK, 1);
    gardenBg.strokeRoundedRect(gardenX, PLAQUE_Y, gardenW, PLAQUE_HEIGHT, PLAQUE_RADIUS);

    // Hand-drawn terracotta pot & twin green sprout icon
    const sproutG = scene.add.graphics();
    const gx = gardenX + gardenW / 2;
    const gy = PLAQUE_Y + PLAQUE_HEIGHT / 2;
    sproutG.fillStyle(0xd2724b, 1);
    sproutG.fillRoundedRect(gx - 9, gy + 3, 18, 12, 3);
    sproutG.lineStyle(1.8, COLORS.PLUM_INK, 1);
    sproutG.strokeRoundedRect(gx - 9, gy + 3, 18, 12, 3);
    sproutG.lineStyle(2.4, 0xd8f5bd, 1);
    sproutG.lineBetween(gx, gy + 3, gx, gy - 7);
    sproutG.fillStyle(0x9be06b, 1);
    sproutG.fillEllipse(gx - 7, gy - 6, 13, 8);
    sproutG.fillEllipse(gx + 7, gy - 8, 13, 8);
    sproutG.lineStyle(1.6, COLORS.PLUM_INK, 0.95);
    sproutG.strokeEllipse(gx - 7, gy - 6, 13, 8);
    sproutG.strokeEllipse(gx + 7, gy - 8, 13, 8);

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
    this.gardenBadgeContainer = scene.add
      .container(gardenX + gardenW - 4, PLAQUE_Y + 6, [gBadgeBg, this.gardenBadgeText])
      .setVisible(false);

    this.gardenContainer.add([gardenBg, sproutG, this.gardenBadgeContainer]);

    if (onGardenClick) {
      const gardenHit = scene.add
        .zone(gardenX + gardenW / 2, PLAQUE_Y + PLAQUE_HEIGHT / 2, gardenW, PLAQUE_HEIGHT)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      gardenHit.on('pointerup', () => {
        if (this.gardenContainer.visible) {
          onGardenClick();
        }
      });
      this.gardenContainer.add(gardenHit);
    }

    // 4c. Live Room Customisation Plaque (hand-drawn paint-roller motif on Counter HUD)
    if (onDecorateClick) {
      const decorW = 54;
      const decorX = gardenX - decorW - 10;
      const decorBg = scene.add.graphics().setDepth(50);
      decorBg.fillStyle(COLORS.PLUM_INK, 0.24);
      decorBg.fillRoundedRect(decorX, PLAQUE_Y + 4, decorW, PLAQUE_HEIGHT, PLAQUE_RADIUS);
      decorBg.fillStyle(0xb65d3a, 0.98);
      decorBg.fillRoundedRect(decorX, PLAQUE_Y, decorW, PLAQUE_HEIGHT, PLAQUE_RADIUS);
      decorBg.fillStyle(0xe5a638, 0.34);
      decorBg.fillRoundedRect(decorX + 4, PLAQUE_Y + 4, decorW - 8, 12, 6);
      decorBg.lineStyle(3.2, COLORS.PLUM_INK, 1);
      decorBg.strokeRoundedRect(decorX, PLAQUE_Y, decorW, PLAQUE_HEIGHT, PLAQUE_RADIUS);
      this.hudStaticObjects.push(decorBg);

      // Illustrated paint roller icon
      const rollerG = scene.add.graphics().setDepth(52);
      const rx = decorX + decorW / 2;
      const ry = PLAQUE_Y + PLAQUE_HEIGHT / 2;
      rollerG.fillStyle(0xfff9ee, 1);
      rollerG.fillRoundedRect(rx - 14, ry - 15, 24, 11, 4);
      rollerG.fillStyle(0xf2b53b, 1);
      rollerG.fillRoundedRect(rx - 14, ry - 15, 24, 5, 3);
      rollerG.lineStyle(1.8, COLORS.PLUM_INK, 1);
      rollerG.strokeRoundedRect(rx - 14, ry - 15, 24, 11, 4);
      // Metal frame & handle
      rollerG.lineStyle(2.4, 0xfff9ee, 1);
      rollerG.lineBetween(rx + 10, ry - 9, rx + 14, ry - 9);
      rollerG.lineBetween(rx + 14, ry - 9, rx + 14, ry + 1);
      rollerG.lineBetween(rx + 14, ry + 1, rx - 1, ry + 1);
      rollerG.lineBetween(rx - 1, ry + 1, rx - 1, ry + 6);
      rollerG.fillStyle(0xf2b53b, 1);
      rollerG.fillRoundedRect(rx - 5, ry + 5, 8, 12, 3);
      rollerG.lineStyle(1.8, COLORS.PLUM_INK, 1);
      rollerG.strokeRoundedRect(rx - 5, ry + 5, 8, 12, 3);
      this.hudStaticObjects.push(rollerG);

      const decorHit = scene.add
        .zone(decorX + decorW / 2, PLAQUE_Y + PLAQUE_HEIGHT / 2, decorW, PLAQUE_HEIGHT)
        .setOrigin(0.5)
        .setDepth(55)
        .setInteractive({ useHandCursor: true });
      decorHit.on('pointerup', () => {
        if (this.hudVisible) {
          onDecorateClick();
        }
      });
      this.hudStaticObjects.push(decorHit);
    }

    this.hudStaticObjects.push(
      this.dayText,
      this.timeText,
      this.happinessText,
      this.moneyText,
      this.moodIcon,
      this.patienceMeterGraphics,
    );

    this.syncWithState(initialState);
  }

  public setVisible(visible: boolean): void {
    this.hudVisible = visible;
    for (const obj of this.hudStaticObjects) {
      obj.setVisible(visible);
    }
    this.mypadBadgeContainer.setVisible(visible && this.lastBadgeTotal > 0);
    this.gardenContainer.setVisible(visible && this.lastGardenUnlocked);
    this.gardenBadgeContainer.setVisible(
      visible && this.lastGardenUnlocked && this.lastGardenReadyCount > 0,
    );
  }

  public syncWithState(state: RestaurantState): void {
    const dayPrefix = state.isClosingTimeReached
      ? `DAY ${state.dayNumber} · CLOSING`
      : `DAY ${state.dayNumber}`;
    this.dayText.setText(dayPrefix);
    this.dayText.setColor(state.isClosingTimeReached ? '#FFB49B' : '#FAD79B');
    this.timeText.setText(state.timeLabel);
    this.timeText.setColor(state.isClosingTimeReached ? '#FFE0B5' : '#FFF9EE');

    this.syncPatienceOnly(state);

    this.moneyText.setText(formatTaka(state.money));
    const badgeTotal = getMyPadNotificationCounts(
      state.mypadProgress,
      state.customerRecords,
    ).total;
    this.lastBadgeTotal = badgeTotal;
    this.mypadBadgeContainer.setVisible(this.hudVisible && badgeTotal > 0);
    if (badgeTotal > 0) {
      this.mypadBadgeText.setText(String(badgeTotal));
    }

    const gardenUnlocked = state.gardenProgress.unlocked;
    this.lastGardenUnlocked = gardenUnlocked;
    this.gardenContainer.setVisible(this.hudVisible && gardenUnlocked);
    if (gardenUnlocked) {
      const readyCount = getReadyHarvestCount(state.gardenProgress);
      this.lastGardenReadyCount = readyCount;
      this.gardenBadgeContainer.setVisible(this.hudVisible && readyCount > 0);
      if (readyCount > 0) {
        this.gardenBadgeText.setText(String(readyCount));
      }
    } else {
      this.lastGardenReadyCount = 0;
    }
  }

  /**
   * Lightweight frame-safe update of only the patience plaque target & percentage text.
   */
  public syncPatienceOnly(state: RestaurantState): void {
    const patience = state.customerPatience;
    const nextRatio = Math.max(0, Math.min(1, patience.current / 100));
    const orderChanged = this.lastCustomerOrderId !== state.activeOrder.id;
    this.lastCustomerOrderId = state.activeOrder.id;

    this.targetRatio = nextRatio;
    this.currentTier = patience.tier;
    this.isPaused = state.isPaused || state.dayPhase !== 'open';

    // Snap immediately when a fresh customer arrives or patience increases
    if (orderChanged || nextRatio > this.displayedRatio) {
      this.displayedRatio = nextRatio;
    }

    const style = PATIENCE_TIER_STYLES[patience.tier];
    this.happinessText.setText(`${patience.displayPercent}%`);
    this.happinessText.setColor(style.textColor);
    this.redrawPatienceGauge(0);
  }

  /**
   * Smoothly animates the inset patience bar fill and low-patience warning pulse.
   */
  public update(deltaMs: number): void {
    const safeDeltaMs = Math.min(100, Math.max(0, deltaMs));
    let needsRedraw = false;

    const diff = this.targetRatio - this.displayedRatio;
    if (Math.abs(diff) > 0.0008) {
      const lerpAlpha = 1 - Math.exp((-safeDeltaMs / 1000) * 11);
      this.displayedRatio += diff * lerpAlpha;
      if (Math.abs(this.targetRatio - this.displayedRatio) <= 0.0008) {
        this.displayedRatio = this.targetRatio;
      }
      needsRedraw = true;
    }

    if (
      !this.isPaused &&
      (this.currentTier === 'very_impatient' || this.currentTier === 'impatient')
    ) {
      this.pulseClockMs += safeDeltaMs;
      const isUrgent = this.currentTier === 'very_impatient';
      const pulsePhase =
        (Math.sin((this.pulseClockMs / (isUrgent ? 210 : 460)) * Math.PI * 2) + 1) * 0.5;
      const scaleBoost = isUrgent ? 0.032 * pulsePhase : 0.012 * pulsePhase;
      this.moodIcon.setScale(0.32 + scaleBoost);
      this.moodIcon.setAngle(
        isUrgent ? Math.sin(this.pulseClockMs / 95) * 6 : Math.sin(this.pulseClockMs / 240) * 2.5,
      );
      needsRedraw = true;
    } else {
      this.pulseClockMs = 0;
      if (this.moodIcon.scaleX !== 0.32 || this.moodIcon.angle !== 0) {
        this.moodIcon.setScale(0.32);
        this.moodIcon.setAngle(0);
        needsRedraw = true;
      }
    }

    if (needsRedraw) {
      const warningPulse =
        !this.isPaused && this.currentTier === 'very_impatient'
          ? (Math.sin((this.pulseClockMs / 210) * Math.PI * 2) + 1) * 0.5
          : 0;
      this.redrawPatienceGauge(warningPulse);
    }
  }

  /**
   * Subtle immediate visual feedback beneath the existing patience plaque when asking "What?".
   */
  public playClarificationDropFeedback(penaltyAmount: number): void {
    this.scene.tweens.killTweensOf(this.moodIcon);
    this.moodIcon.setPosition(this.moodIconBaseX, this.moodIconBaseY);
    this.scene.tweens.add({
      targets: this.moodIcon,
      x: this.moodIconBaseX + 3,
      duration: 55,
      yoyo: true,
      repeat: 2,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this.moodIcon.setPosition(this.moodIconBaseX, this.moodIconBaseY);
      },
    });

    const badgeText = this.scene.add
      .text(0, 0, `-${Math.round(penaltyAmount)}%`, {
        fontFamily: FONTS.TITLE,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#FFFDF7',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const w = Math.max(54, badgeText.width + 16);
    const h = 24;
    const badgeBg = this.scene.add.graphics();
    badgeBg.fillStyle(0xcf5648, 0.96);
    badgeBg.fillRoundedRect(-w / 2, -h / 2, w, h, 9);
    badgeBg.lineStyle(2, COLORS.PLUM_INK, 0.95);
    badgeBg.strokeRoundedRect(-w / 2, -h / 2, w, h, 9);

    const pop = this.scene.add
      .container(
        this.moodX + this.moodW / 2,
        PLAQUE_Y + PLAQUE_HEIGHT + 16,
        [badgeBg, badgeText],
      )
      .setDepth(56)
      .setScale(0.82)
      .setAlpha(0);

    this.scene.tweens.add({
      targets: pop,
      y: PLAQUE_Y + PLAQUE_HEIGHT + 24,
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      duration: 150,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.scene.tweens.add({
          targets: pop,
          y: PLAQUE_Y + PLAQUE_HEIGHT + 36,
          alpha: 0,
          delay: 460,
          duration: 260,
          ease: 'Cubic.easeIn',
          onComplete: () => pop.destroy(),
        });
      },
    });
  }

  private redrawPatienceGauge(warningPulse: number): void {
    const g = this.patienceMeterGraphics;
    const style = PATIENCE_TIER_STYLES[this.currentTier];
    const x = this.moodX;
    const y = PLAQUE_Y;
    const w = this.moodW;
    const h = PLAQUE_HEIGHT;

    g.clear();

    // Subtle interior tint shift reflecting current patience state inside the existing plaque
    const tintAlpha = style.tintAlpha + warningPulse * 0.16;
    g.fillStyle(style.tintColor, tintAlpha);
    g.fillRoundedRect(x + 3, y + 3, w - 6, h - 6, PLAQUE_RADIUS - 2);

    // Crisp recessed progress gauge tucked cleanly along the lower interior edge of the plaque
    const barX = x + 10;
    const barY = y + h - 11;
    const barW = w - 20;
    const barH = 6;
    const barRadius = 3;

    g.fillStyle(0x451f22, 0.78);
    g.fillRoundedRect(barX, barY, barW, barH, barRadius);

    const fillW = Math.max(0, Math.min(barW, barW * this.displayedRatio));
    if (fillW > 1) {
      g.fillStyle(style.barColor, 0.98);
      g.fillRoundedRect(
        barX,
        barY,
        fillW,
        barH,
        Math.min(barRadius, fillW / 2),
      );
    }

    // Subtle pulsing warning border highlight only in very_impatient (<= 25%) state
    if (this.currentTier === 'very_impatient') {
      g.lineStyle(2.4, 0xff8a7a, 0.32 + warningPulse * 0.52);
      g.strokeRoundedRect(x + 2, y + 2, w - 4, h - 4, PLAQUE_RADIUS - 1);
    }
  }

  private drawPlaque(
    scene: Phaser.Scene,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    const g = scene.add.graphics().setDepth(50);
    this.hudStaticObjects.push(g);

    // Subtle grounded shadow
    g.fillStyle(COLORS.PLUM_INK, 0.24);
    g.fillRoundedRect(x, y + 4, width, height, PLAQUE_RADIUS);

    // Main warm cocoa plaque body
    g.fillStyle(PLAQUE_FILL, 0.96);
    g.fillRoundedRect(x, y, width, height, PLAQUE_RADIUS);

    // Soft top highlight rim
    g.fillStyle(PLAQUE_INNER_HIGHLIGHT, 0.42);
    g.fillRoundedRect(x + 4, y + 4, width - 8, 12, 6);

    // Crisp warm plum-brown outline matching the world illustration
    g.lineStyle(3.2, COLORS.PLUM_INK, 1);
    g.strokeRoundedRect(x, y, width, height, PLAQUE_RADIUS);
  }
}
