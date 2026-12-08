import { saveSystem } from './SaveSystem';
import { eventBus } from '../simulation/EventBus';

export type MusicMood = 'chill' | 'tense' | 'victory';

/**
 * Web Audio API Soundscape & SFX Engine:
 * - Relaxing chill prehistoric kalimba/marimba melody + soft brook/breeze ambiance
 * - Dynamic mood shifts (chill -> tense during chaos/danger -> warm chord on victory)
 * - Crisp tactile SFX for viewfinder slow-mo, charcoal sketch, cave etching, splash,
 *   thunder, fire crackle, spear impact, crowd reactions, and UI taps
 * - Directly wired to Settings Drawer Sound & Music toggles (unlocks on first tap).
 */
class AudioManagerService {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private brookNode: AudioBufferSourceNode | null = null;
  private brookGain: GainNode | null = null;
  private melodyTimer: number | null = null;
  private mood: MusicMood = 'chill';
  private stepIdx = 0;
  private initialized = false;

  // D minor pentatonic / warm prehistoric kalimba notes (Hz)
  private readonly chillNotes = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 440.0, 392.0];
  private readonly tenseNotes = [146.83, 155.56, 174.61, 146.83, 138.59, 146.83];

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => {
        this.unlockAndStart();
      };
      window.addEventListener('pointerdown', unlock, { once: true, passive: true });
      window.addEventListener('keydown', unlock, { once: true, passive: true });

      eventBus.on('settings:changed', (settings) => {
        this.applySettings(settings.sound, settings.music);
      });
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      const s = saveSystem.getSettings();
      this.musicGain.gain.value = s.music ? 0.55 : 0;
      this.sfxGain.gain.value = s.sound ? 0.85 : 0;
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlockAndStart(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.initialized) return;
    this.initialized = true;
    const s = saveSystem.getSettings();
    this.applySettings(s.sound, s.music);
    if (s.music) {
      this.startAmbientLoop();
    }
  }

  applySettings(soundOn: boolean, musicOn: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain || !this.sfxGain) return;
    const now = ctx.currentTime;
    this.sfxGain.gain.setTargetAtTime(soundOn ? 0.85 : 0, now, 0.04);
    this.musicGain.gain.setTargetAtTime(musicOn ? 0.55 : 0, now, 0.12);

    if (musicOn && this.melodyTimer === null) {
      this.startAmbientLoop();
    } else if (!musicOn && this.melodyTimer !== null) {
      this.stopAmbientLoop();
    }
  }

  setMood(nextMood: MusicMood): void {
    this.mood = nextMood;
    if (nextMood === 'victory') {
      this.playVictoryChord();
    }
  }

  private startAmbientLoop(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;

    // Gentle filtered brook/breeze ambiance
    if (!this.brookNode) {
      const dur = 3;
      const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < data.length; i += 1) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.025 * white) / 1.025;
        lastOut = data[i];
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 620;
      filter.Q.value = 0.7;

      const g = ctx.createGain();
      g.gain.value = 0.045;

      src.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      src.start();
      this.brookNode = src;
      this.brookGain = g;
    }

    if (this.melodyTimer !== null) return;
    const tick = () => {
      if (!saveSystem.getSettings().music) return;
      this.playMusicPulse();
      const delay = this.mood === 'tense' ? 520 : 1250 + Math.random() * 550;
      this.melodyTimer = window.setTimeout(tick, delay);
    };
    this.melodyTimer = window.setTimeout(tick, 400);
  }

  private stopAmbientLoop(): void {
    if (this.melodyTimer !== null) {
      window.clearTimeout(this.melodyTimer);
      this.melodyTimer = null;
    }
    if (this.brookNode) {
      try {
        this.brookNode.stop();
      } catch {
        // Ignore already stopped
      }
      this.brookNode.disconnect();
      this.brookNode = null;
    }
    if (this.brookGain) {
      this.brookGain.disconnect();
      this.brookGain = null;
    }
  }

  private playMusicPulse(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (this.mood === 'tense') {
      // Rhythmic low tribal drum + tense minor pluck
      const freq = this.tenseNotes[this.stepIdx % this.tenseNotes.length];
      this.stepIdx += 1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.16);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.24);
      return;
    }

    // Warm chill kalimba / marimba note
    const pool = this.chillNotes;
    const note = pool[(this.stepIdx + Math.floor(Math.random() * 2)) % pool.length];
    this.stepIdx += 1;

    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    harm.type = 'triangle';
    osc.frequency.setValueAtTime(note, now);
    harm.frequency.setValueAtTime(note * 2, now);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.14, now);
    harmGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.95);

    osc.connect(gain);
    harm.connect(harmGain);
    harmGain.connect(gain);
    gain.connect(this.musicGain);

    osc.start(now);
    harm.start(now);
    osc.stop(now + 1.0);
    harm.stop(now + 0.25);
  }

  private getSfxTarget(): { ctx: AudioContext; out: GainNode } | null {
    if (!saveSystem.getSettings().sound) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return null;
    return { ctx, out: this.sfxGain };
  }

  playTap(): void {
    const s = this.getSfxTarget();
    if (!s) return;
    const now = s.ctx.currentTime;
    const osc = s.ctx.createOscillator();
    const gain = s.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.055);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(s.out);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playSlowMoOpen(): void {
    const s = this.getSfxTarget();
    if (!s) return;
    const now = s.ctx.currentTime;
    const osc = s.ctx.createOscillator();
    const gain = s.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.22);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(s.out);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playCaptureScratch(): void {
    const s = this.getSfxTarget();
    if (!s) return;
    const now = s.ctx.currentTime;
    const size = Math.floor(s.ctx.sampleRate * 0.16);
    const buf = s.ctx.createBuffer(1, size, s.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (size * 0.42));
    }
    const noise = s.ctx.createBufferSource();
    noise.buffer = buf;
    const filter = s.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.Q.value = 1.7;
    const gain = s.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(s.out);
    noise.start(now);
  }

  playEtchPop(): void {
    const s = this.getSfxTarget();
    if (!s) return;
    const now = s.ctx.currentTime;
    const osc = s.ctx.createOscillator();
    const gain = s.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(s.out);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playSplash(): void {
    const s = this.getSfxTarget();
    if (!s) return;
    const now = s.ctx.currentTime;
    const size = Math.floor(s.ctx.sampleRate * 0.22);
    const buf = s.ctx.createBuffer(1, size, s.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (size * 0.35));
    }
    const src = s.ctx.createBufferSource();
    src.buffer = buf;
    const filter = s.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(360, now + 0.2);
    const gain = s.ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(s.out);
    src.start(now);
  }

  playThunder(): void {
    const s = this.getSfxTarget();
    if (!s) return;
    const now = s.ctx.currentTime;
    const size = Math.floor(s.ctx.sampleRate * 0.7);
    const buf = s.ctx.createBuffer(1, size, s.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (size * 0.38));
    }
    const src = s.ctx.createBufferSource();
    src.buffer = buf;
    const filter = s.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + 0.65);
    const gain = s.ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(s.out);
    src.start(now);
  }

  playFireCrackle(): void {
    const s = this.getSfxTarget();
    if (!s) return;
    const now = s.ctx.currentTime;
    const size = Math.floor(s.ctx.sampleRate * 0.14);
    const buf = s.ctx.createBuffer(1, size, s.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i += 1) {
      data[i] = (Math.random() < 0.08 ? Math.random() * 2 - 1 : 0) * Math.exp(-i / (size * 0.6));
    }
    const src = s.ctx.createBufferSource();
    src.buffer = buf;
    const filter = s.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const gain = s.ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(s.out);
    src.start(now);
  }

  playImpact(): void {
    const s = this.getSfxTarget();
    if (!s) return;
    const now = s.ctx.currentTime;
    // Low thud
    const thud = s.ctx.createOscillator();
    const tGain = s.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(180, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    tGain.gain.setValueAtTime(0.28, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    thud.connect(tGain);
    tGain.connect(s.out);
    thud.start(now);
    thud.stop(now + 0.17);

    // Quick cartoon yelp
    const yelp = s.ctx.createOscillator();
    const yGain = s.ctx.createGain();
    yelp.type = 'triangle';
    yelp.frequency.setValueAtTime(520, now + 0.03);
    yelp.frequency.exponentialRampToValueAtTime(280, now + 0.17);
    yGain.gain.setValueAtTime(0.11, now + 0.03);
    yGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    yelp.connect(yGain);
    yGain.connect(s.out);
    yelp.start(now + 0.03);
    yelp.stop(now + 0.2);
  }

  playCrowdReact(): void {
    const s = this.getSfxTarget();
    if (!s) return;
    const now = s.ctx.currentTime;
    [320, 410, 480].forEach((freq, i) => {
      const osc = s.ctx.createOscillator();
      const gain = s.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.04);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + i * 0.04 + 0.12);
      gain.gain.setValueAtTime(0.05, now + i * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.15);
      osc.connect(gain);
      gain.connect(s.out);
      osc.start(now + i * 0.04);
      osc.stop(now + i * 0.04 + 0.16);
    });
  }

  playVictoryChord(): void {
    const s = this.getSfxTarget();
    if (!s) return;
    const now = s.ctx.currentTime;
    const notes = [293.66, 369.99, 440.0, 587.33]; // Warm D Major chord
    notes.forEach((f, idx) => {
      const osc = s.ctx.createOscillator();
      const gain = s.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.09);
      gain.gain.setValueAtTime(0.13, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 1.1);
      osc.connect(gain);
      gain.connect(s.out);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 1.15);
    });
  }

  playDisasterSting(): void {
    const s = this.getSfxTarget();
    if (!s) return;
    const now = s.ctx.currentTime;
    const notes = [220, 207.65, 164.81]; // Descending dramatic minor sting
    notes.forEach((f, idx) => {
      const osc = s.ctx.createOscillator();
      const gain = s.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = s.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 650;
      osc.frequency.setValueAtTime(f, now + idx * 0.14);
      gain.gain.setValueAtTime(0.09, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.55);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(s.out);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.6);
    });
  }
}

export const audioManager = new AudioManagerService();
