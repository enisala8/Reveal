import type { SettingsState } from '../simulation/EventBus';

export interface EpisodeSessionSave {
  episodeId: string;
  painted: number;
  deaths: number;
  branchStages: Record<string, number>;
  flags: Record<string, boolean>;
  pondDryLevel: number;
  hutStage: number;
  fishState: 'none' | 'floating' | 'bank' | 'roasted';
  lastCaveArtKey: string | null;
  savedAt: number;
}

export interface SaveData {
  settings: SettingsState;
  totalPainted: number;
  unlockedEndings: Record<string, string[]>;
  bestPaintedByEpisode: Record<string, number>;
  activeSession: EpisodeSessionSave | null;
}

const STORAGE_KEY = 'chronicles_of_humanity_save_v3';

const DEFAULT_SAVE: SaveData = {
  settings: {
    sound: true,
    music: true,
    haptics: true,
  },
  totalPainted: 0,
  unlockedEndings: {},
  bestPaintedByEpisode: {},
  activeSession: null,
};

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
        activeSession: parsed.activeSession ?? null,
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
    return [...(this.cache.unlockedEndings[episodeId] ?? [])];
  }

  recordEpisodeBestPainted(episodeId: string, painted: number): void {
    const prev = this.cache.bestPaintedByEpisode[episodeId];
    if (prev === undefined || painted < prev) {
      this.cache.bestPaintedByEpisode[episodeId] = painted;
      this.persist();
    }
  }

  saveSession(session: EpisodeSessionSave): void {
    this.cache.activeSession = session;
    this.persist();
  }

  getSession(episodeId: string): EpisodeSessionSave | null {
    if (this.cache.activeSession && this.cache.activeSession.episodeId === episodeId) {
      return this.cache.activeSession;
    }
    return null;
  }

  clearSession(): void {
    this.cache.activeSession = null;
    this.persist();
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
