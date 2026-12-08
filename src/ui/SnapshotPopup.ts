import Phaser from 'phaser';
import { audioManager } from '../core/AudioManager';
import type { FrameCaptureResult } from '../core/FrameCapture';
import { hapticsManager } from '../core/HapticsManager';

/**
 * Displays the captured charcoal sketch polaroid card + minimalist borderless off-white
 * witty caption bubble over a dimmed backdrop (matching ref_snapshot_popup.jpg).
 * After 2.2s (or tap), animates the card flying to the upper-right cave wall.
 */
export class SnapshotPopup {
  private scene: Phaser.Scene;
  private backdrop: Phaser.GameObjects.Rectangle;
  private cardContainer: Phaser.GameObjects.Container;
  private cardImage: Phaser.GameObjects.Image;
  private captionContainer: Phaser.GameObjects.Container;
  private captionBg: Phaser.GameObjects.Graphics;
  private captionText: Phaser.GameObjects.Text;

  public isActive = false;
  private isFlying = false;
  private autoTimer: Phaser.Time.TimerEvent | null = null;
  private currentResult: FrameCaptureResult | null = null;
  private onLandCallback: ((result: FrameCaptureResult) => void) | null = null;
  private caveTarget: { x: number; y: number };

  constructor(scene: Phaser.Scene, caveTarget: { x: number; y: number }) {
    this.scene = scene;
    this.caveTarget = caveTarget;

    // Dimmed full-viewport backdrop
    this.backdrop = scene.add
      .rectangle(195, 422, 390, 844, 0x0c0a08, 0.54)
      .setDepth(1400)
      .setVisible(false)
      .setAlpha(0)
      .setInteractive();

    this.backdrop.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      if (this.isActive && !this.isFlying) {
        this.flyToCaveWall();
      }
    });

    // Centered square snapshot card (polaroid cream border + charcoal image)
    this.cardContainer = scene.add.container(195, 382);
    this.cardContainer.setDepth(1420);
    this.cardContainer.setVisible(false);

    const cardFrame = scene.add.graphics();
    // Soft drop shadow
    cardFrame.fillStyle(0x0b0805, 0.36);
    cardFrame.fillRoundedRect(-114, -110, 228, 228, 4);
    // Crisp off-white matte border
    cardFrame.fillStyle(0xfaf6ec, 1);
    cardFrame.fillRoundedRect(-114, -114, 228, 228, 3);

    this.cardImage = scene.add.image(0, 0, '__DEFAULT').setDisplaySize(204, 204);
    this.cardContainer.add([cardFrame, this.cardImage]);

    // Minimalist borderless off-white witty caption bubble below card
    this.captionContainer = scene.add.container(195, 558);
    this.captionContainer.setDepth(1425);
    this.captionContainer.setVisible(false);

    this.captionBg = scene.add.graphics();
    this.captionText = scene.add
      .text(0, 0, '', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '15.5px',
        fontStyle: '700',
        color: '#221a14',
        align: 'center',
        lineSpacing: 4,
        wordWrap: { width: 256 },
      })
      .setOrigin(0.5);

    this.captionContainer.add([this.captionBg, this.captionText]);
  }

  show(result: FrameCaptureResult, onLanded: (result: FrameCaptureResult) => void): void {
    this.cancelTimer();
    this.isActive = true;
    this.isFlying = false;
    this.currentResult = result;
    this.onLandCallback = onLanded;

    // Update sketch image & caption bubble size
    this.cardImage.setTexture(result.cardTextureKey);
    this.cardImage.setDisplaySize(204, 204);

    this.captionText.setText(result.caption);
    const bounds = this.captionText.getBounds();
    const bw = Math.max(220, Math.min(312, bounds.width + 44));
    const bh = Math.max(58, bounds.height + 28);

    this.captionBg.clear();
    // Soft shadow
    this.captionBg.fillStyle(0x0e0a07, 0.25);
    this.captionBg.fillRoundedRect(-bw / 2, -bh / 2 + 4, bw, bh, 18);
    // Borderless off-white card
    this.captionBg.fillStyle(0xfaf6ec, 0.99);
    this.captionBg.fillRoundedRect(-bw / 2, -bh / 2, bw, bh, 18);

    // Position & animate in
    this.backdrop.setVisible(true).setAlpha(0);
    this.cardContainer.setVisible(true).setPosition(195, 396).setScale(0.68).setAngle(-2).setAlpha(0);
    this.captionContainer.setVisible(true).setPosition(195, 574).setScale(0.92).setAlpha(0);

    this.scene.tweens.killTweensOf([this.backdrop, this.cardContainer, this.captionContainer]);

    this.scene.tweens.add({
      targets: this.backdrop,
      alpha: 1,
      duration: 210,
      ease: 'Quad.easeOut',
    });

    this.scene.tweens.add({
      targets: this.cardContainer,
      y: 382,
      scale: 1,
      angle: 0,
      alpha: 1,
      duration: 280,
      ease: 'Back.easeOut',
    });

    this.scene.tweens.add({
      targets: this.captionContainer,
      y: 556,
      scale: 1,
      alpha: 1,
      delay: 75,
      duration: 230,
      ease: 'Back.easeOut',
    });

    // Auto-fly to cave wall after 2.2 seconds (or earlier if tapped)
    this.autoTimer = this.scene.time.delayedCall(2200, () => {
      if (this.isActive && !this.isFlying) {
        this.flyToCaveWall();
      }
    });
  }

  private flyToCaveWall(): void {
    if (!this.currentResult || this.isFlying) return;
    this.isFlying = true;
    this.cancelTimer();

    const result = this.currentResult;
    const onLand = this.onLandCallback;

    // Fade out backdrop & caption
    this.scene.tweens.add({
      targets: [this.backdrop, this.captionContainer],
      alpha: 0,
      duration: 220,
      ease: 'Quad.easeIn',
      onComplete: () => {
        this.backdrop.setVisible(false);
        this.captionContainer.setVisible(false);
      },
    });

    // Fly & shrink snapshot card onto the upper-right cave wall
    this.scene.tweens.add({
      targets: this.cardContainer,
      x: this.caveTarget.x,
      y: this.caveTarget.y,
      scale: 0.42,
      angle: 5,
      alpha: 0.82,
      duration: 460,
      ease: 'Cubic.easeInOut',
      onComplete: () => {
        this.cardContainer.setVisible(false);
        this.isActive = false;
        this.isFlying = false;
        audioManager.playEtchPop();
        hapticsManager.medium();
        onLand?.(result);
      },
    });
  }

  private cancelTimer(): void {
    if (this.autoTimer) {
      this.autoTimer.remove(false);
      this.autoTimer = null;
    }
  }

  forceClose(): void {
    this.cancelTimer();
    this.scene.tweens.killTweensOf([this.backdrop, this.cardContainer, this.captionContainer]);
    this.backdrop.setVisible(false);
    this.cardContainer.setVisible(false);
    this.captionContainer.setVisible(false);
    this.isActive = false;
    this.isFlying = false;
  }
}
