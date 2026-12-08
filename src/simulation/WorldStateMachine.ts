import { saveSystem, type ActiveSessionSave } from '../core/SaveSystem';
import { eventBus, type CapturedSketch } from './EventBus';

export type BranchId =
  | 'children_of_fire'
  | 'taboo_of_dark'
  | 'first_war'
  | 'first_village'
  | 'great_drought';

export type EndingId =
  | 'children_of_fire'
  | 'first_village'
  | 'taboo_of_dark'
  | 'first_war'
  | 'great_drought';

export interface BranchStageDef {
  caption: string;
  setFlags: Record<string, boolean>;
}

export interface BranchDef {
  id: BranchId;
  name: string;
  triggerTags: string[];
  endingId: EndingId;
  countersBranch?: BranchId;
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
  tooltip: {
    heading: string;
    description: string;
    goal: string;
  };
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
  newStage: number;
  pivotedFrom: BranchId | null;
  captionOverride: string | null;
  triggeredEnding: EndingDef | null;
  spawnTribeNow: boolean;
}

export const MAX_ACTS = 4;

/**
 * 4-Act Branching Cultural Waves State Machine:
 * - 5 Cultural Paths progressing through 4 distinct Acts (Spark -> Viral Spread -> Turning Point -> Climax)
 * - Counter-culture Pivot: framing peaceful/warm waves reverses early anger/fire-fear waves
 * - Full Metro Auto-Save export/restore support
 */
export class WorldStateMachine {
  public readonly episode: EpisodeConfig;
  public painted = 0;
  public deaths = 0;
  public flags: Record<string, boolean>;
  public branchStages: Record<BranchId, number>;
  public activeBranch: BranchId | null = null;
  public activeEnding: EndingDef | null = null;
  public capturedSketches: CapturedSketch[] = [];

  constructor(episode: EpisodeConfig) {
    this.episode = episode;
    this.flags = { ...episode.initialFlags };
    this.branchStages = {
      children_of_fire: 0,
      taboo_of_dark: 0,
      first_war: 0,
      first_village: 0,
      great_drought: 0,
    };
  }

  resolveBranchForTags(tags: string[]): BranchId | null {
    if (tags.length === 0) return null;

    // Priority matches for specific visible props & clear actions
    if (tags.includes('roasted_fish') || tags.includes('fish_bank') || tags.includes('shivering_wet')) {
      return 'children_of_fire';
    }
    if (tags.includes('burning_log')) {
      // If fire fear is already active, framing the burning log escalates fear; otherwise warmth!
      return this.branchStages.taboo_of_dark > this.branchStages.children_of_fire
        ? 'taboo_of_dark'
        : 'children_of_fire';
    }
    if (tags.includes('hut_builder') || tags.includes('in_love')) {
      return 'first_village';
    }
    if (tags.includes('spear_in_tree') || tags.includes('spear_hunter')) {
      return 'first_war';
    }
    if (tags.includes('water_drinker')) {
      return 'great_drought';
    }

    const branches = Object.values(this.episode.branches);
    for (const tag of tags) {
      for (const branch of branches) {
        if (branch.triggerTags.includes(tag)) {
          return branch.id;
        }
      }
    }
    return null;
  }

  previewCaptionForTags(tags: string[]): string | null {
    const branchId = this.resolveBranchForTags(tags);
    if (!branchId) return null;

    const branch = this.episode.branches[branchId];
    const nextStage = Math.min(MAX_ACTS, this.branchStages[branchId] + 1);
    return branch.stages[String(nextStage)]?.caption ?? null;
  }

  applyBroadcast(sketch: CapturedSketch, capturedTags: string[]): BroadcastTransition {
    this.painted += 1;
    this.capturedSketches.unshift(sketch);
    if (this.capturedSketches.length > 16) {
      this.capturedSketches.pop();
    }

    const spawnTribeNow = !this.flags.tribe_spawned;
    if (spawnTribeNow) {
      this.flags.tribe_spawned = true;
    }

    eventBus.emit('hud:stats-changed', {
      painted: this.painted,
      deaths: this.deaths,
    });

    if (this.activeEnding) {
      return {
        branchId: null,
        newStage: 0,
        pivotedFrom: null,
        captionOverride: null,
        triggeredEnding: null,
        spawnTribeNow,
      };
    }

    const branchId = this.resolveBranchForTags(capturedTags);
    if (!branchId) {
      return {
        branchId: null,
        newStage: 0,
        pivotedFrom: null,
        captionOverride: null,
        triggeredEnding: null,
        spawnTribeNow,
      };
    }

    const branch = this.episode.branches[branchId];
    let pivotedFrom: BranchId | null = null;

    // Counter-Culture Pivot: framing a counter-branch at Act 1-3 pulls back the opposing disaster wave!
    if (branch.countersBranch) {
      const opposed = branch.countersBranch;
      if (this.branchStages[opposed] > 0 && this.branchStages[opposed] < MAX_ACTS) {
        this.branchStages[opposed] -= 1;
        pivotedFrom = opposed;
      }
    }

    this.activeBranch = branchId;
    const nextStage = Math.min(MAX_ACTS, this.branchStages[branchId] + 1);
    this.branchStages[branchId] = nextStage;

    const stageDef = branch.stages[String(nextStage)];
    if (stageDef?.setFlags) {
      Object.assign(this.flags, stageDef.setFlags);
    }

    let triggeredEnding: EndingDef | null = null;
    if (nextStage === MAX_ACTS) {
      triggeredEnding = this.episode.endings[branch.endingId];
      this.completeEnding(triggeredEnding);
    }

    return {
      branchId,
      newStage: nextStage,
      pivotedFrom,
      captionOverride: stageDef?.caption ?? null,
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
    eventBus.emit('hud:stats-changed', {
      painted: this.painted,
      deaths: this.deaths,
    });
  }

  markTribeSpawned(): boolean {
    if (this.flags.tribe_spawned) return false;
    this.flags.tribe_spawned = true;
    return true;
  }

  restoreFromSession(saved: ActiveSessionSave): void {
    this.painted = saved.painted ?? 0;
    this.deaths = saved.deaths ?? 0;
    this.flags = { ...this.episode.initialFlags, ...(saved.flags ?? {}) };
    this.branchStages = {
      children_of_fire: saved.branchStages?.children_of_fire ?? 0,
      taboo_of_dark: saved.branchStages?.taboo_of_dark ?? 0,
      first_war: saved.branchStages?.first_war ?? 0,
      first_village: saved.branchStages?.first_village ?? 0,
      great_drought: saved.branchStages?.great_drought ?? 0,
    };
    this.activeBranch = (saved.activeBranch as BranchId | null) ?? null;
    this.activeEnding = null;
    eventBus.emit('hud:stats-changed', {
      painted: this.painted,
      deaths: this.deaths,
    });
  }

  getSmartHint(): string {
    const unlocked = new Set(saveSystem.getUnlockedEndings(this.episode.id));

    if (this.branchStages.first_war > 0 && this.branchStages.first_war < 3 && !unlocked.has('first_village')) {
      return 'Anger is rising—frame hut builders, berry sharing, or love to pivot toward peace!';
    }
    if (this.flags.tree_burning && !unlocked.has('children_of_fire')) {
      return 'The log is glowing! Frame the warmth, shivering villager, or pond fisher to spark fire love.';
    }
    if (!unlocked.has('first_village')) {
      return 'Try framing the hut builders in the lower-right meadow or two villagers chatting warmly!';
    }
    if (!unlocked.has('children_of_fire')) {
      return 'Watch for lightning on the fallen log—frame warmth or fishing to inspire Children of the Flame.';
    }
    if (!unlocked.has('great_drought')) {
      return 'Frame drinking villagers 3 times in a row to see what viral hydration does to the pond...';
    }
    if (!unlocked.has('first_war')) {
      return 'What happens if you keep broadcasting spear-waving hunters to the tribe?';
    }
    if (!unlocked.has('taboo_of_dark')) {
      return 'Frame villagers staring fearfully at the dry log to spread a taboo against fire...';
    }
    return 'All 5 Episode 1 cultural endings unlocked! Pivot between waves freely.';
  }

  reset(): void {
    this.painted = 0;
    this.deaths = 0;
    this.flags = { ...this.episode.initialFlags };
    this.branchStages = {
      children_of_fire: 0,
      taboo_of_dark: 0,
      first_war: 0,
      first_village: 0,
      great_drought: 0,
    };
    this.activeBranch = null;
    this.activeEnding = null;
    this.capturedSketches = [];
    eventBus.emit('hud:stats-changed', {
      painted: this.painted,
      deaths: this.deaths,
    });
  }
}
