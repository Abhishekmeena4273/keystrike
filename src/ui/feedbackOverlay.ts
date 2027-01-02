import type { GameSnapshot } from '../core/types';

export type FeedbackCategory = 'bug' | 'idea' | 'balance' | 'other';

export interface FeedbackContext {
  snap: GameSnapshot;
  themeId: string;
  switchProfile: string;
}

const GITHUB_ISSUES_URL = 'https://github.com/Abhishekmeena4273/keystrike/issues/new';

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug: 'BUG',
  idea: 'IDEA',
  balance: 'BALANCE',
  other: 'OTHER',
};

let draftCategory: FeedbackCategory = 'idea';
let draftMessage = '';
let includeContext = true;

export function renderFeedbackOverlay(
  container: HTMLElement,
  ctx: FeedbackContext,
  onClose: () => void
): void {
  const catButtons = (Object.keys(CATEGORY_LABELS) as FeedbackCategory[])
    .map(
      (cat) =>
        `<button class="feedback-cat ${draftCategory === cat ? 'active' : ''}" data-cat="${cat}">${CATEGORY_LABELS[cat]}</button>`
    )
    .join('');

  container.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-box" style="max-width:520px;width:94vw;text-align:left">
        <div class="inspector-head">
          <div>
            <h2>SEND FEEDBACK</h2>
            <div class="sub">Report bugs, balance notes, or feature ideas directly from inside the game.</div>
          </div>
          <button class="action-btn" data-action="close">[ESC]</button>
        </div>

        <div class="feedback-cats">${catButtons}</div>

        <textarea
          class="custom-words-input"
          id="feedback-message"
          rows="5"
          placeholder="What happened, or what would make KEYSTRIKE better?"
        ></textarea>

        <label class="feedback-check">
          <input type="checkbox" id="feedback-include-ctx" ${includeContext ? 'checked' : ''} />
          <span>Attach game context (pack, seed, theme, WPM/acc)</span>
        </label>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <button class="action-btn" data-action="copy">COPY TEXT</button>
          <button class="action-btn primary" data-action="submit">OPEN ON GITHUB</button>
        </div>
        <div style="font-size:0.68rem;color:var(--muted);line-height:1.4">
          Submitting opens a pre-filled GitHub issue. No GitHub account? Click <strong>COPY TEXT</strong> and send it anywhere.
        </div>
      </div>
    </div>
  `;

  const textarea = container.querySelector('#feedback-message') as HTMLTextAreaElement | null;
  if (textarea) {
    textarea.value = draftMessage;
    window.setTimeout(() => {
      if (textarea.isConnected) textarea.focus();
    }, 0);
    textarea.addEventListener('input', () => {
      draftMessage = textarea.value;
    });
  }

  const checkbox = container.querySelector('#feedback-include-ctx') as HTMLInputElement | null;
  checkbox?.addEventListener('change', () => {
    includeContext = checkbox.checked;
  });

  container.querySelectorAll('[data-cat]').forEach((el) => {
    el.addEventListener('click', () => {
      const cat = (el as HTMLElement).dataset.cat as FeedbackCategory | undefined;
      if (!cat) return;
      draftCategory = cat;
      container.querySelectorAll('[data-cat]').forEach((b) => {
        b.classList.toggle('active', (b as HTMLElement).dataset.cat === cat);
      });
    });
  });

  container.querySelector('[data-action="close"]')?.addEventListener('click', onClose);

  const buildPayload = () => {
    const trimmed = draftMessage.trim();
    const firstLine = trimmed.split(/\r?\n/)[0]?.slice(0, 60) || 'Player feedback';
    const title = `[${CATEGORY_LABELS[draftCategory]}] ${firstLine}`;
    const lines = [trimmed || '(Write your feedback here)'];
    if (includeContext) {
      const s = ctx.snap;
      lines.push(
        '',
        '---',
        `**Context**`,
        `- Phase: \`${s.phase}\` | Level: ${s.level} | Score: ${s.score.toLocaleString()} | Kills: ${s.stats.kills} | Typos: ${s.stats.typos}`,
        `- WPM / Acc: ${s.netWpm} WPM / ${s.accuracy}%`,
        `- Pack: \`${s.settings.wordPack}\` | Seed: \`${s.settings.seed}\`${s.settings.isDaily ? ' (Daily)' : ''}`,
        `- Theme: \`${ctx.themeId}\` | Switch: \`${ctx.switchProfile}\``
      );
    }
    return { title, body: lines.join('\n') };
  };

  container.querySelector('[data-action="submit"]')?.addEventListener('click', () => {
    const { title, body } = buildPayload();
    const url = `${GITHUB_ISSUES_URL}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    draftMessage = '';
    onClose();
  });

  container.querySelector('[data-action="copy"]')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement | null;
    const { title, body } = buildPayload();
    const fullText = `${title}\n\n${body}`;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullText);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      const ta = document.createElement('textarea');
      ta.value = fullText;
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
        if (btn.isConnected) btn.textContent = 'COPY TEXT';
      }, 1800);
    }
  });
}
