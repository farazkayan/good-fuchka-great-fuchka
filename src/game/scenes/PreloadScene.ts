import Phaser from 'phaser';
import {
  IMAGE_ASSET_MANIFEST,
  LOADING_ASSET_KEYS,
} from '../assets/assetManifest';
import {
  COLORS,
  FONTS,
  GAME_HEIGHT,
  GAME_WIDTH,
  REGISTRY_KEYS,
  SCENE_FADE_DURATION_MS,
  SCENE_KEYS,
  TEXT_RESOLUTION,
} from '../constants';
import {
  advanceLoadingMessage,
  createLoadingSession,
  filterUnloadedAssets,
  finalizeLoadBatch,
  formatProgressPercent,
  getLoadingMessageText,
  recordAssetFailed,
  recordAssetLoaded,
  recordLoaderProgress,
  type LoadingSessionState,
} from '../state/loadingState';
import { configureLogicalCamera } from '../utils/camera';
import { dismissBootSplash, syncDomGameState } from '../utils/domState';
import { uiSound } from '../utils/audio';

const LOADING_TITLE_TEXTURE_KEY = 'loading_wordmark_crisp';
const BAR_WIDTH = 500;
const BAR_HEIGHT = 32;
const BAR_CENTER_X = GAME_WIDTH / 2 - 42;
const BAR_CENTER_Y = 656;
const LOADER_MAX_PARALLEL_DOWNLOADS = 6;
const MAX_AUTO_RETRIES = 2;

export class PreloadScene extends Phaser.Scene {
  private session: LoadingSessionState = createLoadingSession(0);
  private hasTransitioned = false;

  private barFill?: Phaser.GameObjects.Graphics;
  private barRunner?: Phaser.GameObjects.Image;
  private percentText?: Phaser.GameObjects.Text;
  private messageText?: Phaser.GameObjects.Text;
  private messageTimer?: Phaser.Time.TimerEvent;
  private retryTimer?: Phaser.Time.TimerEvent;
  private errorOverlay?: Phaser.GameObjects.Container;
  private errorDetailText?: Phaser.GameObjects.Text;
  private dropletTimers: Phaser.Time.TimerEvent[] = [];

  public constructor() {
    super({ key: SCENE_KEYS.PRELOAD });
  }

  public create(): void {
    this.hasTransitioned = false;
    this.dropletTimers = [];

    configureLogicalCamera(this);
    syncDomGameState({
      state: 'preload',
      scene: 'preload',
      loadProgress: 0,
      loadError: false,
    });

    this.buildPreparingScene();
    this.buildTitleBanner();
    this.buildProgressBarHud();
    this.buildErrorOverlay();

    // Dismiss the lightweight HTML pre-boot splash once our illustrated canvas is mounted
    dismissBootSplash();

    this.startMessageRotation();
    this.startAssetLoadPass(1);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cleanupSceneResources();
    });
  }

  private buildPreparingScene(): void {
    // 1. Illustrated sunlit morning prep counter background (with warm fallback if art unavailable)
    if (this.textures.exists(LOADING_ASSET_KEYS.LOADING_PREP_BG)) {
      this.add
        .image(0, 0, LOADING_ASSET_KEYS.LOADING_PREP_BG)
        .setOrigin(0, 0)
        .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
        .setDepth(1);
    } else {
      const fallback = this.add.graphics().setDepth(1);
      fallback.fillStyle(0xf7ebd4, 1);
      fallback.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      fallback.fillStyle(0xd99f5c, 1);
      fallback.fillRect(0, 560, GAME_WIDTH, 160);
    }

    // 2. Soft morning glow beneath the two framing brass pendant lamps
    const lampSpots: readonly [number, number, number][] = [
      [96, 224, 0],
      [1184, 224, 650],
    ];
    for (const [lx, ly, delay] of lampSpots) {
      const glow = this.add.graphics().setDepth(3);
      glow.fillStyle(COLORS.LANTERN_GLOW, 0.16);
      glow.fillCircle(lx, ly, 58);
      glow.fillStyle(COLORS.LANTERN_GLOW, 0.12);
      glow.fillCircle(lx, ly, 30);

      this.tweens.add({
        targets: glow,
        alpha: 0.48,
        duration: 2100,
        delay,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // 3. Layered hero fuchka plate resting naturally on the centered woven placemat
    const plateX = GAME_WIDTH / 2 - 10;
    const plateY = 472;

    const plateShadow = this.add.graphics().setDepth(10);
    plateShadow.fillStyle(COLORS.PLUM_INK, 0.2);
    plateShadow.fillEllipse(plateX, plateY + 62, 260, 44);

    if (this.textures.exists(LOADING_ASSET_KEYS.LOADING_FUCHKA_PLATE)) {
      const plate = this.add
        .image(plateX, plateY, LOADING_ASSET_KEYS.LOADING_FUCHKA_PLATE)
        .setOrigin(0.5)
        .setScale(0.74)
        .setDepth(12);

      this.tweens.add({
        targets: plate,
        scaleX: 0.748,
        scaleY: 0.748,
        duration: 2400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // 4. Subtle rising warm steam wisps from the fresh fuchka & tamarind bowl
    this.buildGentleSteamWisps(plateX, plateY - 26);

    // 5. Animated brass ladle gently tilting to pour amber tamarind pani droplets into the bowl
    if (this.textures.exists(LOADING_ASSET_KEYS.LOADING_TOK_LADLE)) {
      const ladleX = plateX + 102;
      const ladleY = plateY - 94;

      const ladle = this.add
        .image(ladleX, ladleY, LOADING_ASSET_KEYS.LOADING_TOK_LADLE)
        .setOrigin(0.24, 0.65)
        .setScale(0.68)
        .setAngle(4)
        .setDepth(16);

      this.tweens.add({
        targets: ladle,
        angle: -16,
        y: ladleY + 8,
        duration: 1250,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });

      // Rhythmic amber tamarind pani droplet falling softly into the center katori bowl
      const dropTimer = this.time.addEvent({
        delay: 1250,
        loop: true,
        callback: () => {
          this.spawnTamarindDroplet(plateX + 18, plateY - 62, plateY - 12);
        },
      });
      this.dropletTimers.push(dropTimer);
      this.spawnTamarindDroplet(plateX + 18, plateY - 62, plateY - 12);
    }
  }

  private buildGentleSteamWisps(originX: number, originY: number): void {
    const offsets = [-34, 4, 38];

    for (let i = 0; i < offsets.length; i += 1) {
      const dx = offsets[i] ?? 0;
      const wisp = this.add.graphics().setDepth(14);
      wisp.lineStyle(3, 0xfffaf0, 0.55);
      wisp.beginPath();
      wisp.moveTo(0, 14);
      wisp.lineTo(-5, 4);
      wisp.lineTo(5, -6);
      wisp.lineTo(-3, -16);
      wisp.strokePath();
      wisp.setPosition(originX + dx, originY);
      wisp.setAlpha(0);

      this.tweens.add({
        targets: wisp,
        y: originY - 46,
        alpha: { from: 0, to: 0.62 },
        duration: 1300,
        delay: i * 420,
        repeat: -1,
        yoyo: true,
        ease: 'Sine.easeInOut',
      });
    }
  }

  private spawnTamarindDroplet(x: number, startY: number, bowlSurfaceY: number): void {
    if (!this.scene.isActive(SCENE_KEYS.PRELOAD)) {
      return;
    }

    const drop = this.add.graphics().setDepth(15);
    drop.fillStyle(0xc96c23, 1);
    drop.fillCircle(0, 0, 5.5);
    drop.fillTriangle(-4.5, -1, 4.5, -1, 0, -10);
    drop.lineStyle(2, COLORS.PLUM_INK, 0.95);
    drop.strokeCircle(0, 0, 5.5);
    drop.setPosition(x, startY);
    drop.setAlpha(0);

    this.tweens.add({
      targets: drop,
      y: bowlSurfaceY,
      alpha: 1,
      duration: 520,
      ease: 'Quad.easeIn',
      onComplete: () => {
        drop.destroy();
        this.spawnBowlRipple(x, bowlSurfaceY);
      },
    });
  }

  private spawnBowlRipple(x: number, y: number): void {
    if (!this.scene.isActive(SCENE_KEYS.PRELOAD)) {
      return;
    }

    const ripple = this.add.graphics().setDepth(13);
    ripple.lineStyle(2.2, 0xffe4a8, 0.8);
    ripple.strokeEllipse(0, 0, 20, 10);
    ripple.setPosition(x, y);
    ripple.setScale(0.45);

    this.tweens.add({
      targets: ripple,
      scaleX: 1.85,
      scaleY: 1.55,
      alpha: 0,
      duration: 460,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        ripple.destroy();
      },
    });
  }

  private buildTitleBanner(): void {
    const cx = GAME_WIDTH / 2 - 80;
    const supersample = 3;
    const logicalW = 620;
    const logicalH = 152;
    this.ensureCrispLoadingTitleTexture(logicalW, logicalH, supersample);

    this.add
      .image(cx, 128, LOADING_TITLE_TEXTURE_KEY)
      .setOrigin(0.5)
      .setScale(1 / supersample)
      .setDepth(20);

    // Warm cream ribbon badge underneath the title
    const ribbonW = 248;
    const ribbonH = 34;
    const ribbonY = 206;
    const ribbon = this.add.graphics().setDepth(20);
    ribbon.fillStyle(COLORS.PLUM_INK, 0.16);
    ribbon.fillRoundedRect(cx - ribbonW / 2 + 2, ribbonY - ribbonH / 2 + 4, ribbonW, ribbonH, 12);
    ribbon.fillStyle(0xfff8eb, 0.96);
    ribbon.fillRoundedRect(cx - ribbonW / 2, ribbonY - ribbonH / 2, ribbonW, ribbonH, 12);
    ribbon.lineStyle(3, COLORS.PLUM_INK, 1);
    ribbon.strokeRoundedRect(cx - ribbonW / 2, ribbonY - ribbonH / 2, ribbonW, ribbonH, 12);

    this.add
      .text(cx, ribbonY, 'PREPARING THE RESTAURANT', {
        fontFamily: FONTS.TITLE,
        fontSize: '14px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5)
      .setDepth(21);
  }

  private ensureCrispLoadingTitleTexture(
    logicalW: number,
    logicalH: number,
    scale: number,
  ): void {
    if (this.textures.exists(LOADING_TITLE_TEXTURE_KEY)) {
      this.textures.remove(LOADING_TITLE_TEXTURE_KEY);
    }

    const canvasTex = this.textures.createCanvas(
      LOADING_TITLE_TEXTURE_KEY,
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
        y: 48,
        fontSize: 44,
        outerStroke: 16,
        innerStroke: 0,
        stops: [
          [0, '#FFD291'],
          [0.52, '#F69A76'],
          [1, '#E2686A'],
        ] as readonly (readonly [number, string])[],
      },
      {
        text: 'GREAT FUCHKA',
        y: 102,
        fontSize: 56,
        outerStroke: 18,
        innerStroke: 4.5,
        stops: [
          [0, '#FF854A'],
          [0.55, '#E94B43'],
          [1, '#CA2E45'],
        ] as readonly (readonly [number, string])[],
      },
    ] as const;

    ctx.save();
    ctx.strokeStyle = 'rgba(77, 36, 39, 0.28)';
    for (const line of lines) {
      ctx.font = `700 ${line.fontSize}px ${FONTS.TITLE}`;
      ctx.lineWidth = line.outerStroke;
      ctx.strokeText(line.text, cx, line.y + 4);
    }
    ctx.restore();

    ctx.strokeStyle = COLORS.PLUM_INK_HEX;
    for (const line of lines) {
      ctx.font = `700 ${line.fontSize}px ${FONTS.TITLE}`;
      ctx.lineWidth = line.outerStroke;
      ctx.strokeText(line.text, cx, line.y);
    }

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

  private buildProgressBarHud(): void {
    const left = BAR_CENTER_X - BAR_WIDTH / 2;
    const top = BAR_CENTER_Y - BAR_HEIGHT / 2;

    // Rotating cozy status message above the hand-drawn progress bar
    this.messageText = this.add
      .text(GAME_WIDTH / 2, BAR_CENTER_Y - 40, getLoadingMessageText(this.session), {
        fontFamily: FONTS.TITLE,
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#FFF9EE',
        stroke: COLORS.PLUM_INK_HEX,
        strokeThickness: 5,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5)
      .setDepth(32);

    // Hand-drawn matte parchment progress bar track
    const track = this.add.graphics().setDepth(30);
    track.fillStyle(COLORS.PLUM_INK, 0.24);
    track.fillRoundedRect(left, top + 5, BAR_WIDTH, BAR_HEIGHT, 16);
    track.fillStyle(0xf0dfc7, 1);
    track.fillRoundedRect(left, top, BAR_WIDTH, BAR_HEIGHT, 16);
    track.fillStyle(0xfff9ee, 1);
    track.fillRoundedRect(left + 2, top + 2, BAR_WIDTH - 4, BAR_HEIGHT - 8, 14);

    // Dynamic real-progress matte pistachio fill
    this.barFill = this.add.graphics().setDepth(31);

    // Crisp outer plum-brown contour drawn above fill so edges always stay razor-clean
    const border = this.add.graphics().setDepth(32);
    border.lineStyle(3.5, COLORS.PLUM_INK, 1);
    border.strokeRoundedRect(left, top, BAR_WIDTH, BAR_HEIGHT, 16);

    // Cute hand-drawn golden fuchka icon gliding at the real leading edge of progress
    if (this.textures.exists(LOADING_ASSET_KEYS.LOADING_FUCHKA_ICON)) {
      this.barRunner = this.add
        .image(left + 14, BAR_CENTER_Y - 2, LOADING_ASSET_KEYS.LOADING_FUCHKA_ICON)
        .setOrigin(0.5)
        .setScale(0.46)
        .setDepth(34);

      this.tweens.add({
        targets: this.barRunner,
        angle: { from: -7, to: 7 },
        duration: 650,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Crisp percentage badge immediately to the right of the progress bar
    const badgeX = left + BAR_WIDTH + 16;
    const badgeW = 86;
    const badgeH = 38;
    const badgeTop = BAR_CENTER_Y - badgeH / 2;

    const badge = this.add.graphics().setDepth(31);
    badge.fillStyle(COLORS.PLUM_INK, 0.24);
    badge.fillRoundedRect(badgeX, badgeTop + 4, badgeW, badgeH, 12);
    badge.fillStyle(0x733f3b, 1);
    badge.fillRoundedRect(badgeX, badgeTop, badgeW, badgeH, 12);
    badge.lineStyle(3.2, COLORS.PLUM_INK, 1);
    badge.strokeRoundedRect(badgeX, badgeTop, badgeW, badgeH, 12);

    this.percentText = this.add
      .text(badgeX + badgeW / 2, BAR_CENTER_Y, '0%', {
        fontFamily: FONTS.TITLE,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#FFF9EE',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5)
      .setDepth(33);
  }

  private buildErrorOverlay(): void {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2 + 12;
    const cardW = 540;
    const cardH = 250;

    const overlay = this.add.container(cx, cy).setDepth(60).setVisible(false);

    // Subtle warm dim backdrop
    const dim = this.add.graphics();
    dim.fillStyle(COLORS.PLUM_INK, 0.42);
    dim.fillRect(-cx, -cy, GAME_WIDTH, GAME_HEIGHT);

    // Hand-drawn parchment card
    const card = this.add.graphics();
    card.fillStyle(COLORS.PLUM_INK, 0.28);
    card.fillRoundedRect(-cardW / 2 + 4, -cardH / 2 + 8, cardW, cardH, 24);
    card.fillStyle(0xf0dec6, 1);
    card.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 24);
    card.fillStyle(0xfff9ee, 1);
    card.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH - 8, 24);
    card.lineStyle(3.8, COLORS.PLUM_INK, 1);
    card.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 24);

    const heading = this.add
      .text(0, -74, 'Kitchen Supplies Delayed', {
        fontFamily: FONTS.TITLE,
        fontSize: '28px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.errorDetailText = this.add
      .text(0, -18, 'Some essential restaurant assets could not be loaded.\nPlease check your connection and try again.', {
        fontFamily: FONTS.UI,
        fontSize: '17px',
        fontStyle: '600',
        color: '#6D473D',
        align: 'center',
        wordWrap: { width: cardW - 64 },
        lineSpacing: 6,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    // Matte hand-drawn Retry button (consistent with the game's matte green button language)
    const btnW = 216;
    const btnH = 58;
    const btnY = 66;
    const retryBtn = this.add.container(0, btnY);
    const retryBg = this.add.graphics();
    const retryLabel = this.add
      .text(0, -2, 'Retry Loading', {
        fontFamily: FONTS.TITLE,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#FFFDF8',
        stroke: COLORS.PLUM_INK_HEX,
        strokeThickness: 5,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const drawRetry = (state: 'idle' | 'hover' | 'pressed'): void => {
      const face = state === 'pressed' ? 0x88ba3b : state === 'hover' ? 0xa7d954 : 0x9acd48;
      const bevel = state === 'pressed' ? 0x679227 : 0x74a22e;
      const py = state === 'pressed' ? 2.5 : 0;

      retryBg.clear();
      if (state !== 'pressed') {
        retryBg.fillStyle(COLORS.PLUM_INK, 0.24);
        retryBg.fillRoundedRect(-btnW / 2, -btnH / 2 + 5, btnW, btnH, 16);
      }
      retryBg.fillStyle(bevel, 1);
      retryBg.fillRoundedRect(-btnW / 2, -btnH / 2 + py, btnW, btnH, 16);
      retryBg.fillStyle(face, 1);
      retryBg.fillRoundedRect(-btnW / 2, -btnH / 2 + py, btnW, btnH - 7, 16);
      retryBg.lineStyle(3.5, COLORS.PLUM_INK, 1);
      retryBg.strokeRoundedRect(-btnW / 2, -btnH / 2 + py, btnW, btnH, 16);
      retryLabel.setY(-2 + py);
    };
    drawRetry('idle');

    const hitZone = this.add
      .zone(0, 0, btnW, btnH)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    let isDown = false;
    hitZone.on('pointerover', () => drawRetry('hover'));
    hitZone.on('pointerout', () => {
      isDown = false;
      drawRetry('idle');
    });
    hitZone.on('pointerdown', () => {
      isDown = true;
      drawRetry('pressed');
    });
    hitZone.on('pointerup', () => {
      if (!isDown) return;
      isDown = false;
      drawRetry('idle');
      uiSound.playTap();
      this.handleRetryLoad();
    });

    retryBtn.add([retryBg, retryLabel, hitZone]);
    overlay.add([dim, card, heading, this.errorDetailText, retryBtn]);
    this.errorOverlay = overlay;
  }

  private startMessageRotation(): void {
    this.messageTimer?.remove(false);
    this.messageTimer = this.time.addEvent({
      delay: 1650,
      loop: true,
      callback: () => {
        if (this.session.phase !== 'loading') {
          return;
        }
        this.session = advanceLoadingMessage(this.session);
        this.syncLoadingUi();
      },
    });
  }

  private startAssetLoadPass(attempt: number, autoRetriesRemaining = MAX_AUTO_RETRIES): void {
    this.retryTimer?.remove(false);
    this.retryTimer = undefined;
    this.errorOverlay?.setVisible(false);

    // Filter out textures already in Phaser's cache so refreshes/retries never duplicate downloads
    const missingAssets = filterUnloadedAssets(
      IMAGE_ASSET_MANIFEST,
      (key) => this.textures.exists(key),
    );
    const totalManifestCount = Math.max(1, IMAGE_ASSET_MANIFEST.length);
    const alreadyLoadedCount = totalManifestCount - missingAssets.length;

    this.session = createLoadingSession(missingAssets.length, attempt);
    if (alreadyLoadedCount > 0 && missingAssets.length > 0) {
      this.session = recordLoaderProgress(
        this.session,
        alreadyLoadedCount / totalManifestCount,
      );
    }
    this.syncLoadingUi();

    if (missingAssets.length === 0) {
      this.onAllAssetsReady();
      return;
    }

    // Throttle concurrent XHR downloads so 100+ sprites never saturate proxy/browser pools
    this.load.maxParallelDownloads = LOADER_MAX_PARALLEL_DOWNLOADS;
    this.load.removeAllListeners();

    this.load.on('progress', (value: number) => {
      const combinedProgress =
        (alreadyLoadedCount + value * missingAssets.length) / totalManifestCount;
      this.session = recordLoaderProgress(this.session, combinedProgress);
      this.syncLoadingUi();
    });

    this.load.on('filecomplete', (key: string) => {
      this.session = recordAssetLoaded(this.session, key);
    });

    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      const record = {
        key: file.key,
        path: String(file.url),
        fileType: file.type,
      };
      if (autoRetriesRemaining > 0) {
        console.warn(
          `[PreloadScene] Transient load hiccup for "${record.key}" (${record.fileType}) [attempt ${attempt}], will retry automatically.`,
        );
      } else {
        console.error(
          `[PreloadScene] Failed to load essential asset "${record.key}" (${record.fileType}) from ${record.path} [attempt ${attempt}]`,
        );
      }
      this.session = recordAssetFailed(this.session, record);
    });

    this.load.once('complete', () => {
      const resolved = finalizeLoadBatch(this.session);

      if (resolved.phase === 'error' && autoRetriesRemaining > 0) {
        const retryDelayMs = attempt === 1 ? 350 : 700;
        this.retryTimer = this.time.delayedCall(retryDelayMs, () => {
          if (!this.scene.isActive(SCENE_KEYS.PRELOAD)) {
            return;
          }
          this.startAssetLoadPass(attempt + 1, autoRetriesRemaining - 1);
        });
        return;
      }

      this.session = resolved;
      this.syncLoadingUi();

      if (this.session.phase === 'error') {
        this.showLoadErrorState();
        return;
      }

      this.onAllAssetsReady();
    });

    for (const asset of missingAssets) {
      const url = attempt > 1 ? `${asset.path}?retry=${attempt}` : asset.path;
      this.load.image(asset.key, url);
    }

    this.load.start();
  }

  private handleRetryLoad(): void {
    if (this.session.phase !== 'error') {
      return;
    }
    this.startAssetLoadPass(this.session.attempt + 1, 1);
  }

  private showLoadErrorState(): void {
    const failedCount = this.session.failedAssets.length;
    const failedKeys = this.session.failedAssets
      .slice(0, 3)
      .map((item) => item.key)
      .join(', ');

    console.error(
      `[PreloadScene] Blocking scene transition: ${failedCount} essential asset(s) failed (${failedKeys}).`,
    );

    if (this.errorDetailText) {
      const noun = failedCount === 1 ? 'essential asset' : 'essential assets';
      this.errorDetailText.setText(
        `${failedCount} ${noun} could not be loaded.\nCheck your connection and press Retry to try again.`,
      );
    }

    syncDomGameState({ loadError: true });
    this.errorOverlay?.setVisible(true);
  }

  private onAllAssetsReady(): void {
    syncDomGameState({ loadProgress: 1, loadError: false });

    const proceed = (): void => {
      if (this.hasTransitioned || !this.scene.isActive(SCENE_KEYS.PRELOAD)) {
        return;
      }
      this.hasTransitioned = true;
      const autostart = Boolean(this.registry.get(REGISTRY_KEYS.AUTOSTART));
      const targetScene = autostart ? SCENE_KEYS.RESTAURANT : SCENE_KEYS.MAIN_MENU;

      this.cameras.main.fadeOut(SCENE_FADE_DURATION_MS, 214, 250, 243);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.start(targetScene);
      });
    };

    // Wait briefly for web fonts (including Fredoka) without ever stalling offline
    const fontWait =
      typeof document !== 'undefined' && document.fonts
        ? Promise.race([
            Promise.all([
              document.fonts.load('700 64px "Fredoka"'),
              document.fonts.load('700 64px "Baloo Da 2"', '৳'),
              document.fonts.ready,
            ]).then(() => undefined),
            new Promise<void>((resolve) => {
              window.setTimeout(resolve, 500);
            }),
          ])
        : Promise.resolve();

    void fontWait.then(() => {
      this.time.delayedCall(120, proceed);
    });
  }

  private syncLoadingUi(): void {
    const progress = this.session.progress;
    const left = BAR_CENTER_X - BAR_WIDTH / 2;
    const top = BAR_CENTER_Y - BAR_HEIGHT / 2;
    const innerPad = 4;
    const innerMaxW = BAR_WIDTH - innerPad * 2;
    const innerH = BAR_HEIGHT - innerPad * 2;
    const fillW = Math.round(innerMaxW * progress);

    if (this.barFill) {
      this.barFill.clear();
      if (fillW > 0) {
        const radius = Math.min(11, fillW / 2);
        // Clean matte pistachio bevel + face (zero glossy reflections)
        this.barFill.fillStyle(0x74a22e, 1);
        this.barFill.fillRoundedRect(
          left + innerPad,
          top + innerPad,
          fillW,
          innerH,
          radius,
        );
        this.barFill.fillStyle(0x9acd48, 1);
        this.barFill.fillRoundedRect(
          left + innerPad,
          top + innerPad,
          fillW,
          Math.max(4, innerH - 5),
          radius,
        );
      }
    }

    if (this.barRunner) {
      const runnerX = Phaser.Math.Clamp(
        left + innerPad + fillW,
        left + 14,
        left + BAR_WIDTH - 14,
      );
      this.barRunner.setX(runnerX);
    }

    this.percentText?.setText(formatProgressPercent(progress));
    this.messageText?.setText(getLoadingMessageText(this.session));

    syncDomGameState({
      loadProgress: progress,
      loadError: this.session.phase === 'error',
    });
  }

  private cleanupSceneResources(): void {
    this.load.removeAllListeners();
    this.messageTimer?.remove(false);
    this.messageTimer = undefined;
    this.retryTimer?.remove(false);
    this.retryTimer = undefined;

    for (const timer of this.dropletTimers) {
      timer.remove(false);
    }
    this.dropletTimers = [];
  }
}
