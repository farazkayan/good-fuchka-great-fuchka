import './styles/main.css';
import { createGame } from './game/createGame';

const stageElement =
  document.getElementById('phaser-stage') ??
  document.getElementById('game-root');

if (!stageElement) {
  throw new Error('Could not locate #phaser-stage or #game-root mount element.');
}

const game = createGame(stageElement);

if (import.meta.env.DEV) {
  // Lets browser QA inspect live scenes; stripped from production builds.
  Object.assign(window, { __GFGF_GAME__: game });
}
