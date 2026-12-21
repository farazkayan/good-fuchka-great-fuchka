import Phaser from 'phaser';
import type {
  AtlasCellCrop,
  CustomizationCategoryId,
  CustomizationItemDef,
  CustomizationSurfaceType,
  RestaurantLayoutData,
} from './customizationTypes';
import type { ExteriorBackdropSelection } from './exteriorResolver';
import {
  getCatalogItemById,
  getCatalogItemsForCategory,
  RESTAURANT_CATALOG,
  STRUCTURAL_GLASS_SHEEN_ASSET,
  STRUCTURAL_SHELL_ASSET,
  SURFACE_MASK_URLS,
} from './restaurantCatalog';

const MAX_SPRITE_CACHE_DIM = 512;
const MATERIAL_SAMPLE_SIZE = 512;

/**
 * Cropped foreground counter slab bounds inside native 2720x1530 `counter_slab_oak_default.png`
 * matching our derived 1280x218 `counter_finish_mask.png` exactly.
 */
export const COUNTER_CROP_NATIVE = {
  sx: 0,
  sy: 536,
  sw: 2720,
  sh: 463,
  dw: 1280,
  dh: 218,
} as const;

export const STRUCTURAL_TEXTURE_KEYS = {
  SHELL: 'rc_struct_interior_shell',
  GLASS_SHEEN: 'rc_struct_window_glass_sheen',
  COUNTER_SLAB_DEFAULT: 'rc_struct_counter_slab_oak',
} as const;

export const MASK_TEXTURE_KEYS: Readonly<Record<CustomizationSurfaceType, string>> = {
  wall: 'rc_mask_wall_plaster',
  floor: 'rc_mask_floor_surface',
  counter: 'rc_mask_counter_finish',
};

export function getItemTextureKey(item: CustomizationItemDef): string {
  if (item.id === 'counter_slab_oak_default') {
    return STRUCTURAL_TEXTURE_KEYS.COUNTER_SLAB_DEFAULT;
  }
  if (item.atlasCell) {
    return `rc_atlas_item_${item.id}`;
  }
  if (item.surfaceType) {
    return `rc_material_${item.id}`;
  }
  return `rc_sprite_${item.id}`;
}

/**
 * Lazy on-demand image & Phaser texture loader for Task 017 restaurant customisation.
 * - Never loads the entire 128 MB master collection at startup.
 * - Deduplicates in-flight fetches & Phaser textures per URL/key.
 * - Auto-trims transparent padding on individual sprites & atlas cells (respecting
 *   `safeTopPadPx` for top-edge hanging cords) so furniture/plants ground cleanly
 *   and GPU memory stays lean.
 * - Fails gracefully per optional asset so one missing file never breaks the shop.
 */
export class RestaurantAssetLoader {
  private readonly scene: Phaser.Scene;
  private readonly rawImages = new Map<string, HTMLImageElement>();
  private readonly inflightImages = new Map<string, Promise<HTMLImageElement | null>>();
  private readonly failedUrls = new Set<string>();
  private readonly readyTextureKeys = new Set<string>();

  public constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public hasTexture(key: string): boolean {
    return this.readyTextureKeys.has(key) || this.scene.textures.exists(key);
  }

  public getRawImage(url: string): HTMLImageElement | null {
    return this.rawImages.get(url) ?? null;
  }

  public loadHtmlImage(url: string): Promise<HTMLImageElement | null> {
    const cached = this.rawImages.get(url);
    if (cached) {
      return Promise.resolve(cached);
    }
    if (this.failedUrls.has(url)) {
      return Promise.resolve(null);
    }
    const existing = this.inflightImages.get(url);
    if (existing) {
      return existing;
    }

    const promise = new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        this.rawImages.set(url, img);
        this.inflightImages.delete(url);
        resolve(img);
      };
      img.onerror = () => {
        this.failedUrls.add(url);
        this.inflightImages.delete(url);
        resolve(null);
      };
      img.src = url;
    });

    this.inflightImages.set(url, promise);
    return promise;
  }

  /**
   * Loads core architectural shell, glass sheen, cropped default oak counter,
   * and surface masks needed to compose the Maple Row restaurant.
   */
  public async ensureStructuralAssets(): Promise<void> {
    const [shellImg, glassImg, counterImg] = await Promise.all([
      this.loadHtmlImage(STRUCTURAL_SHELL_ASSET.publicUrl),
      this.loadHtmlImage(STRUCTURAL_GLASS_SHEEN_ASSET.publicUrl),
      this.loadHtmlImage('/assets/restaurant/architecture/counter_slab_oak_default.png'),
      this.loadHtmlImage(SURFACE_MASK_URLS.wall),
      this.loadHtmlImage(SURFACE_MASK_URLS.floor),
      this.loadHtmlImage(SURFACE_MASK_URLS.counter),
    ]);

    if (shellImg) {
      this.registerScaledCanvasTexture(
        STRUCTURAL_TEXTURE_KEYS.SHELL,
        shellImg,
        1280,
        720,
      );
    }
    if (glassImg) {
      this.registerScaledCanvasTexture(
        STRUCTURAL_TEXTURE_KEYS.GLASS_SHEEN,
        glassImg,
        1280,
        720,
      );
    }
    if (counterImg) {
      this.registerCroppedCanvasTexture(
        STRUCTURAL_TEXTURE_KEYS.COUNTER_SLAB_DEFAULT,
        counterImg,
        COUNTER_CROP_NATIVE.sx,
        COUNTER_CROP_NATIVE.sy,
        COUNTER_CROP_NATIVE.sw,
        COUNTER_CROP_NATIVE.sh,
        COUNTER_CROP_NATIVE.dw,
        COUNTER_CROP_NATIVE.dh,
      );
    }
  }

  public async ensureExteriorLoaded(
    exterior: ExteriorBackdropSelection,
  ): Promise<string | null> {
    if (this.hasTexture(exterior.textureKey)) {
      return exterior.textureKey;
    }
    const img = await this.loadHtmlImage(exterior.publicUrl);
    if (!img) {
      return null;
    }
    this.registerScaledCanvasTexture(exterior.textureKey, img, 1280, 720);
    return exterior.textureKey;
  }

  /**
   * Ensures all textures required to render a layout (surfaces + equipped anchors) are ready.
   */
  public async ensureLayoutAssets(layout: RestaurantLayoutData): Promise<void> {
    const itemIds = new Set<string>([
      layout.surfaces.wall,
      layout.surfaces.floor,
      layout.surfaces.counter,
    ]);
    for (const itemId of Object.values(layout.anchors)) {
      if (itemId) itemIds.add(itemId);
    }
    await Promise.all(Array.from(itemIds).map((id) => this.ensureItemLoaded(id)));
  }

  /**
   * Lazy-loads textures for a category when the player opens it in the decoration catalogue.
   */
  public async preloadCategory(
    category: CustomizationCategoryId,
  ): Promise<void> {
    const items = getCatalogItemsForCategory(category);
    // Deduplicate underlying URLs (especially important for 16-item atlases!)
    const uniqueUrls = new Set<string>();
    for (const item of items) {
      uniqueUrls.add(item.publicUrl);
    }
    await Promise.all(Array.from(uniqueUrls).map((url) => this.loadHtmlImage(url)));
  }

  /**
   * Loads and registers the Phaser texture (or material image) for a single catalogue item.
   */
  public async ensureItemLoaded(itemId: string): Promise<string | null> {
    const item = getCatalogItemById(itemId);
    if (!item) return null;

    if (item.id === 'counter_slab_oak_default') {
      await this.ensureStructuralAssets();
      return STRUCTURAL_TEXTURE_KEYS.COUNTER_SLAB_DEFAULT;
    }

    const key = getItemTextureKey(item);
    if (this.hasTexture(key)) {
      return key;
    }

    const img = await this.loadHtmlImage(item.publicUrl);
    if (!img) {
      return null;
    }

    if (item.surfaceType) {
      // Material textures are consumed directly by SurfaceCompositor at 512x512
      this.registerScaledCanvasTexture(
        key,
        img,
        MATERIAL_SAMPLE_SIZE,
        MATERIAL_SAMPLE_SIZE,
      );
      return key;
    }

    if (item.atlasCell) {
      // Extract all cells from this atlas once so browsing atlas items is instantaneous
      this.extractAtlasCellTexture(key, img, item.atlasCell);
      return key;
    }

    this.registerAutoTrimmedSpriteTexture(key, img, MAX_SPRITE_CACHE_DIM);
    return key;
  }

  /**
   * Generates a lightweight data-URL thumbnail for an atlas cell so the DOM catalogue
   * card displays exact crisp artwork without clipping hanging cords or leaking neighboring cells.
   */
  public async getAtlasCellThumbnailDataUrl(itemId: string): Promise<string | null> {
    const item = getCatalogItemById(itemId);
    if (!item?.atlasCell) return null;
    const img = await this.loadHtmlImage(item.atlasCell.atlasUrl);
    if (!img) return null;

    const canvas = this.buildAtlasCellCanvas(img, item.atlasCell);
    return canvas.toDataURL('image/png');
  }

  public getStructuralShellImage(): HTMLImageElement | null {
    return this.getRawImage(STRUCTURAL_SHELL_ASSET.publicUrl);
  }

  public getCounterSlabDefaultImage(): HTMLImageElement | null {
    return this.getRawImage('/assets/restaurant/architecture/counter_slab_oak_default.png');
  }

  public getMaskImage(surface: CustomizationSurfaceType): HTMLImageElement | null {
    return this.getRawImage(SURFACE_MASK_URLS[surface]);
  }

  public getMaterialImage(itemId: string): HTMLImageElement | null {
    const item = getCatalogItemById(itemId);
    if (!item) return null;
    return this.getRawImage(item.publicUrl);
  }

  public preloadAllAtlasCellsIfLoaded(atlasUrl: string): void {
    const img = this.rawImages.get(atlasUrl);
    if (!img) return;
    for (const item of RESTAURANT_CATALOG) {
      if (item.atlasCell && item.atlasCell.atlasUrl === atlasUrl) {
        const key = getItemTextureKey(item);
        if (!this.hasTexture(key)) {
          this.extractAtlasCellTexture(key, img, item.atlasCell);
        }
      }
    }
  }

  private registerScaledCanvasTexture(
    key: string,
    img: HTMLImageElement,
    width: number,
    height: number,
  ): void {
    if (!this.scene.sys || this.scene.textures.exists(key)) {
      this.readyTextureKeys.add(key);
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);
    this.scene.textures.addCanvas(key, canvas);
    this.readyTextureKeys.add(key);
  }

  private registerCroppedCanvasTexture(
    key: string,
    img: HTMLImageElement,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dw: number,
    dh: number,
  ): void {
    if (!this.scene.sys || this.scene.textures.exists(key)) {
      this.readyTextureKeys.add(key);
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
    this.scene.textures.addCanvas(key, canvas);
    this.readyTextureKeys.add(key);
  }

  private registerAutoTrimmedSpriteTexture(
    key: string,
    img: HTMLImageElement,
    maxDim: number,
  ): void {
    if (!this.scene.sys || this.scene.textures.exists(key)) {
      this.readyTextureKeys.add(key);
      return;
    }
    // Downscale first to inspect alpha bounding box quickly (~1ms)
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const sw = Math.max(1, Math.round(img.naturalWidth * scale));
    const sh = Math.max(1, Math.round(img.naturalHeight * scale));

    const temp = document.createElement('canvas');
    temp.width = sw;
    temp.height = sh;
    const tctx = temp.getContext('2d', { willReadFrequently: true });
    if (!tctx) return;
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(img, 0, 0, sw, sh);

    const { data } = tctx.getImageData(0, 0, sw, sh);
    let minX = sw;
    let minY = sh;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        if (data[(y * sw + x) * 4 + 3]! > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX <= minX || maxY <= minY) {
      this.scene.textures.addCanvas(key, temp);
      this.readyTextureKeys.add(key);
      return;
    }

    const pad = 4;
    const cx = Math.max(0, minX - pad);
    const cy = Math.max(0, minY - pad);
    const cw = Math.min(sw - cx, maxX - minX + 1 + pad * 2);
    const ch = Math.min(sh - cy, maxY - minY + 1 + pad * 2);

    const trimmed = document.createElement('canvas');
    trimmed.width = cw;
    trimmed.height = ch;
    const ctx = trimmed.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(temp, cx, cy, cw, ch, 0, 0, cw, ch);

    this.scene.textures.addCanvas(key, trimmed);
    this.readyTextureKeys.add(key);
  }

  private buildAtlasCellCanvas(
    img: HTMLImageElement,
    cell: AtlasCellCrop,
  ): HTMLCanvasElement {
    // Respect manifest localBounds + safeTopPadPx so top-border hanging cords never clip
    const extraTop = cell.safeTopPadPx;
    const sx = Math.max(0, cell.x + Math.max(0, cell.localBounds.x - 2));
    const sy = Math.max(
      0,
      cell.y + Math.max(0, cell.localBounds.y - 2) - extraTop,
    );
    const sw = Math.min(
      img.naturalWidth - sx,
      cell.localBounds.width + 4,
    );
    const sh = Math.min(
      img.naturalHeight - sy,
      cell.localBounds.height + 4 + extraTop,
    );

    const pad = 4;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(16, Math.round(sw + pad * 2));
    canvas.height = Math.max(16, Math.round(sh + pad * 2));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, sw, sh, pad, pad, sw, sh);
    }
    return canvas;
  }

  private extractAtlasCellTexture(
    key: string,
    img: HTMLImageElement,
    cell: AtlasCellCrop,
  ): void {
    if (!this.scene.sys || this.scene.textures.exists(key)) {
      this.readyTextureKeys.add(key);
      return;
    }
    const canvas = this.buildAtlasCellCanvas(img, cell);
    this.scene.textures.addCanvas(key, canvas);
    this.readyTextureKeys.add(key);
  }
}
