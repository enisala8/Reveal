import Phaser from 'phaser';
import { audioManager } from '../core/AudioManager';
import { hapticsManager } from '../core/HapticsManager';
import { saveSystem } from '../core/SaveSystem';
import { eventBus, type SettingsState } from '../simulation/EventBus';
import { THEME } from './theme';

/**
 * Slide-up Minimalist Archive Settings Drawer (#FAF6EE card, 1.5px #D4C7B4 border,
 * antique gold #C89B4B toggles & Resume button) hovering smoothly above the bottom pill bar.
 */
export class SettingsDrawer {
  private scene: Phaser.Scene;
  private backdrop: Phaser.GameObjects.Rectangle;
  private panel: Phaser.GameObjects.Container;
  private infoToast: Phaser.GameObjects.Container;
  private infoToastText: Phaser.GameObjects.Text;
  public isOpen = false;
  private onToggleChanged?: (open: boolean) => void;
  private openY = 492;
  private closedY = 860;

  constructor(scene: Phaser.Scene, onToggleChanged?: (open: boolean) => void) {
    this.scene = scene;
    this.onToggleChanged = onToggleChanged;

    this.backdrop = scene.add
      .rectangle(195, 380, 390, 760, THEME.shadow, 0.32)
      .setDepth(900)
      .setVisible(false)
      .setAlpha(0)
      .setInteractive();
    this.backdrop.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      this.close();
    });

    this.panel = scene.add.container(195, this.closedY);
    this.panel.setDepth(950);
    this.panel.setVisible(false);

    this.buildCard();
    this.buildControls();

    // Minimalist borderless info toast for Main Menu / How to Play
    this.infoToast = scene.add.container(195, 434);
    this.infoToast.setDepth(1300);
    this.infoToast.setVisible(false);
    const toastBg = scene.add.graphics();
    toastBg.fillStyle(THEME.shadow, 0.2);
    toastBg.fillRoundedRect(-150, -32, 300, 68, THEME.radius.pill);
    toastBg.fillStyle(THEME.bgCard, 0.99);
    toastBg.fillRoundedRect(-150, -35, 300, 68, THEME.radius.pill);
    this.infoToastText = scene.add
      .text(0, -1, '', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '12px',
        fontStyle: '700',
        color: THEME.css.inkPrimary,
        align: 'center',
        wordWrap: { width: 274 },
      })
      .setOrigin(0.5);
    this.infoToast.add([toastBg, this.infoToastText]);
  }

  private buildCard(): void {
    const w = 336;
    const h = 266;

    const blocker = this.scene.add.rectangle(0, h / 2, w, h, 0x000000, 0).setInteractive();
    blocker.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
    });

    const g = this.scene.add.graphics();
    // Soft ambient shadow
    g.fillStyle(THEME.shadow, 0.22);
    g.fillRoundedRect(-w / 2, 5, w, h, THEME.radius.card);
    // Warm cream card + hairline border
    g.fillStyle(THEME.bgCard, 0.99);
    g.lineStyle(THEME.borderWidth, THEME.border, 1);
    g.fillRoundedRect(-w / 2, 0, w, h, THEME.radius.card);
    g.strokeRoundedRect(-w / 2, 0, w, h, THEME.radius.card);

    // Subtle header hairline divider
    g.lineStyle(1, THEME.bgSecondary, 1);
    g.beginPath();
    g.moveTo(-w / 2 + 20, 44);
    g.lineTo(w / 2 - 20, 44);
    g.strokePath();

    const header = this.scene.add
      .text(0, 23, 'SETTINGS', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '15px',
        fontStyle: '600',
        color: THEME.css.inkPrimary,
        letterSpacing: 1.5,
      })
      .setOrigin(0.5);

    // Minimal X close button top-right
    const closeBtn = this.scene.add.container(w / 2 - 26, 23);
    const cg = this.scene.add.graphics();
    cg.lineStyle(1.9, THEME.inkMuted, 1);
    cg.beginPath();
    cg.moveTo(-6, -6);
    cg.lineTo(6, 6);
    cg.moveTo(6, -6);
    cg.lineTo(-6, 6);
    cg.strokePath();
    closeBtn.add(cg).setSize(32, 32).setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', (p: Phaser.Input.Pointer) => {
      p.event?.stopPropagation();
      audioManager.playTap();
      hapticsManager.light();
      this.close();
    });

    this.panel.add([blocker, g, header, closeBtn]);
  }

  private buildControls(): void {
    const settings = saveSystem.getSettings();

    // 3 clean minimalist toggle rows
    this.createSettingRow('sound', 'Sound Effects', 72, settings.sound);
    this.createSettingRow('music', 'Ambient Music', 110, settings.music);
    this.createSettingRow('haptics', 'Haptic Feedback', 148, settings.haptics);

    // Secondary buttons row: Main Menu & How to Play
    this.createSecondaryButton(-76, 192, 138, 32, 'Main Menu', () => {
      this.showToast('Era Selection Menu unlocks in Phase 3.\nStay tuned for the spinning Time-Wheel!');
    });
    this.createSecondaryButton(76, 192, 138, 32, 'How to Play', () => {
      this.showToast('Hold & drag anywhere to slow time and frame a moment.\nRelease to sketch & etch it onto the cave wall!');
    });

    // Primary antique-gold Resume pill button
    this.createPrimaryButton(0, 236, 290, 36, 'Resume', () => {
      this.close();
    });
  }

  private createSettingRow(
    key: keyof SettingsState,
    label: string,
    y: number,
    initial: boolean
  ): void {
    const iconGfx = this.scene.add.graphics();
    iconGfx.lineStyle(1.7, THEME.inkMuted, 1);
    const ix = -132;
    if (key === 'sound') {
      iconGfx.strokeRect(ix - 7, y - 3, 4, 6);
      iconGfx.beginPath();
      iconGfx.moveTo(ix - 3, y - 3);
      iconGfx.lineTo(ix + 2, y - 7);
      iconGfx.lineTo(ix + 2, y + 7);
      iconGfx.lineTo(ix - 3, y + 3);
      iconGfx.strokePath();
      iconGfx.beginPath();
      iconGfx.arc(ix + 4, y, 4.5, -0.7, 0.7);
      iconGfx.strokePath();
    } else if (key === 'music') {
      iconGfx.strokeCircle(ix - 4, y + 4, 2.8);
      iconGfx.strokeCircle(ix + 5, y + 2, 2.8);
      iconGfx.beginPath();
      iconGfx.moveTo(ix - 1.5, y + 3);
      iconGfx.lineTo(ix - 1.5, y - 7);
      iconGfx.lineTo(ix + 7.5, y - 9);
      iconGfx.lineTo(ix + 7.5, y + 1);
      iconGfx.strokePath();
    } else {
      iconGfx.strokeRoundedRect(ix - 5, y - 8, 10, 16, 2.5);
      iconGfx.beginPath();
      iconGfx.moveTo(ix - 9, y - 4);
      iconGfx.lineTo(ix - 11, y);
      iconGfx.lineTo(ix - 9, y + 4);
      iconGfx.moveTo(ix + 9, y - 4);
      iconGfx.lineTo(ix + 11, y);
      iconGfx.lineTo(ix + 9, y + 4);
      iconGfx.strokePath();
    }

    const txt = this.scene.add
      .text(-110, y, label, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '13.5px',
        fontStyle: '700',
        color: THEME.css.inkPrimary,
      })
      .setOrigin(0, 0.5);

    // Clean pill switch
    const tx = 116;
    const track = this.scene.add.graphics();
    const drawTrack = (on: boolean) => {
      track.clear();
      track.fillStyle(on ? THEME.accentGold : THEME.bgSecondary, 1);
      track.lineStyle(1.3, on ? THEME.accentGoldDark : THEME.border, 1);
      track.fillRoundedRect(tx - 24, y - 12, 48, 24, 12);
      track.strokeRoundedRect(tx - 24, y - 12, 48, 24, 12);
    };
    drawTrack(initial);

    const knob = this.scene.add.circle(tx + (initial ? 11 : -11), y, 9, THEME.bgCard, 1);
    knob.setStrokeStyle(1.2, THEME.border, 0.8);

    const hit = this.scene.add
      .rectangle(tx, y, 56, 30, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    hit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      const next = !saveSystem.getSettings()[key];
      const updated = saveSystem.updateSettings({ [key]: next });
      audioManager.playTap();
      hapticsManager.light();
      drawTrack(next);
      this.scene.tweens.add({
        targets: knob,
        x: tx + (next ? 11 : -11),
        duration: 120,
        ease: 'Quad.easeOut',
      });
      eventBus.emit('settings:changed', updated);
    });

    this.panel.add([iconGfx, txt, track, knob, hit]);
  }

  private createSecondaryButton(
    cx: number,
    cy: number,
    w: number,
    h: number,
    label: string,
    onPress: () => void
  ): void {
    const btn = this.scene.add.container(cx, cy);
    const g = this.scene.add.graphics();
    g.fillStyle(THEME.bgSecondary, 1);
    g.lineStyle(THEME.borderWidth, THEME.border, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);

    const txt = this.scene.add
      .text(0, 0, label, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '12.5px',
        fontStyle: '700',
        color: THEME.css.inkPrimary,
      })
      .setOrigin(0.5);

    btn.add([g, txt]).setSize(w, h).setInteractive({ useHandCursor: true });
    btn.on('pointerdown', (p: Phaser.Input.Pointer) => {
      p.event?.stopPropagation();
      audioManager.playTap();
      hapticsManager.light();
      onPress();
    });
    this.panel.add(btn);
  }

  private createPrimaryButton(
    cx: number,
    cy: number,
    w: number,
    h: number,
    label: string,
    onPress: () => void
  ): void {
    const btn = this.scene.add.container(cx, cy);
    const g = this.scene.add.graphics();
    g.fillStyle(THEME.accentGold, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 12);

    const txt = this.scene.add
      .text(0, 0, label, {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '14.5px',
        fontStyle: '600',
        color: THEME.css.white,
      })
      .setOrigin(0.5);

    btn.add([g, txt]).setSize(w, h).setInteractive({ useHandCursor: true });
    btn.on('pointerdown', (p: Phaser.Input.Pointer) => {
      p.event?.stopPropagation();
      audioManager.playTap();
      hapticsManager.light();
      onPress();
    });
    this.panel.add(btn);
  }

  private showToast(message: string): void {
    this.infoToastText.setText(message);
    this.infoToast.setVisible(true).setAlpha(0).setScale(0.93);
    this.scene.tweens.killTweensOf(this.infoToast);
    this.scene.tweens.add({
      targets: this.infoToast,
      alpha: 1,
      scale: 1,
      duration: 180,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.scene.time.delayedCall(2500, () => {
          this.scene.tweens.add({
            targets: this.infoToast,
            alpha: 0,
            duration: 200,
            onComplete: () => this.infoToast.setVisible(false),
          });
        });
      },
    });
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.onToggleChanged?.(true);

    this.backdrop.setVisible(true);
    this.panel.setVisible(true);
    this.scene.tweens.killTweensOf([this.backdrop, this.panel]);

    this.scene.tweens.add({
      targets: this.backdrop,
      alpha: 1,
      duration: 180,
      ease: 'Quad.easeOut',
    });
    this.scene.tweens.add({
      targets: this.panel,
      y: this.openY,
      duration: 240,
      ease: 'Back.easeOut',
    });
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.onToggleChanged?.(false);
    this.infoToast.setVisible(false);
    this.scene.tweens.killTweensOf([this.backdrop, this.panel]);

    this.scene.tweens.add({
      targets: this.backdrop,
      alpha: 0,
      duration: 160,
      onComplete: () => {
        if (!this.isOpen) this.backdrop.setVisible(false);
      },
    });
    this.scene.tweens.add({
      targets: this.panel,
      y: this.closedY,
      duration: 200,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (!this.isOpen) this.panel.setVisible(false);
      },
    });
  }
}
