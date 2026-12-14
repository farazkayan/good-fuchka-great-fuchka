import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE } from './constants';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { MainMenuScene } from './scenes/MainMenuScene';
import { RestaurantScene } from './scenes/RestaurantScene';

function isSoftwareWebGl(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ??
      canvas.getContext('webgl') ??
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) {
      return false;
    }
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '')
      : String(gl.getParameter(gl.RENDERER) ?? '');
    return /SwiftShader|llvmpipe|Software|Mesa OffScreen/i.test(renderer);
  } catch {
    return false;
  }
}

export function createGameConfig(
  parent: string | HTMLElement,
): Phaser.Types.Core.GameConfig {
  const softwareGl = isSoftwareWebGl();
  const activeScale = softwareGl ? 1 : RENDER_SCALE;
  const backingWidth = GAME_WIDTH * activeScale;
  const backingHeight = GAME_HEIGHT * activeScale;

  return {
    type: softwareGl ? Phaser.CANVAS : Phaser.AUTO,
    parent,
    width: backingWidth,
    height: backingHeight,
    backgroundColor: '#21150F',
    antialias: true,
    roundPixels: false,
    fps: softwareGl ? { target: 15, limit: 15 } : undefined,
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
