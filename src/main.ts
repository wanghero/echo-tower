import './styles/main.css';
import { EchoTowerEngine } from './game/engine';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
if (canvas) {
  new EchoTowerEngine(canvas);
}
