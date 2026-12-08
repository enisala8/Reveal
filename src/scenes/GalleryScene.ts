import Phaser from 'phaser';

/**
 * Placeholder GalleryScene — displays 5 endings & sketch archive in Phase 3.
 */
export class GalleryScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GalleryScene' });
  }

  create(): void {
    this.scene.start('GameScene');
  }
}
