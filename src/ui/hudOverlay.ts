import type { GameSnapshot } from '../core/types';
import { COMMAND_MAP } from '../content/commands';
import { getCommandMatches, isCommandReady } from '../input/commandParser';
import { soundLabel } from './titleOverlay';

export function renderHudOverlay(container: HTMLElement, snap: GameSnapshot): void {
  const pips: string[] = [];
  for (let i = 0; i < snap.maxCoreHp; i++) {
    const cls = i < snap.coreHp ? (snap.coreHp === 1 ? 'hp-pip full danger' : 'hp-pip full') : 'hp-pip';
    pips.push(`<span class="${cls}"></span>`);
  }

  const boss = snap.enemies.find((e) => e.kind === 'boss');
  const bossHtml = boss
    ? `
      <div class="boss-bar-wrap">
        <div class="boss-bar-label">
          <span>${boss.bossName ?? 'BOSS'}${boss.isShielded ? ' [SHIELDED]' : ''}</span>
          <span>PHASE ${Math.min(boss.maxHp, (boss.bossPhaseIndex ?? 0) + 1)}/${boss.maxHp}</span>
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
    `
    : '';

  const matches = snap.commandMode ? getCommandMatches(snap.commandBuffer, snap.commands) : [];
  const matchIds = new Set(matches.map((m) => m.def.id));

  const cmdPills = snap.commands
    .map((c) => {
      const def = COMMAND_MAP[c.id];
      const ready = isCommandReady(c, def);
      const isMatch = snap.commandMode && matchIds.has(c.id);
      const statusText =
        def.perWaveLimit !== undefined
          ? c.usesLeftThisWave > 0
            ? 'RDY'
            : 'USED'
          : ready
          ? 'RDY'
          : `${c.cooldownLeft.toFixed(1)}s`;
      return `<div class="cmd-pill ${isMatch ? 'match' : ready ? 'ready' : 'cooling'}">
        <strong>/${def.keyword}</strong>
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
  if (snap.iceTimer > 0) statusBadges.push(`<span class="status-badge" style="color:#67e8f9">ICE ${snap.iceTimer.toFixed(1)}s</span>`);
  if (snap.overdriveTimer > 0) statusBadges.push(`<span class="status-badge" style="color:#f59e0b">OVERDRIVE ${snap.overdriveTimer.toFixed(1)}s</span>`);
  if (snap.safetyLatchReady) statusBadges.push(`<span class="status-badge" style="color:#38bdf8">LATCH</span>`);

  container.innerHTML = `
    <div class="hud-top">
      <div class="hud-group">
        <div class="hud-stat">
          <span class="label">CORE</span>
          <div class="hp-pips">${pips.join('')}</div>
        </div>
        <div class="hud-stat">
          <span class="label">S${snap.sector} · W${snap.wave}</span>
          <span class="value">${boss ? 'BOSS' : `${snap.waveKills}/${snap.waveTargetKills}`}</span>
        </div>
        <div class="hud-stat">
          <span class="label">GOLD</span>
          <span class="value gold">${snap.gold}g</span>
        </div>
        ${statusBadges.length ? `<div class="status-badges">${statusBadges.join('')}</div>` : ''}
      </div>

      <div class="hud-group">
        <div class="hud-stat">
          <span class="label">WPM / ACC</span>
          <span class="value cyan">${snap.rollingWpm} <span style="font-size:0.75rem;color:#8b949e">${snap.accuracy}%</span></span>
        </div>
        <div class="hud-stat mult-box">
          <span class="label">STREAK ${snap.cleanStreak}</span>
          <span class="${multClass}">×${snap.streakMult.toFixed(2)}</span>
        </div>
        <div class="hud-stat" style="min-width:110px;text-align:right">
          <span class="label">SCORE</span>
          <span class="value green">${snap.score.toLocaleString()}</span>
        </div>
      </div>
    </div>

    ${bossHtml}

    <div class="hud-bottom">
      <div class="cmd-bar">
        ${
          snap.commandMode
            ? `<div class="cmd-input-pill">/${snap.commandBuffer}<span style="opacity:0.6">_</span></div>`
            : `<span style="font-size:0.72rem;color:#8b949e"><kbd>/</kbd></span>`
        }
        ${cmdPills}
      </div>
      <div class="hud-right-hints">
        ${
          snap.restartArmed
            ? `<span class="restart-pill">Press <kbd>Enter</kbd> to Restart</span>`
            : `<span><kbd>Tab</kbd>+<kbd>Enter</kbd> Restart · <kbd>Esc</kbd> Unlock · ${soundLabel(snap.settings.soundPreset)}</span>`
        }
      </div>
    </div>
  `;
}
