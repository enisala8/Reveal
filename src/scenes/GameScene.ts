import Phaser from 'phaser';
import { audioManager } from '../core/AudioManager';
import { captureWorldFrame } from '../core/FrameCapture';
import { hapticsManager } from '../core/HapticsManager';
import { saveSystem } from '../core/SaveSystem';
import episode1Raw from '../data/episodes/ep01_first_flame.json';
import { AgentAI } from '../simulation/AgentAI';
import { eventBus } from '../simulation/EventBus';
import {
  WorldStateMachine,
  type BranchId,
  type EndingDef,
  type EpisodeConfig,
} from '../simulation/WorldStateMachine';
import { DynamicHUD } from '../ui/DynamicHUD';
import { EndingOverlay } from '../ui/EndingOverlay';
import { EraTooltip } from '../ui/EraTooltip';
import { SettingsDrawer } from '../ui/SettingsDrawer';
import { SnapshotPopup } from '../ui/SnapshotPopup';
import { THEME } from '../ui/theme';

const VIEWFINDER_SIZE = 108;

export class GameScene extends Phaser.Scene {
  private episode!: EpisodeConfig;
  private worldState!: WorldStateMachine;
  private agentAI!: AgentAI;
  private hud!: DynamicHUD;
  private eraTooltip!: EraTooltip;
  private settingsDrawer!: SettingsDrawer;
  private snapshotPopup!: SnapshotPopup;
  private endingOverlay!: EndingOverlay;

  // World ambiance & dynamic raster props
  private pondDryOverlay!: Phaser.GameObjects.Graphics;
  private pondRippleGfx!: Phaser.GameObjects.Graphics;
  private worldPropsGfx!: Phaser.GameObjects.Graphics;
  private wildlifeGfx!: Phaser.GameObjects.Graphics;
  private fxLayer!: Phaser.GameObjects.Container;
  private fishSprite!: Phaser.GameObjects.Image;
  private hutSprite!: Phaser.GameObjects.Image;
  private floppingFishSprites: Phaser.GameObjects.Image[] = [];

  private rippleTime = 0;
  private fxClock = 0;
  private birdX = -30;
  private birdY = 148;
  private pondDryLevel = 0;
  private fireActiveOnLog = false;
  private fireLogScale = 1.0;
  private campfireActive = false;
  private spearStuckInTree = false;
  private hutStage = 0; // 0 = logs, 1 = framing, 2 = cozy hut!
  private fishState: 'none' | 'floating' | 'bank' | 'roasted' = 'none';
  private atmosphereOverlay!: Phaser.GameObjects.Rectangle;
  private floppingFishActive = false;

  // Timers
  private tribeAutoSpawnTimer: Phaser.Time.TimerEvent | null = null;
  private endingDelayTimer: Phaser.Time.TimerEvent | null = null;

  // Illustrated Cave Wall Painting layer
  private caveWallArt!: Phaser.GameObjects.Image;

  // Touch-and-hold viewfinder & slow motion
  private isCapturingDrag = false;
  private isProcessingCapture = false;
  private worldTimeScale = 1;
  private targetTimeScale = 1;
  private viewfinderContainer!: Phaser.GameObjects.Container;
  private viewfinderGfx!: Phaser.GameObjects.Graphics;
  private slowMoOverlay!: Phaser.GameObjects.Rectangle;
  private viewfinderPos = { x: 230, y: 390 };

  // Minimalist Smart Hint bubble & Session Gallery modal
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

    // 1. Hand-Painted Wide-FOV 2.5D Prehistoric Clearing Background
    this.add.image(195, 422, 'bg_ep01_empty').setDisplaySize(390, 844).setDepth(0);

    // 2. Dynamic Pond Dry/Cracked Mud Layer & Animated Ripples
    this.pondDryOverlay = this.add.graphics().setDepth(15);
    this.pondRippleGfx = this.add.graphics().setDepth(20);

    // 3. Hand-Illustrated Cave Wall Art Sprite (hidden until first event is painted!)
    const wall = this.episode.world.caveWall;
    this.caveWallArt = this.add
      .image(wall.centerX, wall.centerY, 'cave_water')
      .setDisplaySize(98, 84)
      .setDepth(32)
      .setVisible(false);

    // 4. World Props (Raster Fish, Raster Hut, Berries, Flames, Wildlife)
    this.worldPropsGfx = this.add.graphics().setDepth(520);
    this.wildlifeGfx = this.add.graphics().setDepth(770);
    this.fxLayer = this.add.container(0, 0).setDepth(780);
    this.drawTreeBerries();

    this.fishSprite = this.add
      .image(this.episode.world.pond.cx + 16, this.episode.world.pond.cy, 'pond_fish')
      .setDisplaySize(30, 22)
      .setDepth(480)
      .setVisible(false);

    const hutPos = this.episode.world.hutSite;
    this.hutSprite = this.add
      .image(hutPos.x, hutPos.y, 'hut_prop')
      .setOrigin(0.5, 0.85)
      .setDisplaySize(54, 48)
      .setDepth(Math.round(hutPos.y))
      .setAlpha(0.55)
      .setScale(0.24);

    // 2 flopping raster fish for Drought climax
    for (let i = 0; i < 2; i += 1) {
      const f = this.add
        .image(this.episode.world.pond.cx + (i === 0 ? -24 : 26), this.episode.world.pond.cy + (i === 0 ? -4 : 10), 'pond_fish')
        .setDisplaySize(26, 18)
        .setDepth(490)
        .setVisible(false);
      this.floppingFishSprites.push(f);
    }

    // 5. Hand-Painted Raster Caveman Tribe
    this.agentAI = new AgentAI(this, this.episode);

    // 6. Cinematic Atmosphere Tint, Slow-motion Tint & Clean Green 4-Corner L-Bracket Viewfinder
    this.atmosphereOverlay = this.add
      .rectangle(195, 422, 390, 844, 0x000000, 0)
      .setDepth(840)
      .setVisible(false);

    this.slowMoOverlay = this.add
      .rectangle(195, 422, 390, 844, 0x162418, 0.14)
      .setDepth(850)
      .setVisible(false)
      .setAlpha(0);

    this.buildViewfinder();

    // 7. HUD, Era Tooltip, Settings Drawer, Snapshot Popup, Ending Overlay
    this.hud = new DynamicHUD(this, this.episode.eraDate);
    this.eraTooltip = new EraTooltip(this, this.episode.tooltip);
    this.settingsDrawer = new SettingsDrawer(this, (open) => {
      this.hud.setSettingsActive(open);
    });
    this.snapshotPopup = new SnapshotPopup(this, {
      x: wall.centerX,
      y: wall.centerY,
    });
    this.endingOverlay = new EndingOverlay(this, () => {
      this.resetEpisode();
    });

    this.buildHintBubble();
    this.buildGalleryModal();
    this.bindEvents();
    this.bindCaptureInput();

    // 8. Metro Auto-Save Hydration (resume cleanly on reload!) + 5s periodic auto-save
    const saved = saveSystem.getSession(this.episode.id);
    if (saved && saved.painted > 0) {
      this.restoreSavedSession(saved);
    } else {
      this.scheduleTribeAutoSpawn();
    }

    this.time.addEvent({
      delay: 5000,
      loop: true,
      callback: () => this.persistSession(),
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const unsub of this.unsubscribers) unsub();
      this.unsubscribers = [];
    });
  }

  private restoreSavedSession(saved: NonNullable<ReturnType<typeof saveSystem.getSession>>): void {
    this.worldState.hydrateFromSession(saved);
    this.pondDryLevel = saved.pondDryLevel;
    this.hutStage = saved.hutStage;
    this.fishState = saved.fishState;
    this.fireActiveOnLog = Boolean(saved.flags.fire_active);
    this.spearStuckInTree = Boolean(saved.flags.spear_in_tree);

    if (this.pondDryLevel > 0) this.redrawPondDryOverlay();
    this.updateHutVisual();
    this.updateFishVisual();
    if (saved.lastCaveArtKey && this.textures.exists(saved.lastCaveArtKey)) {
      this.displayCaveIllustration(saved.lastCaveArtKey, false);
    }
    if (saved.flags.tribe_spawned) {
      this.agentAI.spawnTribe();
    } else {
      this.scheduleTribeAutoSpawn();
    }
    if (saved.flags.love_craze) {
      this.time.delayedCall(600, () => this.agentAI.spawnTribeChild());
    }
  }

  private persistSession(): void {
    if (this.worldState.activeEnding) return;
    saveSystem.saveSession({
      episodeId: this.episode.id,
      painted: this.worldState.painted,
      deaths: this.worldState.deaths,
      branchStages: { ...this.worldState.branchStages },
      flags: { ...this.worldState.flags },
      pondDryLevel: this.pondDryLevel,
      hutStage: this.hutStage,
      fishState: this.fishState,
      lastCaveArtKey: this.worldState.lastCaveArtKey,
      savedAt: Date.now(),
    });
  }

  private drawTreeBerries(): void {
    const berryGfx = this.add.graphics().setDepth(40);
    const clusters: Array<[number, number, number]> = [
      [34, 186, 0xd84638], [46, 198, 0xf2b949], [62, 188, 0xd84638], [54, 206, 0xd84638],
      [18, 594, 0xd84638], [32, 586, 0xf2b949], [28, 606, 0xd84638],
      [358, 598, 0xd84638], [370, 588, 0xf2b949], [366, 610, 0xd84638],
    ];
    for (const [bx, by, col] of clusters) {
      berryGfx.fillStyle(col, 1);
      berryGfx.lineStyle(1.1, 0x2b1e14, 0.9);
      berryGfx.fillCircle(bx, by, 3);
      berryGfx.strokeCircle(bx, by, 3);
    }
  }

  private updateHutVisual(): void {
    if (this.hutStage === 0) {
      this.hutSprite.setAlpha(0.55).setDisplaySize(46, 40);
    } else if (this.hutStage === 1) {
      this.hutSprite.setAlpha(0.85).setDisplaySize(60, 52);
    } else {
      this.hutSprite.setAlpha(1).setDisplaySize(72, 64);
    }
  }

  private updateFishVisual(): void {
    const { pond, fishBank } = this.episode.world;
    if (this.fishState === 'none') {
      this.fishSprite.setVisible(false);
    } else if (this.fishState === 'floating') {
      this.fishSprite.setTexture('pond_fish').setDisplaySize(30, 22).setPosition(pond.cx + 16, pond.cy).setVisible(true);
    } else if (this.fishState === 'bank') {
      this.fishSprite.setTexture('pond_fish').setDisplaySize(30, 22).setPosition(fishBank.x, fishBank.y).setVisible(true);
    } else {
      this.fishSprite.setTexture('roasted_fish').setDisplaySize(38, 30).setPosition(fishBank.x, fishBank.y - 4).setVisible(true);
    }
  }

  private scheduleTribeAutoSpawn(): void {
    if (this.tribeAutoSpawnTimer) this.tribeAutoSpawnTimer.remove(false);
    this.tribeAutoSpawnTimer = this.time.delayedCall(3500, () => {
      if (this.worldState.markTribeSpawned()) {
        this.agentAI.spawnTribe();
      }
    });
  }

  private buildViewfinder(): void {
    this.viewfinderContainer = this.add.container(this.viewfinderPos.x, this.viewfinderPos.y);
    this.viewfinderContainer.setDepth(920).setVisible(false);
    this.viewfinderGfx = this.add.graphics();
    this.drawViewfinderBrackets(VIEWFINDER_SIZE);
    this.viewfinderContainer.add(this.viewfinderGfx);
  }

  private drawViewfinderBrackets(size: number): void {
    const g = this.viewfinderGfx;
    g.clear();
    const half = size / 2;
    const arm = 22;
    const thick = 6;
    g.fillStyle(0xf8ffe6, 0.1);
    g.fillRoundedRect(-half + 4, -half + 4, size - 8, size - 8, 8);

    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const ox = sx * half;
      const oy = sy * half;
      const ix = ox - sx * arm;
      const iy = oy - sy * arm;
      g.lineStyle(thick + 3.2, 0x1a3813, 0.96);
      g.beginPath();
      g.moveTo(ix, oy); g.lineTo(ox, oy); g.lineTo(ox, iy);
      g.strokePath();
      g.lineStyle(thick, 0x70e556, 1);
      g.beginPath();
      g.moveTo(ix, oy); g.lineTo(ox, oy); g.lineTo(ox, iy);
      g.strokePath();
    }
  }

  private buildHintBubble(): void {
    this.hintBubble = this.add.container(195, 730).setDepth(1250).setVisible(false);
    this.hintBg = this.add.graphics();
    this.hintText = this.add
      .text(0, 0, '', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '12.5px',
        fontStyle: '700',
        color: THEME.css.inkPrimary,
        align: 'center',
        lineSpacing: 3,
        wordWrap: { width: 274 },
      })
      .setOrigin(0.5);
    this.hintBubble.add([this.hintBg, this.hintText]);
  }

  private showHintBubble(message: string): void {
    if (this.hintTimer) { this.hintTimer.remove(false); this.hintTimer = null; }
    this.hintText.setText(`💡 ${message}`);
    const bounds = this.hintText.getBounds();
    const w = Math.max(230, Math.min(318, bounds.width + 36));
    const h = Math.max(46, bounds.height + 22);
    this.hintBg.clear();
    this.hintBg.fillStyle(THEME.shadow, 0.2);
    this.hintBg.fillRoundedRect(-w / 2, -h / 2 + 3, w, h, THEME.radius.pill);
    this.hintBg.fillStyle(THEME.bgCard, 0.98);
    this.hintBg.fillRoundedRect(-w / 2, -h / 2, w, h, THEME.radius.pill);

    this.hintBubble.setVisible(true).setAlpha(0).setScale(0.92).setY(738);
    this.tweens.killTweensOf(this.hintBubble);
    this.tweens.add({ targets: this.hintBubble, alpha: 1, scale: 1, y: 726, duration: 180, ease: 'Back.easeOut' });
    this.hintTimer = this.time.delayedCall(4200, () => this.hideHintBubble());
  }

  private hideHintBubble(): void {
    if (!this.hintBubble.visible) return;
    if (this.hintTimer) { this.hintTimer.remove(false); this.hintTimer = null; }
    this.tweens.killTweensOf(this.hintBubble);
    this.tweens.add({ targets: this.hintBubble, alpha: 0, duration: 150, onComplete: () => this.hintBubble.setVisible(false) });
  }

  private buildGalleryModal(): void {
    this.galleryModal = this.add.container(0, 0).setDepth(1500).setVisible(false);
  }

  private toggleGalleryModal(): void {
    if (this.isGalleryOpen) { this.closeGalleryModal(); return; }
    this.eraTooltip.close();
    this.settingsDrawer.close();
    this.hideHintBubble();
    this.isGalleryOpen = true;
    this.galleryModal.removeAll(true);

    const backdrop = this.add.rectangle(195, 422, 390, 844, THEME.shadow, 0.56).setInteractive();
    backdrop.on('pointerdown', (p: Phaser.Input.Pointer) => { p.event?.stopPropagation(); this.closeGalleryModal(); });

    const card = this.add.container(195, 412);
    const panelW = 336;
    const panelH = 400;
    const g = this.add.graphics();
    g.fillStyle(THEME.shadow, 0.28);
    g.fillRoundedRect(-panelW / 2, -panelH / 2 + 5, panelW, panelH, THEME.radius.card);
    g.fillStyle(THEME.bgCard, 1);
    g.lineStyle(THEME.borderWidth, THEME.border, 1);
    g.fillRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, THEME.radius.card);
    g.strokeRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, THEME.radius.card);

    const blocker = this.add.rectangle(0, 0, panelW, panelH, 0x000000, 0).setInteractive();
    blocker.on('pointerdown', (p: Phaser.Input.Pointer) => p.event?.stopPropagation());

    const unlocked = saveSystem.getUnlockedEndings(this.episode.id);
    const title = this.add.text(0, -panelH / 2 + 28, 'EPISODE 1 ARCHIVE', {
      fontFamily: 'Fredoka, Nunito, sans-serif', fontSize: '16px', fontStyle: '700', color: THEME.css.inkPrimary,
    }).setOrigin(0.5);
    const subtitle = this.add.text(0, -panelH / 2 + 50, `Endings Unlocked: ${unlocked.length} / 5`, {
      fontFamily: 'Nunito, sans-serif', fontSize: '12px', fontStyle: '700', color: THEME.css.inkMuted,
    }).setOrigin(0.5);

    card.add([blocker, g, title, subtitle]);

    const endingsList = Object.values(this.episode.endings);
    endingsList.forEach((end, idx) => {
      const isUnlocked = unlocked.includes(end.id);
      const ey = -100 + idx * 46;
      const rowG = this.add.graphics();
      rowG.fillStyle(isUnlocked ? THEME.bgSecondary : 0xf1ece2, 1);
      rowG.lineStyle(1.2, isUnlocked ? THEME.accentGold : THEME.border, 1);
      rowG.fillRoundedRect(-138, ey - 17, 276, 36, 10);
      rowG.strokeRoundedRect(-138, ey - 17, 276, 36, 10);
      const rowTxt = this.add.text(-124, ey, isUnlocked ? `${end.type === 'victory' ? '✦' : '✕'}  ${end.title}` : `🔒  ${end.label}`, {
        fontFamily: 'Nunito, sans-serif', fontSize: '12.5px', fontStyle: '700',
        color: isUnlocked ? THEME.css.inkPrimary : THEME.css.inkMuted,
      }).setOrigin(0, 0.5);
      card.add([rowG, rowTxt]);
    });

    const closeBtn = this.add.container(0, panelH / 2 - 34);
    const cg = this.add.graphics();
    cg.fillStyle(THEME.accentGold, 1);
    cg.fillRoundedRect(-64, -18, 128, 36, 12);
    const clbl = this.add.text(0, 0, 'CLOSE', {
      fontFamily: 'Fredoka, Nunito, sans-serif', fontSize: '13.5px', fontStyle: '600', color: THEME.css.white,
    }).setOrigin(0.5);
    closeBtn.add([cg, clbl]).setSize(128, 36).setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', (p: Phaser.Input.Pointer) => { p.event?.stopPropagation(); audioManager.playTap(); this.closeGalleryModal(); });
    card.add(closeBtn);

    this.galleryModal.add([backdrop, card]).setVisible(true).setAlpha(0);
    this.tweens.add({ targets: this.galleryModal, alpha: 1, duration: 170 });
  }

  private closeGalleryModal(): void {
    if (!this.isGalleryOpen) return;
    this.isGalleryOpen = false;
    this.tweens.add({
      targets: this.galleryModal, alpha: 0, duration: 140,
      onComplete: () => { this.galleryModal.setVisible(false); this.galleryModal.removeAll(true); },
    });
  }

  private bindEvents(): void {
    this.unsubscribers.push(
      eventBus.on('hud:toggle-tooltip', () => {
        if (this.snapshotPopup.isActive || this.endingOverlay.isOpen) return;
        this.settingsDrawer.close(); this.closeGalleryModal(); this.eraTooltip.toggle();
      }),
      eventBus.on('hud:toggle-settings', () => {
        if (this.snapshotPopup.isActive || this.endingOverlay.isOpen) return;
        this.eraTooltip.close(); this.closeGalleryModal(); this.hideHintBubble(); this.settingsDrawer.toggle();
      }),
      eventBus.on('hud:restart', () => this.resetEpisode()),
      eventBus.on('hud:hint', () => {
        if (this.snapshotPopup.isActive || this.endingOverlay.isOpen) return;
        this.eraTooltip.close(); this.settingsDrawer.close(); this.closeGalleryModal();
        this.showHintBubble(this.worldState.getSmartHint());
      }),
      eventBus.on('hud:gallery', () => {
        if (this.snapshotPopup.isActive || this.endingOverlay.isOpen) return;
        this.toggleGalleryModal();
      })
    );
  }

  private bindCaptureInput(): void {
    this.input.on(
      'pointerdown',
      (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
        if (currentlyOver.length > 0) return;
        if (this.snapshotPopup.isActive || this.isProcessingCapture || this.isGalleryOpen || this.endingOverlay.isOpen || this.settingsDrawer.isOpen) return;
        if (this.hud.isPointInHUD(pointer.x, pointer.y)) return;

        if (this.eraTooltip.isOpen) { this.eraTooltip.close(); return; }
        this.hideHintBubble();

        this.isCapturingDrag = true;
        this.targetTimeScale = 0.2;
        this.updateViewfinderPosition(pointer.x, pointer.y);

        this.viewfinderContainer.setVisible(true).setScale(1.14).setAlpha(0);
        this.slowMoOverlay.setVisible(true);
        this.tweens.killTweensOf([this.viewfinderContainer, this.slowMoOverlay]);
        this.tweens.add({ targets: this.viewfinderContainer, scale: 1, alpha: 1, duration: 140, ease: 'Back.easeOut' });
        this.tweens.add({ targets: this.slowMoOverlay, alpha: 1, duration: 180 });

        audioManager.playSlowMoOpen();
        hapticsManager.light();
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
    this.viewfinderPos.x = Phaser.Math.Clamp(rawX, half + 6, 390 - half - 6);
    this.viewfinderPos.y = Phaser.Math.Clamp(rawY, half + 92, 742 - half - 6);
    this.viewfinderContainer.setPosition(this.viewfinderPos.x, this.viewfinderPos.y);
  }

  private async commitCapture(): Promise<void> {
    this.isProcessingCapture = true;
    const half = VIEWFINDER_SIZE / 2;
    const frameRect = new Phaser.Geom.Rectangle(
      this.viewfinderPos.x - half, this.viewfinderPos.y - half, VIEWFINDER_SIZE, VIEWFINDER_SIZE
    );

    audioManager.playCaptureScratch();
    hapticsManager.light();
    this.viewfinderContainer.setVisible(false);
    this.slowMoOverlay.setVisible(false).setAlpha(0);

    const result = await captureWorldFrame(this, frameRect, this.agentAI, this.worldState, (hidden) => {
      this.hud.setVisibleForCapture(!hidden);
    });

    this.isProcessingCapture = false;
    const sketchPayload = {
      id: result.id, dataUrl: result.dataUrl, caption: result.caption,
      primaryTag: result.primaryTag, timestamp: result.timestamp,
    };
    this.targetTimeScale = 0.08;

    this.snapshotPopup.show(result, (landed) => {
      saveSystem.incrementTotalPainted();
      const transition = this.worldState.applyBroadcast(sketchPayload, landed.capturedTags);

      if (transition.caveArtKey) {
        this.displayCaveIllustration(transition.caveArtKey, true);
      }
      if (transition.spawnTribeNow) {
        this.agentAI.spawnTribe();
      }

      this.agentAI.triggerWallReaction();
      audioManager.playCrowdReact();
      this.targetTimeScale = 1;

      if (transition.sideEvent === 'hut_build') {
        this.hutStage = Math.min(2, this.hutStage + 1);
        this.updateHutVisual();
        this.spawnWarmSparkles(this.episode.world.hutSite.x, this.episode.world.hutSite.y - 16);
      } else if (transition.sideEvent === 'tribe_love') {
        this.agentAI.spawnTribeChild();
      } else if (transition.branchId) {
        this.agentAI.boostBranchBias(transition.branchId);
        this.executeBranchChoreography(transition.branchId, transition.newStage, transition.triggeredEnding);
      }

      this.persistSession();
    });
  }

  private displayCaveIllustration(textureKey: string, withGlow: boolean): void {
    if (!this.textures.exists(textureKey)) return;
    const wall = this.episode.world.caveWall;

    if (withGlow) {
      const glow = this.add.circle(wall.centerX, wall.centerY, 54, 0xfff1c4, 0.72).setDepth(29);
      this.tweens.add({ targets: glow, scale: 1.32, alpha: 0, duration: 500, ease: 'Quad.easeOut', onComplete: () => glow.destroy() });
    }

    this.caveWallArt.setTexture(textureKey).setVisible(true).setAlpha(withGlow ? 0 : 0.94);
    const ratio = this.caveWallArt.width / Math.max(1, this.caveWallArt.height);
    const maxW = 102;
    const maxH = 88;
    const dw = ratio > maxW / maxH ? maxW : Math.round(maxH * ratio);
    const dh = ratio > maxW / maxH ? Math.round(maxW / ratio) : maxH;
    this.caveWallArt.setDisplaySize(dw, dh);

    if (withGlow) {
      this.tweens.add({ targets: this.caveWallArt, alpha: 0.94, duration: 300, ease: 'Quad.easeOut' });
    }
  }

  private executeBranchChoreography(branchId: BranchId, stage: number, ending: EndingDef | null): void {
    const { fallenLog, leftTree, pond, fishBank, campfire } = this.episode.world;

    if (branchId === 'spear_chaos') {
      if (stage === 1) {
        this.animateProjectile(132, 268, leftTree.x + 14, leftTree.y, 0x7b522c, 'spear', () => {
          this.spearStuckInTree = true;
          audioManager.playImpact();
        });
      } else if (stage === 2) {
        // Gradual Stage 2: argument & single spear hit (+1 Death), still reversible!
        audioManager.setMood('tension');
        this.agentAI.triggerSingleSpearHit(
          (n, dx, dy) => this.recordDramaticDeath(n, dx, dy),
          (x0, y0, x1, y1, onHit) => this.animateProjectile(x0, y0, x1, y1, 0x7b522c, 'spear', onHit)
        );
      } else if (stage === 3) {
        this.spearStuckInTree = false;
        audioManager.setMood('tension');
        this.showAtmosphereWash(0x9b221a, 0.24);
        this.agentAI.triggerChaosCollapse(
          (n, dx, dy) => this.recordDramaticDeath(n, dx, dy),
          (x0, y0, x1, y1, onHit) => this.animateProjectile(x0, y0, x1, y1, 0x7b522c, 'spear', onHit)
        );
      }
    } else if (branchId === 'lightning_fear') {
      if (stage === 1) {
        this.flashScreen(0x2d3a4b, 0.28, 320);
        audioManager.playThunder();
      } else if (stage === 2) {
        this.strikeLightning(fallenLog.cx, fallenLog.cy - 8);
        this.fireActiveOnLog = true;
        this.fireLogScale = 1.0;
        audioManager.playFireCrackle();
      } else if (stage === 3) {
        // Gradual Stage 3: clumsy villager gets burned & panics — still reversible!
        audioManager.setMood('tension');
        this.fireLogScale = 1.25;
        this.agentAI.triggerClumsyBurnWarning();
      } else if (stage === 4) {
        audioManager.setMood('tension');
        this.fireLogScale = 1.55;
        this.showAtmosphereWash(0x7c341a, 0.2);
        this.agentAI.triggerPyrophobiaPanic(
          (n, dx, dy) => this.recordDramaticDeath(n, dx, dy),
          (x0, y0, x1, y1) => {
            audioManager.playSplash();
            this.animateProjectile(x0, y0, x1, y1, 0x6ec9e8, 'water', () => this.spawnSteamBurst(x1, y1, 7));
          }
        );
        this.time.delayedCall(2500, () => {
          this.fireActiveOnLog = false;
          this.spawnSteamBurst(fallenLog.cx, fallenLog.cy - 10, 18);
          audioManager.playSplash();
        });
      }
    } else if (branchId === 'wet_warmth') {
      if (stage === 1) {
        this.spawnWaterSplash(128, 508);
        audioManager.playSplash();
      } else if (stage === 2) {
        this.campfireActive = true;
        audioManager.setMood('victory');
        audioManager.playFireCrackle();
        this.showAtmosphereWash(0xffd76e, 0.18);
        this.agentAI.triggerWarmthCelebration(campfire);
        this.spawnWarmSparkles(campfire.x, campfire.y - 10);
      }
    } else if (branchId === 'fish_cooking') {
      if (stage === 1) {
        this.animateProjectile(320, 514, pond.cx + 16, pond.cy, 0x8e897f, 'stone', () => {
          this.spawnWaterSplash(pond.cx + 16, pond.cy);
          audioManager.playSplash();
          this.fishState = 'floating';
          this.updateFishVisual();
        });
      } else if (stage === 2) {
        this.fishState = 'bank';
        this.updateFishVisual();
      } else if (stage === 3) {
        this.fishState = 'roasted';
        this.updateFishVisual();
        audioManager.setMood('victory');
        audioManager.playFireCrackle();
        this.showAtmosphereWash(0xffd76e, 0.18);
        this.agentAI.triggerFeastCelebration(fishBank);
        this.spawnWarmSparkles(fishBank.x, fishBank.y - 12);
      }
    } else if (branchId === 'water_drought') {
      if (stage === 1) {
        // Gradual Stage 1: 3-4 drinkers, slight water drop, 0 deaths!
        this.agentAI.setDrinkerCount(4);
        this.pondDryLevel = 0.25;
        this.redrawPondDryOverlay();
        audioManager.playSplash();
      } else if (stage === 2) {
        // Gradual Stage 2: 6-7 drinkers, half water + muddy rim warning, 0 deaths!
        this.agentAI.setDrinkerCount(7);
        this.pondDryLevel = 0.55;
        this.redrawPondDryOverlay();
        audioManager.setMood('tension');
        audioManager.playSplash();
      } else if (stage === 3) {
        audioManager.setMood('tension');
        this.showAtmosphereWash(0xb58643, 0.2);
        this.agentAI.setDrinkerCount(8);
        this.pondDryLevel = 1;
        this.floppingFishActive = true;
        this.floppingFishSprites.forEach((f) => f.setVisible(true));
        this.redrawPondDryOverlay();
        this.agentAI.triggerDroughtCollapse((n, dx, dy) => this.recordDramaticDeath(n, dx, dy));
      }
    }

    if (ending) {
      saveSystem.clearSession();
      if (this.endingDelayTimer) this.endingDelayTimer.remove(false);
      const cinematicMs = ending.type === 'victory' ? 3800 : 4200;
      this.endingDelayTimer = this.time.delayedCall(cinematicMs, () => {
        this.endingOverlay.show(this.episode.id, ending, this.worldState.painted, this.worldState.deaths);
      });
    }
  }

  private recordDramaticDeath(count: number, x: number, y: number): void {
    this.worldState.addDeaths(count);
    audioManager.playImpact();
    this.cameras.main.shake(170, 0.007);
    const burst = this.add.circle(x, y - 16, 8, 0xfff0d4, 0.92).setDepth(820);
    this.tweens.add({ targets: burst, scale: 2.8, alpha: 0, duration: 260, ease: 'Quad.easeOut', onComplete: () => burst.destroy() });

    const floatText = this.add.text(x, y - 34, '💀 +1 Death', {
      fontFamily: 'Fredoka, Nunito, sans-serif', fontSize: '12.5px', fontStyle: '700',
      color: '#d93829', stroke: '#faf6ee', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(835);
    this.tweens.add({ targets: floatText, y: y - 78, alpha: 0, duration: 1150, ease: 'Quad.easeOut', onComplete: () => floatText.destroy() });
  }

  private showAtmosphereWash(color: number, targetAlpha: number): void {
    this.atmosphereOverlay.setFillStyle(color, 1).setVisible(true).setAlpha(0);
    this.tweens.killTweensOf(this.atmosphereOverlay);
    this.tweens.add({ targets: this.atmosphereOverlay, alpha: targetAlpha, duration: 500, ease: 'Quad.easeOut' });
  }

  private strikeLightning(targetX: number, targetY: number): void {
    this.cameras.main.shake(260, 0.009);
    this.flashScreen(0xfff9db, 0.65, 220);
    audioManager.playThunder();
    hapticsManager.medium();

    const bolt = this.add.graphics().setDepth(820);
    bolt.lineStyle(5, 0xfff5a8, 0.95);
    bolt.beginPath();
    bolt.moveTo(targetX + 22, 0);
    bolt.lineTo(targetX - 10, targetY * 0.32);
    bolt.lineTo(targetX + 14, targetY * 0.62);
    bolt.lineTo(targetX - 6, targetY * 0.84);
    bolt.lineTo(targetX, targetY);
    bolt.strokePath();
    bolt.lineStyle(2.4, 0xffffff, 1);
    bolt.strokePath();
    this.tweens.add({ targets: bolt, alpha: 0, duration: 340, ease: 'Quad.easeOut', onComplete: () => bolt.destroy() });
  }

  private flashScreen(color: number, alpha: number, duration: number): void {
    const flash = this.add.rectangle(195, 422, 390, 844, color, alpha).setDepth(830);
    this.tweens.add({ targets: flash, alpha: 0, duration, onComplete: () => flash.destroy() });
  }

  private spawnWaterSplash(x: number, y: number): void {
    for (let i = 0; i < 6; i += 1) {
      const a = -Math.PI + (i / 5) * Math.PI;
      const drop = this.add.circle(x, y, 3, 0xcff5ff, 0.9).setDepth(790);
      this.tweens.add({
        targets: drop, x: x + Math.cos(a) * 20, y: y + Math.sin(a) * 18 - 6,
        alpha: 0, scale: 0.2, duration: 360, onComplete: () => drop.destroy(),
      });
    }
  }

  private spawnSteamBurst(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const puff = this.add.circle(x + (Math.random() - 0.5) * 34, y, 6 + Math.random() * 6, 0xf2f0eb, 0.78).setDepth(795);
      this.tweens.add({ targets: puff, y: y - 44, scale: 1.9, alpha: 0, duration: 700, onComplete: () => puff.destroy() });
    }
  }

  private spawnWarmSparkles(x: number, y: number): void {
    for (let i = 0; i < 10; i += 1) {
      const spark = this.add.circle(x + (Math.random() - 0.5) * 30, y, 3.2, 0xffd85c, 0.95).setDepth(795);
      this.tweens.add({
        targets: spark, x: spark.x + (Math.random() - 0.5) * 40, y: y - 40,
        alpha: 0, scale: 0.2, duration: 700, onComplete: () => spark.destroy(),
      });
    }
  }

  private animateProjectile(
    x0: number, y0: number, x1: number, y1: number, color: number,
    kind: 'spear' | 'stone' | 'water', onArrive?: () => void
  ): void {
    const obj = this.add.graphics({ x: x0, y: y0 }).setDepth(790);
    if (kind === 'spear') {
      obj.lineStyle(3.2, color, 1);
      obj.beginPath(); obj.moveTo(-15, 0); obj.lineTo(15, 0); obj.strokePath();
      obj.fillStyle(0xd8d2c5, 1);
      obj.fillTriangle(13, -4.5, 22, 0, 13, 4.5);
    } else if (kind === 'water') {
      obj.fillStyle(color, 0.92);
      obj.fillCircle(0, 0, 6);
      obj.fillCircle(-5, 2, 4);
    } else {
      obj.fillStyle(color, 1);
      obj.lineStyle(1.4, 0x2b1e14, 1);
      obj.fillCircle(0, 0, 4.5); obj.strokeCircle(0, 0, 4.5);
    }
    const proxy = { t: 0 };
    this.tweens.add({
      targets: proxy, t: 1, duration: 420, ease: 'Quad.easeInOut',
      onUpdate: () => {
        const t = proxy.t;
        obj.setPosition(Phaser.Math.Linear(x0, x1, t), Phaser.Math.Linear(y0, y1, t) - Math.sin(t * Math.PI) * 44);
        obj.setAngle(kind === 'spear' ? t * 360 : t * 180);
      },
      onComplete: () => { obj.destroy(); onArrive?.(); },
    });
  }

  private redrawPondDryOverlay(): void {
    const g = this.pondDryOverlay;
    g.clear();
    if (this.pondDryLevel <= 0) return;

    const { cx, cy, rx, ry } = this.episode.world.pond;
    if (this.pondDryLevel < 0.85) {
      g.lineStyle(this.pondDryLevel > 0.4 ? 22 : 12, 0x9b8258, this.pondDryLevel > 0.4 ? 0.78 : 0.55);
      g.strokeEllipse(cx, cy, rx * 1.9, ry * 1.82);
      return;
    }

    g.fillStyle(0xa88b5e, 0.94);
    g.fillEllipse(cx, cy, rx * 2.02, ry * 1.92);
    g.fillStyle(0x95784d, 0.9);
    g.fillEllipse(cx, cy, rx * 1.65, ry * 1.52);

    g.lineStyle(1.8, 0x5c462a, 0.85);
    for (const [x1, y1, x2, y2] of [
      [-64, -14, -22, 4], [-22, 4, 18, -18], [18, -18, 62, -6],
      [-22, 4, -8, 34], [18, -18, 32, 26], [-48, 22, -8, 34], [-8, 34, 46, 22],
    ]) {
      g.beginPath(); g.moveTo(cx + x1, cy + y1); g.lineTo(cx + x2, cy + y2); g.strokePath();
    }
  }

  private drawDynamicWorldProps(t: number): void {
    const g = this.worldPropsGfx;
    g.clear();
    const { fallenLog, leftTree, campfire, pond } = this.episode.world;

    if (this.spearStuckInTree) {
      const tx = leftTree.x + 12;
      const ty = leftTree.y;
      g.lineStyle(3.2, 0x6b4423, 1);
      g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + 24, ty - 14); g.strokePath();
      g.fillStyle(0xd8d2c5, 1);
      g.fillTriangle(tx - 2, ty - 2, tx + 6, ty + 1, tx + 2, ty + 5);
    }

    if (this.fireActiveOnLog) {
      this.drawFlameCluster(g, fallenLog.cx - 4, fallenLog.cy - 10, t, this.fireLogScale);
    }

    if (this.campfireActive) {
      g.fillStyle(0x6e4726, 1);
      g.lineStyle(1.6, 0x2b1e14, 1);
      g.fillRoundedRect(campfire.x - 16, campfire.y - 3, 32, 7, 3);
      g.strokeRoundedRect(campfire.x - 16, campfire.y - 3, 32, 7, 3);
      this.drawFlameCluster(g, campfire.x, campfire.y - 6, t + 1.2, 1.15);
    }

    if (this.fishState === 'floating') {
      this.fishSprite.setY(pond.cy + Math.sin(t * 3.5) * 2.5);
    }

    if (this.floppingFishActive) {
      this.floppingFishSprites[0]?.setY(pond.cy - 4 - Math.abs(Math.sin(t * 7)) * 9).setAngle(Math.sin(t * 7) * 16);
      this.floppingFishSprites[1]?.setY(pond.cy + 10 - Math.abs(Math.sin(t * 6.2 + 1.4)) * 8).setAngle(Math.cos(t * 6.2) * 16);
    }
  }

  private drawFlameCluster(g: Phaser.GameObjects.Graphics, x: number, y: number, t: number, scale: number): void {
    const flicker = Math.sin(t * 14) * 2.5 * scale;
    const sway = Math.cos(t * 10) * 2 * scale;
    g.fillStyle(0xffa438, 0.24);
    g.fillCircle(x, y - 8 * scale, 26 * scale + flicker * 0.5);
    g.fillStyle(0xf26422, 0.94);
    g.beginPath(); g.moveTo(x - 13 * scale, y + 2); g.lineTo(x + sway, y - 28 * scale - flicker); g.lineTo(x + 13 * scale, y + 2); g.closePath(); g.fillPath();
    g.fillStyle(0xffdf59, 0.96);
    g.beginPath(); g.moveTo(x - 7 * scale, y + 1); g.lineTo(x - sway * 0.5, y - 18 * scale + flicker * 0.6); g.lineTo(x + 7 * scale, y + 1); g.closePath(); g.fillPath();

    for (let i = 0; i < 3; i += 1) {
      const prog = (t * 0.9 + i * 0.33) % 1;
      g.fillStyle(i === 0 ? 0x6b625a : 0xffcf54, (1 - prog) * 0.78);
      g.fillCircle(x + Math.sin(t * 5 + i * 2) * 10 * scale, y - 16 * scale - prog * 34 * scale, (i === 0 ? 4.5 : 2.2) * scale);
    }
  }

  private drawAmbientWildlife(t: number, dt: number): void {
    const g = this.wildlifeGfx;
    g.clear();
    for (const b of [
      { cx: 148, cy: 482, rx: 56, ry: 28, speed: 0.55, offset: 0, color: 0xf6d35b },
      { cx: 268, cy: 588, rx: 46, ry: 24, speed: -0.62, offset: 2.1, color: 0xf4978e },
    ]) {
      const bx = b.cx + Math.cos(t * b.speed + b.offset) * b.rx;
      const by = b.cy + Math.sin(t * b.speed * 1.4 + b.offset) * b.ry;
      const flap = Math.abs(Math.sin(t * 15 + b.offset));
      g.fillStyle(b.color, 0.92);
      g.fillEllipse(bx - 2.4, by - 1, 3.8 * (0.35 + flap * 0.65), 2.8);
      g.fillEllipse(bx + 2.4, by - 1, 3.8 * (0.35 + flap * 0.65), 2.8);
    }
    this.birdX += 34 * dt;
    if (this.birdX > 440) { this.birdX = -80 - Math.random() * 120; this.birdY = 122 + Math.random() * 48; }
    if (this.birdX > -16 && this.birdX < 406) {
      const wing = Math.sin(t * 9) * 3.5;
      const by = this.birdY + Math.sin(t * 2.5) * 4;
      g.lineStyle(1.6, 0x3b2d22, 0.72);
      g.beginPath(); g.moveTo(this.birdX - 7, by - wing); g.lineTo(this.birdX, by); g.lineTo(this.birdX + 7, by - wing); g.strokePath();
    }
  }

  private resetEpisode(): void {
    saveSystem.clearSession();
    this.isCapturingDrag = false;
    this.isProcessingCapture = false;
    this.targetTimeScale = 1;
    this.worldTimeScale = 1;
    this.pondDryLevel = 0;
    this.fireActiveOnLog = false;
    this.fireLogScale = 1.0;
    this.campfireActive = false;
    this.spearStuckInTree = false;
    this.hutStage = 0;
    this.fishState = 'none';
    this.floppingFishActive = false;

    if (this.endingDelayTimer) { this.endingDelayTimer.remove(false); this.endingDelayTimer = null; }
    this.pondDryOverlay.clear();
    this.worldPropsGfx.clear();
    this.fxLayer.removeAll(true);
    this.caveWallArt.setVisible(false);
    this.fishSprite.setVisible(false);
    this.floppingFishSprites.forEach((f) => f.setVisible(false));
    this.updateHutVisual();
    this.atmosphereOverlay.setVisible(false).setAlpha(0);
    audioManager.setMood('chill');

    this.viewfinderContainer.setVisible(false);
    this.slowMoOverlay.setVisible(false).setAlpha(0);
    this.eraTooltip.close();
    this.settingsDrawer.close();
    this.closeGalleryModal();
    this.hideHintBubble();
    this.snapshotPopup.forceClose();
    this.endingOverlay.close();

    this.worldState.reset();
    this.agentAI.reset();
    this.scheduleTribeAutoSpawn();
  }

  update(_time: number, deltaMs: number): void {
    this.worldTimeScale += (this.targetTimeScale - this.worldTimeScale) * Math.min(1, deltaMs * 0.015);
    const dt = (deltaMs / 1000) * this.worldTimeScale;

    this.agentAI.update(dt);
    this.fxClock += dt;
    this.drawDynamicWorldProps(this.fxClock);
    this.drawAmbientWildlife(this.fxClock, dt);

    this.rippleTime += dt;
    this.pondRippleGfx.clear();
    if (this.pondDryLevel < 0.85) {
      const r1 = 6 + ((this.rippleTime * 11) % 15);
      this.pondRippleGfx.lineStyle(1.3, 0xe8fbff, Math.max(0, 0.52 - r1 / 25));
      this.pondRippleGfx.strokeEllipse(230, 418, r1 * 1.8, r1 * 0.75);
    }

    if (this.isCapturingDrag && this.viewfinderContainer.visible) {
      this.viewfinderContainer.setScale(1 + Math.sin(performance.now() * 0.008) * 0.025);
    }
  }
}
