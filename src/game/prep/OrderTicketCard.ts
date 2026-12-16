import Phaser from 'phaser';
import { COLORS, FONTS, TEXT_RESOLUTION } from '../constants';
import type { CustomerOrder } from '../types';
import { uiSound } from '../utils/audio';
import {
  createOrderTicketState,
  setOrderTicketExpanded,
  summarizeOrderTicketProgress,
  syncOrderTicketForOrder,
  toggleOrderTicketExpanded,
  type CollapsibleOrderTicketState,
  type OrderTicketProgressSummary,
} from './orderTicketState';
import {
  getMotionDuration,
  getOrderTicketProgress,
  type TicketRowStatus,
} from './prepFeedbackLogic';
import type { PlateState } from './prepState';
import { getOrderTicketLines } from './recipes';

const TICKET_WIDTH = 232;
const HEADER_HEIGHT = 54;
const BODY_HEIGHT = 222;
const TICKET_RADIUS = 13;
const MAX_TICKET_ROWS = 11;

/**
 * Collapsible hand-drawn paper order ticket anchored cleanly to the upper-right kitchen area.
 *
 * - Default state is **collapsed**: a compact order clip displaying Order #, Customer Name,
 *   a hand-drawn ticket icon, live progress/READY badge, and expand chevron (`▾`), leaving
 *   the golden-oak preparation counter clean and unobstructed.
 * - Clicking/tapping the header smoothly expands/collapses the full paper ticket showing all
 *   active FuchkaOrderSpec details, live checkmarks/mismatches, and the READY ✓ stamp.
 * - Automatically collapses on new orders while preserving expand/collapse state across
 *   pauses and menu opens for the same order.
 */
export class OrderTicketCard extends Phaser.GameObjects.Container {
  private readonly bodyContainer: Phaser.GameObjects.Container;
  private readonly bodyBg: Phaser.GameObjects.Graphics;
  private readonly headerContainer: Phaser.GameObjects.Container;
  private readonly headerBg: Phaser.GameObjects.Graphics;
  private readonly headerTitleText: Phaser.GameObjects.Text;
  private readonly progressBadgeBg: Phaser.GameObjects.Graphics;
  private readonly progressBadgeText: Phaser.GameObjects.Text;
  private readonly toggleChipBg: Phaser.GameObjects.Graphics;
  private readonly toggleChipText: Phaser.GameObjects.Text;
  private readonly headerHitZone: Phaser.GameObjects.Zone;
  private readonly readyStamp: Phaser.GameObjects.Container;
  private readonly rowStatuses: Phaser.GameObjects.Text[] = [];
  private readonly rowLabels: Phaser.GameObjects.Text[] = [];
  private readonly rowValues: Phaser.GameObjects.Text[] = [];

  private currentOrder: CustomerOrder;
  private ticketState: CollapsibleOrderTicketState;
  private lastSummary: OrderTicketProgressSummary = {
    metCount: 0,
    totalCount: 0,
    hasMismatch: false,
    allRequirementsMet: false,
    badgeLabel: '0/0',
  };
  private lastRowStatuses: TicketRowStatus[] = [];
  private wasReady = false;
  private reducedMotion = false;
  private interactiveEnabled = true;
  private isHeaderHovered = false;
  private onToggleCallback?: (expanded: boolean) => void;

  public constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    initialOrder: CustomerOrder,
    onToggle?: (expanded: boolean) => void,
  ) {
    super(scene, x, y);
    this.currentOrder = initialOrder;
    this.ticketState = createOrderTicketState(initialOrder.id);
    this.onToggleCallback = onToggle;

    // 1. Expandable ticket body (unfolds cleanly downward from the bottom of the header bar)
    this.bodyContainer = scene.add.container(0, HEADER_HEIGHT - 6);
    this.bodyBg = scene.add.graphics();
    this.bodyContainer.add(this.bodyBg);

    const startY = 21;
    const rowStep = 17.5;
    for (let i = 0; i < MAX_TICKET_ROWS; i += 1) {
      const rowY = startY + i * rowStep;

      const statusText = scene.add
        .text(-TICKET_WIDTH / 2 + 12, rowY, '', {
          fontFamily: FONTS.TITLE,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#4B8A3E',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const labelText = scene.add
        .text(-TICKET_WIDTH / 2 + 27, rowY, '', {
          fontFamily: FONTS.UI,
          fontSize: '12px',
          fontStyle: '700',
          color: '#7E5A4B',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const valueText = scene.add
        .text(TICKET_WIDTH / 2 - 14, rowY, '', {
          fontFamily: FONTS.UI,
          fontSize: '12.5px',
          fontStyle: '800',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(1, 0.5);

      this.rowStatuses.push(statusText);
      this.rowLabels.push(labelText);
      this.rowValues.push(valueText);
      this.bodyContainer.add([statusText, labelText, valueText]);
    }

    // Hand-stamped "READY ✓" ribbon tucked cleanly at lower-right corner of the expanded body
    const stampBg = scene.add.graphics();
    stampBg.fillStyle(0x6da84c, 0.96);
    stampBg.fillRoundedRect(-44, -12, 88, 24, 9);
    stampBg.lineStyle(2, COLORS.PLUM_INK, 1);
    stampBg.strokeRoundedRect(-44, -12, 88, 24, 9);
    const stampTxt = scene.add
      .text(0, 0, 'READY ✓', {
        fontFamily: FONTS.TITLE,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#FFFDF7',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.readyStamp = scene.add
      .container(TICKET_WIDTH / 2 - 52, BODY_HEIGHT - 8, [stampBg, stampTxt])
      .setAngle(-4)
      .setVisible(false);
    this.bodyContainer.add(this.readyStamp);

    // Body starts hidden in default collapsed state
    this.bodyContainer.setVisible(false).setAlpha(0).setScale(1, 0.12);
    this.add(this.bodyContainer);

    // 2. Always-visible compact upper-right header clip (collapsed indicator & collapse toggle)
    this.headerContainer = scene.add.container(0, 0);
    this.headerBg = scene.add.graphics();
    this.headerContainer.add(this.headerBg);

    this.headerTitleText = scene.add
      .text(-TICKET_WIDTH / 2 + 38, 17, '', {
        fontFamily: FONTS.TITLE,
        fontSize: '14.5px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);
    this.headerContainer.add(this.headerTitleText);

    // Compact progress / READY badge pill on bottom-left of header
    this.progressBadgeBg = scene.add.graphics();
    this.progressBadgeText = scene.add
      .text(-TICKET_WIDTH / 2 + 44, 38, '', {
        fontFamily: FONTS.UI,
        fontSize: '11px',
        fontStyle: '800',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);
    this.headerContainer.add([this.progressBadgeBg, this.progressBadgeText]);

    // Tactile expand/collapse chevron chip on right side of header
    this.toggleChipBg = scene.add.graphics();
    this.toggleChipText = scene.add
      .text(TICKET_WIDTH / 2 - 24, HEADER_HEIGHT / 2 + 1, '▾', {
        fontFamily: FONTS.TITLE,
        fontSize: '15px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.headerContainer.add([this.toggleChipBg, this.toggleChipText]);

    // Generous touch-friendly hit zone tightly bound to the header clip
    this.headerHitZone = scene.add
      .zone(0, HEADER_HEIGHT / 2, TICKET_WIDTH + 10, HEADER_HEIGHT + 10)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.headerContainer.add(this.headerHitZone);

    this.add(this.headerContainer);
    this.bindHeaderEvents();

    // Above counter vessels (22), plate (28), and apron buttons (42),
    // cleanly below top HUD (50..56) and all screen-pinned modal overlays (175+).
    this.setDepth(45);

    this.drawHeaderSurface();
    this.drawBodySurface(false);
    this.updateOrder(initialOrder);
    scene.add.existing(this);
  }

  public isExpanded(): boolean {
    return this.ticketState.isExpanded;
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public setInteractiveEnabled(enabled: boolean): void {
    this.interactiveEnabled = enabled;
    if (!enabled) {
      this.isHeaderHovered = false;
      this.headerContainer.setScale(1);
      this.drawHeaderSurface();
    }
    if (this.headerHitZone.input) {
      this.headerHitZone.input.cursor = enabled ? 'pointer' : 'default';
    }
  }

  public toggleExpanded(animate = true): void {
    const nextState = toggleOrderTicketExpanded(this.ticketState);
    this.applyExpandedState(nextState, animate);
  }

  public setExpanded(expanded: boolean, animate = true): void {
    const nextState = setOrderTicketExpanded(this.ticketState, expanded);
    this.applyExpandedState(nextState, animate);
  }

  public updateOrder(order: CustomerOrder): void {
    const prevOrderId = this.currentOrder.id;
    const orderChanged = prevOrderId !== order.id;
    this.currentOrder = order;

    const syncedState = syncOrderTicketForOrder(this.ticketState, order.id);
    if (
      syncedState.isExpanded !== this.ticketState.isExpanded ||
      syncedState.activeOrderId !== this.ticketState.activeOrderId
    ) {
      this.applyExpandedState(syncedState, false);
    }

    const isDoi = order.spec.dish === 'doi_fuchka';
    const cleanName = order.customerName.toUpperCase();
    const shortName =
      cleanName.length > 10 ? `${cleanName.slice(0, 9)}…` : cleanName;
    this.headerTitleText.setText(
      isDoi ? `DOI #${order.id} · ${shortName}` : `ORDER #${order.id} · ${shortName}`,
    );
    this.headerTitleText.setColor(isDoi ? '#7A301A' : COLORS.PLUM_INK_HEX);

    const lines = getOrderTicketLines(order.spec);
    for (let i = 0; i < this.rowLabels.length; i += 1) {
      const statusObj = this.rowStatuses[i];
      const labelObj = this.rowLabels[i];
      const valueObj = this.rowValues[i];
      if (!statusObj || !labelObj || !valueObj) {
        continue;
      }
      const line = lines[i];
      if (!line) {
        statusObj.setText('');
        labelObj.setText('');
        valueObj.setText('');
        continue;
      }
      labelObj.setText(line.label);
      valueObj.setText(line.value);
      valueObj.setColor(
        line.value === 'None' ? '#B84A39' : COLORS.PLUM_INK_HEX,
      );
      if (orderChanged) {
        statusObj.setText('');
      }
    }

    if (orderChanged) {
      this.lastRowStatuses = [];
      this.wasReady = false;
      this.readyStamp.setVisible(false);
      this.drawBodySurface(false);
    }
    this.drawHeaderSurface();
  }

  /**
   * Syncs live per-row completion ticks AND the compact collapsed progress badge
   * against the player's current PlateState. Returns `true` on the exact transition
   * into all-requirements-met so PrepView can play a subtle one-shot order-ready chime.
   */
  public syncPlateProgress(plate: PlateState, animate = true): {
    readonly allRequirementsMet: boolean;
    readonly justBecameReady: boolean;
  } {
    const progress = getOrderTicketProgress(plate, this.currentOrder.spec);
    const summary = summarizeOrderTicketProgress(progress);
    const lines = getOrderTicketLines(this.currentOrder.spec);

    for (let i = 0; i < this.rowStatuses.length; i += 1) {
      const statusObj = this.rowStatuses[i];
      const labelObj = this.rowLabels[i];
      const valueObj = this.rowValues[i];
      if (!statusObj || !labelObj || !valueObj) continue;

      const line = lines[i];
      const rowStatus = progress.rowStatuses[i];
      if (!line || !rowStatus) {
        statusObj.setText('');
        continue;
      }

      const prev = this.lastRowStatuses[i];
      if (rowStatus === 'met') {
        statusObj.setText('✓').setColor('#4B8A3E');
        labelObj.setColor('#4A7240');
        valueObj.setColor('#3D6B34');
        if (
          animate &&
          prev !== 'met' &&
          this.ticketState.isExpanded &&
          !this.reducedMotion
        ) {
          this.scene.tweens.killTweensOf(statusObj);
          statusObj.setScale(1.45);
          this.scene.tweens.add({
            targets: statusObj,
            scaleX: 1,
            scaleY: 1,
            duration: 150,
            ease: 'Back.easeOut',
          });
        }
      } else if (rowStatus === 'mismatch') {
        statusObj.setText('!').setColor('#C24B36');
        labelObj.setColor('#9E4234');
        valueObj.setColor('#B84A39');
      } else {
        statusObj.setText('·').setColor('#BEA38C');
        labelObj.setColor('#7E5A4B');
        valueObj.setColor(
          line.value === 'None' ? '#B84A39' : COLORS.PLUM_INK_HEX,
        );
      }
    }

    this.lastRowStatuses = [...progress.rowStatuses];
    this.lastSummary = summary;
    const justBecameReady = progress.allRequirementsMet && !this.wasReady;

    if (progress.allRequirementsMet !== this.wasReady) {
      this.wasReady = progress.allRequirementsMet;
      this.drawBodySurface(progress.allRequirementsMet);
      this.readyStamp.setVisible(progress.allRequirementsMet);

      if (
        progress.allRequirementsMet &&
        animate &&
        this.ticketState.isExpanded &&
        !this.reducedMotion
      ) {
        this.scene.tweens.killTweensOf(this.readyStamp);
        this.readyStamp.setScale(0.65);
        this.scene.tweens.add({
          targets: this.readyStamp,
          scaleX: 1,
          scaleY: 1,
          duration: 190,
          ease: 'Back.easeOut',
        });
      }
    }

    // Always keep compact header badge & surface up-to-date even while collapsed
    this.drawHeaderSurface();

    // Subtle celebration bounce on compact header when plate becomes READY while collapsed
    if (justBecameReady && animate && !this.ticketState.isExpanded && !this.reducedMotion) {
      this.scene.tweens.killTweensOf(this.headerContainer);
      this.headerContainer.setScale(1);
      this.scene.tweens.add({
        targets: this.headerContainer,
        scaleX: 1.05,
        scaleY: 1.05,
        duration: 120,
        yoyo: true,
        ease: 'Back.easeOut',
      });
    }

    return {
      allRequirementsMet: progress.allRequirementsMet,
      justBecameReady,
    };
  }

  private bindHeaderEvents(): void {
    this.headerHitZone.on('pointerover', () => {
      if (!this.interactiveEnabled) return;
      this.isHeaderHovered = true;
      this.drawHeaderSurface();
    });

    this.headerHitZone.on('pointerout', () => {
      this.isHeaderHovered = false;
      this.headerContainer.setScale(1);
      this.drawHeaderSurface();
    });

    this.headerHitZone.on('pointerdown', () => {
      if (!this.interactiveEnabled) return;
      if (!this.reducedMotion) {
        this.scene.tweens.killTweensOf(this.headerContainer);
        this.headerContainer.setScale(0.975);
      }
    });

    this.headerHitZone.on('pointerup', () => {
      if (!this.interactiveEnabled) return;
      this.scene.tweens.killTweensOf(this.headerContainer);
      this.headerContainer.setScale(1);
      uiSound.playTap();
      this.toggleExpanded(true);
    });
  }

  private applyExpandedState(
    nextState: CollapsibleOrderTicketState,
    animate: boolean,
  ): void {
    const wasExpanded = this.ticketState.isExpanded;
    this.ticketState = nextState;
    const isExpanded = nextState.isExpanded;

    this.drawHeaderSurface();

    if (wasExpanded !== isExpanded) {
      this.scene.tweens.killTweensOf(this.bodyContainer);
      if (isExpanded) {
        this.bodyContainer.setVisible(true);
        if (!animate || this.reducedMotion) {
          this.bodyContainer.setAlpha(1).setScale(1, 1);
        } else {
          this.bodyContainer.setAlpha(0.15).setScale(1, 0.12);
          this.scene.tweens.add({
            targets: this.bodyContainer,
            alpha: 1,
            scaleY: 1,
            duration: getMotionDuration(165, this.reducedMotion, 35),
            ease: 'Cubic.easeOut',
          });
        }
      } else if (!animate || this.reducedMotion) {
        this.bodyContainer.setVisible(false).setAlpha(0).setScale(1, 0.12);
      } else {
        this.scene.tweens.add({
          targets: this.bodyContainer,
          alpha: 0,
          scaleY: 0.12,
          duration: getMotionDuration(130, this.reducedMotion, 35),
          ease: 'Quad.easeIn',
          onComplete: () => {
            if (!this.ticketState.isExpanded) {
              this.bodyContainer.setVisible(false);
            }
          },
        });
      }
      this.onToggleCallback?.(isExpanded);
    }
  }

  private drawHeaderSurface(): void {
    const hw = TICKET_WIDTH / 2;
    const isExpanded = this.ticketState.isExpanded;
    const isReady = this.lastSummary.allRequirementsMet;
    const hasMismatch = this.lastSummary.hasMismatch;
    const isDoi = this.currentOrder?.spec?.dish === 'doi_fuchka';

    const g = this.headerBg;
    g.clear();

    // Grounded soft oak shadow behind the compact order clip
    g.fillStyle(COLORS.PLUM_INK, isExpanded ? 0.12 : 0.22);
    g.fillRoundedRect(
      -hw + 2,
      4,
      TICKET_WIDTH,
      HEADER_HEIGHT,
      isExpanded
        ? { tl: TICKET_RADIUS, tr: TICKET_RADIUS, bl: 4, br: 4 }
        : TICKET_RADIUS,
    );

    // Subtle parchment base lip
    g.fillStyle(isReady ? 0xd5e4be : isDoi ? 0xe7cbb4 : 0xe9d8bc, 1);
    g.fillRoundedRect(
      -hw,
      0,
      TICKET_WIDTH,
      HEADER_HEIGHT,
      isExpanded
        ? { tl: TICKET_RADIUS, tr: TICKET_RADIUS, bl: 4, br: 4 }
        : TICKET_RADIUS,
    );

    // Crisp matte header face
    const faceColor = isReady
      ? this.isHeaderHovered
        ? 0xf0f9e2
        : 0xe7f4d4
      : isDoi
        ? this.isHeaderHovered
          ? 0xfceadb
          : 0xf8e2ce
        : this.isHeaderHovered
          ? 0xfffdf6
          : 0xfff8eb;
    g.fillStyle(faceColor, 1);
    g.fillRoundedRect(
      -hw,
      0,
      TICKET_WIDTH,
      HEADER_HEIGHT - 4,
      isExpanded
        ? { tl: TICKET_RADIUS, tr: TICKET_RADIUS, bl: 3, br: 3 }
        : TICKET_RADIUS,
    );

    // Miniature hand-drawn paper ticket icon on the left
    const iconX = -hw + 12;
    const iconY = 12;
    g.fillStyle(0xfffdf8, 1);
    g.fillRoundedRect(iconX, iconY, 19, 25, 3);
    g.lineStyle(1.8, COLORS.PLUM_INK, 0.92);
    g.strokeRoundedRect(iconX, iconY, 19, 25, 3);
    g.fillStyle(isReady ? 0x6da84c : isDoi ? 0xc76b48 : 0xd98a4a, 0.92);
    g.fillRect(iconX + 3, iconY + 4, 13, 3.5);
    g.lineStyle(1.4, 0x9b7a68, 0.85);
    g.lineBetween(iconX + 4, iconY + 12, iconX + 15, iconY + 12);
    g.lineBetween(iconX + 4, iconY + 16.5, iconX + 13, iconY + 16.5);
    g.lineBetween(iconX + 4, iconY + 21, iconX + 11, iconY + 21);

    // Warm plum-brown hand-drawn outline around header clip
    g.lineStyle(2.8, isReady ? 0x4c7e3b : COLORS.PLUM_INK, 1);
    g.strokeRoundedRect(
      -hw,
      0,
      TICKET_WIDTH,
      HEADER_HEIGHT,
      isExpanded
        ? { tl: TICKET_RADIUS, tr: TICKET_RADIUS, bl: 4, br: 4 }
        : TICKET_RADIUS,
    );

    // Little copper/terracotta push-pin tack at top center
    g.fillStyle(COLORS.PLUM_INK, 0.24);
    g.fillCircle(1, 3, 6.2);
    g.fillStyle(isReady ? 0x6ea84d : 0xd96e4d, 1);
    g.fillCircle(0, 1, 5.8);
    g.lineStyle(2, COLORS.PLUM_INK, 1);
    g.strokeCircle(0, 1, 5.8);

    // Progress badge pill (compact live status indicator)
    const badgeLabel = this.lastSummary.badgeLabel;
    this.progressBadgeText.setText(badgeLabel);
    this.progressBadgeText.setColor(
      isReady ? '#FFFDF7' : hasMismatch ? '#FFFDF7' : '#6A4434',
    );
    const pillX = -hw + 38;
    const pillY = 30;
    const pillW = Math.max(46, Math.ceil(this.progressBadgeText.width) + 14);
    const pillH = 16;
    this.progressBadgeText.setPosition(pillX + pillW / 2, pillY + pillH / 2);
    this.progressBadgeText.setOrigin(0.5);

    this.progressBadgeBg.clear();
    const pillFill = isReady
      ? 0x67a147
      : hasMismatch
        ? 0xc9523e
        : 0xf1dfc3;
    const pillStroke = isReady
      ? 0x3e6c2c
      : hasMismatch
        ? 0x7d291c
        : 0xb79678;
    this.progressBadgeBg.fillStyle(pillFill, 1);
    this.progressBadgeBg.fillRoundedRect(pillX, pillY, pillW, pillH, 7);
    this.progressBadgeBg.lineStyle(1.4, pillStroke, 0.92);
    this.progressBadgeBg.strokeRoundedRect(pillX, pillY, pillW, pillH, 7);

    // Tactile chevron toggle chip on right side of header
    const chipX = hw - 38;
    const chipY = 12;
    const chipW = 28;
    const chipH = 28;
    this.toggleChipBg.clear();
    this.toggleChipBg.fillStyle(
      this.isHeaderHovered ? 0xf5dfba : 0xf4e6ce,
      1,
    );
    this.toggleChipBg.fillRoundedRect(chipX, chipY, chipW, chipH, 8);
    this.toggleChipBg.lineStyle(1.8, COLORS.PLUM_INK, 0.85);
    this.toggleChipBg.strokeRoundedRect(chipX, chipY, chipW, chipH, 8);

    this.toggleChipText
      .setText(isExpanded ? '▴' : '▾')
      .setPosition(chipX + chipW / 2, chipY + chipH / 2 + (isExpanded ? -1 : 0));
  }

  private drawBodySurface(isReady: boolean): void {
    const hw = TICKET_WIDTH / 2;
    const isDoi = this.currentOrder?.spec?.dish === 'doi_fuchka';

    const g = this.bodyBg;
    g.clear();

    // Grounded soft shadow on oak bench
    g.fillStyle(COLORS.PLUM_INK, 0.2);
    g.fillRoundedRect(-hw + 3, 5, TICKET_WIDTH, BODY_HEIGHT, {
      tl: 0,
      tr: 0,
      bl: TICKET_RADIUS,
      br: TICKET_RADIUS,
    });

    // Subtle warm parchment lip
    g.fillStyle(isReady ? 0xd9e6c4 : 0xead9be, 1);
    g.fillRoundedRect(-hw, 0, TICKET_WIDTH, BODY_HEIGHT, {
      tl: 0,
      tr: 0,
      bl: TICKET_RADIUS,
      br: TICKET_RADIUS,
    });

    // Crisp matte cream ticket face
    g.fillStyle(isReady ? 0xfafdf3 : 0xfffaf0, 1);
    g.fillRoundedRect(-hw, 0, TICKET_WIDTH, BODY_HEIGHT - 5, {
      tl: 0,
      tr: 0,
      bl: TICKET_RADIUS,
      br: TICKET_RADIUS,
    });

    // Dashed perforation right below the header seam
    g.lineStyle(1.8, isReady ? 0x8bb072 : isDoi ? 0xc27a57 : 0xb8967c, 0.85);
    for (let x = -hw + 14; x < hw - 16; x += 12) {
      g.beginPath();
      g.moveTo(x, 10);
      g.lineTo(Math.min(x + 6, hw - 14), 10);
      g.strokePath();
    }

    // Subtle horizontal rule guides between rows
    g.lineStyle(1, 0xeadbc5, 0.72);
    for (let i = 0; i < MAX_TICKET_ROWS - 1; i += 1) {
      const lineY = 30 + i * 17.5;
      g.beginPath();
      g.moveTo(-hw + 16, lineY);
      g.lineTo(hw - 16, lineY);
      g.strokePath();
    }

    // Hand-drawn warm plum-brown ink border
    g.lineStyle(2.8, isReady ? 0x4c7e3b : COLORS.PLUM_INK, 1);
    g.strokeRoundedRect(-hw, 0, TICKET_WIDTH, BODY_HEIGHT, {
      tl: 0,
      tr: 0,
      bl: TICKET_RADIUS,
      br: TICKET_RADIUS,
    });
  }
}
