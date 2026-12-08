import { saveSystem } from './SaveSystem';
import { eventBus } from '../simulation/EventBus';

export type MusicMood = 'chill' | 'tension' | 'victory';

const TRACK_URLS: Record<MusicMood, string> = {
  chill: './assets/audio/bgm_chill.mp3',
  tension: './assets/audio/bgm_tension.mp3',
  victory: './assets/audio/bgm_victory.mp3',
};

const TARGET_VOLUME: Record<MusicMood, number> = {
  chill: 0.38,
  tension: 0.42,
  victory: 0.45,
};

/**
 * Real Instrumental CC0 MP3 Crossfade Music Engine + Prehistoric SFX:
 * - Streams real CC0 MP3 tracks from `public/assets/audio/` with smooth 1.2s crossfades
 * - Zero robotic synthesizer music
 * - Autoplay-compliant: unlocks cleanly on first user interaction
 * - Live wired to Settings Drawer `Sound` and `Music` toggles.
 */
class AudioManagerService {
  private ctx: AudioContext | null = null;
  private tracks: Partial<Record<MusicMood, HTMLAudioElement>> = {};
  private currentMood: MusicMood = 'chill';
  private fadeIntervals: Partial<Record<MusicMood, number>> = {};
  private unlocked = false;

  constructor() {
    eventBus.on('settings:changed', (settings) => {
      if (settings.music && this.unlocked) {
        this.fadeToMood(this.currentMood);
      } else if (!settings.music) {
        this.fadeOutAllMusic();
      }
    });
  }

  private getOrCreateTrack(mood: MusicMood): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    let el = this.tracks[mood];
    if (!el) {
      el = new Audio(TRACK_URLS[mood]);
      el.loop = mood !== 'victory';
      el.preload = 'auto';
      el.volume = 0;
      this.tracks[mood] = el;
    }
    return el;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlockAndStart(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    this.ensureContext();
    if (saveSystem.getSettings().music) {
      this.fadeToMood(this.currentMood);
    }
  }

  setMood(nextMood: MusicMood): void {
    const changed = this.currentMood !== nextMood;
    this.currentMood = nextMood;
    if (!this.unlocked || !saveSystem.getSettings().music) return;
    if (changed || nextMood === 'victory') {
      this.fadeToMood(nextMood);
    }
  }

  private fadeTrack(mood: MusicMood, targetVol: number, durationMs = 1100): void {
    const el = this.getOrCreateTrack(mood);
    if (!el) return;

    const prevInt = this.fadeIntervals[mood];
    if (prevInt !== undefined) {
      window.clearInterval(prevInt);
      delete this.fadeIntervals[mood];
    }

    if (targetVol > 0) {
      if (mood === 'victory') {
        el.currentTime = 0;
      }
      if (el.paused) {
        void el.play().catch(() => {});
      }
    }

    const startVol = el.volume;
    const steps = 22;
    const stepMs = Math.max(20, Math.round(durationMs / steps));
    let step = 0;

    this.fadeIntervals[mood] = window.setInterval(() => {
      step += 1;
      const t = Math.min(1, step / steps);
      el.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * t));
      if (t >= 1) {
        window.clearInterval(this.fadeIntervals[mood]);
        delete this.fadeIntervals[mood];
        if (targetVol <= 0.001) {
          el.pause();
        }
      }
    }, stepMs);
  }

  private fadeToMood(activeMood: MusicMood): void {
    const moods: MusicMood[] = ['chill', 'tension', 'victory'];
    for (const m of moods) {
      if (m === activeMood) {
        this.fadeTrack(m, TARGET_VOLUME[m], 1100);
      } else if (this.tracks[m]) {
        this.fadeTrack(m, 0, 900);
      }
    }
  }

  private fadeOutAllMusic(): void {
    const moods: MusicMood[] = ['chill', 'tension', 'victory'];
    for (const m of moods) {
      if (this.tracks[m]) {
        this.fadeTrack(m, 0, 450);
      }
    }
  }

  private sfxCtx(): AudioContext | null {
    if (!saveSystem.getSettings().sound) return null;
    return this.ensureContext();
  }

  playTap(): void {
    const ctx = this.sfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.055);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playSlowMoWhoosh(): void {
    const ctx = this.sfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.22);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playCaptureScratch(): void {
    const ctx = this.sfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.16);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.45));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1550, now);
    filter.Q.setValueAtTime(1.6, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  playEtchPop(): void {
    const ctx = this.sfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.11);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playThunder(): void {
    const ctx = this.sfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.75);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);
    lp.frequency.exponentialRampToValueAtTime(95, now + 0.7);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.74);

    noise.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  playFireCrackle(): void {
    const ctx = this.sfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let k = 0; k < 4; k += 1) {
      const t = now + k * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(600 + Math.random() * 900, t);
      gain.gain.setValueAtTime(0.04, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.05);
    }
  }

  playWaterSplash(): void {
    const ctx = this.sfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.22);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.4));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900, now);
    bp.frequency.exponentialRampToValueAtTime(1900, now + 0.18);
    bp.Q.setValueAtTime(2.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  playImpactAndGasp(): void {
    const ctx = this.sfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(145, now);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    thudGain.gain.setValueAtTime(0.24, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thud.connect(thudGain);
    thudGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.19);

    const gasp = ctx.createOscillator();
    const gaspGain = ctx.createGain();
    gasp.type = 'triangle';
    gasp.frequency.setValueAtTime(420, now + 0.06);
    gasp.frequency.exponentialRampToValueAtTime(740, now + 0.17);
    gasp.frequency.exponentialRampToValueAtTime(520, now + 0.28);
    gaspGain.gain.setValueAtTime(0.09, now + 0.06);
    gaspGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    gasp.connect(gaspGain);
    gaspGain.connect(ctx.destination);
    gasp.start(now + 0.06);
    gasp.stop(now + 0.31);
  }

  playCrowdReaction(cheer: boolean): void {
    const ctx = this.sfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = cheer ? [392, 493.88, 587.33] : [310, 275];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.07, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }
}

export const audioManager = new AudioManagerService();
