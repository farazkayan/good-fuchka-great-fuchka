import Phaser from 'phaser';
import {
  COLORS,
  FONTS,
  GAME_HEIGHT,
  GAME_WIDTH,
  REGISTRY_KEYS,
  SCENE_KEYS,
} from '../constants';
import { IMAGE_ASSET_MANIFEST } from '../assets/assetManifest';
import { configureLogicalCamera } from '../utils/camera';
import { syncDomGameState } from '../utils/domState';

export class PreloadScene extends Phaser.Scene {
  private barFill?: Phaser.GameObjects.Graphics;
  private statusText?: Phaser.GameObjects.Text;
  private hasTransitioned = false;

  public constructor() {
    super({ key: SCENE_KEYS.PRELOAD });
  }

  public preload(): void {
    configureLogicalCamera(this);
    syncDomGameState({ state: 'preload', scene: 'preload' });
    this.drawLoadingChrome();

    this.load.on('progress', (value: number) => {
      this.renderProgress(value);
    });

    for (const asset of IMAGE_ASSET_MANIFEST) {
      this.load.image(asset.key, asset.path);
    }
  }

  public create(): void {
    this.renderProgress(1);

    const proceed = (): void => {
      if (this.hasTransitioned || !this.scene.isActive(SCENE_KEYS.PRELOAD)) {
        return;
      }
      this.hasTransitioned = true;
      const autostart = Boolean(this.registry.get(REGISTRY_KEYS.AUTOSTART));
      this.scene.start(autostart ? SCENE_KEYS.RESTAURANT : SCENE_KEYS.MAIN_MENU);
    };

    // Wait briefly for web fonts (including Fredoka title display face) without stalling offline
    const fontWait =
      typeof document !== 'undefined' && document.fonts
        ? Promise.race([
            Promise.all([
              document.fonts.load('700 64px "Fredoka"'),
              document.fonts.ready,
            ]).then(() => undefined),
            new Promise<void>((resolve) => {
              window.setTimeout(resolve, 600);
            }),
          ])
        : Promise.resolve();

    void fontWait.then(() => {
      this.time.delayedCall(180, proceed);
    });
  }

  private drawLoadingChrome(): void {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;

    const bg = this.add.graphics();
    bg.fillStyle(COLORS.WALL_CREAM, 1);
    bg.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Subtle decorative arch backdrop
    bg.fillStyle(COLORS.WALL_ARCH, 0.75);
    bg.fillRoundedRect(cx - 260, cy - 180, 520, 360, 28);
    bg.lineStyle(3, COLORS.INK, 0.9);
    bg.strokeRoundedRect(cx - 260, cy - 180, 520, 360, 28);

    this.add
      .text(cx, cy - 58, 'Good Fuchka, Great Fuchka', {
        fontFamily: FONTS.DISPLAY,
        fontSize: '34px',
        fontStyle: 'bold',
        color: COLORS.INK_HEX,
      })
      .setOrigin(0.5);

    this.statusText = this.add
      .text(cx, cy - 8, 'Setting up the fuchka stall...', {
        fontFamily: FONTS.UI,
        fontSize: '16px',
        color: COLORS.INK_MUTED_HEX,
      })
      .setOrigin(0.5);

    // Loading bar track
    const track = this.add.graphics();
    track.fillStyle(COLORS.PAPER, 1);
    track.fillRoundedRect(cx - 180, cy + 32, 360, 24, 12);
    track.lineStyle(3, COLORS.INK, 1);
    track.strokeRoundedRect(cx - 180, cy + 32, 360, 24, 12);

    this.barFill = this.add.graphics();
    this.renderProgress(0.25);
  }

  private renderProgress(progress: number): void {
    if (!this.barFill) {
      return;
    }
    const clamped = Phaser.Math.Clamp(progress, 0.08, 1);
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const maxW = 350;

    this.barFill.clear();
    this.barFill.fillStyle(COLORS.GREEN_PRIMARY, 1);
    this.barFill.fillRoundedRect(cx - 175, cy + 37, maxW * clamped, 14, 7);

    if (this.statusText && clamped >= 1) {
      this.statusText.setText('Opening the counter...');
    }
  }
}
