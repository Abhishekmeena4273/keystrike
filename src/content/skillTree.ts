import type { CommandId } from '../core/types';

export type SkillBranchId = 'control' | 'strike' | 'tempo';

export interface SkillNodeDef {
  id: CommandId;
  branch: SkillBranchId;
  tier: number; // 0..3 within branch
  requires?: CommandId;
  unlockCost: number;
  upgradeCosts: [number, number]; // lv1->2, lv2->3
  color: string;
  tagline: string;
  previewEffect: 'pulse' | 'nova' | 'ice' | 'time' | 'echo' | 'zap' | 'dash' | 'over' | 'mark' | 'heal';
}

export interface BranchDef {
  id: SkillBranchId;
  name: string;
  subtitle: string;
  color: string;
}

export const SKILL_BRANCHES: readonly BranchDef[] = [
  {
    id: 'control',
    name: 'CONTROL',
    subtitle: 'Crowd space & recovery time',
    color: '#38bdf8',
  },
  {
    id: 'strike',
    name: 'STRIKE',
    subtitle: 'Precision eliminations & stuns',
    color: '#a78bfa',
  },
  {
    id: 'tempo',
    name: 'TEMPO',
    subtitle: 'Score surges & survivability',
    color: '#f59e0b',
  },
];

export const SKILL_NODES: readonly SkillNodeDef[] = [
  // Control Branch (pulse starter -> nova -> ice -> time)
  {
    id: 'pulse',
    branch: 'control',
    tier: 0,
    unlockCost: 0,
    upgradeCosts: [1, 2],
    color: '#22d3ee',
    tagline: 'Instant breathing room & decoy wipe',
    previewEffect: 'pulse',
  },
  {
    id: 'nova',
    branch: 'control',
    tier: 1,
    requires: 'pulse',
    unlockCost: 1,
    upgradeCosts: [1, 2],
    color: '#38bdf8',
    tagline: 'Full-arena knockback wave',
    previewEffect: 'nova',
  },
  {
    id: 'ice',
    branch: 'control',
    tier: 2,
    requires: 'nova',
    unlockCost: 2,
    upgradeCosts: [1, 2],
    color: '#67e8f9',
    tagline: 'Total arena freeze lock',
    previewEffect: 'ice',
  },
  {
    id: 'time',
    branch: 'control',
    tier: 3,
    requires: 'ice',
    unlockCost: 2,
    upgradeCosts: [2, 3],
    color: '#c084fc',
    tagline: 'Bullet-time typing dilation',
    previewEffect: 'time',
  },

  // Strike Branch (echo -> zap -> dash)
  {
    id: 'echo',
    branch: 'strike',
    tier: 0,
    unlockCost: 1,
    upgradeCosts: [1, 2],
    color: '#818cf8',
    tagline: 'Pin closest threats back',
    previewEffect: 'echo',
  },
  {
    id: 'zap',
    branch: 'strike',
    tier: 1,
    requires: 'echo',
    unlockCost: 2,
    upgradeCosts: [1, 2],
    color: '#a78bfa',
    tagline: 'Chain-lightning instant KO',
    previewEffect: 'zap',
  },
  {
    id: 'dash',
    branch: 'strike',
    tier: 2,
    requires: 'zap',
    unlockCost: 2,
    upgradeCosts: [2, 3],
    color: '#3fb950',
    tagline: 'Precision rail execution',
    previewEffect: 'dash',
  },

  // Tempo Branch (over -> mark -> heal)
  {
    id: 'over',
    branch: 'tempo',
    tier: 0,
    unlockCost: 1,
    upgradeCosts: [1, 2],
    color: '#f59e0b',
    tagline: 'Surge-proof turbo score state',
    previewEffect: 'over',
  },
  {
    id: 'mark',
    branch: 'tempo',
    tier: 1,
    requires: 'over',
    unlockCost: 1,
    upgradeCosts: [1, 2],
    color: '#facc15',
    tagline: 'Convert word to 2.5× bonus target',
    previewEffect: 'mark',
  },
  {
    id: 'heal',
    branch: 'tempo',
    tier: 2,
    requires: 'mark',
    unlockCost: 2,
    upgradeCosts: [2, 3],
    color: '#3fb950',
    tagline: 'Emergency core hull repair',
    previewEffect: 'heal',
  },
];

export const SKILL_NODE_MAP: Record<CommandId, SkillNodeDef> = Object.fromEntries(
  SKILL_NODES.map((n) => [n.id, n])
) as Record<CommandId, SkillNodeDef>;

export function canUnlockNode(
  id: CommandId,
  ranks: Partial<Record<CommandId, number>>,
  skillPoints: number
): boolean {
  const node = SKILL_NODE_MAP[id];
  if ((ranks[id] ?? 0) > 0) return false;
  if (node.requires && (ranks[node.requires] ?? 0) < 1) return false;
  return skillPoints >= node.unlockCost;
}

export function canUpgradeNode(
  id: CommandId,
  ranks: Partial<Record<CommandId, number>>,
  skillPoints: number
): boolean {
  const node = SKILL_NODE_MAP[id];
  const cur = ranks[id] ?? 0;
  if (cur < 1 || cur >= 3) return false;
  const cost = node.upgradeCosts[cur - 1];
  return skillPoints >= cost;
}

export function getUpgradeCost(id: CommandId, currentRank: number): number | null {
  const node = SKILL_NODE_MAP[id];
  if (currentRank < 1 || currentRank >= 3) return null;
  return node.upgradeCosts[currentRank - 1];
}

export function getRankForXp(totalXp: number): {
  rank: number;
  xpIntoRank: number;
  xpNeededForNext: number;
} {
  let rank = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  while (true) {
    const needed = 150 + (rank - 1) * 90;
    if (remaining < needed) {
      return { rank, xpIntoRank: remaining, xpNeededForNext: needed };
    }
    remaining -= needed;
    rank += 1;
  }
}
