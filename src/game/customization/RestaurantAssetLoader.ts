import Phaser from 'phaser';
import type {
  AtlasCellCrop,
  CustomizationCategoryId,
  CustomizationItemDef,
  CustomizationSurfaceType,
  RestaurantLayoutData,
  RuntimeCropPart,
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
 * Full-width continuous central oak plank crop inside native 2720x1530
 * `counter_slab_oak_default.png`, matching our derived 1280x104
 * `counter_finish_mask.png` pixel-for-pixel (zero side corner gaps).
 */
export const COUNTER_CROP_NATIVE = {
  sx: 460,
  sy: 556,
  sw: 1800,
  sh: 420,
  dw: 1280,
  dh: 104,
} as const;

/**
 * Hand-painted recessed wood wainscoting panel inside `interior_shell_master.png`
 * (native 2720x1530) used to compose the cohesive watercolor-illustrated wood
 * cabinet front face directly beneath the full-width counter slab.
 */
export const COUNTER_CABINET_PANEL_NATIVE = {
  sx: 1286,
  sy: 1122,
  sw: 516,
  sh: 100,
  dw: 1280,
  dh: 68,
} as const;

export const STRUCTURAL_TEXTURE_KEYS = {
  SHELL: 'rc_struct_interior_shell',
  GLASS_SHEEN: 'rc_struct_window_glass_sheen',
  COUNTER_SLAB_DEFAULT: 'rc_struct_counter_slab_oak',
  COUNTER_CABINET_BASE: 'rc_struct_counter_cabinet_oak',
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
  if (item.runtimeCropPart) {
    return `rc_crop_${item.runtimeCropPart}_${item.id}`;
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
 * - Never loads the entire master collection at startup.
 * - Derives edge-to-edge oak counter worktop, watercolor-illustrated cabinet front
 *   panelling, and 2D-connected-component isolated default bistro table/chair sprites
 *   purely at runtime without modifying any original master asset.
 */
export class RestaurantAssetLoader {
  private readonly scene: Phaser.Scene;
  private readonly rawImages = new Map<string, HTMLImageElement>();
  private readonly inflightImages = new Map<string, Promise<HTMLImageElement | null>>();
  private readonly failedUrls = new Set<string>();
  private readonly readyTextureKeys = new Set<string>();
  private counterCabinetBaseCanvas: HTMLCanvasElement | null = null;
  private readonly runtimeCropCanvasCache = new Map<string, HTMLCanvasElement>();

  public constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public hasTexture(key: string): boolean {
    return this.readyTextureKeys.has(key) || this.scene.textures.exists(key);
  }

  public getRawImage(url: string): HTMLImageElement | null {
    return this.rawImages.get(url) ?? null;
  }

  public getCounterCabinetBaseCanvas(): HTMLCanvasElement | null {
    return this.counterCabinetBaseCanvas;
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
   * Loads core architectural shell, glass sheen, full-width oak counter,
   * watercolor-illustrated cabinet front panelling, and surface masks.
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
      this.ensureCounterCabinetBaseTexture(shellImg);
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

  public async preloadCategory(
    category: CustomizationCategoryId,
  ): Promise<void> {
    const items = getCatalogItemsForCategory(category);
    const uniqueUrls = new Set<string>();
    for (const item of items) {
      uniqueUrls.add(item.publicUrl);
    }
    await Promise.all(Array.from(uniqueUrls).map((url) => this.loadHtmlImage(url)));
  }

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
      this.registerScaledCanvasTexture(
        key,
        img,
        MATERIAL_SAMPLE_SIZE,
        MATERIAL_SAMPLE_SIZE,
      );
      return key;
    }

    if (item.runtimeCropPart) {
      const partCanvas = this.extractBistroComponentCanvas(
        img,
        item.runtimeCropPart,
      );
      if (partCanvas && this.scene.sys && !this.scene.textures.exists(key)) {
        this.scene.textures.addCanvas(key, partCanvas);
      }
      this.readyTextureKeys.add(key);
      return key;
    }

    if (item.atlasCell) {
      this.extractAtlasCellTexture(key, img, item.atlasCell);
      return key;
    }

    this.registerAutoTrimmedSpriteTexture(key, img, MAX_SPRITE_CACHE_DIM);
    return key;
  }

  /**
   * Generates a crisp data-URL thumbnail for atlas cells OR runtime-cropped items
   * (such as the isolated default oak table & isolated default oak chair).
   */
  public async getItemThumbnailDataUrl(itemId: string): Promise<string | null> {
    const item = getCatalogItemById(itemId);
    if (!item) return null;
    if (item.atlasCell) {
      const img = await this.loadHtmlImage(item.atlasCell.atlasUrl);
      if (!img) return null;
      return this.buildAtlasCellCanvas(img, item.atlasCell).toDataURL('image/png');
    }
    if (item.runtimeCropPart) {
      const img = await this.loadHtmlImage(item.publicUrl);
      if (!img) return null;
      const part = this.extractBistroComponentCanvas(img, item.runtimeCropPart);
      return part ? part.toDataURL('image/png') : null;
    }
    return null;
  }

  public getAtlasCellThumbnailDataUrl(itemId: string): Promise<string | null> {
    return this.getItemThumbnailDataUrl(itemId);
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

  /**
   * Composes a cohesive 1280x68 hand-painted watercolor wood cabinet front face
   * directly from `interior_shell_master.png`'s own recessed oak wainscoting panels,
   * tiled cleanly into 4 proportional bays with a soft under-counter overhang shadow.
   */
  private ensureCounterCabinetBaseTexture(shellImg: HTMLImageElement): void {
    if (
      this.counterCabinetBaseCanvas &&
      this.hasTexture(STRUCTURAL_TEXTURE_KEYS.COUNTER_CABINET_BASE)
    ) {
      return;
    }

    const { sx, sy, sw, sh, dw, dh } = COUNTER_CABINET_PANEL_NATIVE;
    const canvas = document.createElement('canvas');
    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Tile 4 matched recessed wainscoting panels edge-to-edge across 1280px (320px per bay),
    // alternating subtle horizontal flips so wood grain & watercolor washes look genuinely hand-painted.
    const bayCount = 4;
    const bayW = dw / bayCount;
    for (let i = 0; i < bayCount; i++) {
      ctx.save();
      const bx = i * bayW;
      if (i % 2 === 1) {
        ctx.translate(bx + bayW, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(shellImg, sx, sy, sw, sh, 0, 0, bayW + 1, dh);
      } else {
        ctx.drawImage(shellImg, sx, sy, sw, sh, bx, 0, bayW + 1, dh);
      }
      ctx.restore();
    }

    // Soft cast shadow directly beneath the counter slab lip for natural depth
    const underShadow = ctx.createLinearGradient(0, 0, 0, 18);
    underShadow.addColorStop(0, 'rgba(42, 22, 16, 0.56)');
    underShadow.addColorStop(0.55, 'rgba(42, 22, 16, 0.18)');
    underShadow.addColorStop(1, 'rgba(42, 22, 16, 0)');
    ctx.fillStyle = underShadow;
    ctx.fillRect(0, 0, dw, 18);

    // Subtle painterly vertical cabinet joinery dividers between the 4 bays
    for (let i = 1; i < bayCount; i++) {
      const seamX = Math.round(i * bayW);
      ctx.fillStyle = 'rgba(54, 29, 20, 0.36)';
      ctx.fillRect(seamX - 1, 0, 3, dh);
      ctx.fillStyle = 'rgba(235, 196, 148, 0.16)';
      ctx.fillRect(seamX + 2, 4, 2, dh - 8);
    }

    this.counterCabinetBaseCanvas = canvas;
    if (
      this.scene.sys &&
      !this.scene.textures.exists(STRUCTURAL_TEXTURE_KEYS.COUNTER_CABINET_BASE)
    ) {
      this.scene.textures.addCanvas(
        STRUCTURAL_TEXTURE_KEYS.COUNTER_CABINET_BASE,
        canvas,
      );
    }
    this.readyTextureKeys.add(STRUCTURAL_TEXTURE_KEYS.COUNTER_CABINET_BASE);
  }

  /**
   * Non-destructive 2D connected-component extraction on `furniture_bistro_default.png`.
   * Separates the 3 cleanly disconnected pixel islands (Left Chair, Center Round Table,
   * Right Chair) with zero stray leg pixels even though their X spans overlap slightly.
   */
  private extractBistroComponentCanvas(
    img: HTMLImageElement,
    part: RuntimeCropPart,
  ): HTMLCanvasElement | null {
    const cached = this.runtimeCropCanvasCache.get(part);
    if (cached) return cached;

    const size = 512;
    const temp = document.createElement('canvas');
    temp.width = size;
    temp.height = size;
    const tctx = temp.getContext('2d', { willReadFrequently: true });
    if (!tctx) return null;
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(img, 0, 0, size, size);

    const imgData = tctx.getImageData(0, 0, size, size);
    const data = imgData.data;

    const labels = new Int32Array(size * size);
    const queue = new Int32Array(size * size);
    interface CompInfo {
      readonly id: number;
      readonly area: number;
      readonly cx: number;
      readonly minX: number;
      readonly maxX: number;
      readonly minY: number;
      readonly maxY: number;
    }
    const components: CompInfo[] = [];
    let nextLabel = 0;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const start = y * size + x;
        if (labels[start] !== 0 || data[start * 4 + 3]! <= 24) continue;

        nextLabel += 1;
        let head = 0;
        let tail = 0;
        queue[tail++] = start;
        labels[start] = nextLabel;

        let sumX = 0;
        let minX = x;
        let maxX = x;
        let minY = y;
        let maxY = y;

        while (head < tail) {
          const idx = queue[head++]!;
          const px = idx % size;
          const py = (idx - px) / size;
          sumX += px;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;

          if (px > 0 && labels[idx - 1] === 0 && data[(idx - 1) * 4 + 3]! > 24) {
            labels[idx - 1] = nextLabel;
            queue[tail++] = idx - 1;
          }
          if (px < size - 1 && labels[idx + 1] === 0 && data[(idx + 1) * 4 + 3]! > 24) {
            labels[idx + 1] = nextLabel;
            queue[tail++] = idx + 1;
          }
          if (py > 0 && labels[idx - size] === 0 && data[(idx - size) * 4 + 3]! > 24) {
            labels[idx - size] = nextLabel;
            queue[tail++] = idx - size;
          }
          if (py < size - 1 && labels[idx + size] === 0 && data[(idx + size) * 4 + 3]! > 24) {
            labels[idx + size] = nextLabel;
            queue[tail++] = idx + size;
          }
        }

        if (tail > 4000) {
          components.push({
            id: nextLabel,
            area: tail,
            cx: sumX / tail,
            minX,
            maxX,
            minY,
            maxY,
          });
        }
      }
    }

    // Sort top 3 major islands left-to-right: [0]=Left Chair, [1]=Center Round Table, [2]=Right Chair
    components.sort((a, b) => b.area - a.area);
    const topThree = components.slice(0, 3).sort((a, b) => a.cx - b.cx);
    if (topThree.length < 3) {
      return temp;
    }

    const buildCompCanvas = (comp: CompInfo): HTMLCanvasElement => {
      const pad = 4;
      const cw = comp.maxX - comp.minX + 1 + pad * 2;
      const ch = comp.maxY - comp.minY + 1 + pad * 2;
      const out = document.createElement('canvas');
      out.width = cw;
      out.height = ch;
      const octx = out.getContext('2d');
      if (!octx) return out;
      const outImg = octx.createImageData(cw, ch);
      const od = outImg.data;

      for (let py = comp.minY; py <= comp.maxY; py++) {
        for (let px = comp.minX; px <= comp.maxX; px++) {
          const sIdx = py * size + px;
          // Copy pixels of this component plus soft 1px anti-aliased fringe (alpha <= 24) adjacent to it
          const isMember =
            labels[sIdx] === comp.id ||
            (data[sIdx * 4 + 3]! > 0 &&
              data[sIdx * 4 + 3]! <= 24 &&
              ((px > 0 && labels[sIdx - 1] === comp.id) ||
                (px < size - 1 && labels[sIdx + 1] === comp.id) ||
                (py > 0 && labels[sIdx - size] === comp.id) ||
                (py < size - 1 && labels[sIdx + size] === comp.id)));
          if (!isMember) continue;

          const dx = px - comp.minX + pad;
          const dy = py - comp.minY + pad;
          const di = (dy * cw + dx) * 4;
          const si = sIdx * 4;
          od[di] = data[si]!;
          od[di + 1] = data[si + 1]!;
          od[di + 2] = data[si + 2]!;
          od[di + 3] = data[si + 3]!;
        }
      }
      octx.putImageData(outImg, 0, 0);
      return out;
    };

    const chairCanvas = buildCompCanvas(topThree[0]!);
    const tableCanvas = buildCompCanvas(topThree[1]!);
    const rightChairCanvas = buildCompCanvas(topThree[2]!);
    this.runtimeCropCanvasCache.set('bistro_chair', chairCanvas);
    this.runtimeCropCanvasCache.set('bistro_table', tableCanvas);
    this.runtimeCropCanvasCache.set('bistro_chair_right', rightChairCanvas);

    return part === 'bistro_chair' ? chairCanvas : tableCanvas;
  }

  /**
   * Non-destructively registers the artist's native right-facing bistro chair
   * (`topThree[2]` of `furniture_bistro_default.png`) so right-side chairs keep
   * consistent upper-left Maple Row sunlight highlights instead of flipX mirroring.
   */
  public async ensureBistroRightChairTexture(): Promise<string | null> {
    const key = 'rc_crop_bistro_chair_right_default';
    if (this.hasTexture(key)) {
      return key;
    }
    const item = getCatalogItemById('furniture_bistro_default');
    if (!item) return null;
    const img = await this.loadHtmlImage(item.publicUrl);
    if (!img) return null;

    if (!this.runtimeCropCanvasCache.has('bistro_chair_right')) {
      this.extractBistroComponentCanvas(img, 'bistro_table');
    }
    const canvas = this.runtimeCropCanvasCache.get('bistro_chair_right');
    if (!canvas || !this.scene.sys) return null;
    if (!this.scene.textures.exists(key)) {
      this.scene.textures.addCanvas(key, canvas);
    }
    this.readyTextureKeys.add(key);
    return key;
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
