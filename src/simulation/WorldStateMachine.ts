import { saveSystem } from '../core/SaveSystem';
import { eventBus, type CapturedSketch } from './EventBus';

export type BranchId =
  | 'spear_chaos'
  | 'lightning_fear'
  | 'wet_warmth'
  | 'fish_cooking'
  | 'water_drought';

export type EndingId = 'warmth' | 'feast' | 'chaos' | 'pyrophobia' | 'drought';

export interface BranchStageDef {
  caption: string;
  setFlags: Record<string, boolean>;
}

export interface BranchDef {
  id: BranchId;
  name: string;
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
    waypoints?: Array<{ x: number; y: number }>;
  }>;
  initialFlags: Record<string, boolean>;
  branches: Record<BranchId, BranchDef>;
  endings: Record<EndingId, EndingDef>;
}

export interface BroadcastTransition {
  branchId: BranchId | null;
  newStage: number;
  captionOverride: string | null;
  triggeredEnding: EndingDef | null;
  spawnTribeNow: boolean;
}

/**
 * Strict data-driven 5-branch State Machine for Episode 1 ("First Flame").
 * Reads all branch triggers, crossroad conditions, endings, and smart hints from ep01_first_flame.json.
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
      spear_chaos: 0,
      lightning_fear: 0,
      wet_warmth: 0,
      fish_cooking: 0,
      water_drought: 0,
    };
  }

  /**
   * Matches captured subject tags against the 5 branches, honoring the critical
   * crossroad condition (tree_burning == true + shivering_wet -> Victory 1: Warmth).
   */
  resolveBranchForTags(tags: string[]): BranchId | null {
    // Priority 1: Critical Crossroad — if tree_burning is active and shivering_wet is framed
    if (this.flags.tree_burning && tags.includes('shivering_wet')) {
      return 'wet_warmth';
    }

    // Priority 2: Roasted fish or fish on bank
    if (tags.includes('roasted_fish') || tags.includes('fish_bank')) {
      return 'fish_cooking';
    }

    // Priority 3: Spear stuck in tree
    if (tags.includes('spear_in_tree')) {
      return 'spear_chaos';
    }

    // Priority 4: Burning log (if not combined with shivering villager)
    if (tags.includes('burning_log')) {
      return 'lightning_fear';
    }

    // Standard match by primary tag order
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

  /**
   * Previews the witty context-aware caption BEFORE the card flies to the wall,
   * so SnapshotPopup shows the exact stage reaction line.
   */
  previewCaptionForTags(tags: string[]): string | null {
    const branchId = this.resolveBranchForTags(tags);
    if (!branchId) return null;

    const branch = this.episode.branches[branchId];
    const currentStage = this.branchStages[branchId];

    // Special crossroad check for Wet / Warmth
    if (branchId === 'wet_warmth') {
      if (this.flags.tree_burning) {
        return branch.stages['3']?.caption ?? null;
      }
      const next = Math.min(2, currentStage + 1);
      return branch.stages[String(next)]?.caption ?? null;
    }

    const nextStage = Math.min(3, currentStage + 1);
    return branch.stages[String(nextStage)]?.caption ?? null;
  }

  /**
   * Commits a broadcast when the snapshot card lands on the cave wall,
   * advancing the state machine and returning any triggered stage/ending transition.
   */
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
        captionOverride: null,
        triggeredEnding: null,
        spawnTribeNow,
      };
    }

    this.activeBranch = branchId;
    const branch = this.episode.branches[branchId];
    const prevStage = this.branchStages[branchId];
    let nextStage = prevStage;
    let triggeredEnding: EndingDef | null = null;

    // Special Crossroad Rule: Wet / Warmth requires tree_burning == true to reach Stage 3 & Victory 1
    if (branchId === 'wet_warmth') {
      if (this.flags.tree_burning) {
        nextStage = 3;
        triggeredEnding = this.episode.endings[branch.endingId];
      } else {
        nextStage = Math.min(2, prevStage + 1);
      }
    } else if (branchId === 'fish_cooking' && this.flags.fish_roasted) {
      // Framing roasted fish immediately triggers Victory 2 (Feast)
      nextStage = 3;
      triggeredEnding = this.episode.endings[branch.endingId];
    } else {
      nextStage = Math.min(3, prevStage + 1);
      if (nextStage === 3) {
        triggeredEnding = this.episode.endings[branch.endingId];
      }
    }

    this.branchStages[branchId] = nextStage;
    const stageDef = branch.stages[String(nextStage)];
    if (stageDef?.setFlags) {
      Object.assign(this.flags, stageDef.setFlags);
    }

    if (triggeredEnding) {
      this.completeEnding(triggeredEnding);
    }

    return {
      branchId,
      newStage: nextStage,
      captionOverride: stageDef?.caption ?? null,
      triggeredEnding,
      spawnTribeNow,
    };
  }

  /**
   * Auto-advances fish_cooking Stage 2 -> Stage 3 after the 5-second lightning timer.
   */
  triggerFishLightningRoast(): void {
    if (this.activeEnding) return;
    if (this.branchStages.fish_cooking < 3 && this.flags.fish_on_bank) {
      this.flags.fish_roasted = true;
      this.branchStages.fish_cooking = 3;
    }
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

  /**
   * Smart Hint System (GDD Section 6): reads live world flags & unlocked endings
   * to display a subtle, non-spoiler clue in the minimalist off-white bubble.
   */
  getSmartHint(): string {
    const unlocked = new Set(saveSystem.getUnlockedEndings(this.episode.id));

    if (!this.flags.tribe_spawned) {
      return 'Hold & drag to frame the villager by the pond—watch how the tribe reacts!';
    }

    // Critical Crossroad Hint
    if (this.flags.tree_burning && !unlocked.has('warmth')) {
      return 'Someone shivering by the water might appreciate a little warmth...';
    }

    if (this.flags.fish_roasted && !unlocked.has('feast')) {
      return 'That sizzling roasted fish smells incredible. Frame it for the tribe!';
    }

    if (this.flags.fish_on_bank && !unlocked.has('feast')) {
      return 'Keep an eye on that fish on the bank—the sky is rumbling...';
    }

    if (this.branchStages.water_drought >= 2 && !unlocked.has('drought')) {
      return 'Half the tribe is gulping down the pond—one more push might drain it dry...';
    }

    if (this.branchStages.spear_chaos >= 2 && !unlocked.has('chaos')) {
      return 'That spear stuck in the tree looks dangerously tempting to pull out...';
    }

    if (!unlocked.has('warmth')) {
      return 'The dry fallen log in the upper-left looks ready for a spark from the sky...';
    }

    if (!unlocked.has('feast')) {
      return 'A villager on the right bank is tossing stones toward the pond fish...';
    }

    if (!unlocked.has('chaos')) {
      return 'Someone near the trees found a sharp stick. What if it goes viral?';
    }

    if (!unlocked.has('pyrophobia')) {
      return 'What happens if a burning log gets too much attention without warmth?';
    }

    if (!unlocked.has('drought')) {
      return 'What if everyone gets obsessed with drinking from the pond at once?';
    }

    return 'All 5 Episode 1 endings unlocked! Experiment freely with every branch.';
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
    this.activeBranch = null;
    this.activeEnding = null;
    this.capturedSketches = [];
    eventBus.emit('hud:stats-changed', {
      painted: this.painted,
      deaths: this.deaths,
    });
  }
}
