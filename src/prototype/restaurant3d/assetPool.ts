import * as THREE from 'three';
import { estimateTextureMemoryBytes } from './materialCatalog';

export interface TrimmedSpriteTexture {
  readonly texture: THREE.CanvasTexture;
  readonly aspectRatio: number;
  readonly width: number;
  readonly height: number;
}

export interface AtlasCellCrop {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly localBounds?: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
}

/**
 * Lazy cached sprite & atlas pool for the isolated Three.js restaurant prototype.
 * Reuses the existing 48 approved assets under `public/assets/restaurant/` and
 * `public/assets/counter/` without modifying a single original file.
 */
export class PrototypeAssetPool {
  private readonly maxAnisotropy: number;
  private readonly imageCache = new Map<string, HTMLImageElement>();
  private readonly inflightImages = new Map<string, Promise<HTMLImageElement | null>>();
  private readonly tiledTextures = new Map<string, THREE.Texture>();
  private readonly spriteTextures = new Map<string, TrimmedSpriteTexture>();
  private readonly derivedCanvases = new Map<string, HTMLCanvasElement>();
  private totalTextureBytes = 0;

  public constructor(maxAnisotropy: number) {
    this.maxAnisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  }

  public getLoadedTextureCount(): number {
    return this.tiledTextures.size + this.spriteTextures.size;
  }

  public getEstimatedTextureMemoryMB(): number {
    return Number((this.totalTextureBytes / (1024 * 1024)).toFixed(2));
  }

  public loadHtmlImage(url: string): Promise<HTMLImageElement | null> {
    const cached = this.imageCache.get(url);
    if (cached) return Promise.resolve(cached);
    const existing = this.inflightImages.get(url);
    if (existing) return existing;

    const promise = new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.imageCache.set(url, img);
        this.inflightImages.delete(url);
        resolve(img);
      };
      img.onerror = () => {
        this.inflightImages.delete(url);
        resolve(null);
      };
      img.src = url;
    });

    this.inflightImages.set(url, promise);
    return promise;
  }

  public async loadMaterialTexture(
    url: string,
    repeatX: number,
    repeatY: number,
    options?: { readonly repeat?: boolean; readonly maxDim?: number },
  ): Promise<THREE.Texture | null> {
    const repeat = options?.repeat ?? true;
    const maxDim = options?.maxDim ?? 1024;
    const cacheKey = `${url}|${repeat ? 'R' : 'C'}|${repeatX.toFixed(3)}|${repeatY.toFixed(3)}|${maxDim}`;
    const cached = this.tiledTextures.get(cacheKey);
    if (cached) return cached;

    const img = await this.loadHtmlImage(url);
    if (!img) return null;

    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(2, Math.round(img.naturalWidth * scale));
    const h = Math.max(2, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    if (repeat) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    } else {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
    }
    tex.needsUpdate = true;
    this.totalTextureBytes += estimateTextureMemoryBytes(w, h, true);
    this.tiledTextures.set(cacheKey, tex);
    return tex;
  }

  /**
   * Cleanly extracts an individual item from a 4x4 decorative spritesheet atlas
   * (`deco_shop_upgrade_atlas_01.png` or `deco_shop_upgrade_atlas_02.png`) with
   * 3px transparent padding around the exact opaque localBounds to prevent any
   * mipmap/linear-filter bleed from neighbouring cells.
   */
  public async loadAtlasCellSprite(
    atlasUrl: string,
    cellKey: string,
    crop: AtlasCellCrop,
  ): Promise<TrimmedSpriteTexture | null> {
    const cacheKey = `atlas|${atlasUrl}|${cellKey}`;
    const cached = this.spriteTextures.get(cacheKey);
    if (cached) return cached;

    const img = await this.loadHtmlImage(atlasUrl);
    if (!img) return null;

    const lb = crop.localBounds;
    // Inset 1px from cell border if localBounds touches 0 to avoid neighbor seam
    const srcX = crop.x + (lb ? Math.max(1, lb.x) : 2);
    const srcY = crop.y + (lb ? Math.max(1, lb.y) : 2);
    const srcW = lb ? Math.min(crop.width - (srcX - crop.x), lb.width) : crop.width - 4;
    const srcH = lb ? Math.min(crop.height - (srcY - crop.y), lb.height) : crop.height - 4;

    const pad = 4;
    const outW = Math.max(4, Math.round(srcW) + pad * 2);
    const outH = Math.max(4, Math.round(srcH) + pad * 2);

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, srcX, srcY, srcW, srcH, pad, pad, srcW, srcH);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;

    this.totalTextureBytes += estimateTextureMemoryBytes(outW, outH, true);
    const entry: TrimmedSpriteTexture = {
      texture: tex,
      aspectRatio: outW / Math.max(1, outH),
      width: outW,
      height: outH,
    };
    this.spriteTextures.set(cacheKey, entry);
    return entry;
  }

  public async loadTrimmedSprite(
    url: string,
    runtimeCropPart?: 'bistro_table' | 'bistro_chair',
  ): Promise<TrimmedSpriteTexture | null> {
    const cacheKey = `${url}|${runtimeCropPart ?? 'full'}`;
    const cached = this.spriteTextures.get(cacheKey);
    if (cached) return cached;

    const img = await this.loadHtmlImage(url);
    if (!img) return null;

    const sourceCanvas = runtimeCropPart
      ? this.extractBistroPart(img, runtimeCropPart)
      : this.autoTrimImage(img, 512);

    const tex = new THREE.CanvasTexture(sourceCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;

    this.totalTextureBytes += estimateTextureMemoryBytes(
      sourceCanvas.width,
      sourceCanvas.height,
      true,
    );
    const entry: TrimmedSpriteTexture = {
      texture: tex,
      aspectRatio: sourceCanvas.width / Math.max(1, sourceCanvas.height),
      width: sourceCanvas.width,
      height: sourceCanvas.height,
    };
    this.spriteTextures.set(cacheKey, entry);
    return entry;
  }

  private autoTrimImage(img: HTMLImageElement, maxDim: number): HTMLCanvasElement {
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const sw = Math.max(2, Math.round(img.naturalWidth * scale));
    const sh = Math.max(2, Math.round(img.naturalHeight * scale));

    const temp = document.createElement('canvas');
    temp.width = sw;
    temp.height = sh;
    const tctx = temp.getContext('2d');
    if (!tctx) return temp;
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(img, 0, 0, sw, sh);

    const { data } = tctx.getImageData(0, 0, sw, sh);
    let minX = sw;
    let maxX = -1;
    let minY = sh;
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

    if (maxX <= minX || maxY <= minY) return temp;

    const pad = 2;
    const sx = Math.max(0, minX - pad);
    const sy = Math.max(0, minY - pad);
    const cw = Math.min(sw - sx, maxX - minX + 1 + pad * 2);
    const ch = Math.min(sh - sy, maxY - minY + 1 + pad * 2);

    const out = document.createElement('canvas');
    out.width = cw;
    out.height = ch;
    const octx = out.getContext('2d');
    if (octx) {
      octx.drawImage(temp, sx, sy, cw, ch, 0, 0, cw, ch);
    }
    return out;
  }

  private extractBistroPart(
    img: HTMLImageElement,
    part: 'bistro_table' | 'bistro_chair',
  ): HTMLCanvasElement {
    const cached = this.derivedCanvases.get(part);
    if (cached) return cached;

    const size = 512;
    const temp = document.createElement('canvas');
    temp.width = size;
    temp.height = size;
    const tctx = temp.getContext('2d');
    if (!tctx) return temp;
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(img, 0, 0, size, size);

    const { data } = tctx.getImageData(0, 0, size, size);
    const labels = new Int32Array(size * size);
    const queue = new Int32Array(size * size);
    let nextLabel = 0;

    interface Island {
      id: number;
      area: number;
      cx: number;
      minX: number;
      maxX: number;
      minY: number;
      maxY: number;
    }
    const islands: Island[] = [];

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const start = y * size + x;
        if (labels[start] !== 0 || data[start * 4 + 3]! <= 24) continue;
        nextLabel++;
        let head = 0;
        let tail = 0;
        queue[tail++] = start;
        labels[start] = nextLabel;

        let minX = x;
        let maxX = x;
        let minY = y;
        let maxY = y;
        let sumX = 0;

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

        if (tail > 1800) {
          islands.push({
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

    islands.sort((a, b) => b.area - a.area);
    const top3 = islands.slice(0, 3).sort((a, b) => a.cx - b.cx);
    if (top3.length < 3) return temp;

    const buildCanvas = (island: Island): HTMLCanvasElement => {
      const pad = 4;
      const cw = island.maxX - island.minX + 1 + pad * 2;
      const ch = island.maxY - island.minY + 1 + pad * 2;
      const out = document.createElement('canvas');
      out.width = cw;
      out.height = ch;
      const octx = out.getContext('2d');
      if (!octx) return out;
      const outImg = octx.createImageData(cw, ch);
      const od = outImg.data;

      for (let py = island.minY; py <= island.maxY; py++) {
        for (let px = island.minX; px <= island.maxX; px++) {
          const sIdx = py * size + px;
          const isMember =
            labels[sIdx] === island.id ||
            (data[sIdx * 4 + 3]! > 0 &&
              data[sIdx * 4 + 3]! <= 24 &&
              ((px > 0 && labels[sIdx - 1] === island.id) ||
                (px < size - 1 && labels[sIdx + 1] === island.id) ||
                (py > 0 && labels[sIdx - size] === island.id) ||
                (py < size - 1 && labels[sIdx + size] === island.id)));
          if (!isMember) continue;
          const dx = px - island.minX + pad;
          const dy = py - island.minY + pad;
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

    const chairCanvas = buildCanvas(top3[0]!);
    const tableCanvas = buildCanvas(top3[1]!);
    this.derivedCanvases.set('bistro_chair', chairCanvas);
    this.derivedCanvases.set('bistro_table', tableCanvas);
    return part === 'bistro_chair' ? chairCanvas : tableCanvas;
  }

  public dispose(): void {
    for (const tex of this.tiledTextures.values()) tex.dispose();
    for (const entry of this.spriteTextures.values()) entry.texture.dispose();
    this.tiledTextures.clear();
    this.spriteTextures.clear();
    this.derivedCanvases.clear();
    this.imageCache.clear();
    this.totalTextureBytes = 0;
  }
}
