import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import {
  COLORS,
  FONTS,
  GAME_HEIGHT,
  GAME_WIDTH,
  TEXT_RESOLUTION,
} from '../constants';
import { getShiftHoursLabel } from '../day/dayClock';
import { formatTaka } from '../day/economy';
import {
  applyScreenPinnedScrollFactor,
  createScreenPinnedContainer,
} from '../utils/screenOverlay';

export interface DayOpeningOptions {
  readonly dayNumber: number;
  readonly openingBalance: number;
  readonly extraShiftMinutes?: number;
  readonly gardenNotice?: string;
  readonly onComplete: () => void;
}

const AUTO_DISMISS_MS = 1350;

/**
 * Brief, warm hand-drawn Day Opening card welcoming the player to the new shift.
 * Automatically transitions into Customer #1 arriving, or can be dismissed immediately on tap.
 */
export class DayOpeningOverlay {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly scrim: Phaser.GameObjects.Rectangle;
  private readonly card: Phaser.GameObjects.Container;
  private readonly dayRibbonText: Phaser.GameObjects.Text;
  private readonly subtitleText: Phaser.GameObjects.Text;
  private readonly fundsText: Phaser.GameObjects.Text;
  private readonly gardenNoticeText: Phaser.GameObjects.Text;

  private dismissTimer?: Phaser.Time.TimerEvent;
  private onCompleteCallback?: () => void;
  private isOpen = false;
  private isClosing = false;

  public constructor(scene: Phaser.Scene) {
    this.scene = scene;

    this.root = createScreenPinnedContainer(scene, 140, false);

    this.scrim = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x3b2226, 0.44)
      .setInteractive({ useHandCursor: true });

    this.scrim.on('pointerdown', () => {
      if (this.isOpen && !this.isClosing) {
        this.dismiss();
      }
    });

    this.card = scene.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2);

    // Warm parchment card with crisp plum-brown outline
    const cardW = 460;
    const cardH = 264;
    const hw = cardW / 2;
    const hh = cardH / 2;

    const cardBg = scene.add.graphics();
    cardBg.fillStyle(COLORS.PLUM_INK, 0.28);
    cardBg.fillRoundedRect(-hw + 3, -hh + 8, cardW, cardH, 22);
    cardBg.fillStyle(0xfdf5e6, 1);
    cardBg.fillRoundedRect(-hw, -hh, cardW, cardH, 22);
    cardBg.lineStyle(4, COLORS.PLUM_INK, 1);
    cardBg.strokeRoundedRect(-hw, -hh, cardW, cardH, 22);

    // Subtle decorative inner border
    cardBg.lineStyle(2, 0xe7cfa8, 0.9);
    cardBg.strokeRoundedRect(-hw + 12, -hh + 12, cardW - 24, cardH - 24, 15);

    // Coral swallowtail ribbon matching our Day-End receipt family
    const ribbon = scene.add.graphics();
    const rw = 214;
    const rh = 42;
    const ry = -hh + 18;
    ribbon.fillStyle(0xe56b52, 1);
    ribbon.beginPath();
    ribbon.moveTo(-rw / 2 - 14, ry);
    ribbon.lineTo(rw / 2 + 14, ry);
    ribbon.lineTo(rw / 2 + 2, ry + rh / 2);
    ribbon.lineTo(rw / 2 + 14, ry + rh);
    ribbon.lineTo(-rw / 2 - 14, ry + rh);
    ribbon.lineTo(-rw / 2 - 2, ry + rh / 2);
    ribbon.closePath();
    ribbon.fillPath();
    ribbon.lineStyle(3, COLORS.PLUM_INK, 1);
    ribbon.strokePath();

    this.dayRibbonText = scene.add
      .text(0, ry + rh / 2, 'DAY 1', {
        fontFamily: FONTS.TITLE,
        fontSize: '23px',
        fontStyle: 'bold',
        color: '#FFFDF7',
        stroke: COLORS.PLUM_INK_HEX,
        strokeThickness: 4,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    // Small illustrated fuchka emblem
    const emblem = scene.add
      .image(0, -14, ASSET_KEYS.TITLE_FUCHKA_EMBLEM)
      .setOrigin(0.5)
      .setScale(0.24);

    this.subtitleText = scene.add
      .text(0, 48, `Opening the doors · ${getShiftHoursLabel()}`, {
        fontFamily: FONTS.UI,
        fontSize: '16px',
        fontStyle: '700',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.fundsText = scene.add
      .text(0, 74, 'Opening Balance: $25.00', {
        fontFamily: FONTS.TITLE,
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#4F8A47',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.gardenNoticeText = scene.add
      .text(0, 103, '', {
        fontFamily: FONTS.UI,
        fontSize: '12.5px',
        fontStyle: 'bold',
        color: '#3D7A36',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5)
      .setVisible(false);

    this.card.add([
      cardBg,
      ribbon,
      this.dayRibbonText,
      emblem,
      this.subtitleText,
      this.fundsText,
      this.gardenNoticeText,
    ]);

    this.root.add([this.scrim, this.card]);
    applyScreenPinnedScrollFactor(this.root);
  }

  public show(options: DayOpeningOptions): void {
    this.clearTimer();
    this.isOpen = true;
    this.isClosing = false;
    this.onCompleteCallback = options.onComplete;

    this.dayRibbonText.setText(`DAY ${options.dayNumber}`);
    this.subtitleText.setText(
      `Opening the doors · ${getShiftHoursLabel(options.extraShiftMinutes ?? 0)}`,
    );
    this.fundsText.setText(`Opening Balance: ${formatTaka(options.openingBalance)}`);
    if (options.gardenNotice) {
      this.gardenNoticeText.setText(options.gardenNotice).setVisible(true);
    } else {
      this.gardenNoticeText.setVisible(false);
    }

    this.root.setVisible(true);
    this.scrim.setAlpha(0);
    this.card.setAlpha(0).setScale(0.9).setY(GAME_HEIGHT / 2 + 18);

    this.scene.tweens.killTweensOf(this.scrim);
    this.scene.tweens.killTweensOf(this.card);

    this.scene.tweens.add({
      targets: this.scrim,
      alpha: 0.44,
      duration: 240,
      ease: 'Quad.easeOut',
    });

    this.scene.tweens.add({
      targets: this.card,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      y: GAME_HEIGHT / 2,
      duration: 300,
      ease: 'Back.easeOut',
    });

    this.dismissTimer = this.scene.time.delayedCall(AUTO_DISMISS_MS, () => {
      this.dismiss();
    });
  }

  public dismiss(): void {
    if (!this.isOpen || this.isClosing) {
      return;
    }
    this.isClosing = true;
    this.clearTimer();

    this.scene.tweens.killTweensOf(this.scrim);
    this.scene.tweens.killTweensOf(this.card);

    this.scene.tweens.add({
      targets: this.scrim,
      alpha: 0,
      duration: 240,
      ease: 'Quad.easeIn',
    });

    this.scene.tweens.add({
      targets: this.card,
      alpha: 0,
      scaleX: 0.94,
      scaleY: 0.94,
      y: GAME_HEIGHT / 2 - 14,
      duration: 240,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        this.isOpen = false;
        this.isClosing = false;
        this.root.setVisible(false);
        const cb = this.onCompleteCallback;
        this.onCompleteCallback = undefined;
        cb?.();
      },
    });
  }

  public isVisible(): boolean {
    return this.isOpen;
  }

  public destroy(): void {
    this.clearTimer();
    this.root.destroy(true);
  }

  private clearTimer(): void {
    if (this.dismissTimer) {
      this.dismissTimer.remove(false);
      this.dismissTimer = undefined;
    }
  }
}
