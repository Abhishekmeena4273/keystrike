import { CONFIG } from '../core/config';
import { SeededRng } from '../core/rng';
import type {
  ActiveCommandState,
  ActiveWeaponState,
  BetweenWaveState,
  DraftCard,
  PerkDef,
  PerkRarity,
  ShopOffer,
} from '../core/types';
import { PERKS } from '../content/perks';
import { COMMANDS, COMMAND_MAP } from '../content/commands';
import { WEAPONS, WEAPON_MAP } from '../content/weapons';
import { getActiveSynergies } from '../content/synergies';

export function buildBetweenWave(opts: {
  rng: SeededRng;
  sector: number;
  wave: number;
  gold: number;
  perks: Record<string, number>;
  commands: ActiveCommandState[];
  weapons: ActiveWeaponState[];
  coreHp: number;
  maxCoreHp: number;
  allowWeapons?: boolean;
  extraShopSlots?: number;
}): BetweenWaveState {
  const interestStacks = opts.perks['compound_interest'] ?? 0;
  const interestEarned =
    interestStacks > 0 ? Math.min(60 * interestStacks, Math.floor(opts.gold * 0.15 * interestStacks)) : 0;
  const waveGoldBonus = CONFIG.waveClearGoldBase + opts.wave * CONFIG.waveClearGoldPerWave;
  const rerollFree = (opts.perks['reroll_addict'] ?? 0) > 0;
  const syns = getActiveSynergies(opts.perks, opts.commands, opts.weapons);
  const priceMult = syns.some((s) => s.id === 'wholesale') ? 0.85 : 1.0;

  return {
    draftCards: rollDraftCards(opts.rng, opts.perks, opts.sector),
    draftPicked: false,
    shopOffers: rollShopOffers(
      opts.rng,
      opts.commands,
      opts.weapons,
      opts.coreHp,
      opts.maxCoreHp,
      opts.allowWeapons ?? true,
      opts.extraShopSlots ?? 0,
      priceMult
    ),
    rerollCost: rerollFree ? 0 : Math.round(CONFIG.baseRerollCost * priceMult),
    rerollsUsed: 0,
    interestEarned,
    waveGoldBonus,
    waveLabel: `SECTOR ${opts.sector} · WAVE ${opts.wave} CLEARED`,
  };
}

export function rerollShop(
  state: BetweenWaveState,
  rng: SeededRng,
  commands: ActiveCommandState[],
  weapons: ActiveWeaponState[],
  coreHp: number,
  maxCoreHp: number,
  perks: Record<string, number> = {},
  allowWeapons = true,
  extraShopSlots = 0
): BetweenWaveState {
  const syns = getActiveSynergies(perks, commands, weapons);
  const priceMult = syns.some((s) => s.id === 'wholesale') ? 0.85 : 1.0;
  const nextRerolls = state.rerollsUsed + 1;
  const nextCost = Math.round((CONFIG.baseRerollCost + nextRerolls * CONFIG.rerollCostStep) * priceMult);
  return {
    ...state,
    shopOffers: rollShopOffers(rng, commands, weapons, coreHp, maxCoreHp, allowWeapons, extraShopSlots, priceMult),
    rerollsUsed: nextRerolls,
    rerollCost: nextCost,
  };
}

export function rollDraftCards(rng: SeededRng, ownedPerks: Record<string, number>, sector: number): DraftCard[] {
  const eligible = PERKS.filter((p) => {
    const count = ownedPerks[p.id] ?? 0;
    if (!p.stackable && count >= 1) return false;
    if (p.stackable && p.maxStacks && count >= p.maxStacks) return false;
    return true;
  });

  const picked: PerkDef[] = [];
  const usedIds = new Set<string>();
  const rarityBoost = Math.min(0.18, (sector - 1) * 0.06);

  for (let i = 0; i < 3; i++) {
    const rarity = rollRarity(rng, rarityBoost);
    let bucket = eligible.filter((p) => p.rarity === rarity && !usedIds.has(p.id));
    if (bucket.length === 0) {
      bucket = eligible.filter((p) => !usedIds.has(p.id));
    }
    if (bucket.length === 0) break;
    const choice = rng.pick(bucket);
    usedIds.add(choice.id);
    picked.push(choice);
  }

  return picked.map((perk, idx) => ({
    perk,
    slotKey: String(idx + 1),
    picked: false,
  }));
}

export function rollShopOffers(
  rng: SeededRng,
  commands: ActiveCommandState[],
  weapons: ActiveWeaponState[],
  coreHp: number,
  maxCoreHp: number,
  allowWeapons = true,
  extraShopSlots = 0,
  priceMult = 1.0
): ShopOffer[] {
  const candidates: Omit<ShopOffer, 'slotKey' | 'purchased'>[] = [];

  // Commands (unlock or upgrade)
  for (const def of COMMANDS) {
    const owned = commands.find((c) => c.id === def.id);
    if (!owned) {
      candidates.push({
        id: `cmd_unlock_${def.id}`,
        kind: 'command_unlock',
        targetId: def.id,
        name: `/${def.keyword.toUpperCase()}`,
        tag: 'CMD',
        description: def.description(1),
        cost: Math.max(5, Math.round(def.baseCost * priceMult)),
        levelAfter: 1,
      });
    } else if (owned.level < def.maxLevel) {
      const nextLv = owned.level + 1;
      candidates.push({
        id: `cmd_upg_${def.id}_${nextLv}`,
        kind: 'command_upgrade',
        targetId: def.id,
        name: `/${def.keyword.toUpperCase()} LV.${nextLv}`,
        tag: 'UPG',
        description: COMMAND_MAP[def.id].description(nextLv),
        cost: Math.max(5, Math.round(def.upgradeCosts[owned.level - 1] * priceMult)),
        levelAfter: nextLv,
      });
    }
  }

  // Weapons (unlock or upgrade)
  if (allowWeapons) {
    for (const def of WEAPONS) {
      const owned = weapons.find((w) => w.id === def.id);
      if (!owned) {
        candidates.push({
          id: `wpn_unlock_${def.id}`,
          kind: 'weapon_unlock',
          targetId: def.id,
          name: def.name,
          tag: 'AUTO',
          description: def.description(1),
          cost: Math.max(5, Math.round(def.baseCost * priceMult)),
          levelAfter: 1,
        });
      } else if (owned.level < def.maxLevel) {
        const nextLv = owned.level + 1;
        candidates.push({
          id: `wpn_upg_${def.id}_${nextLv}`,
          kind: 'weapon_upgrade',
          targetId: def.id,
          name: `${def.name} LV.${nextLv}`,
          tag: 'UPG',
          description: WEAPON_MAP[def.id].description(nextLv),
          cost: Math.max(5, Math.round(def.upgradeCosts[owned.level - 1] * priceMult)),
          levelAfter: nextLv,
        });
      }
    }
  }

  // Core repair when damaged
  const shuffled = rng.shuffle(candidates);
  const picked: Omit<ShopOffer, 'slotKey' | 'purchased'>[] = [];
  if (coreHp < maxCoreHp) {
    picked.push({
      id: `repair_${rng.int(1000, 999999)}`,
      kind: 'repair',
      targetId: 'repair',
      name: 'Core Patch Kit',
      tag: 'HEAL',
      description: 'Immediately restore +1 Core Integrity HP.',
      cost: Math.max(5, Math.round(CONFIG.repairCost * priceMult)),
    });
  }

  const slotCount = 3 + extraShopSlots;
  for (const c of shuffled) {
    if (picked.length >= slotCount) break;
    picked.push(c);
  }

  const slotKeys = ['4', '5', '6', '7'];
  return picked.map((offer, i) => ({
    ...offer,
    slotKey: slotKeys[i] ?? String(i + 4),
    purchased: false,
  }));
}

function rollRarity(rng: SeededRng, boost: number): PerkRarity {
  const r = rng.next();
  if (r < 0.1 + boost * 0.5) return 'epic';
  if (r < 0.4 + boost) return 'rare';
  return 'common';
}
