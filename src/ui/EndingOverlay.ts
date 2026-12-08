import Phaser from 'phaser';
import { audioManager } from '../core/AudioManager';
import { hapticsManager } from '../core/HapticsManager';
import { saveSystem } from '../core/SaveSystem';
import type { EndingDef } from '../simulation/WorldStateMachine';

const INK = 0x2b1e14;

/**
 * Displays the Episode 1 Ending Overlay for all 5 Endings (2 Victories, 3 Bad Endings)
 * with stats, unlocked endings progress, and Play Again action.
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
      .rectangle(195, 422, 390, 844, isVictory ? 0x1a140c : 0x1c0b0a, 0.68)
      .setInteractive();
    backdrop.on('pointerdown', (p: Phaser.Input.Pointer) => p.event?.stopPropagation());

    const card = this.scene.add.container(195, 412);
    const w = 328;
    const h = 368;

    const blocker = this.scene.add.rectangle(0, 0, w, h, 0x000000, 0).setInteractive();
    blocker.on('pointerdown', (p: Phaser.Input.Pointer) => p.event?.stopPropagation());

    const g = this.scene.add.graphics();
    // Drop shadow
    g.fillStyle(0x0c0805, 0.45);
    g.fillRoundedRect(-w / 2, -h / 2 + 6, w, h, 20);
    // Outer wood/gold or crimson frame
    g.fillStyle(isVictory ? 0xb58237 : 0x8f342a, 1);
    g.lineStyle(2.6, INK, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 18);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 18);

    // Warm cream parchment inner card
    g.fillStyle(0xf8efe0, 1);
    g.lineStyle(2, INK, 1);
    g.fillRoundedRect(-w / 2 + 10, -h / 2 + 10, w - 20, h - 20, 12);
    g.strokeRoundedRect(-w / 2 + 10, -h / 2 + 10, w - 20, h - 20, 12);

    // Top badge pill
    g.fillStyle(isVictory ? 0xe9b949 : 0xc64538, 1);
    g.lineStyle(2, INK, 1);
    g.fillRoundedRect(-96, -h / 2 - 16, 192, 34, 14);
    g.strokeRoundedRect(-96, -h / 2 - 16, 192, 34, 14);

    const badgeText = this.scene.add
      .text(0, -h / 2 + 1, `${isVictory ? '🔥' : '💀'} ${ending.label}`, {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '13.5px',
        fontStyle: '700',
        color: isVictory ? '#2b1e14' : '#fff7ef',
      })
      .setOrigin(0.5);

    const title = this.scene.add
      .text(0, -112, ending.title, {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '21px',
        fontStyle: '700',
        color: isVictory ? '#2b1e14' : '#7f1f18',
        align: 'center',
      })
      .setOrigin(0.5);

    const epilogue = this.scene.add
      .text(0, -34, ending.epilogue, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '13.5px',
        fontStyle: '700',
        color: '#3a2d22',
        align: 'center',
        lineSpacing: 4,
        wordWrap: { width: 274 },
      })
      .setOrigin(0.5);

    // Stats strip
    const statsBg = this.scene.add.graphics();
    statsBg.fillStyle(0xeadcc2, 1);
    statsBg.lineStyle(1.5, INK, 0.5);
    statsBg.fillRoundedRect(-126, 28, 252, 42, 10);
    statsBg.strokeRoundedRect(-126, 28, 252, 42, 10);

    const statsText = this.scene.add
      .text(0, 49, `Painted: ${painted}    •    Death: ${deaths}`, {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '14.5px',
        fontStyle: '700',
        color: '#2b1e14',
      })
      .setOrigin(0.5);

    // Unlocked endings tracker
    const progressText = this.scene.add
      .text(0, 92, `Episode 1 Endings Unlocked: ${unlocked.length} / 5`, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '12px',
        fontStyle: '800',
        color: '#5a4838',
      })
      .setOrigin(0.5);

    // Play Again button
    const replayBtn = this.scene.add.container(0, 140);
    const rbg = this.scene.add.graphics();
    rbg.fillStyle(isVictory ? 0x6ea844 : 0xbf9758, 1);
    rbg.lineStyle(2.2, INK, 1);
    rbg.fillRoundedRect(-92, -22, 184, 44, 12);
    rbg.strokeRoundedRect(-92, -22, 184, 44, 12);
    const rlbl = this.scene.add
      .text(0, 0, 'PLAY AGAIN', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '16px',
        fontStyle: '700',
        color: isVictory ? '#ffffff' : '#2b1e14',
      })
      .setOrigin(0.5);
    replayBtn.add([rbg, rlbl]);
    replayBtn.setSize(184, 44).setInteractive({ useHandCursor: true });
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
    card.setScale(0.84);
    this.scene.tweens.add({
      targets: this.root,
      alpha: 1,
      duration: 240,
    });
    this.scene.tweens.add({
      targets: card,
      scale: 1,
      duration: 300,
      ease: 'Back.easeOut',
    });
  }

  close(): void {
    this.isOpen = false;
    this.root.setVisible(false);
    this.root.removeAll(true);
  }
}
