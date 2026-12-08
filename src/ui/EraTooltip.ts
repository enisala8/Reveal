import Phaser from 'phaser';
import type { EpisodeConfig } from '../simulation/WorldStateMachine';

/**
 * Minimalist borderless off-white Era Tooltip bubble triggered by tapping `10.000 BC`
 * Matching docs/references/ref_era_tooltip.jpg.
 */
export class EraTooltip {
  private scene: Phaser.Scene;
  public readonly container: Phaser.GameObjects.Container;
  public isOpen = false;

  constructor(scene: Phaser.Scene, tooltip: EpisodeConfig['tooltip']) {
    this.scene = scene;
    this.container = scene.add.container(195, 118);
    this.container.setDepth(1200);
    this.container.setVisible(false);
    this.container.setAlpha(0);

    const w = 286;
    const h = 84;

    const bg = scene.add.graphics();
    // Soft ambient shadow
    bg.fillStyle(0x16110c, 0.22);
    bg.fillRoundedRect(-w / 2, 10, w, h, 14);
    // Upward pointer triangle + crisp borderless off-white body
    bg.fillStyle(0xfaf6ec, 0.99);
    bg.fillTriangle(0, -1, -10, 9, 10, 9);
    bg.fillRoundedRect(-w / 2, 7, w, h, 14);

    const heading = scene.add
      .text(0, 23, tooltip.heading, {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '14.5px',
        fontStyle: '700',
        color: '#221a14',
      })
      .setOrigin(0.5);

    const desc = scene.add
      .text(0, 44, tooltip.description, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '11.5px',
        fontStyle: '600',
        color: '#3c322a',
      })
      .setOrigin(0.5);

    const goal = scene.add
      .text(0, 67, `🔥 ${tooltip.goal}`, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '12px',
        fontStyle: '700',
        color: '#221a14',
      })
      .setOrigin(0.5);

    this.container.add([bg, heading, desc, goal]);
  }

  toggle(): void {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.container.setVisible(true);
    this.container.setScale(0.92);
    this.container.setY(112);
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.add({
      targets: this.container,
      alpha: 1,
      scale: 1,
      y: 118,
      duration: 180,
      ease: 'Back.easeOut',
    });
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.add({
      targets: this.container,
      alpha: 0,
      scale: 0.94,
      y: 112,
      duration: 130,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (!this.isOpen) {
          this.container.setVisible(false);
        }
      },
    });
  }
}
