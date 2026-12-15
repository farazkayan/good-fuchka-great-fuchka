import Phaser from 'phaser';
import { COLORS, FONTS, TEXT_RESOLUTION } from '../constants';
import type { CustomerOrder } from '../types';
import { getOrderTicketLines } from './recipes';

const TICKET_WIDTH = 248;
const TICKET_HEIGHT = 236;
const TICKET_RADIUS = 14;
const MAX_TICKET_ROWS = 8;

/**
 * Compact hand-drawn paper order ticket pinned cleanly to the right side of the prep bench.
 * Displays the active customer's exact FuchkaOrderSpec so players can glance at it anytime.
 */
export class OrderTicketCard extends Phaser.GameObjects.Container {
  private readonly headerText: Phaser.GameObjects.Text;
  private readonly rowLabels: Phaser.GameObjects.Text[] = [];
  private readonly rowValues: Phaser.GameObjects.Text[] = [];

  public constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    initialOrder: CustomerOrder,
  ) {
    super(scene, x, y);

    const cardBg = scene.add.graphics();
    this.drawTicketSurface(cardBg);
    this.add(cardBg);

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

    const startY = -TICKET_HEIGHT / 2 + 58;
    const rowStep = 21;
    for (let i = 0; i < MAX_TICKET_ROWS; i += 1) {
      const rowY = startY + i * rowStep;

      const labelText = scene.add
        .text(-TICKET_WIDTH / 2 + 18, rowY, '', {
          fontFamily: FONTS.UI,
          fontSize: '12.5px',
          fontStyle: '700',
          color: '#7E5A4B',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const valueText = scene.add
        .text(TICKET_WIDTH / 2 - 16, rowY, '', {
          fontFamily: FONTS.UI,
          fontSize: '13px',
          fontStyle: '800',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(1, 0.5);

      this.rowLabels.push(labelText);
      this.rowValues.push(valueText);
      this.add([labelText, valueText]);
    }

    this.setDepth(32);
    this.updateOrder(initialOrder);
    scene.add.existing(this);
  }

  public updateOrder(order: CustomerOrder): void {
    this.headerText.setText(
      `ORDER #${order.id} · ${order.customerName.toUpperCase()}`,
    );

    const lines = getOrderTicketLines(order.spec);
    for (let i = 0; i < this.rowLabels.length; i += 1) {
      const labelObj = this.rowLabels[i];
      const valueObj = this.rowValues[i];
      if (!labelObj || !valueObj) {
        continue;
      }
      const line = lines[i];
      if (!line) {
        labelObj.setText('');
        valueObj.setText('');
        continue;
      }
      labelObj.setText(line.label);
      valueObj.setText(line.value);
      valueObj.setColor(
        line.value === 'None' ? '#B84A39' : COLORS.PLUM_INK_HEX,
      );
    }
  }

  private drawTicketSurface(g: Phaser.GameObjects.Graphics): void {
    const hw = TICKET_WIDTH / 2;
    const hh = TICKET_HEIGHT / 2;

    // Grounded soft shadow on oak bench
    g.fillStyle(COLORS.PLUM_INK, 0.2);
    g.fillRoundedRect(-hw + 3, -hh + 6, TICKET_WIDTH, TICKET_HEIGHT, TICKET_RADIUS);

    // Subtle warm parchment lip
    g.fillStyle(0xead9be, 1);
    g.fillRoundedRect(-hw, -hh, TICKET_WIDTH, TICKET_HEIGHT, TICKET_RADIUS);

    // Crisp matte cream ticket face
    g.fillStyle(0xfffaf0, 1);
    g.fillRoundedRect(-hw, -hh, TICKET_WIDTH, TICKET_HEIGHT - 5, TICKET_RADIUS);

    // Subtle header tint strip
    g.fillStyle(0xf6ead6, 1);
    g.fillRoundedRect(-hw + 2, -hh + 2, TICKET_WIDTH - 4, 42, {
      tl: TICKET_RADIUS - 2,
      tr: TICKET_RADIUS - 2,
      bl: 0,
      br: 0,
    });

    // Dashed perforation below header
    g.lineStyle(1.8, 0xb8967c, 0.85);
    for (let x = -hw + 14; x < hw - 16; x += 12) {
      g.beginPath();
      g.moveTo(x, -hh + 44);
      g.lineTo(Math.min(x + 6, hw - 14), -hh + 44);
      g.strokePath();
    }

    // Subtle horizontal rule guides between rows
    g.lineStyle(1, 0xeadbc5, 0.75);
    for (let i = 0; i < MAX_TICKET_ROWS - 1; i += 1) {
      const lineY = -hh + 68 + i * 21;
      g.beginPath();
      g.moveTo(-hw + 16, lineY);
      g.lineTo(hw - 16, lineY);
      g.strokePath();
    }

    // Hand-drawn warm plum-brown ink border
    g.lineStyle(3, COLORS.PLUM_INK, 1);
    g.strokeRoundedRect(-hw, -hh, TICKET_WIDTH, TICKET_HEIGHT, TICKET_RADIUS);

    // Little copper/terracotta pin tack at top center
    g.fillStyle(COLORS.PLUM_INK, 0.25);
    g.fillCircle(1, -hh + 3, 7);
    g.fillStyle(0xd96e4d, 1);
    g.fillCircle(0, -hh + 1, 6.5);
    g.lineStyle(2.2, COLORS.PLUM_INK, 1);
    g.strokeCircle(0, -hh + 1, 6.5);
  }
}
