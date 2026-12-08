import Phaser from 'phaser';
import './styles.css';
import { BootScene } from './scenes/BootScene';
import { EraSelectScene } from './scenes/EraSelectScene';
import { GalleryScene } from './scenes/GalleryScene';
import { GameScene } from './scenes/GameScene';
import { HomeScene } from './scenes/HomeScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-root',
  width: 390,
  height: 844,
  backgroundColor: '#262018',
  antialias: true,
  roundPixels: false,
  render: {
    preserveDrawingBuffer: true,
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 390,
    height: 844,
  },
  scene: [BootScene, GameScene, HomeScene, EraSelectScene, GalleryScene],
};

// Expose instance lightly for debugging/verification if needed
const game = new Phaser.Game(config);
(window as unknown as { __CHRONICLES_GAME__?: Phaser.Game }).__CHRONICLES_GAME__ = game;
