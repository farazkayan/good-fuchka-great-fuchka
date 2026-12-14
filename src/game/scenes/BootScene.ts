import Phaser from 'phaser';
import { LOADING_ASSET_MANIFEST } from '../assets/assetManifest';
import { REGISTRY_KEYS, SCENE_KEYS } from '../constants';
import { filterUnloadedAssets } from '../state/loadingState';
import { shouldAutostartFromQuery, syncDomGameState } from '../utils/domState';

/**
 * Lightweight startup scene that preloads ONLY the compact loading-screen artwork
 * before handing off to PreloadScene so the "Preparing the Restaurant" illustration
 * is immediately visible while essential gameplay assets download.
 */
export class BootScene extends Phaser.Scene {
  public constructor() {
    super({ key: SCENE_KEYS.BOOT });
  }

  public preload(): void {
    syncDomGameState({
      state: 'boot',
      scene: 'boot',
      view: 'counter',
      orderState: 'pending',
      transitioning: false,
      loadProgress: 0,
      loadError: false,
    });

    const missingLoadingAssets = filterUnloadedAssets(
      LOADING_ASSET_MANIFEST,
      (key) => this.textures.exists(key),
    );

    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      console.warn(
        `[BootScene] Optional loading artwork failed to load (${file.key}: ${String(file.url)}). Continuing with fallback styling.`,
      );
    });

    for (const asset of missingLoadingAssets) {
      this.load.image(asset.key, asset.path);
    }
  }

  public create(): void {
    this.registry.set(REGISTRY_KEYS.AUTOSTART, shouldAutostartFromQuery());
    this.scene.start(SCENE_KEYS.PRELOAD);
  }
}
