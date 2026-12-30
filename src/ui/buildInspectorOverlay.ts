import type { GameSnapshot } from '../core/types';
import { PERK_MAP } from '../content/perks';
import { COMMAND_MAP, getCommandCooldown } from '../content/commands';
import { WEAPON_MAP } from '../content/weapons';
import { calculateKillScore } from '../systems/scoring';
import { getActiveSynergies } from '../content/synergies';
import { CORE_MAP } from '../content/cores';

export function renderBuildInspector(
  container: HTMLElement,
  snap: GameSnapshot,
  onClose: () => void
): void {
  const perks = Object.entries(snap.perks)
    .filter(([, count]) => count > 0)
    .map(([id, count]) => ({ def: PERK_MAP[id], count }))
    .filter((x) => Boolean(x.def));
  const core = CORE_MAP[snap.settings.coreId ?? 'striker'];
  const synergies = getActiveSynergies(snap.perks, snap.commands, snap.weapons);

  const previewEnemy = {
    id: 0,
    kind: 'grunt' as const,
    word: 'strike',
    typedIndex: 6,
    angle: 0,
    distance: 0.5,
    speed: 0.05,
    maxHp: 1,
    hp: 1,
    basePoints: 20,
    goldValue: 5,
    stunTimer: 0,
    flashTimer: 0,
    hadTypo: false,
    spawnTime: 0,
    hitShake: 0,
  };
  const sample = calculateKillScore(previewEnemy, {
    perks: snap.perks,
    gold: snap.gold,
    streakMult: snap.streakMult,
    coreHp: snap.coreHp,
    scarTissueStacks: snap.scarTissueStacks,
    overdriveTimer: snap.overdriveTimer,
    iceTimer: snap.iceTimer,
    iceLevel: snap.commands.find((c) => c.id === 'ice')?.level ?? 0,
    overdriveLevel: snap.commands.find((c) => c.id === 'over')?.level ?? 0,
    commands: snap.commands,
    weapons: snap.weapons,
    wave: snap.wave,
    coreCleanXMult: core.cleanXMult,
    doubleKill: false,
  });

  const perksHtml = perks.length
    ? perks
        .map(
          ({ def, count }) => `
      <div class="insp-item">
        <div class="insp-top">
          <strong>${def.name}${count > 1 ? ` ×${count}` : ''}</strong>
          <span class="card-tag ${def.tag}">${def.tag}</span>
        </div>
        <div class="insp-desc">${def.description}</div>
      </div>`
        )
        .join('')
    : `<div class="insp-empty">No perks drafted yet.</div>`;

  const cmdsHtml = snap.commands
    .map((c) => {
      const def = COMMAND_MAP[c.id];
      const cd = getCommandCooldown(c.id, c.level);
      return `
      <div class="insp-item">
        <div class="insp-top">
          <strong style="color:var(--cyan)">/${def.keyword} L${c.level}</strong>
          <span class="card-tag">${cd === 0 ? '1/WAVE' : `${cd}s CD`}</span>
        </div>
        <div class="insp-desc">${def.description(c.level)}</div>
      </div>`;
    })
    .join('');

  const wpnsHtml = snap.weapons.length
    ? snap.weapons
        .map((w) => {
          const def = WEAPON_MAP[w.id];
          return `
      <div class="insp-item">
        <div class="insp-top">
          <strong style="color:var(--gold)">${def.name} L${w.level}</strong>
          <span class="card-tag">AUTO</span>
        </div>
        <div class="insp-desc">${def.description(w.level)}</div>
      </div>`;
        })
        .join('')
    : `<div class="insp-empty">No auto-weapons equipped yet.</div>`;

  container.innerHTML = `
    <div class="modal-backdrop">
      <div class="inspector-box">
        <div class="inspector-head">
          <div>
            <h2>BUILD INSPECTOR</h2>
            <div class="sub">CORE: <strong style="color:${core.accent}">${core.name}</strong> · S${snap.sector} W${snap.wave} · HP ${snap.coreHp}/${snap.maxCoreHp} · ${snap.gold}g · CAP ×${snap.maxStreakMult.toFixed(2)}</div>
          </div>
          <button class="action-btn" data-action="close">[B / ESC] CLOSE</button>
        </div>

        <div class="formula-preview">
          <span class="label">SAMPLE CLEAN 6-LETTER KILL</span>
          <div class="eq">
            (<strong>${sample.basePoints}</strong> + <strong style="color:var(--gold)">${sample.flatChips}</strong>)
            × <strong style="color:var(--cyan)">${sample.streakMult.toFixed(2)}</strong>
            ${sample.perkXMults.map((m) => `× <strong style="color:var(--purple)">${m.value}</strong>`).join(' ')}
            × <strong>${sample.wordTypeBonus.toFixed(1)}</strong>
            = <strong style="color:var(--green)">${sample.total.toLocaleString()} PTS</strong>
          </div>
        </div>

        <div class="inspector-cols">
          <div>
            ${
              synergies.length
                ? `<div class="insp-col-title">ACTIVE SYNERGIES (${synergies.length})</div>
                   <div class="insp-list" style="margin-bottom:14px">${synergies
                     .map(
                       (s) => `<div class="insp-item" style="border-color:${s.color}66">
                         <div class="insp-top"><strong style="color:${s.color}">${s.name}</strong><span class="card-tag">SYN</span></div>
                         <div class="insp-desc">${s.description}</div>
                       </div>`
                     )
                     .join('')}</div>`
                : ''
            }
            <div class="insp-col-title">PERKS (${perks.length})</div>
            <div class="insp-list">${perksHtml}</div>
          </div>
          <div>
            <div class="insp-col-title">COMMANDS (${snap.commands.length})</div>
            <div class="insp-list">${cmdsHtml}</div>
            <div class="insp-col-title" style="margin-top:14px">AUTO-WEAPONS (${snap.weapons.length})</div>
            <div class="insp-list">${wpnsHtml}</div>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelector('[data-action="close"]')?.addEventListener('click', onClose);
}
