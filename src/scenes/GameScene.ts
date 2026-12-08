import Phaser from 'phaser';
import { audioManager } from '../core/AudioManager';
import { captureWorldFrame, type FrameCaptureResult } from '../core/FrameCapture';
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

  // World ambiance & dynamic branch FX layers
  private bgDryImage!: Phaser.GameObjects.Image;
  private pondRippleGfx!: Phaser.GameObjects.Graphics;
  private worldPropsGfx!: Phaser.GameObjects.Graphics;
  private wildlifeGfx!: Phaser.GameObjects.Graphics;
  private fxLayer!: Phaser.GameObjects.Container;
  private trendBanner!: Phaser.GameObjects.Container;
  private trendBannerBg!: Phaser.GameObjects.Graphics;
  private trendBannerText!: Phaser.GameObjects.Text;
  private trendBannerTimer: Phaser.Time.TimerEvent | null = null;
  private rippleTime = 0;
  private fxClock = 0;
  private birdX = -30;
  private birdY = 148;
  private pondDryLevel = 0; // 0 = full water, 0.35 = receding, 1 = cracked dry mud
  private fireActiveOnLog = false;
  private fireScale = 1;
  private campfireActive = false;
  private spearStuckInTree = false;
  private fishState: 'none' | 'floating' | 'bank' | 'roasted' = 'none';
  private droughtFlopActive = false;
  private pondFishSprite!: Phaser.GameObjects.Image;
  private roastedFishSprite!: Phaser.GameObjects.Image;
  private hutSprite!: Phaser.GameObjects.Image;
  private hutProgress = 0;
  // Living Day / Sunset / Night / Dawn cycle + fireflies + firelight
  private dayTime = 0.08; // 0..1 over 85s (0..0.44 Day, 0.44..0.60 Sunset, 0.60..0.86 Night, 0.86..1.0 Dawn)
  private dayNightOverlay!: Phaser.GameObjects.Rectangle;
  private firelightGfx!: Phaser.GameObjects.Graphics;
  private fireflyGfx!: Phaser.GameObjects.Graphics;
  private timeBadgeIcon!: Phaser.GameObjects.Text;
  private cinematicWash!: Phaser.GameObjects.Rectangle;
  private isCinematicPlaying = false;

  // Timers & Metro Auto-Save
  private tribeAutoSpawnTimer: Phaser.Time.TimerEvent | null = null;
  private naturalLightningTimer: Phaser.Time.TimerEvent | null = null;
  private autoSaveTimer: Phaser.Time.TimerEvent | null = null;
  private endingDelayTimer: Phaser.Time.TimerEvent | null = null;
  private lastWallDataUrl: string | null = null;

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

    // 1. Hand-Painted Wide-FOV 2.5D Prehistoric Clearing Background (Wet + Smooth Crossfade Drought Map)
    this.add.image(195, 422, 'bg_ep01_empty').setDisplaySize(390, 844).setDepth(0);
    this.bgDryImage = this.add
      .image(195, 422, 'bg_ep01_dry')
      .setDisplaySize(390, 844)
      .setDepth(5)
      .setAlpha(0);

    // 2. Animated Pond Ripples
    this.pondRippleGfx = this.add.graphics().setDepth(20);

    // 3. Cave Wall Etchings Container (upper-right sandstone alcove)
    this.caveWallEtchings = this.add.container(0, 0).setDepth(30);

    // 4. World Branch Props (Berries, Spear in tree, hand-painted fish & hut sprites, fire, steam)
    this.worldPropsGfx = this.add.graphics().setDepth(520);
    this.wildlifeGfx = this.add.graphics().setDepth(770);
    this.fxLayer = this.add.container(0, 0).setDepth(780);
    this.drawTreeBerries();

    this.pondFishSprite = this.add
      .image(210, 468, 'pond_fish')
      .setDisplaySize(30, 22)
      .setDepth(470)
      .setVisible(false);

    this.roastedFishSprite = this.add
      .image(274, 516, 'roasted_fish')
      .setDisplaySize(32, 26)
      .setDepth(518)
      .setVisible(false);

    this.hutSprite = this.add
      .image(296, 650, 'hut_prop')
      .setOrigin(0.5, 1)
      .setDisplaySize(54, 48)
      .setDepth(648)
      .setAlpha(0.75)
      .setScale(0.32);

    // 5. Caveman Tribe (starts with 1 drinker; spawns remaining 10 on first capture or after 4s)
    this.agentAI = new AgentAI(this, this.episode);
    this.scheduleTribeAutoSpawn();

    // 6. Living Day/Sunset/Night overlay, Fireflies, Warm Firelight, Cinematic wash & Green Viewfinder
    this.dayNightOverlay = this.add
      .rectangle(195, 422, 390, 844, 0x111a33, 0)
      .setDepth(825);
    this.firelightGfx = this.add.graphics().setDepth(828);
    this.fireflyGfx = this.add.graphics().setDepth(832);

    // Subtle time-of-day indicator pill top-right
    const timeBadgeBg = this.add.graphics().setDepth(1000);
    timeBadgeBg.fillStyle(0x1b1510, 0.18);
    timeBadgeBg.fillCircle(362, 46, 16);
    timeBadgeBg.fillStyle(0xfaf6ee, 0.92);
    timeBadgeBg.lineStyle(1.4, 0xd4c7b4, 1);
    timeBadgeBg.fillCircle(362, 44, 16);
    timeBadgeBg.strokeCircle(362, 44, 16);
    this.timeBadgeIcon = this.add
      .text(362, 44, '☀️', { fontSize: '14px' })
      .setOrigin(0.5)
      .setDepth(1001);

    this.cinematicWash = this.add
      .rectangle(195, 422, 390, 844, 0xffd978, 0)
      .setDepth(840)
      .setVisible(false);

    this.slowMoOverlay = this.add
      .rectangle(195, 422, 390, 844, 0x162418, 0.14)
      .setDepth(850)
      .setVisible(false)
      .setAlpha(0);

    this.buildViewfinder();

    // 7. Prehistoric HUD, Era Tooltip, Settings Drawer, Snapshot Popup, Ending Overlay
    this.hud = new DynamicHUD(this, this.episode.eraDate);
    this.eraTooltip = new EraTooltip(this, this.episode.tooltip);
    this.settingsDrawer = new SettingsDrawer(this, (open) => {
      this.hud.setSettingsActive(open);
    });
    this.snapshotPopup = new SnapshotPopup(this, {
      x: this.episode.world.caveWall.centerX,
      y: this.episode.world.caveWall.centerY,
    });
    this.endingOverlay = new EndingOverlay(this, () => {
      this.resetEpisode();
    });

    this.buildHintBubble();
    this.buildTrendBanner();
    this.buildGalleryModal();
    this.bindEvents();
    this.bindCaptureInput();

    // Metro Auto-Save: restore saved active session if present, and auto-save every 5 seconds!
    this.restoreActiveSessionIfPresent();
    this.autoSaveTimer = this.time.addEvent({
      delay: 5000,
      loop: true,
      callback: () => this.persistActiveSession(),
    });
    this.scheduleNaturalLightning();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this.autoSaveTimer) this.autoSaveTimer.remove(false);
      for (const unsub of this.unsubscribers) unsub();
      this.unsubscribers = [];
    });
  }

  private scheduleNaturalLightning(): void {
    if (this.naturalLightningTimer) this.naturalLightningTimer.remove(false);
    // Natural storm lightning strikes the dry fallen log at ~11s if not burning yet
    this.naturalLightningTimer = this.time.delayedCall(11000, () => {
      if (!this.fireActiveOnLog && !this.worldState.activeEnding) {
        const { fallenLog } = this.episode.world;
        this.strikeLightning(fallenLog.cx, fallenLog.cy - 8);
        this.fireActiveOnLog = true;
        this.fireScale = 1.0;
        this.worldState.flags.tree_burning = true;
        audioManager.playFireCrackle();
        this.persistActiveSession();
      }
    });
  }

  private persistActiveSession(): void {
    if (this.worldState.activeEnding) return;
    saveSystem.saveActiveSession({
      episodeId: this.episode.id,
      painted: this.worldState.painted,
      deaths: this.worldState.deaths,
      flags: { ...this.worldState.flags },
      branchStages: { ...this.worldState.branchStages },
      activeBranch: this.worldState.activeBranch,
      pondDryLevel: this.pondDryLevel,
      hutProgress: this.hutProgress,
      fireActiveOnLog: this.fireActiveOnLog,
      spearStuckInTree: this.spearStuckInTree,
      fishState: this.fishState,
      lastWallDataUrl: this.lastWallDataUrl,
      savedAt: Date.now(),
    });
  }

  private restoreActiveSessionIfPresent(): void {
    const saved = saveSystem.loadActiveSession(this.episode.id);
    if (!saved || (saved.painted === 0 && saved.deaths === 0)) return;

    this.worldState.restoreFromSession(saved);
    this.pondDryLevel = saved.pondDryLevel ?? 0;
    this.hutProgress = saved.hutProgress ?? 0;
    this.fireActiveOnLog = Boolean(saved.fireActiveOnLog);
    this.spearStuckInTree = Boolean(saved.spearStuckInTree);
    this.fishState = saved.fishState ?? 'none';
    this.lastWallDataUrl = saved.lastWallDataUrl ?? null;

    if (this.pondDryLevel > 0) this.redrawPondDryOverlay();
    if (this.hutProgress > 0) {
      const targetScale = this.hutProgress === 1 ? 0.56 : this.hutProgress === 2 ? 0.8 : 1.0;
      this.hutSprite.setScale(targetScale).setAlpha(1);
    }
    if (this.worldState.flags.tribe_spawned) {
      this.agentAI.spawnTribe();
    }
    if (this.worldState.flags.baby_born) {
      this.agentAI.spawnBabyVillager(195, 600);
    }
    if (this.lastWallDataUrl) {
      const restoreKey = `wall_restored_${Date.now()}`;
      const img = new Image();
      img.onload = () => {
        if (!this.textures.exists(restoreKey)) {
          this.textures.addImage(restoreKey, img);
        }
        const wall = this.episode.world.caveWall;
        const etch = this.add
          .image(wall.centerX, wall.centerY, restoreKey)
          .setDisplaySize(94, 94)
          .setBlendMode(Phaser.BlendModes.MULTIPLY)
          .setAlpha(0.92);
        this.caveWallEtchings.add(etch);
        this.etchingImages.push(etch);
      };
      img.src = this.lastWallDataUrl;
    }
  }

  private drawTreeBerries(): void {
    // Visible red & golden berries hanging on the 3 foraging trees
    const berryGfx = this.add.graphics().setDepth(40);
    const clusters: Array<[number, number, number]> = [
      // Upper-left tree canopy
      [34, 186, 0xd84638], [46, 198, 0xf2b949], [62, 188, 0xd84638], [54, 206, 0xd84638], [26, 204, 0xf2b949],
      // Bottom-left tree canopy
      [18, 594, 0xd84638], [32, 586, 0xf2b949], [28, 606, 0xd84638],
      // Bottom-right tree canopy
      [358, 598, 0xd84638], [370, 588, 0xf2b949], [366, 610, 0xd84638],
    ];
    for (const [bx, by, col] of clusters) {
      berryGfx.fillStyle(col, 1);
      berryGfx.lineStyle(1.1, 0x2b1e14, 0.9);
      berryGfx.fillCircle(bx, by, 3);
      berryGfx.strokeCircle(bx, by, 3);
    }
  }

  private scheduleTribeAutoSpawn(): void {
    if (this.tribeAutoSpawnTimer) {
      this.tribeAutoSpawnTimer.remove(false);
    }
    this.tribeAutoSpawnTimer = this.time.delayedCall(4000, () => {
      if (this.worldState.markTribeSpawned()) {
        this.agentAI.spawnTribe();
      }
    });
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
    const arm = 22;
    const thick = 6;

    // Subtle sunlit focus highlight inside frame (no crosshair/plus signs!)
    g.fillStyle(0xf8ffe6, 0.1);
    g.fillRoundedRect(-half + 4, -half + 4, size - 8, size - 8, 8);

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

      g.lineStyle(thick + 3.2, 0x1a3813, 0.96);
      g.beginPath();
      g.moveTo(ix, oy);
      g.lineTo(ox, oy);
      g.lineTo(ox, iy);
      g.strokePath();

      g.lineStyle(thick, 0x70e556, 1);
      g.beginPath();
      g.moveTo(ix, oy);
      g.lineTo(ox, oy);
      g.lineTo(ox, iy);
      g.strokePath();

      g.lineStyle(1.5, 0xc4ffab, 0.9);
      g.beginPath();
      g.moveTo(ix + sx * 1.5, oy - sy * 1.2);
      g.lineTo(ox - sx * 1.2, oy - sy * 1.2);
      g.lineTo(ox - sx * 1.2, iy + sy * 1.5);
      g.strokePath();
    }
  }

  private buildHintBubble(): void {
    this.hintBubble = this.add.container(195, 730);
    this.hintBubble.setDepth(1250);
    this.hintBubble.setVisible(false);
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
    if (this.hintTimer) {
      this.hintTimer.remove(false);
      this.hintTimer = null;
    }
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
    this.tweens.add({
      targets: this.hintBubble,
      alpha: 1,
      scale: 1,
      y: 726,
      duration: 180,
      ease: 'Back.easeOut',
    });

    this.hintTimer = this.time.delayedCall(4200, () => {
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

  private buildTrendBanner(): void {
    this.trendBanner = this.add.container(195, 114).setDepth(1180).setVisible(false);
    this.trendBannerBg = this.add.graphics();
    this.trendBannerText = this.add
      .text(0, 0, '', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '12px',
        fontStyle: '600',
        color: THEME.css.inkPrimary,
        align: 'center',
      })
      .setOrigin(0.5);
    this.trendBanner.add([this.trendBannerBg, this.trendBannerText]);
  }

  private showTrendBanner(branchId: BranchId, act: number, pivotedFrom: BranchId | null): void {
    if (this.trendBannerTimer) {
      this.trendBannerTimer.remove(false);
      this.trendBannerTimer = null;
    }

    const icons: Record<BranchId, string> = {
      children_of_fire: '🔥',
      taboo_of_dark: '🌑',
      first_war: '⚔️',
      first_village: '🏡',
      great_drought: '💧',
    };
    const branchName = this.episode.branches[branchId].name;
    const dots = Array.from({ length: 4 }, (_, i) => (i < act ? '●' : '○')).join('');
    const prefix = pivotedFrom ? '↺ PIVOT • ' : 'TREND • ';
    this.trendBannerText.setText(`${prefix}${icons[branchId]} ${branchName}  ${dots}`);

    const bounds = this.trendBannerText.getBounds();
    const w = Math.max(210, Math.min(346, bounds.width + 28));
    const h = 30;
    this.trendBannerBg.clear();
    this.trendBannerBg.fillStyle(THEME.shadow, 0.2);
    this.trendBannerBg.fillRoundedRect(-w / 2, -h / 2 + 2.5, w, h, 15);
    this.trendBannerBg.fillStyle(THEME.bgCard, 0.96);
    this.trendBannerBg.lineStyle(1.4, THEME.accentGold, 0.95);
    this.trendBannerBg.fillRoundedRect(-w / 2, -h / 2, w, h, 15);
    this.trendBannerBg.strokeRoundedRect(-w / 2, -h / 2, w, h, 15);

    this.trendBanner.setVisible(true).setAlpha(0).setY(102);
    this.tweens.killTweensOf(this.trendBanner);
    this.tweens.add({
      targets: this.trendBanner,
      alpha: 1,
      y: 114,
      duration: 220,
      ease: 'Back.easeOut',
    });

    this.trendBannerTimer = this.time.delayedCall(3400, () => {
      this.tweens.add({
        targets: this.trendBanner,
        alpha: 0,
        y: 106,
        duration: 200,
        onComplete: () => this.trendBanner.setVisible(false),
      });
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
    g.fillStyle(THEME.shadow, 0.28);
    g.fillRoundedRect(-panelW / 2, -panelH / 2 + 5, panelW, panelH, THEME.radius.card);
    g.fillStyle(THEME.bgCard, 1);
    g.lineStyle(THEME.borderWidth, THEME.border, 1);
    g.fillRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, THEME.radius.card);
    g.strokeRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, THEME.radius.card);

    const blocker = this.add.rectangle(0, 0, panelW, panelH, 0x000000, 0).setInteractive();
    blocker.on('pointerdown', (p: Phaser.Input.Pointer) => p.event?.stopPropagation());

    const unlocked = saveSystem.getUnlockedEndings(this.episode.id);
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
        `Endings: ${unlocked.length} / 5 • Sketches: ${this.worldState.capturedSketches.length}`,
        {
          fontFamily: 'Nunito, sans-serif',
          fontSize: '11.5px',
          fontStyle: '700',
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

    const closeBtn = this.add.container(0, panelH / 2 - 34);
    const cg = this.add.graphics();
    cg.fillStyle(THEME.accentGold, 1);
    cg.fillRoundedRect(-64, -18, 128, 36, 12);
    const clbl = this.add
      .text(0, 0, 'CLOSE', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '13.5px',
        fontStyle: '600',
        color: THEME.css.white,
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
        if (this.snapshotPopup.isActive || this.endingOverlay.isOpen) return;
        this.settingsDrawer.close();
        this.closeGalleryModal();
        this.eraTooltip.toggle();
      }),
      eventBus.on('hud:toggle-settings', () => {
        if (this.snapshotPopup.isActive || this.endingOverlay.isOpen) return;
        this.eraTooltip.close();
        this.closeGalleryModal();
        this.hideHintBubble();
        this.settingsDrawer.toggle();
      }),
      eventBus.on('hud:restart', () => {
        this.resetEpisode();
      }),
      eventBus.on('hud:hint', () => {
        if (this.snapshotPopup.isActive || this.endingOverlay.isOpen) return;
        this.eraTooltip.close();
        this.settingsDrawer.close();
        this.closeGalleryModal();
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
        // Unlock Web Audio & start chill prehistoric soundtrack on first gesture
        audioManager.unlockAndStart();

        if (currentlyOver.length > 0) return;
        if (
          this.snapshotPopup.isActive ||
          this.isProcessingCapture ||
          this.isGalleryOpen ||
          this.endingOverlay.isOpen ||
          this.isCinematicPlaying
        ) {
          return;
        }
        if (this.settingsDrawer.isOpen) return;
        if (this.hud.isPointInHUD(pointer.x, pointer.y)) return;

        if (this.eraTooltip.isOpen) {
          this.eraTooltip.close();
          return;
        }
        this.hideHintBubble();

        this.isCapturingDrag = true;
        this.targetTimeScale = 0.2;
        audioManager.playSlowMoWhoosh();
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
    const minX = half + 6;
    const maxX = 390 - half - 6;
    const minY = half + 92;
    const maxY = 742 - half - 6;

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

    this.viewfinderContainer.setVisible(false);
    this.slowMoOverlay.setVisible(false).setAlpha(0);

    const result = await captureWorldFrame(
      this,
      frameRect,
      this.agentAI,
      this.worldState,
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

    this.targetTimeScale = 0.08;

    this.snapshotPopup.show(result, (landed) => {
      this.etchOntoCaveWall(landed);
      saveSystem.incrementTotalPainted();

      const transition = this.worldState.applyBroadcast(sketchPayload, landed.capturedTags);
      if (transition.spawnTribeNow) {
        this.agentAI.spawnTribe();
      }

      this.agentAI.triggerWallReaction();
      eventBus.emit('broadcast:landed', sketchPayload);
      this.targetTimeScale = 1;

      if (transition.branchId) {
        this.agentAI.boostBranchBias(transition.branchId);
        this.showTrendBanner(transition.branchId, transition.newStage, transition.pivotedFrom);
        if (transition.pivotedFrom) {
          this.showHintBubble('Culture shifted! The tribe turned away from the old trend.');
        }
        this.executeBranchChoreography(
          transition.branchId,
          transition.newStage,
          transition.triggeredEnding
        );
      }

      // Auto-save immediately on every snapshot!
      this.persistActiveSession();
    });
  }

  /**
   * Executes the 5 Cultural Waves (4 escalating Acts per path + immediate tribe rallies + 4.0s cinematic endings).
   */
  private executeBranchChoreography(
    branchId: BranchId,
    stage: number,
    ending: EndingDef | null
  ): void {
    const { fallenLog, leftTree, pond, fishBank, campfire } = this.episode.world;
    const cinematicDelayMs = 4000;

    if (ending) {
      this.isCinematicPlaying = true;
      saveSystem.clearActiveSession();
    }

    // Immediate visible tribe trend rally for Acts 1-3 so every snapshot transforms the clearing!
    if (stage < 4 && branchId !== 'great_drought') {
      this.agentAI.rallyTrend(branchId, stage);
    }

    if (branchId === 'children_of_fire') {
      if (stage === 1) {
        if (!this.fireActiveOnLog) {
          this.strikeLightning(fallenLog.cx, fallenLog.cy - 8);
          this.fireActiveOnLog = true;
          this.fireScale = 1.0;
        }
        audioManager.playFireCrackle();
        this.spawnWarmSparkles(fallenLog.cx, fallenLog.cy - 10);
        this.animateProjectile(314, 502, pond.cx + 16, pond.cy, 0x8e897f, 'stone', () => {
          this.spawnWaterSplash(pond.cx + 16, pond.cy);
          audioManager.playWaterSplash();
          this.fishState = 'floating';
        });
      } else if (stage === 2) {
        this.campfireActive = true;
        this.fishState = 'bank';
        audioManager.playFireCrackle();
        this.spawnWarmSparkles(campfire.x, campfire.y - 8);
        this.spawnWarmSparkles(fishBank.x, fishBank.y - 8);
      } else if (stage === 3) {
        // Act 3 Turning Point: sizzling roasted fish feast!
        this.campfireActive = true;
        this.fishState = 'roasted';
        audioManager.playCrowdReaction(true);
        this.spawnWarmSparkles(fishBank.x, fishBank.y - 10);
        this.spawnWarmSparkles(campfire.x, campfire.y - 10);
      } else if (stage === 4) {
        // Act 4: 4.0s Golden Celebration Cinematic -> Victory 1: Children of the Flame
        audioManager.setMood('victory');
        audioManager.playCrowdReaction(true);
        this.showCinematicWash(0xffd978, 0.22);
        this.campfireActive = true;
        this.fishState = 'roasted';
        this.agentAI.triggerWarmthCelebration(campfire);
        this.spawnWarmSparkles(campfire.x, campfire.y - 10);
        this.time.delayedCall(1400, () => this.spawnWarmSparkles(campfire.x, campfire.y - 12));
        this.time.delayedCall(2800, () => this.spawnWarmSparkles(campfire.x, campfire.y - 12));
      }
    } else if (branchId === 'taboo_of_dark') {
      if (stage === 1) {
        if (!this.fireActiveOnLog) {
          this.strikeLightning(fallenLog.cx, fallenLog.cy - 8);
          this.fireActiveOnLog = true;
        }
        this.fireScale = 1.2;
        audioManager.playCrowdReaction(false);
        this.spawnWarmSparkles(fallenLog.cx, fallenLog.cy - 8);
      } else if (stage === 2) {
        this.fireScale = 1.45;
        audioManager.setMood('tension');
        audioManager.playFireCrackle();
        this.showCinematicWash(0xc9541e, 0.1);
      } else if (stage === 3) {
        this.fireScale = 1.65;
        audioManager.setMood('tension');
        audioManager.playCrowdReaction(false);
        this.showCinematicWash(0xc9541e, 0.14);
      } else if (stage === 4) {
        // Act 4: 4.0s Water-Dousing & Billowing Steam Cinematic -> Bad Ending 1: Taboo of the Dark
        audioManager.setMood('tension');
        this.fireScale = 1.85;
        audioManager.playFireCrackle();
        this.showCinematicWash(0xc9541e, 0.18);
        this.agentAI.triggerPyrophobiaPanic(
          (vx, vy) => this.spawnDeathDrama(vx, vy),
          (wx, wy) => {
            this.animateProjectile(wx, wy, fallenLog.cx, fallenLog.cy - 8, 0x7ecce0, 'water', () => {
              audioManager.playWaterSplash();
              this.spawnSteamBurst(fallenLog.cx, fallenLog.cy - 10, 8);
            });
          }
        );
        this.time.delayedCall(2750, () => {
          this.fireActiveOnLog = false;
          this.fireScale = 1.0;
          this.spawnSteamBurst(fallenLog.cx, fallenLog.cy - 12, 16);
        });
      }
    } else if (branchId === 'first_war') {
      if (stage === 1) {
        this.animateProjectile(132, 268, leftTree.x + 14, leftTree.y, 0x7b522c, 'spear', () => {
          this.spearStuckInTree = true;
          this.cameras.main.shake(120, 0.004);
          audioManager.playImpactAndGasp();
        });
      } else if (stage === 2) {
        audioManager.setMood('tension');
        this.showCinematicWash(0xa8241c, 0.1);
        this.animateProjectile(118, 280, 224, 340, 0x7b522c, 'spear');
        audioManager.playCrowdReaction(false);
      } else if (stage === 3) {
        audioManager.setMood('tension');
        this.showCinematicWash(0xa8241c, 0.16);
        this.cameras.main.shake(160, 0.005);
        this.animateProjectile(290, 540, 96, 540, 0x7b522c, 'spear');
        audioManager.playCrowdReaction(false);
      } else if (stage === 4) {
        // Act 4: 4.0s Chaos, Spear Chase, Dust Puffs & Screen Shake -> Bad Ending 2: The First War
        this.spearStuckInTree = false;
        audioManager.setMood('tension');
        this.showCinematicWash(0xa8241c, 0.24);
        this.cameras.main.shake(320, 0.008);
        this.agentAI.triggerChaosCollapse(
          (vx, vy) => this.spawnDeathDrama(vx, vy),
          (x0, y0, x1, y1) => {
            this.animateProjectile(x0, y0, x1, y1, 0x7b522c, 'spear');
            this.spawnDustBurst(x0, y0 + 14);
          }
        );
      }
    } else if (branchId === 'first_village') {
      if (stage === 1) {
        this.advanceHutConstruction();
        audioManager.playCrowdReaction(true);
      } else if (stage === 2) {
        this.advanceHutConstruction();
        this.agentAI.spawnBabyVillager(240, 628);
        audioManager.playCrowdReaction(true);
        this.spawnWarmSparkles(296, 640);
      } else if (stage === 3) {
        this.advanceHutConstruction();
        audioManager.playCrowdReaction(true);
        this.spawnWarmSparkles(266, 636);
      } else if (stage === 4) {
        // Act 4: 4.0s Golden Age Village Celebration -> Victory 2: The First Village
        audioManager.setMood('victory');
        audioManager.playCrowdReaction(true);
        this.showCinematicWash(0xffd978, 0.22);
        this.agentAI.triggerFeastCelebration({ x: 266, y: 636 });
        this.spawnWarmSparkles(296, 636);
        this.time.delayedCall(1400, () => this.spawnWarmSparkles(266, 636));
        this.time.delayedCall(2800, () => this.spawnWarmSparkles(296, 636));
      }
    } else if (branchId === 'great_drought') {
      if (stage === 1) {
        this.agentAI.setDrinkerCount(3);
        this.pondDryLevel = 0.35;
        this.redrawPondDryOverlay();
        audioManager.playWaterSplash();
      } else if (stage === 2) {
        this.agentAI.setDrinkerCount(5);
        this.pondDryLevel = 0.62;
        this.redrawPondDryOverlay();
        audioManager.playWaterSplash();
      } else if (stage === 3) {
        this.agentAI.setDrinkerCount(7);
        this.pondDryLevel = 0.84;
        this.redrawPondDryOverlay();
        audioManager.setMood('tension');
        audioManager.playWaterSplash();
      } else if (stage === 4) {
        // Act 4: 4.0s Cracked Mud, Flopping Fish, Thirst Bubbles & Gradual Faint -> Bad Ending 3: Great Drought
        audioManager.setMood('tension');
        this.showCinematicWash(0x9e743c, 0.2);
        this.agentAI.setDrinkerCount(8);
        this.pondDryLevel = 1;
        this.droughtFlopActive = true;
        this.redrawPondDryOverlay();
        this.agentAI.triggerDroughtCollapse((vx, vy) => this.spawnDeathDrama(vx, vy));
      }
    }

    if (ending) {
      if (this.endingDelayTimer) this.endingDelayTimer.remove(false);
      this.endingDelayTimer = this.time.delayedCall(cinematicDelayMs, () => {
        this.isCinematicPlaying = false;
        this.endingOverlay.show(
          this.episode.id,
          ending,
          this.worldState.painted,
          this.worldState.deaths
        );
      });
    }
  }

  private showCinematicWash(color: number, alpha: number): void {
    this.cinematicWash.setFillStyle(color, alpha).setVisible(true).setAlpha(0);
    this.tweens.killTweensOf(this.cinematicWash);
    this.tweens.add({
      targets: this.cinematicWash,
      alpha: 1,
      duration: 600,
      ease: 'Quad.easeOut',
    });
  }

  /**
   * Unmistakable visual drama when a villager falls:
   * impact starburst ring + screen shake + rising skull + floating `+1 Death` label.
   */
  private spawnDeathDrama(x: number, y: number): void {
    this.worldState.addDeaths(1);
    audioManager.playImpactAndGasp();
    this.cameras.main.shake(170, 0.007);
    hapticsManager.medium();

    // Radial impact flash ring
    const ring = this.add.circle(x, y - 16, 8, 0xffe4b5, 0.85).setDepth(820);
    ring.setStrokeStyle(2.5, 0xd9382c, 1);
    this.tweens.add({
      targets: ring,
      scale: 2.8,
      alpha: 0,
      duration: 320,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });

    // Floating rising skull + "+1 Death" text
    const pop = this.add
      .text(x, y - 34, '💀 +1 Death', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '12.5px',
        fontStyle: '700',
        color: '#ffebe8',
        stroke: '#7c1a14',
        strokeThickness: 3.5,
      })
      .setOrigin(0.5)
      .setDepth(835);

    this.tweens.add({
      targets: pop,
      y: y - 74,
      alpha: 0,
      duration: 1250,
      ease: 'Quad.easeOut',
      onComplete: () => pop.destroy(),
    });
  }

  private spawnDustBurst(x: number, y: number): void {
    for (let i = 0; i < 4; i += 1) {
      const dust = this.add
        .circle(x + (Math.random() - 0.5) * 14, y, 4 + Math.random() * 2, 0xd9c8a8, 0.72)
        .setDepth(790);
      this.tweens.add({
        targets: dust,
        x: dust.x + (Math.random() - 0.5) * 18,
        y: y - 10 - Math.random() * 8,
        scale: 1.5,
        alpha: 0,
        duration: 420,
        onComplete: () => dust.destroy(),
      });
    }
  }

  private strikeLightning(targetX: number, targetY: number): void {
    // Subtle camera shake + dramatic white flash + thunder SFX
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

    this.tweens.add({
      targets: bolt,
      alpha: 0,
      duration: 340,
      ease: 'Quad.easeOut',
      onComplete: () => bolt.destroy(),
    });
  }

  private flashScreen(color: number, alpha: number, duration: number): void {
    const flash = this.add.rectangle(195, 422, 390, 844, color, alpha).setDepth(830);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration,
      onComplete: () => flash.destroy(),
    });
  }

  private spawnWaterSplash(x: number, y: number): void {
    for (let i = 0; i < 6; i += 1) {
      const a = -Math.PI + (i / 5) * Math.PI;
      const drop = this.add.circle(x, y, 3, 0xcff5ff, 0.9).setDepth(790);
      this.tweens.add({
        targets: drop,
        x: x + Math.cos(a) * (16 + Math.random() * 10),
        y: y + Math.sin(a) * (14 + Math.random() * 10) - 6,
        alpha: 0,
        scale: 0.2,
        duration: 360,
        ease: 'Quad.easeOut',
        onComplete: () => drop.destroy(),
      });
    }
  }

  private spawnSteamBurst(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const puff = this.add
        .circle(x + (Math.random() - 0.5) * 34, y, 6 + Math.random() * 6, 0xf2f0eb, 0.78)
        .setDepth(795);
      this.tweens.add({
        targets: puff,
        y: y - 38 - Math.random() * 24,
        scale: 1.9,
        alpha: 0,
        duration: 650 + Math.random() * 280,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
  }

  private spawnWarmSparkles(x: number, y: number): void {
    for (let i = 0; i < 10; i += 1) {
      const spark = this.add
        .circle(x + (Math.random() - 0.5) * 30, y, 3.2, 0xffd85c, 0.95)
        .setDepth(795);
      this.tweens.add({
        targets: spark,
        x: spark.x + (Math.random() - 0.5) * 40,
        y: y - 34 - Math.random() * 26,
        alpha: 0,
        scale: 0.2,
        duration: 650 + Math.random() * 300,
        ease: 'Quad.easeOut',
        onComplete: () => spark.destroy(),
      });
    }
  }

  private animateProjectile(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: number,
    kind: 'spear' | 'stone' | 'water',
    onArrive?: () => void
  ): void {
    const obj = this.add.graphics({ x: x0, y: y0 }).setDepth(790);
    if (kind === 'spear') {
      obj.lineStyle(3, color, 1);
      obj.beginPath();
      obj.moveTo(-14, 0);
      obj.lineTo(14, 0);
      obj.strokePath();
      obj.fillStyle(0xd8d2c5, 1);
      obj.fillTriangle(12, -4, 20, 0, 12, 4);
    } else if (kind === 'water') {
      obj.fillStyle(color, 0.92);
      obj.fillCircle(0, 0, 6);
      obj.fillCircle(-5, 2, 4);
    } else {
      obj.fillStyle(color, 1);
      obj.lineStyle(1.4, 0x2b1e14, 1);
      obj.fillCircle(0, 0, 4.5);
      obj.strokeCircle(0, 0, 4.5);
    }

    const proxy = { t: 0 };
    this.tweens.add({
      targets: proxy,
      t: 1,
      duration: 420,
      ease: 'Quad.easeInOut',
      onUpdate: () => {
        const t = proxy.t;
        const arc = Math.sin(t * Math.PI) * 44;
        obj.setPosition(Phaser.Math.Linear(x0, x1, t), Phaser.Math.Linear(y0, y1, t) - arc);
        obj.setAngle(kind === 'spear' ? t * 360 : t * 180);
      },
      onComplete: () => {
        obj.destroy();
        onArrive?.();
      },
    });
  }

  /**
   * Smoothly crossfades the real hand-painted dried-pond map (bg_ep01_dry.png)
   * over bg_ep01_empty.png instead of drawing an artificial brown ellipse!
   */
  private redrawPondDryOverlay(): void {
    const targetAlpha = Phaser.Math.Clamp(this.pondDryLevel, 0, 1);
    this.tweens.killTweensOf(this.bgDryImage);
    this.tweens.add({
      targets: this.bgDryImage,
      alpha: targetAlpha,
      duration: 950,
      ease: 'Sine.easeInOut',
    });
  }

  private drawDynamicWorldProps(t: number): void {
    const g = this.worldPropsGfx;
    g.clear();

    const { fallenLog, leftTree, pond, fishBank, campfire } = this.episode.world;

    // 1. Spear stuck in upper-left tree (Branch 1 Stage 2)
    if (this.spearStuckInTree) {
      const tx = leftTree.x + 12;
      const ty = leftTree.y;
      g.lineStyle(3.2, 0x6b4423, 1);
      g.beginPath();
      g.moveTo(tx, ty);
      g.lineTo(tx + 24, ty - 14);
      g.strokePath();
      g.fillStyle(0xd8d2c5, 1);
      g.lineStyle(1.2, 0x2b1e14, 1);
      g.fillTriangle(tx - 2, ty - 2, tx + 6, ty + 1, tx + 2, ty + 5);
    }

    // 2. Slow-burning fire & rising embers on fallen log (scales up during Pyrophobia climax!)
    if (this.fireActiveOnLog) {
      this.drawFlameCluster(g, fallenLog.cx - 4, fallenLog.cy - 10, t, this.fireScale);
    }

    // 2b. Flopping fish in dried cracked mud during Drought climax!
    if (this.droughtFlopActive) {
      const hop1 = Math.abs(Math.sin(t * 9)) * 12;
      const hop2 = Math.abs(Math.sin(t * 8 + 1.5)) * 10;
      this.drawFishProp(g, pond.cx - 24, pond.cy + 4 - hop1, 0x8eb8c9, false, t);
      this.drawFishProp(g, pond.cx + 26, pond.cy - 6 - hop2, 0x8eb8c9, false, t);
    }

    // 3. Celebratory campfire in lower meadow (Victory 1: Warmth)
    if (this.campfireActive) {
      // Campfire stones & logs
      g.fillStyle(0x6e4726, 1);
      g.lineStyle(1.6, 0x2b1e14, 1);
      g.fillRoundedRect(campfire.x - 16, campfire.y - 3, 32, 7, 3);
      g.strokeRoundedRect(campfire.x - 16, campfire.y - 3, 32, 7, 3);
      this.drawFlameCluster(g, campfire.x, campfire.y - 6, t + 1.2, 1.15);
    }

    // 4. Hand-painted Fish Sprites (pond_fish.png & roasted_fish.png with rising steam!)
    if (this.fishState === 'floating') {
      this.pondFishSprite
        .setVisible(true)
        .setPosition(pond.cx + 16, pond.cy + Math.sin(t * 3) * 2.5);
      this.roastedFishSprite.setVisible(false);
    } else if (this.fishState === 'bank') {
      this.pondFishSprite.setVisible(true).setPosition(fishBank.x, fishBank.y);
      this.roastedFishSprite.setVisible(false);
    } else if (this.fishState === 'roasted') {
      this.pondFishSprite.setVisible(false);
      this.roastedFishSprite.setVisible(true).setPosition(fishBank.x, fishBank.y);
      for (let i = 0; i < 3; i += 1) {
        const prog = (t * 0.7 + i * 0.33) % 1;
        const sx = fishBank.x - 6 + i * 6 + Math.sin(t * 4 + i) * 3;
        const sy = fishBank.y - 12 - prog * 26;
        g.fillStyle(0xffffff, (1 - prog) * 0.72);
        g.fillCircle(sx, sy, 3.2 + prog * 2.8);
      }
    } else {
      this.pondFishSprite.setVisible(false);
      this.roastedFishSprite.setVisible(false);
    }
  }

  private drawFlameCluster(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    t: number,
    scale: number
  ): void {
    const flicker = Math.sin(t * 14) * 2.5 * scale;
    const sway = Math.cos(t * 10) * 2 * scale;

    // Warm glow halo
    g.fillStyle(0xffa438, 0.24);
    g.fillCircle(x, y - 8 * scale, 26 * scale + flicker * 0.5);

    // Outer orange flame
    g.fillStyle(0xf26422, 0.94);
    g.beginPath();
    g.moveTo(x - 13 * scale, y + 2);
    g.lineTo(x + sway, y - 28 * scale - flicker);
    g.lineTo(x + 13 * scale, y + 2);
    g.closePath();
    g.fillPath();

    // Inner yellow flame
    g.fillStyle(0xffdf59, 0.96);
    g.beginPath();
    g.moveTo(x - 7 * scale, y + 1);
    g.lineTo(x - sway * 0.5, y - 18 * scale + flicker * 0.6);
    g.lineTo(x + 7 * scale, y + 1);
    g.closePath();
    g.fillPath();

    // Rising embers & smoke dots
    for (let i = 0; i < 3; i += 1) {
      const prog = ((t * 0.9 + i * 0.33) % 1);
      const ex = x + Math.sin(t * 5 + i * 2) * 10 * scale;
      const ey = y - 16 * scale - prog * 34 * scale;
      g.fillStyle(i === 0 ? 0x6b625a : 0xffcf54, (1 - prog) * 0.78);
      g.fillCircle(ex, ey, (i === 0 ? 4.5 : 2.2) * scale);
    }
  }

  private drawFishProp(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    bodyColor: number,
    roasted: boolean,
    t: number
  ): void {
    g.fillStyle(0x1f1810, 0.25);
    g.fillEllipse(x, y + 4, 24, 8);

    g.fillStyle(bodyColor, 1);
    g.lineStyle(1.6, 0x2b1e14, 1);
    g.fillTriangle(x - 9, y, x - 16, y - 5, x - 16, y + 5);
    g.strokeTriangle(x - 9, y, x - 16, y - 5, x - 16, y + 5);
    g.fillEllipse(x, y, 20, 10);
    g.strokeEllipse(x, y, 20, 10);

    // Grill marks + appetizing rising cooking steam!
    if (roasted) {
      g.lineStyle(1.4, 0x5c2d10, 0.9);
      g.beginPath();
      g.moveTo(x - 4, y - 3);
      g.lineTo(x - 2, y + 3);
      g.moveTo(x + 2, y - 3);
      g.lineTo(x + 4, y + 3);
      g.strokePath();

      for (let i = 0; i < 3; i += 1) {
        const prog = ((t * 0.7 + i * 0.33) % 1);
        const sx = x - 6 + i * 6 + Math.sin(t * 4 + i) * 3;
        const sy = y - 8 - prog * 28;
        g.fillStyle(0xffffff, (1 - prog) * 0.72);
        g.fillCircle(sx, sy, 3.5 + prog * 3);
      }
    }
  }

  /**
   * Living 85-second Day / Golden Sunset / Starry Night / Dawn cycle:
   * Casts warm sunset amber, deep blue night with drifting golden fireflies,
   * and warm flickering light halos around active fire/campfire!
   */
  private updateDayNightCycle(dt: number, t: number): void {
    this.dayTime = (this.dayTime + dt / 85) % 1;
    const p = this.dayTime;

    let overlayColor = 0x111a33;
    let overlayAlpha = 0;
    let isNight = false;
    let icon = '☀️';

    if (p < 0.44) {
      // Bright sunlit day
      overlayAlpha = 0;
      icon = '☀️';
    } else if (p < 0.6) {
      // Warm amber-rose golden sunset
      const k = Math.sin(((p - 0.44) / 0.16) * Math.PI);
      overlayColor = 0xd96e2c;
      overlayAlpha = k * 0.22;
      icon = '🌅';
    } else if (p < 0.86) {
      // Cool starry prehistoric night
      isNight = true;
      const mid = (p - 0.6) / 0.26;
      const env = Math.min(1, Math.min(mid * 4, (1 - mid) * 4));
      overlayColor = 0x101933;
      overlayAlpha = env * 0.44;
      icon = '🌙';
    } else {
      // Soft lavender-gold dawn
      const k = Math.sin(((p - 0.86) / 0.14) * Math.PI);
      overlayColor = 0xc98b5b;
      overlayAlpha = k * 0.16;
      icon = '🌅';
    }

    this.dayNightOverlay.setFillStyle(overlayColor, overlayAlpha);
    if (this.timeBadgeIcon.text !== icon) {
      this.timeBadgeIcon.setText(icon);
    }

    this.agentAI.setWorldEnvironment(isNight, this.fireActiveOnLog || this.campfireActive);

    // Draw warm glowing light pools around fire/campfire during dusk/night!
    this.firelightGfx.clear();
    if (overlayAlpha > 0.08 && (this.fireActiveOnLog || this.campfireActive)) {
      const pulse = 1 + Math.sin(t * 11) * 0.06;
      if (this.fireActiveOnLog) {
        const { fallenLog } = this.episode.world;
        this.firelightGfx.fillStyle(0xffb84d, 0.16 * (overlayAlpha / 0.44));
        this.firelightGfx.fillCircle(fallenLog.cx, fallenLog.cy - 8, 66 * pulse);
        this.firelightGfx.fillStyle(0xffe184, 0.18 * (overlayAlpha / 0.44));
        this.firelightGfx.fillCircle(fallenLog.cx, fallenLog.cy - 8, 34 * pulse);
      }
      if (this.campfireActive) {
        const { campfire } = this.episode.world;
        this.firelightGfx.fillStyle(0xffb84d, 0.2 * (overlayAlpha / 0.44));
        this.firelightGfx.fillCircle(campfire.x, campfire.y - 6, 78 * pulse);
        this.firelightGfx.fillStyle(0xffe184, 0.22 * (overlayAlpha / 0.44));
        this.firelightGfx.fillCircle(campfire.x, campfire.y - 6, 40 * pulse);
      }
    }

    // Drifting golden fireflies at sunset & night!
    this.fireflyGfx.clear();
    if (p >= 0.54 && p <= 0.9) {
      for (let i = 0; i < 8; i += 1) {
        const fx = 50 + ((i * 47 + Math.sin(t * 0.6 + i * 1.7) * 38) % 300);
        const fy = 280 + ((i * 59 + Math.cos(t * 0.5 + i * 2.3) * 32) % 390);
        const glow = 0.25 + 0.75 * Math.abs(Math.sin(t * 3.2 + i * 1.3));
        this.fireflyGfx.fillStyle(0xffe97d, glow * 0.35);
        this.fireflyGfx.fillCircle(fx, fy, 4.5);
        this.fireflyGfx.fillStyle(0xfff9c4, glow * 0.95);
        this.fireflyGfx.fillCircle(fx, fy, 1.8);
      }
    }
  }

  private drawAmbientWildlife(t: number, dt: number): void {
    const g = this.wildlifeGfx;
    g.clear();

    // 2 delicate flapping butterflies drifting over wildflowers & pond
    const butterflies = [
      { cx: 148, cy: 482, rx: 56, ry: 28, speed: 0.55, offset: 0, color: 0xf6d35b },
      { cx: 268, cy: 588, rx: 46, ry: 24, speed: -0.62, offset: 2.1, color: 0xf4978e },
    ];
    for (const b of butterflies) {
      const bx = b.cx + Math.cos(t * b.speed + b.offset) * b.rx;
      const by = b.cy + Math.sin(t * b.speed * 1.4 + b.offset) * b.ry;
      const flap = Math.abs(Math.sin(t * 15 + b.offset));
      g.fillStyle(b.color, 0.92);
      g.fillEllipse(bx - 2.4, by - 1, 3.8 * (0.35 + flap * 0.65), 2.8);
      g.fillEllipse(bx + 2.4, by - 1, 3.8 * (0.35 + flap * 0.65), 2.8);
      g.fillStyle(0x2b1e14, 0.9);
      g.fillRect(bx - 0.5, by - 2, 1, 3);
    }

    // Occasional bird gliding peacefully across the upper forest canopy
    this.birdX += 34 * dt;
    if (this.birdX > 440) {
      this.birdX = -60 - Math.random() * 140;
      this.birdY = 122 + Math.random() * 48;
    }
    if (this.birdX > -16 && this.birdX < 406) {
      const wing = Math.sin(t * 9) * 3.5;
      const by = this.birdY + Math.sin(t * 2.5) * 4;
      g.lineStyle(1.6, 0x3b2d22, 0.72);
      g.beginPath();
      g.moveTo(this.birdX - 7, by - wing);
      g.lineTo(this.birdX, by);
      g.lineTo(this.birdX + 7, by - wing);
      g.strokePath();
    }
  }

  private etchOntoCaveWall(result: FrameCaptureResult): void {
    const wall = this.episode.world.caveWall;
    // Persist the exact WYSIWYG wall etching dataUrl for Metro Auto-Save!
    const texSrc = this.textures.get(result.wallTextureKey)?.getSourceImage() as HTMLImageElement | undefined;
    if (texSrc?.src) {
      this.lastWallDataUrl = texSrc.src;
    }

    // Clear previous etchings so ONLY 1 clean, crisp carved painting sits on the sandstone wall!
    for (const prev of this.etchingImages) {
      prev.destroy();
    }
    this.etchingImages = [];

    if (this.textures.exists(result.wallTextureKey)) {
      const etch = this.add
        .image(wall.centerX, wall.centerY, result.wallTextureKey)
        .setDisplaySize(94, 94)
        .setAngle(Phaser.Math.Between(-2, 2))
        .setBlendMode(Phaser.BlendModes.MULTIPLY)
        .setAlpha(0);

      this.caveWallEtchings.add(etch);
      this.etchingImages.push(etch);

      this.tweens.add({
        targets: etch,
        alpha: 0.92,
        duration: 240,
        ease: 'Quad.easeOut',
      });
    }

    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2 + Math.random() * 0.3;
      const dist = 18 + Math.random() * 22;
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

  private advanceHutConstruction(): void {
    this.hutProgress = Math.min(3, this.hutProgress + 1);
    const targetScale = this.hutProgress === 1 ? 0.56 : this.hutProgress === 2 ? 0.8 : 1.0;
    this.spawnDustBurst(296, 646);
    this.tweens.add({
      targets: this.hutSprite,
      scale: targetScale,
      alpha: 1,
      duration: 420,
      ease: 'Back.easeOut',
    });
  }

  private resetEpisode(): void {
    this.isCapturingDrag = false;
    this.isProcessingCapture = false;
    this.targetTimeScale = 1;
    this.worldTimeScale = 1;
    this.pondDryLevel = 0;
    this.fireActiveOnLog = false;
    this.fireScale = 1;
    this.campfireActive = false;
    this.spearStuckInTree = false;
    this.fishState = 'none';
    this.droughtFlopActive = false;
    this.hutProgress = 0;
    this.pondFishSprite.setVisible(false);
    this.roastedFishSprite.setVisible(false);
    this.hutSprite.setScale(0.32).setAlpha(0.75);
    this.isCinematicPlaying = false;
    this.cinematicWash.setVisible(false).setAlpha(0);
    audioManager.setMood('chill');

    if (this.naturalLightningTimer) {
      this.naturalLightningTimer.remove(false);
      this.naturalLightningTimer = null;
    }
    if (this.endingDelayTimer) {
      this.endingDelayTimer.remove(false);
      this.endingDelayTimer = null;
    }
    this.lastWallDataUrl = null;
    saveSystem.clearActiveSession();

    this.tweens.killTweensOf(this.bgDryImage);
    this.bgDryImage.setAlpha(0);
    this.trendBanner.setVisible(false).setAlpha(0);
    this.worldPropsGfx.clear();
    this.fxLayer.removeAll(true);

    this.viewfinderContainer.setVisible(false);
    this.slowMoOverlay.setVisible(false).setAlpha(0);
    this.eraTooltip.close();
    this.settingsDrawer.close();
    this.closeGalleryModal();
    this.hideHintBubble();
    this.snapshotPopup.forceClose();
    this.endingOverlay.close();

    for (const img of this.etchingImages) {
      img.destroy();
    }
    this.etchingImages = [];
    this.worldState.reset();
    this.agentAI.reset();
    this.scheduleTribeAutoSpawn();
    this.scheduleNaturalLightning();

    const flash = this.add.rectangle(195, 422, 390, 844, 0xfaf6ec, 0.32).setDepth(1600);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration: 260,
      onComplete: () => flash.destroy(),
    });
  }

  update(_time: number, deltaMs: number): void {
    this.worldTimeScale += (this.targetTimeScale - this.worldTimeScale) * Math.min(1, deltaMs * 0.015);
    const dt = (deltaMs / 1000) * this.worldTimeScale;

    this.agentAI.update(dt);
    this.fxClock += dt;
    this.drawDynamicWorldProps(this.fxClock);
    this.drawAmbientWildlife(this.fxClock, dt);
    this.updateDayNightCycle(dt, this.fxClock);

    // Subtle animated pond ripples (disappear if pond is dried out!)
    this.rippleTime += dt;
    this.pondRippleGfx.clear();
    if (this.pondDryLevel < 0.9) {
      const r1 = 6 + ((this.rippleTime * 11) % 15);
      const a1 = Math.max(0, 0.52 - r1 / 25);
      this.pondRippleGfx.lineStyle(1.3, 0xe8fbff, a1);
      this.pondRippleGfx.strokeEllipse(230, 418, r1 * 1.8, r1 * 0.75);

      const r2 = 8 + (((this.rippleTime + 0.8) * 9) % 18);
      const a2 = Math.max(0, 0.3 - r2 / 28);
      this.pondRippleGfx.lineStyle(1.1, 0xe8fbff, a2);
      this.pondRippleGfx.strokeEllipse(196, 468, r2 * 2.1, r2 * 0.8);
    }

    if (this.isCapturingDrag && this.viewfinderContainer.visible) {
      const pulse = 1 + Math.sin(performance.now() * 0.008) * 0.025;
      this.viewfinderContainer.setScale(pulse);
    }
  }
}
