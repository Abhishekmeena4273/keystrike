import type { GameSnapshot } from '../core/types';
import type { GameEngine } from '../core/engine';
import { PERK_MAP } from '../content/perks';
import { COMMAND_MAP } from '../content/commands';
import { WEAPON_MAP } from '../content/weapons';

export function renderShopOverlay(
  container: HTMLElement,
  snap: GameSnapshot,
  engine: GameEngine,
  onInspectBuild?: () => void
): void {
  const bw = snap.betweenWave;
  if (!bw) return;

  const draftHtml = bw.draftCards
    .map((card, idx) => {
      const disabled = bw.draftPicked && !card.picked;
      return `
        <div class="card rarity-${card.perk.rarity} ${card.picked ? 'picked' : ''} ${disabled ? 'disabled' : ''}" data-draft="${idx}">
          <div class="card-top">
            <span class="card-tag ${card.perk.tag}">${card.perk.tag} · ${card.perk.rarity.toUpperCase()}</span>
            <kbd>${card.slotKey}</kbd>
          </div>
          <div class="card-title">${card.perk.name}</div>
          <div class="card-desc">${card.perk.description}</div>
          <div style="font-size:0.74rem;color:${card.picked ? '#3fb950' : '#8b949e'}">
            ${card.picked ? 'EQUIPPED' : 'FREE DRAFT'}
          </div>
        </div>
      `;
    })
    .join('');

  const shopHtml = bw.shopOffers
    .map((offer, idx) => {
      const canAfford = snap.gold >= offer.cost;
      const altKey = idx === 0 ? 'Q' : idx === 1 ? 'W' : 'E';
      return `
        <div class="card ${offer.purchased ? 'picked' : ''}" data-shop="${idx}">
          <div class="card-top">
            <span class="card-tag">${offer.tag}</span>
            <span><kbd>${offer.slotKey}</kbd> / <kbd>${altKey}</kbd></span>
          </div>
          <div class="card-title">${offer.name}</div>
          <div class="card-desc">${offer.description}</div>
          <div class="card-cost ${!canAfford && !offer.purchased ? 'cant' : ''}">
            ${offer.purchased ? 'OWNED' : `${offer.cost}g`}
          </div>
        </div>
      `;
    })
    .join('');

  const buildChips: string[] = [];
  for (const [id, count] of Object.entries(snap.perks)) {
    const p = PERK_MAP[id];
    if (p) buildChips.push(`<span class="build-chip">${p.name}${count > 1 ? ` ×${count}` : ''}</span>`);
  }
  for (const c of snap.commands) {
    buildChips.push(`<span class="build-chip" style="border-color:rgba(56,189,248,0.45);color:#38bdf8">/${COMMAND_MAP[c.id].keyword} L${c.level}</span>`);
  }
  for (const w of snap.weapons) {
    buildChips.push(`<span class="build-chip" style="border-color:rgba(245,158,11,0.45);color:#f59e0b">${WEAPON_MAP[w.id].name} L${w.level}</span>`);
  }

  container.innerHTML = `
    <div class="shop-screen">
      <div class="shop-header">
        <div>
          <h2>${bw.waveLabel}</h2>
          <div class="sub">
            Wave Bonus +${bw.waveGoldBonus}g${bw.interestEarned > 0 ? ` · Interest +${bw.interestEarned}g` : ''} · Core ${snap.coreHp}/${snap.maxCoreHp}
          </div>
        </div>
        <div style="text-align:right">
          <div style="font-size:0.7rem;color:#8b949e">GOLD</div>
          <div style="font-size:1.55rem;font-weight:800;color:#f59e0b">${snap.gold}g</div>
        </div>
      </div>

      <div class="shop-section">
        <div class="shop-section-title">
          <span>FREE PERK DRAFT ${bw.draftPicked ? '— PICKED' : '— CHOOSE 1'}</span>
          <span>PRESS <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></span>
        </div>
        <div class="card-grid">${draftHtml}</div>
      </div>

      <div class="shop-section">
        <div class="shop-section-title">
          <span>ARSENAL SHOP (COMMANDS & AUTO-WEAPONS)</span>
          <span>PRESS <kbd>4</kbd>–<kbd>${3 + bw.shopOffers.length}</kbd></span>
        </div>
        <div class="card-grid" style="${bw.shopOffers.length > 3 ? 'grid-template-columns:repeat(4,1fr)' : ''}">${shopHtml}</div>
      </div>

      ${
        bw.bossPacts?.length
          ? `<div class="shop-section">
              <div class="shop-section-title">
                <span style="color:var(--red)">OPTIONAL BOSS ALTAR PACTS (RISK / REWARD)</span>
                <span>CLICK TO SEAL</span>
              </div>
              <div class="pact-strip">
                ${bw.bossPacts
                  .map(
                    (p, i) => `<div class="pact-card ${p.taken ? 'taken' : ''}" data-pact="${i}">
                      <div>
                        <div style="font-weight:800;font-size:0.86rem;color:${p.color}">${p.name}</div>
                        <div class="pact-boon">+ ${p.boon}</div>
                        <div class="pact-curse">− ${p.curse}</div>
                      </div>
                      <span style="font-size:0.72rem;color:${p.taken ? 'var(--green)' : 'var(--muted)'}">${
                        p.taken ? 'SEALED' : 'OPTIONAL'
                      }</span>
                    </div>`
                  )
                  .join('')}
              </div>
            </div>`
          : ''
      }

      <div class="shop-footer">
        <div class="build-strip">${buildChips.join('')}</div>
        <div class="shop-actions">
          <button class="action-btn" data-action="inspect">[B] BUILD</button>
          <button class="action-btn gold" data-action="reroll">
            [R] REROLL (${bw.rerollCost === 0 ? 'FREE' : `${bw.rerollCost}g`})
          </button>
          <button class="action-btn primary" data-action="next">
            [ENTER] WAVE ${snap.wave + 1}
          </button>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-draft]').forEach((el) => {
    el.addEventListener('click', () => engine.pickDraftCard(Number((el as HTMLElement).dataset.draft)));
  });
  container.querySelectorAll('[data-shop]').forEach((el) => {
    el.addEventListener('click', () => engine.buyShopOffer(Number((el as HTMLElement).dataset.shop)));
  });
  container.querySelectorAll('[data-pact]').forEach((el) => {
    el.addEventListener('click', () => engine.takeBossPact(Number((el as HTMLElement).dataset.pact)));
  });
  container.querySelector('[data-action="inspect"]')?.addEventListener('click', () => onInspectBuild?.());
  container.querySelector('[data-action="reroll"]')?.addEventListener('click', () => engine.rerollCurrentShop());
  container.querySelector('[data-action="next"]')?.addEventListener('click', () => engine.startNextWave());
}
