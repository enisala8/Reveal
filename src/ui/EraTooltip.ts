import Phaser from 'phaser';
import type { EpisodeConfig } from '../simulation/WorldStateMachine';
import { THEME } from './theme';

/**
 * Completely borderless, soft-shadow off-white Era Tooltip bubble
 * triggered by tapping the `10.000 BC` badge. Auto-fades after 4.5s or on tap.
 */
export class EraTooltip {
  private scene: Phaser.Scene;
  public readonly container: Phaser.GameObjects.Container;
  public isOpen = false;
  private autoHideTimer: Phaser.Time.TimerEvent | null = null;

  constructor(scene: Phaser.Scene, tooltip: EpisodeConfig['tooltip']) {
    this.scene = scene;
    this.container = scene.add.container(195, 102);
    this.container.setDepth(1200);
    this.container.setVisible(false);
    this.container.setAlpha(0);

    const w = 286;
    const h = 82;

    const bg = scene.add.graphics();
    // Soft ambient shadow (no border stroke!)
    bg.fillStyle(THEME.shadow, 0.18);
    bg.fillRoundedRect(-w / 2, 10, w, h, THEME.radius.pill);
    // Tiny upward pointer + completely borderless warm off-white surface
    bg.fillStyle(THEME.bgCard, 0.97);
    bg.fillTriangle(9, -1, 0, 9, 18, 9);
    bg.fillRoundedRect(-w / 2, 7, w, h, THEME.radius.pill);

    const heading = scene.add
      .text(0, 22, tooltip.heading, {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '14px',
        fontStyle: '700',
        color: THEME.css.inkPrimary,
      })
      .setOrigin(0.5);

    const desc = scene.add
      .text(0, 43, tooltip.description, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '11.5px',
        fontStyle: '600',
        color: THEME.css.inkMuted,
      })
      .setOrigin(0.5);

    const goal = scene.add
      .text(0, 65, `🔥 ${tooltip.goal}`, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '12px',
        fontStyle: '700',
        color: THEME.css.inkPrimary,
      })
      .setOrigin(0.5);

    const hit = scene.add
      .rectangle(0, 48, w, h, 0x000000, 0)
      .setInteractive({ useHandCursor: true });
    hit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      this.close();
    });

    this.container.add([bg, heading, desc, goal, hit]);
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.cancelTimer();
    this.container.setVisible(true);
    this.container.setScale(0.93);
    this.container.setY(96);
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.add({
      targets: this.container,
      alpha: 1,
      scale: 1,
      y: 102,
      duration: 180,
      ease: 'Back.easeOut',
    });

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
      y: 96,
      duration: 140,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (!this.isOpen) this.container.setVisible(false);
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
