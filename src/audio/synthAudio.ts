import type { CommandId, SoundPreset } from '../core/types';
import type { TypedEventBus } from '../core/events';

// C-major/minor pentatonic climbing scale for addictive combo flow
const PENTATONIC_HZ = [
  261.63, 293.66, 329.63, 392.0, 440.0,
  523.25, 587.33, 659.25, 783.99, 880.0,
  1046.5, 1174.66, 1318.51,
];

export class SynthAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private preset: SoundPreset = 'thock_synth';
  private unsubs: Array<() => void> = [];

  constructor(private bus: TypedEventBus, preset: SoundPreset = 'thock_synth') {
    this.preset = preset;
    this.bindEvents();
  }

  setPreset(preset: SoundPreset): void {
    this.preset = preset;
    if (preset !== 'mute') {
      this.ensureCtx();
      this.playThock(1.0);
    }
  }

  getPreset(): SoundPreset {
    return this.preset;
  }

  unlock(): void {
    if (this.preset !== 'mute') {
      this.ensureCtx();
    }
  }

  destroy(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  private bindEvents(): void {
    this.unsubs.push(
      this.bus.on('key:hit', ({ streak, killed }) => {
        if (this.preset === 'mute') return;
        this.playThock(1.0);
        if (this.preset === 'thock_synth' && !killed) {
          this.playComboPluck(streak);
        }
      }),
      this.bus.on('key:typo', ({ absorbedByLatch }) => {
        if (this.preset === 'mute') return;
        if (absorbedByLatch) {
          this.playLatchPing();
        } else {
          this.playTypoClunk();
        }
      }),
      this.bus.on('enemy:kill', ({ enemy, doubleKill }) => {
        if (this.preset === 'mute') return;
        if (this.preset === 'thock_only') {
          this.playThock(1.35);
          return;
        }
        this.playKillBoom(enemy.kind === 'boss' ? 'boss' : enemy.kind === 'risk' ? 'risk' : enemy.kind === 'brute' ? 'brute' : 'normal', doubleKill);
      }),
      this.bus.on('command:cast', ({ id }) => {
        if (this.preset === 'mute') return;
        if (this.preset === 'thock_only') {
          this.playThock(1.4);
          return;
        }
        this.playCommandCast(id);
      }),
      this.bus.on('command:fail', () => {
        if (this.preset === 'mute') return;
        this.playTypoClunk(0.45);
      }),
      this.bus.on('enemy:hitCore', () => {
        if (this.preset === 'mute') return;
        this.playCoreHit();
      }),
      this.bus.on('wave:clear', () => {
        if (this.preset !== 'thock_synth') return;
        this.playWaveClearFanfare();
      }),
      this.bus.on('boss:phase', () => {
        if (this.preset !== 'thock_synth') return;
        this.playBossPhaseShift();
      }),
      this.bus.on('weapon:fire', () => {
        if (this.preset !== 'thock_synth') return;
        this.playWeaponTick();
      })
    );
  }

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Satisfying lubed mechanical switch "thock" with subtle random pitch variation. */
  private playThock(gainScale = 1.0): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    const pitchJitter = 0.94 + Math.random() * 0.12;

    // 1. Crisp switch click transient (filtered noise burst)
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800 * pitchJitter, t);
    bp.Q.setValueAtTime(2.4, t);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.11 * gainScale, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.016);
    noise.connect(bp).connect(ng).connect(ctx.destination);
    noise.start(t);
    noise.stop(t + 0.02);

    // 2. Warm bottom-out body resonance ("thock")
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195 * pitchJitter, t);
    osc.frequency.exponentialRampToValueAtTime(86 * pitchJitter, t + 0.032);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.14 * gainScale, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.036);
    osc.connect(og).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  /** Delicate pentatonic synth chime climbing smoothly with streak. */
  private playComboPluck(streak: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const idx = Math.min(PENTATONIC_HZ.length - 1, Math.floor(streak / 2));
    const freq = PENTATONIC_HZ[idx];

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.045, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  /** Meaty bass drop + harmonic sparkle on enemy kills. */
  private playKillBoom(tier: 'normal' | 'brute' | 'risk' | 'boss', doubleKill: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    const startHz = tier === 'boss' ? 150 : tier === 'brute' ? 125 : 108;
    const dur = tier === 'boss' ? 0.42 : tier === 'risk' ? 0.24 : 0.14;
    sub.frequency.setValueAtTime(startHz, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + dur);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(tier === 'boss' ? 0.26 : 0.16, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + dur);
    sub.connect(sg).connect(ctx.destination);
    sub.start(t);
    sub.stop(t + dur + 0.02);

    // Extra chord shimmer on Risk/Gold, Double Kill, or Boss kill
    if (tier === 'risk' || tier === 'boss' || doubleKill) {
      const notes = tier === 'boss' ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 783.99, 1046.5];
      notes.forEach((hz, i) => {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(hz, t + i * 0.045);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.065, t + i * 0.045);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.22);
        o.connect(g).connect(ctx.destination);
        o.start(t + i * 0.045);
        o.stop(t + i * 0.045 + 0.24);
      });
    }
  }

  /** Distinct dissonant mechanical clunk on Hardcore Typo. */
  private playTypoClunk(gainScale = 1.0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;

    for (const hz of [94, 103]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(hz, t);
      o.frequency.exponentialRampToValueAtTime(62, t + 0.11);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(480, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.08 * gainScale, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.connect(lp).connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.13);
    }
  }

  private playLatchPing(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(440, t);
    o.frequency.exponentialRampToValueAtTime(660, t + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.13);
  }

  private playCommandCast(id: CommandId): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    if (id === 'nova') {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3200, t);
      lp.frequency.exponentialRampToValueAtTime(140, t + 0.25);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      n.connect(lp).connect(g).connect(ctx.destination);
      n.start(t);
      n.stop(t + 0.28);
    } else if (id === 'ice') {
      [1046.5, 1318.5, 1567.98].forEach((hz, i) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(hz, t + i * 0.03);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.06, t + i * 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.03 + 0.35);
        o.connect(g).connect(ctx.destination);
        o.start(t + i * 0.03);
        o.stop(t + i * 0.03 + 0.36);
      });
    } else if (id === 'zap') {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(1400, t);
      o.frequency.exponentialRampToValueAtTime(120, t + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.18);
    } else {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(id === 'heal' ? 392 : id === 'over' ? 220 : 587, t);
      o.frequency.exponentialRampToValueAtTime(id === 'heal' ? 784 : id === 'over' ? 880 : 880, t + 0.22);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.26);
    }
  }

  private playCoreHit(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.3);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    o.connect(lp).connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.34);
  }

  private playWaveClearFanfare(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [392.0, 523.25, 659.25, 783.99];
    notes.forEach((hz, i) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(hz, t + i * 0.065);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.08, t + i * 0.065);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.065 + 0.28);
      o.connect(g).connect(ctx.destination);
      o.start(t + i * 0.065);
      o.stop(t + i * 0.065 + 0.3);
    });
  }

  private playBossPhaseShift(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(220, t + 0.22);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    o.connect(lp).connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.28);
  }

  private playWeaponTick(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(740, t);
    o.frequency.exponentialRampToValueAtTime(310, t + 0.05);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.04, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.07);
  }
}
