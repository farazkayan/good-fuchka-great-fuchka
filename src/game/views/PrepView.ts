import Phaser from 'phaser';
import { ASSET_KEYS, type AssetKey } from '../assets/assetManifest';
import { COLORS, FONTS, GAME_HEIGHT, GAME_WIDTH } from '../constants';
import type { RestaurantState } from '../types';
import { ActionButton } from '../ui/ActionButton';
import { uiSound } from '../utils/audio';

export interface PrepViewCallbacks {
  onReturnToCounter: () => void;
}

interface IngredientStationSpec {
  readonly key: AssetKey;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly shadowWidth: number;
  readonly shadowHeight: number;
  readonly shadowOffsetY: number;
  readonly labelOffsetY: number;
}

/**
 * Illustrated close-up food preparation station positioned at x = GAME_WIDTH (1280..2560).
 * Combines the hand-drawn teak workbench & banana-leaf thali background with separate
 * interactive transparent food & ingredient sprites ready for cooking mechanics.
 */
export class PrepView {
  private readonly scene: Phaser.Scene;
  private readonly offsetX: number;
  private readonly returnButton: ActionButton;
  private readonly ticketHeaderText: Phaser.GameObjects.Text;
  private readonly ticketOrderText: Phaser.GameObjects.Text;

  public constructor(
    scene: Phaser.Scene,
    initialState: RestaurantState,
    callbacks: PrepViewCallbacks,
  ) {
    this.scene = scene;
    this.offsetX = GAME_WIDTH;

    this.buildWorkbenchBackdrop();
    this.buildIngredientSprites();

    // Pinned order ticket along top tiled backsplash
    const ticket = this.buildOrderTicket(initialState);
    this.ticketHeaderText = ticket.header;
    this.ticketOrderText = ticket.body;

    // Prominent top-left Return to Counter button (mouse + touch friendly)
    this.returnButton = new ActionButton(scene, {
      x: this.offsetX + 144,
      y: 56,
      width: 228,
      height: 50,
      label: '← Back to Counter',
      variant: 'secondary',
      fontSize: '17px',
      onClick: callbacks.onReturnToCounter,
    });
    this.returnButton.setDepth(40);

    // Top-right view title plaque
    const plaque = scene.add.graphics().setDepth(35);
    plaque.fillStyle(COLORS.PAPER, 0.95);
    plaque.fillRoundedRect(this.offsetX + GAME_WIDTH - 246, 31, 218, 46, 10);
    plaque.lineStyle(2.5, COLORS.INK, 1);
    plaque.strokeRoundedRect(this.offsetX + GAME_WIDTH - 246, 31, 218, 46, 10);

    scene.add
      .text(this.offsetX + GAME_WIDTH - 137, 54, 'Prep Station', {
        fontFamily: FONTS.DISPLAY,
        fontSize: '18px',
        fontStyle: 'bold',
        color: COLORS.INK_HEX,
      })
      .setOrigin(0.5)
      .setDepth(36);

    this.syncWithState(initialState);
  }

  public syncWithState(state: RestaurantState): void {
    const canReturn = !state.isTransitioning && state.activeView === 'prep';
    this.returnButton.setEnabled(canReturn);
    this.ticketHeaderText.setText(
      `Order #${state.activeOrder.id}  ·  ${state.activeOrder.customerName}`,
    );
    this.ticketOrderText.setText(state.activeOrder.summary);
  }

  private buildWorkbenchBackdrop(): void {
    // Full hand-drawn close-up tiled backsplash, Burmese teak bench, bamboo mat & banana-leaf thali
    this.scene.add
      .image(this.offsetX, 0, ASSET_KEYS.BG_PREP_BENCH)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
      .setDepth(5);

    // Subtle label under central banana-leaf serving plate
    this.addStationLabel(this.offsetX + 640, 628, 'Serving Plate');
  }

  private buildIngredientSprites(): void {
    const ox = this.offsetX;

    const stations: readonly IngredientStationSpec[] = [
      {
        key: ASSET_KEYS.PROP_FUCHKA_SHELLS,
        label: 'Crispy Fuchka Shells',
        x: ox + 194,
        y: 336,
        scale: 0.56,
        shadowWidth: 224,
        shadowHeight: 54,
        shadowOffsetY: 76,
        labelOffsetY: 112,
      },
      {
        key: ASSET_KEYS.PROP_ALOO_CHOLA_BOWL,
        label: 'Aloo-Chola Masala',
        x: ox + 206,
        y: 556,
        scale: 0.52,
        shadowWidth: 196,
        shadowHeight: 50,
        shadowOffsetY: 74,
        labelOffsetY: 112,
      },
      {
        key: ASSET_KEYS.PROP_TAMARIND_TOK,
        label: 'Spicy Tamarind Tok',
        x: ox + 1076,
        y: 446,
        scale: 0.64,
        shadowWidth: 234,
        shadowHeight: 62,
        shadowOffsetY: 96,
        labelOffsetY: 142,
      },
    ];

    const shadows = this.scene.add.graphics().setDepth(12);

    for (const st of stations) {
      // Realistic grounded drop shadow on the hand-drawn wooden counter
      shadows.fillStyle(COLORS.INK, 0.28);
      shadows.fillEllipse(
        st.x + 4,
        st.y + st.shadowOffsetY,
        st.shadowWidth,
        st.shadowHeight,
      );

      // Separate reusable Phaser sprite with subtle interactive hover/tap lift
      const sprite = this.scene.add
        .image(st.x, st.y, st.key)
        .setOrigin(0.5)
        .setScale(st.scale)
        .setDepth(16)
        .setInteractive({ useHandCursor: true });

      sprite.on('pointerover', () => {
        this.scene.tweens.killTweensOf(sprite);
        this.scene.tweens.add({
          targets: sprite,
          y: st.y - 6,
          scale: st.scale * 1.04,
          duration: 130,
          ease: 'Cubic.easeOut',
        });
      });

      sprite.on('pointerout', () => {
        this.scene.tweens.killTweensOf(sprite);
        this.scene.tweens.add({
          targets: sprite,
          y: st.y,
          scale: st.scale,
          duration: 130,
          ease: 'Cubic.easeOut',
        });
      });

      sprite.on('pointerdown', () => {
        uiSound.playTap();
        this.scene.tweens.killTweensOf(sprite);
        this.scene.tweens.add({
          targets: sprite,
          scale: st.scale * 0.96,
          duration: 75,
          yoyo: true,
          ease: 'Cubic.easeOut',
        });
      });

      this.addStationLabel(st.x, st.y + st.labelOffsetY, st.label);
    }
  }

  private buildOrderTicket(state: RestaurantState): {
    header: Phaser.GameObjects.Text;
    body: Phaser.GameObjects.Text;
  } {
    const cx = this.offsetX + GAME_WIDTH / 2;
    const ticketW = 476;
    const ticketH = 102;
    const topY = 22;

    const g = this.scene.add.graphics().setDepth(30);

    // Ticket shadow
    g.fillStyle(COLORS.INK, 0.22);
    g.fillRoundedRect(cx - ticketW / 2 + 5, topY + 6, ticketW, ticketH, 12);

    // Ticket parchment body
    g.fillStyle(COLORS.PAPER, 1);
    g.fillRoundedRect(cx - ticketW / 2, topY, ticketW, ticketH, 12);
    g.lineStyle(3, COLORS.INK, 1);
    g.strokeRoundedRect(cx - ticketW / 2, topY, ticketW, ticketH, 12);

    // Top green header strip inside ticket
    g.fillStyle(COLORS.GREEN_PRIMARY, 0.14);
    g.fillRoundedRect(cx - ticketW / 2 + 4, topY + 4, ticketW - 8, 34, {
      tl: 9,
      tr: 9,
      bl: 0,
      br: 0,
    });

    // Brass clip pin at top center
    g.fillStyle(COLORS.MARIGOLD, 1);
    g.fillCircle(cx, topY + 2, 10);
    g.lineStyle(2.5, COLORS.INK, 1);
    g.strokeCircle(cx, topY + 2, 10);

    const header = this.scene.add
      .text(
        cx,
        topY + 21,
        `Order #${state.activeOrder.id}  ·  ${state.activeOrder.customerName}`,
        {
          fontFamily: FONTS.UI,
          fontSize: '14px',
          fontStyle: 'bold',
          color: COLORS.INK_MUTED_HEX,
        },
      )
      .setOrigin(0.5)
      .setDepth(31);

    const body = this.scene.add
      .text(cx, topY + 64, state.activeOrder.summary, {
        fontFamily: FONTS.UI,
        fontSize: '18px',
        fontStyle: 'bold',
        color: COLORS.INK_HEX,
        align: 'center',
        wordWrap: { width: ticketW - 44 },
      })
      .setOrigin(0.5)
      .setDepth(31);

    return { header, body };
  }

  private addStationLabel(x: number, y: number, text: string): void {
    const label = this.scene.add
      .text(x, y, text, {
        fontFamily: FONTS.UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: COLORS.INK_HEX,
      })
      .setOrigin(0.5)
      .setDepth(22);

    const bounds = label.getBounds();
    const padX = 14;
    const padY = 6;
    const plaque = this.scene.add.graphics().setDepth(21);
    plaque.fillStyle(COLORS.INK, 0.18);
    plaque.fillRoundedRect(
      bounds.x - padX + 2,
      bounds.y - padY + 3,
      bounds.width + padX * 2,
      bounds.height + padY * 2,
      8,
    );
    plaque.fillStyle(COLORS.PAPER, 0.95);
    plaque.fillRoundedRect(
      bounds.x - padX,
      bounds.y - padY,
      bounds.width + padX * 2,
      bounds.height + padY * 2,
      8,
    );
    plaque.lineStyle(2, COLORS.INK, 0.9);
    plaque.strokeRoundedRect(
      bounds.x - padX,
      bounds.y - padY,
      bounds.width + padX * 2,
      bounds.height + padY * 2,
      8,
    );
  }
}
