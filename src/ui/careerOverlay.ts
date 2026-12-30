import type { ExtendedPersistenceData } from '../storage/persistence';
import { getWeakKeys } from '../storage/persistence';
import { ACHIEVEMENTS } from '../content/achievements';
import { WORD_PACKS } from '../content/wordPicker';

const QWERTY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

export function renderCareerOverlay(
  container: HTMLElement,
  data: ExtendedPersistenceData,
  callbacks: {
    onClose: () => void;
    onStartWeakDrill: () => void;
    onReplaySeed: (seed: string) => void;
    onSaveCustomWords: (words: string[]) => void;
  }
): void {
  const unlocked = new Set(data.unlockedAchievements);
  const weakKeys = getWeakKeys(data, 5);

  const kbHtml = QWERTY_ROWS.map((row) => {
    const keys = row
      .split('')
      .map((ch) => {
        const errs = data.lifetimeKeyErrors[ch] ?? 0;
        const tot = data.lifetimeKeyTotals[ch] ?? 0;
        const pct = tot > 0 ? Math.round((errs / tot) * 100) : 0;
        const heat = errs === 0 ? 0 : Math.min(0.9, 0.2 + pct / 60);
        const border = errs > 0 ? `rgba(244,63,94,${heat.toFixed(2)})` : 'var(--border)';
        const bg = errs > 0 ? `rgba(244,63,94,${(heat * 0.22).toFixed(2)})` : 'var(--bg)';
        return `<div class="kb-key" style="border-color:${border};background:${bg}">
          <span class="kb-ch">${ch.toUpperCase()}</span>
          <span class="kb-pct">${errs > 0 ? `${pct}%` : '—'}</span>
        </div>`;
      })
      .join('');
    return `<div class="kb-row">${keys}</div>`;
  }).join('');

  const achHtml = ACHIEVEMENTS.map((a) => {
    const got = unlocked.has(a.id);
    return `<div class="ach-card ${got ? 'unlocked' : ''}" style="${got ? `border-color:${a.color}66` : ''}">
      <div class="ach-icon" style="color:${got ? a.color : 'var(--muted)'}">${a.icon}</div>
      <div>
        <div class="ach-name">${a.name}</div>
        <div class="ach-desc">${a.desc}</div>
      </div>
    </div>`;
  }).join('');

  const histHtml = data.history.length
    ? data.history
        .slice(0, 8)
        .map(
          (r) => `<tr>
          <td>${r.victory ? '★' : '·'} ${r.score.toLocaleString()}</td>
          <td>${WORD_PACKS[r.wordPack]?.label.split(' ')[0] ?? r.wordPack}</td>
          <td>S${r.sector} W${r.wave}</td>
          <td>${r.kills} KO</td>
          <td><button class="seed-btn" data-seed="${r.seed}">${r.seed}</button></td>
        </tr>`
        )
        .join('')
    : `<tr><td colspan="5" style="color:var(--muted);text-align:center">No runs recorded yet.</td></tr>`;

  container.innerHTML = `
    <div class="modal-backdrop">
      <div class="career-box">
        <div class="inspector-head">
          <div>
            <h2>CAREER · HEATMAP · ACHIEVEMENTS</h2>
            <div class="sub">
              ${unlocked.size}/${ACHIEVEMENTS.length} ACHIEVEMENTS · DAILY STREAK: ${data.dailyStreak} · ${data.history.length} RECENT RUNS
            </div>
          </div>
          <button class="action-btn" data-action="close">[ESC / C] CLOSE</button>
        </div>

        <div class="career-section">
          <div class="insp-col-title" style="display:flex;justify-content:space-between;align-items:center">
            <span>LIFETIME QWERTY ERROR HEATMAP ${weakKeys.length ? `(WORST: ${weakKeys.map((k) => k.toUpperCase()).join(' ')})` : ''}</span>
            <button class="action-btn primary" style="padding:4px 10px;font-size:0.72rem" data-action="drill">PLAY WEAK-KEY DRILL</button>
          </div>
          <div class="kb-wrap">${kbHtml}</div>
        </div>

        <div class="career-cols">
          <div class="career-section">
            <div class="insp-col-title">ACHIEVEMENTS (${unlocked.size}/${ACHIEVEMENTS.length})</div>
            <div class="ach-grid">${achHtml}</div>
          </div>

          <div class="career-section">
            <div class="insp-col-title">RECENT RUNS (CLICK SEED TO REPLAY)</div>
            <table class="hist-table">
              <thead><tr><th>SCORE</th><th>PACK</th><th>REACH</th><th>KILLS</th><th>SEED</th></tr></thead>
              <tbody>${histHtml}</tbody>
            </table>

            <div class="insp-col-title" style="margin-top:14px">CUSTOM WORD PACK (COMMA / NEWLINE SEPARATED)</div>
            <textarea class="custom-words-input" placeholder="Paste custom words or phrases here...">${data.customWords.join(', ')}</textarea>
            <div style="display:flex;justify-content:flex-end;margin-top:6px">
              <button class="action-btn gold" style="padding:5px 12px;font-size:0.74rem" data-action="save-custom">SAVE CUSTOM PACK</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelector('[data-action="close"]')?.addEventListener('click', callbacks.onClose);
  container.querySelector('[data-action="drill"]')?.addEventListener('click', callbacks.onStartWeakDrill);
  container.querySelectorAll('[data-seed]').forEach((el) => {
    el.addEventListener('click', () => {
      const seed = (el as HTMLElement).dataset.seed;
      if (seed) callbacks.onReplaySeed(seed);
    });
  });
  container.querySelector('[data-action="save-custom"]')?.addEventListener('click', () => {
    const ta = container.querySelector('.custom-words-input') as HTMLTextAreaElement | null;
    if (!ta) return;
    const words = ta.value
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2 && s.length <= 42);
    callbacks.onSaveCustomWords(words);
  });
}
