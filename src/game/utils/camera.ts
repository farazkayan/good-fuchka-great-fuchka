import Phaser from 'phaser';
import { RENDER_SCALE } from '../constants';

/**
 * Configures a scene's main camera to map logical 1280x720 world coordinates
 * onto the 2x HiDPI backing canvas (2560x1440) with zero coordinate drift.
 */
export function configureLogicalCamera(scene: Phaser.Scene): Phaser.Cameras.Scene2D.Camera {
  return scene.cameras.main.setOrigin(0, 0).setZoom(RENDER_SCALE);
}
