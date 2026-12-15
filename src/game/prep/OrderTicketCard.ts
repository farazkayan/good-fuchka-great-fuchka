import Phaser from 'phaser';
import { COLORS, FONTS, TEXT_RESOLUTION } from '../constants';
import type { CustomerOrder } from '../types';
import {
  getOrderTicketProgress,
  type TicketRowStatus,
} from './prepFeedbackLogic';
import type { PlateState } from './prepState';
import { getOrderTicketLines } from './recipes';

const TICKET_WIDTH = 232;
const TICKET_HEIGHT = 244;
const TICKET_RADIUS = 14;
const MAX_TICKET_ROWS = 11;

/**
 * Compact hand-drawn paper order ticket pinned cleanly to the right side of the prep bench.
 * Displays the active customer's exact FuchkaOrderSpec with subtle live checkmarks as each
 * preparation requirement is fulfilled on the plate.
 */
export class OrderTicketCard extends Phaser.GameObjects.Container {
  private readonly cardBg: Phaser.GameObjects.Graphics;
  private readonly headerText: Phaser.GameObjects.Text;
  private readonly readyStamp: Phaser.GameObjects.Container;
  private readonly rowStatuses: Phaser.GameObjects.Text[] = [];
  private readonly rowLabels: Phaser.GameObjects.Text[] = [];
  private readonly rowValues: Phaser.GameObjects.Text[] = [];

  private currentOrder: CustomerOrder;
  private lastRowStatuses: TicketRowStatus[] = [];
  private wasReady = false;
  private reducedMotion = false;

  public constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    initialOrder: CustomerOrder,
  ) {
    super(scene, x, y);
    this.currentOrder = initialOrder;

    this.cardBg = scene.add.graphics();
    this.drawTicketSurface(this.cardBg, false);
    this.add(this.cardBg);

    this.headerText = scene.add
      .text(0, -TICKET_HEIGHT / 2 + 26, '', {
        fontFamily: FONTS.TITLE,
        fontSize: '16px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.add(this.headerText);

    const startY = -TICKET_HEIGHT / 2 + 52;
    const rowStep = 17.2;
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
      this.add([statusText, labelText, valueText]);
    }

    // Subtle hand-stamped "READY ✓" ribbon tucked neatly at lower-right corner when order matches 100%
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
      .container(TICKET_WIDTH / 2 - 52, TICKET_HEIGHT / 2 - 4, [stampBg, stampTxt])
      .setAngle(-4)
      .setVisible(false);
    this.add(this.readyStamp);

    this.setDepth(32);
    this.updateOrder(initialOrder);
    scene.add.existing(this);
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public updateOrder(order: CustomerOrder): void {
    const orderChanged = this.currentOrder.id !== order.id;
    this.currentOrder = order;

    const isDoi = order.spec.dish === 'doi_fuchka';
    this.headerText.setText(
      isDoi
        ? `DOI FUCHKA · #${order.id} ${order.customerName.toUpperCase()}`
        : `ORDER #${order.id} · ${order.customerName.toUpperCase()}`,
    );
    this.headerText.setFontSize(isDoi ? '14px' : '15.5px');
    this.headerText.setColor(isDoi ? '#7A301A' : COLORS.PLUM_INK_HEX);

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
      this.drawTicketSurface(this.cardBg, false);
    }
  }

  /**
   * Syncs live per-row completion ticks against the player's current PlateState.
   * Returns `true` on the exact transition into all-requirements-met so PrepView can
   * play a subtle one-shot order-ready chime.
   */
  public syncPlateProgress(plate: PlateState, animate = true): {
    readonly allRequirementsMet: boolean;
    readonly justBecameReady: boolean;
  } {
    const progress = getOrderTicketProgress(plate, this.currentOrder.spec);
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
        if (animate && prev !== 'met' && !this.reducedMotion) {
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
    const justBecameReady = progress.allRequirementsMet && !this.wasReady;

    if (progress.allRequirementsMet !== this.wasReady) {
      this.wasReady = progress.allRequirementsMet;
      this.drawTicketSurface(this.cardBg, progress.allRequirementsMet);
      this.readyStamp.setVisible(progress.allRequirementsMet);

      if (progress.allRequirementsMet && animate && !this.reducedMotion) {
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

    return {
      allRequirementsMet: progress.allRequirementsMet,
      justBecameReady,
    };
  }

  private drawTicketSurface(
    g: Phaser.GameObjects.Graphics,
    isReady: boolean,
  ): void {
    const hw = TICKET_WIDTH / 2;
    const hh = TICKET_HEIGHT / 2;

    g.clear();

    // Grounded soft shadow on oak bench
    g.fillStyle(COLORS.PLUM_INK, 0.2);
    g.fillRoundedRect(-hw + 3, -hh + 6, TICKET_WIDTH, TICKET_HEIGHT, TICKET_RADIUS);

    // Subtle warm parchment lip
    g.fillStyle(isReady ? 0xd9e6c4 : 0xead9be, 1);
    g.fillRoundedRect(-hw, -hh, TICKET_WIDTH, TICKET_HEIGHT, TICKET_RADIUS);

    // Crisp matte cream ticket face
    g.fillStyle(isReady ? 0xfafdf3 : 0xfffaf0, 1);
    g.fillRoundedRect(-hw, -hh, TICKET_WIDTH, TICKET_HEIGHT - 5, TICKET_RADIUS);

    const isDoi = this.currentOrder?.spec?.dish === 'doi_fuchka';

    // Subtle header tint strip (warm terracotta-cream tint for Doi Fuchka orders)
    g.fillStyle(isReady ? 0xe7f3d5 : isDoi ? 0xf7e1ce : 0xf6ead6, 1);
    g.fillRoundedRect(-hw + 2, -hh + 2, TICKET_WIDTH - 4, 42, {
      tl: TICKET_RADIUS - 2,
      tr: TICKET_RADIUS - 2,
      bl: 0,
      br: 0,
    });

    // Dashed perforation below header
    g.lineStyle(1.8, isReady ? 0x8bb072 : isDoi ? 0xc27a57 : 0xb8967c, 0.85);
    for (let x = -hw + 14; x < hw - 16; x += 12) {
      g.beginPath();
      g.moveTo(x, -hh + 44);
      g.lineTo(Math.min(x + 6, hw - 14), -hh + 44);
      g.strokePath();
    }

    // Subtle horizontal rule guides between rows
    g.lineStyle(1, 0xeadbc5, 0.72);
    for (let i = 0; i < MAX_TICKET_ROWS - 1; i += 1) {
      const lineY = -hh + 61 + i * 17.2;
      g.beginPath();
      g.moveTo(-hw + 16, lineY);
      g.lineTo(hw - 16, lineY);
      g.strokePath();
    }

    // Hand-drawn warm plum-brown ink border (subtle sage accent when ready)
    g.lineStyle(3, isReady ? 0x4c7e3b : COLORS.PLUM_INK, 1);
    g.strokeRoundedRect(-hw, -hh, TICKET_WIDTH, TICKET_HEIGHT, TICKET_RADIUS);

    // Little copper/terracotta pin tack at top center
    g.fillStyle(COLORS.PLUM_INK, 0.25);
    g.fillCircle(1, -hh + 3, 7);
    g.fillStyle(isReady ? 0x6ea84d : 0xd96e4d, 1);
    g.fillCircle(0, -hh + 1, 6.5);
    g.lineStyle(2.2, COLORS.PLUM_INK, 1);
    g.strokeCircle(0, -hh + 1, 6.5);
  }
}
