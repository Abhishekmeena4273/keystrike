import type { CommandId, SoundPreset } from '../core/types';
import type { TypedEventBus } from '../core/events';
import { SWITCH_PROFILE_MAP, type SwitchProfileId } from './switchProfiles';

// C-major/minor pentatonic climbing scale for addictive combo flow
const PENTATONIC_HZ = [
  261.63, 293.66, 329.63, 392.0, 440.0,
  523.25, 587.33, 659.25, 783.99, 880.0,
  1046.5, 1174.66, 1318.51,
];

const PULSE_BASS_NOTES = [65.41, 65.41, 77.78, 87.31, 65.41, 98.0, 77.78, 58.27];

export class SynthAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private preset: SoundPreset = 'thock_synth';
  private switchProfile: SwitchProfileId = 'thock';
  private musicEnabled = false;
  private pulseAccum = 0;
  private pulseStep = 0;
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

  setSwitchProfile(profile: SwitchProfileId): void {
    this.switchProfile = profile;
    if (this.preset !== 'mute') {
      this.ensureCtx();
      this.playThock(1.0);
    }
  }

  getSwitchProfile(): SwitchProfileId {
    return this.switchProfile;
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
  }

  tickMusic(dt: number, playing: boolean, streakMult: number, isBoss: boolean): void {
    if (!this.musicEnabled || !playing || this.preset !== 'thock_synth') return;
    const tempoSec = Math.max(0.22, (isBoss ? 0.3 : 0.42) - (streakMult - 1) * 0.02);
    this.pulseAccum += dt;
    if (this.pulseAccum >= tempoSec) {
      this.pulseAccum = 0;
      this.playPulseBeat(isBoss, streakMult);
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
        this.playKillBoom(
          enemy.kind === 'boss'
            ? 'boss'
            : enemy.kind === 'risk'
            ? 'risk'
            : enemy.kind === 'brute' || enemy.kind === 'juggernaut'
            ? 'brute'
            : 'normal',
          doubleKill
        );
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
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

  private playPulseBeat(isBoss: boolean, streakMult: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const hz = PULSE_BASS_NOTES[this.pulseStep % PULSE_BASS_NOTES.length] * (isBoss ? 1.12 : 1.0);
    this.pulseStep++;

    const osc = ctx.createOscillator();
    osc.type = isBoss ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(hz, t);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220 + streakMult * 65, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(isBoss ? 0.05 : 0.036, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    osc.connect(lp).connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.21);
  }

  private playThock(gainScale = 1.0): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.noiseBuffer) return;
    const prof = SWITCH_PROFILE_MAP[this.switchProfile] ?? SWITCH_PROFILE_MAP.thock;
    const t = ctx.currentTime;
    const pitchJitter = 0.94 + Math.random() * 0.12;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(prof.clickFreq * pitchJitter, t);
    bp.Q.setValueAtTime(prof.clickQ, t);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(prof.clickGain * gainScale, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + prof.clickDur);
    noise.connect(bp).connect(ng).connect(ctx.destination);
    noise.start(t);
    noise.stop(t + prof.clickDur + 0.006);

    const osc = ctx.createOscillator();
    osc.type = prof.bodyWave;
    osc.frequency.setValueAtTime(prof.bodyStartHz * pitchJitter, t);
    osc.frequency.exponentialRampToValueAtTime(prof.bodyEndHz * pitchJitter, t + prof.bodyDur);
    const og = ctx.createGain();
    og.gain.setValueAtTime(prof.bodyGain * gainScale, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + prof.bodyDur + 0.005);
    osc.connect(og).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + prof.bodyDur + 0.01);
  }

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

    if (id === 'nova' || id === 'pulse') {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(id === 'pulse' ? 2400 : 3200, t);
      lp.frequency.exponentialRampToValueAtTime(140, t + (id === 'pulse' ? 0.16 : 0.25));
      const g = ctx.createGain();
      g.gain.setValueAtTime(id === 'pulse' ? 0.14 : 0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      n.connect(lp).connect(g).connect(ctx.destination);
      n.start(t);
      n.stop(t + 0.28);
    } else if (id === 'ice' || id === 'time') {
      const notes = id === 'time' ? [440, 349.23, 261.63] : [1046.5, 1318.5, 1567.98];
      notes.forEach((hz, i) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(hz, t + i * 0.04);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.06, t + i * 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.04 + 0.35);
        o.connect(g).connect(ctx.destination);
        o.start(t + i * 0.04);
        o.stop(t + i * 0.04 + 0.36);
      });
    } else if (id === 'zap' || id === 'dash') {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(id === 'dash' ? 920 : 1400, t);
      o.frequency.exponentialRampToValueAtTime(id === 'dash' ? 240 : 120, t + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.18);
    } else if (id === 'mark') {
      [587.33, 880, 1174.66].forEach((hz, i) => {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(hz, t + i * 0.035);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.07, t + i * 0.035);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.035 + 0.18);
        o.connect(g).connect(ctx.destination);
        o.start(t + i * 0.035);
        o.stop(t + i * 0.035 + 0.2);
      });
    } else {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(id === 'heal' ? 392 : id === 'over' ? 220 : 587, t);
      o.frequency.exponentialRampToValueAtTime(id === 'heal' ? 784 : 880, t + 0.22);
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
