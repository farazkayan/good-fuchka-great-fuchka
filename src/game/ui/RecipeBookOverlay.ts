import Phaser from 'phaser';
import {
  COLORS,
  FONTS,
  GAME_HEIGHT,
  GAME_WIDTH,
  TEXT_RESOLUTION,
} from '../constants';
import { formatTaka } from '../day/economy';
import { FuchkaPlateView } from '../prep/FuchkaPlateView';
import {
  buildPreviewPlateForRecipe,
  getRecipeBookDetailSpec,
} from '../prep/recipeBookData';
import {
  getRecipesByDish,
  isRecipeUnlocked,
  type FuchkaRecipeDefinition,
  type FuchkaRecipeId,
} from '../prep/recipeCatalog';
import type { DishType } from '../prep/recipes';
import { INGREDIENT_CATALOG_BY_ID } from '../shop/ingredientCatalog';
import type { RestaurantState } from '../types';
import { uiSound } from '../utils/audio';
import {
  applyScreenPinnedScrollFactor,
  createScreenPinnedContainer,
} from '../utils/screenOverlay';

export interface RecipeBookOverlayCallbacks {
  readonly onClose: () => void;
}

// Book geometry centered cleanly on the 1280x720 viewport
const BOOK_W = 876;
const BOOK_H = 548;
const BOOK_CX = GAME_WIDTH / 2;
const BOOK_CY = GAME_HEIGHT / 2 + 6;
const BOOK_X = BOOK_CX - BOOK_W / 2;
const BOOK_Y = BOOK_CY - BOOK_H / 2;

const LEFT_PAGE_CX = BOOK_CX - 210;
const RIGHT_PAGE_CX = BOOK_CX + 210;

const RECIPES_PER_PAGE = 6;
const DETAIL_SLOT_COUNT = 8;

/**
 * Illustrated open hardcover Recipe Book overlay modeled after Good Pizza, Great Pizza's
 * iconic two-page recipe spread, tailored to Good Fuchka, Great Fuchka's Bengali storybook art.
 *
 * Left page: Coral "Recipes" banner, 2×3 circular dish grid (live FuchkaPlateView miniatures
 * for unlocked recipes, "?" parchment plates for locked ones), and "Page X/Y" footer.
 * Right page: Large top-down dish showcase, recipe title, core base checkmarks
 * ("Aloo-Chola ✓", "Tamarind Tok ✓" / "Sweet Doi ✓"), and 2×4 circular ingredient slots.
 * Right cover edge: Dish bookmark tabs (Classic Fuchka & Doi Fuchka) + coral "✕" close tab.
 * Outer margins: Sky-blue hand-drawn page-turn arrows.
 */
export class RecipeBookOverlay {
  private readonly scene: Phaser.Scene;
  private readonly callbacks: RecipeBookOverlayCallbacks;
  private readonly root: Phaser.GameObjects.Container;
  private readonly dynamicLayer: Phaser.GameObjects.Container;
  private readonly leftArrowBtn: Phaser.GameObjects.Container;
  private readonly rightArrowBtn: Phaser.GameObjects.Container;

  private isOpen = false;
  private activeDish: DishType = 'classic_fuchka';
  private currentPage = 0;
  private selectedRecipeId: FuchkaRecipeId = 'classic_fuchka';
  private currentState: RestaurantState | null = null;

  public constructor(
    scene: Phaser.Scene,
    callbacks: RecipeBookOverlayCallbacks,
  ) {
    this.scene = scene;
    this.callbacks = callbacks;

    this.root = createScreenPinnedContainer(scene, 182, false);

    // Dimmed veil behind the open book (mirrors GPGP's dimmed shop/kitchen backdrop)
    const veil = scene.add
      .rectangle(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH,
        GAME_HEIGHT,
        0x170b1c,
        0.64,
      )
      .setInteractive();

    // Static illustrated hardcover book shell & dual cream pages
    const bookShell = this.drawBookShell();

    // Dynamic page content (recipe grid, detail page, bookmark ribbons, page indicator)
    this.dynamicLayer = scene.add.container(0, 0);

    // Outer floating sky-blue hand-drawn page arrows
    this.leftArrowBtn = this.createPageArrow(BOOK_X - 48, BOOK_CY, 'left', () => {
      if (this.currentPage > 0) {
        uiSound.playTap();
        this.currentPage -= 1;
        this.ensureSelectedOnCurrentPage();
        if (this.currentState) this.render(this.currentState);
      }
    });

    this.rightArrowBtn = this.createPageArrow(
      BOOK_X + BOOK_W + 48,
      BOOK_CY,
      'right',
      () => {
        const totalPages = this.getTotalPages();
        if (this.currentPage < totalPages - 1) {
          uiSound.playTap();
          this.currentPage += 1;
          this.ensureSelectedOnCurrentPage();
          if (this.currentState) this.render(this.currentState);
        }
      },
    );

    this.root.add([
      veil,
      bookShell,
      this.dynamicLayer,
      this.leftArrowBtn,
      this.rightArrowBtn,
    ]);
    applyScreenPinnedScrollFactor(this.root);
  }

  public show(state: RestaurantState, initialDish?: DishType): void {
    this.isOpen = true;
    this.currentState = state;
    if (initialDish) {
      this.activeDish = initialDish;
    } else if (state.activeOrder?.spec?.dish === 'doi_fuchka') {
      this.activeDish = 'doi_fuchka';
    } else {
      this.activeDish = 'classic_fuchka';
    }
    this.currentPage = 0;

    // Pick first unlocked recipe on the active dish tab as initial selection
    const list = getRecipesByDish(this.activeDish);
    const unlockedIds = state.shopProgress.unlockedIngredients;
    const firstUnlocked = list.find((r) => isRecipeUnlocked(r.id, unlockedIds));
    this.selectedRecipeId =
      firstUnlocked?.id ?? list[0]?.id ?? 'classic_fuchka';

    this.render(state);
    this.root.setVisible(true);
  }

  public sync(state: RestaurantState): void {
    this.currentState = state;
    if (!this.isOpen) return;
    this.render(state);
  }

  public hide(): void {
    this.isOpen = false;
    this.root.setVisible(false);
    this.dynamicLayer.removeAll(true);
  }

  public isVisible(): boolean {
    return this.isOpen;
  }

  public destroy(): void {
    this.root.destroy(true);
  }

  private getTotalPages(): number {
    const recipes = getRecipesByDish(this.activeDish);
    return Math.max(1, Math.ceil(recipes.length / RECIPES_PER_PAGE));
  }

  private ensureSelectedOnCurrentPage(): void {
    const recipes = getRecipesByDish(this.activeDish);
    const slice = recipes.slice(
      this.currentPage * RECIPES_PER_PAGE,
      this.currentPage * RECIPES_PER_PAGE + RECIPES_PER_PAGE,
    );
    if (!slice.some((r) => r.id === this.selectedRecipeId) && slice[0]) {
      this.selectedRecipeId = slice[0].id;
    }
  }

  private drawBookShell(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    const x = BOOK_X;
    const y = BOOK_Y;
    const w = BOOK_W;
    const h = BOOK_H;

    // Soft cast shadow underneath the hardcover book
    g.fillStyle(0x0f0614, 0.45);
    g.fillRoundedRect(x + 8, y + 12, w, h, 18);

    // Protruding bottom leather spine tab (iconic GPGP book detail)
    g.fillStyle(0x9d524e, 1);
    g.fillRoundedRect(BOOK_CX - 36, y + h - 8, 72, 20, 6);
    g.lineStyle(3.4, COLORS.PLUM_INK, 1);
    g.strokeRoundedRect(BOOK_CX - 36, y + h - 8, 72, 20, 6);

    // Outer hardcover leather boards (warm terracotta-plum)
    g.fillStyle(0x9a4f4c, 1);
    g.fillRoundedRect(x, y, w, h, 16);
    g.fillStyle(0xb66762, 1);
    g.fillRoundedRect(x + 3, y + 3, w - 6, h - 10, 14);
    g.lineStyle(3.8, COLORS.PLUM_INK, 1);
    g.strokeRoundedRect(x, y, w, h, 16);

    // Stacked paper edge layers peeking along left, right & bottom margins
    const stackInsetX = 14;
    const stackTopY = y + 10;
    const stackH = h - 22;
    g.fillStyle(0xe5d3be, 1);
    g.fillRoundedRect(x + stackInsetX, stackTopY + 4, w - stackInsetX * 2, stackH, 10);
    g.lineStyle(2.6, COLORS.PLUM_INK, 0.92);
    g.strokeRoundedRect(x + stackInsetX, stackTopY + 4, w - stackInsetX * 2, stackH, 10);

    // Secondary paper deck edge
    g.fillStyle(0xf2e4d3, 1);
    g.fillRoundedRect(
      x + stackInsetX + 7,
      stackTopY,
      w - (stackInsetX + 7) * 2,
      stackH - 4,
      8,
    );
    g.lineStyle(2.4, COLORS.PLUM_INK, 0.9);
    g.strokeRoundedRect(
      x + stackInsetX + 7,
      stackTopY,
      w - (stackInsetX + 7) * 2,
      stackH - 4,
      8,
    );

    // Open Left & Right Cream Pages
    const pageMarginX = 28;
    const pageTopY = y + 14;
    const pageBottomY = y + h - 26;
    const pageH = pageBottomY - pageTopY;
    const singlePageW = BOOK_CX - (x + pageMarginX);

    // Left page surface
    g.fillStyle(0xfffaf3, 1);
    g.fillRoundedRect(x + pageMarginX, pageTopY, singlePageW, pageH, {
      tl: 10,
      bl: 8,
      tr: 16,
      br: 4,
    });
    // Right page surface
    g.fillStyle(0xfffaf3, 1);
    g.fillRoundedRect(BOOK_CX, pageTopY, singlePageW, pageH, {
      tl: 16,
      bl: 4,
      tr: 10,
      br: 8,
    });

    // Soft center spine gutter shading for real open-book curvature
    g.fillStyle(0xdcc7b2, 0.34);
    g.fillRect(BOOK_CX - 18, pageTopY + 6, 18, pageH - 12);
    g.fillStyle(0xdcc7b2, 0.24);
    g.fillRect(BOOK_CX, pageTopY + 6, 16, pageH - 12);
    g.fillStyle(0xc5ac95, 0.45);
    g.fillRect(BOOK_CX - 4, pageTopY + 4, 8, pageH - 8);

    // Crisp hand-drawn outline around both open pages + center spine crease
    g.lineStyle(2.8, COLORS.PLUM_INK, 0.95);
    g.strokeRoundedRect(x + pageMarginX, pageTopY, singlePageW, pageH, {
      tl: 10,
      bl: 8,
      tr: 16,
      br: 4,
    });
    g.strokeRoundedRect(BOOK_CX, pageTopY, singlePageW, pageH, {
      tl: 16,
      bl: 4,
      tr: 10,
      br: 8,
    });
    g.lineStyle(2.4, COLORS.PLUM_INK, 0.85);
    g.lineBetween(BOOK_CX, pageTopY + 12, BOOK_CX, pageBottomY - 2);

    // Subtle bottom page thickness line
    g.lineStyle(1.5, 0xcab39d, 0.85);
    g.lineBetween(x + pageMarginX + 8, pageBottomY + 5, BOOK_CX - 6, pageBottomY + 5);
    g.lineBetween(BOOK_CX + 6, pageBottomY + 5, x + w - pageMarginX - 8, pageBottomY + 5);

    return g;
  }

  private render(state: RestaurantState): void {
    this.dynamicLayer.removeAll(true);

    const unlockedIds = state.shopProgress.unlockedIngredients;
    const dishRecipes = getRecipesByDish(this.activeDish);
    const totalPages = Math.max(1, Math.ceil(dishRecipes.length / RECIPES_PER_PAGE));
    this.currentPage = Math.max(0, Math.min(totalPages - 1, this.currentPage));

    const pageSlice = dishRecipes.slice(
      this.currentPage * RECIPES_PER_PAGE,
      this.currentPage * RECIPES_PER_PAGE + RECIPES_PER_PAGE,
    );

    if (!dishRecipes.some((r) => r.id === this.selectedRecipeId)) {
      const firstUnlocked = dishRecipes.find((r) =>
        isRecipeUnlocked(r.id, unlockedIds),
      );
      this.selectedRecipeId =
        firstUnlocked?.id ?? dishRecipes[0]?.id ?? 'classic_fuchka';
    }

    const selectedRecipe =
      dishRecipes.find((r) => r.id === this.selectedRecipeId) ?? dishRecipes[0]!;

    // Update sky-blue floating page arrows
    this.leftArrowBtn.setVisible(totalPages > 1);
    this.rightArrowBtn.setVisible(totalPages > 1);
    this.leftArrowBtn.setAlpha(this.currentPage > 0 ? 1 : 0.36);
    this.rightArrowBtn.setAlpha(this.currentPage < totalPages - 1 ? 1 : 0.36);

    // 1. Left Page: Coral "Recipes" ribbon + 2×3 circular dish grid + "Page X/Y"
    this.renderLeftPage(pageSlice, unlockedIds, totalPages);

    // 2. Right Page: Large dish preview + title + base checkmarks + 2×4 ingredient circles
    this.renderRightPage(selectedRecipe, unlockedIds);

    // 3. Right Book-Edge Bookmark Ribbons (Classic tab, Doi tab, Close X tab)
    this.renderBookmarkRibbons(state);

    applyScreenPinnedScrollFactor(this.root);
  }

  private renderLeftPage(
    pageSlice: readonly FuchkaRecipeDefinition[],
    unlockedIds: readonly string[],
    totalPages: number,
  ): void {
    // Iconic coral-red swallowtail ribbon banner ("Recipes")
    const ribbonY = BOOK_Y + 58;
    const ribbonG = this.scene.add.graphics();
    const rw = 236;
    const rh = 44;
    const rx = LEFT_PAGE_CX - rw / 2;
    const ry = ribbonY - rh / 2;

    // Soft drop shadow
    ribbonG.fillStyle(COLORS.PLUM_INK, 0.14);
    ribbonG.fillRoundedRect(rx + 2, ry + 5, rw, rh, 6);

    // Ribbon polygon with subtle swallowtail notch on both sides
    ribbonG.fillStyle(0xe85a50, 1);
    ribbonG.beginPath();
    ribbonG.moveTo(rx - 14, ry);
    ribbonG.lineTo(rx + rw + 14, ry);
    ribbonG.lineTo(rx + rw + 2, ry + rh / 2);
    ribbonG.lineTo(rx + rw + 14, ry + rh);
    ribbonG.lineTo(rx - 14, ry + rh);
    ribbonG.lineTo(rx - 2, ry + rh / 2);
    ribbonG.closePath();
    ribbonG.fillPath();

    // Inner bright highlight band
    ribbonG.lineStyle(2, 0xf7a49c, 0.72);
    ribbonG.lineBetween(rx + 6, ry + 6, rx + rw - 6, ry + 6);
    ribbonG.lineBetween(rx + 6, ry + rh - 6, rx + rw - 6, ry + rh - 6);

    // Plum-ink hand-drawn border
    ribbonG.lineStyle(3, COLORS.PLUM_INK, 1);
    ribbonG.beginPath();
    ribbonG.moveTo(rx - 14, ry);
    ribbonG.lineTo(rx + rw + 14, ry);
    ribbonG.lineTo(rx + rw + 2, ry + rh / 2);
    ribbonG.lineTo(rx + rw + 14, ry + rh);
    ribbonG.lineTo(rx - 14, ry + rh);
    ribbonG.lineTo(rx - 2, ry + rh / 2);
    ribbonG.closePath();
    ribbonG.strokePath();

    const bannerLabel =
      this.activeDish === 'doi_fuchka' ? 'Doi Recipes' : 'Recipes';
    const bannerTxt = this.scene.add
      .text(LEFT_PAGE_CX, ribbonY, bannerLabel, {
        fontFamily: FONTS.TITLE,
        fontSize: '23px',
        fontStyle: 'bold',
        color: '#FFFDF7',
        stroke: COLORS.PLUM_INK_HEX,
        strokeThickness: 4,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.dynamicLayer.add([ribbonG, bannerTxt]);

    // 2×3 Circular Dish Medallion Grid (6 slots)
    const cols = [LEFT_PAGE_CX - 126, LEFT_PAGE_CX, LEFT_PAGE_CX + 126];
    const rows = [BOOK_Y + 186, BOOK_Y + 344];

    pageSlice.forEach((recipe, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const cx = cols[col]!;
      const cy = rows[row]!;
      const unlocked = isRecipeUnlocked(
        recipe.id,
        unlockedIds as readonly import('../shop/shopTypes').PlayableIngredientId[],
      );
      const isSelected = recipe.id === this.selectedRecipeId;

      const slotContainer = this.scene.add.container(cx, cy);

      // Selection ring (GPGP mint-green halo around selected unlocked recipe)
      const ringG = this.scene.add.graphics();
      if (isSelected) {
        ringG.fillStyle(unlocked ? 0x62cc86 : 0xcfb99c, 0.24);
        ringG.fillCircle(0, 0, 56);
        ringG.lineStyle(5, unlocked ? 0x5bc27e : 0xb59573, 1);
        ringG.strokeCircle(0, 0, 51);
      }
      slotContainer.add(ringG);

      if (unlocked) {
        // Real top-down miniature FuchkaPlateView matching the exact recipe
        const miniPlate = new FuchkaPlateView(this.scene, {
          x: 0,
          y: 0,
          scale: recipe.dish === 'doi_fuchka' ? 0.245 : 0.265,
          interactive: false,
        });
        miniPlate.setReducedMotion(true);
        miniPlate.syncState(buildPreviewPlateForRecipe(recipe.id), false);
        slotContainer.add(miniPlate);
      } else {
        // Locked parchment stoneware plate silhouette with "?" (matching GPGP reference)
        const lockedG = this.scene.add.graphics();
        lockedG.fillStyle(0xe8e2d8, 1);
        lockedG.fillCircle(0, 0, 48);
        lockedG.lineStyle(2.2, 0xbab0a2, 0.9);
        lockedG.strokeCircle(0, 0, 48);
        lockedG.lineStyle(1.6, 0xd4cbc0, 0.9);
        lockedG.strokeCircle(0, 0, 38);

        const qTxt = this.scene.add
          .text(0, 1, '?', {
            fontFamily: FONTS.TITLE,
            fontSize: '42px',
            fontStyle: 'bold',
            color: '#ABA397',
            resolution: TEXT_RESOLUTION,
          })
          .setOrigin(0.5);
        slotContainer.add([lockedG, qTxt]);
      }

      const shortName = unlocked ? recipe.name.replace(/ Fuchka$/, '') : '???';
      const nameTxt = this.scene.add
        .text(0, 62, shortName, {
          fontFamily: FONTS.TITLE,
          fontSize: '13.5px',
          fontStyle: 'bold',
          color: unlocked ? COLORS.PLUM_INK_HEX : '#7A6768',
          align: 'center',
          wordWrap: { width: 118 },
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5, 0);
      slotContainer.add(nameTxt);

      const hit = this.scene.add
        .zone(0, 8, 114, 134)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      hit.on('pointerover', () => {
        if (!isSelected) slotContainer.setScale(1.04);
      });
      hit.on('pointerout', () => {
        slotContainer.setScale(1);
      });
      hit.on('pointerup', () => {
        uiSound.playTap();
        this.selectedRecipeId = recipe.id;
        if (this.currentState) this.render(this.currentState);
      });

      slotContainer.add(hit);
      this.dynamicLayer.add(slotContainer);
    });

    // Centered "Page X/Y" footer with coral-red active page number
    const footerY = BOOK_Y + BOOK_H - 58;
    const prefix = this.scene.add
      .text(0, 0, 'Page ', {
        fontFamily: FONTS.TITLE,
        fontSize: '17px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const activeNum = this.scene.add
      .text(prefix.width, 0, String(this.currentPage + 1), {
        fontFamily: FONTS.TITLE,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#D94A40',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const suffix = this.scene.add
      .text(prefix.width + activeNum.width, 0, `/${totalPages}`, {
        fontFamily: FONTS.TITLE,
        fontSize: '17px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const totalFooterW = prefix.width + activeNum.width + suffix.width;
    const footerContainer = this.scene.add.container(
      LEFT_PAGE_CX - totalFooterW / 2,
      footerY,
      [prefix, activeNum, suffix],
    );
    this.dynamicLayer.add(footerContainer);
  }

  private renderRightPage(
    recipe: FuchkaRecipeDefinition,
    unlockedIds: readonly string[],
  ): void {
    const unlocked = isRecipeUnlocked(
      recipe.id,
      unlockedIds as readonly import('../shop/shopTypes').PlayableIngredientId[],
    );

    // 1. Top Large Dish Illustration Showcase
    const heroY = BOOK_Y + 132;
    if (unlocked) {
      const heroPlate = new FuchkaPlateView(this.scene, {
        x: RIGHT_PAGE_CX,
        y: heroY,
        scale: recipe.dish === 'doi_fuchka' ? 0.58 : 0.63,
        interactive: false,
      });
      heroPlate.setReducedMotion(true);
      heroPlate.syncState(buildPreviewPlateForRecipe(recipe.id), false);
      this.dynamicLayer.add(heroPlate);
    } else {
      const lockedHeroG = this.scene.add.graphics();
      lockedHeroG.fillStyle(0xeae3d8, 1);
      lockedHeroG.fillCircle(RIGHT_PAGE_CX, heroY, 84);
      lockedHeroG.lineStyle(3, 0xbab0a2, 0.95);
      lockedHeroG.strokeCircle(RIGHT_PAGE_CX, heroY, 84);
      lockedHeroG.lineStyle(2, 0xd4cbc0, 0.9);
      lockedHeroG.strokeCircle(RIGHT_PAGE_CX, heroY, 68);
      const qTxt = this.scene.add
        .text(RIGHT_PAGE_CX, heroY + 2, '?', {
          fontFamily: FONTS.TITLE,
          fontSize: '64px',
          fontStyle: 'bold',
          color: '#ABA397',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      this.dynamicLayer.add([lockedHeroG, qTxt]);
    }

    // 2. Recipe Title + Coral Horizontal Divider
    const titleY = BOOK_Y + 258;
    const titleTxt = this.scene.add
      .text(RIGHT_PAGE_CX, titleY, unlocked ? recipe.name : '???', {
        fontFamily: FONTS.TITLE,
        fontSize: '23px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const dividerG = this.scene.add.graphics();
    dividerG.lineStyle(2.4, 0xd9928a, 0.92);
    dividerG.lineBetween(
      RIGHT_PAGE_CX - 144,
      titleY + 22,
      RIGHT_PAGE_CX + 144,
      titleY + 22,
    );
    this.dynamicLayer.add([titleTxt, dividerG]);

    if (!unlocked) {
      // Honest unlock requirement note for locked recipes
      const keyDef = recipe.keyIngredient
        ? INGREDIENT_CATALOG_BY_ID[recipe.keyIngredient]
        : null;
      const unlockLine = keyDef
        ? `Unlock ${keyDef.name} in the After-Hours Ingredients Shop\n(Available Day ${keyDef.unlockRequirement?.minDay ?? 1} · ${formatTaka(keyDef.unlockCost)})`
        : 'Unlock more ingredients in the After-Hours Shop to discover this recipe.';

      const hintTxt = this.scene.add
        .text(RIGHT_PAGE_CX, titleY + 76, unlockLine, {
          fontFamily: FONTS.UI,
          fontSize: '14px',
          fontStyle: '700',
          color: '#7A5B5D',
          align: 'center',
          wordWrap: { width: 310 },
          lineSpacing: 6,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      this.dynamicLayer.add(hintTxt);
      return;
    }

    const detail = getRecipeBookDetailSpec(recipe.id);

    // 3. Base Ingredients Checkmark Row ("Aloo-Chola ✓    Tamarind Tok ✓" / "Sweet Doi ✓")
    const checksY = titleY + 48;
    const checkItems = detail.baseChecks.map((check) => {
      const lbl = this.scene.add
        .text(0, checksY, check.label, {
          fontFamily: FONTS.TITLE,
          fontSize: '16px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);
      return { lbl, itemW: lbl.width + 8 + 24 };
    });
    const pairGap = 28;
    const totalChecksW =
      checkItems.reduce((sum, item) => sum + item.itemW, 0) +
      Math.max(0, checkItems.length - 1) * pairGap;
    let cursorX = RIGHT_PAGE_CX - totalChecksW / 2;
    for (const item of checkItems) {
      item.lbl.setX(cursorX);
      const checkMark = this.drawChunkyCheckmark(
        cursorX + item.lbl.width + 18,
        checksY,
      );
      this.dynamicLayer.add([item.lbl, checkMark]);
      cursorX += item.itemW + pairGap;
    }

    // 4. 2×4 Circular Ingredient Medallions Grid (8 slots — solid blush ring when filled, dashed when empty)
    const slotCols = [
      RIGHT_PAGE_CX - 120,
      RIGHT_PAGE_CX - 40,
      RIGHT_PAGE_CX + 40,
      RIGHT_PAGE_CX + 120,
    ];
    const slotRows = [titleY + 114, titleY + 196];
    const slotR = 29;

    for (let i = 0; i < DETAIL_SLOT_COUNT; i += 1) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const sx = slotCols[col]!;
      const sy = slotRows[row]!;
      const slot = detail.ingredientSlots[i];

      const sg = this.scene.add.graphics();
      if (slot) {
        sg.fillStyle(0xfffdf9, 1);
        sg.fillCircle(sx, sy, slotR);
        sg.lineStyle(2.2, 0xd8888d, 0.95);
        sg.strokeCircle(sx, sy, slotR);
        this.dynamicLayer.add(sg);

        const icon = this.scene.add.image(sx, sy, slot.textureKey);
        const maxDim = 40;
        const sc = Math.min(maxDim / icon.width, maxDim / icon.height);
        icon.setScale(sc);

        const cap = this.scene.add
          .text(sx, sy + slotR + 10, slot.label, {
            fontFamily: FONTS.UI,
            fontSize: '9.8px',
            fontStyle: '700',
            color: '#6E5154',
            resolution: TEXT_RESOLUTION,
          })
          .setOrigin(0.5);

        this.dynamicLayer.add([icon, cap]);
      } else {
        this.drawDashedCircle(sg, sx, sy, slotR, 0xe5a5aa, 14);
        this.dynamicLayer.add(sg);
      }
    }

    // Quiet menu bonus footnote tucked neatly at bottom right if specialty recipe
    if (recipe.menuBonus > 0) {
      const bonusTxt = this.scene.add
        .text(
          RIGHT_PAGE_CX,
          BOOK_Y + BOOK_H - 42,
          `Specialty Menu Bonus: +${formatTaka(recipe.menuBonus)} per plate`,
          {
            fontFamily: FONTS.UI,
            fontSize: '11.5px',
            fontStyle: '700',
            color: '#4B8242',
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(0.5);
      this.dynamicLayer.add(bonusTxt);
    }
  }

  private renderBookmarkRibbons(state: RestaurantState): void {
    const edgeX = BOOK_X + BOOK_W - 22;

    // Ribbon 1: Lavender — Classic Fuchka Recipes
    this.dynamicLayer.add(
      this.createBookmarkRibbon(
        edgeX,
        BOOK_Y + 86,
        0xbe82e3,
        0x9d60c4,
        this.activeDish === 'classic_fuchka',
        'classic',
        () => {
          if (this.activeDish === 'classic_fuchka') return;
          uiSound.playTap();
          this.activeDish = 'classic_fuchka';
          this.currentPage = 0;
          this.ensureSelectedOnCurrentPage();
          this.render(state);
        },
      ),
    );

    // Ribbon 2: Warm Peach — Doi Fuchka Recipes
    this.dynamicLayer.add(
      this.createBookmarkRibbon(
        edgeX,
        BOOK_Y + 154,
        0xf2a77c,
        0xd48358,
        this.activeDish === 'doi_fuchka',
        'doi',
        () => {
          if (this.activeDish === 'doi_fuchka') return;
          uiSound.playTap();
          this.activeDish = 'doi_fuchka';
          this.currentPage = 0;
          this.ensureSelectedOnCurrentPage();
          this.render(state);
        },
      ),
    );

    // Bottom Close Ribbon: Coral-Red "✕"
    this.dynamicLayer.add(
      this.createBookmarkRibbon(
        edgeX,
        BOOK_Y + BOOK_H - 86,
        0xe56862,
        0xc34742,
        false,
        'close',
        () => {
          uiSound.playTap();
          this.callbacks.onClose();
        },
      ),
    );
  }

  private createBookmarkRibbon(
    x: number,
    y: number,
    fillColor: number,
    shadowColor: number,
    isActive: boolean,
    iconKind: 'classic' | 'doi' | 'close',
    onClick: () => void,
  ): Phaser.GameObjects.Container {
    const w = isActive ? 74 : 64;
    const h = 48;
    const container = this.scene.add.container(x, y);

    const g = this.scene.add.graphics();
    // Subtle fold shadow
    g.fillStyle(shadowColor, 1);
    g.fillRoundedRect(-4, -h / 2 + 4, w - 6, h - 2, 6);

    // Swallowtail bookmark ribbon body
    g.fillStyle(fillColor, 1);
    g.beginPath();
    g.moveTo(-4, -h / 2);
    g.lineTo(w, -h / 2);
    g.lineTo(w - 14, 0);
    g.lineTo(w, h / 2);
    g.lineTo(-4, h / 2);
    g.closePath();
    g.fillPath();

    g.lineStyle(3, COLORS.PLUM_INK, 1);
    g.beginPath();
    g.moveTo(-4, -h / 2);
    g.lineTo(w, -h / 2);
    g.lineTo(w - 14, 0);
    g.lineTo(w, h / 2);
    g.lineTo(-4, h / 2);
    g.closePath();
    g.strokePath();

    container.add(g);

    const iconCx = w * 0.42;
    if (iconKind === 'close') {
      const xTxt = this.scene.add
        .text(iconCx - 2, -1, '✕', {
          fontFamily: FONTS.TITLE,
          fontSize: '22px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      container.add(xTxt);
    } else if (iconKind === 'classic') {
      // Minimal hand-drawn crisp fuchka bowl icon
      const ic = this.scene.add.graphics();
      ic.fillStyle(0xfffdf7, 1);
      ic.fillCircle(iconCx - 2, 0, 12);
      ic.lineStyle(2.2, COLORS.PLUM_INK, 0.95);
      ic.strokeCircle(iconCx - 2, 0, 12);
      ic.fillStyle(fillColor, 1);
      ic.fillCircle(iconCx - 2, -3, 5);
      container.add(ic);
    } else {
      // Minimal hand-drawn oval Doi platter icon
      const ic = this.scene.add.graphics();
      ic.fillStyle(0xfffdf7, 1);
      ic.fillEllipse(iconCx - 2, 1, 26, 17);
      ic.lineStyle(2.2, COLORS.PLUM_INK, 0.95);
      ic.strokeEllipse(iconCx - 2, 1, 26, 17);
      ic.fillStyle(fillColor, 1);
      ic.fillCircle(iconCx - 7, 1, 3);
      ic.fillCircle(iconCx + 3, 1, 3);
      container.add(ic);
    }

    const hit = this.scene.add
      .zone(w / 2, 0, w + 12, h + 10)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    hit.on('pointerover', () => container.setX(x + 4));
    hit.on('pointerout', () => container.setX(x));
    hit.on('pointerup', onClick);

    container.add(hit);
    return container;
  }

  private createPageArrow(
    x: number,
    y: number,
    dir: 'left' | 'right',
    onClick: () => void,
  ): Phaser.GameObjects.Container {
    const container = this.scene.add.container(x, y);
    const s = dir === 'left' ? -1 : 1;

    const g = this.scene.add.graphics();
    // Soft shadow
    g.fillStyle(0x13081a, 0.32);
    g.beginPath();
    g.moveTo(s * -24, -10 + 4);
    g.lineTo(s * 0, -10 + 4);
    g.lineTo(s * 0, -24 + 4);
    g.lineTo(s * 28, 0 + 4);
    g.lineTo(s * 0, 24 + 4);
    g.lineTo(s * 0, 10 + 4);
    g.lineTo(s * -24, 10 + 4);
    g.closePath();
    g.fillPath();

    // Chunky sky-blue hand-drawn arrow matching GPGP
    g.fillStyle(0x88dcf8, 1);
    g.beginPath();
    g.moveTo(s * -24, -10);
    g.lineTo(s * 0, -10);
    g.lineTo(s * 0, -24);
    g.lineTo(s * 28, 0);
    g.lineTo(s * 0, 24);
    g.lineTo(s * 0, 10);
    g.lineTo(s * -24, 10);
    g.closePath();
    g.fillPath();

    g.lineStyle(3.2, COLORS.PLUM_INK, 1);
    g.beginPath();
    g.moveTo(s * -24, -10);
    g.lineTo(s * 0, -10);
    g.lineTo(s * 0, -24);
    g.lineTo(s * 28, 0);
    g.lineTo(s * 0, 24);
    g.lineTo(s * 0, 10);
    g.lineTo(s * -24, 10);
    g.closePath();
    g.strokePath();

    const hit = this.scene.add
      .zone(0, 0, 68, 64)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    hit.on('pointerover', () => {
      if (container.alpha > 0.5) container.setScale(1.08);
    });
    hit.on('pointerout', () => container.setScale(1));
    hit.on('pointerup', onClick);

    container.add([g, hit]);
    return container;
  }

  private drawChunkyCheckmark(
    x: number,
    y: number,
  ): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    // Chunky olive-green hand-drawn checkmark matching GPGP's Sauce ✓ Cheese ✓
    g.lineStyle(9, COLORS.PLUM_INK, 1);
    g.beginPath();
    g.moveTo(x - 10, y + 1);
    g.lineTo(x - 2, y + 9);
    g.lineTo(x + 13, y - 9);
    g.strokePath();

    g.lineStyle(4.6, 0xa2d959, 1);
    g.beginPath();
    g.moveTo(x - 10, y + 1);
    g.lineTo(x - 2, y + 9);
    g.lineTo(x + 13, y - 9);
    g.strokePath();

    return g;
  }

  private drawDashedCircle(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    radius: number,
    color: number,
    segments: number,
  ): void {
    g.lineStyle(2, color, 0.9);
    const step = (Math.PI * 2) / segments;
    for (let i = 0; i < segments; i += 1) {
      const a1 = i * step;
      const a2 = a1 + step * 0.52;
      g.beginPath();
      g.arc(cx, cy, radius, a1, a2, false);
      g.strokePath();
    }
  }
}
