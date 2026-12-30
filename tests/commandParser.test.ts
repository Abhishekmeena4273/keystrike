import { describe, it, expect } from 'vitest';
import { getCommandMatches, isCommandReady, resolveCommand } from '../src/input/commandParser';
import type { ActiveCommandState } from '../src/core/types';

describe('commandParser', () => {
  const cmds: ActiveCommandState[] = [
    { id: 'nova', level: 1, cooldownLeft: 0, usesLeftThisWave: 99 },
    { id: 'ice', level: 1, cooldownLeft: 3.5, usesLeftThisWave: 99 },
    { id: 'heal', level: 1, cooldownLeft: 0, usesLeftThisWave: 0 },
  ];

  it('returns all commands on empty buffer and filters by prefix', () => {
    expect(getCommandMatches('', cmds)).toHaveLength(3);
    expect(getCommandMatches('no', cmds).map((m) => m.def.id)).toEqual(['nova']);
    expect(getCommandMatches('zzz', cmds)).toHaveLength(0);
  });

  it('evaluates cooldown and per-wave readiness accurately', () => {
    expect(isCommandReady(cmds[0])).toBe(true);
    expect(isCommandReady(cmds[1])).toBe(false);
    expect(isCommandReady(cmds[2])).toBe(false);
  });

  it('resolves exact matches and unique prefixes on manual submit', () => {
    expect(resolveCommand('nova', cmds, true)).toEqual({ id: 'nova', exact: true });
    expect(resolveCommand('no', cmds, true)).toBeNull();
    expect(resolveCommand('no', cmds, false)).toEqual({ id: 'nova', exact: false });
  });
});
