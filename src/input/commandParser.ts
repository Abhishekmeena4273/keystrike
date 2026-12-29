import type { ActiveCommandState, CommandDef, CommandId } from '../core/types';
import { COMMAND_MAP } from '../content/commands';

export interface CommandMatch {
  def: CommandDef;
  state: ActiveCommandState;
  ready: boolean;
  exact: boolean;
}

export function getCommandMatches(
  buffer: string,
  commands: ActiveCommandState[]
): CommandMatch[] {
  const clean = buffer.trim().toLowerCase();
  const out: CommandMatch[] = [];
  for (const state of commands) {
    const def = COMMAND_MAP[state.id];
    if (clean === '' || def.keyword.startsWith(clean)) {
      const ready = isCommandReady(state, def);
      out.push({
        def,
        state,
        ready,
        exact: def.keyword === clean,
      });
    }
  }
  return out;
}

export function isCommandReady(state: ActiveCommandState, def?: CommandDef): boolean {
  const d = def ?? COMMAND_MAP[state.id];
  if (d.perWaveLimit !== undefined && state.usesLeftThisWave <= 0) return false;
  return state.cooldownLeft <= 0.001;
}

export function resolveCommand(
  buffer: string,
  commands: ActiveCommandState[],
  autoTriggerExact: boolean
): { id: CommandId; exact: boolean } | null {
  const matches = getCommandMatches(buffer, commands);
  const exact = matches.find((m) => m.exact);
  if (exact) return { id: exact.def.id, exact: true };
  if (!autoTriggerExact && matches.length === 1) {
    return { id: matches[0].def.id, exact: false };
  }
  return null;
}
