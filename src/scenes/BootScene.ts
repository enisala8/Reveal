import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    // 2.5D hand-painted wide-FOV background map
    this.load.image('bg_ep01_empty', './assets/bg_ep01_empty.png');

    // Hand-painted transparent 2.5D character sprites
    this.load.image('char_idle', './assets/char_idle.png');
    this.load.image('char_walk', './assets/char_walk.png');
    this.load.image('char_woman', './assets/char_woman.png');
    this.load.image('char_drink', './assets/char_drink.png');
    this.load.image('char_shiver', './assets/char_shiver.png');
    this.load.image('char_spear', './assets/char_spear.png');
    this.load.image('char_child', './assets/char_child.png');

    // Hand-painted 2.5D world props (fish, roasted fish, prehistoric hut)
    this.load.image('pond_fish', './assets/pond_fish.png');
    this.load.image('roasted_fish', './assets/roasted_fish.png');
    this.load.image('hut_prop', './assets/hut_prop.png');

    // 6 Hand-illustrated ochre & dark-charcoal Cave Wall Paintings
    this.load.image('cave_water', './assets/cave_water.png');
    this.load.image('cave_spear', './assets/cave_spear.png');
    this.load.image('cave_fire', './assets/cave_fire.png');
    this.load.image('cave_fish', './assets/cave_fish.png');
    this.load.image('cave_love', './assets/cave_love.png');
    this.load.image('cave_hut', './assets/cave_hut.png');

    // Hand-painted Prehistoric Top HUD badges
    this.load.image('hud_badge', './assets/hud_badge.png');
    this.load.image('hud_sundial', './assets/hud_sundial.png');

    // Crisp SVG circular refresh arrow for the floating bottom bar Restart button
    const restartSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#2D241E" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>`;
    this.load.image('icon_restart_svg', `data:image/svg+xml;utf8,${encodeURIComponent(restartSvg)}`);
  }

  create(): void {
    this.scene.start('GameScene');
  }
}
