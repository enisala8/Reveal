import Phaser from 'phaser';
import { audioManager } from '../core/AudioManager';
import { captureWorldFrame, type FrameCaptureResult } from '../core/FrameCapture';
import { hapticsManager } from '../core/HapticsManager';
import { saveSystem } from '../core/SaveSystem';
import episode1Raw from '../data/episodes/ep01_first_flame.json';
import { AgentAI } from '../simulation/AgentAI';
import { eventBus } from '../simulation/EventBus';
import { WorldStateMachine, type EpisodeConfig } from '../simulation/WorldStateMachine';
import { DynamicHUD } from '../ui/DynamicHUD';
import { EraTooltip } from '../ui/EraTooltip';
import { SettingsDrawer } from '../ui/SettingsDrawer';
import { SnapshotPopup } from '../ui/SnapshotPopup';

interface SwimmingFish {
  sprite: Phaser.GameObjects.Image;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  angle: number;
  speed: number;
}

const VIEWFINDER_SIZE = 112;

export class GameScene extends Phaser.Scene {
  private episode!: EpisodeConfig;
  private worldState!: WorldStateMachine;
  private agentAI!: AgentAI;
  private hud!: DynamicHUD;
  private eraTooltip!: EraTooltip;
  private settingsDrawer!: SettingsDrawer;
  private snapshotPopup!: SnapshotPopup;

  // World ambiance
  private pondRippleGfx!: Phaser.GameObjects.Graphics;
  private rippleTime = 0;
  private fishes: SwimmingFish[] = [];

  // Cave wall etching layer
  private caveWallEtchings!: Phaser.GameObjects.Container;
  private etchingImages: Phaser.GameObjects.Image[] = [];

  // Touch-and-hold viewfinder & slow motion
  private isCapturingDrag = false;
  private isProcessingCapture = false;
  private worldTimeScale = 1;
  private targetTimeScale = 1;
  private viewfinderContainer!: Phaser.GameObjects.Container;
  private viewfinderGfx!: Phaser.GameObjects.Graphics;
  private slowMoOverlay!: Phaser.GameObjects.Rectangle;
  private viewfinderPos = { x: 230, y: 390 };

  // Lightweight Phase 1 Hint bubble & Session Gallery modal
  private hintBubble!: Phaser.GameObjects.Container;
  private hintBg!: Phaser.GameObjects.Graphics;
  private hintText!: Phaser.GameObjects.Text;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private galleryModal!: Phaser.GameObjects.Container;
  private isGalleryOpen = false;

  private unsubscribers: Array<() => void> = [];

  constructor() {
    super({ key: 'GameScene' });
  }

  create(): void {
    this.episode = episode1Raw as EpisodeConfig;
    this.worldState = new WorldStateMachine(this.episode);

    // 1. Stylized 2.5D Prehistoric Clearing Background
    this.add.image(195, 422, 'bg_ep01_clearing').setDisplaySize(390, 844).setDepth(0);

    // 2. Animated Pond Ripples & Swimming Fish
    this.pondRippleGfx = this.add.graphics().setDepth(20);
    this.spawnPondFish();

    // 3. Cave Wall Etchings Container (upper-right sandstone alcove)
    this.caveWallEtchings = this.add.container(0, 0).setDepth(30);

    // 4. 10 Living Caveman NPCs
    this.agentAI = new AgentAI(this, this.episode);

    // 5. Slow-motion subtle tint & Green 4-Corner L-Bracket Viewfinder
    this.slowMoOverlay = this.add
      .rectangle(195, 422, 390, 844, 0x162418, 0.14)
      .setDepth(850)
      .setVisible(false)
      .setAlpha(0);

    this.buildViewfinder();

    // 6. Prehistoric HUD, Era Tooltip, Settings Drawer, Snapshot Popup
    this.hud = new DynamicHUD(this, this.episode.eraDate);
    this.eraTooltip = new EraTooltip(this, this.episode.tooltip);
    this.settingsDrawer = new SettingsDrawer(this, (open) => {
      this.hud.setSettingsActive(open);
    });
    this.snapshotPopup = new SnapshotPopup(this, {
      x: this.episode.world.caveWall.centerX,
      y: this.episode.world.caveWall.centerY,
    });

    this.buildHintBubble();
    this.buildGalleryModal();
    this.bindEvents();
    this.bindCaptureInput();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const unsub of this.unsubscribers) unsub();
      this.unsubscribers = [];
    });
  }

  private spawnPondFish(): void {
    const configs = [
      { cx: 184, cy: 454, rx: 32, ry: 12, angle: 0.4, speed: 0.55 },
      { cx: 224, cy: 486, rx: 28, ry: 11, angle: 3.1, speed: -0.48 },
      { cx: 204, cy: 432, rx: 24, ry: 8, angle: 1.8, speed: 0.42 },
    ];
    for (const cfg of configs) {
      const sprite = this.add
        .image(cfg.cx, cfg.cy, 'pond_fish')
        .setDisplaySize(22, 12)
        .setAlpha(0.76)
        .setDepth(25);
      this.fishes.push({ sprite, ...cfg });
    }
  }

  private buildViewfinder(): void {
    this.viewfinderContainer = this.add.container(this.viewfinderPos.x, this.viewfinderPos.y);
    this.viewfinderContainer.setDepth(920);
    this.viewfinderContainer.setVisible(false);

    this.viewfinderGfx = this.add.graphics();
    this.drawViewfinderBrackets(VIEWFINDER_SIZE);
    this.viewfinderContainer.add(this.viewfinderGfx);
  }

  private drawViewfinderBrackets(size: number): void {
    const g = this.viewfinderGfx;
    g.clear();

    const half = size / 2;
    const arm = 24;
    const thick = 6.5;

    // Subtle warm sunlit glow inside the capture frame
    g.fillStyle(0xf8ffe6, 0.11);
    g.fillRoundedRect(-half + 4, -half + 4, size - 8, size - 8, 8);

    // Draw 4 crisp rounded green L-brackets (matching docs/references/ref_gameplay_wide.jpg)
    const corners: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];

    for (const [sx, sy] of corners) {
      const ox = sx * half;
      const oy = sy * half;
      const ix = ox - sx * arm;
      const iy = oy - sy * arm;

      // Dark outer ink outline
      g.lineStyle(thick + 3.4, 0x1a3813, 0.96);
      g.beginPath();
      g.moveTo(ix, oy);
      g.lineTo(ox, oy);
      g.lineTo(ox, iy);
      g.strokePath();

      // Vibrant green bracket core
      g.lineStyle(thick, 0x70e556, 1);
      g.beginPath();
      g.moveTo(ix, oy);
      g.lineTo(ox, oy);
      g.lineTo(ox, iy);
      g.strokePath();

      // Thin sunlit inner highlight
      g.lineStyle(1.6, 0xc4ffab, 0.9);
      g.beginPath();
      g.moveTo(ix + sx * 1.5, oy - sy * 1.2);
      g.lineTo(ox - sx * 1.2, oy - sy * 1.2);
      g.lineTo(ox - sx * 1.2, iy + sy * 1.5);
      g.strokePath();
    }
  }

  private buildHintBubble(): void {
    this.hintBubble = this.add.container(195, 692);
    this.hintBubble.setDepth(1250);
    this.hintBubble.setVisible(false);
    this.hintBg = this.add.graphics();
    this.hintText = this.add
      .text(0, 0, '', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '12.5px',
        fontStyle: '700',
        color: '#221a14',
        align: 'center',
        lineSpacing: 3,
        wordWrap: { width: 270 },
      })
      .setOrigin(0.5);
    this.hintBubble.add([this.hintBg, this.hintText]);
  }

  private showHintBubble(message: string): void {
    if (this.hintTimer) {
      this.hintTimer.remove(false);
      this.hintTimer = null;
    }
    this.hintText.setText(`💡 ${message}`);
    const bounds = this.hintText.getBounds();
    const w = Math.max(230, Math.min(316, bounds.width + 36));
    const h = Math.max(46, bounds.height + 22);

    this.hintBg.clear();
    this.hintBg.fillStyle(0x16110c, 0.22);
    this.hintBg.fillRoundedRect(-w / 2, -h / 2 + 3, w, h, 14);
    this.hintBg.fillStyle(0xfaf6ec, 0.99);
    this.hintBg.fillRoundedRect(-w / 2, -h / 2, w, h, 14);

    this.hintBubble.setVisible(true).setAlpha(0).setScale(0.92).setY(702);
    this.tweens.killTweensOf(this.hintBubble);
    this.tweens.add({
      targets: this.hintBubble,
      alpha: 1,
      scale: 1,
      y: 688,
      duration: 180,
      ease: 'Back.easeOut',
    });

    this.hintTimer = this.time.delayedCall(3400, () => {
      this.hideHintBubble();
    });
  }

  private hideHintBubble(): void {
    if (!this.hintBubble.visible) return;
    if (this.hintTimer) {
      this.hintTimer.remove(false);
      this.hintTimer = null;
    }
    this.tweens.killTweensOf(this.hintBubble);
    this.tweens.add({
      targets: this.hintBubble,
      alpha: 0,
      duration: 150,
      onComplete: () => this.hintBubble.setVisible(false),
    });
  }

  private buildGalleryModal(): void {
    this.galleryModal = this.add.container(0, 0).setDepth(1500).setVisible(false);
  }

  private toggleGalleryModal(): void {
    if (this.isGalleryOpen) {
      this.closeGalleryModal();
      return;
    }
    this.eraTooltip.close();
    this.settingsDrawer.close();
    this.hideHintBubble();

    this.isGalleryOpen = true;
    this.galleryModal.removeAll(true);

    const backdrop = this.add
      .rectangle(195, 422, 390, 844, 0x0c0a08, 0.56)
      .setInteractive();
    backdrop.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation();
      this.closeGalleryModal();
    });

    const card = this.add.container(195, 412);
    const panelW = 336;
    const panelH = 420;
    const g = this.add.graphics();
    g.fillStyle(0x16100a, 0.35);
    g.fillRoundedRect(-panelW / 2, -panelH / 2 + 5, panelW, panelH, 18);
    g.fillStyle(0xfaf6ec, 1);
    g.lineStyle(2.4, 0x2b1e14, 1);
    g.fillRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 16);
    g.strokeRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 16);

    const blocker = this.add.rectangle(0, 0, panelW, panelH, 0x000000, 0).setInteractive();
    blocker.on('pointerdown', (p: Phaser.Input.Pointer) => p.event?.stopPropagation());

    const title = this.add
      .text(0, -panelH / 2 + 28, 'CAVE SKETCH GALLERY', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '17px',
        fontStyle: '700',
        color: '#2b1e14',
      })
      .setOrigin(0.5);

    const subtitle = this.add
      .text(
        0,
        -panelH / 2 + 50,
        `Session sketches: ${this.worldState.capturedSketches.length} • Full Archive in Phase 3`,
        {
          fontFamily: 'Nunito, sans-serif',
          fontSize: '11.5px',
          fontStyle: '600',
          color: '#6b5a49',
        }
      )
      .setOrigin(0.5);

    card.add([blocker, g, title, subtitle]);

    const sketches = this.worldState.capturedSketches.slice(0, 6);
    if (sketches.length === 0) {
      const empty = this.add
        .text(
          0,
          0,
          'No cave paintings yet!\n\nHold & drag anywhere on the clearing\nto capture your first charcoal sketch.',
          {
            fontFamily: 'Nunito, sans-serif',
            fontSize: '13.5px',
            fontStyle: '700',
            color: '#635344',
            align: 'center',
            lineSpacing: 4,
          }
        )
        .setOrigin(0.5);
      card.add(empty);
    } else {
      sketches.forEach((sk, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const sx = -96 + col * 96;
        const sy = -78 + row * 124;

        const frame = this.add.graphics();
        frame.fillStyle(0xe8dcc0, 1);
        frame.lineStyle(1.5, 0x2b1e14, 0.7);
        frame.fillRoundedRect(sx - 42, sy - 42, 84, 84, 6);
        frame.strokeRoundedRect(sx - 42, sy - 42, 84, 84, 6);
        card.add(frame);

        const texKey = `card_${sk.id}`;
        if (this.textures.exists(texKey)) {
          const thumb = this.add.image(sx, sy, texKey).setDisplaySize(76, 76);
          card.add(thumb);
        }

        const cap = this.add
          .text(sx, sy + 50, sk.primaryTag.replace(/_/g, ' '), {
            fontFamily: 'Nunito, sans-serif',
            fontSize: '9.5px',
            fontStyle: '700',
            color: '#4e3e30',
          })
          .setOrigin(0.5);
        card.add(cap);
      });
    }

    // Close button
    const closeBtn = this.add.container(0, panelH / 2 - 34);
    const cg = this.add.graphics();
    cg.fillStyle(0xc8c2b4, 1);
    cg.lineStyle(2, 0x2b1e14, 1);
    cg.fillRoundedRect(-58, -18, 116, 36, 9);
    cg.strokeRoundedRect(-58, -18, 116, 36, 9);
    const clbl = this.add
      .text(0, 0, 'CLOSE', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '14px',
        fontStyle: '700',
        color: '#2b1e14',
      })
      .setOrigin(0.5);
    closeBtn.add([cg, clbl]);
    closeBtn.setSize(116, 36).setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', (p: Phaser.Input.Pointer) => {
      p.event?.stopPropagation();
      audioManager.playTap();
      this.closeGalleryModal();
    });
    card.add(closeBtn);

    this.galleryModal.add([backdrop, card]);
    this.galleryModal.setVisible(true).setAlpha(0);
    this.tweens.add({
      targets: this.galleryModal,
      alpha: 1,
      duration: 170,
    });
  }

  private closeGalleryModal(): void {
    if (!this.isGalleryOpen) return;
    this.isGalleryOpen = false;
    this.tweens.add({
      targets: this.galleryModal,
      alpha: 0,
      duration: 140,
      onComplete: () => {
        this.galleryModal.setVisible(false);
        this.galleryModal.removeAll(true);
      },
    });
  }

  private bindEvents(): void {
    this.unsubscribers.push(
      eventBus.on('hud:toggle-tooltip', () => {
        if (this.snapshotPopup.isActive) return;
        this.settingsDrawer.close();
        this.closeGalleryModal();
        this.eraTooltip.toggle();
      }),
      eventBus.on('hud:toggle-settings', () => {
        if (this.snapshotPopup.isActive) return;
        this.eraTooltip.close();
        this.closeGalleryModal();
        this.hideHintBubble();
        this.settingsDrawer.toggle();
      }),
      eventBus.on('hud:restart', () => {
        this.resetEpisode();
      }),
      eventBus.on('hud:hint', () => {
        if (this.snapshotPopup.isActive) return;
        this.eraTooltip.close();
        this.settingsDrawer.close();
        this.closeGalleryModal();
        this.showHintBubble(this.worldState.getNextHint());
      }),
      eventBus.on('hud:gallery', () => {
        if (this.snapshotPopup.isActive) return;
        this.toggleGalleryModal();
      })
    );
  }

  private bindCaptureInput(): void {
    this.input.on(
      'pointerdown',
      (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
        // Never start world capture if an interactive HUD/overlay element handled this pointerdown
        if (currentlyOver.length > 0) {
          return;
        }

        if (this.snapshotPopup.isActive || this.isProcessingCapture || this.isGalleryOpen) {
          return;
        }

        if (this.settingsDrawer.isOpen) {
          return;
        }

        if (this.hud.isPointInHUD(pointer.x, pointer.y)) {
          return;
        }

        // Dismiss tooltip / hint if open and wait for next press to frame
        if (this.eraTooltip.isOpen) {
          this.eraTooltip.close();
          return;
        }
        this.hideHintBubble();

        this.isCapturingDrag = true;
        this.targetTimeScale = 0.2;
        this.updateViewfinderPosition(pointer.x, pointer.y);

        this.viewfinderContainer.setVisible(true).setScale(1.16).setAlpha(0);
        this.slowMoOverlay.setVisible(true);
        this.tweens.killTweensOf([this.viewfinderContainer, this.slowMoOverlay]);

        this.tweens.add({
          targets: this.viewfinderContainer,
          scale: 1,
          alpha: 1,
          duration: 140,
          ease: 'Back.easeOut',
        });
        this.tweens.add({
          targets: this.slowMoOverlay,
          alpha: 1,
          duration: 180,
        });

        hapticsManager.light();
        eventBus.emit('capture:started', { x: this.viewfinderPos.x, y: this.viewfinderPos.y });
      }
    );

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.isCapturingDrag) return;
      this.updateViewfinderPosition(pointer.x, pointer.y);
    });

    const releaseHandler = () => {
      if (!this.isCapturingDrag) return;
      this.isCapturingDrag = false;
      void this.commitCapture();
    };

    this.input.on('pointerup', releaseHandler);
    this.input.on('pointerupoutside', releaseHandler);
  }

  private updateViewfinderPosition(rawX: number, rawY: number): void {
    const half = VIEWFINDER_SIZE / 2;
    const minX = half + 8;
    const maxX = 390 - half - 8;
    const minY = half + 102;
    const maxY = 732 - half - 6;

    this.viewfinderPos.x = Phaser.Math.Clamp(rawX, minX, maxX);
    this.viewfinderPos.y = Phaser.Math.Clamp(rawY, minY, maxY);
    this.viewfinderContainer.setPosition(this.viewfinderPos.x, this.viewfinderPos.y);
  }

  private async commitCapture(): Promise<void> {
    this.isProcessingCapture = true;
    const half = VIEWFINDER_SIZE / 2;
    const frameRect = new Phaser.Geom.Rectangle(
      this.viewfinderPos.x - half,
      this.viewfinderPos.y - half,
      VIEWFINDER_SIZE,
      VIEWFINDER_SIZE
    );

    audioManager.playCaptureScratch();
    hapticsManager.light();

    // Hide viewfinder & slow-mo tint immediately so snapshot sees only clean world
    this.viewfinderContainer.setVisible(false);
    this.slowMoOverlay.setVisible(false).setAlpha(0);

    const result = await captureWorldFrame(
      this,
      frameRect,
      this.agentAI,
      this.episode,
      (hidden) => {
        this.hud.setVisibleForCapture(!hidden);
      }
    );

    this.isProcessingCapture = false;

    const sketchPayload = {
      id: result.id,
      dataUrl: result.dataUrl,
      caption: result.caption,
      primaryTag: result.primaryTag,
      timestamp: result.timestamp,
    };
    eventBus.emit('capture:completed', sketchPayload);

    // Keep world gently paused/slow while inspecting the snapshot card
    this.targetTimeScale = 0.08;

    this.snapshotPopup.show(result, (landed) => {
      this.etchOntoCaveWall(landed);
      this.worldState.recordBroadcast(sketchPayload);
      saveSystem.incrementTotalPainted();
      this.agentAI.triggerWallReaction();
      eventBus.emit('broadcast:landed', sketchPayload);
      this.targetTimeScale = 1;
    });
  }

  private etchOntoCaveWall(result: FrameCaptureResult): void {
    const wall = this.episode.world.caveWall;

    // Fade previous etchings slightly into the weathered stone
    for (const prev of this.etchingImages) {
      prev.setAlpha(Math.max(0.14, prev.alpha * 0.42));
    }

    if (this.textures.exists(result.wallTextureKey)) {
      const etch = this.add
        .image(wall.centerX, wall.centerY, result.wallTextureKey)
        .setDisplaySize(96, 96)
        .setAngle(Phaser.Math.Between(-3, 3))
        .setAlpha(0);

      this.caveWallEtchings.add(etch);
      this.etchingImages.push(etch);

      // Keep at most 4 stacked rock-etchings so wall stays crisp & readable
      while (this.etchingImages.length > 4) {
        const oldest = this.etchingImages.shift();
        oldest?.destroy();
      }

      this.tweens.add({
        targets: etch,
        alpha: 0.92,
        duration: 240,
        ease: 'Quad.easeOut',
      });
    }

    // Charcoal dust puff burst on rock impact
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2 + Math.random() * 0.3;
      const dist = 20 + Math.random() * 24;
      const puff = this.add
        .circle(wall.centerX, wall.centerY, 4 + Math.random() * 3, 0xe8d9b8, 0.72)
        .setDepth(600);
      this.tweens.add({
        targets: puff,
        x: wall.centerX + Math.cos(angle) * dist,
        y: wall.centerY + Math.sin(angle) * dist,
        scale: 0.1,
        alpha: 0,
        duration: 380,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
  }

  private resetEpisode(): void {
    this.isCapturingDrag = false;
    this.isProcessingCapture = false;
    this.targetTimeScale = 1;
    this.worldTimeScale = 1;
    this.viewfinderContainer.setVisible(false);
    this.slowMoOverlay.setVisible(false).setAlpha(0);
    this.eraTooltip.close();
    this.settingsDrawer.close();
    this.closeGalleryModal();
    this.hideHintBubble();
    this.snapshotPopup.forceClose();

    for (const img of this.etchingImages) {
      img.destroy();
    }
    this.etchingImages = [];
    this.worldState.reset();
    this.agentAI.reset();

    // Subtle parchment flash confirmation
    const flash = this.add.rectangle(195, 422, 390, 844, 0xfaf6ec, 0.32).setDepth(1600);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration: 260,
      onComplete: () => flash.destroy(),
    });
  }

  update(_time: number, deltaMs: number): void {
    // Smoothly interpolate time scale (1.0 normal <-> 0.2 slow-mo while framing)
    this.worldTimeScale += (this.targetTimeScale - this.worldTimeScale) * Math.min(1, deltaMs * 0.015);
    const dt = (deltaMs / 1000) * this.worldTimeScale;

    // Update living caveman NPCs
    this.agentAI.update(dt);

    // Update swimming fish in pond
    for (const fish of this.fishes) {
      fish.angle += fish.speed * dt;
      const nextX = fish.cx + Math.cos(fish.angle) * fish.rx;
      const nextY = fish.cy + Math.sin(fish.angle) * fish.ry;
      const dx = nextX - fish.sprite.x;
      const dy = nextY - fish.sprite.y;
      fish.sprite.setPosition(nextX, nextY);
      fish.sprite.setRotation(Math.atan2(dy, dx));
    }

    // Subtle animated pond ripples around drinking spot & center
    this.rippleTime += dt;
    this.pondRippleGfx.clear();
    const r1 = 6 + ((this.rippleTime * 11) % 16);
    const a1 = Math.max(0, 0.55 - r1 / 26);
    this.pondRippleGfx.lineStyle(1.3, 0xe8fbff, a1);
    this.pondRippleGfx.strokeEllipse(228, 396, r1 * 1.9, r1 * 0.8);

    const r2 = 8 + (((this.rippleTime + 0.8) * 9) % 20);
    const a2 = Math.max(0, 0.32 - r2 / 30);
    this.pondRippleGfx.lineStyle(1.1, 0xe8fbff, a2);
    this.pondRippleGfx.strokeEllipse(196, 466, r2 * 2.2, r2 * 0.85);

    // Gentle viewfinder pulse while holding
    if (this.isCapturingDrag && this.viewfinderContainer.visible) {
      const pulse = 1 + Math.sin(performance.now() * 0.008) * 0.025;
      this.viewfinderContainer.setScale(pulse);
    }
  }
}
