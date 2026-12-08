import type { SettingsState } from '../simulation/EventBus';

export interface ActiveSessionSave {
  episodeId: string;
  painted: number;
  deaths: number;
  flags: Record<string, boolean>;
  branchStages: Record<string, number>;
  activeBranch: string | null;
  pondDryLevel: number;
  hutProgress: number;
  fireActiveOnLog: boolean;
  spearStuckInTree: boolean;
  fishState: 'none' | 'floating' | 'bank' | 'roasted';
  lastWallDataUrl: string | null;
  savedAt: number;
}

export interface SaveData {
  settings: SettingsState;
  totalPainted: number;
  unlockedEndings: Record<string, string[]>;
  bestPaintedByEpisode: Record<string, number>;
}

const STORAGE_KEY = 'chronicles_of_humanity_save_v2';
const SESSION_KEY = 'chronicles_of_humanity_session_v1';

const DEFAULT_SAVE: SaveData = {
  settings: {
    sound: true,
    music: true,
    haptics: true,
  },
  totalPainted: 0,
  unlockedEndings: {},
  bestPaintedByEpisode: {},
};

const VALID_EP01_ENDINGS = new Set([
  'children_of_fire',
  'first_village',
  'taboo_of_dark',
  'first_war',
  'great_drought',
]);

class SaveSystemManager {
  private cache: SaveData;

  constructor() {
    this.cache = this.load();
  }

  load(): SaveData {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_SAVE);
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      return {
        settings: {
          sound: parsed.settings?.sound ?? true,
          music: parsed.settings?.music ?? true,
          haptics: parsed.settings?.haptics ?? true,
        },
        totalPainted: parsed.totalPainted ?? 0,
        unlockedEndings:
          parsed.unlockedEndings && typeof parsed.unlockedEndings === 'object'
            ? parsed.unlockedEndings
            : {},
        bestPaintedByEpisode: parsed.bestPaintedByEpisode ?? {},
      };
    } catch {
      return structuredClone(DEFAULT_SAVE);
    }
  }

  getData(): SaveData {
    return this.cache;
  }

  getSettings(): SettingsState {
    return { ...this.cache.settings };
  }

  updateSettings(partial: Partial<SettingsState>): SettingsState {
    this.cache.settings = { ...this.cache.settings, ...partial };
    this.persist();
    return this.getSettings();
  }

  incrementTotalPainted(): void {
    this.cache.totalPainted += 1;
    this.persist();
  }

  unlockEnding(episodeId: string, endingId: string): string[] {
    const list = this.cache.unlockedEndings[episodeId] ?? [];
    if (!list.includes(endingId)) {
      list.push(endingId);
      this.cache.unlockedEndings[episodeId] = list;
      this.persist();
    }
    return [...list];
  }

  getUnlockedEndings(episodeId: string): string[] {
    const raw = this.cache.unlockedEndings[episodeId] ?? [];
    if (episodeId === 'ep01_first_flame') {
      return raw.filter((id) => VALID_EP01_ENDINGS.has(id));
    }
    return [...raw];
  }

  recordEpisodeBestPainted(episodeId: string, painted: number): void {
    const prev = this.cache.bestPaintedByEpisode[episodeId];
    if (prev === undefined || painted < prev) {
      this.cache.bestPaintedByEpisode[episodeId] = painted;
      this.persist();
    }
  }

  /**
   * Metro Auto-Save: persists active run state on every snapshot & every 5 seconds.
   */
  saveActiveSession(session: ActiveSessionSave): void {
    try {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage quota errors
    }
  }

  loadActiveSession(episodeId: string): ActiveSessionSave | null {
    try {
      const raw = window.localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as ActiveSessionSave;
      if (!parsed || parsed.episodeId !== episodeId) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  /**
   * Called on Restart: clears ONLY the active run, preserving unlocked endings & settings.
   */
  clearActiveSession(): void {
    try {
      window.localStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore
    }
  }

  private persist(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.cache));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export const saveSystem = new SaveSystemManager();
