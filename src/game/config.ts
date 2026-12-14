import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE } from './constants';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { MainMenuScene } from './scenes/MainMenuScene';
import { RestaurantScene } from './scenes/RestaurantScene';

export function createGameConfig(
  parent: string | HTMLElement,
): Phaser.Types.Core.GameConfig {
  const backingWidth = GAME_WIDTH * RENDER_SCALE;
  const backingHeight = GAME_HEIGHT * RENDER_SCALE;

  return {
    type: Phaser.AUTO,
    parent,
    width: backingWidth,
    height: backingHeight,
    backgroundColor: '#21150F',
    antialias: true,
    roundPixels: false,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: backingWidth,
      height: backingHeight,
    },
    input: {
      activePointers: 3,
    },
    scene: [BootScene, PreloadScene, MainMenuScene, RestaurantScene],
  };
}
