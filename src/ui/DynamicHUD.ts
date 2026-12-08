import Phaser from 'phaser';
import { audioManager } from '../core/AudioManager';
import { hapticsManager } from '../core/HapticsManager';
import { eventBus } from '../simulation/EventBus';
import { THEME } from './theme';

type ActionIconId = 'settings' | 'restart' | 'hint' | 'gallery';

/**
 * Hybrid In-Game HUD:
 * - Restored hand-painted stone/parchment top-left Painter badge (`hud_badge`)
 *   and top-center circular stone `10.000 BC` sun-dial (`hud_sundial`)
 * - Sleek floating Minimalist Archive cream capsule bottom bar (`#FAF6EE`)
 *   with crisp thin-line icons and a clean SVG Restart icon (`icon_restart_svg`).
 */
export class DynamicHUD {
  private scene: Phaser.Scene;
  public readonly container: Phaser.GameObjects.Container;
  private paintedText: Phaser.GameObjects.Text;
  private deathText: Phaser.GameObjects.Text;
  private sundialContainer: Phaser.GameObjects.Container;
  private settingsIconGfx!: Phaser.GameObjects.Graphics;
  private settingsActiveHalo!: Phaser.GameObjects.Arc;
  private settingsLabel!: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, eraDate: string) {
    this.scene = scene;
    this.container = scene.add.container(0, 0);
    this.container.setDepth(1000);

    // 1. Restored Top-Left Hand-Painted Stone/Parchment Painter Badge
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

    // 2. Restored Top-Center Circular Carved Stone Sun-Dial (`10.000 BC`)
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
        scale: 1.06,
        duration: 420,
        yoyo: true,
        ease: 'Sine.easeInOut',
      });
    });

    // 3. Sleek Floating Minimalist Archive Cream Capsule Bottom Bar
    const barW = 304;
    const barH = 56;
    const barY = 798;
    const barGfx = scene.add.graphics();
    barGfx.fillStyle(THEME.shadow, 0.22);
    barGfx.fillRoundedRect(195 - barW / 2, barY - barH / 2 + 4, barW, barH, THEME.radius.full);
    barGfx.fillStyle(THEME.bgCard, 0.95);
    barGfx.lineStyle(THEME.borderWidth, THEME.border, 1);
    barGfx.fillRoundedRect(195 - barW / 2, barY - barH / 2, barW, barH, THEME.radius.full);
    barGfx.strokeRoundedRect(195 - barW / 2, barY - barH / 2, barW, barH, THEME.radius.full);
    this.container.add(barGfx);

    const actions: Array<{
      id: ActionIconId;
      label: string;
      x: number;
      event: 'hud:toggle-settings' | 'hud:restart' | 'hud:hint' | 'hud:gallery';
    }> = [
      { id: 'settings', label: 'Settings', x: 84, event: 'hud:toggle-settings' },
      { id: 'restart', label: 'Restart', x: 158, event: 'hud:restart' },
      { id: 'hint', label: 'Hint', x: 232, event: 'hud:hint' },
      { id: 'gallery', label: 'Gallery', x: 306, event: 'hud:gallery' },
    ];

    for (const act of actions) {
      this.createFloatingIcon(act.x, barY, act.id, act.label, () => {
        eventBus.emit(act.event);
      });
    }

    const unsubStats = eventBus.on('hud:stats-changed', ({ painted, deaths }) => {
      this.updateStats(painted, deaths);
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubStats();
    });
  }

  private createFloatingIcon(
    x: number,
    y: number,
    id: ActionIconId,
    label: string,
    onPress: () => void
  ): void {
    const btn = this.scene.add.container(x, y);
    const halo = this.scene.add.circle(0, -4, 18, THEME.bgSecondary, 0);

    const lbl = this.scene.add
      .text(0, 17, label, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '8.5px',
        fontStyle: '700',
        color: THEME.css.inkMuted,
      })
      .setOrigin(0.5);

    if (id === 'restart') {
      // Crisp, complete SVG circular refresh arrow icon
      const svgImg = this.scene.add.image(0, -5, 'icon_restart_svg').setDisplaySize(22, 22);
      btn.add([halo, svgImg, lbl]);
    } else {
      const gfx = this.scene.add.graphics();
      this.drawThinIcon(gfx, id, id === 'hint' ? THEME.accentGold : THEME.inkPrimary);
      if (id === 'settings') {
        this.settingsIconGfx = gfx;
        this.settingsActiveHalo = halo;
        this.settingsLabel = lbl;
      }
      btn.add([halo, gfx, lbl]);
    }

    btn.setSize(62, 50);
    btn.setInteractive({ useHandCursor: true });

    btn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      audioManager.playTap();
      hapticsManager.light();
      this.bounce(btn);
      onPress();
    });

    this.container.add(btn);
  }

  private drawThinIcon(
    g: Phaser.GameObjects.Graphics,
    id: 'settings' | 'hint' | 'gallery',
    color: number
  ): void {
    g.clear();
    g.lineStyle(1.8, color, 1);
    const cy = -5;

    if (id === 'settings') {
      g.strokeCircle(0, cy, 4.2);
      g.strokeCircle(0, cy, 8.6);
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        g.beginPath();
        g.moveTo(Math.cos(a) * 8.6, cy + Math.sin(a) * 8.6);
        g.lineTo(Math.cos(a) * 11.4, cy + Math.sin(a) * 11.4);
        g.strokePath();
      }
    } else if (id === 'hint') {
      g.beginPath();
      g.arc(0, cy - 2, 7, Math.PI * 0.78, Math.PI * 0.22, false);
      g.lineTo(3.5, cy + 7.5);
      g.lineTo(-3.5, cy + 7.5);
      g.closePath();
      g.strokePath();
      g.beginPath();
      g.moveTo(-3, cy + 10.5);
      g.lineTo(3, cy + 10.5);
      g.strokePath();
    } else {
      g.strokeRoundedRect(-10, cy - 8, 20, 16, 3);
      g.beginPath();
      g.moveTo(-8, cy + 5);
      g.lineTo(-2, cy - 1);
      g.lineTo(3, cy + 3);
      g.lineTo(6, cy);
      g.lineTo(9, cy + 5);
      g.strokePath();
      g.fillStyle(color, 1);
      g.fillCircle(5, cy - 3.5, 1.5);
    }
  }

  private bounce(target: Phaser.GameObjects.GameObject): void {
    this.scene.tweens.killTweensOf(target);
    this.scene.tweens.add({
      targets: target,
      scaleX: 0.91,
      scaleY: 0.91,
      duration: 75,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  setSettingsActive(active: boolean): void {
    this.drawThinIcon(
      this.settingsIconGfx,
      'settings',
      active ? THEME.accentGold : THEME.inkPrimary
    );
    this.settingsActiveHalo.setFillStyle(THEME.bgSecondary, active ? 0.95 : 0);
    this.settingsLabel.setColor(active ? THEME.css.accentGold : THEME.css.inkMuted);
  }

  updateStats(painted: number, deaths: number): void {
    const changedPainted = this.paintedText.text !== `Painted: ${painted}`;
    const changedDeath = this.deathText.text !== `Death: ${deaths}`;
    this.paintedText.setText(`Painted: ${painted}`);
    this.deathText.setText(`Death: ${deaths}`);

    if (changedPainted) {
      this.scene.tweens.killTweensOf(this.paintedText);
      this.paintedText.setScale(1.18);
      this.scene.tweens.add({
        targets: this.paintedText,
        scale: 1,
        duration: 220,
        ease: 'Back.easeOut',
      });
    }
    if (changedDeath && deaths > 0) {
      this.deathText.setColor(THEME.css.dangerCrimson);
      this.scene.tweens.killTweensOf(this.deathText);
      this.deathText.setScale(1.18);
      this.scene.tweens.add({
        targets: this.deathText,
        scale: 1,
        duration: 220,
        ease: 'Back.easeOut',
      });
    } else if (deaths === 0) {
      this.deathText.setColor('#2b1e14');
    }
  }

  isPointInHUD(x: number, y: number): boolean {
    if (y >= 760) return true;
    if (y <= 96 && x <= 246) return true;
    return false;
  }

  setVisibleForCapture(visible: boolean): void {
    this.container.setVisible(visible);
  }
}
