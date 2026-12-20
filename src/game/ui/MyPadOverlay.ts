import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import {
  COLORS,
  FONTS,
  GAME_HEIGHT,
  GAME_WIDTH,
  TEXT_RESOLUTION,
} from '../constants';
import {
  ensureNeutralPortraitPlaceholder,
  getCharacterPortraitAssetManager,
} from '../customers/art/CharacterPortraitAssetManager';
import { getSeasonForDay } from '../day/seasonCalendar';
import { getPersonalityProfile } from '../customers/customerPersonalities';
import {
  CANONICAL_CUSTOMERS,
  isCanonicalCustomerId,
  resolveCustomerOrNull,
} from '../customers/customerRegistry';
import type { CustomerDefinition } from '../customers/customerTypes';
import { formatTaka } from '../day/economy';
import {
  ACHIEVEMENT_CATALOG,
  ACHIEVEMENT_CATEGORIES,
  readAchievementMetric,
} from '../mypad/achievements';
import { getMyPadNotificationCounts } from '../mypad/mypadManager';
import type {
  AchievementCategoryId,
  MyPadAppId,
} from '../mypad/mypadTypes';
import { calculateReviewSummary } from '../mypad/reviews';
import {
  FUCHKA_RECIPE_CATALOG,
  getRecipesByDish,
  getUnlockedRecipes,
  isRecipeUnlocked,
} from '../prep/recipeCatalog';
import type { DishType } from '../prep/recipes';
import { INGREDIENT_CATALOG_BY_ID } from '../shop/ingredientCatalog';
import { isDoiFuchkaUnlocked } from '../shop/shopManager';
import type { RestaurantState } from '../types';
import { uiSound } from '../utils/audio';
import {
  applyScreenPinnedScrollFactor,
  createScreenPinnedContainer,
} from '../utils/screenOverlay';

export interface MyPadOverlayCallbacks {
  readonly onClose: () => void;
  readonly onClaimDailyGoal: (goalId: string) => void;
  readonly onClaimAchievement: (achievementId: string) => void;
  readonly onMarkAppSeen: (app: MyPadAppId) => void;
  readonly onOpenRecipeBook?: () => void;
}

type MyPadViewId = 'home' | MyPadAppId;

const TABLET_W = 886;
const TABLET_H = 560;
const TABLET_X = (GAME_WIDTH - TABLET_W) / 2;
const TABLET_Y = (GAME_HEIGHT - TABLET_H) / 2;

const SCREEN_X = TABLET_X + 24;
const SCREEN_Y = TABLET_Y + 22;
const SCREEN_W = 758;
const SCREEN_H = 516;
const STATUS_H = 44;

const HOME_BTN_X = TABLET_X + TABLET_W - 52;
const HOME_BTN_Y = GAME_HEIGHT / 2;

const INCOME_GREEN = '#4A8443';
const MUTED_INK = '#6E5256';

/**
 * Illustrated in-game MyPad tablet inspired by Good Pizza, Great Pizza,
 * tailored to Good Fuchka, Great Fuchka's warm Bengali storybook aesthetic.
 * Hosts 4 real data-driven apps: Daily Goals, Achievements, Reviews, and Neighbourhood.
 */
export class MyPadOverlay {
  private readonly scene: Phaser.Scene;
  private readonly callbacks: MyPadOverlayCallbacks;
  private readonly root: Phaser.GameObjects.Container;
  private readonly screenContent: Phaser.GameObjects.Container;
  private readonly statusLeftText: Phaser.GameObjects.Text;
  private readonly statusTitleText: Phaser.GameObjects.Text;
  private readonly backPill: Phaser.GameObjects.Container;

  private isOpen = false;
  private activeView: MyPadViewId = 'home';
  private achievementCategory: AchievementCategoryId = 'journey';
  private dailyGoalsPage = 0;
  private achievementsPage = 0;
  private reviewsPage = 0;
  private neighbourhoodPage = 0;
  private recipesPage = 0;
  private recipesDishTab: DishType = 'classic_fuchka';
  private currentState: RestaurantState | null = null;

  public constructor(scene: Phaser.Scene, callbacks: MyPadOverlayCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;

    this.root = createScreenPinnedContainer(scene, 175, false);

    // Dimmed interactive veil behind the tablet
    const veil = scene.add
      .rectangle(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH,
        GAME_HEIGHT,
        0x1d1022,
        0.54,
      )
      .setInteractive();

    // =========================================================================
    // ILLUSTRATED LANDSCAPE TABLET CHASSIS (Warm Almond-Sand + Plum-Ink)
    // =========================================================================
    const chassis = scene.add.graphics();
    // Cast shadow
    chassis.fillStyle(0x130818, 0.45);
    chassis.fillRoundedRect(TABLET_X + 6, TABLET_Y + 10, TABLET_W, TABLET_H, 28);
    // Outer bezel body
    chassis.fillStyle(0xc8b5a4, 1);
    chassis.fillRoundedRect(TABLET_X, TABLET_Y, TABLET_W, TABLET_H, 28);
    chassis.fillStyle(0xe5d6c7, 1);
    chassis.fillRoundedRect(TABLET_X, TABLET_Y, TABLET_W, TABLET_H - 8, 28);
    chassis.lineStyle(4, COLORS.PLUM_INK, 1);
    chassis.strokeRoundedRect(TABLET_X, TABLET_Y, TABLET_W, TABLET_H, 28);

    // Inner screen recess
    chassis.fillStyle(0xfff7ee, 1);
    chassis.fillRoundedRect(SCREEN_X, SCREEN_Y, SCREEN_W, SCREEN_H, 14);
    // Top warm terracotta-rose status bar inside screen
    chassis.fillStyle(0xb85549, 1);
    chassis.fillRoundedRect(SCREEN_X, SCREEN_Y, SCREEN_W, STATUS_H, {
      tl: 14,
      tr: 14,
      bl: 0,
      br: 0,
    });
    chassis.lineStyle(2.6, COLORS.PLUM_INK, 1);
    chassis.lineBetween(
      SCREEN_X,
      SCREEN_Y + STATUS_H,
      SCREEN_X + SCREEN_W,
      SCREEN_Y + STATUS_H,
    );
    chassis.lineStyle(3, COLORS.PLUM_INK, 1);
    chassis.strokeRoundedRect(SCREEN_X, SCREEN_Y, SCREEN_W, SCREEN_H, 14);

    // Subtle decorative Wi-Fi & Battery icons in top-right of status bar
    this.drawStatusBarIcons(chassis);

    // Right bezel tactile circular Home button
    const homeBtnG = scene.add.graphics();
    const drawHomeBtn = (pressed: boolean): void => {
      const py = pressed ? 1.5 : 0;
      homeBtnG.clear();
      homeBtnG.fillStyle(0xa89280, 1);
      homeBtnG.fillCircle(0, 2, 32);
      homeBtnG.fillStyle(pressed ? 0xd9c8b8 : 0xf0e4d8, 1);
      homeBtnG.fillCircle(0, py, 30);
      homeBtnG.lineStyle(3, COLORS.PLUM_INK, 1);
      homeBtnG.strokeCircle(0, py, 30);
      homeBtnG.lineStyle(2.2, COLORS.PLUM_INK, 0.75);
      homeBtnG.strokeCircle(0, py, 19);
    };
    drawHomeBtn(false);
    const homeHit = scene.add
      .zone(0, 0, 68, 68)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    const homeBtn = scene.add.container(HOME_BTN_X, HOME_BTN_Y, [homeBtnG, homeHit]);
    homeHit.on('pointerdown', () => drawHomeBtn(true));
    homeHit.on('pointerout', () => drawHomeBtn(false));
    homeHit.on('pointerup', () => {
      drawHomeBtn(false);
      uiSound.playTap();
      if (this.activeView !== 'home') {
        this.activeView = 'home';
        if (this.currentState) this.render(this.currentState);
      } else {
        this.callbacks.onClose();
      }
    });

    // Status bar text
    this.statusLeftText = scene.add
      .text(SCREEN_X + 18, SCREEN_Y + STATUS_H / 2, '12:00 PM · Day 1', {
        fontFamily: FONTS.TITLE,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#FFF9F0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    this.statusTitleText = scene.add
      .text(SCREEN_X + SCREEN_W / 2, SCREEN_Y + STATUS_H / 2, 'MYPAD', {
        fontFamily: FONTS.TITLE,
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#FFFDF7',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    // Back-to-Launcher pill (shown when inside an app)
    const backBg = scene.add.graphics();
    backBg.fillStyle(0x8e3a32, 1);
    backBg.fillRoundedRect(-46, -14, 92, 28, 8);
    backBg.lineStyle(1.8, 0xfff5e8, 0.85);
    backBg.strokeRoundedRect(-46, -14, 92, 28, 8);
    const backTxt = scene.add
      .text(0, 0, '‹ Apps', {
        fontFamily: FONTS.TITLE,
        fontSize: '13.5px',
        fontStyle: 'bold',
        color: '#FFFDF7',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const backHit = scene.add
      .zone(0, 0, 96, 32)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    backHit.on('pointerup', () => {
      uiSound.playTap();
      this.activeView = 'home';
      if (this.currentState) this.render(this.currentState);
    });
    this.backPill = scene.add
      .container(SCREEN_X + 62, SCREEN_Y + STATUS_H / 2, [backBg, backTxt, backHit])
      .setVisible(false);

    // Status bar Close button (✕)
    const closeBg = scene.add.graphics();
    closeBg.fillStyle(0x8e3a32, 1);
    closeBg.fillRoundedRect(-15, -14, 30, 28, 7);
    closeBg.lineStyle(1.8, 0xfff5e8, 0.85);
    closeBg.strokeRoundedRect(-15, -14, 30, 28, 7);
    const closeTxt = scene.add
      .text(0, -1, '✕', {
        fontFamily: FONTS.TITLE,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#FFFDF7',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const closeHit = scene.add
      .zone(0, 0, 36, 34)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    closeHit.on('pointerup', () => {
      uiSound.playTap();
      this.callbacks.onClose();
    });
    const closeBtn = scene.add.container(
      SCREEN_X + SCREEN_W - 26,
      SCREEN_Y + STATUS_H / 2,
      [closeBg, closeTxt, closeHit],
    );

    this.screenContent = scene.add.container(0, 0);

    this.root.add([
      veil,
      chassis,
      homeBtn,
      this.statusLeftText,
      this.statusTitleText,
      this.backPill,
      closeBtn,
      this.screenContent,
    ]);
    applyScreenPinnedScrollFactor(this.root);
  }

  public show(state: RestaurantState, initialView: MyPadViewId = 'home'): void {
    this.isOpen = true;
    this.currentState = state;
    this.activeView = initialView;
    this.dailyGoalsPage = 0;
    this.achievementsPage = 0;
    this.reviewsPage = 0;
    this.neighbourhoodPage = 0;
    this.recipesPage = 0;
    this.render(state);
    this.root.setVisible(true);
  }

  public sync(state: RestaurantState): void {
    this.currentState = state;
    if (!this.isOpen) {
      return;
    }
    this.render(state);
  }

  public hide(): void {
    this.isOpen = false;
    getCharacterPortraitAssetManager(this.scene).clearPinnedScope('mypad_portraits');
    this.root.setVisible(false);
  }

  public isVisible(): boolean {
    return this.isOpen;
  }

  public handleBackOrClose(): void {
    if (this.activeView !== 'home') {
      uiSound.playTap();
      this.activeView = 'home';
      if (this.currentState) this.render(this.currentState);
    } else {
      uiSound.playTap();
      this.callbacks.onClose();
    }
  }

  public destroy(): void {
    getCharacterPortraitAssetManager(this.scene).clearPinnedScope('mypad_portraits');
    this.root.destroy(true);
  }

  private render(state: RestaurantState): void {
    this.screenContent.removeAll(true);
    if (this.activeView !== 'reviews' && this.activeView !== 'neighbourhood') {
      getCharacterPortraitAssetManager(this.scene).clearPinnedScope('mypad_portraits');
    }

    const isHome = this.activeView === 'home';
    this.backPill.setVisible(!isHome);
    this.statusLeftText.setVisible(isHome);
    this.statusLeftText.setText(`${state.timeLabel} · Day ${state.dayNumber}`);

    const titles: Record<MyPadViewId, string> = {
      home: 'MYPAD',
      daily_goals: 'DAILY GOALS',
      achievements: 'ACHIEVEMENTS',
      reviews: 'CUSTOMER REVIEWS',
      neighbourhood: 'NEIGHBOURHOOD',
      recipes: 'RECIPE BOOK',
    };
    this.statusTitleText.setText(titles[this.activeView]);

    switch (this.activeView) {
      case 'home':
        this.renderLauncherHome(state);
        break;
      case 'daily_goals':
        this.renderDailyGoalsApp(state);
        break;
      case 'achievements':
        this.renderAchievementsApp(state);
        break;
      case 'reviews':
        this.renderReviewsApp(state);
        break;
      case 'neighbourhood':
        this.renderNeighbourhoodApp(state);
        break;
      case 'recipes':
        this.renderRecipesApp(state);
        break;
    }

    applyScreenPinnedScrollFactor(this.root);
  }

  // =========================================================================
  // MYPAD LAUNCHER HOME SCREEN (4 Illustrated Apps + Notification Badges)
  // =========================================================================
  private renderLauncherHome(state: RestaurantState): void {
    const cx = SCREEN_X + SCREEN_W / 2;
    const cy = SCREEN_Y + STATUS_H + (SCREEN_H - STATUS_H) / 2;

    // Subtle illustrated fuchka emblem watermark in center of launcher
    const watermark = this.scene.add
      .image(cx, cy - 6, ASSET_KEYS.TITLE_FUCHKA_EMBLEM)
      .setScale(0.56)
      .setAlpha(0.11);
    this.screenContent.add(watermark);

    const badges = getMyPadNotificationCounts(
      state.mypadProgress,
      state.customerRecords,
    );

    const apps: readonly {
      id: MyPadAppId;
      label: string;
      face: number;
      bevel: number;
      badge: number;
    }[] = [
      {
        id: 'daily_goals',
        label: 'Daily Goals',
        face: 0xf6c45c,
        bevel: 0xd19a34,
        badge: badges.daily_goals,
      },
      {
        id: 'achievements',
        label: 'Achievements',
        face: 0x79b2c4,
        bevel: 0x548698,
        badge: badges.achievements,
      },
      {
        id: 'reviews',
        label: 'Reviews',
        face: 0xeb847c,
        bevel: 0xc25f58,
        badge: badges.reviews,
      },
      {
        id: 'neighbourhood',
        label: 'Neighbourhood',
        face: 0x7fb57d,
        bevel: 0x588a56,
        badge: badges.neighbourhood,
      },
      {
        id: 'recipes',
        label: 'Recipe Book',
        face: 0xe8a45c,
        bevel: 0xc27a34,
        badge: 0,
      },
    ];

    const iconSize = 108;
    const gap = 26;
    const totalW = apps.length * iconSize + (apps.length - 1) * gap;
    const startX = SCREEN_X + Math.round((SCREEN_W - totalW) / 2) + iconSize / 2;
    const rowY = SCREEN_Y + 216;

    apps.forEach((app, idx) => {
      const x = startX + idx * (iconSize + gap);
      const tile = this.createAppTile(x, rowY, iconSize, app);
      this.screenContent.add(tile);
    });

    // Bottom cozy restaurant status strip inside the launcher
    const revSummary = calculateReviewSummary(state.mypadProgress.reviews);
    const unlockedRecipes = getUnlockedRecipes(
      state.shopProgress.unlockedIngredients,
    );
    const metCount = Object.values(state.customerRecords).filter(
      (r) => r.visitCount > 0,
    ).length;
    const stripY = SCREEN_Y + SCREEN_H - 54;
    const stripG = this.scene.add.graphics();
    stripG.fillStyle(0xf3e5d4, 0.95);
    stripG.fillRoundedRect(SCREEN_X + 26, stripY - 22, SCREEN_W - 52, 44, 12);
    stripG.lineStyle(2, COLORS.PLUM_INK, 0.55);
    stripG.strokeRoundedRect(SCREEN_X + 26, stripY - 22, SCREEN_W - 52, 44, 12);

    const ratingStr =
      revSummary.totalReviews > 0
        ? `★ ${revSummary.averageRating.toFixed(1)} (${revSummary.totalReviews})`
        : '★ No reviews';

    const dishesCount = isDoiFuchkaUnlocked(
      state.shopProgress.unlockedIngredients,
    )
      ? 2
      : 1;
    const stripTxt = this.scene.add
      .text(
        cx,
        stripY,
        `${formatTaka(state.money)}  ·  ${ratingStr}  ·  ${dishesCount} ${dishesCount === 1 ? 'Dish' : 'Dishes'}  ·  Recipes: ${unlockedRecipes.length}/${FUCHKA_RECIPE_CATALOG.length}  ·  Neighbours: ${metCount} met`,
        {
          fontFamily: FONTS.UI,
          fontSize: '12.5px',
          fontStyle: '700',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0.5);

    this.screenContent.add([stripG, stripTxt]);
  }

  private createAppTile(
    x: number,
    y: number,
    size: number,
    app: {
      id: MyPadAppId;
      label: string;
      face: number;
      bevel: number;
      badge: number;
    },
  ): Phaser.GameObjects.Container {
    const hs = size / 2;
    const bg = this.scene.add.graphics();
    bg.fillStyle(COLORS.PLUM_INK, 0.18);
    bg.fillRoundedRect(-hs + 3, -hs + 6, size, size, 22);
    bg.fillStyle(app.bevel, 1);
    bg.fillRoundedRect(-hs, -hs, size, size, 22);
    bg.fillStyle(app.face, 1);
    bg.fillRoundedRect(-hs, -hs, size, size - 8, 22);
    bg.lineStyle(3.2, COLORS.PLUM_INK, 1);
    bg.strokeRoundedRect(-hs, -hs, size, size, 22);

    const icon = this.drawAppIconArt(app.id);

    const label = this.scene.add
      .text(0, hs + 22, app.label, {
        fontFamily: FONTS.TITLE,
        fontSize: '15px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const children: Phaser.GameObjects.GameObject[] = [bg, icon, label];

    if (app.badge > 0) {
      const bG = this.scene.add.graphics();
      bG.fillStyle(0xd9453c, 1);
      bG.fillCircle(hs - 4, -hs + 6, 16);
      bG.lineStyle(2.4, COLORS.PLUM_INK, 1);
      bG.strokeCircle(hs - 4, -hs + 6, 16);
      const bTxt = this.scene.add
        .text(hs - 4, -hs + 6, String(app.badge), {
          fontFamily: FONTS.TITLE,
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#FFFDF7',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      children.push(bG, bTxt);
    }

    const hit = this.scene.add
      .zone(0, 6, size + 10, size + 36)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    const container = this.scene.add.container(x, y, [...children, hit]);
    hit.on('pointerover', () => container.setScale(1.05));
    hit.on('pointerout', () => container.setScale(1));
    hit.on('pointerup', () => {
      uiSound.playTap();
      this.callbacks.onMarkAppSeen(app.id);
      if (app.id === 'recipes' && this.callbacks.onOpenRecipeBook) {
        this.callbacks.onOpenRecipeBook();
        return;
      }
      this.activeView = app.id;
      if (this.currentState) this.render(this.currentState);
    });

    return container;
  }

  private drawAppIconArt(id: MyPadAppId): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    if (id === 'daily_goals') {
      // Speech-star quest emblem
      g.fillStyle(0xfffdf8, 1);
      g.fillRoundedRect(-26, -30, 52, 54, 12);
      g.lineStyle(2.6, COLORS.PLUM_INK, 1);
      g.strokeRoundedRect(-26, -30, 52, 54, 12);
      g.fillStyle(0xe58a32, 1);
      g.fillRoundedRect(-5, -20, 10, 22, 4);
      g.fillCircle(0, 12, 6);
    } else if (id === 'achievements') {
      // Ribbon rosette medal
      g.fillStyle(0xfffdf8, 1);
      g.fillTriangle(-14, 10, -24, 34, -2, 26);
      g.fillTriangle(14, 10, 24, 34, 2, 26);
      g.fillCircle(0, -6, 26);
      g.lineStyle(2.6, COLORS.PLUM_INK, 1);
      g.strokeCircle(0, -6, 26);
      g.fillStyle(0xf5c452, 1);
      g.fillCircle(0, -6, 14);
      g.strokeCircle(0, -6, 14);
    } else if (id === 'reviews') {
      // Pie-chart & star emblem
      g.fillStyle(0xfffdf8, 1);
      g.fillCircle(-4, 2, 26);
      g.lineStyle(2.6, COLORS.PLUM_INK, 1);
      g.strokeCircle(-4, 2, 26);
      g.fillStyle(0xf6c45c, 1);
      g.slice(2, -4, 24, Phaser.Math.DegToRad(-90), Phaser.Math.DegToRad(10), false);
      g.fillPath();
      g.strokePath();
    } else if (id === 'neighbourhood') {
      // Cozy cafe neighbourhood silhouettes
      g.fillStyle(0xfffdf8, 1);
      g.fillCircle(-14, -12, 12);
      g.fillCircle(14, -12, 12);
      g.fillRoundedRect(-28, 4, 28, 22, 9);
      g.fillRoundedRect(0, 4, 28, 22, 9);
      g.lineStyle(2.4, COLORS.PLUM_INK, 1);
      g.strokeCircle(-14, -12, 12);
      g.strokeCircle(14, -12, 12);
      g.strokeRoundedRect(-28, 4, 28, 22, 9);
      g.strokeRoundedRect(0, 4, 28, 22, 9);
    } else {
      // Hand-drawn open Bengali Fuchka Recipe Book icon
      g.fillStyle(0xfffdf8, 1);
      g.fillRoundedRect(-27, -22, 27, 40, 6);
      g.fillRoundedRect(0, -22, 27, 40, 6);
      g.lineStyle(2.4, COLORS.PLUM_INK, 1);
      g.strokeRoundedRect(-27, -22, 27, 40, 6);
      g.strokeRoundedRect(0, -22, 27, 40, 6);
      g.lineStyle(1.8, 0xb8764a, 0.85);
      g.lineBetween(-21, -11, -6, -11);
      g.lineBetween(-21, -2, -6, -2);
      g.lineBetween(-21, 7, -9, 7);
      g.lineBetween(6, -11, 21, -11);
      g.lineBetween(6, -2, 21, -2);
      g.fillStyle(0xd9453c, 1);
      g.fillTriangle(11, 14, 19, 14, 15, 25);
    }
    return g;
  }

  // =========================================================================
  // APP 1: DAILY GOALS
  // =========================================================================
  private renderDailyGoalsApp(state: RestaurantState): void {
    const header = this.scene.add
      .text(
        SCREEN_X + 26,
        SCREEN_Y + STATUS_H + 22,
        `Day ${state.dayNumber} Shift Objectives · Fresh goals arrive each business day`,
        {
          fontFamily: FONTS.UI,
          fontSize: '13.5px',
          fontStyle: '700',
          color: MUTED_INK,
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0, 0.5);
    this.screenContent.add(header);

    const goals = state.mypadProgress.dailyGoals;
    const perPage = 3;
    const totalPages = Math.max(1, Math.ceil(goals.length / perPage));
    this.dailyGoalsPage = Math.max(0, Math.min(totalPages - 1, this.dailyGoalsPage));
    const slice = goals.slice(
      this.dailyGoalsPage * perPage,
      this.dailyGoalsPage * perPage + perPage,
    );

    slice.forEach((goal, idx) => {
      const x = SCREEN_X + 24;
      const y = SCREEN_Y + STATUS_H + 46 + idx * 124;
      const w = SCREEN_W - 48;
      const h = 112;

      const isCurrency =
        goal.metric === 'tips_earned' || goal.metric === 'sales_revenue';
      const curLabel = isCurrency
        ? formatTaka(goal.current)
        : String(Math.floor(goal.current));
      const tgtLabel = isCurrency
        ? formatTaka(goal.target)
        : String(goal.target);
      const ratio = Math.max(0, Math.min(1, goal.current / Math.max(1, goal.target)));

      const g = this.scene.add.graphics();
      g.fillStyle(COLORS.PLUM_INK, 0.1);
      g.fillRoundedRect(x + 2, y + 4, w, h, 14);
      g.fillStyle(goal.claimed ? 0xf1f7eb : goal.completed ? 0xfff8e1 : 0xfffdf8, 1);
      g.fillRoundedRect(x, y, w, h, 14);
      g.lineStyle(
        2.6,
        goal.completed && !goal.claimed ? 0xd9962c : COLORS.PLUM_INK,
        1,
      );
      g.strokeRoundedRect(x, y, w, h, 14);

      // Progress bar
      const barX = x + 22;
      const barY = y + 74;
      const barW = 430;
      const barH = 17;
      g.fillStyle(0xe8dac7, 1);
      g.fillRoundedRect(barX, barY, barW, barH, 8.5);
      if (ratio > 0) {
        g.fillStyle(goal.completed ? 0x7cb25a : 0xe8a73e, 1);
        g.fillRoundedRect(barX, barY, Math.max(12, barW * ratio), barH, 8.5);
      }
      g.lineStyle(1.8, COLORS.PLUM_INK, 0.9);
      g.strokeRoundedRect(barX, barY, barW, barH, 8.5);

      const title = this.scene.add
        .text(x + 22, y + 23, goal.title, {
          fontFamily: FONTS.TITLE,
          fontSize: '18.5px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const desc = this.scene.add
        .text(x + 22, y + 48, goal.description, {
          fontFamily: FONTS.UI,
          fontSize: '13.5px',
          fontStyle: '600',
          color: MUTED_INK,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const progTxt = this.scene.add
        .text(barX + barW + 14, barY + barH / 2, `${curLabel} / ${tgtLabel}`, {
          fontFamily: FONTS.TITLE,
          fontSize: '14.5px',
          fontStyle: 'bold',
          color: goal.completed ? INCOME_GREEN : COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      this.screenContent.add([g, title, desc, progTxt]);

      const btnLabel = goal.claimed
        ? 'Claimed ✓'
        : goal.completed
          ? `Claim ${formatTaka(goal.rewardTaka)}`
          : `Reward ${formatTaka(goal.rewardTaka)}`;
      const btn = this.createTabletButton(
        x + w - 92,
        y + h / 2,
        152,
        44,
        btnLabel,
        goal.claimed
          ? 'claimed'
          : goal.completed
            ? 'claim'
            : 'muted',
        () => {
          if (goal.completed && !goal.claimed) {
            uiSound.playServeComplete(true);
            this.callbacks.onClaimDailyGoal(goal.id);
          }
        },
      );
      this.screenContent.add(btn);
    });

    if (totalPages > 1) {
      this.renderCompactPager(
        SCREEN_X + SCREEN_W / 2,
        SCREEN_Y + SCREEN_H - 26,
        this.dailyGoalsPage,
        totalPages,
        (next) => {
          this.dailyGoalsPage = next;
          this.render(state);
        },
      );
    }
  }

  // =========================================================================
  // APP 2: ACHIEVEMENTS (4 Categories · Permanent Milestones)
  // =========================================================================
  private renderAchievementsApp(state: RestaurantState): void {
    const startX = SCREEN_X + 26;
    const tabY = SCREEN_Y + STATUS_H + 28;
    const gap = 10;
    const tabW = Math.floor((SCREEN_W - 52 - gap * 3) / 4);

    ACHIEVEMENT_CATEGORIES.forEach((cat, idx) => {
      const isActive = this.achievementCategory === cat.id;
      const cx = startX + idx * (tabW + gap) + tabW / 2;
      const g = this.scene.add.graphics();
      g.fillStyle(isActive ? 0x6f3e3b : 0xf1e3d3, 1);
      g.fillRoundedRect(-tabW / 2, -16, tabW, 32, 9);
      g.lineStyle(2, COLORS.PLUM_INK, 1);
      g.strokeRoundedRect(-tabW / 2, -16, tabW, 32, 9);
      const lbl = this.scene.add
        .text(0, 0, cat.label, {
          fontFamily: FONTS.TITLE,
          fontSize: '14px',
          fontStyle: 'bold',
          color: isActive ? '#FFFDF7' : COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      const hit = this.scene.add
        .zone(0, 0, tabW, 32)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        if (!isActive) {
          uiSound.playTap();
          this.achievementCategory = cat.id;
          this.achievementsPage = 0;
          this.render(state);
        }
      });
      this.screenContent.add(this.scene.add.container(cx, tabY, [g, lbl, hit]));
    });

    const items = ACHIEVEMENT_CATALOG.filter(
      (a) => a.category === this.achievementCategory,
    );
    const perPage = 3;
    const totalPages = Math.max(1, Math.ceil(items.length / perPage));
    this.achievementsPage = Math.max(
      0,
      Math.min(totalPages - 1, this.achievementsPage),
    );
    const slice = items.slice(
      this.achievementsPage * perPage,
      this.achievementsPage * perPage + perPage,
    );

    const ctx = {
      lifetimeStats: state.mypadProgress.lifetimeStats,
      customerRecords: state.customerRecords,
      shopProgress: state.shopProgress,
    };

    slice.forEach((def, idx) => {
      const x = SCREEN_X + 24;
      const y = SCREEN_Y + STATUS_H + 54 + idx * 120;
      const w = SCREEN_W - 48;
      const h = 110;

      const current = readAchievementMetric(def.metric, ctx);
      const completedDay = state.mypadProgress.completedAchievementDays[def.id];
      const isCompleted = completedDay !== undefined || current >= def.target;
      const isClaimed = state.mypadProgress.claimedAchievementIds.includes(def.id);
      const isCurrency =
        def.metric === 'total_tips_earned' ||
        def.metric === 'total_revenue_earned';
      const curStr = isCurrency ? formatTaka(current) : String(Math.floor(current));
      const tgtStr = isCurrency ? formatTaka(def.target) : String(def.target);
      const ratio = Math.max(0, Math.min(1, current / Math.max(1, def.target)));

      const g = this.scene.add.graphics();
      g.fillStyle(COLORS.PLUM_INK, 0.1);
      g.fillRoundedRect(x + 2, y + 4, w, h, 14);
      g.fillStyle(isClaimed ? 0xf1f7eb : isCompleted ? 0xfff8e1 : 0xfffdf8, 1);
      g.fillRoundedRect(x, y, w, h, 14);
      g.lineStyle(2.5, isCompleted && !isClaimed ? 0xd9962c : COLORS.PLUM_INK, 1);
      g.strokeRoundedRect(x, y, w, h, 14);

      // Illustrated medal circle
      g.fillStyle(isCompleted ? def.badgeColor : 0xdccfc1, 1);
      g.fillCircle(x + 44, y + h / 2, 25);
      g.lineStyle(2.4, COLORS.PLUM_INK, 1);
      g.strokeCircle(x + 44, y + h / 2, 25);

      // Progress bar
      const barX = x + 86;
      const barY = y + 73;
      const barW = 360;
      const barH = 16;
      g.fillStyle(0xe8dac7, 1);
      g.fillRoundedRect(barX, barY, barW, barH, 8);
      if (ratio > 0) {
        g.fillStyle(isCompleted ? 0x7cb25a : 0x6c9eb0, 1);
        g.fillRoundedRect(barX, barY, Math.max(10, barW * ratio), barH, 8);
      }
      g.lineStyle(1.6, COLORS.PLUM_INK, 0.9);
      g.strokeRoundedRect(barX, barY, barW, barH, 8);

      const starIcon = this.scene.add
        .text(x + 44, y + h / 2, isCompleted ? '★' : '☆', {
          fontFamily: FONTS.TITLE,
          fontSize: '22px',
          fontStyle: 'bold',
          color: '#FFFDF7',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const title = this.scene.add
        .text(x + 86, y + 23, def.title, {
          fontFamily: FONTS.TITLE,
          fontSize: '18px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const dayTag =
        completedDay !== undefined
          ? this.scene.add
              .text(x + 86 + title.width + 12, y + 23, `· Day ${completedDay}`, {
                fontFamily: FONTS.UI,
                fontSize: '12.5px',
                fontStyle: '700',
                color: INCOME_GREEN,
                resolution: TEXT_RESOLUTION,
              })
              .setOrigin(0, 0.5)
          : null;

      const desc = this.scene.add
        .text(x + 86, y + 47, def.description, {
          fontFamily: FONTS.UI,
          fontSize: '13px',
          fontStyle: '600',
          color: MUTED_INK,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const progTxt = this.scene.add
        .text(barX + barW + 12, barY + barH / 2, `${curStr} / ${tgtStr}`, {
          fontFamily: FONTS.TITLE,
          fontSize: '13.5px',
          fontStyle: 'bold',
          color: isCompleted ? INCOME_GREEN : COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const nodes: Phaser.GameObjects.GameObject[] = [
        g,
        starIcon,
        title,
        desc,
        progTxt,
      ];
      if (dayTag) nodes.push(dayTag);
      this.screenContent.add(nodes);

      const btnLabel = isClaimed
        ? 'Claimed ✓'
        : isCompleted
          ? `Claim ${formatTaka(def.rewardTaka)}`
          : `+${formatTaka(def.rewardTaka)}`;
      const btn = this.createTabletButton(
        x + w - 88,
        y + h / 2,
        146,
        42,
        btnLabel,
        isClaimed ? 'claimed' : isCompleted ? 'claim' : 'muted',
        () => {
          if (isCompleted && !isClaimed) {
            uiSound.playServeComplete(true);
            this.callbacks.onClaimAchievement(def.id);
          }
        },
      );
      this.screenContent.add(btn);
    });

    if (totalPages > 1) {
      this.renderCompactPager(
        SCREEN_X + SCREEN_W / 2,
        SCREEN_Y + SCREEN_H - 26,
        this.achievementsPage,
        totalPages,
        (next) => {
          this.achievementsPage = next;
          this.render(state);
        },
      );
    }
  }

  // =========================================================================
  // APP 3: REVIEWS (Aggregate Rating + Distribution + Real Customer Reviews)
  // =========================================================================
  private renderReviewsApp(state: RestaurantState): void {
    const allReviews = [...state.mypadProgress.reviews].reverse(); // newest first
    const summary = calculateReviewSummary(allReviews);

    // Left Summary Card
    const leftX = SCREEN_X + 20;
    const leftY = SCREEN_Y + STATUS_H + 18;
    const leftW = 228;
    const leftH = SCREEN_H - STATUS_H - 36;

    const lg = this.scene.add.graphics();
    lg.fillStyle(0xf6eadc, 1);
    lg.fillRoundedRect(leftX, leftY, leftW, leftH, 14);
    lg.lineStyle(2.4, COLORS.PLUM_INK, 0.9);
    lg.strokeRoundedRect(leftX, leftY, leftW, leftH, 14);

    const emblem = this.scene.add
      .image(leftX + leftW / 2, leftY + 46, ASSET_KEYS.TITLE_FUCHKA_EMBLEM)
      .setScale(0.16);

    const shopName = this.scene.add
      .text(leftX + leftW / 2, leftY + 94, 'Good Fuchka,\nGreat Fuchka', {
        fontFamily: FONTS.TITLE,
        fontSize: '16px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        align: 'center',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const scoreTxt = this.scene.add
      .text(
        leftX + leftW / 2,
        leftY + 148,
        summary.totalReviews > 0 ? `${summary.averageRating.toFixed(1)} ★` : '— ★',
        {
          fontFamily: FONTS.TITLE,
          fontSize: '34px',
          fontStyle: 'bold',
          color: '#D48A27',
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0.5);

    const countTxt = this.scene.add
      .text(
        leftX + leftW / 2,
        leftY + 182,
        `${summary.totalReviews} verified review${summary.totalReviews === 1 ? '' : 's'}`,
        {
          fontFamily: FONTS.UI,
          fontSize: '12.5px',
          fontStyle: '700',
          color: MUTED_INK,
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0.5);

    this.screenContent.add([lg, emblem, shopName, scoreTxt, countTxt]);

    // 5-to-1 Star Distribution Bars
    const starLevels: readonly (5 | 4 | 3 | 2 | 1)[] = [5, 4, 3, 2, 1];
    starLevels.forEach((star, idx) => {
      const ry = leftY + 224 + idx * 34;
      const cnt = summary.distribution[star];
      const frac = summary.totalReviews > 0 ? cnt / summary.totalReviews : 0;

      const sLbl = this.scene.add
        .text(leftX + 18, ry, `${star}★`, {
          fontFamily: FONTS.TITLE,
          fontSize: '13.5px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const barG = this.scene.add.graphics();
      const bx = leftX + 48;
      const bw = 132;
      barG.fillStyle(0xe5d4c0, 1);
      barG.fillRoundedRect(bx, ry - 6, bw, 12, 6);
      if (frac > 0) {
        barG.fillStyle(0xe6a13a, 1);
        barG.fillRoundedRect(bx, ry - 6, Math.max(8, bw * frac), 12, 6);
      }
      barG.lineStyle(1.4, COLORS.PLUM_INK, 0.7);
      barG.strokeRoundedRect(bx, ry - 6, bw, 12, 6);

      const cLbl = this.scene.add
        .text(bx + bw + 10, ry, String(cnt), {
          fontFamily: FONTS.UI,
          fontSize: '12.5px',
          fontStyle: '700',
          color: MUTED_INK,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      this.screenContent.add([sLbl, barG, cLbl]);
    });

    // Right Column: Recent Customer Reviews (3 per page)
    const rightX = leftX + leftW + 16;
    const rightW = SCREEN_W - leftW - 56;

    if (allReviews.length === 0) {
      const empty = this.scene.add
        .text(
          rightX + rightW / 2,
          leftY + leftH / 2,
          'No customer reviews yet!\nComplete a fuchka order to see honest feedback from your guests.',
          {
            fontFamily: FONTS.UI,
            fontSize: '15px',
            fontStyle: '700',
            color: MUTED_INK,
            align: 'center',
            wordWrap: { width: rightW - 40 },
            lineSpacing: 6,
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(0.5);
      this.screenContent.add(empty);
      return;
    }

    const perPage = 3;
    const totalPages = Math.max(1, Math.ceil(allReviews.length / perPage));
    this.reviewsPage = Math.max(0, Math.min(totalPages - 1, this.reviewsPage));
    const slice = allReviews.slice(
      this.reviewsPage * perPage,
      this.reviewsPage * perPage + perPage,
    );

    const pinnedReviewKeys: string[] = [];

    slice.forEach((rev, idx) => {
      const ry = leftY + idx * 126;
      const rh = 114;

      const rg = this.scene.add.graphics();
      rg.fillStyle(0xfffdf8, 1);
      rg.fillRoundedRect(rightX, ry, rightW, rh, 12);
      rg.lineStyle(2.2, COLORS.PLUM_INK, 0.9);
      rg.strokeRoundedRect(rightX, ry, rightW, rh, 12);

      // Portrait medallion backdrop (matte + border ring drawn on top of portrait below)
      const revMedCx = rightX + 38;
      const revMedCy = ry + 42;
      const revMedR = 26;
      rg.fillStyle(0xf4e6d4, 1);
      rg.fillCircle(revMedCx, revMedCy, revMedR);
      this.screenContent.add(rg);

      const charDef = resolveCustomerOrNull(rev.customerId);
      if (charDef) {
        const expr =
          rev.tier === 'perfect'
            ? 'delighted'
            : rev.tier === 'needs_work'
              ? 'disappointed'
              : 'neutral';
        const revSeason = getSeasonForDay(rev.dayNumber);
        const mgr = getCharacterPortraitAssetManager(this.scene);
        const loaded = mgr.getLoadedTextureKey(charDef.faceId, revSeason, expr);
        const initialKey = loaded ?? ensureNeutralPortraitPlaceholder(this.scene);
        if (loaded) {
          pinnedReviewKeys.push(loaded);
        }
        const revPortraitBox = 46;
        const portrait = this.scene.add.image(
          revMedCx,
          revMedCy + 2,
          initialKey,
        );
        const sc = Math.min(
          revPortraitBox / portrait.width,
          revPortraitBox / portrait.height,
        );
        portrait.setScale(sc);
        this.screenContent.add(portrait);

        if (!loaded) {
          void mgr.loadPortrait(charDef.faceId, revSeason, expr).then((key) => {
            if (key && portrait.active && portrait.scene) {
              portrait.setTexture(key);
              portrait.setScale(
                Math.min(
                  revPortraitBox / portrait.width,
                  revPortraitBox / portrait.height,
                ),
              );
            }
          });
        }
      } else {
        // Read-only archived review from a retired legacy customer: neutral monogram badge, never cross-assigned!
        const initial = (rev.customerName.trim()[0] ?? '?').toUpperCase();
        const badgeTxt = this.scene.add
          .text(revMedCx, revMedCy, initial, {
            fontFamily: FONTS.TITLE,
            fontSize: '18px',
            fontStyle: 'bold',
            color: '#8C7274',
            resolution: TEXT_RESOLUTION,
          })
          .setOrigin(0.5);
        this.screenContent.add(badgeTxt);
      }

      // Circular matte & foreground ring frame to cleanly clip portrait edges inside medallion
      const revRing = this.scene.add.graphics();
      const revMatteW = 9;
      revRing.lineStyle(revMatteW, 0xfffdf8, 1);
      revRing.strokeCircle(revMedCx, revMedCy, revMedR + 0.5 + revMatteW / 2);
      revRing.lineStyle(2, COLORS.PLUM_INK, 0.85);
      revRing.strokeCircle(revMedCx, revMedCy, revMedR);
      this.screenContent.add(revRing);

      const nameTxt = this.scene.add
        .text(rightX + 76, ry + 20, `${rev.customerName} · Day ${rev.dayNumber}`, {
          fontFamily: FONTS.TITLE,
          fontSize: '15.5px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);
      const maxReviewNameW = Math.max(140, rightW - 76 - 104);
      if (nameTxt.width > maxReviewNameW) {
        nameTxt.setScale(maxReviewNameW / nameTxt.width);
      }

      const starsTxt = this.scene.add
        .text(
          rightX + rightW - 14,
          ry + 20,
          '★'.repeat(rev.stars) + '☆'.repeat(5 - rev.stars),
          {
            fontFamily: FONTS.TITLE,
            fontSize: '15px',
            fontStyle: 'bold',
            color: '#D99124',
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(1, 0.5);

      const commentTxt = this.scene.add
        .text(rightX + 76, ry + 40, rev.comment, {
          fontFamily: FONTS.UI,
          fontSize: '12.5px',
          fontStyle: '600',
          color: '#5C4042',
          wordWrap: { width: rightW - 92 },
          lineSpacing: 3,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0);

      this.screenContent.add([nameTxt, starsTxt, commentTxt]);
    });

    getCharacterPortraitAssetManager(this.scene).setPinnedScope('mypad_portraits', pinnedReviewKeys);

    if (totalPages > 1) {
      this.renderCompactPager(
        rightX + rightW / 2,
        leftY + leftH - 20,
        this.reviewsPage,
        totalPages,
        (next) => {
          this.reviewsPage = next;
          this.render(state);
        },
      );
    }
  }

  // =========================================================================
  // APP 4: NEIGHBOURHOOD (Encountered Customer Directory)
  // =========================================================================
  private renderNeighbourhoodApp(state: RestaurantState): void {
    const metEntries = Object.values(state.customerRecords).filter(
      (r) => r.visitCount > 0 && isCanonicalCustomerId(r.customerId),
    );
    const metCount = metEntries.length;

    const header = this.scene.add
      .text(
        SCREEN_X + 24,
        SCREEN_Y + STATUS_H + 20,
        `Neighbours Met: ${metCount}/${CANONICAL_CUSTOMERS.length} · Maple Row Neighbourhood`,
        {
          fontFamily: FONTS.UI,
          fontSize: '13px',
          fontStyle: '700',
          color: MUTED_INK,
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0, 0.5);
    this.screenContent.add(header);

    // Build directory: discovered canonical residents first, followed by undiscovered canonical neighbours.
    const discoveredChars: CustomerDefinition[] = metEntries
      .slice()
      .sort((a, b) => {
        if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
        return b.lastVisitDay - a.lastVisitDay;
      })
      .map((rec) => resolveCustomerOrNull(rec.customerId))
      .filter((c): c is CustomerDefinition => c !== null);

    const discoveredIdSet = new Set(discoveredChars.map((c) => c.id));
    const unseenCanonical = CANONICAL_CUSTOMERS.filter(
      (c) => !discoveredIdSet.has(c.id),
    );
    const directoryList: readonly CustomerDefinition[] = [
      ...discoveredChars,
      ...unseenCanonical,
    ];

    const perPage = 6;
    const totalPages = Math.max(1, Math.ceil(directoryList.length / perPage));
    this.neighbourhoodPage = Math.max(
      0,
      Math.min(totalPages - 1, this.neighbourhoodPage),
    );
    const slice = directoryList.slice(
      this.neighbourhoodPage * perPage,
      this.neighbourhoodPage * perPage + perPage,
    );

    const cardW = 228;
    const cardH = 182;
    const gapX = 14;
    const gapY = 14;
    const startX = SCREEN_X + 24;
    const startY = SCREEN_Y + STATUS_H + 40;
    const pinnedPortraitKeys: string[] = [];

    slice.forEach((char, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);

      const rec = state.customerRecords[char.id];
      const discovered = Boolean(rec && rec.visitCount > 0);

      const g = this.scene.add.graphics();
      g.fillStyle(discovered ? 0xfffdf8 : 0xf1e7dc, 1);
      g.fillRoundedRect(x, y, cardW, cardH, 12);
      g.lineStyle(2.2, COLORS.PLUM_INK, discovered ? 0.95 : 0.55);
      g.strokeRoundedRect(x, y, cardW, cardH, 12);

      // Portrait medallion backdrop (for discovered cards, matte + ring are drawn ON TOP of portrait)
      const medCx = x + cardW / 2;
      const medCy = y + 48;
      const medR = 34;
      g.fillStyle(discovered ? 0xf4e6d4 : 0xe4d7c8, 1);
      g.fillCircle(medCx, medCy, medR);
      if (!discovered) {
        g.lineStyle(2, COLORS.PLUM_INK, 0.45);
        g.strokeCircle(medCx, medCy, medR);
      }
      this.screenContent.add(g);

      if (discovered && rec) {
        const currentSeason = getSeasonForDay(state.dayNumber);
        const mgr = getCharacterPortraitAssetManager(this.scene);
        const loaded = mgr.getLoadedTextureKey(char.faceId, currentSeason, 'happy');
        const initialKey = loaded ?? ensureNeutralPortraitPlaceholder(this.scene);
        if (loaded) {
          pinnedPortraitKeys.push(loaded);
        }
        const portraitBox = 60;
        const portrait = this.scene.add.image(
          medCx,
          medCy + 3,
          initialKey,
        );
        const sc = Math.min(
          portraitBox / portrait.width,
          portraitBox / portrait.height,
        );
        portrait.setScale(sc);

        if (!loaded) {
          void mgr.loadPortrait(char.faceId, currentSeason, 'happy').then((key) => {
            if (key && portrait.active && portrait.scene) {
              portrait.setTexture(key);
              portrait.setScale(
                Math.min(
                  portraitBox / portrait.width,
                  portraitBox / portrait.height,
                ),
              );
            }
          });
        }

        // Circular card-color matte + crisp foreground border ring so shoulders never overflow circle
        const medRing = this.scene.add.graphics();
        const matteW = 11;
        medRing.lineStyle(matteW, 0xfffdf8, 1);
        medRing.strokeCircle(medCx, medCy, medR + 0.5 + matteW / 2);
        medRing.lineStyle(2.2, COLORS.PLUM_INK, 0.88);
        medRing.strokeCircle(medCx, medCy, medR);

        const displayName =
          char.name.length > 21 ? `${char.name.slice(0, 20)}…` : char.name;
        const tierStar = char.isRegular ? '★ ' : '';
        const name = this.scene.add
          .text(x + cardW / 2, y + 98, `${tierStar}${displayName}`, {
            fontFamily: FONTS.TITLE,
            fontSize: '15.5px',
            fontStyle: 'bold',
            color: COLORS.PLUM_INK_HEX,
            resolution: TEXT_RESOLUTION,
          })
          .setOrigin(0.5);
        const maxCardNameW = cardW - 18;
        if (name.width > maxCardNameW) {
          name.setScale(maxCardNameW / name.width);
        }

        const personality = getPersonalityProfile(char.personalityId);
        const rawFav = char.preferences.favoriteLabel;
        const compactFav =
          rawFav.length > 22 ? `${rawFav.slice(0, 21)}…` : rawFav;
        const tag = this.scene.add
          .text(
            x + cardW / 2,
            y + 115,
            `${personality.shortBadge} · ${compactFav}`,
            {
              fontFamily: FONTS.UI,
              fontSize: '10.2px',
              fontStyle: '700',
              color: '#9D5A28',
              resolution: TEXT_RESOLUTION,
            },
          )
          .setOrigin(0.5);

        const avgAcc =
          rec.visitCount > 0 && typeof rec.totalAccuracySum === 'number'
            ? Math.round(rec.totalAccuracySum / rec.visitCount)
            : rec.visitCount > 0
              ? Math.round((rec.perfectCount / rec.visitCount) * 100)
              : 100;
        const meta = this.scene.add
          .text(
            x + cardW / 2,
            y + 133,
            `Visits: ${rec.visitCount} · Perfect: ${rec.perfectCount} · ${avgAcc}%`,
            {
              fontFamily: FONTS.UI,
              fontSize: '10.6px',
              fontStyle: '700',
              color: MUTED_INK,
              align: 'center',
              resolution: TEXT_RESOLUTION,
            },
          )
          .setOrigin(0.5);

        const rawNote =
          char.neighborhoodNote ?? `Last seen: Day ${rec.lastVisitDay}`;
        const noteText =
          rawNote.length > 66 ? `${rawNote.slice(0, 65)}…` : rawNote;
        const note = this.scene.add
          .text(x + cardW / 2, y + 159, noteText, {
            fontFamily: FONTS.UI,
            fontSize: '10px',
            fontStyle: '600',
            color: '#6E555A',
            align: 'center',
            lineSpacing: 1.5,
            wordWrap: { width: cardW - 18 },
            resolution: TEXT_RESOLUTION,
          })
          .setOrigin(0.5);

        this.screenContent.add([portrait, medRing, name, tag, meta, note]);
      } else {
        const qMark = this.scene.add
          .text(x + cardW / 2, y + 48, '?', {
            fontFamily: FONTS.TITLE,
            fontSize: '32px',
            fontStyle: 'bold',
            color: '#9C8284',
            resolution: TEXT_RESOLUTION,
          })
          .setOrigin(0.5);

        const unknown = this.scene.add
          .text(x + cardW / 2, y + 106, 'Undiscovered Regular', {
            fontFamily: FONTS.TITLE,
            fontSize: '14px',
            fontStyle: 'bold',
            color: '#8C7274',
            resolution: TEXT_RESOLUTION,
          })
          .setOrigin(0.5);

        const hint = this.scene.add
          .text(x + cardW / 2, y + 138, 'Serve more shifts to\nmeet this neighbour', {
            fontFamily: FONTS.UI,
            fontSize: '11.5px',
            fontStyle: '600',
            color: '#9C8284',
            align: 'center',
            resolution: TEXT_RESOLUTION,
          })
          .setOrigin(0.5);

        this.screenContent.add([qMark, unknown, hint]);
      }
    });

    getCharacterPortraitAssetManager(this.scene).setPinnedScope('mypad_portraits', pinnedPortraitKeys);

    if (totalPages > 1) {
      this.renderCompactPager(
        SCREEN_X + SCREEN_W / 2,
        SCREEN_Y + SCREEN_H - 22,
        this.neighbourhoodPage,
        totalPages,
        (next) => {
          this.neighbourhoodPage = next;
          this.render(state);
        },
      );
    }
  }

  // =========================================================================
  // APP 5: RECIPE BOOK (Curated Bengali Fuchka Menu & Flavour Progression)
  // =========================================================================
  private renderRecipesApp(state: RestaurantState): void {
    const unlockedIds = state.shopProgress.unlockedIngredients;
    const classicAll = getRecipesByDish('classic_fuchka');
    const doiAll = getRecipesByDish('doi_fuchka');
    const classicUnlocked = classicAll.filter((r) =>
      isRecipeUnlocked(r.id, unlockedIds),
    ).length;
    const doiUnlocked = doiAll.filter((r) =>
      isRecipeUnlocked(r.id, unlockedIds),
    ).length;
    const doiDishUnlocked = isDoiFuchkaUnlocked(unlockedIds);

    // Dish selector tabs: Classic Fuchka | Doi Fuchka
    const tabs: readonly { readonly id: DishType; readonly label: string }[] = [
      {
        id: 'classic_fuchka',
        label: `Classic Fuchka (${classicUnlocked}/${classicAll.length})`,
      },
      {
        id: 'doi_fuchka',
        label: doiDishUnlocked
          ? `Doi Fuchka (${doiUnlocked}/${doiAll.length})`
          : `Doi Fuchka · Day 6 (${doiUnlocked}/${doiAll.length})`,
      },
    ];

    const tabW = 248;
    const tabH = 30;
    const tabY = SCREEN_Y + STATUS_H + 22;
    const tabStartX = SCREEN_X + 24 + tabW / 2;

    tabs.forEach((tab, idx) => {
      const tx = tabStartX + idx * (tabW + 12);
      const active = this.recipesDishTab === tab.id;
      const g = this.scene.add.graphics();
      g.fillStyle(active ? 0x6f3e3b : 0xf4e7d6, 1);
      g.fillRoundedRect(-tabW / 2, -tabH / 2, tabW, tabH, 10);
      g.lineStyle(2, COLORS.PLUM_INK, active ? 0.98 : 0.65);
      g.strokeRoundedRect(-tabW / 2, -tabH / 2, tabW, tabH, 10);

      const lbl = this.scene.add
        .text(0, 0, tab.label, {
          fontFamily: FONTS.TITLE,
          fontSize: '13px',
          fontStyle: 'bold',
          color: active ? '#FFFDF7' : COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const hit = this.scene.add
        .zone(0, 0, tabW, tabH + 4)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      hit.on('pointerup', () => {
        if (this.recipesDishTab === tab.id) return;
        uiSound.playTap();
        this.recipesDishTab = tab.id;
        this.recipesPage = 0;
        this.render(state);
      });

      this.screenContent.add(
        this.scene.add.container(tx, tabY, [g, lbl, hit]),
      );
    });

    const totalUnlocked = classicUnlocked + doiUnlocked;
    const summaryHint = this.scene.add
      .text(
        SCREEN_X + SCREEN_W - 24,
        tabY,
        `${totalUnlocked}/${FUCHKA_RECIPE_CATALOG.length} Total`,
        {
          fontFamily: FONTS.UI,
          fontSize: '12px',
          fontStyle: '800',
          color: MUTED_INK,
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(1, 0.5);
    this.screenContent.add(summaryHint);

    const activeCatalog = getRecipesByDish(this.recipesDishTab);
    const perPage = 4;
    const totalPages = Math.max(1, Math.ceil(activeCatalog.length / perPage));
    this.recipesPage = Math.max(0, Math.min(totalPages - 1, this.recipesPage));
    const slice = activeCatalog.slice(
      this.recipesPage * perPage,
      this.recipesPage * perPage + perPage,
    );

    const cardW = 348;
    const cardH = 172;
    const gapX = 14;
    const gapY = 12;
    const startX = SCREEN_X + 24;
    const startY = SCREEN_Y + STATUS_H + 48;

    slice.forEach((recipe, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);
      const unlocked = isRecipeUnlocked(recipe.id, unlockedIds);
      const keyDef = recipe.keyIngredient
        ? INGREDIENT_CATALOG_BY_ID[recipe.keyIngredient]
        : null;

      const g = this.scene.add.graphics();
      g.fillStyle(COLORS.PLUM_INK, 0.1);
      g.fillRoundedRect(x + 2, y + 4, cardW, cardH, 12);
      g.fillStyle(unlocked ? 0xfffdf8 : 0xf2e9df, 1);
      g.fillRoundedRect(x, y, cardW, cardH, 12);
      // Left culinary flavour stripe
      g.fillStyle(unlocked ? recipe.accentColor : 0xcab8ab, 1);
      g.fillRoundedRect(x, y, 10, cardH, { tl: 12, bl: 12, tr: 0, br: 0 });
      g.lineStyle(2.2, COLORS.PLUM_INK, unlocked ? 0.92 : 0.55);
      g.strokeRoundedRect(x, y, cardW, cardH, 12);

      // Status pill top-right
      const statusText = unlocked
        ? recipe.menuBonus > 0
          ? `+${formatTaka(recipe.menuBonus)}`
          : recipe.dish === 'doi_fuchka'
            ? 'DOI DISH'
            : 'CLASSIC'
        : `DAY ${keyDef?.unlockRequirement?.minDay ?? 6}`;
      const pillW = 78;
      g.fillStyle(unlocked ? 0x62964a : 0x8b7274, 1);
      g.fillRoundedRect(x + cardW - pillW - 10, y + 10, pillW, 22, 8);
      g.lineStyle(1.6, COLORS.PLUM_INK, 0.9);
      g.strokeRoundedRect(x + cardW - pillW - 10, y + 10, pillW, 22, 8);
      this.screenContent.add(g);

      const statusLbl = this.scene.add
        .text(x + cardW - pillW / 2 - 10, y + 21, statusText, {
          fontFamily: FONTS.TITLE,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#FFFDF7',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const title = this.scene.add
        .text(x + 22, y + 20, recipe.name, {
          fontFamily: FONTS.TITLE,
          fontSize: '16px',
          fontStyle: 'bold',
          color: unlocked ? COLORS.PLUM_INK_HEX : '#745B5D',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const subtitle = this.scene.add
        .text(x + 22, y + 38, recipe.bengaliSubtitle, {
          fontFamily: FONTS.UI,
          fontSize: '11.5px',
          fontStyle: '700',
          color: unlocked ? '#9D5A28' : '#8C7274',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const desc = this.scene.add
        .text(x + 22, y + 52, recipe.description, {
          fontFamily: FONTS.UI,
          fontSize: '11.2px',
          fontStyle: '600',
          color: MUTED_INK,
          wordWrap: { width: cardW - 36 },
          lineSpacing: 2,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0);

      const prepLine = this.scene.add
        .text(
          x + 22,
          y + 120,
          unlocked
            ? `Prep: ${recipe.prepSummary}`
            : `Unlock: ${keyDef?.name ?? 'Sweet Doi (Doi Fuchka Dish)'} (${formatTaka(keyDef?.unlockCost ?? 42)})`,
          {
            fontFamily: FONTS.UI,
            fontSize: '10.8px',
            fontStyle: '800',
            color: unlocked ? COLORS.PLUM_INK_HEX : '#8B4F3A',
            wordWrap: { width: cardW - 34 },
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(0, 0.5);

      const tagsTxt = this.scene.add
        .text(
          x + 22,
          y + 150,
          `Flavour: ${recipe.flavourTags.join(' · ')}`,
          {
            fontFamily: FONTS.UI,
            fontSize: '10.8px',
            fontStyle: '700',
            color: unlocked ? INCOME_GREEN : '#8C7274',
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(0, 0.5);

      this.screenContent.add([statusLbl, title, subtitle, desc, prepLine, tagsTxt]);
    });

    if (totalPages > 1) {
      this.renderCompactPager(
        SCREEN_X + SCREEN_W / 2,
        SCREEN_Y + SCREEN_H - 22,
        this.recipesPage,
        totalPages,
        (next) => {
          this.recipesPage = next;
          this.render(state);
        },
      );
    }
  }

  // =========================================================================
  // SHARED TABLET UI HELPERS
  // =========================================================================
  private drawStatusBarIcons(g: Phaser.GameObjects.Graphics): void {
    // Cozy Wi-Fi arcs
    const wx = SCREEN_X + SCREEN_W - 112;
    const wy = SCREEN_Y + STATUS_H / 2 + 5;
    g.lineStyle(2, 0xfff5e8, 0.9);
    g.beginPath();
    g.arc(wx, wy, 10, Phaser.Math.DegToRad(225), Phaser.Math.DegToRad(315), false);
    g.strokePath();
    g.beginPath();
    g.arc(wx, wy, 5.5, Phaser.Math.DegToRad(225), Phaser.Math.DegToRad(315), false);
    g.strokePath();
    g.fillStyle(0xfff5e8, 1);
    g.fillCircle(wx, wy, 1.8);

    // Battery icon
    const bx = SCREEN_X + SCREEN_W - 88;
    const by = SCREEN_Y + STATUS_H / 2 - 6;
    g.lineStyle(2, 0xfff5e8, 0.92);
    g.strokeRoundedRect(bx, by, 24, 12, 3);
    g.fillStyle(0xfff5e8, 0.92);
    g.fillRect(bx + 25, by + 3, 3, 6);
    g.fillStyle(0xa8e07c, 1);
    g.fillRoundedRect(bx + 3, by + 3, 17, 6, 1.5);
  }

  private renderCompactPager(
    centerX: number,
    y: number,
    page: number,
    totalPages: number,
    onChange: (next: number) => void,
  ): void {
    const prev = this.createTabletButton(
      centerX - 88,
      y,
      78,
      28,
      '‹ Prev',
      page > 0 ? 'claim' : 'muted',
      () => {
        if (page > 0) {
          uiSound.playTap();
          onChange(page - 1);
        }
      },
    );
    const lbl = this.scene.add
      .text(centerX, y, `${page + 1} / ${totalPages}`, {
        fontFamily: FONTS.TITLE,
        fontSize: '13.5px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const next = this.createTabletButton(
      centerX + 88,
      y,
      78,
      28,
      'Next ›',
      page < totalPages - 1 ? 'claim' : 'muted',
      () => {
        if (page < totalPages - 1) {
          uiSound.playTap();
          onChange(page + 1);
        }
      },
    );
    this.screenContent.add([prev, lbl, next]);
  }

  private createTabletButton(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    variant: 'claim' | 'claimed' | 'muted',
    onClick: () => void,
  ): Phaser.GameObjects.Container {
    const hw = w / 2;
    const hh = h / 2;
    const palette: Record<
      typeof variant,
      { face: number; bevel: number; text: string }
    > = {
      claim: { face: 0xf5ca69, bevel: 0xd19c36, text: COLORS.PLUM_INK_HEX },
      claimed: { face: 0xe3f1da, bevel: 0xc2d8b4, text: INCOME_GREEN },
      muted: { face: 0xebe0d4, bevel: 0xd1c2b2, text: '#8C7476' },
    };
    const c = palette[variant];
    const bg = this.scene.add.graphics();
    bg.fillStyle(c.bevel, 1);
    bg.fillRoundedRect(-hw, -hh, w, h, 9);
    bg.fillStyle(c.face, 1);
    bg.fillRoundedRect(-hw, -hh, w, h - 3, 9);
    bg.lineStyle(2, COLORS.PLUM_INK, variant === 'muted' ? 0.5 : 1);
    bg.strokeRoundedRect(-hw, -hh, w, h, 9);

    const txt = this.scene.add
      .text(0, -1, label, {
        fontFamily: FONTS.TITLE,
        fontSize: h <= 30 ? '13px' : '14.5px',
        fontStyle: 'bold',
        color: c.text,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const container = this.scene.add.container(x, y, [bg, txt]);
    if (variant === 'claim') {
      const hit = this.scene.add
        .zone(0, 0, w, h)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      container.add(hit);
      hit.on('pointerover', () => container.setScale(1.03));
      hit.on('pointerout', () => container.setScale(1));
      hit.on('pointerup', () => {
        container.setScale(1);
        onClick();
      });
    }
    return container;
  }
}
