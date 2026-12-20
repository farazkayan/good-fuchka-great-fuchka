import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import {
  COLORS,
  FONTS,
  GAME_HEIGHT,
  GAME_WIDTH,
  TEXT_RESOLUTION,
} from '../constants';
import type { RestaurantState } from '../types';
import { uiSound } from '../utils/audio';
import {
  applyScreenPinnedScrollFactor,
  createScreenPinnedContainer,
} from '../utils/screenOverlay';

export interface PauseMenuCallbacks {
  readonly onResume: () => void;
  readonly onOpenSettings: () => void;
  readonly onSaveAndReturnHome: () => void;
  readonly onCloseRestaurantEarly: () => void;
}

interface PauseButtonSpec {
  readonly label: string;
  readonly face: number;
  readonly bevel: number;
  readonly textColor: string;
  readonly onClick: () => void;
}

/**
 * Hand-drawn Pause & Early-Close Confirmation overlay consistent with Good Fuchka, Great Fuchka.
 * Blocks all underlying gameplay input while open and keeps the dimmed restaurant visible behind.
 */
export class PauseMenuOverlay {
  private readonly scene: Phaser.Scene;
  private readonly callbacks: PauseMenuCallbacks;
  private readonly root: Phaser.GameObjects.Container;
  private readonly mainPanel: Phaser.GameObjects.Container;
  private readonly confirmPanel: Phaser.GameObjects.Container;
  private readonly shiftMetaText: Phaser.GameObjects.Text;
  private readonly autoPauseNote: Phaser.GameObjects.Text;

  private isOpen = false;
  private isConfirmingEarlyClose = false;

  public constructor(scene: Phaser.Scene, callbacks: PauseMenuCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;

    this.root = createScreenPinnedContainer(scene, 180, false);

    // Dimmed interactive veil blocking all restaurant / kitchen interactions
    const veil = scene.add
      .rectangle(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH,
        GAME_HEIGHT,
        0x1d1022,
        0.56,
      )
      .setInteractive();

    // =========================================================================
    // MAIN PAUSE CARD
    // =========================================================================
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const w = 440;
    const h = 446;

    const cardG = scene.add.graphics();
    cardG.fillStyle(0x160a1c, 0.38);
    cardG.fillRoundedRect(cx - w / 2 + 4, cy - h / 2 + 7, w, h, 20);
    cardG.fillStyle(0xfffaf0, 1);
    cardG.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 20);
    // Warm header ribbon
    cardG.fillStyle(0x733f3b, 1);
    cardG.fillRoundedRect(cx - w / 2 + 14, cy - h / 2 + 14, w - 28, 62, 13);
    cardG.lineStyle(2.8, COLORS.PLUM_INK, 1);
    cardG.strokeRoundedRect(cx - w / 2 + 14, cy - h / 2 + 14, w - 28, 62, 13);
    // Outer border
    cardG.lineStyle(3.6, COLORS.PLUM_INK, 1);
    cardG.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 20);

    const emblem = scene.add
      .image(cx - 134, cy - h / 2 + 45, ASSET_KEYS.TITLE_FUCHKA_EMBLEM)
      .setScale(0.11);

    const title = scene.add
      .text(cx + 12, cy - h / 2 + 45, 'PAUSED', {
        fontFamily: FONTS.TITLE,
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#FFF9EE',
        stroke: COLORS.PLUM_INK_HEX,
        strokeThickness: 4,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.shiftMetaText = scene.add
      .text(cx, cy - h / 2 + 96, 'Day 1 · 12:00 PM', {
        fontFamily: FONTS.TITLE,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#7A514E',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.autoPauseNote = scene.add
      .text(cx, cy - h / 2 + 118, 'Auto-paused while you were away · Shift saved safely', {
        fontFamily: FONTS.UI,
        fontSize: '12.5px',
        fontStyle: '700',
        color: '#4A8443',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5)
      .setVisible(false);

    const buttons: readonly PauseButtonSpec[] = [
      {
        label: 'Resume Restaurant',
        face: 0x9ec87d,
        bevel: 0x719b54,
        textColor: COLORS.PLUM_INK_HEX,
        onClick: () => {
          uiSound.playTap();
          this.callbacks.onResume();
        },
      },
      {
        label: 'Settings',
        face: 0xf4e8dc,
        bevel: 0xd6c1ae,
        textColor: COLORS.PLUM_INK_HEX,
        onClick: () => {
          uiSound.playTap();
          this.callbacks.onOpenSettings();
        },
      },
      {
        label: 'Save & Return Home',
        face: 0xf5ca69,
        bevel: 0xd19c36,
        textColor: COLORS.PLUM_INK_HEX,
        onClick: () => {
          uiSound.playTap();
          this.callbacks.onSaveAndReturnHome();
        },
      },
      {
        label: 'Close Restaurant Early',
        face: 0xe87d5b,
        bevel: 0xc05536,
        textColor: '#FFFDF7',
        onClick: () => {
          uiSound.playTap();
          this.showEarlyCloseConfirm();
        },
      },
    ];

    const btnNodes = buttons.map((spec, idx) =>
      this.createTactileButton(
        cx,
        cy - 54 + idx * 68,
        348,
        54,
        spec.label,
        spec.face,
        spec.bevel,
        spec.textColor,
        spec.onClick,
      ),
    );

    const shortcutHint = scene.add
      .text(cx, cy + h / 2 - 20, 'Press Esc or P to resume', {
        fontFamily: FONTS.UI,
        fontSize: '12.5px',
        fontStyle: '700',
        color: '#8C6C6E',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.mainPanel = scene.add.container(0, 0, [
      cardG,
      emblem,
      title,
      this.shiftMetaText,
      this.autoPauseNote,
      ...btnNodes,
      shortcutHint,
    ]);

    // =========================================================================
    // CLOSE RESTAURANT EARLY CONFIRMATION CARD
    // =========================================================================
    const cw = 520;
    const ch = 304;
    const confG = scene.add.graphics();
    confG.fillStyle(0x160a1c, 0.42);
    confG.fillRoundedRect(cx - cw / 2 + 4, cy - ch / 2 + 7, cw, ch, 20);
    confG.fillStyle(0xfffaf0, 1);
    confG.fillRoundedRect(cx - cw / 2, cy - ch / 2, cw, ch, 20);
    confG.fillStyle(0xd9614a, 1);
    confG.fillRoundedRect(cx - cw / 2 + 14, cy - ch / 2 + 14, cw - 28, 54, 12);
    confG.lineStyle(2.6, COLORS.PLUM_INK, 1);
    confG.strokeRoundedRect(cx - cw / 2 + 14, cy - ch / 2 + 14, cw - 28, 54, 12);
    confG.lineStyle(3.6, COLORS.PLUM_INK, 1);
    confG.strokeRoundedRect(cx - cw / 2, cy - ch / 2, cw, ch, 20);

    const confTitle = scene.add
      .text(cx, cy - ch / 2 + 41, 'Close the restaurant early?', {
        fontFamily: FONTS.TITLE,
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#FFFDF7',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const confBody = scene.add
      .text(
        cx,
        cy - 18,
        "Your current shift will end immediately. Completed sales and expenses will be included in today's report. Unfinished customer orders will not count as completed sales.",
        {
          fontFamily: FONTS.UI,
          fontSize: '15.5px',
          fontStyle: '600',
          color: COLORS.PLUM_INK_HEX,
          align: 'center',
          wordWrap: { width: cw - 68 },
          lineSpacing: 6,
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0.5);

    const keepBtn = this.createTactileButton(
      cx - 116,
      cy + ch / 2 - 46,
      204,
      50,
      'Keep Serving',
      0x9ec87d,
      0x719b54,
      COLORS.PLUM_INK_HEX,
      () => {
        uiSound.playTap();
        this.hideEarlyCloseConfirm();
      },
    );

    const closeBtn = this.createTactileButton(
      cx + 116,
      cy + ch / 2 - 46,
      204,
      50,
      'Close Restaurant',
      0xe87d5b,
      0xc05536,
      '#FFFDF7',
      () => {
        uiSound.playTap();
        this.hide();
        this.callbacks.onCloseRestaurantEarly();
      },
    );

    this.confirmPanel = scene.add
      .container(0, 0, [confG, confTitle, confBody, keepBtn, closeBtn])
      .setVisible(false);

    this.root.add([veil, this.mainPanel, this.confirmPanel]);
    applyScreenPinnedScrollFactor(this.root);
  }

  public show(state: RestaurantState, autoPaused = false): void {
    this.isOpen = true;
    this.isConfirmingEarlyClose = false;
    this.shiftMetaText
      .setScale(1)
      .setText(
        `Day ${state.dayNumber} · ${state.timeLabel} · ${state.activeOrder.customerName} at counter`,
      );
    const maxMetaW = 396;
    if (this.shiftMetaText.width > maxMetaW) {
      this.shiftMetaText.setScale(maxMetaW / this.shiftMetaText.width);
    }
    this.autoPauseNote.setVisible(autoPaused);
    this.mainPanel.setVisible(true);
    this.confirmPanel.setVisible(false);
    applyScreenPinnedScrollFactor(this.root);
    this.root.setVisible(true);
  }

  public showEarlyCloseConfirm(): void {
    this.isConfirmingEarlyClose = true;
    this.mainPanel.setVisible(false);
    this.confirmPanel.setVisible(true);
  }

  public hideEarlyCloseConfirm(): void {
    this.isConfirmingEarlyClose = false;
    this.confirmPanel.setVisible(false);
    this.mainPanel.setVisible(true);
  }

  public setMainVisible(visible: boolean): void {
    this.mainPanel.setVisible(visible && !this.isConfirmingEarlyClose);
  }

  public hide(): void {
    this.isOpen = false;
    this.isConfirmingEarlyClose = false;
    this.root.setVisible(false);
  }

  public isVisible(): boolean {
    return this.isOpen;
  }

  public isShowingConfirm(): boolean {
    return this.isConfirmingEarlyClose;
  }

  public destroy(): void {
    this.root.destroy(true);
  }

  private createTactileButton(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    face: number,
    bevel: number,
    textColor: string,
    onClick: () => void,
  ): Phaser.GameObjects.Container {
    const hw = w / 2;
    const hh = h / 2;
    const bg = this.scene.add.graphics();
    const draw = (pressed: boolean): void => {
      const py = pressed ? 2.5 : 0;
      bg.clear();
      if (!pressed) {
        bg.fillStyle(COLORS.PLUM_INK, 0.2);
        bg.fillRoundedRect(-hw + 1, -hh + 4, w, h, 12);
      }
      bg.fillStyle(bevel, 1);
      bg.fillRoundedRect(-hw, -hh + py, w, h, 12);
      bg.fillStyle(face, 1);
      bg.fillRoundedRect(-hw, -hh + py, w, h - 5, 12);
      bg.lineStyle(2.8, COLORS.PLUM_INK, 1);
      bg.strokeRoundedRect(-hw, -hh + py, w, h, 12);
    };
    draw(false);

    const txt = this.scene.add
      .text(0, -2, label, {
        fontFamily: FONTS.TITLE,
        fontSize: '20px',
        fontStyle: 'bold',
        color: textColor,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const hit = this.scene.add
      .zone(0, 0, w, h)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    const container = this.scene.add.container(x, y, [bg, txt, hit]);
    let down = false;
    hit.on('pointerover', () => container.setScale(1.02));
    hit.on('pointerout', () => {
      down = false;
      container.setScale(1);
      draw(false);
      txt.setY(-2);
    });
    hit.on('pointerdown', () => {
      down = true;
      draw(true);
      txt.setY(0.5);
    });
    hit.on('pointerup', () => {
      if (!down) return;
      down = false;
      draw(false);
      txt.setY(-2);
      container.setScale(1);
      onClick();
    });

    return container;
  }
}
