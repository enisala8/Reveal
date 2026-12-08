import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    // 2.5D hand-painted wide-FOV background map (no characters or UI baked in)
    this.load.image('bg_ep01_empty', './assets/bg_ep01_empty.png');

    // Hand-painted Prehistoric Top HUD badges (restored stone/parchment painter badge & 10.000 BC sundial)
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
