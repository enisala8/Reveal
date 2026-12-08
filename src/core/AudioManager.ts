import { saveSystem } from './SaveSystem';
import { eventBus } from '../simulation/EventBus';

export type MusicMood = 'chill' | 'tension' | 'victory';

/**
 * Web Audio API Prehistoric Audio Engine:
 * - Warm chill kalimba/marimba pentatonic background loop + subtle brook/wind ambience
 * - Dynamic mood shifts (chill -> tension during disasters, warm major chord on victory)
 * - Full prehistoric SFX suite (slow-mo whoosh, charcoal scratch, rock etch, thunder,
 *   fire crackle, water splash, spear impact/gasp, crowd cheer/murmur, UI taps)
 * - Autoplay-compliant: starts cleanly on first user gesture and obeys Settings toggles live.
 */
class AudioManagerService {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private ambienceGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private mood: MusicMood = 'chill';
  private noteStep = 0;
  private unlocked = false;

  constructor() {
    eventBus.on('settings:changed', (settings) => {
      if (settings.music && this.unlocked) {
        this.startMusicLoop();
      } else if (!settings.music) {
        this.stopMusicLoop();
      }
    });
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

  /**
   * Called on first user pointer interaction to satisfy browser autoplay rules
   * and gently fade in the chill prehistoric soundtrack if Music is ON.
   */
  unlockAndStart(): void {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (saveSystem.getSettings().music && this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  setMood(nextMood: MusicMood): void {
    this.mood = nextMood;
    if (nextMood === 'victory') {
      this.playVictoryChord();
    }
  }

  private startMusicLoop(): void {
    const ctx = this.ensureContext();
    if (!ctx || !saveSystem.getSettings().music) return;

    if (!this.musicGain) {
      this.musicGain = ctx.createGain();
      this.musicGain.gain.setValueAtTime(0.16, ctx.currentTime);
      this.musicGain.connect(ctx.destination);
    }

    // Subtle soft brook/breeze filtered pink noise ambience
    if (!this.ambienceGain) {
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        ch[i] = (b0 + b1 + b2) * 0.35;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(520, ctx.currentTime);
      filter.Q.setValueAtTime(0.7, ctx.currentTime);

      this.ambienceGain = ctx.createGain();
      this.ambienceGain.gain.setValueAtTime(0.035, ctx.currentTime);

      src.connect(filter);
      filter.connect(this.ambienceGain);
      this.ambienceGain.connect(ctx.destination);
      src.start();
    } else {
      this.ambienceGain.gain.setTargetAtTime(0.035, ctx.currentTime, 0.25);
    }

    if (this.musicTimer !== null) return;

    // Gentle kalimba / marimba note scheduler
    const tick = () => {
      if (!saveSystem.getSettings().music || !this.ctx || !this.musicGain) return;
      this.scheduleKalimbaNote();
    };
    tick();
    this.musicTimer = window.setInterval(tick, 620);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.2);
    }
  }

  private scheduleKalimbaNote(): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;

    // D major pentatonic for chill, D minor/phrygian pulse for tension
    const chillScale = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25];
    const tensionScale = [146.83, 155.56, 174.61, 220.0, 233.08, 293.66];
    const pattern =
      this.mood === 'tension'
        ? [0, 3, 1, 0, 4, 2, 0, 1]
        : [0, 2, 3, 5, 3, 4, 2, 6, 3, 1, 2, 0];

    const scale = this.mood === 'tension' ? tensionScale : chillScale;
    const idx = pattern[this.noteStep % pattern.length];
    this.noteStep += 1;

    // Leave gentle breathing rests in chill mode
    if (this.mood === 'chill' && this.noteStep % 4 === 0 && Math.random() < 0.45) {
      return;
    }

    const freq = scale[idx % scale.length];
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = this.mood === 'tension' ? 'triangle' : 'sine';
    overtone.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overGain = this.ctx.createGain();
    overGain.gain.setValueAtTime(0.18, now);
    overGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    const peak = this.mood === 'tension' ? 0.34 : 0.24;
    const decay = this.mood === 'tension' ? 0.42 : 0.95;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, now + decay);

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(this.musicGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + decay + 0.05);
    overtone.stop(now + 0.2);
  }

  private playVictoryChord(): void {
    const ctx = this.ensureContext();
    if (!ctx || !saveSystem.getSettings().music) return;
    const now = ctx.currentTime;
    // Warm Dmaj9 ascending harp/kalimba chord
    const notes = [293.66, 369.99, 440.0, 554.37, 659.25];
    notes.forEach((f, i) => {
      const t = now + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.45);
    });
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
    // Heavy spear impact thud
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

    // Comic high gasp/scream pitch bend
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
