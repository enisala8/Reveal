import { saveSystem, type EpisodeSessionSave } from '../core/SaveSystem';
import { eventBus, type CapturedSketch } from './EventBus';

export type BranchId =
  | 'spear_chaos'
  | 'lightning_fear'
  | 'wet_warmth'
  | 'fish_cooking'
  | 'water_drought';

export type SideEventId = 'hut_build' | 'tribe_love';
export type EndingId = 'warmth' | 'feast' | 'pyrophobia' | 'chaos' | 'drought';

export interface BranchStageDef {
  caption: string;
  setFlags: Record<string, boolean>;
}

export interface BranchDef {
  id: BranchId;
  name: string;
  caveArt: string;
  triggerTags: string[];
  endingId: EndingId;
  crossroadFlag?: string;
  stages: Record<string, BranchStageDef>;
}

export interface EndingDef {
  id: EndingId;
  type: 'victory' | 'bad';
  label: string;
  title: string;
  epilogue: string;
}

export interface EpisodeConfig {
  id: string;
  episodeNumber: number;
  title: string;
  eraDate: string;
  eraSubtitle: string;
  tooltip: { heading: string; description: string; goal: string };
  world: {
    width: number;
    height: number;
    playableBounds: { left: number; right: number; top: number; bottom: number };
    caveWall: { x: number; y: number; width: number; height: number; centerX: number; centerY: number };
    pond: { cx: number; cy: number; rx: number; ry: number };
    fallenLog: { cx: number; cy: number; rx: number; ry: number };
    leftTree: { x: number; y: number };
    fishBank: { x: number; y: number };
    campfire: { x: number; y: number };
    hutSite: { x: number; y: number };
  };
  npcs: Array<{
    id: string;
    name: string;
    role: string;
    sprite: string;
    x: number;
    y: number;
    behavior: 'drink' | 'shiver' | 'patrol' | 'chat';
    facing?: 'left' | 'right';
    spawnInitial: boolean;
  }>;
  initialFlags: Record<string, boolean>;
  branches: Record<BranchId, BranchDef>;
  endings: Record<EndingId, EndingDef>;
}

export interface BroadcastTransition {
  branchId: BranchId | null;
  sideEvent: SideEventId | null;
  newStage: number;
  caveArtKey: string | null;
  triggeredEnding: EndingDef | null;
  spawnTribeNow: boolean;
}

/**
 * Gradual, Reversible 5-Branch State Machine + Living World Side Events + Auto-Save Hydration.
 */
export class WorldStateMachine {
  public readonly episode: EpisodeConfig;
  public painted = 0;
  public deaths = 0;
  public flags: Record<string, boolean>;
  public branchStages: Record<BranchId, number>;
  public activeEnding: EndingDef | null = null;
  public capturedSketches: CapturedSketch[] = [];
  public lastCaveArtKey: string | null = null;

  constructor(episode: EpisodeConfig) {
    this.episode = episode;
    this.flags = { ...episode.initialFlags };
    this.branchStages = {
      spear_chaos: 0,
      lightning_fear: 0,
      wet_warmth: 0,
      fish_cooking: 0,
      water_drought: 0,
    };
  }

  hydrateFromSession(session: EpisodeSessionSave): void {
    this.painted = session.painted;
    this.deaths = session.deaths;
    this.flags = { ...this.episode.initialFlags, ...session.flags };
    this.branchStages = {
      spear_chaos: session.branchStages.spear_chaos ?? 0,
      lightning_fear: session.branchStages.lightning_fear ?? 0,
      wet_warmth: session.branchStages.wet_warmth ?? 0,
      fish_cooking: session.branchStages.fish_cooking ?? 0,
      water_drought: session.branchStages.water_drought ?? 0,
    };
    this.lastCaveArtKey = session.lastCaveArtKey;
    eventBus.emit('hud:stats-changed', { painted: this.painted, deaths: this.deaths });
  }

  resolveActionForTags(tags: string[]): { branchId: BranchId | null; sideEvent: SideEventId | null } {
    // Empty grass/water frames NEVER advance any branch!
    if (tags.length === 0 || tags[0] === 'empty_water' || tags[0] === 'empty_grass') {
      return { branchId: null, sideEvent: null };
    }

    // Priority 1: Crossroad Victory 1 (fire_active + shivering_wet)
    if (this.flags.fire_active && tags.includes('shivering_wet')) {
      return { branchId: 'wet_warmth', sideEvent: null };
    }
    // Priority 2: Crossroad Victory 2 (fire_active + fish_ready)
    if (this.flags.fire_active && (tags.includes('fish_ready') || tags.includes('fish_thrower')) && this.flags.fish_ready) {
      return { branchId: 'fish_cooking', sideEvent: null };
    }

    // Check explicit living-world side events
    if (tags.includes('tribe_love')) return { branchId: null, sideEvent: 'tribe_love' };
    if (tags.includes('hut_builder') || tags.includes('hut_prop')) return { branchId: null, sideEvent: 'hut_build' };

    // Entity-first exact tag match across 5 branches
    const branches = Object.values(this.episode.branches);
    for (const tag of tags) {
      for (const branch of branches) {
        if (branch.triggerTags.includes(tag)) {
          return { branchId: branch.id, sideEvent: null };
        }
      }
    }
    return { branchId: null, sideEvent: null };
  }

  previewCaptionForTags(tags: string[]): string | null {
    if (tags[0] === 'empty_water') return 'Just wet water. Groundbreaking journalism.';
    if (tags[0] === 'empty_grass') return 'Grass. Literally just grass.';

    const { branchId, sideEvent } = this.resolveActionForTags(tags);
    if (sideEvent === 'tribe_love') {
      return this.flags.love_craze
        ? 'Love is trending across the valley! Look at that happy little runner!'
        : 'Aww! Prehistoric romance just went viral on the cave wall!';
    }
    if (sideEvent === 'hut_build') {
      return this.flags.hut_craze
        ? 'Real estate boom, 10,000 BC! Cozy huts are all the rage!'
        : 'Two villagers stacking logs—looks like architecture just started!';
    }
    if (!branchId) return null;

    const branch = this.episode.branches[branchId];
    const cur = this.branchStages[branchId];

    if (branchId === 'wet_warmth') {
      return this.flags.fire_active ? branch.stages['2'].caption : branch.stages['1'].caption;
    }
    if (branchId === 'fish_cooking') {
      if (this.flags.fish_ready && this.flags.fire_active) return branch.stages['3'].caption;
      const next = Math.min(2, cur + 1);
      return branch.stages[String(next)]?.caption ?? null;
    }
    if (branchId === 'lightning_fear') {
      const next = Math.min(4, cur + 1);
      return branch.stages[String(next)]?.caption ?? null;
    }
    const next = Math.min(3, cur + 1);
    return branch.stages[String(next)]?.caption ?? null;
  }

  applyBroadcast(sketch: CapturedSketch, capturedTags: string[]): BroadcastTransition {
    this.painted += 1;
    this.capturedSketches.unshift(sketch);
    if (this.capturedSketches.length > 16) this.capturedSketches.pop();

    const spawnTribeNow = !this.flags.tribe_spawned;
    if (spawnTribeNow) this.flags.tribe_spawned = true;

    eventBus.emit('hud:stats-changed', { painted: this.painted, deaths: this.deaths });

    if (this.activeEnding) {
      return { branchId: null, sideEvent: null, newStage: 0, caveArtKey: null, triggeredEnding: null, spawnTribeNow };
    }

    const { branchId, sideEvent } = this.resolveActionForTags(capturedTags);

    if (sideEvent === 'tribe_love') {
      this.flags.love_craze = true;
      this.lastCaveArtKey = 'cave_love';
      return { branchId: null, sideEvent, newStage: 1, caveArtKey: 'cave_love', triggeredEnding: null, spawnTribeNow };
    }
    if (sideEvent === 'hut_build') {
      this.flags.hut_craze = true;
      this.lastCaveArtKey = 'cave_hut';
      return { branchId: null, sideEvent, newStage: 1, caveArtKey: 'cave_hut', triggeredEnding: null, spawnTribeNow };
    }

    if (!branchId) {
      return { branchId: null, sideEvent: null, newStage: 0, caveArtKey: null, triggeredEnding: null, spawnTribeNow };
    }

    const branch = this.episode.branches[branchId];
    const prev = this.branchStages[branchId];
    let next = prev;
    let triggeredEnding: EndingDef | null = null;

    if (branchId === 'wet_warmth') {
      if (this.flags.fire_active) {
        next = 2;
        triggeredEnding = this.episode.endings.warmth;
      } else {
        next = 1;
      }
    } else if (branchId === 'fish_cooking') {
      if (this.flags.fish_ready && this.flags.fire_active) {
        next = 3;
        triggeredEnding = this.episode.endings.feast;
      } else {
        next = Math.min(2, prev + 1);
      }
    } else if (branchId === 'lightning_fear') {
      // Gradual 4-step: 1 (storm) -> 2 (fire_active) -> 3 (clumsy burn warning) -> 4 (Pyrophobia ending)
      next = Math.min(4, prev + 1);
      if (next === 4) triggeredEnding = this.episode.endings.pyrophobia;
    } else {
      // Spear/Chaos & Water/Drought: gradual 3-step (1 -> 2 -> 3 ending)
      next = Math.min(3, prev + 1);
      if (next === 3) triggeredEnding = this.episode.endings[branch.endingId];
    }

    this.branchStages[branchId] = next;
    const stageDef = branch.stages[String(next)];
    if (stageDef?.setFlags) Object.assign(this.flags, stageDef.setFlags);

    this.lastCaveArtKey = branch.caveArt;
    if (triggeredEnding) {
      this.completeEnding(triggeredEnding);
    }

    return {
      branchId,
      sideEvent: null,
      newStage: next,
      caveArtKey: branch.caveArt,
      triggeredEnding,
      spawnTribeNow,
    };
  }

  completeEnding(ending: EndingDef): void {
    this.activeEnding = ending;
    saveSystem.unlockEnding(this.episode.id, ending.id);
    if (ending.type === 'victory') {
      saveSystem.recordEpisodeBestPainted(this.episode.id, this.painted);
    }
  }

  addDeaths(count: number): void {
    this.deaths += count;
    eventBus.emit('hud:stats-changed', { painted: this.painted, deaths: this.deaths });
  }

  markTribeSpawned(): boolean {
    if (this.flags.tribe_spawned) return false;
    this.flags.tribe_spawned = true;
    return true;
  }

  getSmartHint(): string {
    const unlocked = new Set(saveSystem.getUnlockedEndings(this.episode.id));
    if (!this.flags.tribe_spawned) {
      return 'Hold & drag to frame the villager by the pond—watch the tribe arrive!';
    }
    if (this.flags.fire_active && !unlocked.has('warmth')) {
      return 'The log is burning! Someone shivering by the water would love that warmth...';
    }
    if (this.flags.fire_active && this.flags.fish_ready && !unlocked.has('feast')) {
      return 'Fresh fish on the shore AND a burning fire! Frame the fish to invent BBQ!';
    }
    if (this.flags.fish_ready && !this.flags.fire_active && !unlocked.has('feast')) {
      return 'That fish on the bank looks raw—maybe light the dry fallen log first!';
    }
    if (!unlocked.has('warmth')) {
      return 'Try framing the dry fallen log in the upper-left under this stormy sky...';
    }
    if (!unlocked.has('feast')) {
      return 'Watch the villager tossing stones on the right bank of the pond...';
    }
    if (!unlocked.has('pyrophobia')) {
      return 'What happens if you keep framing the burning log when someone gets too close?';
    }
    if (!unlocked.has('chaos')) {
      return 'Someone in the clearing carries a sharp spear—what if it goes viral?';
    }
    if (!unlocked.has('drought')) {
      return 'What happens if the tribe gets obsessed with drinking water 3 times in a row?';
    }
    return 'All 5 endings unlocked! Try framing the hut builders or a loving couple too!';
  }

  reset(): void {
    this.painted = 0;
    this.deaths = 0;
    this.flags = { ...this.episode.initialFlags };
    this.branchStages = {
      spear_chaos: 0,
      lightning_fear: 0,
      wet_warmth: 0,
      fish_cooking: 0,
      water_drought: 0,
    };
    this.activeEnding = null;
    this.capturedSketches = [];
    this.lastCaveArtKey = null;
    eventBus.emit('hud:stats-changed', { painted: 0, deaths: 0 });
  }
}
