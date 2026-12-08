import { saveSystem } from './SaveSystem';

/**
 * Haptics abstraction. Uses navigator.vibrate on mobile web in Phase 1;
 * wired to @capacitor/haptics in Phase 4.
 */
class HapticsManagerService {
  light(): void {
    if (!saveSystem.getSettings().haptics) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(12);
    }
  }

  medium(): void {
    if (!saveSystem.getSettings().haptics) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(24);
    }
  }
}

export const hapticsManager = new HapticsManagerService();
