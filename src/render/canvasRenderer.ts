import type { TypedEventBus } from '../core/events';
import type { Enemy, GameSnapshot } from '../core/types';
import { CONFIG } from '../core/config';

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
  private typoFlash = 0;
  private time = 0;
  private unsubs: Array<() => void> = [];

  constructor(private canvas: HTMLCanvasElement, private bus: TypedEventBus) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas context unavailable');
    this.ctx = ctx;
    this.resize();
    this.bindEvents();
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
            : enemy.kind === 'brute'
            ? '#a78bfa'
            : '#3fb950';
        this.spawnBurst(pos.x, pos.y, enemy.kind === 'boss' ? 42 : enemy.kind === 'risk' ? 24 : 16, color, enemy.kind === 'boss' ? 320 : 210);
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
            life: 0.22,
            maxLife: 0.22,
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
    ctx.save();

    // Base dark slate background
    ctx.fillStyle = snap.iceTimer > 0 ? '#0c1622' : snap.overdriveTimer > 0 ? '#18120c' : '#0f1117';
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle directional micro-shake
    if (snap.shakeMag > 0.2) {
      const sx = (Math.random() * 2 - 1) * snap.shakeMag;
      const sy = (Math.random() * 2 - 1) * snap.shakeMag;
      ctx.translate(sx, sy);
    }

    // Concentric range rings (minimal tactical anchor)
    this.drawArenaRings(ctx, snap);

    // Lasers & shockwaves (BELOW text layer!)
    this.drawShockwaves(ctx);
    this.drawLasers(ctx);
    this.drawParticles(ctx);

    // Player core
    if (snap.phase === 'playing' || snap.phase === 'paused' || snap.phase === 'between_wave') {
      this.drawPlayerCore(ctx, snap);
    }

    // Enemy geometric silhouettes (BELOW text layer!)
    for (const e of snap.enemies) {
      this.drawEnemyBody(ctx, e, e.id === snap.lockedEnemyId);
    }

    // DEDICATED TOPMOST TEXT LAYER — particles can NEVER obscure a word!
    // Draw unlocked first, then locked word strictly on top!
    const unlocked = snap.enemies.filter((e) => e.id !== snap.lockedEnemyId);
    for (const e of unlocked) {
      this.drawEnemyWordPlaque(ctx, e, false, snap.commandMode);
    }
    const locked = snap.enemies.find((e) => e.id === snap.lockedEnemyId);
    if (locked) {
      this.drawEnemyWordPlaque(ctx, locked, true, snap.commandMode);
    }

    // Floating score breakdown popups
    this.drawFloaters(ctx);

    // Subtle red edge flash on Hardcore Typo
    if (this.typoFlash > 0) {
      const alpha = (this.typoFlash / 0.22) * 0.24;
      const grad = ctx.createRadialGradient(this.cx, this.cy, this.arenaRadius * 0.35, this.cx, this.cy, Math.max(this.width, this.height) * 0.7);
      grad.addColorStop(0, 'rgba(244, 63, 94, 0)');
      grad.addColorStop(1, `rgba(244, 63, 94, ${alpha})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    ctx.restore();
  }

  private drawArenaRings(ctx: CanvasRenderingContext2D, snap: GameSnapshot): void {
    const rings = [0.25, 0.5, 0.75, 0.96];
    ctx.lineWidth = 1;
    for (const r of rings) {
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, this.arenaRadius * r, 0, Math.PI * 2);
      ctx.strokeStyle =
        snap.iceTimer > 0
          ? 'rgba(103, 232, 249, 0.12)'
          : snap.overdriveTimer > 0
          ? 'rgba(245, 158, 11, 0.12)'
          : 'rgba(139, 148, 158, 0.08)';
      ctx.stroke();
    }

    // Subtle danger perimeter around core
    ctx.beginPath();
    ctx.arc(this.cx, this.cy, this.arenaRadius * CONFIG.coreRadiusNorm, 0, Math.PI * 2);
    ctx.strokeStyle = snap.coreHp === 1 ? 'rgba(244, 63, 94, 0.45)' : 'rgba(56, 189, 248, 0.25)';
    ctx.setLineDash([4, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawPlayerCore(ctx: CanvasRenderingContext2D, snap: GameSnapshot): void {
    const coreR = Math.max(20, this.arenaRadius * 0.072);
    const pulse = 1 + Math.sin(this.time * (snap.overdriveTimer > 0 ? 10 : 3.2)) * 0.05;

    // Aura glow scaled by multiplier!
    const auraColor =
      snap.overdriveTimer > 0
        ? 'rgba(245, 158, 11, 0.25)'
        : snap.iceTimer > 0
        ? 'rgba(103, 232, 249, 0.22)'
        : snap.streakMult >= 3
        ? 'rgba(167, 139, 250, 0.2)'
        : 'rgba(56, 189, 248, 0.14)';

    const grad = ctx.createRadialGradient(this.cx, this.cy, coreR * 0.4, this.cx, this.cy, coreR * (1.8 + snap.streakMult * 0.15));
    grad.addColorStop(0, auraColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(this.cx, this.cy, coreR * 2.8, 0, Math.PI * 2);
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
    ctx.strokeStyle =
      snap.commandMode
        ? '#f59e0b'
        : snap.coreHp === 1
        ? '#f43f5e'
        : snap.overdriveTimer > 0
        ? '#f59e0b'
        : '#38bdf8';
    ctx.stroke();
    ctx.restore();

    // Subtle slash indicator when command mode is active
    if (snap.commandMode) {
      ctx.font = '800 18px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f59e0b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('/', this.cx, this.cy);
    } else if (snap.safetyLatchReady) {
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, coreR + 7, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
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
    if (e.kind === 'sprinter') {
      size = 8;
      color = '#38bdf8';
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
      ctx.strokeStyle = e.kind === 'risk' ? 'rgba(245, 158, 11, 0.25)' : 'rgba(63, 185, 80, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Simple crisp geometric silhouette
    ctx.save();
    ctx.translate(x, y);
    if (e.isShielded) {
      ctx.beginPath();
      ctx.arc(0, 0, size + 10, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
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
      ctx.moveTo(0, -size);
      ctx.lineTo(size, 0);
      ctx.lineTo(0, size);
      ctx.lineTo(-size, 0);
      ctx.closePath();
    } else if (e.kind === 'sprinter') {
      const a = Math.atan2(this.cy - y, this.cx - x);
      ctx.rotate(a);
      ctx.moveTo(size * 1.3, 0);
      ctx.lineTo(-size, -size * 0.8);
      ctx.lineTo(-size, size * 0.8);
      ctx.closePath();
    } else {
      ctx.arc(0, 0, size, 0, Math.PI * 2);
    }

    ctx.fillStyle = e.kind === 'decoy' ? 'rgba(22, 27, 34, 0.35)' : '#161b22';
    ctx.fill();
    ctx.lineWidth = isLocked ? 2.6 : 1.8;
    ctx.strokeStyle = isLocked ? '#3fb950' : color;
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Solid high-contrast dark plaque behind EVERY word — particles never hide text!
   */
  private drawEnemyWordPlaque(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    isLocked: boolean,
    commandMode: boolean
  ): void {
    const pos = this.polarToXY(e.angle, e.distance);
    const shimmer = e.kind === 'decoy' ? Math.sin(this.time * 18 + e.id) * 3 : 0;
    const jolt = e.hitShake > 0 ? (Math.random() * 2 - 1) * e.hitShake * 2.5 : 0;
    const x = pos.x + shimmer + jolt;
    const y = pos.y - (e.kind === 'boss' ? 38 : 22);

    const fontSize = e.kind === 'boss' ? 20 : isLocked ? 18 : 15;
    ctx.font = `${isLocked || e.kind === 'boss' ? '800' : '700'} ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    const textWidth = ctx.measureText(e.word).width;
    const padX = 10;
    const padY = 6;
    const boxW = textWidth + padX * 2;
    const boxH = fontSize + padY * 2;
    const boxX = Math.max(8, Math.min(this.width - boxW - 8, x - boxW / 2));
    const boxY = Math.max(66, Math.min(this.height - boxH - 64, y - boxH / 2));

    // Opaque high-contrast backing pill
    ctx.save();
    if (e.kind === 'decoy') {
      ctx.globalAlpha = 0.58;
    } else if (commandMode && !isLocked) {
      ctx.globalAlpha = 0.7;
    }

    ctx.fillStyle = isLocked ? '#0b1310' : 'rgba(13, 17, 23, 0.94)';
    this.roundRect(ctx, boxX, boxY, boxW, boxH, 7);
    ctx.fill();

    // Border highlights threat/state unmistakably
    let borderColor = '#30363d';
    if (e.isShielded) borderColor = '#f59e0b';
    else if (isLocked) borderColor = '#3fb950';
    else if (e.kind === 'risk') borderColor = '#f59e0b';
    else if (e.kind === 'boss') borderColor = '#f43f5e';
    else if (e.kind === 'sprinter') borderColor = '#38bdf8';
    else if (e.kind === 'brute') borderColor = '#a78bfa';

    ctx.lineWidth = isLocked ? 2.2 : 1.4;
    ctx.strokeStyle = borderColor;
    ctx.stroke();

    // Render word character-by-character for crisp typed/next/remaining clarity
    let cursorX = boxX + padX;
    const textY = boxY + boxH / 2 + 0.5;
    for (let i = 0; i < e.word.length; i++) {
      const ch = e.word[i];
      const cw = ctx.measureText(ch).width;

      if (i < e.typedIndex) {
        ctx.fillStyle = '#3fb950'; // Clean typed emerald
      } else if (i === e.typedIndex && (isLocked || i === 0)) {
        ctx.fillStyle = e.kind === 'risk' ? '#fde047' : '#ffffff';
        // Smooth caret underline on next expected key
        ctx.fillRect(cursorX, boxY + boxH - 4, Math.max(cw, 7), 2.5);
      } else {
        ctx.fillStyle = e.kind === 'risk' ? '#fcd34d' : e.kind === 'decoy' ? '#9ca3af' : '#c9d1d9';
      }

      ctx.fillText(ch, cursorX, textY);
      cursorX += cw;
    }

    // Small tag badge for Risk/Gold or Shielded
    if (e.kind === 'risk') {
      ctx.font = '800 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f59e0b';
      ctx.textAlign = 'center';
      ctx.fillText(`★ +${e.goldValue}g`, boxX + boxW / 2, boxY - 8);
    } else if (e.isShieldMinion) {
      ctx.font = '800 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f59e0b';
      ctx.textAlign = 'center';
      ctx.fillText('SHIELD', boxX + boxW / 2, boxY - 8);
    } else if (e.isShielded) {
      ctx.font = '800 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f59e0b';
      ctx.textAlign = 'center';
      ctx.fillText('ARMORED', boxX + boxW / 2, boxY - 8);
    } else if (e.kind === 'decoy') {
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#8b949e';
      ctx.textAlign = 'center';
      ctx.fillText('DECOY?', boxX + boxW / 2, boxY - 7);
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
