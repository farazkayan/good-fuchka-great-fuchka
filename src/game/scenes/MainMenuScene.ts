import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import {
  COLORS,
  FONTS,
  GAME_HEIGHT,
  GAME_WIDTH,
  SCENE_FADE_DURATION_MS,
  SCENE_KEYS,
  TEXT_RESOLUTION,
} from '../constants';
import { configureLogicalCamera } from '../utils/camera';
import { syncDomGameState } from '../utils/domState';
import { uiSound } from '../utils/audio';

const MASCOT_QUIPS: readonly string[] = [
  'FRESH FUCHKA!',
  'EXTRA SPICY TOK?',
  'WELCOME, BHAI!',
  'CRISPY & HOT!',
];

const BUTTON_TEXTURE_KEYS = {
  idle: 'title_open_shop_btn_idle',
  hover: 'title_open_shop_btn_hover',
  pressed: 'title_open_shop_btn_pressed',
  disabled: 'title_open_shop_btn_disabled',
} as const;

const TITLE_TEXT_TEXTURE_KEY = 'title_wordmark_crisp';

type ButtonVisualState = keyof typeof BUTTON_TEXTURE_KEYS;

export class MainMenuScene extends Phaser.Scene {
  private isStarting = false;
  private mascotQuipIndex = 0;
  private isButtonHovered = false;
  private isButtonPressed = false;
  private openShopImage?: Phaser.GameObjects.Image;

  public constructor() {
    super({ key: SCENE_KEYS.MAIN_MENU });
  }

  public create(): void {
    this.isStarting = false;
    this.mascotQuipIndex = 0;
    this.isButtonHovered = false;
    this.isButtonPressed = false;

    configureLogicalCamera(this);

    syncDomGameState({
      state: 'title',
      scene: 'menu',
      view: 'counter',
      orderState: 'pending',
      transitioning: false,
    });

    this.cameras.main.fadeIn(SCENE_FADE_DURATION_MS, 214, 250, 243);

    this.buildStreetBackground();
    this.buildFloatingClouds();
    this.buildTitleLogoLockup();
    this.buildMascotCharacter();
    this.buildCornerFoodSticker();
    this.buildOpenShopButton();

    // Crisp HiDPI single-line control hint in the calm lower street margin
    this.add
      .text(
        GAME_WIDTH / 2,
        GAME_HEIGHT - 22,
        'Click or Tap Open Shop  ·  Press Enter or Space',
        {
          fontFamily: FONTS.UI,
          fontSize: '14px',
          fontStyle: '700',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0.5)
      .setAlpha(0.82)
      .setDepth(32);

    this.input.keyboard?.on('keydown-ENTER', this.handleKeyboardStart, this);
    this.input.keyboard?.on('keydown-SPACE', this.handleKeyboardStart, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown-ENTER', this.handleKeyboardStart, this);
      this.input.keyboard?.off('keydown-SPACE', this.handleKeyboardStart, this);
    });
  }

  private handleKeyboardStart(): void {
    this.startGame();
  }

  private startGame(): void {
    if (this.isStarting) {
      return;
    }
    this.isStarting = true;
    this.openShopImage?.setTexture(BUTTON_TEXTURE_KEYS.disabled);
    uiSound.playOrderAccepted();

    syncDomGameState({ state: 'playing', transitioning: true });
    this.cameras.main.fadeOut(SCENE_FADE_DURATION_MS, 43, 27, 18);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start(SCENE_KEYS.RESTAURANT);
    });
  }

  private buildStreetBackground(): void {
    this.add
      .image(0, 0, ASSET_KEYS.TITLE_STREET_BG)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
      .setDepth(1);
  }

  private buildFloatingClouds(): void {
    const cloudConfigs: readonly { x: number; y: number; scale: number; drift: number }[] = [
      { x: 310, y: 74, scale: 0.9, drift: 26 },
      { x: 960, y: 86, scale: 0.8, drift: -22 },
    ];

    for (const cfg of cloudConfigs) {
      const cloud = this.add.graphics({ x: cfg.x, y: cfg.y }).setDepth(3);
      cloud.fillStyle(0xffffff, 0.58);
      cloud.fillCircle(-28 * cfg.scale, 6 * cfg.scale, 22 * cfg.scale);
      cloud.fillCircle(0, 0, 28 * cfg.scale);
      cloud.fillCircle(30 * cfg.scale, 8 * cfg.scale, 20 * cfg.scale);
      cloud.fillRoundedRect(
        -38 * cfg.scale,
        6 * cfg.scale,
        78 * cfg.scale,
        22 * cfg.scale,
        11 * cfg.scale,
      );

      this.tweens.add({
        targets: cloud,
        x: cfg.x + cfg.drift,
        duration: 6200,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  private buildTitleLogoLockup(): void {
    const cx = GAME_WIDTH / 2;
    const cy = 228;

    const lockup = this.add.container(cx, cy).setDepth(20);

    // 1. Iconic circular hand-drawn fuchka plate emblem behind title typography
    const emblemShadow = this.add.graphics();
    emblemShadow.fillStyle(COLORS.PLUM_INK, 0.16);
    emblemShadow.fillCircle(0, 8, 152);

    const emblem = this.add
      .image(0, 0, ASSET_KEYS.TITLE_FUCHKA_EMBLEM)
      .setOrigin(0.5)
      .setScale(0.64);

    // 2. Razor-sharp 3x supersampled Canvas2D wordmark texture with true rounded line joins
    const supersample = 3;
    const logicalW = 760;
    const logicalH = 220;
    this.ensureCrispTitleTexture(logicalW, logicalH, supersample);

    const wordmark = this.add
      .image(0, 4, TITLE_TEXT_TEXTURE_KEY)
      .setOrigin(0.5)
      .setScale(1 / supersample);

    lockup.add([emblemShadow, emblem, wordmark]);

    // Gentle cozy floating hover on the whole title emblem lockup
    this.tweens.add({
      targets: lockup,
      y: cy - 4,
      duration: 2400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private ensureCrispTitleTexture(
    logicalW: number,
    logicalH: number,
    scale: number,
  ): void {
    if (this.textures.exists(TITLE_TEXT_TEXTURE_KEY)) {
      this.textures.remove(TITLE_TEXT_TEXTURE_KEY);
    }

    const canvasTex = this.textures.createCanvas(
      TITLE_TEXT_TEXTURE_KEY,
      logicalW * scale,
      logicalH * scale,
    );
    if (!canvasTex) {
      return;
    }

    const ctx = canvasTex.getContext();
    ctx.save();
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.miterLimit = 2;

    const cx = logicalW / 2;
    const lines = [
      {
        text: 'GOOD FUCHKA,',
        y: 72,
        fontSize: 60,
        outerStroke: 21,
        innerStroke: 0,
        stops: [
          [0, '#FFD291'],
          [0.52, '#F69A76'],
          [1, '#E2686A'],
        ] as readonly (readonly [number, string])[],
      },
      {
        text: 'GREAT FUCHKA',
        y: 141,
        fontSize: 78,
        outerStroke: 24,
        innerStroke: 5.5,
        stops: [
          [0, '#FF854A'],
          [0.55, '#E94B43'],
          [1, '#CA2E45'],
        ] as readonly (readonly [number, string])[],
      },
    ] as const;

    // Pass 1: Unified soft plum drop shadow so the whole logo lifts off the emblem
    ctx.save();
    ctx.strokeStyle = 'rgba(77, 36, 39, 0.34)';
    for (const line of lines) {
      ctx.font = `700 ${line.fontSize}px ${FONTS.TITLE}`;
      ctx.lineWidth = line.outerStroke;
      ctx.strokeText(line.text, cx, line.y + 6);
    }
    ctx.restore();

    // Pass 2: Unified thick plum-brown sticker contour behind both lines
    ctx.strokeStyle = COLORS.PLUM_INK_HEX;
    for (const line of lines) {
      ctx.font = `700 ${line.fontSize}px ${FONTS.TITLE}`;
      ctx.lineWidth = line.outerStroke;
      ctx.strokeText(line.text, cx, line.y);
    }

    // Pass 3: Optional thin cream highlight rim (hero line only) + saturated gradient fill
    for (const line of lines) {
      ctx.font = `700 ${line.fontSize}px ${FONTS.TITLE}`;

      if (line.innerStroke > 0) {
        ctx.strokeStyle = '#FFF8EE';
        ctx.lineWidth = line.innerStroke;
        ctx.strokeText(line.text, cx, line.y);
      }

      const grad = ctx.createLinearGradient(
        0,
        line.y - line.fontSize * 0.44,
        0,
        line.y + line.fontSize * 0.44,
      );
      for (const [offset, color] of line.stops) {
        grad.addColorStop(offset, color);
      }
      ctx.fillStyle = grad;
      ctx.fillText(line.text, cx, line.y);
    }

    ctx.restore();
    canvasTex.refresh();
  }

  private buildMascotCharacter(): void {
    const mascotX = 326;
    const mascotY = 696;

    const shadow = this.add.graphics().setDepth(22);
    shadow.fillStyle(COLORS.PLUM_INK, 0.2);
    shadow.fillEllipse(mascotX, mascotY - 8, 152, 26);

    const mascot = this.add
      .image(mascotX, mascotY, ASSET_KEYS.TITLE_MASCOT_MAMA)
      .setOrigin(0.5, 1)
      .setScale(0.66)
      .setDepth(24)
      .setInteractive({ useHandCursor: true });

    const bubble = this.add.container(mascotX + 4, mascotY - 294).setDepth(26);
    const bubbleBg = this.add.graphics();
    const bubbleText = this.add
      .text(0, 0, MASCOT_QUIPS[0] ?? 'FRESH FUCHKA!', {
        fontFamily: FONTS.TITLE,
        fontSize: '15px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const redrawBubble = (): void => {
      const padX = 16;
      const w = Math.max(132, Math.ceil(bubbleText.width) + padX * 2);
      const h = 36;
      bubbleBg.clear();
      bubbleBg.fillStyle(COLORS.PLUM_INK, 0.16);
      bubbleBg.fillRoundedRect(-w / 2 + 2, -h / 2 + 3, w, h, 10);
      bubbleBg.fillStyle(0xfff7ea, 1);
      bubbleBg.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
      bubbleBg.lineStyle(3, COLORS.PLUM_INK, 1);
      bubbleBg.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);
    };
    redrawBubble();
    bubble.add([bubbleBg, bubbleText]);

    this.tweens.add({
      targets: mascot,
      scaleY: 0.674,
      duration: 1800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.tweens.add({
      targets: bubble,
      y: mascotY - 299,
      duration: 1600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    mascot.on('pointerdown', () => {
      uiSound.playTap();
      this.mascotQuipIndex = (this.mascotQuipIndex + 1) % MASCOT_QUIPS.length;
      bubbleText.setText(MASCOT_QUIPS[this.mascotQuipIndex] ?? 'FRESH FUCHKA!');
      redrawBubble();

      this.tweens.killTweensOf(mascot);
      this.tweens.add({
        targets: mascot,
        y: mascotY - 14,
        scaleX: 0.69,
        scaleY: 0.63,
        duration: 120,
        yoyo: true,
        ease: 'Back.easeOut',
        onComplete: () => {
          mascot.setScale(0.66).setY(mascotY);
          this.tweens.add({
            targets: mascot,
            scaleY: 0.674,
            duration: 1800,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
          });
        },
      });

      this.tweens.add({
        targets: bubble,
        scaleX: 1.1,
        scaleY: 1.1,
        duration: 110,
        yoyo: true,
        ease: 'Back.easeOut',
      });
    });
  }

  private buildCornerFoodSticker(): void {
    const sx = 1152;
    const sy = 602;

    const shadow = this.add.graphics().setDepth(22);
    shadow.fillStyle(COLORS.PLUM_INK, 0.18);
    shadow.fillRoundedRect(sx - 66, sy - 62, 134, 134, 24);
    shadow.setRotation(-0.1);

    const sticker = this.add
      .image(sx, sy, ASSET_KEYS.TITLE_TOK_STICKER)
      .setOrigin(0.5)
      .setScale(0.56)
      .setAngle(-7)
      .setDepth(24)
      .setInteractive({ useHandCursor: true });

    sticker.on('pointerover', () => {
      this.tweens.killTweensOf(sticker);
      this.tweens.add({
        targets: sticker,
        scale: 0.6,
        angle: -3,
        duration: 140,
        ease: 'Back.easeOut',
      });
    });

    sticker.on('pointerout', () => {
      this.tweens.killTweensOf(sticker);
      this.tweens.add({
        targets: sticker,
        scale: 0.56,
        angle: -7,
        duration: 140,
        ease: 'Cubic.easeOut',
      });
    });

    sticker.on('pointerdown', () => {
      uiSound.playTap();
      this.tweens.killTweensOf(sticker);
      this.tweens.add({
        targets: sticker,
        scale: 0.52,
        angle: -11,
        duration: 90,
        yoyo: true,
        ease: 'Back.easeOut',
      });
    });
  }

  private buildOpenShopButton(): void {
    const bx = GAME_WIDTH / 2;
    const by = 626;
    const logicalW = 304;
    const logicalH = 88;
    const supersample = 3;

    this.ensureOpenShopButtonTextures(logicalW, logicalH, supersample);

    const baseScale = 1 / supersample;
    const btn = this.add
      .image(bx, by, BUTTON_TEXTURE_KEYS.idle)
      .setOrigin(0.5)
      .setScale(baseScale)
      .setDepth(30)
      .setInteractive({ useHandCursor: true });

    this.openShopImage = btn;

    const updateButtonTexture = (): void => {
      if (this.isStarting) {
        btn.setTexture(BUTTON_TEXTURE_KEYS.disabled);
      } else if (this.isButtonPressed) {
        btn.setTexture(BUTTON_TEXTURE_KEYS.pressed);
      } else if (this.isButtonHovered) {
        btn.setTexture(BUTTON_TEXTURE_KEYS.hover);
      } else {
        btn.setTexture(BUTTON_TEXTURE_KEYS.idle);
      }
    };

    const animateScale = (multiplier: number): void => {
      this.tweens.killTweensOf(btn);
      this.tweens.add({
        targets: btn,
        scaleX: baseScale * multiplier,
        scaleY: baseScale * multiplier,
        duration: 95,
        ease: 'Back.easeOut',
      });
    };

    btn.on('pointerover', () => {
      if (this.isStarting) return;
      this.isButtonHovered = true;
      updateButtonTexture();
      animateScale(1.035);
    });

    btn.on('pointerout', () => {
      this.isButtonHovered = false;
      this.isButtonPressed = false;
      updateButtonTexture();
      animateScale(1);
    });

    btn.on('pointerdown', () => {
      if (this.isStarting) return;
      this.isButtonPressed = true;
      updateButtonTexture();
      animateScale(0.965);
    });

    btn.on('pointerup', () => {
      if (this.isStarting || !this.isButtonPressed) return;
      this.isButtonPressed = false;
      updateButtonTexture();
      animateScale(1);
      this.startGame();
    });
  }

  private ensureOpenShopButtonTextures(
    logicalW: number,
    logicalH: number,
    scale: number,
  ): void {
    const states: readonly {
      state: ButtonVisualState;
      faceTop: string;
      faceBottom: string;
      bevel: string;
      highlight: string;
      pressed: boolean;
    }[] = [
      {
        state: 'idle',
        faceTop: '#A0D64E',
        faceBottom: '#8BC23D',
        bevel: '#679928',
        highlight: 'rgba(235, 255, 194, 0.72)',
        pressed: false,
      },
      {
        state: 'hover',
        faceTop: '#ADE25C',
        faceBottom: '#96CE46',
        bevel: '#6FA32C',
        highlight: 'rgba(244, 255, 214, 0.8)',
        pressed: false,
      },
      {
        state: 'pressed',
        faceTop: '#88BE3C',
        faceBottom: '#78AD31',
        bevel: '#5E8C24',
        highlight: 'rgba(218, 245, 168, 0.45)',
        pressed: true,
      },
      {
        state: 'disabled',
        faceTop: '#A4B58D',
        faceBottom: '#94A67E',
        bevel: '#798A65',
        highlight: 'rgba(220, 232, 204, 0.4)',
        pressed: false,
      },
    ];

    const btnW = 286;
    const btnH = 72;
    const radius = 19;
    const x = (logicalW - btnW) / 2;
    const baseY = 5;

    for (const cfg of states) {
      const key = BUTTON_TEXTURE_KEYS[cfg.state];
      if (this.textures.exists(key)) {
        this.textures.remove(key);
      }

      const canvasTex = this.textures.createCanvas(
        key,
        logicalW * scale,
        logicalH * scale,
      );
      if (!canvasTex) continue;

      const ctx = canvasTex.getContext();
      ctx.save();
      ctx.scale(scale, scale);

      const y = baseY + (cfg.pressed ? 3 : 0);

      // Soft grounded street shadow
      if (!cfg.pressed) {
        ctx.fillStyle = 'rgba(77, 36, 39, 0.24)';
        this.traceRoundedRect(ctx, x, y + 6, btnW, btnH, radius);
        ctx.fill();
      }

      // 3D bottom lip bevel clipped cleanly inside rounded button silhouette
      ctx.save();
      this.traceRoundedRect(ctx, x, y, btnW, btnH, radius);
      ctx.clip();

      ctx.fillStyle = cfg.bevel;
      ctx.fillRect(x, y, btnW, btnH);

      const faceGrad = ctx.createLinearGradient(0, y, 0, y + btnH - 9);
      faceGrad.addColorStop(0, cfg.faceTop);
      faceGrad.addColorStop(1, cfg.faceBottom);
      ctx.fillStyle = faceGrad;
      this.traceRoundedRect(ctx, x, y, btnW, btnH - 9, radius);
      ctx.fill();

      // Crisp glossy top highlight bar
      ctx.fillStyle = cfg.highlight;
      this.traceRoundedRect(ctx, x + 12, y + 6, btnW - 24, 10, 5);
      ctx.fill();
      ctx.restore();

      // Razor-sharp warm plum-brown outer border
      ctx.strokeStyle = COLORS.PLUM_INK_HEX;
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      this.traceRoundedRect(ctx, x, y, btnW, btnH, radius);
      ctx.stroke();

      // Crisp rounded button label with clean plum-brown outline
      ctx.font = `700 33px ${FONTS.TITLE}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.miterLimit = 2;

      const labelX = logicalW / 2;
      const labelY = y + (btnH - 7) / 2;

      ctx.strokeStyle = COLORS.PLUM_INK_HEX;
      ctx.lineWidth = 7;
      ctx.strokeText('Open Shop', labelX, labelY + 1);

      ctx.fillStyle = '#FFFDF8';
      ctx.fillText('Open Shop', labelX, labelY);

      ctx.restore();
      canvasTex.refresh();
    }
  }

  private traceRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
}
