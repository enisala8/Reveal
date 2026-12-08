import Phaser from 'phaser';
import { generateAllPhase1Textures } from '../assets/ArtGenerator';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  create(): void {
    generateAllPhase1Textures(this);
    this.scene.start('GameScene');
  }
}
