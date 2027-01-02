import type { GameSnapshot } from '../core/types';
import type { GameEngine } from '../core/engine';

export function renderSummaryOverlay(
  container: HTMLElement,
  snap: GameSnapshot,
  engine: GameEngine,
  onOpenSkillTree?: () => void,
  onOpenFeedback?: () => void
): void {
  const s = snap.stats;
  const consistency = computeConsistency(s.wpmHistory);
  const sparkSvg = buildSparklineSvg(s.wpmHistory);

  const worstKeys = Object.entries(s.keyErrorCounts)
    .filter(([, errs]) => errs > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);

  const heatmapHtml = worstKeys.length
    ? worstKeys
        .map(([k, errs]) => {
          const total = Math.max(errs, s.keyTotalCounts[k] ?? errs);
          const pct = Math.round((errs / total) * 100);
          return `<div class="heat-key" style="border-color:rgba(244,63,94,${Math.min(0.9, 0.25 + pct / 120)})">
            <div style="font-weight:800">${k === ' ' ? 'SPC' : k.toUpperCase()}</div>
            <div class="hk-err">${errs} (${pct}%)</div>
          </div>`;
        })
        .join('')
    : s.typos > 0
    ? `<span style="color:#f59e0b;font-size:0.82rem">${s.typos} unmatched typo${s.typos === 1 ? '' : 's'} — pressed keys with no matching target locked.</span>`
    : `<span style="color:#3fb950;font-size:0.82rem">Flawless run — zero typos recorded!</span>`;

  container.innerHTML = `
    <div class="summary-screen">
      <div class="summary-card">
        <div class="summary-title">
          <div>
            <h2 style="color:#f43f5e">CORE BREACHED</h2>
            <div style="font-size:0.78rem;color:#8b949e;margin-top:2px">
              LEVEL ${s.levelReached} · ${s.bossesDefeated} BOSS${s.bossesDefeated === 1 ? '' : 'ES'} · SEED ${s.seed} · ${formatDuration(s.elapsedSec)}
            </div>
          </div>
          <div style="text-align:right;display:flex;flex-direction:column;gap:4px;align-items:flex-end">
            ${
              snap.isNewBest
                ? `<div class="title-pb">★ NEW PERSONAL BEST!</div>`
                : snap.previousBestScore > 0
                ? `<div style="font-size:0.8rem;color:#8b949e">PB: ${snap.previousBestScore.toLocaleString()}</div>`
                : ''
            }
            <div style="font-size:0.78rem;color:var(--cyan);font-weight:700">
              +${s.xpEarned} XP${s.skillPointsEarned > 0 ? ` · <span style="color:var(--gold)">+${s.skillPointsEarned} SP!</span>` : ''}
            </div>
          </div>
        </div>

        <div class="summary-grid">
          <div class="metric">
            <div class="m-label">FINAL SCORE</div>
            <div class="m-val" style="color:#3fb950">${s.score.toLocaleString()}</div>
          </div>
          <div class="metric">
            <div class="m-label">NET / RAW WPM</div>
            <div class="m-val" style="color:#38bdf8">${snap.netWpm} <span style="font-size:0.85rem;color:#8b949e">/ ${snap.rawWpm}</span></div>
          </div>
          <div class="metric">
            <div class="m-label">ACCURACY</div>
            <div class="m-val" style="color:${snap.accuracy >= 96 ? '#3fb950' : '#f59e0b'}">${snap.accuracy}%</div>
          </div>
          <div class="metric">
            <div class="m-label">CONSISTENCY</div>
            <div class="m-val">${consistency}%</div>
          </div>
          <div class="metric">
            <div class="m-label">MAX STREAK</div>
            <div class="m-val" style="color:#a78bfa">${s.maxStreak}</div>
          </div>
          <div class="metric">
            <div class="m-label">PEAK MULT</div>
            <div class="m-val" style="color:#f59e0b">×${s.peakMultiplier.toFixed(2)}</div>
          </div>
          <div class="metric">
            <div class="m-label">LEVEL / BOSSES</div>
            <div class="m-val" style="color:#f43f5e">${s.levelReached} <span style="font-size:0.85rem;color:#8b949e">/ ${s.bossesDefeated}&nbsp;<span style="opacity:0.85">☠</span></span></div>
          </div>
          <div class="metric">
            <div class="m-label">KILLS / TYPOS</div>
            <div class="m-val">${s.kills} <span style="font-size:0.85rem;color:#f43f5e">/ ${s.typos}</span></div>
          </div>
        </div>

        <div class="sparkline-box">
          <div style="font-size:0.68rem;color:#8b949e;letter-spacing:0.1em;margin-bottom:6px">WPM TIMELINE</div>
          ${sparkSvg}
        </div>

        <div>
          <div style="font-size:0.68rem;color:#8b949e;letter-spacing:0.1em;margin-bottom:8px">ERROR HEATMAP (KEYS THAT TRIPPED YOU UP)</div>
          <div class="heatmap-row">${heatmapHtml}</div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;padding-top:4px;gap:10px;flex-wrap:wrap">
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button class="action-btn" data-action="title">[ESC] TITLE</button>
            <button class="action-btn" data-action="feedback">[F] FEEDBACK</button>
            <button class="action-btn" data-action="share">COPY RESULT</button>
          </div>
          <div style="display:flex;gap:10px">
            <button class="action-btn gold" data-action="skills">[T] SKILL TREE</button>
            <button class="action-btn primary" data-action="restart">[ENTER] RUN IT BACK</button>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelector('[data-action="title"]')?.addEventListener('click', () => engine.returnToTitle());
  container.querySelector('[data-action="feedback"]')?.addEventListener('click', () => onOpenFeedback?.());
  container.querySelector('[data-action="share"]')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement | null;
    const modeLabel = s.isDaily ? `Daily ${s.seed}` : `Seed ${s.seed}`;
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const text = [
      `KEYSTRIKE · ${modeLabel}`,
      `Score: ${s.score.toLocaleString()} · ${snap.netWpm} WPM · ${snap.accuracy}% ACC · LV.${s.levelReached} · ${s.kills} KO`,
      url ? `Can you beat my run? ${url}` : 'Can you beat my run?',
    ].join('\n');

    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== 'undefined') {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
      document.body.removeChild(ta);
    }

    if (btn) {
      btn.textContent = copied ? 'COPIED ✓' : 'COPY FAILED';
      window.setTimeout(() => {
        if (btn.isConnected) btn.textContent = 'COPY RESULT';
      }, 1800);
    }
  });
  container.querySelector('[data-action="skills"]')?.addEventListener('click', () => onOpenSkillTree?.());
  container.querySelector('[data-action="restart"]')?.addEventListener('click', () => engine.restartRun());
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function computeConsistency(samples: number[]): number {
  if (samples.length < 2) return 100;
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
  if (mean <= 0) return 100;
  const variance = samples.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / samples.length;
  const cv = Math.sqrt(variance) / mean;
  return Math.max(0, Math.min(100, Math.round((1 - cv) * 100)));
}

function buildSparklineSvg(samples: number[]): string {
  if (samples.length < 2) {
    return `<div style="font-size:0.78rem;color:#8b949e">Play longer to plot WPM history.</div>`;
  }
  const w = 840;
  const h = 68;
  const min = Math.max(0, Math.min(...samples) - 8);
  const max = Math.max(min + 20, Math.max(...samples) + 8);
  const pts = samples.map((v, i) => {
    const x = (i / (samples.length - 1)) * w;
    const y = h - ((v - min) / (max - min)) * (h - 10) - 5;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `
    <svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none">
      <polyline fill="none" stroke="#38bdf8" stroke-width="2.5" stroke-linejoin="round" points="${pts.join(' ')}" />
    </svg>
  `;
}
