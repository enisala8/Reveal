import Phaser from 'phaser';
import type { BranchId, EpisodeConfig } from '../simulation/WorldStateMachine';
import { THEME } from '../ui/theme';
import { CavemanRig, type CharacterDNA, type RigMood, type RigPose } from './CavemanRig';
import { EDGE_PORTALS, NavGrid, type GridPoint } from './NavGrid';

export type NpcState =
  | 'ENTERING'
  | 'WANDER'
  | 'IDLE'
  | 'AMBIENT_ACTION'
  | 'CHAT'
  | 'WALL_REACT'
  | 'EXITING'
  | 'PANIC'
  | 'CHOREOGRAPHED'
  | 'COLLAPSED'
  | 'CELEBRATE';

export type NpcActionType =
  | 'drinking'
  | 'shivering'
  | 'waving_spear'
  | 'picking_fruit'
  | 'berry_thief'
  | 'carrying_wood'
  | 'inspecting_log'
  | 'skipping_stone'
  | 'chatting'
  | 'in_love'
  | 'art_critic'
  | 'admiring_wall'
  | 'night_cold'
  | 'resting'
  | 'walking'
  | 'idle';

export function isActionInteresting(action: NpcActionType): boolean {
  return (
    action !== 'walking' &&
    action !== 'idle' &&
    action !== 'resting'
  );
}

export type MapZoneId =
  | 'upper_left_log'
  | 'upper_right_cave'
  | 'center_pond'
  | 'lower_left_trees'
  | 'lower_right_meadow'
  | 'bottom_path';

export type PoiKind = 'drink' | 'pick_fruit' | 'build_hut' | 'shiver' | 'rest' | 'inspect' | 'spear' | 'fish' | 'observe';

interface WorldPOI {
  id: string;
  zone: MapZoneId;
  kind: PoiKind;
  x: number;
  y: number;
  facing: number;
  roleTag: string;
  actionType: NpcActionType;
}

const ZONE_CAPS: Record<MapZoneId, number> = {
  upper_left_log: 2,
  upper_right_cave: 2,
  center_pond: 2, // STRICT MAX 2 around pond during normal gameplay!
  lower_left_trees: 2,
  lower_right_meadow: 2,
  bottom_path: 2,
};

// 14 POIs evenly distributed across all 6 balanced map zones
const WORLD_POIS: WorldPOI[] = [
  // Zone 1: Upper-Left (Log & Berry Tree)
  { id: 'tree_ul', zone: 'upper_left_log', kind: 'pick_fruit', x: 84, y: 286, facing: -1, roleTag: 'wandering_villager', actionType: 'picking_fruit' },
  { id: 'spear_north', zone: 'upper_left_log', kind: 'spear', x: 126, y: 276, facing: 1, roleTag: 'spear_hunter', actionType: 'waving_spear' },
  { id: 'log_inspect', zone: 'upper_left_log', kind: 'inspect', x: 162, y: 318, facing: -1, roleTag: 'log_observer', actionType: 'inspecting_log' },
  // Zone 2: Upper-Right (Cave Approach & Art Critics)
  { id: 'cave_view_1', zone: 'upper_right_cave', kind: 'observe', x: 244, y: 312, facing: 1, roleTag: 'cave_observer', actionType: 'art_critic' },
  { id: 'cave_view_2', zone: 'upper_right_cave', kind: 'observe', x: 298, y: 326, facing: 1, roleTag: 'cave_observer', actionType: 'admiring_wall' },
  // Zone 3: Center (Pond Shoreline — STRICT MAX 2 in normal flow!)
  { id: 'drink_ne', zone: 'center_pond', kind: 'drink', x: 244, y: 392, facing: -1, roleTag: 'water_drinker', actionType: 'drinking' },
  { id: 'wet_rock', zone: 'center_pond', kind: 'shiver', x: 112, y: 556, facing: 1, roleTag: 'shivering_wet', actionType: 'shivering' },
  { id: 'drink_s', zone: 'center_pond', kind: 'drink', x: 214, y: 552, facing: -1, roleTag: 'water_drinker', actionType: 'drinking' },
  // Zone 4: Lower-Left (Berry Trees & West Path)
  { id: 'tree_bl', zone: 'lower_left_trees', kind: 'pick_fruit', x: 64, y: 604, facing: -1, roleTag: 'wandering_villager', actionType: 'picking_fruit' },
  { id: 'spear_west', zone: 'lower_left_trees', kind: 'spear', x: 56, y: 536, facing: 1, roleTag: 'spear_hunter', actionType: 'waving_spear' },
  // Zone 5: Lower-Right (Meadow, East Boulder, Hut Site & Fish Bank)
  { id: 'rest_east', zone: 'lower_right_meadow', kind: 'rest', x: 322, y: 382, facing: -1, roleTag: 'wandering_villager', actionType: 'resting' },
  { id: 'fish_east', zone: 'lower_right_meadow', kind: 'fish', x: 332, y: 526, facing: -1, roleTag: 'fish_thrower', actionType: 'skipping_stone' },
  { id: 'hut_site_1', zone: 'lower_right_meadow', kind: 'build_hut', x: 266, y: 636, facing: 1, roleTag: 'hut_builder', actionType: 'carrying_wood' },
  { id: 'tree_br', zone: 'lower_right_meadow', kind: 'pick_fruit', x: 330, y: 614, facing: 1, roleTag: 'wandering_villager', actionType: 'picking_fruit' },
  // Zone 6: Bottom Path (Open Lower Clearing & Hut Site)
  { id: 'meadow_inspect', zone: 'bottom_path', kind: 'inspect', x: 174, y: 646, facing: 1, roleTag: 'wandering_villager', actionType: 'inspecting_log' },
  { id: 'hut_site_2', zone: 'bottom_path', kind: 'build_hut', x: 256, y: 664, facing: 1, roleTag: 'hut_builder', actionType: 'carrying_wood' },
  { id: 'bottom_stroll', zone: 'bottom_path', kind: 'rest', x: 214, y: 688, facing: -1, roleTag: 'wandering_villager', actionType: 'resting' },
];

// 8 walkable shoreline slots (ONLY used during Branch 5 Water/Drought escalation!)
const POND_DRINK_SLOTS: Array<{ x: number; y: number; facing: number }> = [
  { x: 244, y: 392, facing: -1 },
  { x: 174, y: 390, facing: 1 },
  { x: 326, y: 478, facing: -1 },
  { x: 68, y: 468, facing: 1 },
  { x: 298, y: 536, facing: -1 },
  { x: 184, y: 554, facing: 1 },
  { x: 242, y: 552, facing: -1 },
  { x: 74, y: 422, facing: 1 },
];

const CHAT_SYMBOLS = ['•••', '?', '~', '!'];

const DNA_PRESETS: Record<string, CharacterDNA> = {
  char_drink: {
    skin: 0xedb68a, skinShadow: 0xd09468, tunic: 0xc97b38, tunicHighlight: 0xe8a45c, tunicShadow: 0x94531f,
    furPattern: 'striped', hair: 0x54341e, hairHighlight: 0x7a4e2f, beard: true, longHair: false, defaultProp: 'cup',
  },
  char_shiver: {
    skin: 0xe4c7b7, skinShadow: 0xc4a495, tunic: 0x8f6b47, tunicHighlight: 0xb08b64, tunicShadow: 0x66492d,
    furPattern: 'solid', hair: 0x2c2b30, hairHighlight: 0x4b4a52, beard: false, longHair: false, defaultProp: 'none',
  },
  char_spear: {
    skin: 0xe3a87b, skinShadow: 0xc3885b, tunic: 0xe1a243, tunicHighlight: 0xf7c56a, tunicShadow: 0xa87122,
    furPattern: 'spotted', hair: 0x4e2f1b, hairHighlight: 0x73492c, beard: true, longHair: false, headband: 0xa63a2c, defaultProp: 'spear',
  },
  char_woman: {
    skin: 0xf0bc92, skinShadow: 0xd39c72, tunic: 0xc25840, tunicHighlight: 0xe27d64, tunicShadow: 0x8f3a27,
    furPattern: 'solid', hair: 0x62391f, hairHighlight: 0x8a5634, beard: false, longHair: true, headband: 0xd9a84e, defaultProp: 'none',
  },
  char_walk: {
    skin: 0xe8af82, skinShadow: 0xc88f64, tunic: 0x4b8d96, tunicHighlight: 0x71b3bc, tunicShadow: 0x31646b,
    furPattern: 'striped', hair: 0x4f301c, hairHighlight: 0x764c30, beard: true, longHair: false, defaultProp: 'stick',
  },
  char_idle: {
    skin: 0xedb68a, skinShadow: 0xd09468, tunic: 0xe3a648, tunicHighlight: 0xf9c86f, tunicShadow: 0xad7624,
    furPattern: 'spotted', hair: 0x5b3720, hairHighlight: 0x825335, beard: true, longHair: false, defaultProp: 'none',
  },
};

const BABY_DNA: CharacterDNA = {
  skin: 0xf3c39b, skinShadow: 0xd6a37c, tunic: 0x6ea34d, tunicHighlight: 0x94c96f, tunicShadow: 0x4b7532,
  furPattern: 'spotted', hair: 0x5c3820, hairHighlight: 0x845638, beard: false, longHair: false, scale: 0.66, defaultProp: 'none',
};

export interface CavemanNPC {
  id: string;
  name: string;
  role: string;
  defaultRole: string;
  currentAction: NpcActionType;
  x: number;
  y: number;
  state: NpcState;
  activePoi: WorldPOI | null;
  baseHeight: number;
  walkSpeed: number;
  facing: number;
  facingCooldown: number;
  spawnInitial: boolean;
  spawned: boolean;
  cyclesDone: number;
  stateTimer: number;
  stateLockTimer: number;
  stuckTimer: number;
  lastCheckX: number;
  lastCheckY: number;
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
 * Bulletproof Living World NPC Simulation:
 * - Hard 6px NavGrid + A* pathfinding + per-frame `enforceWalkable()` (0% chance of stepping on pond/rocks/log/trees)
 * - Zero teleporting: ALL villagers walk in smoothly from off-screen forest portals and circulate continuously
 * - 6 balanced map zones with strict occupancy caps (Pond MAX 2 in normal gameplay!)
 * - Soft separation (min 28px) + 1.0s anti-stuck auto-reroute
 * - Explicit live `currentAction` & `getNpcBounds()` for strict zero-guessing Entity-First capture
 */
export class AgentAI {
  private scene: Phaser.Scene;
  private episode: EpisodeConfig;
  public readonly navGrid: NavGrid;
  public npcs: CavemanNPC[] = [];
  private branchBias: Partial<Record<BranchId, number>> = {};
  private isNightTime = false;
  private hasWarmFire = false;
  private skitCooldown = 5.0;

  constructor(scene: Phaser.Scene, episode: EpisodeConfig) {
    this.scene = scene;
    this.episode = episode;
    this.navGrid = new NavGrid();

    // Pre-snap every POI and pond drink slot onto guaranteed walkable tiles (zero stuck targets!)
    for (const poi of WORLD_POIS) {
      const safe = this.navGrid.findNearestWalkable(poi.x, poi.y);
      poi.x = safe.x;
      poi.y = safe.y;
    }
    for (const slot of POND_DRINK_SLOTS) {
      const safe = this.navGrid.findNearestWalkable(slot.x, slot.y);
      slot.x = safe.x;
      slot.y = safe.y;
    }

    this.createRoster();
  }

  private createRoster(): void {
    for (let idx = 0; idx < this.episode.npcs.length; idx += 1) {
      const def = this.episode.npcs[idx];
      const dna = DNA_PRESETS[def.sprite] ?? DNA_PRESETS.char_idle;
      const rig = new CavemanRig(this.scene, dna);

      const container = rig.root;
      const baseHeight = 38;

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

      const portal = EDGE_PORTALS[idx % EDGE_PORTALS.length];
      // ZERO teleport: even the first villager walks in smoothly from the right forest path!
      const startPos = def.spawnInitial
        ? { x: EDGE_PORTALS[3].offscreen.x, y: EDGE_PORTALS[3].offscreen.y }
        : { x: portal.offscreen.x, y: portal.offscreen.y };

      container.setPosition(startPos.x, startPos.y);
      container.setDepth(Math.round(startPos.y));
      container.setVisible(def.spawnInitial);

      const defaultFacing = def.facing === 'left' ? -1 : 1;
      rig.setFacing(defaultFacing);

      const initialPoi = def.spawnInitial ? WORLD_POIS.find((p) => p.id === 'drink_ne')! : null;
      const initialPath =
        def.spawnInitial && initialPoi
          ? [
              EDGE_PORTALS[3].entry,
              ...this.navGrid.findPath(
                EDGE_PORTALS[3].entry.x,
                EDGE_PORTALS[3].entry.y,
                initialPoi.x,
                initialPoi.y
              ),
            ]
          : [];

      this.npcs.push({
        id: def.id,
        name: def.name,
        role: def.role,
        defaultRole: def.role,
        currentAction: 'walking',
        x: startPos.x,
        y: startPos.y,
        state: 'ENTERING',
        activePoi: initialPoi,
        baseHeight,
        walkSpeed: 24 + Math.random() * 12,
        facing: defaultFacing,
        facingCooldown: 0,
        spawnInitial: def.spawnInitial,
        spawned: def.spawnInitial,
        cyclesDone: 0,
        stateTimer: 0,
        stateLockTimer: 2.5,
        stuckTimer: 0,
        lastCheckX: startPos.x,
        lastCheckY: startPos.y,
        chatCooldown: 3 + Math.random() * 4,
        glanceTimer: 1.2 + Math.random() * 1.4,
        path: initialPath,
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
   * Walks the remaining villagers smoothly in from off-screen forest portals (ZERO teleport!).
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
        npc.lastCheckX = npc.x;
        npc.lastCheckY = npc.y;
        npc.stuckTimer = 0;
        npc.container.setPosition(npc.x, npc.y).setVisible(true).setAlpha(1);
        npc.state = 'ENTERING';
        npc.currentAction = 'walking';
        npc.stateLockTimer = 2.6;

        const destPoi = this.pickZoneAwarePoi(npc);
        npc.activePoi = destPoi;
        const pathToPoi = this.navGrid.findPath(portal.entry.x, portal.entry.y, destPoi.x, destPoi.y);
        npc.path = [portal.entry, ...pathToPoi];
        npc.pathIndex = 0;
      });
      delay += 240;
    }
  }

  setWorldEnvironment(isNight: boolean, hasWarmFire: boolean): void {
    this.isNightTime = isNight;
    this.hasWarmFire = hasWarmFire;
  }

  boostBranchBias(branchId: BranchId): void {
    this.branchBias[branchId] = Math.min(4, (this.branchBias[branchId] ?? 0) + 1);
  }

  /**
   * Immediate visible tribe reaction to a broadcast trend so every snapshot feels unmistakably impactful!
   */
  rallyTrend(branchId: BranchId, act: number): void {
    const active = this.npcs.filter(
      (n) => n.spawned && n.state !== 'COLLAPSED' && n.state !== 'CELEBRATE'
    );
    if (active.length === 0) return;

    const count = Math.min(active.length, act === 1 ? 3 : act === 2 ? 5 : 6);
    const chosen = active.slice(0, count);

    if (branchId === 'children_of_fire') {
      const target = act >= 2 ? this.episode.world.campfire : this.episode.world.fallenLog;
      const cx = 'x' in target ? target.x : target.cx;
      const cy = 'y' in target ? target.y : target.cy;
      chosen.forEach((npc, idx) => {
        const angle = (idx / Math.max(1, chosen.length)) * Math.PI * 2 + 0.4;
        const dest = this.navGrid.findNearestWalkable(
          cx + Math.cos(angle) * 46,
          cy + Math.sin(angle) * 32 + 16
        );
        npc.state = 'CHOREOGRAPHED';
        npc.stateTimer = 4.6;
        npc.stateLockTimer = 2.6;
        npc.stuckTimer = 0;
        npc.role = 'log_observer';
        npc.currentAction = 'inspecting_log';
        npc.activePoi = {
          id: 'rally_fire',
          zone: 'upper_left_log',
          kind: 'inspect',
          x: dest.x,
          y: dest.y,
          facing: cx >= dest.x ? 1 : -1,
          roleTag: 'log_observer',
          actionType: 'inspecting_log',
        };
        npc.rig.setProp('stick');
        npc.rig.setMood('happy');
        npc.path = this.navGrid.findPath(npc.x, npc.y, dest.x, dest.y);
        npc.pathIndex = 0;
        this.showBubble(npc, idx % 2 === 0 ? '🔥' : '✨', 3.2);
      });
    } else if (branchId === 'taboo_of_dark') {
      chosen.forEach((npc, idx) => {
        const dest = this.navGrid.findNearestWalkable(
          240 + (idx % 3) * 36,
          310 + Math.floor(idx / 3) * 48
        );
        npc.state = 'CHOREOGRAPHED';
        npc.stateTimer = 4.2;
        npc.stateLockTimer = 2.4;
        npc.stuckTimer = 0;
        npc.role = 'log_observer';
        npc.currentAction = 'inspecting_log';
        npc.activePoi = {
          id: 'rally_fear',
          zone: 'upper_right_cave',
          kind: 'observe',
          x: dest.x,
          y: dest.y,
          facing: -1,
          roleTag: 'log_observer',
          actionType: 'inspecting_log',
        };
        npc.rig.setMood('scared');
        npc.path = this.navGrid.findPath(npc.x, npc.y, dest.x, dest.y);
        npc.pathIndex = 0;
        this.showBubble(npc, idx % 2 === 0 ? '😱' : '🚫', 3.2);
      });
    } else if (branchId === 'first_war') {
      chosen.forEach((npc, idx) => {
        const isLeftCamp = idx % 2 === 0;
        const dest = this.navGrid.findNearestWalkable(
          isLeftCamp ? 78 + (idx * 8) : 312 - (idx * 8),
          536 + (idx % 3) * 26
        );
        npc.state = 'CHOREOGRAPHED';
        npc.stateTimer = 4.8;
        npc.stateLockTimer = 2.6;
        npc.stuckTimer = 0;
        npc.role = 'spear_hunter';
        npc.currentAction = 'waving_spear';
        npc.activePoi = {
          id: 'rally_war',
          zone: isLeftCamp ? 'lower_left_trees' : 'lower_right_meadow',
          kind: 'spear',
          x: dest.x,
          y: dest.y,
          facing: isLeftCamp ? 1 : -1,
          roleTag: 'spear_hunter',
          actionType: 'waving_spear',
        };
        npc.rig.setProp('spear');
        npc.rig.setMood('angry');
        npc.path = this.navGrid.findPath(npc.x, npc.y, dest.x, dest.y);
        npc.pathIndex = 0;
        this.showBubble(npc, idx % 2 === 0 ? '💢' : '⚔️', 3.2);
      });
    } else if (branchId === 'first_village') {
      chosen.forEach((npc, idx) => {
        const dest = this.navGrid.findNearestWalkable(
          230 + (idx % 3) * 34,
          622 + Math.floor(idx / 3) * 30
        );
        npc.state = 'CHOREOGRAPHED';
        npc.stateTimer = 4.8;
        npc.stateLockTimer = 2.6;
        npc.stuckTimer = 0;
        npc.role = 'hut_builder';
        npc.currentAction = idx % 2 === 0 ? 'carrying_wood' : 'in_love';
        npc.activePoi = {
          id: 'rally_village',
          zone: 'lower_right_meadow',
          kind: 'build_hut',
          x: dest.x,
          y: dest.y,
          facing: 1,
          roleTag: 'hut_builder',
          actionType: npc.currentAction,
        };
        npc.rig.setProp(idx % 2 === 0 ? 'wood' : 'berry');
        npc.rig.setMood(idx % 2 === 0 ? 'happy' : 'love');
        npc.path = this.navGrid.findPath(npc.x, npc.y, dest.x, dest.y);
        npc.pathIndex = 0;
        this.showBubble(npc, idx % 2 === 0 ? '🪵' : '❤️', 3.2);
      });
    }
  }

  getNpcById(id: string): CavemanNPC | undefined {
    return this.npcs.find((n) => n.id === id);
  }

  getNpcBounds(npc: CavemanNPC): Phaser.Geom.Rectangle {
    return new Phaser.Geom.Rectangle(npc.x - 13, npc.y - 38, 26, 38);
  }

  triggerWallReaction(): void {
    const wallX = this.episode.world.caveWall.centerX;
    for (const npc of this.npcs) {
      if (!npc.spawned || npc.state === 'COLLAPSED' || npc.state === 'CELEBRATE') continue;
      if (npc.state !== 'CHOREOGRAPHED' && npc.state !== 'ENTERING' && npc.state !== 'EXITING' && npc.state !== 'PANIC') {
        npc.state = 'WALL_REACT';
        npc.currentAction = 'admiring_wall';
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

  private getZoneOccupancy(excludeNpcId: string): Record<MapZoneId, number> {
    const counts: Record<MapZoneId, number> = {
      upper_left_log: 0,
      upper_right_cave: 0,
      center_pond: 0,
      lower_left_trees: 0,
      lower_right_meadow: 0,
      bottom_path: 0,
    };
    for (const other of this.npcs) {
      if (!other.spawned || other.id === excludeNpcId || other.state === 'EXITING' || other.state === 'COLLAPSED') {
        continue;
      }
      if (other.activePoi) {
        counts[other.activePoi.zone] += 1;
      }
    }
    return counts;
  }

  /**
   * Selects a POI strictly respecting the 6-zone occupancy caps (Pond MAX 2!).
   */
  private pickZoneAwarePoi(npc: CavemanNPC): WorldPOI {
    const occ = this.getZoneOccupancy(npc.id);

    // Specialty affinity on first arrival (only if its zone isn't full!)
    if (npc.cyclesDone === 0) {
      const preferredId =
        npc.id === 'shiver_1'
          ? 'wet_rock'
          : npc.id === 'spear_1'
            ? 'spear_north'
            : npc.id === 'spear_2'
              ? 'spear_west'
              : npc.id === 'fisher_1'
                ? 'fish_east'
                : npc.id === 'log_curious'
                  ? 'log_inspect'
                  : npc.id === 'cave_elder'
                    ? 'cave_view_1'
                    : null;
      if (preferredId) {
        const pref = WORLD_POIS.find((p) => p.id === preferredId);
        if (pref && occ[pref.zone] < ZONE_CAPS[pref.zone]) {
          return pref;
        }
      }
    }

    // Filter to POIs in zones that still have open capacity
    let eligible = WORLD_POIS.filter((poi) => occ[poi.zone] < ZONE_CAPS[poi.zone]);
    if (eligible.length === 0) {
      eligible = WORLD_POIS.filter((poi) => poi.zone !== 'center_pond');
    }

    // Prefer least-crowded zones + gentle Cultural Wave bias
    const weighted: WorldPOI[] = [];
    for (const poi of eligible) {
      const emptyBonus = Math.max(1, ZONE_CAPS[poi.zone] - occ[poi.zone] + 1);
      let w = emptyBonus * 2;
      if (poi.kind === 'drink') w += (this.branchBias.great_drought ?? 0) * 2;
      if (poi.id === 'log_inspect') w += (this.branchBias.taboo_of_dark ?? 0) * 2;
      if (poi.kind === 'spear') w += (this.branchBias.first_war ?? 0) * 2;
      if (poi.kind === 'fish' || poi.kind === 'shiver') w += (this.branchBias.children_of_fire ?? 0) * 2;
      if (poi.kind === 'build_hut' || poi.kind === 'pick_fruit') w += (this.branchBias.first_village ?? 0) * 2;
      for (let k = 0; k < w; k += 1) weighted.push(poi);
    }

    return weighted[Math.floor(Math.random() * weighted.length)];
  }

  private startWanderToPoi(npc: CavemanNPC): void {
    if (npc.cyclesDone >= 2 && npc.id !== 'shiver_1' && Math.random() < 0.34) {
      const portalIdx = Math.floor(Math.random() * EDGE_PORTALS.length);
      const portal = EDGE_PORTALS[portalIdx];
      npc.exitPortalIndex = portalIdx;
      npc.state = 'EXITING';
      npc.currentAction = 'walking';
      npc.stateLockTimer = 2.5;
      npc.stuckTimer = 0;
      npc.activePoi = null;
      const toEdge = this.navGrid.findPath(npc.x, npc.y, portal.entry.x, portal.entry.y);
      npc.path = [...toEdge, portal.offscreen];
      npc.pathIndex = 0;
      return;
    }

    const poi = this.pickZoneAwarePoi(npc);
    npc.activePoi = poi;
    npc.state = 'WANDER';
    npc.currentAction = 'walking';
    npc.stateLockTimer = 2.5;
    npc.stuckTimer = 0;
    npc.path = this.navGrid.findPath(npc.x, npc.y, poi.x, poi.y);
    npc.pathIndex = 0;
  }

  private enterAmbientAtPoi(npc: CavemanNPC): void {
    npc.state = 'AMBIENT_ACTION';
    npc.stateTimer = 4.2 + Math.random() * 2.8;
    npc.stateLockTimer = 2.8;
    npc.stuckTimer = 0;
    npc.cyclesDone += 1;

    if (npc.activePoi) {
      npc.role = npc.activePoi.roleTag;
      npc.currentAction = npc.activePoi.actionType;
      npc.facing = npc.activePoi.facing;
      npc.rig.setFacing(npc.facing);
      if (npc.activePoi.kind === 'drink') npc.rig.setProp('cup');
      else if (npc.activePoi.kind === 'pick_fruit') npc.rig.setProp('berry');
      else if (npc.activePoi.kind === 'build_hut') npc.rig.setProp('wood');
      else if (npc.activePoi.kind === 'spear') npc.rig.setProp('spear');
      else if (npc.activePoi.kind === 'inspect') npc.rig.setProp('stick');
      else npc.rig.setProp('none');
    }
  }

  /**
   * Spawns an adorable miniature tribal baby villager when love goes viral!
   */
  spawnBabyVillager(x: number, y: number): void {
    if (this.npcs.some((n) => n.id.startsWith('baby_'))) return;
    const rig = new CavemanRig(this.scene, BABY_DNA);
    const safe = this.navGrid.findNearestWalkable(x, y);
    const container = rig.root;
    container.setPosition(safe.x, safe.y).setDepth(Math.round(safe.y));

    const reactBubble = this.scene.add.container(0, -32);
    const bubbleBg = this.scene.add.graphics();
    bubbleBg.fillStyle(THEME.bgCard, 0.96);
    bubbleBg.lineStyle(1.1, THEME.border, 1);
    bubbleBg.fillRoundedRect(-10, -8, 20, 14, 6);
    bubbleBg.strokeRoundedRect(-10, -8, 20, 14, 6);
    const reactText = this.scene.add
      .text(0, -1, '❤️', { fontFamily: 'Nunito, sans-serif', fontSize: '9px' })
      .setOrigin(0.5);
    reactBubble.add([bubbleBg, reactText]);
    container.add(reactBubble);

    const baby: CavemanNPC = {
      id: `baby_${Date.now()}`,
      name: 'Bambam',
      role: 'wandering_villager',
      defaultRole: 'wandering_villager',
      currentAction: 'walking',
      x: safe.x,
      y: safe.y,
      state: 'WANDER',
      activePoi: null,
      baseHeight: 26,
      walkSpeed: 38,
      facing: 1,
      facingCooldown: 0,
      spawnInitial: false,
      spawned: true,
      cyclesDone: 0,
      stateTimer: 0,
      stateLockTimer: 2.5,
      stuckTimer: 0,
      lastCheckX: safe.x,
      lastCheckY: safe.y,
      chatCooldown: 12,
      glanceTimer: 1.5,
      path: this.navGrid.findPath(safe.x, safe.y, 195, 620),
      pathIndex: 0,
      exitPortalIndex: 0,
      animPhase: 0,
      reactTimer: 3.0,
      rig,
      container,
      reactBubble,
      reactText,
    };
    rig.setMood('happy');
    this.npcs.push(baby);
    // Spread love hearts across nearby villagers!
    for (const other of this.npcs) {
      if (other.spawned && other.id !== baby.id && Math.random() < 0.45) {
        this.showBubble(other, '❤️', 2.4);
        other.rig.setMood('love');
      }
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
      npc.currentAction = 'drinking';
      npc.activePoi = {
        id: 'choreo_drink',
        zone: 'center_pond',
        kind: 'drink',
        x: slot.x,
        y: slot.y,
        facing: slot.facing,
        roleTag: 'water_drinker',
        actionType: 'drinking',
      };
      npc.rig.setProp('cup');
      npc.path = this.navGrid.findPath(npc.x, npc.y, slot.x, slot.y);
      npc.pathIndex = 0;
    }
  }

  /**
   * Believable, gradual Drought sequence:
   * Villagers show thirst bubbles & slow exhaustion; only 2 gradually faint over 3.2s
   * (NO robotic rapid-fire domino deaths!).
   */
  triggerDroughtCollapse(onVictimDown: (x: number, y: number) => void): void {
    const active = this.npcs.filter((n) => n.spawned && n.state !== 'COLLAPSED');
    active.forEach((npc, idx) => {
      this.showBubble(npc, idx % 2 === 0 ? '💧' : '🥵', 3.8);
      npc.rig.setMood('scared');
    });
    const fainting = active.slice(0, 2);
    fainting.forEach((npc, idx) => {
      this.scene.time.delayedCall(1200 + idx * 1350, () => {
        if (npc.state === 'COLLAPSED') return;
        this.collapseNpc(npc);
        onVictimDown(npc.x, npc.y);
      });
    });
  }

  /**
   * Believable First War sequence:
   * Two rivals argue angrily -> spear thrown -> crowd gasps in panic -> 2 gradual casualties over 3.4s.
   */
  triggerChaosCollapse(
    onVictimDown: (x: number, y: number) => void,
    onSpearThrow: (x0: number, y0: number, x1: number, y1: number) => void
  ): void {
    const panicSymbols = ['😱', '💢', '!'];
    for (const npc of this.npcs) {
      if (!npc.spawned || npc.state === 'COLLAPSED') continue;
      npc.state = 'PANIC';
      npc.currentAction = 'waving_spear';
      npc.rig.setProp('spear');
      const pt = this.navGrid.getRandomWalkablePoint();
      npc.path = this.navGrid.findPath(npc.x, npc.y, pt.x, pt.y);
      npc.pathIndex = 0;
      this.showBubble(npc, panicSymbols[Math.floor(Math.random() * panicSymbols.length)], 3.8);
    }

    const victims = this.npcs.filter((n) => n.spawned && n.id !== 'spear_1').slice(0, 2);
    const attacker = this.getNpcById('spear_1') ?? this.npcs[0];
    victims.forEach((npc, idx) => {
      this.scene.time.delayedCall(900 + idx * 1450, () => {
        if (!npc.spawned || npc.state === 'COLLAPSED') return;
        onSpearThrow(attacker.x, attacker.y - 16, npc.x, npc.y - 16);
        this.scene.time.delayedCall(380, () => {
          this.collapseNpc(npc);
          onVictimDown(npc.x, npc.y);
        });
      });
    });
  }

  /**
   * Believable Taboo of the Dark sequence:
   * Curious villager singes hand and jumps back in alarm (NO instant death!),
   * tribe rushes to douse the flames with pond water and billowing steam.
   */
  triggerPyrophobiaPanic(
    onVictimDown: (x: number, y: number) => void,
    onWaterThrow: (x0: number, y0: number) => void
  ): void {
    const victim = this.getNpcById('log_curious');
    if (victim && victim.spawned) {
      victim.state = 'PANIC';
      victim.rig.setMood('scared');
      this.showBubble(victim, '🔥😱', 3.0);
      const retreat = this.navGrid.findNearestWalkable(190, 310);
      victim.path = this.navGrid.findPath(victim.x, victim.y, retreat.x, retreat.y);
      victim.pathIndex = 0;
      void onVictimDown;
    }
    const helpers = this.npcs
      .filter((n) => n.spawned && n.id !== 'log_curious' && n.id !== 'shiver_1')
      .slice(0, 5);
    helpers.forEach((npc, i) => {
      npc.state = 'PANIC';
      npc.rig.setProp('cup');
      this.showBubble(npc, i % 2 === 0 ? '💦' : '😱', 3.4);
      const dest = this.navGrid.findNearestWalkable(126 + (i - 2) * 28, 398);
      npc.path = this.navGrid.findPath(npc.x, npc.y, dest.x, dest.y);
      npc.pathIndex = 0;
      this.scene.time.delayedCall(1200 + i * 380, () => {
        onWaterThrow(npc.x, npc.y - 14);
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
    npc.currentAction = 'idle';
    npc.path = [];
  }

  reset(): void {
    this.branchBias = {};
    for (let i = 0; i < this.npcs.length; i += 1) {
      const npc = this.npcs[i];
      const def = this.episode.npcs[i];
      const portal = EDGE_PORTALS[i % EDGE_PORTALS.length];
      const startPos = def.spawnInitial
        ? { x: EDGE_PORTALS[3].offscreen.x, y: EDGE_PORTALS[3].offscreen.y }
        : { x: portal.offscreen.x, y: portal.offscreen.y };

      const initialPoi = def.spawnInitial ? WORLD_POIS.find((p) => p.id === 'drink_ne')! : null;

      npc.x = startPos.x;
      npc.y = startPos.y;
      npc.lastCheckX = startPos.x;
      npc.lastCheckY = startPos.y;
      npc.role = def.role;
      npc.currentAction = 'walking';
      npc.spawned = def.spawnInitial;
      npc.cyclesDone = 0;
      npc.state = 'ENTERING';
      npc.activePoi = initialPoi;
      npc.stateTimer = 0;
      npc.stateLockTimer = 2.5;
      npc.stuckTimer = 0;
      npc.chatCooldown = 3 + Math.random() * 4;
      npc.path =
        def.spawnInitial && initialPoi
          ? [
              EDGE_PORTALS[3].entry,
              ...this.navGrid.findPath(
                EDGE_PORTALS[3].entry.x,
                EDGE_PORTALS[3].entry.y,
                initialPoi.x,
                initialPoi.y
              ),
            ]
          : [];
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
        if (dist < 38 && dist > 16 && Math.random() < 0.05) {
          const isRomance = Math.random() < 0.34;
          const dur = 2.6 + Math.random() * 1.2;
          a.state = 'CHAT';
          b.state = 'CHAT';
          a.currentAction = isRomance ? 'in_love' : 'chatting';
          b.currentAction = isRomance ? 'in_love' : 'chatting';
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

          this.showBubble(a, isRomance ? '❤️' : CHAT_SYMBOLS[Math.floor(Math.random() * CHAT_SYMBOLS.length)], dur);
          this.showBubble(b, isRomance ? '❤️' : CHAT_SYMBOLS[Math.floor(Math.random() * CHAT_SYMBOLS.length)], dur);
          break;
        }
      }
    }
  }

  /**
   * Zero-flicker soft separation: ONLY gently nudges actively moving NPCs and
   * ONLY applies the nudge if the target point is ALREADY walkable (zero NavGrid ping-pong!).
   */
  private applySoftSeparation(dt: number): void {
    const minSep = 28;
    for (let i = 0; i < this.npcs.length; i += 1) {
      const a = this.npcs[i];
      if (!a.spawned || (a.state !== 'WANDER' && a.state !== 'PANIC')) continue;

      for (let j = 0; j < this.npcs.length; j += 1) {
        if (i === j) continue;
        const b = this.npcs[j];
        if (!b.spawned || b.state === 'COLLAPSED' || b.state === 'ENTERING' || b.state === 'EXITING') continue;

        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.5 && dist < minSep) {
          const push = Math.min(18 * dt, (minSep - dist) * 0.25);
          const nx = a.x + (dx / dist) * push;
          const ny = a.y + (dy / dist) * push;
          if (this.navGrid.isWalkableWorld(nx, ny)) {
            a.x = nx;
            a.y = ny;
          }
        }
      }
    }
  }

  /**
   * Autonomous comedic prehistoric micro-skits (Cities: Skylines ant-farm delight!):
   * Berry Thief & Chase, Cave Art Critic, Night Huddle/Yawn, and Show-Off!
   */
  private updateMicroSkits(dt: number): void {
    this.skitCooldown -= dt;
    if (this.skitCooldown > 0) return;
    this.skitCooldown = 5.5 + Math.random() * 4.5;

    // 1. Nighttime cold/yawn reactions when it's dark and no fire is lit!
    if (this.isNightTime && !this.hasWarmFire) {
      const chilly = this.npcs.filter((n) => n.spawned && (n.state === 'IDLE' || n.state === 'AMBIENT_ACTION'));
      if (chilly.length > 0) {
        const pick = chilly[Math.floor(Math.random() * chilly.length)];
        pick.currentAction = 'night_cold';
        this.showBubble(pick, Math.random() < 0.5 ? '🥶' : '💤', 2.8);
        pick.rig.setMood('cold');
        return;
      }
    }

    // 2. Berry Thief comedic chase!
    const forager = this.npcs.find((n) => n.spawned && n.state === 'AMBIENT_ACTION' && n.currentAction === 'picking_fruit');
    const runner = this.npcs.find((n) => n.spawned && n.id !== forager?.id && n.state === 'WANDER' && n.stateLockTimer <= 0);
    if (forager && runner) {
      runner.currentAction = 'berry_thief';
      runner.rig.setProp('berry');
      this.showBubble(runner, '😈', 2.8);
      this.showBubble(forager, '😡', 2.8);
      forager.rig.setMood('angry');
      const escape = this.navGrid.getRandomWalkablePoint();
      runner.path = this.navGrid.findPath(runner.x, runner.y, escape.x, escape.y);
      runner.pathIndex = 0;
      return;
    }

    // 3. Cave Art Critic reaction
    const critic = this.npcs.find((n) => n.spawned && n.state === 'AMBIENT_ACTION' && n.currentAction === 'art_critic');
    if (critic) {
      this.showBubble(critic, Math.random() < 0.55 ? '🤔' : '👍', 2.6);
      return;
    }
  }

  private followPath(npc: CavemanNPC, speed: number, dt: number): boolean {
    if (npc.pathIndex >= npc.path.length) return false;
    const target = npc.path[npc.pathIndex];
    const dx = target.x - npc.x;
    const dy = target.y - npc.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 8) {
      npc.x = target.x;
      npc.y = target.y;
      npc.pathIndex += 1;
      return npc.pathIndex < npc.path.length;
    }

    const step = Math.min(dist, speed * dt);
    npc.x += (dx / dist) * step;
    npc.y += (dy / dist) * step;

    // Anti-flicker facing hysteresis (requires >4px horizontal delta + 0.35s cooldown!)
    if (Math.abs(dx) > 4.0 && npc.facingCooldown <= 0) {
      const nextFacing = dx > 0 ? 1 : -1;
      if (nextFacing !== npc.facing) {
        npc.facing = nextFacing;
        npc.facingCooldown = 0.35;
        npc.rig.setFacing(npc.facing);
      }
    }
    return true;
  }

  update(dtSeconds: number): void {
    this.tryTriggerSpontaneousChats();
    this.updateMicroSkits(dtSeconds);

    for (const npc of this.npcs) {
      if (!npc.spawned) continue;

      if (npc.stateLockTimer > 0) npc.stateLockTimer = Math.max(0, npc.stateLockTimer - dtSeconds);
      if (npc.facingCooldown > 0) npc.facingCooldown = Math.max(0, npc.facingCooldown - dtSeconds);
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
        npc.currentAction = 'walking';
        if (!moving) {
          this.enterAmbientAtPoi(npc);
        }
      } else if (npc.state === 'EXITING') {
        const moving = this.followPath(npc, npc.walkSpeed * 1.1, dtSeconds);
        pose = moving ? 'walk' : 'idle';
        npc.currentAction = 'walking';
        if (!moving) {
          const nextIdx =
            (npc.exitPortalIndex + 1 + Math.floor(Math.random() * (EDGE_PORTALS.length - 1))) %
            EDGE_PORTALS.length;
          const nextPortal = EDGE_PORTALS[nextIdx];
          npc.x = nextPortal.offscreen.x;
          npc.y = nextPortal.offscreen.y;
          npc.cyclesDone = 0;
          npc.state = 'ENTERING';
          npc.currentAction = 'walking';
          npc.stateLockTimer = 2.6;
          const destPoi = this.pickZoneAwarePoi(npc);
          npc.activePoi = destPoi;
          const toPoi = this.navGrid.findPath(
            nextPortal.entry.x,
            nextPortal.entry.y,
            destPoi.x,
            destPoi.y
          );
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
        const moving = this.followPath(npc, 72, dtSeconds);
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
          const k = npc.activePoi?.kind;
          pose =
            k === 'drink'
              ? 'drink'
              : k === 'spear'
                ? 'spear_windup'
                : k === 'build_hut'
                  ? 'build_hut'
                  : k === 'inspect'
                    ? 'inspect'
                    : 'idle';
          if (npc.activePoi) npc.rig.setFacing(npc.activePoi.facing);
          if (npc.stateTimer > 0) {
            npc.stateTimer -= dtSeconds;
            if (npc.stateTimer <= 0 && npc.activePoi?.id !== 'choreo_drink') {
              this.startWanderToPoi(npc);
            }
          }
        }
      } else if (npc.state === 'CELEBRATE') {
        const moving = this.followPath(npc, 54, dtSeconds);
        pose = moving ? 'walk' : 'celebrate';
      } else if (npc.state === 'WANDER') {
        const moving = this.followPath(npc, npc.walkSpeed, dtSeconds);
        pose = moving ? 'walk' : 'idle';
        npc.currentAction = npc.defaultRole === 'spear_hunter' ? 'waving_spear' : 'walking';
        if (!moving) {
          this.enterAmbientAtPoi(npc);
        }
      } else if (npc.state === 'IDLE') {
        pose = 'idle';
        npc.currentAction = 'idle';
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
        else if (kind === 'build_hut') pose = 'build_hut';
        else if (kind === 'spear') pose = 'spear_windup';
        else if (kind === 'shiver') pose = 'shiver';
        else if (kind === 'rest') pose = 'rest';
        else if (kind === 'inspect') pose = 'inspect';
        else pose = 'idle';

        npc.stateTimer -= dtSeconds;
        if (npc.stateTimer <= 0 && npc.stateLockTimer <= 0) {
          npc.rig.setProp(npc.defaultRole === 'spear_hunter' ? 'spear' : 'none');
          if (Math.random() < 0.4) {
            npc.state = 'IDLE';
            npc.currentAction = 'idle';
            npc.stateTimer = 1.5 + Math.random() * 1.5;
            npc.stateLockTimer = 2.5;
          } else {
            this.startWanderToPoi(npc);
          }
        }
      } else if (npc.state === 'CHAT') {
        pose = npc.currentAction === 'in_love' ? 'love' : 'chat';
        npc.stateTimer -= dtSeconds;
        if (npc.stateTimer <= 0 && npc.stateLockTimer <= 0) {
          this.startWanderToPoi(npc);
        }
      }

      // Dynamic facial mood matching live pose & action!
      let mood: RigMood = 'neutral';
      if (pose === 'shiver') mood = 'cold';
      else if (pose === 'panic') mood = 'scared';
      else if (pose === 'spear_windup') mood = 'angry';
      else if (pose === 'love') mood = 'love';
      else if (pose === 'celebrate' || pose === 'pick_fruit' || pose === 'build_hut' || npc.id.startsWith('baby_')) mood = 'happy';
      else if (npc.state === 'WALL_REACT') mood = 'surprised';
      npc.rig.setMood(mood);

      // Universal 1.0s anti-stuck recovery for ALL moving states (WANDER, ENTERING, EXITING, PANIC, CHOREOGRAPHED, CELEBRATE)
      const isMovingState =
        npc.state === 'WANDER' ||
        npc.state === 'PANIC' ||
        npc.state === 'ENTERING' ||
        npc.state === 'EXITING' ||
        (npc.state === 'CHOREOGRAPHED' && npc.pathIndex < npc.path.length) ||
        (npc.state === 'CELEBRATE' && npc.pathIndex < npc.path.length);

      if (isMovingState) {
        const moved = Math.hypot(npc.x - npc.lastCheckX, npc.y - npc.lastCheckY);
        if (moved < 4.5) {
          npc.stuckTimer += dtSeconds;
          if (npc.stuckTimer >= 1.0) {
            npc.stuckTimer = 0;
            if (npc.state === 'ENTERING') {
              const entry = EDGE_PORTALS[npc.exitPortalIndex % EDGE_PORTALS.length].entry;
              const safe = this.navGrid.findNearestWalkable(entry.x, entry.y);
              npc.x = safe.x;
              npc.y = safe.y;
              this.startWanderToPoi(npc);
            } else if (npc.state === 'CHOREOGRAPHED' || npc.state === 'CELEBRATE') {
              // Snap cleanly to end of path so choreographed villagers never freeze on a rock edge
              npc.pathIndex = npc.path.length;
            } else {
              this.startWanderToPoi(npc);
            }
            npc.lastCheckX = npc.x;
            npc.lastCheckY = npc.y;
          }
        } else {
          npc.stuckTimer = 0;
          npc.lastCheckX = npc.x;
          npc.lastCheckY = npc.y;
        }
      }

      npc.rig.updatePose(pose, npc.animPhase, dtSeconds);
    }

    // Apply soft peer separation, then HARD per-frame NavGrid collision safety
    this.applySoftSeparation(dtSeconds);

    for (const npc of this.npcs) {
      if (!npc.spawned) continue;
      const isOffscreenPortal =
        (npc.state === 'ENTERING' || npc.state === 'EXITING') &&
        (npc.x < 16 || npc.x > 374 || npc.y > 734);
      if (!isOffscreenPortal) {
        const safe = this.navGrid.enforceWalkable(npc.x, npc.y);
        npc.x = safe.x;
        npc.y = safe.y;
      }
      npc.container.setPosition(npc.x, npc.y);
      npc.container.setDepth(Math.round(npc.y));
    }
  }

  /**
   * Strict RectangleToRectangle intersection test for Entity-First capture.
   */
  getNpcsInRect(rect: Phaser.Geom.Rectangle): CavemanNPC[] {
    return this.npcs.filter((npc) => {
      if (!npc.spawned || npc.state === 'COLLAPSED') return false;
      return Phaser.Geom.Intersects.RectangleToRectangle(rect, this.getNpcBounds(npc));
    });
  }
}
