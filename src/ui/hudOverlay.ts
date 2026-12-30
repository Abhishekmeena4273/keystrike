import type { GameSnapshot, PersonalBest } from '../core/types';
import { COMMAND_MAP } from '../content/commands';
import { PERK_MAP } from '../content/perks';
import { WEAPON_MAP } from '../content/weapons';
import { getCommandMatches, isCommandReady } from '../input/commandParser';
import { calculateKillScore } from '../systems/scoring';
import { WAVE_MUTATORS } from '../content/mutators';
import { getActiveSynergies } from '../content/synergies';
import { soundLabel } from './titleOverlay';

export interface HudExtraContext {
  pb?: PersonalBest | null;
  lastFormula?: string | null;
  showFormulaStrip?: boolean;
}

function getWeaponProgress(w: GameSnapshot['weapons'][number]): { pct: number; label: string } {
  if (w.id === 'sentry') {
    const req = w.level === 1 ? 12 : w.level === 2 ? 9 : 7;
    return { pct: Math.min(100, (w.counter / req) * 100), label: `${w.counter}/${req}k` };
  }
  if (w.id === 'blade') {
    const req = w.level === 1 ? 4 : w.level === 2 ? 3 : 2;
    return { pct: Math.min(100, (w.counter / req) * 100), label: `${w.counter}/${req}KO` };
  }
  if (w.id === 'mortar') {
    const cd = w.level === 1 ? 16 : w.level === 2 ? 12 : 9;
    return { pct: Math.min(100, (w.counter / cd) * 100), label: `${Math.max(0, cd - w.counter).toFixed(0)}s` };
  }
  if (w.id === 'rail') {
    const req = w.level === 1 ? 3 : 2;
    return { pct: Math.min(100, (w.counter / req) * 100), label: `${w.counter}/${req}KO` };
  }
  if (w.id === 'drone') {
    const cd = w.level === 1 ? 6 : w.level === 2 ? 4.5 : 3.5;
    return { pct: Math.min(100, (w.counter / cd) * 100), label: `${Math.max(0, cd - w.counter).toFixed(0)}s` };
  }
  if (w.id === 'mines') {
    const cd = w.level === 1 ? 14 : w.level === 2 ? 11 : 8;
    return { pct: Math.min(100, (w.counter / cd) * 100), label: w.counter >= cd ? 'ARMED' : `${(cd - w.counter).toFixed(0)}s` };
  }
  return { pct: 100, label: 'PROCS' };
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

  const boss = snap.enemies.find((e) => e.kind === 'boss');
  const bossPhasePips = boss
    ? Array.from({ length: boss.maxHp }, (_, i) => {
        const filled = i < boss.hp;
        return `<span class="boss-pip ${filled ? 'on' : ''}"></span>`;
      }).join('')
    : '';
  const bossHtml = boss
    ? `
      <div class="boss-bar-wrap">
        <div class="boss-bar-label">
          <span>${boss.bossName ?? 'BOSS'}${boss.isShielded ? ' [SHIELDED]' : ''}</span>
          <span class="boss-pips">${bossPhasePips}</span>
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
        <span class="cmd-lv">L${c.level}</span>
        <span>${statusText}</span>
      </div>`;
    })
    .join('');

  const weaponPills = snap.weapons
    .map((w) => {
      const def = WEAPON_MAP[w.id];
      const prog = getWeaponProgress(w);
      return `<div class="wpn-pill ${w.pulseTimer > 0 ? 'firing' : ''}">
        <div class="wpn-pill-top">
          <strong>${def.name.split(' ')[0].toUpperCase()} L${w.level}</strong>
          <span>${prog.label}</span>
        </div>
        <div class="wpn-bar"><div class="wpn-bar-fill" style="width:${prog.pct.toFixed(0)}%"></div></div>
      </div>`;
    })
    .join('');

  const perkEntries = Object.entries(snap.perks).filter(([, v]) => v > 0);
  const perkPills = perkEntries
    .slice(0, 8)
    .map(([id, count]) => {
      const def = PERK_MAP[id];
      if (!def) return '';
      return `<span class="hud-perk-pill tag-${def.tag}" title="${def.description}">${def.name}${
        count > 1 ? ` ×${count}` : ''
      }</span>`;
    })
    .join('');
  const extraPerkCount = Math.max(0, perkEntries.length - 8);

  const multClass =
    snap.streakMult >= snap.maxStreakMult * 0.9
      ? 'mult-value max'
      : snap.streakMult >= 2.5
      ? 'mult-value hot'
      : 'mult-value';

  const statusBadges: string[] = [];
  if (snap.waveMutator) {
    const mut = WAVE_MUTATORS[snap.waveMutator];
    statusBadges.push(`<span class="status-badge" style="color:${mut.color}">${mut.name}</span>`);
  }
  if (snap.commandsJammedTimer > 0) statusBadges.push(`<span class="status-badge" style="color:#f43f5e">JAMMED ${snap.commandsJammedTimer.toFixed(1)}s</span>`);
  if (snap.enemies.some((e) => e.kind === 'siphon')) statusBadges.push(`<span class="status-badge" style="color:#c084fc">SIPHON</span>`);
  if (snap.iceTimer > 0) statusBadges.push(`<span class="status-badge" style="color:#67e8f9">ICE ${snap.iceTimer.toFixed(1)}s</span>`);
  if (snap.overdriveTimer > 0) statusBadges.push(`<span class="status-badge" style="color:#f59e0b">OVERDRIVE ${snap.overdriveTimer.toFixed(1)}s</span>`);
  if (snap.timeSlowTimer > 0) statusBadges.push(`<span class="status-badge" style="color:#c084fc">TIME ${snap.timeSlowTimer.toFixed(1)}s</span>`);
  if (snap.typoAlchemistArmed) statusBadges.push(`<span class="status-badge" style="color:#a78bfa">ALCH ×1.75</span>`);
  if (snap.safetyLatchReady) statusBadges.push(`<span class="status-badge" style="color:#38bdf8">LATCH</span>`);
  const activeSyns = getActiveSynergies(snap.perks, snap.commands, snap.weapons);
  if (activeSyns.length > 0) statusBadges.push(`<span class="status-badge" style="color:#facc15">${activeSyns.length} SYN</span>`);

  const wavePct = boss ? Math.max(0, ((boss.maxHp - boss.hp) / boss.maxHp) * 100) : Math.min(100, (snap.waveKills / Math.max(1, snap.waveTargetKills)) * 100);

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
        perks: snap.perks,
        gold: snap.gold,
        streakMult: snap.streakMult,
        coreHp: snap.coreHp,
        scarTissueStacks: snap.scarTissueStacks,
        overdriveTimer: snap.overdriveTimer,
        iceTimer: snap.iceTimer,
        iceLevel: ice?.level ?? 0,
        overdriveLevel: over?.level ?? 0,
        commands: snap.commands,
        doubleKill: false,
      });
      const typed = locked.word.slice(0, locked.typedIndex);
      const next = locked.word[locked.typedIndex] ?? '';
      const rest = locked.word.slice(locked.typedIndex + 1);
      const xProd = est.perkXMults.reduce((acc, m) => acc * m.value, 1);
      const formulaText = `(${est.basePoints}${est.flatChips > 0 ? `+${est.flatChips}` : ''}) × ${est.streakMult.toFixed(2)}${
        xProd > 1 ? ` × ${xProd.toFixed(2)}` : ''
      }${est.wordTypeBonus > 1 ? ` × ${est.wordTypeBonus.toFixed(1)}` : ''} = +${est.total.toLocaleString()}`;
      focusStripHtml = `
        <div class="focus-strip">
          <div class="focus-word">
            <span class="fw-done">${escapeHtml(typed)}</span><span class="fw-next">${escapeHtml(next === ' ' ? '␣' : next)}</span><span class="fw-rest">${escapeHtml(rest)}</span>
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
          <div class="hud-stat" style="min-width:104px">
            <span class="label">S${snap.sector} · W${snap.wave}</span>
            <span class="value">${boss ? 'BOSS' : `${snap.waveKills}/${snap.waveTargetKills}`}</span>
            <div class="mini-prog"><div class="mini-prog-fill" style="width:${wavePct.toFixed(0)}%"></div></div>
          </div>
          <div class="hud-stat">
            <span class="label">GOLD</span>
            <span class="value gold">${snap.gold}g</span>
          </div>
          ${statusBadges.length ? `<div class="status-badges">${statusBadges.join('')}</div>` : ''}
        </div>
        ${perkEntries.length ? `<div class="hud-perk-strip">${perkPills}${extraPerkCount > 0 ? `<span class="hud-perk-pill">+${extraPerkCount}</span>` : ''}</div>` : ''}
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
        ${snap.weapons.length ? `<div class="wpn-rail">${weaponPills}</div>` : ''}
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

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
