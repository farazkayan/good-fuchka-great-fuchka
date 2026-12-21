import * as THREE from 'three';
import {
  METAL_ATLAS_REGIONS,
  estimateTextureMemoryBytes,
  getMaterialDefinition,
  type MaterialDefinition,
  type MaterialWrapMode,
} from './materialCatalog';

interface LoadedTextureRecord {
  readonly texture: THREE.Texture;
  readonly bytes: number;
}

/**
 * Runtime Modular Material Registry (Minecraft-inspired material/geometry separation).
 *
 * - Loads, caches, and shares GPU textures across surfaces
 * - Enforces strict color-space discipline:
 *     * Albedo / Color maps -> THREE.SRGBColorSpace
 *     * Normal / Roughness maps -> THREE.NoColorSpace (linear)
 * - Supports hot-swapping any architectural surface material in place without
 *   rebuilding geometry or duplicating WebGL shaders/programs
 * - Tracks live estimated uncompressed GPU texture memory (VRAM)
 */
export class MaterialRegistry {
  private readonly maxAnisotropy: number;
  private readonly imageCache = new Map<string, HTMLImageElement>();
  private readonly inflightImages = new Map<string, Promise<HTMLImageElement | null>>();
  private readonly textureCache = new Map<string, LoadedTextureRecord>();
  private readonly sharedMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private totalTextureBytes = 0;

  public constructor(maxAnisotropy: number) {
    this.maxAnisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  }

  public getCachedTextureCount(): number {
    return this.textureCache.size;
  }

  public getEstimatedTextureMemoryMB(): number {
    return Number((this.totalTextureBytes / (1024 * 1024)).toFixed(2));
  }

  public getSharedMaterial(slotKey: string, factory: () => THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
    const existing = this.sharedMaterials.get(slotKey);
    if (existing) return existing;
    const mat = factory();
    this.sharedMaterials.set(slotKey, mat);
    return mat;
  }

  private loadImage(url: string): Promise<HTMLImageElement | null> {
    const cached = this.imageCache.get(url);
    if (cached) return Promise.resolve(cached);
    const inflight = this.inflightImages.get(url);
    if (inflight) return inflight;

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

  private toThreeWrap(mode: MaterialWrapMode): THREE.Wrapping {
    return mode === 'repeat' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  }

  public async loadTexture(
    url: string,
    options: {
      readonly colorSpace: THREE.ColorSpace;
      readonly wrapS: MaterialWrapMode;
      readonly wrapT: MaterialWrapMode;
      readonly repeatU: number;
      readonly repeatV: number;
      readonly maxDim: number;
      readonly rotationRad?: number;
    },
  ): Promise<THREE.Texture | null> {
    const rot = options.rotationRad ?? 0;
    const key = [
      url,
      options.colorSpace,
      options.wrapS,
      options.wrapT,
      options.repeatU.toFixed(3),
      options.repeatV.toFixed(3),
      options.maxDim,
      rot.toFixed(3),
    ].join('|');

    const cached = this.textureCache.get(key);
    if (cached) return cached.texture;

    const img = await this.loadImage(url);
    if (!img) return null;

    const scale = Math.min(1, options.maxDim / Math.max(img.naturalWidth, img.naturalHeight));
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
    tex.colorSpace = options.colorSpace;
    tex.anisotropy = this.maxAnisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = this.toThreeWrap(options.wrapS);
    tex.wrapT = this.toThreeWrap(options.wrapT);
    tex.repeat.set(options.repeatU, options.repeatV);
    if (rot !== 0) {
      tex.center.set(0.5, 0.5);
      tex.rotation = rot;
    }
    tex.needsUpdate = true;

    const bytes = estimateTextureMemoryBytes(w, h, true);
    this.totalTextureBytes += bytes;
    this.textureCache.set(key, { texture: tex, bytes });
    return tex;
  }

  /**
   * Loads an albedo + optional normal + optional roughness PBR set for a
   * `MaterialDefinition` and binds it cleanly onto an existing shared
   * `THREE.MeshStandardMaterial` WITHOUT rebuilding any mesh geometry.
   */
  public async applyDefinitionToMaterial(
    targetMat: THREE.MeshStandardMaterial,
    definitionOrId: string | MaterialDefinition,
    overrides?: {
      readonly repeatU?: number;
      readonly repeatV?: number;
      readonly tintHex?: string;
      readonly rotationRad?: number;
      readonly normalScale?: number;
    },
  ): Promise<MaterialDefinition> {
    const def =
      typeof definitionOrId === 'string'
        ? getMaterialDefinition(definitionOrId)
        : definitionOrId;

    const repeatU = overrides?.repeatU ?? def.repeatU;
    const repeatV = overrides?.repeatV ?? def.repeatV;
    const rotationRad = overrides?.rotationRad ?? 0;

    const [albedoTex, normalTex, roughnessTex] = await Promise.all([
      this.loadTexture(def.albedoUrl, {
        colorSpace: THREE.SRGBColorSpace,
        wrapS: def.wrapS,
        wrapT: def.wrapT,
        repeatU,
        repeatV,
        maxDim: def.resolution,
        rotationRad,
      }),
      def.normalUrl
        ? this.loadTexture(def.normalUrl, {
            colorSpace: THREE.NoColorSpace,
            wrapS: def.wrapS,
            wrapT: def.wrapT,
            repeatU,
            repeatV,
            maxDim: 512,
            rotationRad,
          })
        : Promise.resolve(null),
      def.roughnessUrl
        ? this.loadTexture(def.roughnessUrl, {
            colorSpace: THREE.NoColorSpace,
            wrapS: def.wrapS,
            wrapT: def.wrapT,
            repeatU,
            repeatV,
            maxDim: 512,
            rotationRad,
          })
        : Promise.resolve(null),
    ]);

    if (albedoTex) {
      targetMat.map = albedoTex;
    }
    targetMat.normalMap = normalTex;
    const nScale = overrides?.normalScale ?? def.normalScale;
    targetMat.normalScale.set(nScale, nScale);
    targetMat.roughnessMap = roughnessTex;
    // When roughnessMap is present, Three.js multiplies roughness * roughnessMap.g
    // Since our roughness maps already encode physical calibrated values (e.g. 0.44..0.96),
    // keep scalar roughness at 1.0 when roughnessMap is bound so calibration stays true!
    targetMat.roughness = roughnessTex ? 1.0 : def.roughness;
    targetMat.metalness = def.metalness;
    targetMat.color.set(overrides?.tintHex ?? def.colorTintHex ?? '#FFFFFF');
    targetMat.needsUpdate = true;

    return def;
  }

  /**
   * Configures a MeshStandardMaterial backed by one padded quadrant of the
   * shared `metal_accents_atlas` (brushed brass, forged iron, terracotta, ceramic).
   */
  public async applyMetalAtlasRegion(
    targetMat: THREE.MeshStandardMaterial,
    regionId: keyof typeof METAL_ATLAS_REGIONS,
    options: { readonly metalness: number; readonly roughness: number; readonly normalScale: number },
  ): Promise<void> {
    const def = getMaterialDefinition('metal_accents_atlas');
    const region = METAL_ATLAS_REGIONS[regionId];
    if (!region) return;

    const [albedoTex, normalTex, roughnessTex] = await Promise.all([
      this.loadTexture(def.albedoUrl, {
        colorSpace: THREE.SRGBColorSpace,
        wrapS: 'clamp',
        wrapT: 'clamp',
        repeatU: 1,
        repeatV: 1,
        maxDim: 1024,
      }),
      def.normalUrl
        ? this.loadTexture(def.normalUrl, {
            colorSpace: THREE.NoColorSpace,
            wrapS: 'clamp',
            wrapT: 'clamp',
            repeatU: 1,
            repeatV: 1,
            maxDim: 512,
          })
        : Promise.resolve(null),
      def.roughnessUrl
        ? this.loadTexture(def.roughnessUrl, {
            colorSpace: THREE.NoColorSpace,
            wrapS: 'clamp',
            wrapT: 'clamp',
            repeatU: 1,
            repeatV: 1,
            maxDim: 512,
          })
        : Promise.resolve(null),
    ]);

    // Apply region UV crop via texture clone sharing the same HTMLCanvasElement image!
    const bindRegion = (base: THREE.Texture | null): THREE.Texture | null => {
      if (!base) return null;
      const key = `atlas_view|${base.uuid}|${regionId}`;
      const existing = this.textureCache.get(key);
      if (existing) return existing.texture;

      const view = base.clone();
      view.offset.set(region.u0, region.v0);
      view.repeat.set(region.u1 - region.u0, region.v1 - region.v0);
      view.needsUpdate = true;
      // 0 additional bytes tracked since it references the exact same GPU source canvas/image
      this.textureCache.set(key, { texture: view, bytes: 0 });
      return view;
    };

    targetMat.map = bindRegion(albedoTex);
    targetMat.normalMap = bindRegion(normalTex);
    targetMat.normalScale.set(options.normalScale, options.normalScale);
    targetMat.roughnessMap = bindRegion(roughnessTex);
    targetMat.roughness = roughnessTex ? 1.0 : options.roughness;
    targetMat.metalness = options.metalness;
    targetMat.color.set('#FFFFFF');
    targetMat.needsUpdate = true;
  }

  public dispose(): void {
    for (const rec of this.textureCache.values()) {
      rec.texture.dispose();
    }
    this.textureCache.clear();
    for (const mat of this.sharedMaterials.values()) {
      mat.dispose();
    }
    this.sharedMaterials.clear();
    this.imageCache.clear();
    this.totalTextureBytes = 0;
  }
}
