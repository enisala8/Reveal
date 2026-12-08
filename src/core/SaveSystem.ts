import type { SettingsState } from '../simulation/EventBus';

export interface SaveData {
  settings: SettingsState;
  totalPainted: number;
  unlockedEndings: string[];
  bestPaintedByEpisode: Record<string, number>;
}

const STORAGE_KEY = 'chronicles_of_humanity_save_v1';

const DEFAULT_SAVE: SaveData = {
  settings: {
    sound: true,
    music: true,
    haptics: true,
  },
  totalPainted: 0,
  unlockedEndings: [],
  bestPaintedByEpisode: {},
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
        unlockedEndings: Array.isArray(parsed.unlockedEndings) ? parsed.unlockedEndings : [],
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

  private persist(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.cache));
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }
}

export const saveSystem = new SaveSystemManager();
