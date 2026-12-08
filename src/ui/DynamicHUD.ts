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

    // 1. Top-Left Painted / Death Badge (~10% more compact for breathing room)
    const badgeImg = scene.add.image(74, 44, 'hud_badge').setDisplaySize(134, 73);

    this.paintedText = scene.add
      .text(68, 34, 'Painted: 0', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '12.5px',
        fontStyle: '800',
        color: '#2b1e14',
      })
      .setOrigin(0, 0.5);

    this.deathText = scene.add
      .text(68, 53, 'Death: 0', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '12.5px',
        fontStyle: '800',
        color: '#2b1e14',
      })
      .setOrigin(0, 0.5);

    this.container.add([badgeImg, this.paintedText, this.deathText]);

    // 2. Top-Center 10.000 BC Circular Carved Stone Sun-Dial (~10% more compact)
    this.sundialContainer = scene.add.container(195, 50);
    const dialImg = scene.add.image(0, 0, 'hud_sundial').setDisplaySize(86, 90);
    const dialLabel = scene.add
      .text(0, 29, eraDate, {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '10.5px',
        fontStyle: '700',
        color: '#2b1e14',
      })
      .setOrigin(0.5);

    this.sundialContainer.add([dialImg, dialLabel]);
    this.sundialContainer.setSize(88, 90);
    this.sundialContainer.setInteractive({ useHandCursor: true });

    this.sundialContainer.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      audioManager.playTap();
      hapticsManager.light();
      this.bounce(this.sundialContainer);
      eventBus.emit('hud:toggle-tooltip');
    });

    this.container.add(this.sundialContainer);

    // Gentle pulse once at level start
    scene.time.delayedCall(600, () => {
      scene.tweens.add({
        targets: this.sundialContainer,
        scale: 1.07,
        duration: 420,
        yoyo: true,
        ease: 'Sine.easeInOut',
      });
    });

    // 3. Bottom Parchment Bar (~10% shorter for more playable space) + 4 Stone/Wood Buttons
    const barBg = scene.add.image(195, 795, 'hud_bottom_bar').setDisplaySize(376, 98);
    this.container.add(barBg);

    const btnY = 795;
    this.settingsBtn = this.makeBarButton(68, btnY, 'btn_settings', () => {
      eventBus.emit('hud:toggle-settings');
    });
    this.makeBarButton(153, btnY, 'btn_restart', () => {
      eventBus.emit('hud:restart');
    });
    this.makeBarButton(238, btnY, 'btn_hint', () => {
      eventBus.emit('hud:hint');
    });
    this.makeBarButton(323, btnY, 'btn_gallery', () => {
      eventBus.emit('hud:gallery');
    });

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
    const btn = this.scene.add.image(x, y, textureKey).setDisplaySize(60, 60);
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
    this.settingsBtn.setDisplaySize(active ? 66 : 60, active ? 66 : 60);
  }

  updateStats(painted: number, deaths: number): void {
    const changedPainted = this.paintedText.text !== `Painted: ${painted}`;
    const changedDeath = this.deathText.text !== `Death: ${deaths}`;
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
    if (changedDeath && deaths > 0) {
      this.deathText.setColor('#a62a21');
      this.scene.tweens.killTweensOf(this.deathText);
      this.deathText.setScale(1.22);
      this.scene.tweens.add({
        targets: this.deathText,
        scale: 1,
        duration: 240,
        ease: 'Back.easeOut',
      });
    } else if (deaths === 0) {
      this.deathText.setColor('#2b1e14');
    }
  }

  isPointInHUD(x: number, y: number): boolean {
    if (y >= 742) return true;
    if (y <= 96 && x <= 246) return true;
    return false;
  }

  setVisibleForCapture(visible: boolean): void {
    this.container.setVisible(visible);
  }
}
