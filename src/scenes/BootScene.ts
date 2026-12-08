import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    // 2.5D hand-painted background map (no characters or UI baked in)
    this.load.image('bg_ep01_empty', './assets/bg_ep01_empty.png');

    // Transparent 2.5D hand-painted character sprites
    this.load.image('char_idle', './assets/char_idle.png');
    this.load.image('char_walk', './assets/char_walk.png');
    this.load.image('char_woman', './assets/char_woman.png');
    this.load.image('char_drink', './assets/char_drink.png');
    this.load.image('char_shiver', './assets/char_shiver.png');
    this.load.image('char_spear', './assets/char_spear.png');

    // Transparent hand-painted Prehistoric HUD & UI frames
    this.load.image('hud_badge', './assets/hud_badge.png');
    this.load.image('hud_sundial', './assets/hud_sundial.png');
    this.load.image('hud_bottom_bar', './assets/hud_bottom_bar.png');
    this.load.image('ui_settings_drawer', './assets/ui_settings_drawer.png');
    this.load.image('btn_settings', './assets/btn_settings.png');
    this.load.image('btn_settings_active', './assets/btn_settings_active.png');
    this.load.image('btn_restart', './assets/btn_restart.png');
    this.load.image('btn_hint', './assets/btn_hint.png');
    this.load.image('btn_gallery', './assets/btn_gallery.png');
  }

  create(): void {
    this.scene.start('GameScene');
  }
}
