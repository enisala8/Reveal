import Phaser from 'phaser';
import { audioManager } from '../core/AudioManager';
import { hapticsManager } from '../core/HapticsManager';
import { eventBus } from '../simulation/EventBus';

export class DynamicHUD {
  private scene: Phaser.Scene;
  public readonly container: Phaser.GameObjects.Container;
  private paintedText: Phaser.GameObjects.Text;
  private deathText: Phaser.GameObjects.Text;
  private sundialContainer: Phaser.GameObjects.Container;
  private settingsBtn: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, eraDate: string) {
    this.scene = scene;
    this.container = scene.add.container(0, 0);
    this.container.setDepth(1000);

    // 1. Top-Left Hand-Painted Painted / Death Parchment Badge
    const badgeImg = scene.add.image(82, 50, 'hud_badge').setDisplaySize(148, 81);

    this.paintedText = scene.add
      .text(75, 39, 'Painted: 0', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '13.5px',
        fontStyle: '800',
        color: '#2b1e14',
      })
      .setOrigin(0, 0.5);

    this.deathText = scene.add
      .text(75, 60, 'Death: 0', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '13.5px',
        fontStyle: '800',
        color: '#2b1e14',
      })
      .setOrigin(0, 0.5);

    this.container.add([badgeImg, this.paintedText, this.deathText]);

    // 2. Top-Center 10.000 BC Circular Carved Stone Sun-Dial (toggles Era Tooltip)
    this.sundialContainer = scene.add.container(195, 56);
    const dialImg = scene.add.image(0, 0, 'hud_sundial').setDisplaySize(96, 100);
    const dialLabel = scene.add
      .text(0, 32, eraDate, {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '11.5px',
        fontStyle: '700',
        color: '#2b1e14',
      })
      .setOrigin(0.5);

    this.sundialContainer.add([dialImg, dialLabel]);
    this.sundialContainer.setSize(96, 98);
    this.sundialContainer.setInteractive({ useHandCursor: true });

    this.sundialContainer.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      audioManager.playTap();
      hapticsManager.light();
      this.bounce(this.sundialContainer);
      eventBus.emit('hud:toggle-tooltip');
    });

    this.container.add(this.sundialContainer);

    // Gentle pulse once at level start (per GDD Section 4B)
    scene.time.delayedCall(600, () => {
      scene.tweens.add({
        targets: this.sundialContainer,
        scale: 1.07,
        duration: 420,
        yoyo: true,
        ease: 'Sine.easeInOut',
      });
    });

    // 3. Bottom Hand-Painted Wooden Parchment Bar + 4 Sculpted Stone/Wood Icon Buttons
    const barBg = scene.add.image(195, 788, 'hud_bottom_bar').setDisplaySize(382, 114);
    this.container.add(barBg);

    const btnY = 788;
    this.settingsBtn = this.makeBarButton(66, btnY, 'btn_settings', () => {
      eventBus.emit('hud:toggle-settings');
    });
    this.makeBarButton(152, btnY, 'btn_restart', () => {
      eventBus.emit('hud:restart');
    });
    this.makeBarButton(238, btnY, 'btn_hint', () => {
      eventBus.emit('hud:hint');
    });
    this.makeBarButton(324, btnY, 'btn_gallery', () => {
      eventBus.emit('hud:gallery');
    });

    // Live counter updates
    eventBus.on('hud:stats-changed', ({ painted, deaths }) => {
      this.updateStats(painted, deaths);
    });
  }

  private makeBarButton(
    x: number,
    y: number,
    textureKey: string,
    onPress: () => void
  ): Phaser.GameObjects.Image {
    const btn = this.scene.add.image(x, y, textureKey).setDisplaySize(68, 68);
    btn.setInteractive({ useHandCursor: true });
    btn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      audioManager.playTap();
      hapticsManager.light();
      this.bounce(btn);
      onPress();
    });
    this.container.add(btn);
    return btn;
  }

  private bounce(target: Phaser.GameObjects.GameObject): void {
    this.scene.tweens.killTweensOf(target);
    this.scene.tweens.add({
      targets: target,
      scaleX: 0.9,
      scaleY: 0.9,
      duration: 75,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  setSettingsActive(active: boolean): void {
    this.settingsBtn.setTexture(active ? 'btn_settings_active' : 'btn_settings');
    this.settingsBtn.setDisplaySize(active ? 74 : 68, active ? 74 : 68);
  }

  updateStats(painted: number, deaths: number): void {
    const changedPainted = this.paintedText.text !== `Painted: ${painted}`;
    this.paintedText.setText(`Painted: ${painted}`);
    this.deathText.setText(`Death: ${deaths}`);

    if (changedPainted) {
      this.scene.tweens.killTweensOf(this.paintedText);
      this.paintedText.setScale(1.22);
      this.scene.tweens.add({
        targets: this.paintedText,
        scale: 1,
        duration: 240,
        ease: 'Back.easeOut',
      });
    }
  }

  isPointInHUD(x: number, y: number): boolean {
    if (y >= 730) return true;
    if (y <= 108 && x <= 254) return true;
    return false;
  }

  setVisibleForCapture(visible: boolean): void {
    this.container.setVisible(visible);
  }
}
