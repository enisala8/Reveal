import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    // 2.5D hand-painted wide-FOV background map (no characters or UI baked in)
    this.load.image('bg_ep01_empty', './assets/bg_ep01_empty.png');

    // Transparent 2.5D hand-painted character sprites
    this.load.image('char_idle', './assets/char_idle.png');
    this.load.image('char_walk', './assets/char_walk.png');
    this.load.image('char_woman', './assets/char_woman.png');
    this.load.image('char_drink', './assets/char_drink.png');
    this.load.image('char_shiver', './assets/char_shiver.png');
    this.load.image('char_spear', './assets/char_spear.png');
  }

  create(): void {
    this.scene.start('GameScene');
  }
}
