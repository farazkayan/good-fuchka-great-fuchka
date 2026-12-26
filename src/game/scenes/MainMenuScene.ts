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
import { formatTaka } from '../day/economy';
import { getMyPadNotificationCounts } from '../mypad/mypadManager';
import type { MyPadAppId } from '../mypad/mypadTypes';
import {
  createInitialRestaurantState,
  restoreRestaurantStateFromSnapshot,
  transitionRestaurantState,
} from '../state/restaurantState';
import {
  clearSavedProgress,
  loadSavedProgress,
  saveGameProgress,
  type ActiveShiftSnapshot,
  type SaveGameData,
} from '../state/saveStorage';
import { loadStandaloneSettings, type UserSettings } from '../state/userSettings';
import { resolveSeasonalRoom } from '../day/seasonalRoomResolver';
import {
  COUNTER_FRONT_URL,
  COUNTER_WORKTOP_URL,
  getCounterDecorUrls,
} from '../views/counterLayout';
import type { RestaurantState } from '../types';
import { MyPadOverlay } from '../ui/MyPadOverlay';
import { RecipeBookOverlay } from '../ui/RecipeBookOverlay';
import { SettingsOverlay } from '../ui/SettingsOverlay';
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
  private savedData!: SaveGameData;
  private activeShiftSnapshot: ActiveShiftSnapshot | null = null;
  private homeState!: RestaurantState;
  private userSettings!: UserSettings;
  private openShopImage?: Phaser.GameObjects.Image;
  private balanceText?: Phaser.GameObjects.Text;
  private mypadBadgeGroup?: Phaser.GameObjects.Container;
  private mypadBadgeText?: Phaser.GameObjects.Text;
  private mypadOverlay?: MyPadOverlay;
  private recipeBookOverlay?: RecipeBookOverlay;
  private settingsOverlay?: SettingsOverlay;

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

    this.savedData = loadSavedProgress();
    this.activeShiftSnapshot = this.savedData.activeShiftSnapshot ?? null;
    this.userSettings = {
      ...loadStandaloneSettings(),
      ...this.savedData.settings,
    };
    uiSound.applySettings(this.userSettings);

    this.homeState =
      restoreRestaurantStateFromSnapshot(this.savedData) ??
      createInitialRestaurantState({
        savedData: this.savedData,
        initialDayPhase: 'opening',
      });

    this.warmRestaurantRoom();
    this.buildStreetBackground();
    this.buildFloatingClouds();
    this.buildTopHomeHud();
    this.buildTitleLogoLockup();
    this.buildMascotCharacter();
    this.buildBottomLeftDock();
    this.buildOpenShopButton();

    // Live interactive MyPad, Recipe Book & Settings overlays accessible directly from Home
    this.mypadOverlay = new MyPadOverlay(this, {
      onClose: () => {
        this.mypadOverlay?.hide();
      },
      onClaimDailyGoal: (goalId) => this.handleHomeMyPadAction({ type: 'CLAIM_DAILY_GOAL', goalId }),
      onClaimAchievement: (achId) =>
        this.handleHomeMyPadAction({ type: 'CLAIM_ACHIEVEMENT', achievementId: achId }),
      onMarkAppSeen: (app) => this.handleHomeMyPadSeen(app),
      onOpenRecipeBook: () => {
        this.mypadOverlay?.hide();
        this.recipeBookOverlay?.show(this.homeState);
      },
    });

    this.recipeBookOverlay = new RecipeBookOverlay(this, {
      onClose: () => {
        this.recipeBookOverlay?.hide();
      },
    });

    this.settingsOverlay = new SettingsOverlay(
      this,
      this.userSettings,
      {
        onBack: () => {
          this.settingsOverlay?.hide();
        },
        onSettingsChanged: (next) => {
          this.userSettings = next;
          this.persistHomeProgress();
        },
        onManualSave: () => this.persistHomeProgress(),
        onImportApplied: () => {
          this.scene.restart();
        },
        onResetProgress: () => {
          clearSavedProgress();
          this.scene.restart();
        },
      },
      '← Close',
    );

    this.input.keyboard?.on('keydown-ENTER', this.handleKeyboardStart, this);
    this.input.keyboard?.on('keydown-SPACE', this.handleKeyboardStart, this);
    this.input.keyboard?.on('keydown-M', this.handleKeyboardMyPad, this);
    this.input.keyboard?.on('keydown-R', this.handleKeyboardRecipeBook, this);
    this.input.keyboard?.on('keydown-ESC', this.handleKeyboardEscape, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown-ENTER', this.handleKeyboardStart, this);
      this.input.keyboard?.off('keydown-SPACE', this.handleKeyboardStart, this);
      this.input.keyboard?.off('keydown-M', this.handleKeyboardMyPad, this);
      this.input.keyboard?.off('keydown-R', this.handleKeyboardRecipeBook, this);
      this.input.keyboard?.off('keydown-ESC', this.handleKeyboardEscape, this);
      this.mypadOverlay?.destroy();
      this.recipeBookOverlay?.destroy();
      this.settingsOverlay?.destroy();
    });
  }

  private handleKeyboardStart(): void {
    if (
      this.mypadOverlay?.isVisible() ||
      this.recipeBookOverlay?.isVisible() ||
      this.settingsOverlay?.isVisible()
    ) {
      return;
    }
    this.startGame();
  }

  private handleKeyboardMyPad(): void {
    if (this.settingsOverlay?.isVisible()) {
      return;
    }
    if (this.recipeBookOverlay?.isVisible()) {
      this.recipeBookOverlay.hide();
    }
    if (this.mypadOverlay?.isVisible()) {
      this.mypadOverlay.hide();
    } else {
      uiSound.playTap();
      this.mypadOverlay?.show(this.homeState, 'home');
    }
  }

  private handleKeyboardRecipeBook(): void {
    if (this.settingsOverlay?.isVisible()) {
      return;
    }
    if (this.mypadOverlay?.isVisible()) {
      this.mypadOverlay.hide();
    }
    if (this.recipeBookOverlay?.isVisible()) {
      this.recipeBookOverlay.hide();
    } else {
      uiSound.playTap();
      this.recipeBookOverlay?.show(this.homeState);
    }
  }

  private handleKeyboardEscape(): void {
    if (this.recipeBookOverlay?.isVisible()) {
      this.recipeBookOverlay.hide();
      return;
    }
    if (this.settingsOverlay?.isVisible()) {
      this.settingsOverlay.hide();
      return;
    }
    if (this.mypadOverlay?.isVisible()) {
      this.mypadOverlay.handleBackOrClose();
    }
  }

  private handleHomeMyPadAction(
    action:
      | { readonly type: 'CLAIM_DAILY_GOAL'; readonly goalId: string }
      | { readonly type: 'CLAIM_ACHIEVEMENT'; readonly achievementId: string },
  ): void {
    const next = transitionRestaurantState(this.homeState, action);
    if (next === this.homeState) {
      return;
    }
    this.homeState = next;
    this.persistHomeProgress();
    this.mypadOverlay?.sync(this.homeState);
    this.syncHomeHudIndicators();
  }

  private handleHomeMyPadSeen(app: MyPadAppId): void {
    const next = transitionRestaurantState(this.homeState, {
      type: 'MARK_MYPAD_APP_SEEN',
      app,
    });
    if (next === this.homeState) {
      return;
    }
    this.homeState = next;
    this.persistHomeProgress();
    this.mypadOverlay?.sync(this.homeState);
    this.syncHomeHudIndicators();
  }

  private persistHomeProgress(): boolean {
    return saveGameProgress({
      dayNumber: this.homeState.dayNumber,
      money: this.homeState.money,
      customerHappiness: this.homeState.customerHappiness,
      totalOrdersCompleted: this.homeState.totalOrdersCompleted,
      customerRecords: this.homeState.customerRecords,
      unlocks: this.homeState.unlocks,
      settings: this.userSettings,
      pendingNextDay: false,
      shopProgress: this.homeState.shopProgress,
      mypadProgress: this.homeState.mypadProgress,
      gardenProgress: this.homeState.gardenProgress,
      neighbourhoodState: this.homeState.neighbourhoodState,
      activeShiftSnapshot: this.activeShiftSnapshot,
    });
  }

  private syncHomeHudIndicators(): void {
    this.balanceText?.setText(formatTaka(this.homeState.money));
    const badgeTotal = getMyPadNotificationCounts(
      this.homeState.mypadProgress,
      this.homeState.customerRecords,
    ).total;
    this.mypadBadgeGroup?.setVisible(badgeTotal > 0);
    if (badgeTotal > 0) {
      this.mypadBadgeText?.setText(String(badgeTotal));
    }
  }

  /** Fetches the room behind the Play button into the HTTP cache so it opens without a wait. */
  private warmRestaurantRoom(): void {
    const { dayNumber, clockMinutes, dayPhase } = this.homeState;
    const room = resolveSeasonalRoom(dayNumber, clockMinutes, dayPhase);
    for (const url of [
      room.candidates[0]!.publicUrl,
      COUNTER_WORKTOP_URL,
      COUNTER_FRONT_URL,
      ...Object.values(getCounterDecorUrls(room.season)),
    ]) {
      new Image().src = url;
    }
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

  private buildTopHomeHud(): void {
    // Top-Left: Framed shopkeeper avatar badge + Day badge
    const topY = 16;
    const h = 50;

    const avG = this.add.graphics().setDepth(30);
    avG.fillStyle(COLORS.PLUM_INK, 0.22);
    avG.fillRoundedRect(22, topY + 4, 52, h, 12);
    avG.fillStyle(0xfff7ea, 1);
    avG.fillRoundedRect(20, topY, 52, h, 12);
    avG.lineStyle(3, COLORS.PLUM_INK, 1);
    avG.strokeRoundedRect(20, topY, 52, h, 12);

    const avImg = this.add
      .image(46, topY + h / 2 + 2, ASSET_KEYS.TITLE_MASCOT_MAMA)
      .setDepth(31);
    const avScale = Math.min(40 / avImg.width, 42 / avImg.height);
    avImg.setScale(avScale);

    // Day pill beside avatar
    const dayG = this.add.graphics().setDepth(30);
    dayG.fillStyle(COLORS.PLUM_INK, 0.2);
    dayG.fillRoundedRect(84, topY + 4, 114, h, 12);
    dayG.fillStyle(0x733f3b, 0.96);
    dayG.fillRoundedRect(82, topY, 114, h, 12);
    dayG.lineStyle(3, COLORS.PLUM_INK, 1);
    dayG.strokeRoundedRect(82, topY, 114, h, 12);

    this.add
      .text(139, topY + h / 2, `DAY ${this.homeState.dayNumber}`, {
        fontFamily: FONTS.TITLE,
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#FFF9EE',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5)
      .setDepth(31);

    // Top-Right: Menu/Settings hamburger button + Taka Balance plaque
    const menuW = 54;
    const menuX = GAME_WIDTH - menuW - 20;
    const menuG = this.add.graphics().setDepth(30);
    menuG.fillStyle(COLORS.PLUM_INK, 0.22);
    menuG.fillRoundedRect(menuX + 2, topY + 4, menuW, h, 12);
    menuG.fillStyle(0x733f3b, 0.96);
    menuG.fillRoundedRect(menuX, topY, menuW, h, 12);
    menuG.lineStyle(3, COLORS.PLUM_INK, 1);
    menuG.strokeRoundedRect(menuX, topY, menuW, h, 12);
    // Clean 3 horizontal menu bars
    menuG.fillStyle(0xfff9ee, 1);
    for (let i = 0; i < 3; i += 1) {
      menuG.fillRoundedRect(menuX + 14, topY + 14 + i * 9, 26, 4.5, 2);
    }
    const menuHit = this.add
      .zone(menuX + menuW / 2, topY + h / 2, menuW, h)
      .setOrigin(0.5)
      .setDepth(35)
      .setInteractive({ useHandCursor: true });
    menuHit.on('pointerup', () => {
      uiSound.playTap();
      this.settingsOverlay?.show(this.userSettings);
    });

    // Taka Balance plaque
    const balW = 188;
    const balX = menuX - balW - 12;
    const balG = this.add.graphics().setDepth(30);
    balG.fillStyle(COLORS.PLUM_INK, 0.22);
    balG.fillRoundedRect(balX + 2, topY + 4, balW, h, 12);
    balG.fillStyle(0xfff9ee, 0.98);
    balG.fillRoundedRect(balX, topY, balW, h, 12);
    balG.lineStyle(3, COLORS.PLUM_INK, 1);
    balG.strokeRoundedRect(balX, topY, balW, h, 12);

    this.add
      .image(balX + 20, topY + h / 2 + 1, ASSET_KEYS.HUD_ICON_CASH)
      .setOrigin(0.5)
      .setScale(0.42)
      .setAngle(-6)
      .setDepth(32);

    this.balanceText = this.add
      .text(balX + 112, topY + h / 2, formatTaka(this.homeState.money), {
        fontFamily: FONTS.TITLE,
        fontSize: '21px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5)
      .setDepth(32);
  }

  private buildTitleLogoLockup(): void {
    const cx = GAME_WIDTH / 2;
    const cy = 208;

    const lockup = this.add.container(cx, cy).setDepth(20);

    // 1. Iconic circular hand-drawn fuchka plate emblem behind title typography
    const emblemShadow = this.add.graphics();
    emblemShadow.fillStyle(COLORS.PLUM_INK, 0.16);
    emblemShadow.fillCircle(0, 8, 146);

    const emblem = this.add
      .image(0, 0, ASSET_KEYS.TITLE_FUCHKA_EMBLEM)
      .setOrigin(0.5)
      .setScale(0.62);

    // 2. Razor-sharp 3x supersampled Canvas2D wordmark with playful GPGP-inspired -4.5° tilt
    const supersample = 3;
    const logicalW = 760;
    const logicalH = 220;
    this.ensureCrispTitleTexture(logicalW, logicalH, supersample);

    const wordmark = this.add
      .image(0, 6, TITLE_TEXT_TEXTURE_KEY)
      .setOrigin(0.5)
      .setScale(1 / supersample)
      .setAngle(-4.5);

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
    const mascotX = 338;
    const mascotY = 682;

    const shadow = this.add.graphics().setDepth(22);
    shadow.fillStyle(COLORS.PLUM_INK, 0.2);
    shadow.fillEllipse(mascotX, mascotY - 8, 142, 24);

    const mascot = this.add
      .image(mascotX, mascotY, ASSET_KEYS.TITLE_MASCOT_MAMA)
      .setOrigin(0.5, 1)
      .setScale(0.62)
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

  private buildBottomLeftDock(): void {
    const dockY = 636;

    // 1. MyPad Dock Button (opens live MyPadOverlay with notification badge!)
    this.createDockTile({
      x: 78,
      y: dockY,
      label: 'MyPad',
      iconType: 'mypad',
      onClick: () => {
        uiSound.playTap();
        this.mypadOverlay?.show(this.homeState, 'home');
      },
    });

    // 2. Settings Dock Button (opens live SettingsOverlay!)
    this.createDockTile({
      x: 186,
      y: dockY,
      label: 'Settings',
      iconType: 'settings',
      onClick: () => {
        uiSound.playTap();
        this.settingsOverlay?.show(this.userSettings);
      },
    });

    this.syncHomeHudIndicators();
  }

  private createDockTile(opts: {
    x: number;
    y: number;
    label: string;
    iconType: 'mypad' | 'settings';
    onClick: () => void;
  }): void {
    const { x, y, label, iconType, onClick } = opts;
    const iconG = this.add.graphics();
    // Rounded hand-drawn square tile behind icon
    iconG.fillStyle(COLORS.PLUM_INK, 0.22);
    iconG.fillRoundedRect(-37, -44, 74, 72, 16);
    iconG.fillStyle(iconType === 'mypad' ? 0xd9c7b6 : 0xe4ccb4, 1);
    iconG.fillRoundedRect(-38, -48, 76, 72, 16);
    iconG.fillStyle(iconType === 'mypad' ? 0xf6ece0 : 0xfff5e4, 1);
    iconG.fillRoundedRect(-38, -48, 76, 66, 16);
    iconG.lineStyle(3, COLORS.PLUM_INK, 1);
    iconG.strokeRoundedRect(-38, -48, 76, 72, 16);

    if (iconType === 'mypad') {
      // Mini illustrated MyPad tablet inside tile
      iconG.fillStyle(0xd9f0e4, 1);
      iconG.fillRoundedRect(-24, -36, 48, 42, 8);
      iconG.fillStyle(0xb85549, 1);
      iconG.fillRect(-22, -34, 44, 9);
      iconG.lineStyle(2.4, COLORS.PLUM_INK, 1);
      iconG.strokeRoundedRect(-24, -36, 48, 42, 8);
      iconG.fillStyle(0xf5c452, 1);
      iconG.fillCircle(-9, -12, 4.5);
      iconG.fillStyle(0x79b2c4, 1);
      iconG.fillCircle(9, -12, 4.5);
    } else {
      // Cozy hand-drawn gear emblem
      iconG.fillStyle(0xd9923b, 1);
      iconG.fillCircle(0, -14, 19);
      iconG.lineStyle(2.8, COLORS.PLUM_INK, 1);
      iconG.strokeCircle(0, -14, 19);
      iconG.fillStyle(0xfff5e4, 1);
      iconG.fillCircle(0, -14, 8);
      iconG.strokeCircle(0, -14, 8);
    }

    // Crisp bottom pill label (matching GPGP dock label style)
    const pillG = this.add.graphics();
    pillG.fillStyle(COLORS.PLUM_INK, 0.22);
    pillG.fillRoundedRect(-44, 24, 88, 28, 9);
    pillG.fillStyle(0xfff9ee, 1);
    pillG.fillRoundedRect(-44, 21, 88, 28, 9);
    pillG.lineStyle(2.6, COLORS.PLUM_INK, 1);
    pillG.strokeRoundedRect(-44, 21, 88, 28, 9);

    const lbl = this.add
      .text(0, 35, label, {
        fontFamily: FONTS.TITLE,
        fontSize: '14.5px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const children: Phaser.GameObjects.GameObject[] = [iconG, pillG, lbl];

    if (iconType === 'mypad') {
      const bG = this.add.graphics();
      bG.fillStyle(0xd9453c, 1);
      bG.fillCircle(0, 0, 12);
      bG.lineStyle(2.2, COLORS.PLUM_INK, 1);
      bG.strokeCircle(0, 0, 12);
      this.mypadBadgeText = this.add
        .text(0, 0, '', {
          fontFamily: FONTS.TITLE,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#FFFDF7',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      this.mypadBadgeGroup = this.add
        .container(34, -44, [bG, this.mypadBadgeText])
        .setVisible(false);
      children.push(this.mypadBadgeGroup);
    }

    const hit = this.add
      .zone(0, 0, 92, 102)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    const container = this.add
      .container(x, y, [...children, hit])
      .setDepth(30);

    hit.on('pointerover', () => container.setScale(1.05));
    hit.on('pointerout', () => container.setScale(1));
    hit.on('pointerup', () => {
      container.setScale(1);
      onClick();
    });
  }

  private buildOpenShopButton(): void {
    const bx = GAME_WIDTH - 186;
    const by = 638;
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

    // Clean context tag perched neatly above the bottom-right CTA (zero overlap!)
    const tagCopy = this.activeShiftSnapshot
      ? `Saved · ${this.homeState.timeLabel} · ${this.activeShiftSnapshot.activeOrder.customerName}`
      : `Good Fuchka Cafe · Day ${this.homeState.dayNumber}`;
    const tagTxt = this.add
      .text(0, 0, tagCopy, {
        fontFamily: FONTS.UI,
        fontSize: '13px',
        fontStyle: '700',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const maxTagTextW = 310;
    if (tagTxt.width > maxTagTextW) {
      tagTxt.setScale(maxTagTextW / tagTxt.width);
    }
    const tw = Math.max(210, Math.ceil(tagTxt.displayWidth) + 26);
    const th = 28;
    const tagBg = this.add.graphics();
    tagBg.fillStyle(COLORS.PLUM_INK, 0.18);
    tagBg.fillRoundedRect(-tw / 2 + 1, -th / 2 + 3, tw, th, 9);
    tagBg.fillStyle(0xfff7e2, 0.98);
    tagBg.fillRoundedRect(-tw / 2, -th / 2, tw, th, 9);
    tagBg.lineStyle(2.2, COLORS.PLUM_INK, 1);
    tagBg.strokeRoundedRect(-tw / 2, -th / 2, tw, th, 9);
    const tagX = Math.min(bx, GAME_WIDTH - 16 - tw / 2);
    this.add.container(tagX, by - 58, [tagBg, tagTxt]).setDepth(31);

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
      face: string;
      bevel: string;
      pressed: boolean;
    }[] = [
      {
        state: 'idle',
        face: '#9ACD48',
        bevel: '#74A22E',
        pressed: false,
      },
      {
        state: 'hover',
        face: '#A7D954',
        bevel: '#7CAE33',
        pressed: false,
      },
      {
        state: 'pressed',
        face: '#88BA3B',
        bevel: '#679227',
        pressed: true,
      },
      {
        state: 'disabled',
        face: '#9EB088',
        bevel: '#7E8F6A',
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

      // Clean matte 3D bottom lip bevel clipped inside rounded button silhouette
      ctx.save();
      this.traceRoundedRect(ctx, x, y, btnW, btnH, radius);
      ctx.clip();

      ctx.fillStyle = cfg.bevel;
      ctx.fillRect(x, y, btnW, btnH);

      ctx.fillStyle = cfg.face;
      this.traceRoundedRect(ctx, x, y, btnW, btnH - 9, radius);
      ctx.fill();
      ctx.restore();

      // Crisp warm plum-brown outer border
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

      const primaryLabel = this.activeShiftSnapshot
        ? 'Resume Shift'
        : `Play · Day ${this.homeState.dayNumber}`;

      ctx.strokeStyle = COLORS.PLUM_INK_HEX;
      ctx.lineWidth = 7;
      ctx.strokeText(primaryLabel, labelX, labelY + 1);

      ctx.fillStyle = '#FFFDF8';
      ctx.fillText(primaryLabel, labelX, labelY);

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
