import type { CommandId } from '../core/types';
import { CONFIG } from '../core/config';
import { COMMAND_MAP, getCommandCooldown } from '../content/commands';
import {
  canUnlockNode,
  canUpgradeNode,
  getRankForXp,
  getUpgradeCost,
  SKILL_BRANCHES,
  SKILL_NODE_MAP,
  SKILL_NODES,
  type SkillNodeDef,
} from '../content/skillTree';
import type { ExtendedPersistenceData } from '../storage/persistence';

export interface SkillTreeCallbacks {
  onClose: () => void;
  onUnlock: (id: CommandId) => void;
  onUpgrade: (id: CommandId) => void;
  onToggleEquip: (id: CommandId) => void;
}

let previewRafId: number | null = null;

export function stopSkillPreview(): void {
  if (previewRafId !== null) {
    cancelAnimationFrame(previewRafId);
    previewRafId = null;
  }
}

export function renderSkillTreeOverlay(
  container: HTMLElement,
  data: ExtendedPersistenceData,
  selectedId: CommandId,
  onSelect: (id: CommandId) => void,
  callbacks: SkillTreeCallbacks
): void {
  stopSkillPreview();

  const { rank, xpIntoRank, xpNeededForNext } = getRankForXp(data.xp);
  const xpPct = Math.min(100, Math.round((xpIntoRank / xpNeededForNext) * 100));
  const selNode = SKILL_NODE_MAP[selectedId];
  const selDef = COMMAND_MAP[selectedId];
  const selRank = data.commandRanks[selectedId] ?? 0;
  const selEquipped = data.equippedCommands.includes(selectedId);
  const canUnlock = canUnlockNode(selectedId, data.commandRanks, data.skillPoints);
  const canUpgrade = canUpgradeNode(selectedId, data.commandRanks, data.skillPoints);
  const upgCost = getUpgradeCost(selectedId, selRank);

  const equippedSlotsHtml = Array.from({ length: CONFIG.maxEquippedCommands }, (_, i) => {
    const id = data.equippedCommands[i];
    if (!id) {
      return `<div class="eq-slot empty"><span>SLOT ${i + 1}</span></div>`;
    }
    const def = COMMAND_MAP[id];
    const node = SKILL_NODE_MAP[id];
    const r = data.commandRanks[id] ?? 1;
    return `<button class="eq-slot filled" data-select="${id}" style="border-color:${node.color}88">
      <strong style="color:${node.color}">/${def.keyword}</strong>
      <span class="eq-rk">L${r}</span>
    </button>`;
  }).join('');

  const branchesHtml = SKILL_BRANCHES.map((branch) => {
    const nodes = SKILL_NODES.filter((n) => n.branch === branch.id).sort((a, b) => a.tier - b.tier);
    const items = nodes
      .map((n, idx) => {
        const def = COMMAND_MAP[n.id];
        const nr = data.commandRanks[n.id] ?? 0;
        const unlocked = nr > 0;
        const equipped = data.equippedCommands.includes(n.id);
        const isSel = n.id === selectedId;
        const reqMet = !n.requires || (data.commandRanks[n.requires] ?? 0) > 0;
        const pips = [1, 2, 3]
          .map((p) => `<span class="st-pip ${nr >= p ? 'on' : ''}" style="${nr >= p ? `background:${n.color}` : ''}"></span>`)
          .join('');
        const connector =
          idx > 0
            ? `<div class="st-connector ${reqMet ? 'active' : ''}" style="${reqMet ? `background:${branch.color}` : ''}"></div>`
            : '';
        return `${connector}
          <button class="st-node ${unlocked ? 'unlocked' : 'locked'} ${reqMet ? '' : 'blocked'} ${equipped ? 'equipped' : ''} ${isSel ? 'selected' : ''}"
                  data-select="${n.id}"
                  style="--node-color:${n.color}">
            <div class="st-node-top">
              <strong class="st-kw">/${def.keyword}</strong>
              <span class="st-pips">${pips}</span>
            </div>
            <div class="st-node-name">${def.name}</div>
            <div class="st-node-meta">
              ${
                equipped
                  ? '<span class="st-badge eq">EQUIPPED</span>'
                  : unlocked
                  ? '<span class="st-badge unl">UNLOCKED</span>'
                  : `<span class="st-badge cost">${n.unlockCost} SP</span>`
              }
              <span class="st-cd">${getCommandCooldown(n.id, Math.max(1, nr))}s</span>
            </div>
          </button>`;
      })
      .join('');

    return `
      <div class="st-branch">
        <div class="st-branch-head" style="color:${branch.color}">
          <strong>${branch.name}</strong>
          <span>${branch.subtitle}</span>
        </div>
        <div class="st-branch-col">${items}</div>
      </div>
    `;
  }).join('');

  const ranksPreviewHtml = [1, 2, 3]
    .map((lv) => {
      const active = selRank === lv;
      const done = selRank > lv;
      return `<div class="st-rank-row ${active ? 'active' : done ? 'done' : ''}">
        <span class="st-rk-num">LV.${lv}</span>
        <span class="st-rk-desc">${selDef.description(lv)}</span>
        <span class="st-rk-cd">${getCommandCooldown(selectedId, lv)}s CD</span>
      </div>`;
    })
    .join('');

  const reqLabel =
    selNode.requires && (data.commandRanks[selNode.requires] ?? 0) < 1
      ? `<div class="st-req-warn">Requires /${COMMAND_MAP[selNode.requires].keyword} unlocked first</div>`
      : '';

  container.innerHTML = `
    <div class="modal-backdrop">
      <div class="st-modal">
        <div class="inspector-head">
          <div>
            <h2>COMMAND SKILL TREE</h2>
            <div class="sub">
              RANK ${rank} · ${xpIntoRank}/${xpNeededForNext} XP ·
              <strong style="color:var(--gold)">${data.skillPoints} SP AVAILABLE</strong> ·
              Type <kbd>/</kbd> + keyword in combat
            </div>
            <div class="st-xp-track"><div class="st-xp-fill" style="width:${xpPct}%"></div></div>
          </div>
          <button class="action-btn" data-action="close">[T / ESC] CLOSE</button>
        </div>

        <div class="st-loadout-bar">
          <span class="st-loadout-label">ACTIVE LOADOUT (${data.equippedCommands.length}/${CONFIG.maxEquippedCommands})</span>
          <div class="eq-slots">${equippedSlotsHtml}</div>
        </div>

        <div class="st-layout">
          <div class="st-tree-grid">${branchesHtml}</div>

          <div class="st-detail-card" style="border-color:${selNode.color}66">
            <div class="st-detail-head">
              <div>
                <div class="st-detail-kw" style="color:${selNode.color}">/${selDef.keyword}</div>
                <div class="st-detail-name">${selDef.name}</div>
                <div class="st-detail-tag">${selNode.tagline}</div>
              </div>
              <div class="st-detail-rank">${selRank > 0 ? `LV.${selRank}/3` : 'LOCKED'}</div>
            </div>

            <div class="st-preview-wrap">
              <div class="st-preview-label">LIVE VISUAL PREVIEW</div>
              <canvas id="skill-preview-canvas" width="320" height="176"></canvas>
            </div>

            <div class="st-ranks">${ranksPreviewHtml}</div>
            ${reqLabel}

            <div class="st-actions">
              ${
                selRank === 0
                  ? `<button class="action-btn primary ${canUnlock ? '' : 'disabled-btn'}" data-action="unlock" ${canUnlock ? '' : 'disabled'}>
                      UNLOCK (${selNode.unlockCost} SP)
                    </button>`
                  : `
                    ${
                      upgCost !== null
                        ? `<button class="action-btn gold ${canUpgrade ? '' : 'disabled-btn'}" data-action="upgrade" ${canUpgrade ? '' : 'disabled'}>
                            UPGRADE TO LV.${selRank + 1} (${upgCost} SP)
                          </button>`
                        : `<div class="st-maxed">★ MAX RANK</div>`
                    }
                    <button class="action-btn ${selEquipped ? '' : 'primary'}" data-action="equip" ${
                      !selEquipped && data.equippedCommands.length >= CONFIG.maxEquippedCommands
                        ? 'disabled'
                        : selEquipped && data.equippedCommands.length <= 1
                        ? 'disabled'
                        : ''
                    }>
                      ${
                        selEquipped
                          ? data.equippedCommands.length <= 1
                            ? 'MIN 1 EQUIPPED'
                            : 'UNEQUIP'
                          : data.equippedCommands.length >= CONFIG.maxEquippedCommands
                          ? 'SLOTS FULL (4/4)'
                          : 'EQUIP'
                      }
                    </button>
                  `
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelector('[data-action="close"]')?.addEventListener('click', () => {
    stopSkillPreview();
    callbacks.onClose();
  });
  container.querySelectorAll('[data-select]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = (el as HTMLElement).dataset.select as CommandId;
      if (id) onSelect(id);
    });
  });
  container.querySelector('[data-action="unlock"]')?.addEventListener('click', () => {
    callbacks.onUnlock(selectedId);
  });
  container.querySelector('[data-action="upgrade"]')?.addEventListener('click', () => {
    callbacks.onUpgrade(selectedId);
  });
  container.querySelector('[data-action="equip"]')?.addEventListener('click', () => {
    callbacks.onToggleEquip(selectedId);
  });

  const canvas = container.querySelector('#skill-preview-canvas') as HTMLCanvasElement | null;
  if (canvas) {
    startSkillPreview(canvas, selNode, selDef.keyword);
  }
}

function startSkillPreview(canvas: HTMLCanvasElement, node: SkillNodeDef, keyword: string): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2 + 6;
  const loopSec = 3.0;
  const triggerAt = 1.05;
  const startTime = performance.now();

  const demoEnemies = [
    { angle: -2.4, dist0: 0.85, word: 'word', isDecoy: false },
    { angle: -0.7, dist0: 0.78, word: 'fast', isDecoy: false },
    { angle: 0.55, dist0: 0.72, word: 'fake', isDecoy: true },
    { angle: 2.35, dist0: 0.88, word: 'type', isDecoy: false },
  ];

  const drawFrame = (now: number) => {
    const t = ((now - startTime) / 1000) % loopSec;
    const active = t >= triggerAt;
    const p = active ? Math.min(1, (t - triggerAt) / 1.45) : 0;

    // Background
    ctx.fillStyle =
      node.previewEffect === 'ice' && active
        ? '#0c1b28'
        : node.previewEffect === 'time' && active
        ? '#170f28'
        : node.previewEffect === 'over' && active
        ? '#1f160b'
        : '#0b0e14';
    ctx.fillRect(0, 0, w, h);

    // Mini radar rings
    ctx.strokeStyle = 'rgba(139, 148, 158, 0.14)';
    ctx.lineWidth = 1;
    for (const r of [34, 62, 82]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Active shockwave VFX
    if (
      active &&
      (node.previewEffect === 'pulse' ||
        node.previewEffect === 'nova' ||
        node.previewEffect === 'ice' ||
        node.previewEffect === 'time' ||
        node.previewEffect === 'over' ||
        node.previewEffect === 'mark' ||
        node.previewEffect === 'heal')
    ) {
      const waveR = 14 + p * (node.previewEffect === 'pulse' ? 68 : 95);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = node.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Player core
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + t * 0.6;
      const r = 13 + (active && node.previewEffect === 'heal' ? Math.sin(p * Math.PI) * 3 : 0);
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = '#161b22';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = active ? node.color : '#38bdf8';
    ctx.stroke();
    ctx.restore();

    // Enemies
    for (let i = 0; i < demoEnemies.length; i++) {
      const e = demoEnemies[i];
      let d = e.dist0 - t * 0.14;
      let alpha = e.isDecoy ? 0.55 : 1;
      let color = e.isDecoy ? '#9ca3af' : '#38bdf8';
      let label = e.word;

      if (active) {
        if (node.previewEffect === 'pulse' || node.previewEffect === 'nova') {
          if (e.isDecoy) alpha = Math.max(0, 0.55 - p * 2.2);
          else d += (node.previewEffect === 'nova' ? 0.34 : 0.22) * (1 - Math.pow(1 - p, 2));
        } else if (node.previewEffect === 'ice') {
          d = e.dist0 - triggerAt * 0.14;
          color = '#67e8f9';
        } else if (node.previewEffect === 'time') {
          d = e.dist0 - triggerAt * 0.14 - (t - triggerAt) * 0.04;
          color = '#c084fc';
        } else if (node.previewEffect === 'echo' && i < 2) {
          d = e.dist0 - triggerAt * 0.14 + 0.16 * p;
          color = '#818cf8';
        } else if (node.previewEffect === 'zap' && i === 1) {
          if (p < 0.35) {
            ctx.save();
            ctx.strokeStyle = '#a78bfa';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(e.angle) * d * 88, cy + Math.sin(e.angle) * d * 68);
            ctx.stroke();
            ctx.restore();
          }
          alpha = Math.max(0, 1 - p * 2.5);
        } else if (node.previewEffect === 'dash' && i === 0) {
          if (p < 0.35) {
            ctx.save();
            ctx.strokeStyle = '#3fb950';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(e.angle) * d * 88, cy + Math.sin(e.angle) * d * 68);
            ctx.stroke();
            ctx.restore();
          }
          alpha = Math.max(0, 1 - p * 2.5);
        } else if (node.previewEffect === 'mark' && i === 1) {
          color = '#facc15';
          label = '2.5×';
        } else if (node.previewEffect === 'heal') {
          color = '#3fb950';
          d += 0.14 * p;
        } else if (node.previewEffect === 'over') {
          color = '#f59e0b';
        }
      }

      if (alpha <= 0.02) continue;
      const ex = cx + Math.cos(e.angle) * Math.min(0.95, Math.max(0.24, d)) * 96;
      const ey = cy + Math.sin(e.angle) * Math.min(0.95, Math.max(0.24, d)) * 66;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#161b22';
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ex, ey, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = color;
      ctx.fillText(label, ex, ey - 10);
      ctx.restore();
    }

    // Simulated typing command bar
    const cmdText = `/${keyword}`;
    const shownLen = active ? cmdText.length : Math.floor((t / triggerAt) * cmdText.length);
    const typed = cmdText.slice(0, Math.max(1, shownLen));
    ctx.fillStyle = 'rgba(13, 17, 23, 0.9)';
    ctx.fillRect(10, 10, 96, 22);
    ctx.strokeStyle = active ? node.color : '#f59e0b';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(10, 10, 96, 22);
    ctx.font = '800 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = active ? node.color : '#f59e0b';
    ctx.fillText(typed + (active ? ' ✓' : '_'), 16, 25);

    if (active && node.previewEffect === 'heal') {
      ctx.font = '800 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#3fb950';
      ctx.fillText('+1 HP', cx, cy - 22 - p * 12);
    } else if (active && node.previewEffect === 'over') {
      ctx.font = '800 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f59e0b';
      ctx.fillText('×2.0 SCORE', cx, cy - 22 - p * 8);
    } else if (active && node.previewEffect === 'ice') {
      ctx.font = '800 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#67e8f9';
      ctx.fillText('FROZEN', w - 10, 24);
    } else if (active && node.previewEffect === 'time') {
      ctx.font = '800 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#c084fc';
      ctx.fillText('0.35× SPEED', w - 10, 24);
    }

    previewRafId = requestAnimationFrame(drawFrame);
  };

  previewRafId = requestAnimationFrame(drawFrame);
}
