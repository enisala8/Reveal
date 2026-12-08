import Phaser from 'phaser';
import type { BranchId, EpisodeConfig } from '../simulation/WorldStateMachine';
import { THEME } from '../ui/theme';
import { CavemanRig, type CavemanAppearance, type RigPose } from './CavemanRig';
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

export type PoiKind = 'drink' | 'pick_fruit' | 'shiver' | 'rest' | 'inspect' | 'spear' | 'fish' | 'observe';

interface WorldPOI {
  id: string;
  kind: PoiKind;
  x: number;
  y: number;
  facing: number;
  roleTag: string;
}

// Distributed Points of Interest across ALL 4 quadrants of the map (never clumping at pond!)
const WORLD_POIS: WorldPOI[] = [
  // Berry-picking trees (upper-left, bottom-left, bottom-right)
  { id: 'tree_ul', kind: 'pick_fruit', x: 76, y: 288, facing: -1, roleTag: 'wandering_villager' },
  { id: 'tree_bl', kind: 'pick_fruit', x: 58, y: 608, facing: -1, roleTag: 'wandering_villager' },
  { id: 'tree_br', kind: 'pick_fruit', x: 334, y: 616, facing: 1, roleTag: 'wandering_villager' },
  // Pond shoreline drinking spots
  { id: 'drink_ne', kind: 'drink', x: 242, y: 400, facing: -1, roleTag: 'water_drinker' },
  { id: 'drink_e', kind: 'drink', x: 306, y: 486, facing: -1, roleTag: 'water_drinker' },
  { id: 'drink_s', kind: 'drink', x: 204, y: 544, facing: -1, roleTag: 'water_drinker' },
  // Wet boulder shivering spot
  { id: 'wet_rock', kind: 'shiver', x: 124, y: 546, facing: 1, roleTag: 'shivering_wet' },
  // Fallen log & ground inspection
  { id: 'log_inspect', kind: 'inspect', x: 168, y: 326, facing: -1, roleTag: 'log_observer' },
  { id: 'meadow_inspect', kind: 'inspect', x: 176, y: 646, facing: 1, roleTag: 'wandering_villager' },
  // Resting by right boulder
  { id: 'rest_east', kind: 'rest', x: 326, y: 382, facing: -1, roleTag: 'wandering_villager' },
  // Spear hunting zones
  { id: 'spear_north', kind: 'spear', x: 118, y: 278, facing: 1, roleTag: 'spear_hunter' },
  { id: 'spear_west', kind: 'spear', x: 64, y: 542, facing: 1, roleTag: 'spear_hunter' },
  // Pond stone-throwing / fishing bank
  { id: 'fish_east', kind: 'fish', x: 324, y: 526, facing: -1, roleTag: 'fish_thrower' },
  // Cave painting admiring spot
  { id: 'cave_view', kind: 'observe', x: 244, y: 308, facing: 1, roleTag: 'cave_observer' },
];

// 8 generously spaced walkable shoreline slots for Branch 5 (Water / Drought)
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

const CHAT_SYMBOLS = ['•••', '?', '~', '!'];

const APPEARANCE_PRESETS: Record<string, CavemanAppearance> = {
  char_drink: { skin: 0xedb68a, tunic: 0xc97b38, spots: false, hair: 0x54341e, beard: true, longHair: false, prop: 'cup' },
  char_shiver: { skin: 0xe4c7b7, tunic: 0x8f6b47, spots: false, hair: 0x2a2a2e, beard: false, longHair: false, prop: 'none' },
  char_spear: { skin: 0xe3a87b, tunic: 0xe1a243, spots: true, hair: 0x4e2f1b, beard: true, longHair: false, prop: 'spear' },
  char_woman: { skin: 0xf0bc92, tunic: 0xc25840, spots: false, hair: 0x62391f, beard: false, longHair: true, prop: 'none' },
  char_walk: { skin: 0xe8af82, tunic: 0x4b8d96, spots: false, hair: 0x4f301c, beard: true, longHair: false, prop: 'stick' },
  char_idle: { skin: 0xedb68a, tunic: 0xe3a648, spots: true, hair: 0x5b3720, beard: true, longHair: false, prop: 'none' },
};

export interface CavemanNPC {
  id: string;
  name: string;
  role: string;
  defaultRole: string;
  x: number;
  y: number;
  state: NpcState;
  activePoi: WorldPOI | null;
  baseHeight: number;
  walkSpeed: number;
  facing: number;
  spawnInitial: boolean;
  spawned: boolean;
  cyclesDone: number;
  stateTimer: number;
  stateLockTimer: number; // Minimum 2.5s lock preventing split-second flicker!
  chatCooldown: number;
  glanceTimer: number;
  path: GridPoint[];
  pathIndex: number;
  exitPortalIndex: number;
  animPhase: number;
  reactTimer: number;
  rig: CavemanRig;
  container: Phaser.GameObjects.Container;
  reactBubble: Phaser.GameObjects.Container;
  reactText: Phaser.GameObjects.Text;
}

/**
 * Living World NPC Simulation:
 * - Strict NavGrid + A* pathfinding (never walks over pond, rocks, log, trees, or cave cliff)
 * - Smooth forest-edge entry & exit circulation (zero teleporting pop-ins!)
 * - Articulated 2D limb rig (real swinging arms/legs, drinking bend, fruit reach, chat gestures)
 * - Minimum 2.5s state lock (zero flicker!)
 * - Map-wide POIs + spontaneous 2-3s chats + cave-wall broadcast reactions
 */
export class AgentAI {
  private scene: Phaser.Scene;
  private episode: EpisodeConfig;
  public readonly navGrid: NavGrid;
  public npcs: CavemanNPC[] = [];
  private branchBias: Partial<Record<BranchId, number>> = {};

  constructor(scene: Phaser.Scene, episode: EpisodeConfig) {
    this.scene = scene;
    this.episode = episode;
    this.navGrid = new NavGrid();
    this.createRoster();
  }

  private createRoster(): void {
    for (let idx = 0; idx < this.episode.npcs.length; idx += 1) {
      const def = this.episode.npcs[idx];
      const appearance = APPEARANCE_PRESETS[def.sprite] ?? APPEARANCE_PRESETS.char_idle;
      const rig = new CavemanRig(this.scene, appearance);

      const container = rig.root;
      const baseHeight = 38;

      // Minimalist Archive overhead symbol bubble
      const reactBubble = this.scene.add.container(0, -44);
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
      container.add(reactBubble);

      // Initial villager starts on a valid walkable shoreline spot; others start off-screen at forest portals!
      const portal = EDGE_PORTALS[idx % EDGE_PORTALS.length];
      const startPos = def.spawnInitial
        ? this.navGrid.findNearestWalkable(def.x, def.y)
        : { x: portal.offscreen.x, y: portal.offscreen.y };

      container.setPosition(startPos.x, startPos.y);
      container.setDepth(Math.round(startPos.y));
      container.setVisible(def.spawnInitial);

      const defaultFacing = def.facing === 'left' ? -1 : 1;
      rig.setFacing(defaultFacing);

      const initialPoi = def.spawnInitial ? WORLD_POIS.find((p) => p.id === 'drink_ne') ?? null : null;

      this.npcs.push({
        id: def.id,
        name: def.name,
        role: def.role,
        defaultRole: def.role,
        x: startPos.x,
        y: startPos.y,
        state: def.spawnInitial ? 'AMBIENT_ACTION' : 'ENTERING',
        activePoi: initialPoi,
        baseHeight,
        walkSpeed: 22 + Math.random() * 12,
        facing: defaultFacing,
        spawnInitial: def.spawnInitial,
        spawned: def.spawnInitial,
        cyclesDone: 0,
        stateTimer: def.spawnInitial ? 5.2 : 0,
        stateLockTimer: 2.8,
        chatCooldown: 3 + Math.random() * 4,
        glanceTimer: 1.2 + Math.random() * 1.4,
        path: [],
        pathIndex: 0,
        exitPortalIndex: idx % EDGE_PORTALS.length,
        animPhase: Math.random() * Math.PI * 2,
        reactTimer: 0,
        rig,
        container,
        reactBubble,
        reactText,
      });
    }
  }

  /**
   * Walks the remaining villagers smoothly into the clearing from off-screen forest portals
   * (ZERO teleporting pop-in!).
   */
  spawnTribe(): void {
    let delay = 0;
    for (let i = 0; i < this.npcs.length; i += 1) {
      const npc = this.npcs[i];
      if (npc.spawned) continue;

      this.scene.time.delayedCall(delay, () => {
        if (npc.spawned) return;
        const portal = EDGE_PORTALS[i % EDGE_PORTALS.length];
        npc.spawned = true;
        npc.x = portal.offscreen.x;
        npc.y = portal.offscreen.y;
        npc.container.setPosition(npc.x, npc.y).setVisible(true).setAlpha(1);
        npc.state = 'ENTERING';
        npc.stateLockTimer = 2.6;

        // Pick a natural initial POI matching the villager's specialty
        const destPoi = this.pickPoiForNpc(npc);
        npc.activePoi = destPoi;
        const pathToPoi = this.navGrid.findPath(portal.entry.x, portal.entry.y, destPoi.x, destPoi.y);
        npc.path = [portal.entry, ...pathToPoi];
        npc.pathIndex = 0;
      });
      delay += 220;
    }
  }

  boostBranchBias(branchId: BranchId): void {
    this.branchBias[branchId] = Math.min(3, (this.branchBias[branchId] ?? 0) + 1);
  }

  getNpcById(id: string): CavemanNPC | undefined {
    return this.npcs.find((n) => n.id === id);
  }

  /**
   * Cave wall broadcast reaction: NPCs pause 1.0-1.5s, turn toward the cave wall,
   * and display `!` or `?` bubbles (respects choreographed/collapsed states).
   */
  triggerWallReaction(): void {
    const wallX = this.episode.world.caveWall.centerX;
    for (const npc of this.npcs) {
      if (!npc.spawned || npc.state === 'COLLAPSED' || npc.state === 'CELEBRATE') continue;
      if (npc.state !== 'CHOREOGRAPHED' && npc.state !== 'ENTERING' && npc.state !== 'EXITING') {
        npc.state = 'WALL_REACT';
        npc.stateTimer = 1.1 + Math.random() * 0.45;
        npc.stateLockTimer = 1.1;
      }
      npc.facing = wallX >= npc.x ? 1 : -1;
      npc.rig.setFacing(npc.facing);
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

  private pickPoiForNpc(npc: CavemanNPC): WorldPOI {
    // Specialty affinity on first arrival so all 5 branches are discoverable early
    if (npc.cyclesDone === 0) {
      if (npc.id === 'shiver_1') return WORLD_POIS.find((p) => p.id === 'wet_rock')!;
      if (npc.id === 'spear_1') return WORLD_POIS.find((p) => p.id === 'spear_north')!;
      if (npc.id === 'spear_2') return WORLD_POIS.find((p) => p.id === 'spear_west')!;
      if (npc.id === 'fisher_1') return WORLD_POIS.find((p) => p.id === 'fish_east')!;
      if (npc.id === 'log_curious') return WORLD_POIS.find((p) => p.id === 'log_inspect')!;
      if (npc.id === 'cave_elder') return WORLD_POIS.find((p) => p.id === 'cave_view')!;
    }

    // Weighted selection across ALL map-wide POIs + branch bias
    const weighted: WorldPOI[] = [];
    for (const poi of WORLD_POIS) {
      let w = 2;
      if (poi.kind === 'pick_fruit' || poi.kind === 'rest' || poi.kind === 'inspect') w += 2;
      if (poi.kind === 'drink') w += (this.branchBias.water_drought ?? 0) * 3;
      if (poi.kind === 'inspect' && poi.id === 'log_inspect') w += (this.branchBias.lightning_fear ?? 0) * 3;
      if (poi.kind === 'spear') w += (this.branchBias.spear_chaos ?? 0) * 3;
      if (poi.kind === 'fish') w += (this.branchBias.fish_cooking ?? 0) * 3;
      if (poi.kind === 'shiver' && npc.id === 'shiver_1') w += 4;
      for (let k = 0; k < w; k += 1) weighted.push(poi);
    }

    return weighted[Math.floor(Math.random() * weighted.length)];
  }

  private startWanderToPoi(npc: CavemanNPC): void {
    // After 2-3 POI cycles, chance to walk off-screen via forest edge & circulate back!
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
    npc.stateTimer = 4.2 + Math.random() * 2.8; // 4.2-7.0s
    npc.stateLockTimer = 2.8; // Minimum lock prevents flicker!
    npc.cyclesDone += 1;

    if (npc.activePoi) {
      npc.role = npc.activePoi.roleTag;
      npc.facing = npc.activePoi.facing;
      npc.rig.setFacing(npc.facing);
      if (npc.activePoi.kind === 'drink') npc.rig.setProp('cup');
      else if (npc.activePoi.kind === 'pick_fruit') npc.rig.setProp('berry');
      else if (npc.activePoi.kind === 'spear') npc.rig.setProp('spear');
      else if (npc.activePoi.kind === 'inspect') npc.rig.setProp('stick');
      else npc.rig.setProp('none');
    }
  }

  setDrinkerCount(count: number): void {
    const candidates = this.npcs.filter(
      (n) => n.spawned && n.id !== 'shiver_1' && n.state !== 'COLLAPSED'
    );
    const limit = Math.min(count, POND_DRINK_SLOTS.length, candidates.length);
    for (let i = 0; i < limit; i += 1) {
      const npc = candidates[i];
      const slot = POND_DRINK_SLOTS[i];
      npc.state = 'CHOREOGRAPHED';
      npc.stateLockTimer = 3.0;
      npc.role = 'water_drinker';
      npc.activePoi = { id: 'choreo_drink', kind: 'drink', x: slot.x, y: slot.y, facing: slot.facing, roleTag: 'water_drinker' };
      npc.rig.setProp('cup');
      npc.path = this.navGrid.findPath(npc.x, npc.y, slot.x, slot.y);
      npc.pathIndex = 0;
    }
  }

  triggerDroughtCollapse(
    onDeathIncrement: (n: number, x: number, y: number) => void
  ): void {
    const victims = this.npcs.filter((n) => n.spawned).slice(0, 6);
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
    const panicBubbles = ['😱', '💢', '!'];
    // Put everyone into armed frantic PANIC running & chasing!
    for (const npc of this.npcs) {
      if (!npc.spawned || npc.state === 'COLLAPSED') continue;
      npc.state = 'PANIC';
      npc.rig.setProp('spear');
      const pt = this.navGrid.getRandomWalkablePoint();
      npc.path = this.navGrid.findPath(npc.x, npc.y, pt.x, pt.y);
      npc.pathIndex = 0;
      this.showBubble(
        npc,
        panicBubbles[Math.floor(Math.random() * panicBubbles.length)],
        3.8
      );
    }

    // Staggered dramatic spear throws hitting villagers across the 4-second sequence!
    const active = this.npcs.filter((n) => n.spawned);
    const victims = active.slice(1, 6);
    victims.forEach((victim, idx) => {
      this.scene.time.delayedCall(450 + idx * 580, () => {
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
    if (victim && victim.spawned) {
      victim.state = 'CHOREOGRAPHED';
      victim.path = this.navGrid.findPath(victim.x, victim.y, 152, 344);
      victim.pathIndex = 0;
      this.scene.time.delayedCall(550, () => {
        if (victim.state === 'COLLAPSED') return;
        this.collapseNpc(victim);
        onDeathIncrement(1, victim.x, victim.y);
      });
    }
    // Tribe panics and splashes water from the pond onto the burning log!
    const helpers = this.npcs
      .filter((n) => n.spawned && n.id !== 'log_curious' && n.id !== 'shiver_1')
      .slice(0, 5);
    helpers.forEach((npc, i) => {
      npc.state = 'PANIC';
      npc.rig.setProp('cup');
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
    const active = this.npcs.filter((n) => n.spawned);
    active.forEach((npc, idx) => {
      const a = (idx / Math.max(1, active.length)) * Math.PI * 2;
      npc.state = 'CELEBRATE';
      npc.rig.setProp('none');
      const dest = this.navGrid.findNearestWalkable(
        campfirePos.x + Math.cos(a) * 56,
        campfirePos.y + Math.sin(a) * 32
      );
      npc.path = this.navGrid.findPath(npc.x, npc.y, dest.x, dest.y);
      npc.pathIndex = 0;
      this.showBubble(npc, idx % 2 === 0 ? '🔥' : '❤️', 3.2);
    });
  }

  triggerFeastCelebration(fishBankPos: { x: number; y: number }): void {
    const active = this.npcs.filter((n) => n.spawned);
    active.forEach((npc, idx) => {
      const a = (idx / Math.max(1, active.length)) * Math.PI * 2;
      npc.state = 'CELEBRATE';
      npc.rig.setProp('none');
      const dest = this.navGrid.findNearestWalkable(
        Phaser.Math.Clamp(fishBankPos.x + Math.cos(a) * 46, 42, 348),
        Phaser.Math.Clamp(fishBankPos.y + Math.sin(a) * 32, 380, 680)
      );
      npc.path = this.navGrid.findPath(npc.x, npc.y, dest.x, dest.y);
      npc.pathIndex = 0;
      this.showBubble(npc, idx % 2 === 0 ? '🍖' : '❤️', 3.2);
    });
  }

  collapseNpc(npc: CavemanNPC): void {
    if (npc.state === 'COLLAPSED') return;
    npc.state = 'COLLAPSED';
    npc.path = [];
  }

  reset(): void {
    this.branchBias = {};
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
      npc.cyclesDone = 0;
      npc.state = def.spawnInitial ? 'AMBIENT_ACTION' : 'ENTERING';
      npc.activePoi = def.spawnInitial ? WORLD_POIS.find((p) => p.id === 'drink_ne') ?? null : null;
      npc.stateTimer = def.spawnInitial ? 5.2 : 0;
      npc.stateLockTimer = 2.8;
      npc.chatCooldown = 3 + Math.random() * 4;
      npc.path = [];
      npc.pathIndex = 0;
      npc.reactTimer = 0;
      npc.reactBubble.setVisible(false);
      npc.facing = def.facing === 'left' ? -1 : 1;
      npc.rig.setFacing(npc.facing);
      npc.rig.setProp(def.spawnInitial ? 'cup' : 'none');

      this.scene.tweens.killTweensOf([npc.container, npc.reactBubble]);
      npc.container.setPosition(npc.x, npc.y).setDepth(Math.round(npc.y)).setAlpha(1).setVisible(def.spawnInitial);
    }
  }

  private tryTriggerSpontaneousChats(): void {
    for (let i = 0; i < this.npcs.length; i += 1) {
      const a = this.npcs[i];
      if (!a.spawned || a.chatCooldown > 0 || a.stateLockTimer > 0) continue;
      if (a.state !== 'WANDER' && a.state !== 'IDLE') continue;

      for (let j = i + 1; j < this.npcs.length; j += 1) {
        const b = this.npcs[j];
        if (!b.spawned || b.chatCooldown > 0 || b.stateLockTimer > 0) continue;
        if (b.state !== 'WANDER' && b.state !== 'IDLE') continue;

        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < 36 && Math.random() < 0.05) {
          const dur = 2.5 + Math.random() * 1.0;
          a.state = 'CHAT';
          b.state = 'CHAT';
          a.stateTimer = dur;
          b.stateTimer = dur;
          a.stateLockTimer = 2.5;
          b.stateLockTimer = 2.5;
          a.path = [];
          b.path = [];
          a.chatCooldown = 10 + Math.random() * 6;
          b.chatCooldown = 10 + Math.random() * 6;
          a.facing = b.x >= a.x ? 1 : -1;
          b.facing = a.x >= b.x ? 1 : -1;
          a.rig.setFacing(a.facing);
          b.rig.setFacing(b.facing);

          this.showBubble(a, CHAT_SYMBOLS[Math.floor(Math.random() * CHAT_SYMBOLS.length)], dur);
          this.showBubble(b, CHAT_SYMBOLS[Math.floor(Math.random() * CHAT_SYMBOLS.length)], dur);
          break;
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
    if (Math.abs(dx) > 1.2) {
      npc.facing = dx > 0 ? 1 : -1;
      npc.rig.setFacing(npc.facing);
    }
    return true;
  }

  update(dtSeconds: number): void {
    this.tryTriggerSpontaneousChats();

    for (const npc of this.npcs) {
      if (!npc.spawned) continue;

      if (npc.stateLockTimer > 0) npc.stateLockTimer = Math.max(0, npc.stateLockTimer - dtSeconds);
      if (npc.chatCooldown > 0) npc.chatCooldown = Math.max(0, npc.chatCooldown - dtSeconds);
      if (npc.reactTimer > 0) {
        npc.reactTimer = Math.max(0, npc.reactTimer - dtSeconds);
        if (npc.reactTimer === 0) npc.reactBubble.setVisible(false);
      }

      npc.animPhase += dtSeconds * 6.8;

      if (npc.state === 'COLLAPSED') {
        npc.rig.updatePose('collapsed', npc.animPhase, dtSeconds);
        continue;
      }

      let pose: RigPose = 'idle';

      if (npc.state === 'ENTERING') {
        const moving = this.followPath(npc, npc.walkSpeed * 1.15, dtSeconds);
        pose = moving ? 'walk' : 'idle';
        if (!moving) {
          this.enterAmbientAtPoi(npc);
        }
      } else if (npc.state === 'EXITING') {
        const moving = this.followPath(npc, npc.walkSpeed * 1.1, dtSeconds);
        pose = moving ? 'walk' : 'idle';
        if (!moving) {
          // Re-enter smoothly from a DIFFERENT off-screen forest portal!
          const nextIdx = (npc.exitPortalIndex + 1 + Math.floor(Math.random() * (EDGE_PORTALS.length - 1))) % EDGE_PORTALS.length;
          const nextPortal = EDGE_PORTALS[nextIdx];
          npc.x = nextPortal.offscreen.x;
          npc.y = nextPortal.offscreen.y;
          npc.cyclesDone = 0;
          npc.state = 'ENTERING';
          npc.stateLockTimer = 2.6;
          const destPoi = this.pickPoiForNpc(npc);
          npc.activePoi = destPoi;
          const toPoi = this.navGrid.findPath(nextPortal.entry.x, nextPortal.entry.y, destPoi.x, destPoi.y);
          npc.path = [nextPortal.entry, ...toPoi];
          npc.pathIndex = 0;
        }
      } else if (npc.state === 'WALL_REACT') {
        pose = 'idle';
        npc.stateTimer -= dtSeconds;
        if (npc.stateTimer <= 0) {
          this.startWanderToPoi(npc);
        }
      } else if (npc.state === 'PANIC') {
        const moving = this.followPath(npc, 68, dtSeconds);
        pose = 'panic';
        if (!moving) {
          const nextPt = this.navGrid.getRandomWalkablePoint();
          npc.path = this.navGrid.findPath(npc.x, npc.y, nextPt.x, nextPt.y);
          npc.pathIndex = 0;
        }
      } else if (npc.state === 'CHOREOGRAPHED') {
        const moving = this.followPath(npc, 58, dtSeconds);
        if (moving) {
          pose = 'walk';
        } else {
          pose = npc.activePoi?.kind === 'drink' ? 'drink' : 'idle';
          if (npc.activePoi) npc.rig.setFacing(npc.activePoi.facing);
        }
      } else if (npc.state === 'CELEBRATE') {
        const moving = this.followPath(npc, 54, dtSeconds);
        pose = moving ? 'walk' : 'celebrate';
      } else if (npc.state === 'WANDER') {
        const moving = this.followPath(npc, npc.walkSpeed, dtSeconds);
        pose = moving ? 'walk' : 'idle';
        if (!moving) {
          this.enterAmbientAtPoi(npc);
        }
      } else if (npc.state === 'IDLE') {
        pose = 'idle';
        npc.stateTimer -= dtSeconds;
        npc.glanceTimer -= dtSeconds;
        if (npc.glanceTimer <= 0) {
          npc.facing = -npc.facing;
          npc.rig.setFacing(npc.facing);
          npc.glanceTimer = 1.2 + Math.random() * 1.4;
        }
        if (npc.stateTimer <= 0 && npc.stateLockTimer <= 0) {
          this.startWanderToPoi(npc);
        }
      } else if (npc.state === 'AMBIENT_ACTION') {
        const kind = npc.activePoi?.kind ?? 'observe';
        if (kind === 'drink') pose = 'drink';
        else if (kind === 'pick_fruit') pose = 'pick_fruit';
        else if (kind === 'shiver') pose = 'shiver';
        else if (kind === 'rest') pose = 'rest';
        else if (kind === 'inspect') pose = 'inspect';
        else pose = 'idle';

        npc.stateTimer -= dtSeconds;
        if (npc.stateTimer <= 0 && npc.stateLockTimer <= 0) {
          // Transition to short IDLE (1.5-3s) or directly WANDER to next POI
          npc.rig.setProp(npc.defaultRole === 'spear_hunter' ? 'spear' : 'none');
          if (Math.random() < 0.45) {
            npc.state = 'IDLE';
            npc.stateTimer = 1.6 + Math.random() * 1.4;
            npc.stateLockTimer = 2.5;
          } else {
            this.startWanderToPoi(npc);
          }
        }
      } else if (npc.state === 'CHAT') {
        pose = 'chat';
        npc.stateTimer -= dtSeconds;
        if (npc.stateTimer <= 0 && npc.stateLockTimer <= 0) {
          this.startWanderToPoi(npc);
        }
      }

      npc.container.setPosition(npc.x, npc.y);
      npc.container.setDepth(Math.round(npc.y));
      npc.rig.updatePose(pose, npc.animPhase, dtSeconds);
    }
  }

  getNpcsInRect(rect: Phaser.Geom.Rectangle): CavemanNPC[] {
    return this.npcs.filter((npc) => {
      if (!npc.spawned || npc.state === 'COLLAPSED') return false;
      const bodyCenterY = npc.y - 18;
      return (
        npc.x >= rect.left - 8 &&
        npc.x <= rect.right + 8 &&
        bodyCenterY >= rect.top - 10 &&
        bodyCenterY <= rect.bottom + 10
      );
    });
  }
}
