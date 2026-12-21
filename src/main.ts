import './styles/main.css';
import { createGame } from './game/createGame';

const stageElement =
  document.getElementById('phaser-stage') ??
  document.getElementById('game-root');

if (!stageElement) {
  throw new Error('Could not locate #phaser-stage or #game-root mount element.');
}

createGame(stageElement);
