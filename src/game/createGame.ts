import Phaser from 'phaser';
import { createGameConfig } from './config';

export function createGame(parent: string | HTMLElement): Phaser.Game {
  const config = createGameConfig(parent);
  const game = new Phaser.Game(config);

  game.events.once(Phaser.Core.Events.READY, () => {
    const canvas = game.canvas;
    if (canvas) {
      canvas.setAttribute('data-testid', 'game-canvas');
      canvas.setAttribute('aria-label', 'Good Fuchka, Great Fuchka game viewport');
    }
  });

  return game;
}
