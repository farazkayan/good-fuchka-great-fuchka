import type Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../constants';
import type { SeasonalRoomSelection } from '../day/seasonalRoomResolver';
import type { DecorationCategory, DecorationId } from '../shop/shopTypes';
import { uiSound } from '../utils/audio';
import { syncDomGameState } from '../utils/domState';
import { ImageLoader } from '../utils/imageLoader';
import {
  COUNTER_CABINET_HEIGHT,
  COUNTER_CABINET_PANEL_URL,
  COUNTER_CABINET_TOP_Y,
  COUNTER_WORKTOP_HEIGHT,
  COUNTER_WORKTOP_TOP_Y,
  COUNTER_WORKTOP_URL,
  ROOM_DEPTHS,
} from './counterLayout';
import { SeasonalRoomView } from './SeasonalRoomView';

const WORKTOP_TEXTURE_KEY = 'counter_worktop';
const CABINET_TEXTURE_KEY = 'counter_cabinet';
const CABINET_BAY_COUNT = 4;
const FALLBACK_WALL_COLOR = 0xa8664a;

/** Cloth runners on the worktop: [cloth colour, stitched trim colour]. */
const RUNNER_COLORS: Partial<Record<DecorationId, readonly [number, number]>> = {
  counter_jamdani_runner: [0xb64342, 0xfdf2dc],
  counter_forest_runner: [0x1e5c42, 0xe5a638],
  counter_slate_runner: [0x4a6072, 0x9ebe96],
};

/**
 * The dining room behind the customer and the service counter in front of them.
 *
 * The room is a painted background for the current season and time of day
 * (`SeasonalRoomView`). A cover hides the panel until the first images are ready.
 */
export class RestaurantBackdrop {
  private readonly scene: Phaser.Scene;
  private readonly offsetX: number;
  private readonly onMyPadClick?: () => void;
  private readonly imageLoader = new ImageLoader();
  private readonly seasonalRoomView: SeasonalRoomView;
  private readonly runner: Phaser.GameObjects.Graphics;
  private loadingCover: Phaser.GameObjects.Rectangle | null;
  private tipJarSprite!: Phaser.GameObjects.Image;
  private tipJarBaseScale = 0.38;
  private equippedCounter: DecorationId | null = null;
  private reducedMotion = false;
  private destroyed = false;
  private roomRequest = 0;

  public constructor(
    scene: Phaser.Scene,
    offsetX: number,
    initialRoom: SeasonalRoomSelection,
    onMyPadClick?: () => void,
  ) {
    this.scene = scene;
    this.offsetX = offsetX;
    this.onMyPadClick = onMyPadClick;
    this.seasonalRoomView = new SeasonalRoomView(scene, offsetX, this.imageLoader);

    // Plain warm wall, visible only if no room painting can be loaded at all
    this.addPanel(FALLBACK_WALL_COLOR, ROOM_DEPTHS.FALLBACK_WALL);
    this.runner = scene.add.graphics().setDepth(ROOM_DEPTHS.COUNTER_RUNNER);
    this.buildCounterProps();
    this.loadingCover = this.addPanel(0x21150f, ROOM_DEPTHS.LOADING_COVER);

    syncDomGameState({ rendererReady: false });
    void this.setRoom(initialRoom);
  }

  /** Shows the room for a season and time of day, crossfading from the current one. */
  public async setRoom(selection: SeasonalRoomSelection): Promise<void> {
    const request = ++this.roomRequest;
    const [roomImage, worktop, cabinetPanel] = await Promise.all([
      this.seasonalRoomView.prepare(selection),
      this.imageLoader.load(COUNTER_WORKTOP_URL),
      this.imageLoader.load(COUNTER_CABINET_PANEL_URL),
    ]);
    if (this.destroyed || request !== this.roomRequest) return;

    if (worktop && cabinetPanel) this.buildCounter(worktop, cabinetPanel);
    if (roomImage) {
      const isFirstRoom = this.loadingCover !== null;
      this.seasonalRoomView.show(roomImage, selection, this.reducedMotion || isFirstRoom);
    }
    syncDomGameState({
      rendererReady: true,
      roomBackground: roomImage?.textureKey ?? 'none',
    });
    this.revealRoom();
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public playTipJarBounce(reducedMotion = this.reducedMotion): void {
    if (!this.tipJarSprite || !this.tipJarSprite.active) {
      return;
    }
    const base = this.tipJarBaseScale;
    this.scene.tweens.killTweensOf(this.tipJarSprite);
    this.tipJarSprite.setScale(base).setAngle(0);

    if (reducedMotion) {
      return;
    }

    this.scene.tweens.add({
      targets: this.tipJarSprite,
      scaleX: base * 1.11,
      scaleY: base * 0.9,
      angle: 5,
      duration: 105,
      yoyo: true,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (this.tipJarSprite.active) {
          this.tipJarSprite.setScale(this.tipJarBaseScale).setAngle(0);
        }
      },
    });

    const coinX = this.tipJarSprite.x;
    const coinY = this.tipJarSprite.y - 54;
    const coin = this.scene.add
      .circle(coinX, coinY - 22, 6.5, COLORS.MARIGOLD_BRIGHT, 0.98)
      .setStrokeStyle(1.8, COLORS.PLUM_INK, 0.95)
      .setDepth(36);

    this.scene.tweens.add({
      targets: coin,
      y: coinY + 6,
      scaleX: 0.72,
      scaleY: 0.72,
      alpha: 0,
      duration: 260,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (coin.active) coin.destroy();
      },
    });
  }

  /** Draws counter pieces bought in earlier versions of the game that are still equipped. */
  public applyDecorations(
    equipped: Readonly<Record<DecorationCategory, DecorationId>>,
  ): void {
    if (this.equippedCounter === equipped.counter) return;
    this.equippedCounter = equipped.counter;

    this.drawRunner(RUNNER_COLORS[equipped.counter]);
    const isBrassPot = equipped.counter === 'counter_brass_tip_jar';
    this.tipJarBaseScale = isBrassPot ? 0.44 : 0.38;
    this.tipJarSprite
      .setTexture(isBrassPot ? ASSET_KEYS.SHOP_DECO_BRASS_TIP_JAR : ASSET_KEYS.COUNTER_TIP_JAR)
      .setScale(this.tipJarBaseScale);
  }

  public destroy(): void {
    this.destroyed = true;
  }

  private addPanel(color: number, depth: number): Phaser.GameObjects.Rectangle {
    return this.scene.add
      .rectangle(
        this.offsetX + GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH,
        GAME_HEIGHT,
        color,
      )
      .setDepth(depth);
  }

  private revealRoom(): void {
    const cover = this.loadingCover;
    if (!cover) return;
    this.loadingCover = null;
    if (this.reducedMotion) {
      cover.destroy();
      return;
    }
    this.scene.tweens.add({
      targets: cover,
      alpha: 0,
      duration: 170,
      ease: 'Quad.easeOut',
      onComplete: () => cover.destroy(),
    });
  }

  private drawRunner(colors: readonly [number, number] | undefined): void {
    this.runner.clear();
    if (!colors) return;
    const [cloth, trim] = colors;
    const x = this.offsetX + 474;
    const y = COUNTER_WORKTOP_TOP_Y + 18;
    const width = 460;
    const height = 48;
    this.runner.fillStyle(COLORS.PLUM_INK, 0.16);
    this.runner.fillRoundedRect(x + 2, y + 4, width, height, 10);
    this.runner.fillStyle(cloth, 0.92);
    this.runner.fillRoundedRect(x, y, width, height, 10);
    this.runner.lineStyle(2.2, COLORS.PLUM_INK, 0.92);
    this.runner.strokeRoundedRect(x, y, width, height, 10);
    this.runner.lineStyle(1.8, trim, 0.88);
    this.runner.strokeRoundedRect(x + 7, y + 6, width - 14, height - 12, 6);
  }

  private buildCounter(worktop: HTMLImageElement, cabinetPanel: HTMLImageElement): void {
    const { textures } = this.scene;
    if (this.scene.children.getByName(WORKTOP_TEXTURE_KEY)) return;
    if (!textures.exists(WORKTOP_TEXTURE_KEY)) {
      textures.addImage(WORKTOP_TEXTURE_KEY, worktop);
    }
    if (!textures.exists(CABINET_TEXTURE_KEY)) {
      textures.addCanvas(CABINET_TEXTURE_KEY, paintCabinetFront(cabinetPanel));
    }
    this.scene.add
      .image(this.offsetX, COUNTER_CABINET_TOP_Y, CABINET_TEXTURE_KEY)
      .setOrigin(0, 0)
      .setDepth(ROOM_DEPTHS.COUNTER_CABINET);
    this.scene.add
      .image(this.offsetX, COUNTER_WORKTOP_TOP_Y, WORKTOP_TEXTURE_KEY)
      .setName(WORKTOP_TEXTURE_KEY)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, COUNTER_WORKTOP_HEIGHT)
      .setDepth(ROOM_DEPTHS.COUNTER_WORKTOP);
  }

  private buildCounterProps(): void {
    const ox = this.offsetX;

    // Soft contact shadows under the register, tip jar and spice caddy
    for (const [x, y, width] of [
      [106, 632, 146],
      [416, 626, 68],
      [1172, 624, 136],
    ] as const) {
      const key = `counter_shadow_${width}`;
      if (!this.scene.textures.exists(key)) {
        this.scene.textures.addCanvas(key, paintContactShadow(width));
      }
      this.scene.add.image(ox + x, y, key).setDepth(ROOM_DEPTHS.COUNTER_SHADOWS);
    }

    const posRegister = this.scene.add
      .image(ox + 106, 636, ASSET_KEYS.COUNTER_POS_REGISTER)
      .setOrigin(0.5, 1)
      .setScale(0.41)
      .setDepth(ROOM_DEPTHS.COUNTER_PROPS);

    this.tipJarSprite = this.scene.add
      .image(ox + 416, 630, ASSET_KEYS.COUNTER_TIP_JAR)
      .setOrigin(0.5, 1)
      .setScale(this.tipJarBaseScale)
      .setDepth(ROOM_DEPTHS.COUNTER_PROPS);

    const spiceCaddy = this.scene.add
      .image(ox + 1172, 628, ASSET_KEYS.COUNTER_SPICE_CADDY)
      .setOrigin(0.5, 1)
      .setScale(0.39)
      .setDepth(ROOM_DEPTHS.COUNTER_PROPS);

    const interactiveProps: readonly {
      sprite: Phaser.GameObjects.Image;
      getBaseScale: () => number;
      wiggleAngle: number;
    }[] = [
      { sprite: posRegister, getBaseScale: () => 0.41, wiggleAngle: 0 },
      {
        sprite: this.tipJarSprite,
        getBaseScale: () => this.tipJarBaseScale,
        wiggleAngle: 4,
      },
      { sprite: spiceCaddy, getBaseScale: () => 0.39, wiggleAngle: -2.5 },
    ];

    for (const item of interactiveProps) {
      item.sprite.setInteractive({ useHandCursor: true });

      item.sprite.on('pointerover', () => {
        const base = item.getBaseScale();
        this.scene.tweens.killTweensOf(item.sprite);
        this.scene.tweens.add({
          targets: item.sprite,
          scale: base * 1.035,
          duration: 120,
          ease: 'Cubic.easeOut',
        });
      });

      item.sprite.on('pointerout', () => {
        const base = item.getBaseScale();
        this.scene.tweens.killTweensOf(item.sprite);
        this.scene.tweens.add({
          targets: item.sprite,
          scale: base,
          angle: 0,
          duration: 130,
          ease: 'Cubic.easeOut',
        });
      });

      item.sprite.on('pointerdown', () => {
        const base = item.getBaseScale();
        uiSound.playTap();
        this.scene.tweens.killTweensOf(item.sprite);
        this.scene.tweens.add({
          targets: item.sprite,
          scaleX: base * 1.06,
          scaleY: base * 0.94,
          angle: item.wiggleAngle,
          duration: 95,
          yoyo: true,
          ease: 'Back.easeOut',
          onComplete: () => {
            item.sprite.setScale(item.getBaseScale()).setAngle(0);
          },
        });
      });

      if (item.sprite === posRegister && this.onMyPadClick) {
        item.sprite.on('pointerup', () => {
            this.onMyPadClick?.();
        });
      }
    }
  }
}

/** Tiles one painted panel into a full-width cabinet front with a shadow under the worktop. */
function paintCabinetFront(panel: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = GAME_WIDTH;
  canvas.height = COUNTER_CABINET_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  const bayWidth = GAME_WIDTH / CABINET_BAY_COUNT;

  for (let i = 0; i < CABINET_BAY_COUNT; i += 1) {
    ctx.save();
    ctx.translate(i * bayWidth, 0);
    if (i % 2 === 1) {
      // Mirror every other bay so the wood grain does not visibly repeat
      ctx.translate(bayWidth, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(panel, 0, 0, bayWidth + 1, COUNTER_CABINET_HEIGHT);
    ctx.restore();
  }

  const shadow = ctx.createLinearGradient(0, 0, 0, 18);
  shadow.addColorStop(0, 'rgba(42, 22, 16, 0.56)');
  shadow.addColorStop(0.55, 'rgba(42, 22, 16, 0.18)');
  shadow.addColorStop(1, 'rgba(42, 22, 16, 0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(0, 0, GAME_WIDTH, 18);

  for (let i = 1; i < CABINET_BAY_COUNT; i += 1) {
    const seamX = Math.round(i * bayWidth);
    ctx.fillStyle = 'rgba(54, 29, 20, 0.36)';
    ctx.fillRect(seamX - 1, 0, 3, COUNTER_CABINET_HEIGHT);
    ctx.fillStyle = 'rgba(235, 196, 148, 0.16)';
    ctx.fillRect(seamX + 2, 4, 2, COUNTER_CABINET_HEIGHT - 8);
  }
  return canvas;
}

function paintContactShadow(width: number): HTMLCanvasElement {
  const height = Math.max(20, Math.round(width * 0.24));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(width / 2, height / 2);
  ctx.scale(1, height / width);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, width / 2);
  gradient.addColorStop(0, 'rgba(58, 36, 30, 0.5)');
  gradient.addColorStop(0.6, 'rgba(58, 36, 30, 0.26)');
  gradient.addColorStop(1, 'rgba(58, 36, 30, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(-width / 2, -width / 2, width, width);
  return canvas;
}
