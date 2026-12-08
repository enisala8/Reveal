import { eventBus, type CapturedSketch } from './EventBus';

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
  phase1Hints: string[];
  world: {
    width: number;
    height: number;
    playableBounds: { left: number; right: number; top: number; bottom: number };
    caveWall: { x: number; y: number; width: number; height: number; centerX: number; centerY: number };
    pond: { cx: number; cy: number; rx: number; ry: number };
    fallenLog: { cx: number; cy: number; rx: number; ry: number };
  };
  npcs: Array<{
    id: string;
    name: string;
    role: string;
    tunic: string;
    skin: string;
    hair: string;
    beard: boolean;
    x: number;
    y: number;
    behavior: 'drink' | 'shiver' | 'patrol' | 'chat' | 'wave_run';
    facing?: 'left' | 'right';
    prop: string;
    waypoints?: Array<{ x: number; y: number }>;
  }>;
  initialFlags: Record<string, boolean>;
}

/**
 * Data-driven WorldStateMachine shell for Phase 1.
 * Tracks episode stats, world flags, and recent sketches; Phase 2 hooks the 5-branch transitions here.
 */
export class WorldStateMachine {
  public readonly episode: EpisodeConfig;
  public painted = 0;
  public deaths = 0;
  public flags: Record<string, boolean>;
  public capturedSketches: CapturedSketch[] = [];
  private hintCursor = 0;

  constructor(episode: EpisodeConfig) {
    this.episode = episode;
    this.flags = { ...episode.initialFlags };
  }

  recordBroadcast(sketch: CapturedSketch): void {
    this.painted += 1;
    this.capturedSketches.unshift(sketch);
    if (this.capturedSketches.length > 16) {
      this.capturedSketches.pop();
    }
    eventBus.emit('hud:stats-changed', {
      painted: this.painted,
      deaths: this.deaths,
    });
  }

  getNextHint(): string {
    const hints = this.episode.phase1Hints;
    const hint = hints[this.hintCursor % hints.length];
    this.hintCursor += 1;
    return hint;
  }

  reset(): void {
    this.painted = 0;
    this.deaths = 0;
    this.flags = { ...this.episode.initialFlags };
    this.capturedSketches = [];
    this.hintCursor = 0;
    eventBus.emit('hud:stats-changed', {
      painted: this.painted,
      deaths: this.deaths,
    });
  }
}
