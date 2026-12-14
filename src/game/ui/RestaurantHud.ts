import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import { COLORS, FONTS, GAME_WIDTH, TEXT_RESOLUTION } from '../constants';
import type { RestaurantState } from '../types';

const PLAQUE_FILL = 0x733f3b;
const PLAQUE_INNER_HIGHLIGHT = 0x8a514c;
const PLAQUE_HEIGHT = 54;
const PLAQUE_Y = 14;
const PLAQUE_RADIUS = 13;

/**
 * Clean, understated top HUD inspired by Good Pizza, Great Pizza and Good Coffee, Great Coffee.
 * Displays Day & Time, Customer Happiness, and Available Money without obstructing the dining room.
 */
export class RestaurantHud {
  private readonly dayText: Phaser.GameObjects.Text;
  private readonly timeText: Phaser.GameObjects.Text;
  private readonly happinessText: Phaser.GameObjects.Text;
  private readonly moneyText: Phaser.GameObjects.Text;

  public constructor(scene: Phaser.Scene, initialState: RestaurantState, offsetX = 0) {
    const ox = offsetX;

    // 1. Top-Left Plaque: Day & Time
    const dayX = ox + 20;
    const dayW = 192;
    this.drawPlaque(scene, dayX, PLAQUE_Y, dayW, PLAQUE_HEIGHT);

    scene.add
      .image(dayX + 30, PLAQUE_Y + PLAQUE_HEIGHT / 2, ASSET_KEYS.HUD_ICON_SUN)
      .setOrigin(0.5)
      .setScale(0.36)
      .setDepth(52);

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

    // 2. Adjacent Top-Left Plaque: Customer Happiness
    const moodX = dayX + dayW + 14;
    const moodW = 128;
    this.drawPlaque(scene, moodX, PLAQUE_Y, moodW, PLAQUE_HEIGHT);

    scene.add
      .image(moodX + 30, PLAQUE_Y + PLAQUE_HEIGHT / 2, ASSET_KEYS.HUD_ICON_MOOD)
      .setOrigin(0.5)
      .setScale(0.32)
      .setDepth(52);

    this.happinessText = scene.add
      .text(moodX + 60, PLAQUE_Y + PLAQUE_HEIGHT / 2, '', {
        fontFamily: FONTS.TITLE,
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#FFF9EE',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5)
      .setDepth(52);

    // 3. Top-Right Plaque: Available Money with overlapping hand-drawn cash icon
    const moneyW = 186;
    const moneyX = ox + GAME_WIDTH - moneyW - 22;
    this.drawPlaque(scene, moneyX, PLAQUE_Y, moneyW, PLAQUE_HEIGHT);

    scene.add
      .image(moneyX + 18, PLAQUE_Y + PLAQUE_HEIGHT / 2 + 1, ASSET_KEYS.HUD_ICON_CASH)
      .setOrigin(0.5)
      .setScale(0.45)
      .setAngle(-6)
      .setDepth(53);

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

    this.syncWithState(initialState);
  }

  public syncWithState(state: RestaurantState): void {
    this.dayText.setText(`DAY ${state.dayNumber}`);
    this.timeText.setText(state.timeLabel);
    this.happinessText.setText(`${state.customerHappiness}%`);
    this.moneyText.setText(`$${state.money.toFixed(2)}`);
  }

  private drawPlaque(
    scene: Phaser.Scene,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    const g = scene.add.graphics().setDepth(50);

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
