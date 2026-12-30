import type { TypedEventBus } from '../core/events';
import type { ActiveWeaponState, Enemy, GameSnapshot } from '../core/types';
import { CONFIG } from '../core/config';
import { getSectorBiome, type SectorBiome } from './biomes';
import { resolvePlaqueOverlaps, type PlaqueBox } from './plaqueLayout';
import { THEME_MAP, THEMES } from './themes';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface Laser {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  color: string;
  width: number;
}

interface Shockwave {
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface ScoreFloater {
  x: number;
  y: number;
  vy: number;
  text: string;
  sub?: string;
  color: string;
  life: number;
  maxLife: number;
  big: boolean;
}

interface Star {
  angle: number;
  dist: number;
  speed: number;
  size: number;
  alpha: number;
}

const MAX_PARTICLES = 240;

export class CanvasRenderer {
  private ctx: CanvasRenderingContext2D;
  private width = 1280;
  private height = 720;
  private arenaRadius = 320;
  private cx = 640;
  private cy = 360;

  private particles: Particle[] = [];
  private lasers: Laser[] = [];
  private shockwaves: Shockwave[] = [];
  private floaters: ScoreFloater[] = [];
  private stars: Star[] = [];
  private textWidthCache = new Map<string, number>();
  private typoFlash = 0;
  private time = 0;
  private fontScale = 1;
  private shakeScale = 1;
  private themeId = 'midnight';
  private unsubs: Array<() => void> = [];

  setAccessibility(opts: { fontScale?: number; shakeMode?: 'full' | 'low' | 'off'; themeId?: string }): void {
    if (opts.fontScale !== undefined) {
      this.fontScale = opts.fontScale;
      this.textWidthCache.clear();
    }
    if (opts.shakeMode !== undefined) {
      this.shakeScale = opts.shakeMode === 'off' ? 0 : opts.shakeMode === 'low' ? 0.45 : 1;
    }
    if (opts.themeId !== undefined) {
      this.themeId = opts.themeId;
    }
  }

  constructor(private canvas: HTMLCanvasElement, private bus: TypedEventBus) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas context unavailable');
    this.ctx = ctx;
    this.initStars();
    this.resize();
    this.bindEvents();
  }

  private initStars(): void {
    this.stars = [];
    for (let i = 0; i < 42; i++) {
      this.stars.push({
        angle: (i / 42) * Math.PI * 2 + Math.random() * 0.15,
        dist: 0.18 + Math.random() * 0.92,
        speed: 0.015 + Math.random() * 0.04,
        size: 1.0 + Math.random() * 1.8,
        alpha: 0.25 + Math.random() * 0.6,
      });
    }
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cx = this.width / 2;
    this.cy = this.height / 2 + 8;
    this.arenaRadius = Math.max(180, Math.min(this.width, this.height) * 0.45);
    this.textWidthCache.clear();
  }

  destroy(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
  }

  private polarToXY(angle: number, dist: number): { x: number; y: number } {
    const r = dist * this.arenaRadius;
    return {
      x: this.cx + Math.cos(angle) * r,
      y: this.cy + Math.sin(angle) * r,
    };
  }

  private measureCached(text: string, font: string): number {
    const key = `${font}|${text}`;
    let w = this.textWidthCache.get(key);
    if (w === undefined) {
      this.ctx.font = font;
      w = this.ctx.measureText(text).width;
      if (this.textWidthCache.size > 400) this.textWidthCache.clear();
      this.textWidthCache.set(key, w);
    }
    return w;
  }

  private bindEvents(): void {
    this.unsubs.push(
      this.bus.on('key:hit', ({ enemy, killed }) => {
        const pos = this.polarToXY(enemy.angle, enemy.distance);
        const color = enemy.kind === 'risk' ? '#f59e0b' : enemy.kind === 'boss' ? '#fb7185' : '#3fb950';
        this.lasers.push({
          x1: this.cx,
          y1: this.cy,
          x2: pos.x,
          y2: pos.y,
          life: killed ? 0.16 : 0.1,
          maxLife: killed ? 0.16 : 0.1,
          color,
          width: killed ? 3.5 : 2,
        });
        this.spawnBurst(pos.x, pos.y, killed ? 14 : 4, color, killed ? 190 : 95);
      }),
      this.bus.on('key:typo', ({ absorbedByLatch }) => {
        if (!absorbedByLatch) {
          this.typoFlash = 0.22;
        } else {
          this.shockwaves.push({
            radius: this.arenaRadius * 0.12,
            maxRadius: this.arenaRadius * 0.45,
            life: 0.28,
            maxLife: 0.28,
            color: '#38bdf8',
          });
        }
      }),
      this.bus.on('enemy:kill', ({ enemy }) => {
        const pos = this.polarToXY(enemy.angle, enemy.distance);
        const color =
          enemy.kind === 'boss'
            ? '#f43f5e'
            : enemy.kind === 'risk'
            ? '#f59e0b'
            : enemy.kind === 'bomber'
            ? '#fb923c'
            : enemy.kind === 'juggernaut'
            ? '#facc15'
            : enemy.kind === 'siphon'
            ? '#c084fc'
            : enemy.kind === 'brute'
            ? '#a78bfa'
            : enemy.kind === 'sprinter' || enemy.kind === 'splitter'
            ? '#38bdf8'
            : '#3fb950';
        this.spawnBurst(
          pos.x,
          pos.y,
          enemy.kind === 'boss' ? 42 : enemy.kind === 'risk' ? 24 : 16,
          color,
          enemy.kind === 'boss' ? 320 : 210
        );
      }),
      this.bus.on('weapon:fire', ({ id, targets }) => {
        const color = id === 'coil' ? '#a78bfa' : id === 'mortar' ? '#f59e0b' : '#38bdf8';
        for (const t of targets) {
          const pos = this.polarToXY(t.angle, t.distance);
          this.lasers.push({
            x1: this.cx,
            y1: this.cy,
            x2: pos.x,
            y2: pos.y,
            life: 0.24,
            maxLife: 0.24,
            color,
            width: 3,
          });
        }
      }),
      this.bus.on('fx:shockwave', ({ color, maxRadius }) => {
        this.shockwaves.push({
          radius: this.arenaRadius * 0.1,
          maxRadius: this.arenaRadius * (maxRadius ?? 0.9),
          life: 0.42,
          maxLife: 0.42,
          color,
        });
      }),
      this.bus.on('score:pop', ({ angle, distance, text, sub, color, big }) => {
        const pos = this.polarToXY(angle, distance);
        this.floaters.push({
          x: pos.x,
          y: pos.y - 16,
          vy: big ? -52 : -38,
          text,
          sub,
          color,
          life: big ? 1.15 : 0.85,
          maxLife: big ? 1.15 : 0.85,
          big: !!big,
        });
      }),
      this.bus.on('run:restart', () => {
        this.particles = [];
        this.lasers = [];
        this.shockwaves = [];
        this.floaters = [];
        this.typoFlash = 0;
      })
    );
  }

  private spawnBurst(x: number, y: number, count: number, color: string, speed: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const a = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.75) * speed;
      const life = 0.2 + Math.random() * 0.35;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life,
        maxLife: life,
        color,
        size: 1.8 + Math.random() * 3.2,
      });
    }
  }

  update(dt: number): void {
    this.time += dt;
    if (this.typoFlash > 0) this.typoFlash = Math.max(0, this.typoFlash - dt);

    for (const s of this.stars) {
      s.angle += s.speed * dt;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.lasers.length - 1; i >= 0; i--) {
      this.lasers[i].life -= dt;
      if (this.lasers[i].life <= 0) this.lasers.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life -= dt;
      const progress = 1 - Math.max(0, s.life / s.maxLife);
      s.radius = s.maxRadius * (1 - Math.pow(1 - progress, 3));
      if (s.life <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.y += f.vy * dt;
      f.vy *= 0.95;
      f.life -= dt;
      if (f.life <= 0) this.floaters.splice(i, 1);
    }
  }

  render(snap: GameSnapshot): void {
    const ctx = this.ctx;
    const biome = getSectorBiome(snap.sector);
    ctx.save();

    // Sector biome backdrop (custom theme overrides bg for full harmony!)
    const activeTheme = THEME_MAP[this.themeId] ?? THEMES[0];
    const baseBg = this.themeId === 'midnight' ? biome.bg : activeTheme.vars['--bg'];
    ctx.fillStyle = snap.iceTimer > 0 ? '#0c1622' : snap.overdriveTimer > 0 ? '#18120c' : baseBg;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle biome radial atmosphere
    const atm = ctx.createRadialGradient(
      this.cx,
      this.cy,
      this.arenaRadius * 0.1,
      this.cx,
      this.cy,
      Math.max(this.width, this.height) * 0.72
    );
    atm.addColorStop(0, `rgba(${biome.vignetteRgb}, 0.25)`);
    atm.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
    ctx.fillStyle = atm;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle directional micro-shake
    const effectiveShake = snap.shakeMag * this.shakeScale;
    if (effectiveShake > 0.2) {
      const sx = (Math.random() * 2 - 1) * effectiveShake;
      const sy = (Math.random() * 2 - 1) * effectiveShake;
      ctx.translate(sx, sy);
    }

    // Ambient orbital starfield & radar rings
    this.drawAmbientStars(ctx, biome, snap);
    this.drawArenaRings(ctx, biome, snap);

    // Lasers & shockwaves (BELOW text layer!)
    this.drawShockwaves(ctx);
    this.drawLasers(ctx);
    this.drawParticles(ctx);

    // Player core + orbiting auto-weapons
    if (snap.phase === 'playing' || snap.phase === 'paused' || snap.phase === 'between_wave') {
      this.drawDangerArcs(ctx, snap);
      this.drawOrbitingWeapons(ctx, snap.weapons, snap.enemies);
      this.drawPlayerCore(ctx, snap, biome);
    }

    // Enemy geometric silhouettes (BELOW text layer!)
    for (const e of snap.enemies) {
      this.drawEnemyBody(ctx, e, e.id === snap.lockedEnemyId);
    }

    // DEDICATED TOPMOST TEXT LAYER with collision-avoidance solver
    this.drawDeoverlappedPlaques(ctx, snap);

    // Floating score breakdown popups
    this.drawFloaters(ctx);

    // Subtle red edge flash on Hardcore Typo
    if (this.typoFlash > 0) {
      const alpha = (this.typoFlash / 0.22) * 0.24;
      const grad = ctx.createRadialGradient(
        this.cx,
        this.cy,
        this.arenaRadius * 0.35,
        this.cx,
        this.cy,
        Math.max(this.width, this.height) * 0.7
      );
      grad.addColorStop(0, 'rgba(244, 63, 94, 0)');
      grad.addColorStop(1, `rgba(244, 63, 94, ${alpha})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    ctx.restore();
  }

  private drawAmbientStars(ctx: CanvasRenderingContext2D, biome: SectorBiome, snap: GameSnapshot): void {
    const speedBoost = snap.overdriveTimer > 0 ? 1.8 : 1.0;
    ctx.fillStyle = biome.starColor;
    for (const s of this.stars) {
      const pos = this.polarToXY(s.angle + this.time * 0.01 * speedBoost, s.dist);
      ctx.globalAlpha = s.alpha * (snap.iceTimer > 0 ? 0.5 : 1);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawArenaRings(ctx: CanvasRenderingContext2D, biome: SectorBiome, snap: GameSnapshot): void {
    const rings = [0.25, 0.5, 0.75, 0.96];
    ctx.lineWidth = 1;
    for (const r of rings) {
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, this.arenaRadius * r, 0, Math.PI * 2);
      ctx.strokeStyle =
        snap.iceTimer > 0
          ? 'rgba(103, 232, 249, 0.14)'
          : snap.overdriveTimer > 0
          ? 'rgba(245, 158, 11, 0.14)'
          : `rgba(${biome.ringRgb}, 0.10)`;
      ctx.stroke();
    }

    // Crosshair tick axes
    ctx.strokeStyle = `rgba(${biome.ringRgb}, 0.06)`;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(this.cx + Math.cos(a) * this.arenaRadius * 0.14, this.cy + Math.sin(a) * this.arenaRadius * 0.14);
      ctx.lineTo(this.cx + Math.cos(a) * this.arenaRadius * 0.96, this.cy + Math.sin(a) * this.arenaRadius * 0.96);
      ctx.stroke();
    }

    // Subtle radar sweep cone
    if (snap.phase === 'playing') {
      const sweepAngle = this.time * (snap.iceTimer > 0 ? 0.15 : 0.65);
      ctx.save();
      ctx.translate(this.cx, this.cy);
      ctx.rotate(sweepAngle);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, this.arenaRadius * 0.96, -0.18, 0);
      ctx.closePath();
      ctx.fillStyle = snap.iceTimer > 0 ? 'rgba(103, 232, 249, 0.05)' : biome.radarColor;
      ctx.fill();
      ctx.restore();
    }

    // Subtle danger perimeter around core
    ctx.beginPath();
    ctx.arc(this.cx, this.cy, this.arenaRadius * CONFIG.coreRadiusNorm, 0, Math.PI * 2);
    ctx.strokeStyle = snap.coreHp === 1 ? 'rgba(244, 63, 94, 0.52)' : `rgba(${biome.ringRgb}, 0.30)`;
    ctx.setLineDash([4, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawDangerArcs(ctx: CanvasRenderingContext2D, snap: GameSnapshot): void {
    const r = this.arenaRadius * (CONFIG.coreRadiusNorm + 0.025);
    for (const e of snap.enemies) {
      if (e.kind === 'decoy' || e.distance > 0.42) continue;
      const urgency = Math.max(0.2, Math.min(1, (0.42 - e.distance) / 0.3));
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, r, e.angle - 0.22, e.angle + 0.22);
      ctx.strokeStyle = `rgba(244, 63, 94, ${(0.25 + urgency * 0.65).toFixed(2)})`;
      ctx.lineWidth = 2 + urgency * 2.5;
      ctx.stroke();
    }
  }

  private drawOrbitingWeapons(
    ctx: CanvasRenderingContext2D,
    weapons: ActiveWeaponState[],
    enemies: Enemy[]
  ): void {
    const baseR = Math.max(20, this.arenaRadius * 0.072) + 22;
    const closest = enemies
      .filter((e) => e.kind !== 'decoy')
      .sort((a, b) => a.distance - b.distance)[0];

    for (const w of weapons) {
      const firing = w.pulseTimer > 0;
      if (w.id === 'blade') {
        const count = 2 + w.level;
        const r = baseR + 10;
        ctx.save();
        ctx.translate(this.cx, this.cy);
        ctx.rotate(this.time * (firing ? 6.0 : 1.6));
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(0, 0, r, a, a + 0.42);
          ctx.strokeStyle = firing ? '#fde047' : 'rgba(56, 189, 248, 0.55)';
          ctx.lineWidth = firing ? 4 : 2.5;
          ctx.stroke();
        }
        ctx.restore();
      } else if (w.id === 'sentry') {
        const orbitA = this.time * 0.9;
        const sx = this.cx + Math.cos(orbitA) * baseR;
        const sy = this.cy + Math.sin(orbitA) * baseR;
        const aimA = closest
          ? Math.atan2(this.polarToXY(closest.angle, closest.distance).y - sy, this.polarToXY(closest.angle, closest.distance).x - sx)
          : orbitA;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(aimA);
        ctx.fillStyle = firing ? '#ffffff' : '#38bdf8';
        ctx.fillRect(-4, -4, 8, 8);
        ctx.fillRect(3, -1.5, 7, 3);
        ctx.restore();
      } else if (w.id === 'coil') {
        const orbitA = -this.time * 1.15;
        for (let i = 0; i < 2; i++) {
          const a = orbitA + i * Math.PI;
          const x = this.cx + Math.cos(a) * (baseR + 5);
          const y = this.cy + Math.sin(a) * (baseR + 5);
          ctx.beginPath();
          ctx.arc(x, y, firing ? 5 : 3.5, 0, Math.PI * 2);
          ctx.fillStyle = firing ? '#f5f3ff' : '#a78bfa';
          ctx.fill();
        }
      } else if (w.id === 'mortar') {
        const orbitA = this.time * 0.45 + Math.PI * 0.5;
        const x = this.cx + Math.cos(orbitA) * (baseR + 14);
        const y = this.cy + Math.sin(orbitA) * (baseR + 14);
        ctx.beginPath();
        ctx.arc(x, y, firing ? 7 : 5, 0, Math.PI * 2);
        ctx.fillStyle = firing ? '#fde047' : '#f59e0b';
        ctx.fill();
        ctx.strokeStyle = '#161b22';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (w.id === 'rail') {
        const orbitA = -this.time * 0.7 + 1.2;
        const x = this.cx + Math.cos(orbitA) * (baseR + 18);
        const y = this.cy + Math.sin(orbitA) * (baseR + 18);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(orbitA);
        ctx.fillStyle = firing ? '#ffffff' : '#22d3ee';
        ctx.fillRect(-6, -2, 12, 4);
        ctx.restore();
      } else if (w.id === 'drone') {
        const orbitA = this.time * 2.1 + 2.4;
        const x = this.cx + Math.cos(orbitA) * (baseR + 22);
        const y = this.cy + Math.sin(orbitA) * (baseR + 22);
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(orbitA) * 6, y + Math.sin(orbitA) * 6);
        ctx.lineTo(x + Math.cos(orbitA + 2.4) * 5, y + Math.sin(orbitA + 2.4) * 5);
        ctx.lineTo(x + Math.cos(orbitA - 2.4) * 5, y + Math.sin(orbitA - 2.4) * 5);
        ctx.closePath();
        ctx.fillStyle = firing ? '#fde047' : '#3fb950';
        ctx.fill();
      } else if (w.id === 'mines') {
        const mineR = this.arenaRadius * 0.23;
        const count = 3 + w.level;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2 + this.time * 0.2;
          const x = this.cx + Math.cos(a) * mineR;
          const y = this.cy + Math.sin(a) * mineR;
          ctx.beginPath();
          ctx.arc(x, y, firing ? 4.5 : 3, 0, Math.PI * 2);
          ctx.fillStyle = firing ? '#fb923c' : 'rgba(251, 146, 60, 0.72)';
          ctx.fill();
        }
      }
    }
  }

  private drawPlayerCore(ctx: CanvasRenderingContext2D, snap: GameSnapshot, biome: SectorBiome): void {
    const coreR = Math.max(20, this.arenaRadius * 0.072);
    const pulse = 1 + Math.sin(this.time * (snap.overdriveTimer > 0 ? 10 : 3.2)) * 0.05;

    // Aura glow scaled by multiplier!
    const auraColor =
      snap.overdriveTimer > 0
        ? 'rgba(245, 158, 11, 0.28)'
        : snap.iceTimer > 0
        ? 'rgba(103, 232, 249, 0.24)'
        : snap.streakMult >= 3
        ? 'rgba(167, 139, 250, 0.24)'
        : 'rgba(56, 189, 248, 0.16)';

    const grad = ctx.createRadialGradient(
      this.cx,
      this.cy,
      coreR * 0.4,
      this.cx,
      this.cy,
      coreR * (1.8 + snap.streakMult * 0.18)
    );
    grad.addColorStop(0, auraColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(this.cx, this.cy, coreR * 2.9, 0, Math.PI * 2);
    ctx.fill();

    // Inner core polygon
    ctx.save();
    ctx.translate(this.cx, this.cy);
    ctx.rotate(this.time * (0.4 + snap.streakMult * 0.15));
    ctx.scale(pulse, pulse);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * coreR;
      const py = Math.sin(a) * coreR;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#161b22';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = snap.commandMode
      ? '#f59e0b'
      : snap.coreHp === 1
      ? '#f43f5e'
      : snap.overdriveTimer > 0
      ? '#f59e0b'
      : biome.accent;
    ctx.stroke();

    // Inner diamond glint
    ctx.rotate(-this.time * 0.9);
    ctx.beginPath();
    ctx.moveTo(0, -coreR * 0.4);
    ctx.lineTo(coreR * 0.4, 0);
    ctx.lineTo(0, coreR * 0.4);
    ctx.lineTo(-coreR * 0.4, 0);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(230, 237, 243, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    if (snap.commandMode) {
      ctx.font = '800 18px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f59e0b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('/', this.cx, this.cy);
    } else if (snap.safetyLatchReady) {
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, coreR + 7, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  private drawEnemyBody(ctx: CanvasRenderingContext2D, e: Enemy, isLocked: boolean): void {
    const pos = this.polarToXY(e.angle, e.distance);
    const shimmer = e.kind === 'decoy' ? Math.sin(this.time * 18 + e.id) * 3 : 0;
    const x = pos.x + shimmer;
    const y = pos.y;

    let size = 10;
    let color = '#8b949e';
    if (e.isSpark) {
      size = 7;
      color = '#7dd3fc';
    } else if (e.kind === 'sprinter') {
      size = 9;
      color = '#38bdf8';
    } else if (e.kind === 'splitter') {
      size = 12;
      color = '#22d3ee';
    } else if (e.kind === 'bomber') {
      size = 13;
      color = '#fb923c';
    } else if (e.kind === 'juggernaut') {
      size = 17;
      color = '#facc15';
    } else if (e.kind === 'siphon') {
      size = 13;
      color = '#c084fc';
    } else if (e.kind === 'jammer') {
      size = 12;
      color = '#f472b6';
    } else if (e.kind === 'brute') {
      size = 15;
      color = '#a78bfa';
    } else if (e.kind === 'risk') {
      size = 13;
      color = '#f59e0b';
    } else if (e.kind === 'decoy') {
      size = 9;
      color = 'rgba(139, 148, 158, 0.35)';
    } else if (e.kind === 'boss') {
      size = 24;
      color = '#f43f5e';
    }

    if (e.flashTimer > 0) {
      color = '#ffffff';
    }

    // Tether line when locked
    if (isLocked) {
      ctx.beginPath();
      ctx.moveTo(this.cx, this.cy);
      ctx.lineTo(x, y);
      ctx.strokeStyle = e.kind === 'risk' ? 'rgba(245, 158, 11, 0.28)' : 'rgba(63, 185, 80, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.save();
    ctx.translate(x, y);
    if (e.isShielded) {
      ctx.beginPath();
      ctx.arc(0, 0, size + 10, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    ctx.beginPath();
    if (e.kind === 'boss') {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + this.time * 0.6;
        const r = i % 2 === 0 ? size : size * 0.72;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
    } else if (e.kind === 'risk') {
      ctx.rotate(this.time * 0.9);
      ctx.moveTo(0, -size);
      ctx.lineTo(size, 0);
      ctx.lineTo(0, size);
      ctx.lineTo(-size, 0);
      ctx.closePath();
    } else if (e.kind === 'sprinter') {
      const a = Math.atan2(this.cy - y, this.cx - x);
      ctx.rotate(a);
      ctx.moveTo(size * 1.35, 0);
      ctx.lineTo(-size, -size * 0.8);
      ctx.lineTo(-size * 0.55, 0);
      ctx.lineTo(-size, size * 0.8);
      ctx.closePath();
    } else if (e.kind === 'brute' || e.kind === 'juggernaut') {
      // Heavy octagon silhouette
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        if (i === 0) ctx.moveTo(Math.cos(a) * size, Math.sin(a) * size);
        else ctx.lineTo(Math.cos(a) * size, Math.sin(a) * size);
      }
      ctx.closePath();
    } else if (e.kind === 'bomber') {
      // Volatile spiked star
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + this.time * 1.4;
        const r = i % 2 === 0 ? size * 1.1 : size * 0.6;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
    } else if (e.kind === 'splitter') {
      // Twin-lobe diamond pair
      ctx.rect(-size * 0.85, -size * 0.5, size * 0.7, size);
      ctx.rect(size * 0.15, -size * 0.5, size * 0.7, size);
    } else if (e.kind === 'siphon') {
      ctx.arc(0, 0, size, 0, Math.PI * 2);
    } else {
      // Grunt hexagon silhouette
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * size, Math.sin(a) * size);
        else ctx.lineTo(Math.cos(a) * size, Math.sin(a) * size);
      }
      ctx.closePath();
    }

    ctx.fillStyle = e.kind === 'decoy' ? 'rgba(22, 27, 34, 0.35)' : '#161b22';
    ctx.fill();
    ctx.lineWidth = isLocked ? 2.6 : 1.8;
    ctx.strokeStyle = isLocked ? '#3fb950' : color;
    ctx.stroke();

    // Inner core pip for brute / armor ring for juggernaut / siphon pulse
    if (e.kind === 'brute' || e.kind === 'juggernaut') {
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.38, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if ((e.armorLayers ?? 0) > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, size + 5, 0, Math.PI * 2);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    } else if (e.kind === 'siphon') {
      ctx.beginPath();
      ctx.arc(0, 0, size + 5 + Math.sin(this.time * 6) * 2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawDeoverlappedPlaques(ctx: CanvasRenderingContext2D, snap: GameSnapshot): void {
    const boxes: PlaqueBox[] = [];
    const meta = new Map<number, { enemy: Enemy; isLocked: boolean; font: string; fontSize: number; padX: number }>();

    for (const e of snap.enemies) {
      const isLocked = e.id === snap.lockedEnemyId;
      const fontSize = Math.round((e.kind === 'boss' ? 20 : isLocked ? 18 : 15) * this.fontScale);
      const font = `${isLocked || e.kind === 'boss' ? '800' : '700'} ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
      const textWidth = this.measureCached(e.word, font);
      const padX = 10;
      const padY = 6;
      const boxW = textWidth + padX * 2;
      const boxH = fontSize + padY * 2;
      const pos = this.polarToXY(e.angle, e.distance);
      const shimmer = e.kind === 'decoy' ? Math.sin(this.time * 18 + e.id) * 3 : 0;
      const jolt = e.hitShake > 0 ? (Math.random() * 2 - 1) * e.hitShake * 2.5 : 0;
      const idealX = pos.x + shimmer + jolt - boxW / 2;
      const idealY = pos.y - (e.kind === 'boss' ? 38 : 22) - boxH / 2;

      boxes.push({ id: e.id, x: idealX, y: idealY, w: boxW, h: boxH, pinned: isLocked });
      meta.set(e.id, { enemy: e, isLocked, font, fontSize, padX });
    }

    const resolved = resolvePlaqueOverlaps(boxes, {
      minX: 8,
      maxX: this.width - 8,
      minY: 76,
      maxY: this.height - 82,
    });

    const hasJammer = snap.enemies.some((e) => e.kind === 'jammer');
    // Draw unlocked first, then locked strictly on top
    const unlocked = resolved.filter((b) => !meta.get(b.id)!.isLocked);
    for (const b of unlocked) {
      const m = meta.get(b.id)!;
      this.drawWordPlaqueAt(ctx, m.enemy, b, m.font, m.padX, false, snap.commandMode, hasJammer);
    }
    const locked = resolved.find((b) => meta.get(b.id)!.isLocked);
    if (locked) {
      const m = meta.get(locked.id)!;
      this.drawWordPlaqueAt(ctx, m.enemy, locked, m.font, m.padX, true, snap.commandMode, false);
    }
  }

  private drawWordPlaqueAt(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    box: PlaqueBox,
    font: string,
    padX: number,
    isLocked: boolean,
    commandMode: boolean,
    glitchMask = false
  ): void {
    ctx.save();
    ctx.font = font;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    if (e.kind === 'decoy') {
      ctx.globalAlpha = 0.58;
    } else if (commandMode && !isLocked) {
      ctx.globalAlpha = 0.7;
    }

    ctx.fillStyle = isLocked ? '#0b1310' : 'rgba(13, 17, 23, 0.94)';
    this.roundRect(ctx, box.x, box.y, box.w, box.h, 7);
    ctx.fill();

    let borderColor = '#30363d';
    if (e.isShielded) borderColor = '#f59e0b';
    else if (isLocked) borderColor = '#3fb950';
    else if (e.kind === 'risk') borderColor = '#f59e0b';
    else if (e.kind === 'bomber') borderColor = '#fb923c';
    else if (e.kind === 'juggernaut') borderColor = '#facc15';
    else if (e.kind === 'siphon') borderColor = '#c084fc';
    else if (e.kind === 'jammer') borderColor = '#f472b6';
    else if (e.kind === 'splitter') borderColor = '#22d3ee';
    else if (e.kind === 'boss') borderColor = '#f43f5e';
    else if (e.kind === 'sprinter') borderColor = '#38bdf8';
    else if (e.kind === 'brute') borderColor = '#a78bfa';

    ctx.lineWidth = isLocked ? 2.2 : 1.4;
    ctx.strokeStyle = borderColor;
    ctx.stroke();

    let cursorX = box.x + padX;
    const textY = box.y + box.h / 2 + 0.5;
    for (let i = 0; i < e.word.length; i++) {
      const rawCh = e.word[i];
      // Jammer mildly glints 1 non-leading character on unlocked neighbor words only
      const isGlitched =
        glitchMask &&
        !isLocked &&
        e.kind !== 'jammer' &&
        i === Math.floor((this.time * 4 + e.id) % Math.max(2, e.word.length)) &&
        i > Math.max(0, e.typedIndex);
      const ch = isGlitched ? '#' : rawCh;
      const cw = this.measureCached(rawCh, font);

      if (i < e.typedIndex) {
        ctx.fillStyle = '#3fb950';
      } else if (i === e.typedIndex) {
        ctx.fillStyle = e.kind === 'risk' ? '#fde047' : '#ffffff';
        ctx.fillRect(cursorX, box.y + box.h - 4, Math.max(cw, 7), 2.5);
      } else {
        ctx.fillStyle = isGlitched ? '#f472b6' : e.kind === 'risk' ? '#fcd34d' : e.kind === 'decoy' ? '#9ca3af' : '#c9d1d9';
      }

      ctx.fillText(ch, cursorX, textY);
      cursorX += cw;
    }

    if (e.kind === 'risk') {
      ctx.font = '800 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f59e0b';
      ctx.textAlign = 'center';
      ctx.fillText(`★ +${e.goldValue}g`, box.x + box.w / 2, box.y - 8);
    } else if (e.kind === 'bomber') {
      ctx.font = '800 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#fb923c';
      ctx.textAlign = 'center';
      ctx.fillText('BOOM', box.x + box.w / 2, box.y - 8);
    } else if ((e.armorLayers ?? 0) > 0) {
      ctx.font = '800 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#facc15';
      ctx.textAlign = 'center';
      ctx.fillText('ARMOR ×2', box.x + box.w / 2, box.y - 8);
    } else if (e.kind === 'siphon') {
      ctx.font = '800 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#c084fc';
      ctx.textAlign = 'center';
      ctx.fillText('CD -50%', box.x + box.w / 2, box.y - 8);
    } else if (e.kind === 'jammer') {
      ctx.font = '800 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f472b6';
      ctx.textAlign = 'center';
      ctx.fillText('JAMMER', box.x + box.w / 2, box.y - 8);
    } else if (e.kind === 'splitter' && !e.isSpark) {
      ctx.font = '800 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#22d3ee';
      ctx.textAlign = 'center';
      ctx.fillText('SPLIT', box.x + box.w / 2, box.y - 8);
    } else if (e.isShieldMinion) {
      ctx.font = '800 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f59e0b';
      ctx.textAlign = 'center';
      ctx.fillText('SHIELD', box.x + box.w / 2, box.y - 8);
    } else if (e.isShielded) {
      ctx.font = '800 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f59e0b';
      ctx.textAlign = 'center';
      ctx.fillText('ARMORED', box.x + box.w / 2, box.y - 8);
    } else if (e.kind === 'decoy') {
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#8b949e';
      ctx.textAlign = 'center';
      ctx.fillText('DECOY?', box.x + box.w / 2, box.y - 7);
    }

    ctx.restore();
  }

  private drawLasers(ctx: CanvasRenderingContext2D): void {
    for (const l of this.lasers) {
      const alpha = Math.max(0, l.life / l.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = l.color;
      ctx.lineWidth = l.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(l.x1, l.y1);
      ctx.lineTo(l.x2, l.y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D): void {
    for (const s of this.shockwaves) {
      const alpha = Math.max(0, s.life / s.maxLife) * 0.7;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.restore();
    }
  }

  private drawFloaters(ctx: CanvasRenderingContext2D): void {
    for (const f of this.floaters) {
      const alpha = Math.min(1, (f.life / f.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${f.big ? 20 : 14}px "JetBrains Mono", monospace`;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      if (f.sub) {
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = '#e6edf3';
        ctx.fillText(f.sub, f.x, f.y + (f.big ? 16 : 13));
      }
      ctx.restore();
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
