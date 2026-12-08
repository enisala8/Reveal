export interface CapturedSketch {
  id: string;
  dataUrl: string;
  caption: string;
  primaryTag: string;
  timestamp: number;
}

export interface SettingsState {
  sound: boolean;
  music: boolean;
  haptics: boolean;
}

export type GameEventMap = {
  'hud:stats-changed': { painted: number; deaths: number };
  'hud:toggle-tooltip': void;
  'hud:toggle-settings': void;
  'hud:restart': void;
  'hud:hint': void;
  'hud:gallery': void;
  'settings:changed': SettingsState;
  'capture:started': { x: number; y: number };
  'capture:completed': CapturedSketch;
  'broadcast:landed': CapturedSketch;
};

type Listener<T> = (payload: T) => void;

class TypedEventBus {
  private listeners = new Map<keyof GameEventMap, Set<Listener<never>>>();

  on<K extends keyof GameEventMap>(event: K, listener: Listener<GameEventMap[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener<never>);
    return () => this.off(event, listener);
  }

  off<K extends keyof GameEventMap>(event: K, listener: Listener<GameEventMap[K]>): void {
    const set = this.listeners.get(event);
    if (set) {
      set.delete(listener as Listener<never>);
    }
  }

  emit<K extends keyof GameEventMap>(
    event: K,
    ...args: GameEventMap[K] extends void ? [] : [GameEventMap[K]]
  ): void {
    const set = this.listeners.get(event);
    if (!set) return;
    const payload = args[0] as GameEventMap[K];
    for (const listener of Array.from(set)) {
      (listener as Listener<GameEventMap[K]>)(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}

export const eventBus = new TypedEventBus();
