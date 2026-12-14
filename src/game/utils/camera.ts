import Phaser from 'phaser';
import { GAME_WIDTH, RENDER_SCALE } from '../constants';

/**
 * Configures a scene's main camera to map logical 1280x720 world coordinates
 * onto the active backing canvas (2x HiDPI on GPU, 1x on software CPU) with zero coordinate drift.
 */
export function configureLogicalCamera(scene: Phaser.Scene): Phaser.Cameras.Scene2D.Camera {
  const scale = scene.scale?.width ? scene.scale.width / GAME_WIDTH : RENDER_SCALE;
  return scene.cameras.main.setOrigin(0, 0).setZoom(scale);
}
