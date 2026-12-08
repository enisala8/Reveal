import Phaser from 'phaser';

/**
 * Placeholder EraSelectScene — built with interactive Time-Wheel in Phase 3.
 */
export class EraSelectScene extends Phaser.Scene {
  constructor() {
    super({ key: 'EraSelectScene' });
  }

  create(): void {
    this.scene.start('GameScene');
  }
}
