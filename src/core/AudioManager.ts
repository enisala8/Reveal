import { saveSystem } from './SaveSystem';
import { eventBus } from '../simulation/EventBus';

export type MusicMood = 'chill' | 'tension' | 'victory';

const TRACK_URLS: Record<MusicMood, string> = {
  chill: './assets/audio/bgm_chill.mp3',
  tension: './assets/audio/bgm_tension.mp3',
  victory: './assets/audio/bgm_victory.mp3',
};

const TARGET_MUSIC_VOLUME = 0.36;
const CROSSFADE_MS = 1500;

/**
 * Real Royalty-Free (CC0) MP3 Music Player with 1.5s Crossfade + Crisp SFX:
 * - Zero robotic synth music: plays real acoustic/tribal MP3 tracks from public/assets/audio/
 * - Smooth 1.5s crossfades between `chill`, `tension`, and `victory`
 * - Unlocks cleanly on first pointer interaction (autoplay-safe)
 * - Directly controlled by Settings Drawer `Sound` and `Music` toggles.
 */
class AudioManagerService {
  private tracks: Partial<Record<MusicMood, HTMLAudioElement>> = {};
  private currentMood: MusicMood = 'chill';
  private musicStarted = false;
  private fadeIntervals = new Map<HTMLAudioElement, number>();

  private sfxCtx: AudioContext | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => this.unlockAndStart();
      window.addEventListener('pointerdown', unlock, { once: true, passive: true });
      window.addEventListener('keydown', unlock, { once: true, passive: true });

      eventBus.on('settings:changed', (settings) => {
        this.applySettings(settings.music);
      });
    }
  }

  private getOrCreateTrack(mood: MusicMood): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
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

  unlockAndStart(): void {
    if (this.musicStarted) return;
    this.musicStarted = true;
    if (saveSystem.getSettings().music) {
      this.playMoodTrack(this.currentMood, 900);
    }
  }

  applySettings(musicOn: boolean): void {
    if (!musicOn) {
      for (const el of Object.values(this.tracks)) {
        if (el) this.fadeTrack(el, 0, 350, true);
      }
    } else if (this.musicStarted) {
      this.playMoodTrack(this.currentMood, 650);
    }
  }

  setMood(nextMood: MusicMood): void {
    if (this.currentMood === nextMood && this.musicStarted) return;
    this.currentMood = nextMood;
    if (!this.musicStarted || !saveSystem.getSettings().music) return;
    this.playMoodTrack(nextMood, CROSSFADE_MS);
  }

  private playMoodTrack(mood: MusicMood, fadeMs: number): void {
    const target = this.getOrCreateTrack(mood);
    if (!target) return;

    // Crossfade out other active tracks smoothly over 1.5s
    for (const [key, el] of Object.entries(this.tracks)) {
      if (el && key !== mood) {
        this.fadeTrack(el, 0, fadeMs, true);
      }
    }

    if (mood === 'victory') {
      target.currentTime = 0;
    }

    void target
      .play()
      .then(() => {
        this.fadeTrack(target, TARGET_MUSIC_VOLUME, fadeMs, false);
      })
      .catch(() => {
        // Ignore autoplay restrictions before user gesture
      });
  }

  private fadeTrack(
    el: HTMLAudioElement,
    toVol: number,
    durationMs: number,
    pauseOnZero: boolean
  ): void {
    const existing = this.fadeIntervals.get(el);
    if (existing !== undefined) {
      window.clearInterval(existing);
    }

    const fromVol = el.volume;
    const steps = Math.max(1, Math.round(durationMs / 40));
    let step = 0;

    const timer = window.setInterval(() => {
      step += 1;
      const t = Math.min(1, step / steps);
      el.volume = Math.max(0, Math.min(1, fromVol + (toVol - fromVol) * t));
      if (t >= 1) {
        window.clearInterval(timer);
        this.fadeIntervals.delete(el);
        if (pauseOnZero && toVol <= 0.001) {
          el.pause();
        }
      }
    }, 40);

    this.fadeIntervals.set(el, timer);
  }

  // --- Lightweight, realistic tactile SFX (controlled by Sound toggle) ---
  private getSfxCtx(): AudioContext | null {
    if (!saveSystem.getSettings().sound || typeof window === 'undefined') return null;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!this.sfxCtx) this.sfxCtx = new Ctx();
    if (this.sfxCtx.state === 'suspended') {
      void this.sfxCtx.resume().catch(() => {});
    }
    return this.sfxCtx;
  }

  playTap(): void {
    const ctx = this.getSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.045);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playSlowMoOpen(): void {
    const ctx = this.getSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(380, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.18);
    g.gain.setValueAtTime(0.05, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playCaptureScratch(): void {
    const ctx = this.getSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.15);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.4));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1550;
    f.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(now);
  }

  playEtchPop(): void {
    const ctx = this.getSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.1);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playSplash(): void {
    const ctx = this.getSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(880, now);
    f.frequency.exponentialRampToValueAtTime(340, now + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.13, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(now);
  }

  playThunder(): void {
    const ctx = this.getSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.65);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.36));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1200, now);
    f.frequency.exponentialRampToValueAtTime(110, now + 0.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(now);
  }

  playFireCrackle(): void {
    const ctx = this.getSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.14);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      d[i] = (Math.random() < 0.08 ? Math.random() * 2 - 1 : 0) * Math.exp(-i / (len * 0.55));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(now);
  }

  playImpact(): void {
    const ctx = this.getSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playCrowdReact(): void {
    const ctx = this.getSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [320, 410].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.04);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.16, now + i * 0.04 + 0.1);
      g.gain.setValueAtTime(0.045, now + i * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.12);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + i * 0.04);
      osc.stop(now + i * 0.04 + 0.13);
    });
  }
}

export const audioManager = new AudioManagerService();
