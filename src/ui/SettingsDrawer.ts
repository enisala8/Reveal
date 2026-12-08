import Phaser from 'phaser';
import { audioManager } from '../core/AudioManager';
import { hapticsManager } from '../core/HapticsManager';
import { saveSystem } from '../core/SaveSystem';
import { eventBus, type SettingsState } from '../simulation/EventBus';

const INK = 0x2b1e14;

/**
 * Slide-up wooden & parchment Settings Drawer matching docs/references/ref_settings_drawer.jpg.
 */
export class SettingsDrawer {
  private scene: Phaser.Scene;
  private backdrop: Phaser.GameObjects.Rectangle;
  private panel: Phaser.GameObjects.Container;
  private infoToast: Phaser.GameObjects.Container;
  private infoToastText: Phaser.GameObjects.Text;
  private toggles: Record<keyof SettingsState, { knob: Phaser.GameObjects.Container; label: Phaser.GameObjects.Text; track: Phaser.GameObjects.Graphics }> = {} as never;
  public isOpen = false;
  private onToggleChanged?: (open: boolean) => void;
  private openY = 516;
  private closedY = 860;

  constructor(scene: Phaser.Scene, onToggleChanged?: (open: boolean) => void) {
    this.scene = scene;
    this.onToggleChanged = onToggleChanged;

    // Subtle dim backdrop above bottom bar
    this.backdrop = scene.add
      .rectangle(195, 368, 390, 736, 0x0e0a07, 0.34)
      .setDepth(900)
      .setVisible(false)
      .setAlpha(0)
      .setInteractive();
    this.backdrop.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      this.close();
    });

    // Slide-up drawer panel (sits cleanly behind the bottom parchment bar depth 1000)
    this.panel = scene.add.container(195, this.closedY);
    this.panel.setDepth(950);
    this.panel.setVisible(false);

    this.buildPanelGraphics();
    this.buildControls();

    // Small minimalist info bubble for "HOW TO PLAY" / "MAIN MENU"
    this.infoToast = scene.add.container(195, 456);
    this.infoToast.setDepth(1300);
    this.infoToast.setVisible(false);
    const toastBg = scene.add.graphics();
    toastBg.fillStyle(0x16110c, 0.24);
    toastBg.fillRoundedRect(-150, -34, 300, 72, 14);
    toastBg.fillStyle(0xfaf6ec, 0.99);
    toastBg.fillRoundedRect(-150, -37, 300, 72, 14);
    this.infoToastText = scene.add
      .text(0, -1, '', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '12px',
        fontStyle: '700',
        color: '#2b1e14',
        align: 'center',
        wordWrap: { width: 274 },
      })
      .setOrigin(0.5);
    this.infoToast.add([toastBg, this.infoToastText]);
  }

  private buildPanelGraphics(): void {
    const g = this.scene.add.graphics();
    const w = 374;
    const h = 236;

    // Outer drop shadow
    g.fillStyle(0x120d08, 0.35);
    g.fillRoundedRect(-w / 2, 4, w, h, 14);

    // Timber wood frame
    g.fillStyle(0x9a6b3d, 1);
    g.lineStyle(2.4, INK, 1);
    g.fillRoundedRect(-w / 2, 0, w, h, 12);
    g.strokeRoundedRect(-w / 2, 0, w, h, 12);

    // Warm parchment interior
    g.fillStyle(0xf1e2c1, 1);
    g.lineStyle(1.9, INK, 1);
    g.fillRoundedRect(-w / 2 + 12, 16, w - 24, h - 22, 7);
    g.strokeRoundedRect(-w / 2 + 12, 16, w - 24, h - 22, 7);

    // Corner rivets
    g.fillStyle(0x74695c, 1);
    for (const [rx, ry] of [
      [-w / 2 + 21, 25],
      [w / 2 - 21, 25],
      [-w / 2 + 21, h - 18],
      [w / 2 - 21, h - 18],
    ]) {
      g.fillCircle(rx, ry, 3);
      g.strokeCircle(rx, ry, 3);
    }

    // Bone-decorated stone header banner: SETTINGS
    const drawCrossedBones = (bx: number): void => {
      g.fillStyle(0xf7efd8, 1);
      g.lineStyle(1.8, INK, 1);
      // Bone bar
      g.fillRoundedRect(bx - 16, -6, 32, 10, 4);
      g.strokeRoundedRect(bx - 16, -6, 32, 10, 4);
      // Bone knobs
      for (const [kx, ky] of [
        [bx - 16, -7],
        [bx - 16, 4],
        [bx + 16, -7],
        [bx + 16, 4],
      ]) {
        g.fillCircle(kx, ky, 4.5);
        g.strokeCircle(kx, ky, 4.5);
      }
    };
    drawCrossedBones(-66);
    drawCrossedBones(66);

    g.fillStyle(0xc8c0b1, 1);
    g.lineStyle(2.2, INK, 1);
    g.fillRoundedRect(-64, -18, 128, 36, 10);
    g.strokeRoundedRect(-64, -18, 128, 36, 10);

    const headerText = this.scene.add
      .text(0, 0, 'SETTINGS', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '19px',
        fontStyle: '700',
        color: '#2b1e14',
      })
      .setOrigin(0.5);

    // Invisible blocker so dragging inside settings never starts capture
    const blocker = this.scene.add.rectangle(0, h / 2, w, h, 0x000000, 0).setInteractive();
    blocker.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
    });

    this.panel.add([blocker, g, headerText]);
  }

  private buildControls(): void {
    const settings = saveSystem.getSettings();

    // Row 1 Left: SOUND
    this.addSettingIcon(-152, 56, 'sound');
    this.panel.add(
      this.scene.add
        .text(-132, 56, 'SOUND', {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '14.5px',
          fontStyle: '700',
          color: '#2b1e14',
        })
        .setOrigin(0, 0.5)
    );
    this.createToggle('sound', -34, 56, settings.sound);

    // Row 1 Right: MUSIC
    this.addSettingIcon(20, 56, 'music');
    this.panel.add(
      this.scene.add
        .text(38, 56, 'MUSIC', {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '14.5px',
          fontStyle: '700',
          color: '#2b1e14',
        })
        .setOrigin(0, 0.5)
    );
    this.createToggle('music', 130, 56, settings.music);

    // Row 2 Left: HAPTICS
    this.addSettingIcon(-152, 106, 'haptics');
    this.panel.add(
      this.scene.add
        .text(-132, 106, 'HAPTICS', {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '14.5px',
          fontStyle: '700',
          color: '#2b1e14',
        })
        .setOrigin(0, 0.5)
    );
    this.createToggle('haptics', -34, 106, settings.haptics);

    // Row 2 Right: MAIN MENU & HOW TO PLAY stone buttons
    this.createStonePill(44, 106, 74, 32, 'MAIN MENU', () => {
      this.showToast('Era Selection Menu unlocks in Phase 3.\nStay tuned for the spinning Time-Wheel!');
    });
    this.createStonePill(124, 106, 78, 32, 'HOW TO PLAY', () => {
      this.showToast('Hold & drag anywhere to slow time and frame a moment.\nRelease to sketch & etch it onto the cave wall!');
    });

    // Bottom Row: Bone-framed RESUME button + X close button
    this.createResumeButton(0, 168);
    this.createCloseButton(138, 168);
  }

  private addSettingIcon(x: number, y: number, type: 'sound' | 'music' | 'haptics'): void {
    const g = this.scene.add.graphics();
    g.lineStyle(1.8, INK, 1);
    g.fillStyle(0x4b3828, 1);

    if (type === 'sound') {
      g.fillRect(x - 10, y - 4, 5, 8);
      g.beginPath();
      g.moveTo(x - 5, y - 4);
      g.lineTo(x + 2, y - 9);
      g.lineTo(x + 2, y + 9);
      g.lineTo(x - 5, y + 4);
      g.closePath();
      g.fillPath();
      g.beginPath();
      g.arc(x + 4, y, 5, -0.7, 0.7);
      g.strokePath();
      g.beginPath();
      g.arc(x + 5, y, 8.5, -0.7, 0.7);
      g.strokePath();
    } else if (type === 'music') {
      g.fillCircle(x - 5, y + 6, 3.4);
      g.fillCircle(x + 5, y + 4, 3.4);
      g.lineStyle(2.1, INK, 1);
      g.beginPath();
      g.moveTo(x - 2, y + 5);
      g.lineTo(x - 2, y - 8);
      g.lineTo(x + 8, y - 10);
      g.lineTo(x + 8, y + 3);
      g.strokePath();
    } else {
      // Vibrating phone icon
      g.fillStyle(0xf5e8cb, 1);
      g.fillRoundedRect(x - 6, y - 10, 12, 20, 2.5);
      g.strokeRoundedRect(x - 6, y - 10, 12, 20, 2.5);
      g.beginPath();
      g.moveTo(x - 10, y - 5);
      g.lineTo(x - 12, y);
      g.lineTo(x - 10, y + 5);
      g.moveTo(x + 10, y - 5);
      g.lineTo(x + 12, y);
      g.lineTo(x + 10, y + 5);
      g.strokePath();
    }
    this.panel.add(g);
  }

  private createToggle(key: keyof SettingsState, cx: number, cy: number, initial: boolean): void {
    const track = this.scene.add.graphics();
    const drawTrack = (on: boolean) => {
      track.clear();
      track.fillStyle(on ? 0x9c6e3f : 0x7b7166, 1);
      track.lineStyle(1.8, INK, 1);
      track.fillRoundedRect(cx - 28, cy - 13, 56, 26, 7);
      track.strokeRoundedRect(cx - 28, cy - 13, 56, 26, 7);
    };
    drawTrack(initial);

    const knob = this.scene.add.container(cx + (initial ? 11 : -11), cy);
    const knobBg = this.scene.add.graphics();
    knobBg.fillStyle(0xd2cbc0, 1);
    knobBg.lineStyle(1.8, INK, 1);
    knobBg.fillRoundedRect(-15, -13, 30, 26, 6);
    knobBg.strokeRoundedRect(-15, -13, 30, 26, 6);

    const label = this.scene.add
      .text(0, 0, initial ? 'ON' : 'OFF', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '10.5px',
        fontStyle: '700',
        color: '#2b1e14',
      })
      .setOrigin(0.5);
    knob.add([knobBg, label]);

    const hit = this.scene.add
      .rectangle(cx, cy, 62, 32, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    hit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      const current = saveSystem.getSettings()[key];
      const next = !current;
      const updated = saveSystem.updateSettings({ [key]: next });
      audioManager.playTap();
      hapticsManager.light();

      drawTrack(next);
      label.setText(next ? 'ON' : 'OFF');
      this.scene.tweens.add({
        targets: knob,
        x: cx + (next ? 11 : -11),
        duration: 120,
        ease: 'Quad.easeOut',
      });
      eventBus.emit('settings:changed', updated);
    });

    this.toggles[key] = { knob, label, track };
    this.panel.add([track, knob, hit]);
  }

  private createStonePill(
    cx: number,
    cy: number,
    w: number,
    h: number,
    text: string,
    onPress: () => void
  ): void {
    const btn = this.scene.add.container(cx, cy);
    const g = this.scene.add.graphics();
    g.fillStyle(0x2b1e14, 0.22);
    g.fillRoundedRect(-w / 2, -h / 2 + 2, w, h, 8);
    g.fillStyle(0xc8c2b4, 1);
    g.lineStyle(1.8, INK, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 8);

    const lbl = this.scene.add
      .text(0, 0, text, {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '10px',
        fontStyle: '700',
        color: '#2b1e14',
      })
      .setOrigin(0.5);

    btn.add([g, lbl]);
    btn.setSize(w, h);
    btn.setInteractive({ useHandCursor: true });
    btn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      audioManager.playTap();
      hapticsManager.light();
      this.scene.tweens.add({
        targets: btn,
        scale: 0.93,
        duration: 70,
        yoyo: true,
      });
      onPress();
    });
    this.panel.add(btn);
  }

  private createResumeButton(cx: number, cy: number): void {
    const btn = this.scene.add.container(cx, cy);
    const g = this.scene.add.graphics();
    const w = 132;
    const h = 42;

    // Parchment center
    g.fillStyle(0xf5e9cc, 1);
    g.lineStyle(2, INK, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 9);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 9);

    // Bone-style corner accents (matching ref_settings_drawer)
    g.fillStyle(0xf8f0dc, 1);
    for (const [bx, by] of [
      [-w / 2, -h / 2],
      [w / 2, -h / 2],
      [-w / 2, h / 2],
      [w / 2, h / 2],
    ]) {
      g.fillCircle(bx, by, 5.5);
      g.strokeCircle(bx, by, 5.5);
    }

    // Crisp green checkmark
    g.lineStyle(3.2, 0x3b8c3b, 1);
    g.beginPath();
    g.moveTo(-46, 0);
    g.lineTo(-39, 7);
    g.lineTo(-28, -7);
    g.strokePath();

    const lbl = this.scene.add
      .text(12, 0, 'RESUME', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '16px',
        fontStyle: '700',
        color: '#2b1e14',
      })
      .setOrigin(0.5);

    btn.add([g, lbl]);
    btn.setSize(w + 12, h + 12);
    btn.setInteractive({ useHandCursor: true });
    btn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      audioManager.playTap();
      hapticsManager.light();
      this.close();
    });
    this.panel.add(btn);
  }

  private createCloseButton(cx: number, cy: number): void {
    const btn = this.scene.add.container(cx, cy);
    const g = this.scene.add.graphics();
    g.lineStyle(3.4, 0x4b3828, 1);
    g.beginPath();
    g.moveTo(-8, -8);
    g.lineTo(8, 8);
    g.moveTo(8, -8);
    g.lineTo(-8, 8);
    g.strokePath();
    btn.add(g);
    btn.setSize(34, 34);
    btn.setInteractive({ useHandCursor: true });
    btn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      audioManager.playTap();
      hapticsManager.light();
      this.close();
    });
    this.panel.add(btn);
  }

  private showToast(message: string): void {
    this.infoToastText.setText(message);
    this.infoToast.setVisible(true);
    this.infoToast.setAlpha(0);
    this.infoToast.setScale(0.92);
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
            duration: 220,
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
