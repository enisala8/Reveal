import Phaser from 'phaser';
import { audioManager } from '../core/AudioManager';
import { hapticsManager } from '../core/HapticsManager';
import { saveSystem } from '../core/SaveSystem';
import type { EndingDef } from '../simulation/WorldStateMachine';
import { THEME } from './theme';

/**
 * Unified Minimalist Archive Ending Overlay for all 5 Episode 1 Endings
 * (#FAF6EE card, 1.5px #D4C7B4 border, antique gold #C89B4B victory badge / muted crimson bad badge).
 */
export class EndingOverlay {
  private scene: Phaser.Scene;
  private root: Phaser.GameObjects.Container;
  public isOpen = false;
  private onReplay: () => void;

  constructor(scene: Phaser.Scene, onReplay: () => void) {
    this.scene = scene;
    this.onReplay = onReplay;
    this.root = scene.add.container(0, 0).setDepth(1700).setVisible(false);
  }

  show(episodeId: string, ending: EndingDef, painted: number, deaths: number): void {
    this.isOpen = true;
    this.root.removeAll(true);

    const isVictory = ending.type === 'victory';
    const unlocked = saveSystem.getUnlockedEndings(episodeId);

    const backdrop = this.scene.add
      .rectangle(195, 422, 390, 844, THEME.shadow, 0.56)
      .setInteractive();
    backdrop.on('pointerdown', (p: Phaser.Input.Pointer) => p.event?.stopPropagation());

    const card = this.scene.add.container(195, 412);
    const w = 324;
    const h = 356;

    const blocker = this.scene.add.rectangle(0, 0, w, h, 0x000000, 0).setInteractive();
    blocker.on('pointerdown', (p: Phaser.Input.Pointer) => p.event?.stopPropagation());

    const g = this.scene.add.graphics();
    // Soft ambient shadow
    g.fillStyle(THEME.shadow, 0.32);
    g.fillRoundedRect(-w / 2, -h / 2 + 6, w, h, THEME.radius.card);
    // Clean cream Archive card + 1.5px sand border
    g.fillStyle(THEME.bgCard, 1);
    g.lineStyle(THEME.borderWidth, THEME.border, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, THEME.radius.card);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, THEME.radius.card);

    // Minimal top status pill (antique gold for Victory, archival crimson for Disaster)
    const accentColor = isVictory ? THEME.accentGold : THEME.dangerCrimson;
    g.fillStyle(accentColor, 1);
    g.fillRoundedRect(-86, -h / 2 - 15, 172, 30, 15);

    const badgeText = this.scene.add
      .text(0, -h / 2, `${isVictory ? '✦' : '✕'}  ${ending.label}`, {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '12px',
        fontStyle: '600',
        color: THEME.css.white,
        letterSpacing: 0.8,
      })
      .setOrigin(0.5);

    const title = this.scene.add
      .text(0, -108, ending.title, {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '20px',
        fontStyle: '700',
        color: isVictory ? THEME.css.inkPrimary : THEME.css.dangerCrimson,
        align: 'center',
      })
      .setOrigin(0.5);

    const epilogue = this.scene.add
      .text(0, -34, ending.epilogue, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '13.5px',
        fontStyle: '600',
        color: THEME.css.inkMuted,
        align: 'center',
        lineSpacing: 4,
        wordWrap: { width: 272 },
      })
      .setOrigin(0.5);

    // Secondary surface stats pill (#EAE2D3)
    const statsBg = this.scene.add.graphics();
    statsBg.fillStyle(THEME.bgSecondary, 1);
    statsBg.lineStyle(1, THEME.border, 1);
    statsBg.fillRoundedRect(-124, 28, 248, 40, 12);
    statsBg.strokeRoundedRect(-124, 28, 248, 40, 12);

    const statsText = this.scene.add
      .text(0, 48, `Painted: ${painted}    •    Death: ${deaths}`, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '13.5px',
        fontStyle: '800',
        color: THEME.css.inkPrimary,
      })
      .setOrigin(0.5);

    const progressText = this.scene.add
      .text(0, 90, `Episode 1 Endings Unlocked: ${unlocked.length} / 5`, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '11.5px',
        fontStyle: '700',
        color: THEME.css.inkMuted,
      })
      .setOrigin(0.5);

    // Primary antique-gold Play Again button
    const replayBtn = this.scene.add.container(0, 136);
    const rbg = this.scene.add.graphics();
    rbg.fillStyle(THEME.accentGold, 1);
    rbg.fillRoundedRect(-110, -21, 220, 42, 14);
    const rlbl = this.scene.add
      .text(0, 0, 'PLAY AGAIN', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '15px',
        fontStyle: '600',
        color: THEME.css.white,
        letterSpacing: 0.8,
      })
      .setOrigin(0.5);
    replayBtn.add([rbg, rlbl]).setSize(220, 42).setInteractive({ useHandCursor: true });
    replayBtn.on('pointerdown', (p: Phaser.Input.Pointer) => {
      p.event?.stopPropagation();
      audioManager.playTap();
      hapticsManager.light();
      this.close();
      this.onReplay();
    });

    card.add([blocker, g, badgeText, title, epilogue, statsBg, statsText, progressText, replayBtn]);
    this.root.add([backdrop, card]);

    this.root.setVisible(true).setAlpha(0);
    card.setScale(0.9);
    this.scene.tweens.add({ targets: this.root, alpha: 1, duration: 220 });
    this.scene.tweens.add({ targets: card, scale: 1, duration: 280, ease: 'Back.easeOut' });
  }

  close(): void {
    this.isOpen = false;
    this.root.setVisible(false);
    this.root.removeAll(true);
  }
}
