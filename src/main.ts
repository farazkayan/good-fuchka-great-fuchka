import './styles/main.css';
import { createGame } from './game/createGame';

const rootElement = document.getElementById('game-root');

if (!rootElement) {
  throw new Error('Could not locate #game-root mount element.');
}

createGame(rootElement);
