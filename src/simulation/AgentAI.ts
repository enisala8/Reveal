import Phaser from 'phaser';
import type { BranchId, EpisodeConfig } from '../simulation/WorldStateMachine';
import { THEME } from '../ui/theme';
import { EDGE_PORTALS, NavGrid, type GridPoint } from './NavGrid';

export type NpcState =
  | 'ENTERING'
  | 'WANDER'
  | 'IDLE'
  | 'AMBIENT_ACTION'
  | 'CHAT'
  | 'WALL_REACT'
  | 'PANIC'
  | 'EXITING'
  | 'CHOREOGRAPHED'
  | 'COLLAPSED'
  | 'CELEBRATE';

export type PoiKind =
  | 'drink'
  | 'pick_fruit'
  | 'shiver'
  | 'rest'
  | 'inspect'
  | 'spear'
  | 'fish'
  | 'hut'
  | 'observe';

interface WorldPOI {
  id: string;
  kind: PoiKind;
  x: number;
  y: number;
  facing: number;
  roleTag: string;
}

const WORLD_POIS: WorldPOI[] = [
  // Berry-picking trees across corners
  { id: 'tree_ul', kind: 'pick_fruit', x: 76, y: 288, facing: -1, roleTag: 'wandering_villager' },
  { id: 'tree_bl', kind: 'pick_fruit', x: 58, y: 608, facing: -1, roleTag: 'wandering_villager' },
  { id: 'tree_br', kind: 'pick_fruit', x: 334, y: 616, facing: 1, roleTag: 'wandering_villager' },
  // Pond shoreline drinking spots (capped at max 2 during normal play!)
  { id: 'drink_ne', kind: 'drink', x: 242, y: 400, facing: -1, roleTag: 'water_drinker' },
  { id: 'drink_s', kind: 'drink', x: 204, y: 544, facing: -1, roleTag: 'water_drinker' },
  // Wet boulder shivering spot
  { id: 'wet_rock', kind: 'shiver', x: 124, y: 546, facing: 1, roleTag: 'shivering_wet' },
  // Fallen log & meadow inspection
  { id: 'log_inspect', kind: 'inspect', x: 168, y: 326, facing: -1, roleTag: 'log_observer' },
  { id: 'meadow_inspect', kind: 'inspect', x: 176, y: 646, facing: 1, roleTag: 'wandering_villager' },
  // Resting by right boulder
  { id: 'rest_east', kind: 'rest', x: 326, y: 382, facing: -1, roleTag: 'wandering_villager' },
  // Spear hunting zones
  { id: 'spear_north', kind: 'spear', x: 118, y: 278, facing: 1, roleTag: 'spear_hunter' },
  { id: 'spear_west', kind: 'spear', x: 64, y: 542, facing: 1, roleTag: 'spear_hunter' },
  // Fishing bank
  { id: 'fish_east', kind: 'fish', x: 324, y: 526, facing: -1, roleTag: 'fish_thrower' },
  // Hut construction site (lower-right meadow)
  { id: 'hut_left', kind: 'hut', x: 268, y: 652, facing: 1, roleTag: 'hut_builder' },
  { id: 'hut_right', kind: 'hut', x: 322, y: 652, facing: -1, roleTag: 'hut_builder' },
  // Cave painting viewing spot
  { id: 'cave_view', kind: 'observe', x: 244, y: 308, facing: 1, roleTag: 'cave_observer' },
];

const POND_DRINK_SLOTS: Array<{ x: number; y: number; facing: number }> = [
  { x: 242, y: 400, facing: -1 },
  { x: 176, y: 396, facing: 1 },
  { x: 314, y: 476, facing: -1 },
  { x: 76, y: 468, facing: 1 },
  { x: 292, y: 526, facing: -1 },
  { x: 184, y: 546, facing: 1 },
  { x: 242, y: 542, facing: -1 },
  { x: 84, y: 422, facing: 1 },
];

const CHAT_SYMBOLS = ['•••', '?', '~'];

function resolveRasterSprite(spriteKey: string): {
  baseTexture: string;
  walkTexture: string;
  baseHeight: number;
} {
  switch (spriteKey) {
    case 'char_drink':
      return { baseTexture: 'char_drink', walkTexture: 'char_walk', baseHeight: 36 };
    case 'char_shiver':
      return { baseTexture: 'char_shiver', walkTexture: 'char_walk', baseHeight: 38 };
    case 'char_spear':
      return { baseTexture: 'char_spear', walkTexture: 'char_spear', baseHeight: 43 };
    case 'char_woman':
      return { baseTexture: 'char_woman', walkTexture: 'char_woman', baseHeight: 41 };
    case 'char_child':
      return { baseTexture: 'char_child', walkTexture: 'char_child', baseHeight: 30 };
    default:
      return { baseTexture: 'char_idle', walkTexture: 'char_walk', baseHeight: 41 };
  }
}

export interface CavemanNPC {
  id: string;
  name: string;
  role: string;
  defaultRole: string;
  x: number;
  y: number;
  state: NpcState;
  activePoi: WorldPOI | null;
  baseTexture: string;
  walkTexture: string;
  baseHeight: number;
  walkSpeed: number;
  facing: number;
  spawnInitial: boolean;
  spawned: boolean;
  isChild: boolean;
  isInLoveChat: boolean;
  cyclesDone: number;
  stateTimer: number;
  stateLockTimer: number;
  chatCooldown: number;
  path: GridPoint[];
  pathIndex: number;
  exitPortalIndex: number;
  animPhase: number;
  reactTimer: number;
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  sprite: Phaser.GameObjects.Image;
  reactBubble: Phaser.GameObjects.Container;
  reactText: Phaser.GameObjects.Text;
}

/**
 * Hand-Painted 2.5D Raster PNG NPC Simulation:
 * - Strict NavGrid A* pathfinding + personal-space separation force (zero stacking!)
 * - Max-2 pond cap during normal play (villagers spread across all 4 corners)
 * - Forest-edge entry/exit circulation (zero teleporting!)
 * - Living-world side events (Hut Building + Love & Tribe Child)
 * - Smooth bounce + facing + step-swap + 2.5s state lock (zero flicker!)
 */
export class AgentAI {
  private scene: Phaser.Scene;
  private episode: EpisodeConfig;
  public readonly navGrid: NavGrid;
  public npcs: CavemanNPC[] = [];
  private branchBias: Partial<Record<BranchId, number>> = {};
  private childSpawned = false;

  constructor(scene: Phaser.Scene, episode: EpisodeConfig) {
    this.scene = scene;
    this.episode = episode;
    this.navGrid = new NavGrid();
    this.createRoster();
  }

  private createNpcInstance(
    def: EpisodeConfig['npcs'][number],
    idx: number,
    isChild = false
  ): CavemanNPC {
    const { baseTexture, walkTexture, baseHeight } = resolveRasterSprite(def.sprite);

    const container = this.scene.add.container(0, 0);
    const shadow = this.scene.add.ellipse(0, 1, isChild ? 16 : 22, 7, 0x1d160e, 0.27);
    const sprite = this.scene.add.image(0, 2, baseTexture).setOrigin(0.5, 1);
    const ratio = sprite.width / Math.max(1, sprite.height);
    sprite.setDisplaySize(Math.round(baseHeight * ratio), baseHeight);

    const reactBubble = this.scene.add.container(0, -baseHeight - 10);
    const bubbleBg = this.scene.add.graphics();
    bubbleBg.fillStyle(THEME.bgCard, 0.96);
    bubbleBg.lineStyle(1.2, THEME.border, 1);
    bubbleBg.fillRoundedRect(-12, -9, 24, 16, 7);
    bubbleBg.strokeRoundedRect(-12, -9, 24, 16, 7);
    const reactText = this.scene.add
      .text(0, -1, '!', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: THEME.css.inkPrimary,
      })
      .setOrigin(0.5);
    reactBubble.add([bubbleBg, reactText]);
    reactBubble.setVisible(false);

    container.add([shadow, sprite, reactBubble]);

    const portal = EDGE_PORTALS[idx % EDGE_PORTALS.length];
    const startPos = def.spawnInitial
      ? this.navGrid.findNearestWalkable(def.x, def.y)
      : { x: portal.offscreen.x, y: portal.offscreen.y };

    const defaultFacing = def.facing === 'left' ? -1 : 1;
    sprite.setFlipX(defaultFacing < 0);
    container.setPosition(startPos.x, startPos.y).setDepth(Math.round(startPos.y)).setVisible(def.spawnInitial);

    return {
      id: def.id,
      name: def.name,
      role: def.role,
      defaultRole: def.role,
      x: startPos.x,
      y: startPos.y,
      state: def.spawnInitial ? 'AMBIENT_ACTION' : 'ENTERING',
      activePoi: def.spawnInitial ? WORLD_POIS.find((p) => p.id === 'drink_ne') ?? null : null,
      baseTexture,
      walkTexture,
      baseHeight,
      walkSpeed: isChild ? 38 : 22 + Math.random() * 11,
      facing: defaultFacing,
      spawnInitial: def.spawnInitial,
      spawned: def.spawnInitial,
      isChild,
      isInLoveChat: false,
      cyclesDone: 0,
      stateTimer: def.spawnInitial ? 5.5 : 0,
      stateLockTimer: 2.5,
      chatCooldown: 2.5 + Math.random() * 3.5,
      path: [],
      pathIndex: 0,
      exitPortalIndex: idx % EDGE_PORTALS.length,
      animPhase: Math.random() * Math.PI * 2,
      reactTimer: 0,
      container,
      shadow,
      sprite,
      reactBubble,
      reactText,
    };
  }

  private createRoster(): void {
    for (let i = 0; i < this.episode.npcs.length; i += 1) {
      this.npcs.push(this.createNpcInstance(this.episode.npcs[i], i, false));
    }
  }

  private setSpriteKey(npc: CavemanNPC, key: string, heightOverride?: number): void {
    const h = heightOverride ?? npc.baseHeight;
    if (npc.sprite.texture.key === key && Math.abs(npc.sprite.displayHeight - h) < 1) return;
    npc.sprite.setTexture(key);
    const ratio = npc.sprite.width / Math.max(1, npc.sprite.height);
    npc.sprite.setDisplaySize(Math.round(h * ratio), h);
  }

  spawnTribe(): void {
    let delay = 0;
    for (let i = 0; i < this.npcs.length; i += 1) {
      const npc = this.npcs[i];
      if (npc.spawned || npc.isChild) continue;

      this.scene.time.delayedCall(delay, () => {
        if (npc.spawned) return;
        const portal = EDGE_PORTALS[i % EDGE_PORTALS.length];
        npc.spawned = true;
        npc.x = portal.offscreen.x;
        npc.y = portal.offscreen.y;
        npc.container.setPosition(npc.x, npc.y).setVisible(true).setAlpha(1);
        npc.state = 'ENTERING';
        npc.stateLockTimer = 2.6;

        const destPoi = this.pickPoiForNpc(npc);
        npc.activePoi = destPoi;
        const toPoi = this.navGrid.findPath(portal.entry.x, portal.entry.y, destPoi.x, destPoi.y);
        npc.path = [portal.entry, ...toPoi];
        npc.pathIndex = 0;
      });
      delay += 220;
    }
  }

  /**
   * Love Side Event: spawns a joyful running tribe child entering from the forest edge!
   */
  spawnTribeChild(): void {
    if (this.childSpawned) return;
    this.childSpawned = true;

    const child = this.createNpcInstance(
      {
        id: 'tribe_child',
        name: 'Tini',
        role: 'wandering_villager',
        sprite: 'char_child',
        x: -24,
        y: 576,
        behavior: 'patrol',
        facing: 'right',
        spawnInitial: false,
      },
      2,
      true
    );
    const portal = EDGE_PORTALS[2];
    child.spawned = true;
    child.x = portal.offscreen.x;
    child.y = portal.offscreen.y;
    child.container.setPosition(child.x, child.y).setVisible(true);
    child.state = 'ENTERING';
    const pt = this.navGrid.getRandomWalkablePoint();
    child.path = [portal.entry, ...this.navGrid.findPath(portal.entry.x, portal.entry.y, pt.x, pt.y)];
    this.showBubble(child, '❤️', 3.5);
    this.npcs.push(child);

    // Spread love hearts briefly across nearby villagers
    for (const npc of this.npcs) {
      if (npc.spawned && !npc.isChild && Math.random() < 0.5) {
        this.showBubble(npc, '💕', 2.4);
      }
    }
  }

  boostBranchBias(branchId: BranchId): void {
    this.branchBias[branchId] = Math.min(3, (this.branchBias[branchId] ?? 0) + 1);
  }

  getNpcById(id: string): CavemanNPC | undefined {
    return this.npcs.find((n) => n.id === id);
  }

  triggerWallReaction(): void {
    const wallX = this.episode.world.caveWall.centerX;
    for (const npc of this.npcs) {
      if (!npc.spawned || npc.state === 'COLLAPSED' || npc.state === 'CELEBRATE') continue;
      if (npc.state !== 'CHOREOGRAPHED' && npc.state !== 'ENTERING' && npc.state !== 'EXITING') {
        npc.state = 'WALL_REACT';
        npc.stateTimer = 1.1 + Math.random() * 0.4;
        npc.stateLockTimer = 1.1;
      }
      npc.facing = wallX >= npc.x ? 1 : -1;
      npc.sprite.setFlipX(npc.facing < 0);
      this.showBubble(npc, Math.random() < 0.72 ? '!' : '?', 1.4);
    }
  }

  showBubble(npc: CavemanNPC, text: string, duration = 2.0): void {
    npc.reactText.setText(text);
    npc.reactTimer = duration;
    npc.reactBubble.setVisible(true).setScale(0.45);
    this.scene.tweens.add({
      targets: npc.reactBubble,
      scale: 1,
      duration: 160,
      ease: 'Back.easeOut',
    });
  }

  private countCurrentPondDrinkers(): number {
    return this.npcs.filter(
      (n) =>
        n.spawned &&
        n.state !== 'COLLAPSED' &&
        (n.activePoi?.kind === 'drink' || n.role === 'water_drinker')
    ).length;
  }

  private pickPoiForNpc(npc: CavemanNPC): WorldPOI {
    if (npc.cyclesDone === 0) {
      if (npc.id === 'shiver_1') return WORLD_POIS.find((p) => p.id === 'wet_rock')!;
      if (npc.id === 'spear_1') return WORLD_POIS.find((p) => p.id === 'spear_north')!;
      if (npc.id === 'spear_2') return WORLD_POIS.find((p) => p.id === 'spear_west')!;
      if (npc.id === 'fisher_1') return WORLD_POIS.find((p) => p.id === 'fish_east')!;
      if (npc.id === 'log_curious') return WORLD_POIS.find((p) => p.id === 'log_inspect')!;
      if (npc.id === 'builder_1') return WORLD_POIS.find((p) => p.id === 'hut_left')!;
      if (npc.id === 'builder_2') return WORLD_POIS.find((p) => p.id === 'hut_right')!;
      if (npc.id === 'cave_elder') return WORLD_POIS.find((p) => p.id === 'cave_view')!;
    }

    const pondCount = this.countCurrentPondDrinkers();
    const allowDrink = (this.branchBias.water_drought ?? 0) > 0 || pondCount < 2;

    const weighted: WorldPOI[] = [];
    for (const poi of WORLD_POIS) {
      if (poi.kind === 'drink' && !allowDrink) continue; // Enforce max-2 pond cap in normal play!
      let w = 2;
      if (poi.kind === 'pick_fruit' || poi.kind === 'rest' || poi.kind === 'hut') w += 2;
      if (poi.kind === 'drink') w += (this.branchBias.water_drought ?? 0) * 3;
      if (poi.kind === 'spear' && npc.defaultRole === 'spear_hunter') w += 3;
      if (poi.kind === 'shiver' && npc.id === 'shiver_1') w += 5;
      for (let k = 0; k < w; k += 1) weighted.push(poi);
    }

    return weighted[Math.floor(Math.random() * weighted.length)] ?? WORLD_POIS[0];
  }

  private startWanderToPoi(npc: CavemanNPC): void {
    npc.isInLoveChat = false;
    if (npc.isChild) {
      const pt = this.navGrid.getRandomWalkablePoint();
      npc.state = 'WANDER';
      npc.stateLockTimer = 2.0;
      npc.path = this.navGrid.findPath(npc.x, npc.y, pt.x, pt.y);
      npc.pathIndex = 0;
      return;
    }

    if (npc.cyclesDone >= 2 && npc.id !== 'shiver_1' && Math.random() < 0.34) {
      const portalIdx = Math.floor(Math.random() * EDGE_PORTALS.length);
      const portal = EDGE_PORTALS[portalIdx];
      npc.exitPortalIndex = portalIdx;
      npc.state = 'EXITING';
      npc.stateLockTimer = 2.5;
      npc.activePoi = null;
      const toEdge = this.navGrid.findPath(npc.x, npc.y, portal.entry.x, portal.entry.y);
      npc.path = [...toEdge, portal.offscreen];
      npc.pathIndex = 0;
      return;
    }

    const poi = this.pickPoiForNpc(npc);
    npc.activePoi = poi;
    npc.state = 'WANDER';
    npc.stateLockTimer = 2.5;
    npc.path = this.navGrid.findPath(npc.x, npc.y, poi.x, poi.y);
    npc.pathIndex = 0;
  }

  private enterAmbientAtPoi(npc: CavemanNPC): void {
    npc.state = 'AMBIENT_ACTION';
    npc.stateTimer = 4.2 + Math.random() * 2.8;
    npc.stateLockTimer = 2.6;
    npc.cyclesDone += 1;

    if (npc.activePoi) {
      npc.role = npc.activePoi.roleTag;
      npc.facing = npc.activePoi.facing;
      npc.sprite.setFlipX(npc.facing < 0);

      if (npc.activePoi.kind === 'drink') this.setSpriteKey(npc, 'char_drink', 36);
      else if (npc.activePoi.kind === 'shiver') this.setSpriteKey(npc, 'char_shiver', 38);
      else if (npc.activePoi.kind === 'spear') this.setSpriteKey(npc, 'char_spear', 43);
      else this.setSpriteKey(npc, npc.baseTexture, npc.baseHeight);
    }
  }

  setDrinkerCount(count: number): void {
    const candidates = this.npcs.filter(
      (n) => n.spawned && !n.isChild && n.id !== 'shiver_1' && n.state !== 'COLLAPSED'
    );
    const limit = Math.min(count, POND_DRINK_SLOTS.length, candidates.length);
    for (let i = 0; i < limit; i += 1) {
      const npc = candidates[i];
      const slot = POND_DRINK_SLOTS[i];
      npc.state = 'CHOREOGRAPHED';
      npc.stateLockTimer = 3.0;
      npc.role = 'water_drinker';
      npc.activePoi = { id: 'choreo_drink', kind: 'drink', x: slot.x, y: slot.y, facing: slot.facing, roleTag: 'water_drinker' };
      this.setSpriteKey(npc, 'char_drink', 36);
      npc.path = this.navGrid.findPath(npc.x, npc.y, slot.x, slot.y);
      npc.pathIndex = 0;
    }
  }

  triggerSingleSpearHit(
    onDeathIncrement: (n: number, x: number, y: number) => void,
    onThrowSpear: (x0: number, y0: number, x1: number, y1: number, onHit: () => void) => void
  ): void {
    const thrower = this.getNpcById('spear_1') ?? this.npcs.find((n) => n.spawned);
    const victim = this.npcs.find((n) => n.spawned && n.id !== thrower?.id && n.id !== 'shiver_1' && n.state !== 'COLLAPSED');
    if (!thrower || !victim) return;
    this.showBubble(thrower, '💢', 2.4);
    onThrowSpear(thrower.x, thrower.y - 18, victim.x, victim.y - 16, () => {
      if (victim.state === 'COLLAPSED') return;
      this.collapseNpc(victim);
      onDeathIncrement(1, victim.x, victim.y);
    });
  }

  triggerClumsyBurnWarning(): void {
    const curious = this.getNpcById('log_curious') ?? this.npcs.find((n) => n.spawned);
    if (!curious) return;
    curious.state = 'PANIC';
    this.showBubble(curious, '😱', 3.0);
    const pt = this.navGrid.getRandomWalkablePoint();
    curious.path = this.navGrid.findPath(curious.x, curious.y, pt.x, pt.y);
    curious.pathIndex = 0;
  }

  triggerDroughtCollapse(onDeathIncrement: (n: number, x: number, y: number) => void): void {
    const victims = this.npcs.filter((n) => n.spawned && !n.isChild).slice(0, 6);
    victims.forEach((npc, idx) => {
      this.showBubble(npc, '💧', 3.6);
      this.scene.time.delayedCall(650 + idx * 420, () => {
        if (npc.state === 'COLLAPSED') return;
        this.collapseNpc(npc);
        onDeathIncrement(1, npc.x, npc.y);
      });
    });
  }

  triggerChaosCollapse(
    onDeathIncrement: (n: number, x: number, y: number) => void,
    onThrowSpear: (x0: number, y0: number, x1: number, y1: number, onHit: () => void) => void
  ): void {
    const bubbles = ['😱', '💢', '!'];
    for (const npc of this.npcs) {
      if (!npc.spawned || npc.state === 'COLLAPSED') continue;
      npc.state = 'PANIC';
      this.setSpriteKey(npc, 'char_spear', 43);
      const pt = this.navGrid.getRandomWalkablePoint();
      npc.path = this.navGrid.findPath(npc.x, npc.y, pt.x, pt.y);
      npc.pathIndex = 0;
      this.showBubble(npc, bubbles[Math.floor(Math.random() * bubbles.length)], 3.8);
    }

    const active = this.npcs.filter((n) => n.spawned && n.state !== 'COLLAPSED');
    active.slice(1, 5).forEach((victim, idx) => {
      this.scene.time.delayedCall(450 + idx * 600, () => {
        if (victim.state === 'COLLAPSED') return;
        const thrower = active[0] ?? victim;
        onThrowSpear(thrower.x, thrower.y - 16, victim.x, victim.y - 14, () => {
          if (victim.state === 'COLLAPSED') return;
          this.collapseNpc(victim);
          onDeathIncrement(1, victim.x, victim.y);
        });
      });
    });
  }

  triggerPyrophobiaPanic(
    onDeathIncrement: (n: number, x: number, y: number) => void,
    onThrowWater: (x0: number, y0: number, x1: number, y1: number) => void
  ): void {
    const victim = this.getNpcById('log_curious');
    if (victim && victim.spawned && victim.state !== 'COLLAPSED') {
      this.scene.time.delayedCall(550, () => {
        if (victim.state === 'COLLAPSED') return;
        this.collapseNpc(victim);
        onDeathIncrement(1, victim.x, victim.y);
      });
    }
    const helpers = this.npcs
      .filter((n) => n.spawned && n.id !== 'log_curious' && n.id !== 'shiver_1')
      .slice(0, 5);
    helpers.forEach((npc, i) => {
      npc.state = 'PANIC';
      this.showBubble(npc, i % 2 === 0 ? '😱' : '💦', 3.4);
      const dest = this.navGrid.findNearestWalkable(126 + (i - 2) * 26, 396);
      npc.path = this.navGrid.findPath(npc.x, npc.y, dest.x, dest.y);
      npc.pathIndex = 0;
      this.scene.time.delayedCall(900 + i * 320, () => {
        onThrowWater(188 + (i - 2) * 18, 434, 112, 358);
      });
    });
  }

  triggerWarmthCelebration(campfirePos: { x: number; y: number }): void {
    const active = this.npcs.filter((n) => n.spawned && n.state !== 'COLLAPSED');
    active.forEach((npc, idx) => {
      const a = (idx / Math.max(1, active.length)) * Math.PI * 2;
      npc.state = 'CELEBRATE';
      if (npc.id === 'shiver_1') this.setSpriteKey(npc, 'char_idle', 41);
      const dest = this.navGrid.findNearestWalkable(
        campfirePos.x + Math.cos(a) * 56,
        campfirePos.y + Math.sin(a) * 32
      );
      npc.path = this.navGrid.findPath(npc.x, npc.y, dest.x, dest.y);
      npc.pathIndex = 0;
      this.showBubble(npc, idx % 2 === 0 ? '🔥' : '❤️', 3.4);
    });
  }

  triggerFeastCelebration(fishBankPos: { x: number; y: number }): void {
    const active = this.npcs.filter((n) => n.spawned && n.state !== 'COLLAPSED');
    active.forEach((npc, idx) => {
      const a = (idx / Math.max(1, active.length)) * Math.PI * 2;
      npc.state = 'CELEBRATE';
      const dest = this.navGrid.findNearestWalkable(
        Phaser.Math.Clamp(fishBankPos.x + Math.cos(a) * 48, 42, 348),
        Phaser.Math.Clamp(fishBankPos.y + Math.sin(a) * 32, 380, 680)
      );
      npc.path = this.navGrid.findPath(npc.x, npc.y, dest.x, dest.y);
      npc.pathIndex = 0;
      this.showBubble(npc, idx % 2 === 0 ? '🍖' : '❤️', 3.4);
    });
  }

  collapseNpc(npc: CavemanNPC): void {
    if (npc.state === 'COLLAPSED') return;
    npc.state = 'COLLAPSED';
    npc.path = [];
    this.scene.tweens.add({
      targets: npc.sprite,
      angle: npc.facing > 0 ? 85 : -85,
      y: 6,
      alpha: 0.72,
      duration: 280,
      ease: 'Quad.easeIn',
    });
  }

  reset(): void {
    this.branchBias = {};
    this.childSpawned = false;
    // Remove dynamically spawned tribe child on reset
    for (let i = this.npcs.length - 1; i >= 0; i -= 1) {
      if (this.npcs[i].isChild) {
        this.npcs[i].container.destroy();
        this.npcs.splice(i, 1);
      }
    }

    for (let i = 0; i < this.npcs.length; i += 1) {
      const npc = this.npcs[i];
      const def = this.episode.npcs[i];
      const portal = EDGE_PORTALS[i % EDGE_PORTALS.length];
      const startPos = def.spawnInitial
        ? this.navGrid.findNearestWalkable(def.x, def.y)
        : { x: portal.offscreen.x, y: portal.offscreen.y };

      npc.x = startPos.x;
      npc.y = startPos.y;
      npc.role = def.role;
      npc.spawned = def.spawnInitial;
      npc.isInLoveChat = false;
      npc.cyclesDone = 0;
      npc.state = def.spawnInitial ? 'AMBIENT_ACTION' : 'ENTERING';
      npc.activePoi = def.spawnInitial ? WORLD_POIS.find((p) => p.id === 'drink_ne') ?? null : null;
      npc.stateTimer = def.spawnInitial ? 5.5 : 0;
      npc.stateLockTimer = 2.6;
      npc.chatCooldown = 3 + Math.random() * 4;
      npc.path = [];
      npc.pathIndex = 0;
      npc.reactTimer = 0;
      npc.reactBubble.setVisible(false);
      npc.facing = def.facing === 'left' ? -1 : 1;

      this.scene.tweens.killTweensOf([npc.container, npc.sprite, npc.reactBubble]);
      this.setSpriteKey(npc, npc.baseTexture, npc.baseHeight);
      npc.sprite.setPosition(0, 2).setAngle(0).setAlpha(1).setFlipX(npc.facing < 0);
      npc.container.setPosition(npc.x, npc.y).setDepth(Math.round(npc.y)).setAlpha(1).setVisible(def.spawnInitial);
    }
  }

  private tryTriggerSpontaneousChats(): void {
    for (let i = 0; i < this.npcs.length; i += 1) {
      const a = this.npcs[i];
      if (!a.spawned || a.isChild || a.chatCooldown > 0 || a.stateLockTimer > 0) continue;
      if (a.state !== 'WANDER' && a.state !== 'IDLE') continue;

      for (let j = i + 1; j < this.npcs.length; j += 1) {
        const b = this.npcs[j];
        if (!b.spawned || b.isChild || b.chatCooldown > 0 || b.stateLockTimer > 0) continue;
        if (b.state !== 'WANDER' && b.state !== 'IDLE') continue;

        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < 38 && Math.random() < 0.05) {
          const isLove = Math.random() < 0.28; // Rare romantic heart chat -> Love side event!
          const dur = isLove ? 4.0 : 2.6 + Math.random() * 0.9;
          a.state = 'CHAT';
          b.state = 'CHAT';
          a.isInLoveChat = isLove;
          b.isInLoveChat = isLove;
          a.stateTimer = dur;
          b.stateTimer = dur;
          a.stateLockTimer = 2.5;
          b.stateLockTimer = 2.5;
          a.path = [];
          b.path = [];
          a.chatCooldown = 10 + Math.random() * 5;
          b.chatCooldown = 10 + Math.random() * 5;
          a.facing = b.x >= a.x ? 1 : -1;
          b.facing = a.x >= b.x ? 1 : -1;

          const sym = isLove ? '💕' : CHAT_SYMBOLS[Math.floor(Math.random() * CHAT_SYMBOLS.length)];
          this.showBubble(a, sym, dur);
          this.showBubble(b, sym, dur);
          break;
        }
      }
    }
  }

  /**
   * Gentle personal-space separation force so NPCs NEVER stack on top of each other.
   */
  private applySeparation(dt: number): void {
    const minDist = 26;
    for (let i = 0; i < this.npcs.length; i += 1) {
      const a = this.npcs[i];
      if (!a.spawned || a.state === 'COLLAPSED' || a.state === 'ENTERING' || a.state === 'EXITING') continue;

      for (let j = i + 1; j < this.npcs.length; j += 1) {
        const b = this.npcs[j];
        if (!b.spawned || b.state === 'COLLAPSED' || b.state === 'ENTERING' || b.state === 'EXITING') continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.1 && dist < minDist) {
          const push = ((minDist - dist) / minDist) * 28 * dt;
          const nx = (dx / dist) * push;
          const ny = (dy / dist) * push;

          if (this.navGrid.isWalkableWorld(a.x - nx, a.y - ny)) {
            a.x -= nx;
            a.y -= ny;
          }
          if (this.navGrid.isWalkableWorld(b.x + nx, b.y + ny)) {
            b.x += nx;
            b.y += ny;
          }
        }
      }
    }
  }

  private followPath(npc: CavemanNPC, speed: number, dt: number): boolean {
    if (npc.pathIndex >= npc.path.length) return false;
    const target = npc.path[npc.pathIndex];
    const dx = target.x - npc.x;
    const dy = target.y - npc.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 4) {
      npc.x = target.x;
      npc.y = target.y;
      npc.pathIndex += 1;
      return npc.pathIndex < npc.path.length;
    }

    const step = Math.min(dist, speed * dt);
    npc.x += (dx / dist) * step;
    npc.y += (dy / dist) * step;
    if (Math.abs(dx) > 1.2) npc.facing = dx > 0 ? 1 : -1;
    return true;
  }

  update(dtSeconds: number): void {
    this.tryTriggerSpontaneousChats();
    this.applySeparation(dtSeconds);

    for (const npc of this.npcs) {
      if (!npc.spawned) continue;

      if (npc.stateLockTimer > 0) npc.stateLockTimer = Math.max(0, npc.stateLockTimer - dtSeconds);
      if (npc.chatCooldown > 0) npc.chatCooldown = Math.max(0, npc.chatCooldown - dtSeconds);
      if (npc.reactTimer > 0) {
        npc.reactTimer = Math.max(0, npc.reactTimer - dtSeconds);
        if (npc.reactTimer === 0) npc.reactBubble.setVisible(false);
      }

      const rate =
        npc.state === 'AMBIENT_ACTION' && npc.activePoi?.kind === 'shiver'
          ? 20
          : npc.state === 'PANIC' || npc.state === 'CELEBRATE'
            ? 11
            : 6.4;
      npc.animPhase += dtSeconds * rate;

      if (npc.state === 'COLLAPSED') continue;

      let isMoving = false;

      if (npc.state === 'ENTERING') {
        isMoving = this.followPath(npc, npc.walkSpeed * 1.15, dtSeconds);
        if (!isMoving) {
          if (npc.isChild) this.startWanderToPoi(npc);
          else this.enterAmbientAtPoi(npc);
        }
      } else if (npc.state === 'EXITING') {
        isMoving = this.followPath(npc, npc.walkSpeed * 1.1, dtSeconds);
        if (!isMoving) {
          const nextIdx = (npc.exitPortalIndex + 1 + Math.floor(Math.random() * (EDGE_PORTALS.length - 1))) % EDGE_PORTALS.length;
          const nextPortal = EDGE_PORTALS[nextIdx];
          npc.x = nextPortal.offscreen.x;
          npc.y = nextPortal.offscreen.y;
          npc.cyclesDone = 0;
          npc.state = 'ENTERING';
          npc.stateLockTimer = 2.6;
          const destPoi = this.pickPoiForNpc(npc);
          npc.activePoi = destPoi;
          npc.path = [nextPortal.entry, ...this.navGrid.findPath(nextPortal.entry.x, nextPortal.entry.y, destPoi.x, destPoi.y)];
          npc.pathIndex = 0;
        }
      } else if (npc.state === 'WALL_REACT') {
        npc.stateTimer -= dtSeconds;
        if (npc.stateTimer <= 0) this.startWanderToPoi(npc);
      } else if (npc.state === 'PANIC') {
        isMoving = this.followPath(npc, 68, dtSeconds);
        if (!isMoving) {
          const pt = this.navGrid.getRandomWalkablePoint();
          npc.path = this.navGrid.findPath(npc.x, npc.y, pt.x, pt.y);
          npc.pathIndex = 0;
        }
      } else if (npc.state === 'CHOREOGRAPHED' || npc.state === 'CELEBRATE') {
        isMoving = this.followPath(npc, 56, dtSeconds);
      } else if (npc.state === 'WANDER') {
        isMoving = this.followPath(npc, npc.walkSpeed, dtSeconds);
        if (!isMoving) {
          if (npc.isChild) this.startWanderToPoi(npc);
          else this.enterAmbientAtPoi(npc);
        }
      } else if (npc.state === 'IDLE') {
        npc.stateTimer -= dtSeconds;
        if (npc.stateTimer <= 0 && npc.stateLockTimer <= 0) this.startWanderToPoi(npc);
      } else if (npc.state === 'AMBIENT_ACTION') {
        npc.stateTimer -= dtSeconds;
        if (npc.stateTimer <= 0 && npc.stateLockTimer <= 0) {
          if (Math.random() < 0.4) {
            npc.state = 'IDLE';
            npc.stateTimer = 1.6 + Math.random() * 1.4;
            npc.stateLockTimer = 2.5;
          } else {
            this.startWanderToPoi(npc);
          }
        }
      } else if (npc.state === 'CHAT') {
        npc.stateTimer -= dtSeconds;
        if (npc.stateTimer <= 0 && npc.stateLockTimer <= 0) this.startWanderToPoi(npc);
      }

      npc.container.setPosition(npc.x, npc.y);
      npc.container.setDepth(Math.round(npc.y));
      npc.sprite.setFlipX(npc.facing < 0);

      const baseScale = npc.baseHeight / Math.max(1, npc.sprite.height);

      if (npc.state === 'AMBIENT_ACTION' && npc.activePoi?.kind === 'shiver') {
        npc.sprite.setScale(baseScale, baseScale);
        npc.sprite.setPosition(Math.sin(npc.animPhase) * 1.35, 2);
        npc.sprite.setAngle(Math.sin(npc.animPhase * 0.7) * 1.6);
      } else if (npc.state === 'CELEBRATE' && !isMoving) {
        const hop = Math.abs(Math.sin(npc.animPhase));
        npc.sprite.setScale(baseScale * (1 - hop * 0.05), baseScale * (1 + hop * 0.06));
        npc.sprite.setPosition(0, 2 - hop * 5.8);
        npc.sprite.setAngle(Math.sin(npc.animPhase) * 5);
      } else if (isMoving) {
        const stride = Math.sin(npc.animPhase);
        const hop = Math.abs(stride);
        if (npc.state !== 'CHOREOGRAPHED') {
          this.setSpriteKey(npc, hop > 0.25 ? npc.walkTexture : npc.baseTexture, npc.baseHeight);
        }
        const curScale = npc.baseHeight / Math.max(1, npc.sprite.height);
        npc.sprite.setPosition(0, 2 - hop * (npc.state === 'PANIC' ? 4.4 : 3.0));
        npc.sprite.setAngle(stride * (npc.state === 'PANIC' ? 6.5 : 3.2));
        npc.sprite.setScale(curScale * (1 - hop * 0.04), curScale * (1 + hop * 0.05));
      } else {
        const curScale = npc.baseHeight / Math.max(1, npc.sprite.height);
        const breathe = Math.sin(npc.animPhase * 0.45);
        npc.sprite.setScale(curScale, curScale * (1 + breathe * 0.018));
        npc.sprite.setPosition(0, 2 - Math.max(0, breathe) * 1.0);
        npc.sprite.setAngle(npc.state === 'CHAT' ? breathe * 2.5 : 0);
      }
    }
  }

  getNpcsInRect(rect: Phaser.Geom.Rectangle): CavemanNPC[] {
    return this.npcs.filter((npc) => {
      if (!npc.spawned || npc.state === 'COLLAPSED') return false;
      const bodyCenterY = npc.y - npc.baseHeight * 0.48;
      return rect.contains(npc.x, bodyCenterY);
    });
  }
}
