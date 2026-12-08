import Phaser from 'phaser';
import type { EpisodeConfig } from '../simulation/WorldStateMachine';

/**
 * Minimalist borderless off-white Era Tooltip bubble triggered by tapping `10.000 BC`.
 * Auto-fades after 4.5s or dismisses immediately on tap anywhere (GDD Section 4B).
 */
export class EraTooltip {
  private scene: Phaser.Scene;
  public readonly container: Phaser.GameObjects.Container;
  public isOpen = false;
  private autoHideTimer: Phaser.Time.TimerEvent | null = null;

  constructor(scene: Phaser.Scene, tooltip: EpisodeConfig['tooltip']) {
    this.scene = scene;
    this.container = scene.add.container(195, 114);
    this.container.setDepth(1200);
    this.container.setVisible(false);
    this.container.setAlpha(0);

    const w = 286;
    const h = 84;

    const bg = scene.add.graphics();
    // Soft ambient shadow
    bg.fillStyle(0x16110c, 0.22);
    bg.fillRoundedRect(-w / 2, 10, w, h, 14);
    // Tiny upward pointer + completely borderless soft off-white body
    bg.fillStyle(0xfaf6ec, 0.97);
    bg.fillTriangle(0, -1, -9, 9, 9, 9);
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

    // Tapping the tooltip itself also dismisses it cleanly
    const hit = scene.add.rectangle(0, 49, w, h, 0x000000, 0).setInteractive({ useHandCursor: true });
    hit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      this.close();
    });

    this.container.add([bg, heading, desc, goal, hit]);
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
    this.cancelTimer();
    this.container.setVisible(true);
    this.container.setScale(0.92);
    this.container.setY(108);
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.add({
      targets: this.container,
      alpha: 1,
      scale: 1,
      y: 114,
      duration: 180,
      ease: 'Back.easeOut',
    });

    // Auto-fade after 4.5s
    this.autoHideTimer = this.scene.time.delayedCall(4500, () => {
      this.close();
    });
  }

  close(): void {
    this.cancelTimer();
    if (!this.isOpen) return;
    this.isOpen = false;
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.add({
      targets: this.container,
      alpha: 0,
      scale: 0.94,
      y: 108,
      duration: 140,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (!this.isOpen) {
          this.container.setVisible(false);
        }
      },
    });
  }

  private cancelTimer(): void {
    if (this.autoHideTimer) {
      this.autoHideTimer.remove(false);
      this.autoHideTimer = null;
    }
  }
}
