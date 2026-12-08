import Phaser from 'phaser';
import { audioManager } from '../core/AudioManager';
import { hapticsManager } from '../core/HapticsManager';
import { eventBus } from '../simulation/EventBus';
import { THEME } from './theme';

type ActionIconId = 'settings' | 'restart' | 'hint' | 'gallery';

/**
 * Unified Minimalist Archive In-Game HUD:
 * - Compact cream-and-brass top-left Painted/Death badge
 * - Compact cream-and-brass top-center 10.000 BC pill badge
 * - Floating cream capsule bottom bar with 4 borderless thin-line icons
 */
export class DynamicHUD {
  private scene: Phaser.Scene;
  public readonly container: Phaser.GameObjects.Container;
  private paintedText: Phaser.GameObjects.Text;
  private deathText: Phaser.GameObjects.Text;
  private eraPillContainer: Phaser.GameObjects.Container;
  private settingsIconGfx!: Phaser.GameObjects.Graphics;
  private settingsActiveHalo!: Phaser.GameObjects.Arc;
  private settingsLabel!: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, eraDate: string) {
    this.scene = scene;
    this.container = scene.add.container(0, 0);
    this.container.setDepth(1000);

    // 1. Top-Left Minimalist Archive Stat Badge (compact ~122x48)
    const badgeGfx = scene.add.graphics();
    badgeGfx.fillStyle(THEME.shadow, 0.16);
    badgeGfx.fillRoundedRect(14, 17, 122, 48, THEME.radius.pill);
    badgeGfx.fillStyle(THEME.bgCard, 0.94);
    badgeGfx.lineStyle(THEME.borderWidth, THEME.border, 1);
    badgeGfx.fillRoundedRect(14, 14, 122, 48, THEME.radius.pill);
    badgeGfx.strokeRoundedRect(14, 14, 122, 48, THEME.radius.pill);

    // Subtle secondary emblem circle + minimal brush/spark stroke icon
    badgeGfx.fillStyle(THEME.bgSecondary, 1);
    badgeGfx.fillCircle(36, 38, 14);
    badgeGfx.lineStyle(1.7, THEME.accentGold, 1);
    badgeGfx.beginPath();
    badgeGfx.moveTo(31, 43);
    badgeGfx.lineTo(40, 34);
    badgeGfx.strokePath();
    badgeGfx.fillStyle(THEME.inkPrimary, 1);
    badgeGfx.fillCircle(41.5, 32.5, 2.3);

    this.paintedText = scene.add
      .text(58, 29, 'Painted: 0', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '11.5px',
        fontStyle: '800',
        color: THEME.css.inkPrimary,
      })
      .setOrigin(0, 0.5);

    this.deathText = scene.add
      .text(58, 47, 'Death: 0', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '11.5px',
        fontStyle: '700',
        color: THEME.css.inkMuted,
      })
      .setOrigin(0, 0.5);

    this.container.add([badgeGfx, this.paintedText, this.deathText]);

    // 2. Top-Center Compact Cream & Brass Era Pill (`10.000 BC`)
    this.eraPillContainer = scene.add.container(204, 38);
    const pillW = 108;
    const pillH = 38;
    const pillGfx = scene.add.graphics();
    pillGfx.fillStyle(THEME.shadow, 0.16);
    pillGfx.fillRoundedRect(-pillW / 2, -pillH / 2 + 3, pillW, pillH, 19);
    pillGfx.fillStyle(THEME.bgCard, 0.95);
    pillGfx.lineStyle(THEME.borderWidth, THEME.accentGold, 0.9);
    pillGfx.fillRoundedRect(-pillW / 2, -pillH / 2, pillW, pillH, 19);
    pillGfx.strokeRoundedRect(-pillW / 2, -pillH / 2, pillW, pillH, 19);

    // Thin-line sun icon in antique gold
    const sx = -35;
    pillGfx.lineStyle(1.6, THEME.accentGold, 1);
    pillGfx.strokeCircle(sx, 0, 5.2);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      pillGfx.beginPath();
      pillGfx.moveTo(sx + Math.cos(a) * 7.5, Math.sin(a) * 7.5);
      pillGfx.lineTo(sx + Math.cos(a) * 10, Math.sin(a) * 10);
      pillGfx.strokePath();
    }

    const eraLabel = scene.add
      .text(10, 0, eraDate, {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '12px',
        fontStyle: '600',
        color: THEME.css.inkPrimary,
      })
      .setOrigin(0.5);

    this.eraPillContainer.add([pillGfx, eraLabel]);
    this.eraPillContainer.setSize(pillW, pillH);
    this.eraPillContainer.setInteractive({ useHandCursor: true });

    this.eraPillContainer.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      audioManager.playTap();
      hapticsManager.light();
      this.bounce(this.eraPillContainer);
      eventBus.emit('hud:toggle-tooltip');
    });

    this.container.add(this.eraPillContainer);

    // Gentle pulse once at level start
    scene.time.delayedCall(600, () => {
      scene.tweens.add({
        targets: this.eraPillContainer,
        scale: 1.06,
        duration: 420,
        yoyo: true,
        ease: 'Sine.easeInOut',
      });
    });

    // 3. Bottom Floating Cream Capsule Bar (4 borderless thin-line icons)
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

    const actions: Array<{ id: ActionIconId; label: string; x: number; event: 'hud:toggle-settings' | 'hud:restart' | 'hud:hint' | 'hud:gallery' }> = [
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

    eventBus.on('hud:stats-changed', ({ painted, deaths }) => {
      this.updateStats(painted, deaths);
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
    const gfx = this.scene.add.graphics();
    this.drawThinIcon(gfx, id, id === 'hint' ? THEME.accentGold : THEME.inkPrimary);

    const lbl = this.scene.add
      .text(0, 17, label, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '8.5px',
        fontStyle: '700',
        color: THEME.css.inkMuted,
      })
      .setOrigin(0.5);

    if (id === 'settings') {
      this.settingsIconGfx = gfx;
      this.settingsActiveHalo = halo;
      this.settingsLabel = lbl;
    }

    btn.add([halo, gfx, lbl]);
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

  private drawThinIcon(g: Phaser.GameObjects.Graphics, id: ActionIconId, color: number): void {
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
    } else if (id === 'restart') {
      g.beginPath();
      g.arc(0, cy, 9, -Math.PI * 0.6, Math.PI * 0.95);
      g.strokePath();
      g.beginPath();
      g.moveTo(-4, cy - 12);
      g.lineTo(1, cy - 8.5);
      g.lineTo(-4, cy - 5);
      g.strokePath();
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
      this.deathText.setColor(THEME.css.inkMuted);
    }
  }

  isPointInHUD(x: number, y: number): boolean {
    if (y >= 760) return true;
    if (y <= 70 && x <= 264) return true;
    return false;
  }

  setVisibleForCapture(visible: boolean): void {
    this.container.setVisible(visible);
  }
}
