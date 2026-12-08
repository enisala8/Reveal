import Phaser from 'phaser';

/**
 * Placeholder HomeScene — expanded in Phase 3.
 */
export class HomeScene extends Phaser.Scene {
  constructor() {
    super({ key: 'HomeScene' });
  }

  create(): void {
    this.scene.start('GameScene');
  }
}
