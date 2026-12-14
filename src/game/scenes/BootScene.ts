import Phaser from 'phaser';
import { REGISTRY_KEYS, SCENE_KEYS } from '../constants';
import { shouldAutostartFromQuery, syncDomGameState } from '../utils/domState';

export class BootScene extends Phaser.Scene {
  public constructor() {
    super({ key: SCENE_KEYS.BOOT });
  }

  public create(): void {
    syncDomGameState({
      state: 'boot',
      scene: 'boot',
      view: 'counter',
      orderState: 'pending',
      transitioning: false,
    });

    this.registry.set(REGISTRY_KEYS.AUTOSTART, shouldAutostartFromQuery());
    this.scene.start(SCENE_KEYS.PRELOAD);
  }
}
