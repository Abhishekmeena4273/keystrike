import type { GameSnapshot, PersonalBest } from '../core/types';
import { COMMAND_MAP } from '../content/commands';
import { getCommandMatches, isCommandReady } from '../input/commandParser';
import { calculateKillScore } from '../systems/scoring';
import { soundLabel } from './titleOverlay';

export interface HudExtraContext {
  pb?: PersonalBest | null;
  lastFormula?: string | null;
  showFormulaStrip?: boolean;
}

export function renderHudOverlay(
  container: HTMLElement,
  snap: GameSnapshot,
  extra: HudExtraContext = {}
): void {
  const pips: string[] = [];
  for (let i = 0; i < snap.maxCoreHp; i++) {
    const cls = i < snap.coreHp ? (snap.coreHp === 1 ? 'hp-pip full danger' : 'hp-pip full') : 'hp-pip';
    pips.push(`<span class="${cls}"></span>`);
  }

  const bosses = snap.enemies.filter((e) => e.kind === 'boss');
  const bossDockHtml = bosses.length
    ? `<div class="boss-dock">
        ${bosses
          .map((boss) => {
            const pipHtml = Array.from({ length: boss.maxHp }, (_, i) => {
              const filled = i < boss.hp;
              return `<span class="boss-pip ${filled ? 'on' : ''}"></span>`;
            }).join('');
            return `
              <div class="boss-bar-wrap">
                <div class="boss-bar-label">
                  <span>${boss.bossName ?? 'BOSS'}${boss.isShielded ? ' [SHIELDED]' : ''}</span>
                  <span class="boss-pips">${pipHtml}</span>
                </div>
                <div class="boss-bar-track">
                  <div class="boss-bar-fill" style="width:${Math.max(0, (boss.hp / boss.maxHp) * 100)}%"></div>
                </div>
                ${
                  boss.chargeTimeLeft !== undefined && boss.chargeTimeMax
                    ? `<div class="boss-timer-track"><div class="boss-timer-fill" style="width:${Math.max(
                        0,
                        (boss.chargeTimeLeft / boss.chargeTimeMax) * 100
                      )}%"></div></div>`
                    : ''
                }
              </div>
            `;
          })
          .join('')}
      </div>`
    : '';

  const matches = snap.commandMode ? getCommandMatches(snap.commandBuffer, snap.commands) : [];
  const matchIds = new Set(matches.map((m) => m.def.id));

  const cmdPills = snap.commands
    .map((c) => {
      const def = COMMAND_MAP[c.id];
      const ready = isCommandReady(c, def);
      const isMatch = snap.commandMode && matchIds.has(c.id);
      const statusText = ready ? 'RDY' : `${c.cooldownLeft.toFixed(1)}s`;
      return `<div class="cmd-pill ${isMatch ? 'match' : ready ? 'ready' : 'cooling'}">
        <strong>/${def.keyword}</strong>
        <span class="cmd-lv">L${c.level}</span>
        <span>${statusText}</span>
      </div>`;
    })
    .join('');

  const multClass =
    snap.streakMult >= snap.maxStreakMult * 0.9
      ? 'mult-value max'
      : snap.streakMult >= 2.5
      ? 'mult-value hot'
      : 'mult-value';

  const statusBadges: string[] = [];
  if (snap.commandsJammedTimer > 0)
    statusBadges.push(`<span class="status-badge" style="color:#f43f5e">JAMMED ${snap.commandsJammedTimer.toFixed(1)}s</span>`);
  if (snap.enemies.some((e) => e.kind === 'siphon'))
    statusBadges.push(`<span class="status-badge" style="color:#c084fc">SIPHON</span>`);
  if (snap.iceTimer > 0)
    statusBadges.push(`<span class="status-badge" style="color:#67e8f9">ICE ${snap.iceTimer.toFixed(1)}s</span>`);
  if (snap.overdriveTimer > 0)
    statusBadges.push(`<span class="status-badge" style="color:#f59e0b">OVERDRIVE ${snap.overdriveTimer.toFixed(1)}s</span>`);
  if (snap.timeSlowTimer > 0)
    statusBadges.push(`<span class="status-badge" style="color:#c084fc">TIME ${snap.timeSlowTimer.toFixed(1)}s</span>`);

  const levelPct = Math.min(100, (snap.levelProgress / Math.max(1, snap.levelTarget)) * 100);

  let pbDeltaHtml = '';
  if (extra.pb && extra.pb.score > 0) {
    const diff = snap.score - extra.pb.score;
    const ahead = diff >= 0;
    pbDeltaHtml = `<div class="pb-pace ${ahead ? 'ahead' : ''}">${ahead ? '★ +' : ''}${diff.toLocaleString()} vs PB</div>`;
  }

  let focusStripHtml = '';
  const showFormula = extra.showFormulaStrip !== false;
  if (showFormula && snap.lockedEnemyId !== null) {
    const locked = snap.enemies.find((e) => e.id === snap.lockedEnemyId);
    if (locked) {
      const ice = snap.commands.find((c) => c.id === 'ice');
      const over = snap.commands.find((c) => c.id === 'over');
      const est = calculateKillScore(locked, {
        streakMult: snap.streakMult,
        level: snap.level,
        overdriveTimer: snap.overdriveTimer,
        overdriveLevel: over?.level ?? 0,
        iceTimer: snap.iceTimer,
        iceLevel: ice?.level ?? 0,
      });
      const typed = locked.word.slice(0, locked.typedIndex);
      const next = locked.word[locked.typedIndex] ?? '';
      const rest = locked.word.slice(locked.typedIndex + 1);
      const formulaText = `${est.basePoints} × ${est.streakMult.toFixed(2)}${
        est.commandMult > 1 ? ` × ${est.commandMult.toFixed(2)}` : ''
      }${est.levelMult > 1 ? ` × ${est.levelMult.toFixed(2)}` : ''}${
        est.wordTypeBonus > 1 ? ` × ${est.wordTypeBonus.toFixed(1)}` : ''
      } = +${est.total.toLocaleString()}`;
      focusStripHtml = `
        <div class="focus-strip">
          <div class="focus-word">
            <span class="fw-done">${escapeHtml(typed)}</span><span class="fw-next">${escapeHtml(
              next === ' ' ? '␣' : next
            )}</span><span class="fw-rest">${escapeHtml(rest)}</span>
          </div>
          <div class="focus-math">${formulaText}</div>
        </div>
      `;
    }
  } else if (extra.lastFormula) {
    focusStripHtml = `<div class="focus-strip last-formula">${escapeHtml(extra.lastFormula)}</div>`;
  }

  container.innerHTML = `
    <div class="hud-top">
      <div class="hud-left-col">
        <div class="hud-group">
          <div class="hud-stat">
            <span class="label">CORE</span>
            <div class="hp-pips">${pips.join('')}</div>
          </div>
          <div class="hud-stat" style="min-width:118px">
            <span class="label">LEVEL ${snap.level}</span>
            <span class="value">${snap.stats.kills} KO${snap.bossesDefeated > 0 ? ` · ${snap.bossesDefeated}☠` : ''}</span>
            <div class="mini-prog"><div class="mini-prog-fill" style="width:${levelPct.toFixed(0)}%"></div></div>
          </div>
          <div class="hud-stat">
            <span class="label">TIME</span>
            <span class="value">${formatTime(snap.stats.elapsedSec)}</span>
          </div>
          ${statusBadges.length ? `<div class="status-badges">${statusBadges.join('')}</div>` : ''}
        </div>
      </div>

      <div class="hud-right-col">
        <div class="hud-group">
          <div class="hud-stat">
            <span class="label">WPM / ACC</span>
            <span class="value cyan">${snap.rollingWpm} <span style="font-size:0.75rem;color:#8b949e">${snap.accuracy}%</span></span>
          </div>
          <div class="hud-stat mult-box">
            <span class="label">STREAK ${snap.cleanStreak}</span>
            <span class="${multClass}">×${snap.streakMult.toFixed(2)}</span>
          </div>
          <div class="hud-stat" style="min-width:118px;text-align:right">
            <span class="label">SCORE</span>
            <span class="value green">${snap.score.toLocaleString()}</span>
            ${pbDeltaHtml}
          </div>
        </div>
      </div>
    </div>

    ${bossDockHtml}

    <div class="hud-bottom">
      <div class="cmd-bar">
        ${
          snap.commandMode
            ? `<div class="cmd-input-pill">/${snap.commandBuffer}<span style="opacity:0.6">_</span></div>`
            : `<span style="font-size:0.72rem;color:#8b949e"><kbd>/</kbd></span>`
        }
        ${cmdPills}
      </div>

      ${focusStripHtml}

      <div class="hud-right-hints">
        ${
          snap.restartArmed
            ? `<span class="restart-pill">Press <kbd>Enter</kbd> to Restart</span>`
            : `<span><kbd>Tab</kbd>+<kbd>Enter</kbd> Restart · <kbd>Esc</kbd> Pause · ${soundLabel(snap.settings.soundPreset)}</span>`
        }
      </div>
    </div>
  `;
}

function formatTime(sec: number): string {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
