import type { CommandId, GameSnapshot, PersonalBest, SoundPreset } from '../core/types';
import type { GameEngine } from '../core/engine';
import { WORD_PACKS } from '../content/wordPicker';
import { COMMAND_MAP } from '../content/commands';
import { getRankForXp } from '../content/skillTree';

export function soundLabel(preset: SoundPreset): string {
  if (preset === 'thock_synth') return 'THOCK + SYNTH';
  if (preset === 'thock_only') return 'THOCK ONLY';
  return 'MUTE';
}

export interface TitleExtraOptions {
  onOpenSkillTree?: () => void;
  onOpenCareer?: () => void;
  onOpenSettings?: () => void;
  onOpenFeedback?: () => void;
  achievementCount?: number;
  achievementTotal?: number;
  skillPoints?: number;
  totalXp?: number;
  equippedCommands?: CommandId[];
}

export function renderTitleOverlay(
  container: HTMLElement,
  snap: GameSnapshot,
  pb: PersonalBest | null,
  engine: GameEngine,
  extra: TitleExtraOptions = {}
): void {
  const pack = WORD_PACKS[snap.settings.wordPack];
  const { rank } = getRankForXp(extra.totalXp ?? 0);
  const sp = extra.skillPoints ?? 0;
  const equippedList = extra.equippedCommands ?? ['pulse'];
  const equippedText = equippedList
    .map((id) => `/${COMMAND_MAP[id].keyword}`)
    .join(' ');
  const hintCmd = `/${COMMAND_MAP[equippedList[0] ?? 'pulse'].keyword}`;

  container.innerHTML = `
    <div class="title-screen">
      <div class="title-brand">
        <h1>KEY<span>STRIKE</span></h1>
        <div class="title-sub">ENDLESS TYPING SPEED & PRECISION TRAINER</div>
      </div>

      ${
        pb
          ? `<div class="title-pb">PB: ${pb.score.toLocaleString()} PTS · ${pb.wpm} WPM · ${pb.accuracy}% ACC · LV.${pb.level}</div>`
          : `<div class="title-pb">RANK ${rank} · ${sp} SP AVAILABLE</div>`
      }

      <div class="title-controls">
        <div class="toggle-chip" data-action="pack">
          <span><span class="k">[P]</span> PACK</span>
          <span class="v">${pack.label}</span>
        </div>
        <div class="toggle-chip" data-action="adaptive">
          <span><span class="k">[A]</span> ADAPTIVE</span>
          <span class="v ${snap.settings.adaptiveEnabled ? '' : 'off'}">${
            snap.settings.adaptiveEnabled ? 'ON (WPM)' : 'FIXED'
          }</span>
        </div>
        <div class="toggle-chip" data-action="daily">
          <span><span class="k">[D]</span> DAILY</span>
          <span class="v ${snap.settings.isDaily ? 'gold' : 'off'}">${
            snap.settings.isDaily ? snap.settings.seed : 'OFF'
          }</span>
        </div>
        <div class="toggle-chip" data-action="sound">
          <span><span class="k">[S]</span> SOUND</span>
          <span class="v">${soundLabel(snap.settings.soundPreset)}</span>
        </div>
        <div class="toggle-chip" data-action="skills" style="grid-column: span 2; border-color:${sp > 0 ? 'rgba(245,158,11,0.6)' : 'rgba(56,189,248,0.45)'}">
          <span><span class="k">[T]</span> COMMAND SKILL TREE · <span style="color:var(--cyan)">${equippedText}</span></span>
          <span class="v ${sp > 0 ? 'gold' : ''}">${sp > 0 ? `${sp} SP ★` : `RANK ${rank}`}</span>
        </div>
        <div class="toggle-chip" data-action="career">
          <span><span class="k">[C]</span> CAREER</span>
          <span class="v">${extra.achievementCount ?? 0}/${extra.achievementTotal ?? 18} ★</span>
        </div>
        <div class="toggle-chip" data-action="settings">
          <span><span class="k">[O]</span> SETTINGS</span>
          <span class="v" style="color:var(--muted);font-size:0.74rem">Themes & Audio</span>
        </div>
        <div class="toggle-chip" data-action="feedback" style="grid-column: span 2">
          <span><span class="k">[F]</span> FEEDBACK</span>
          <span class="v" style="color:var(--muted);font-size:0.74rem">Bugs · Ideas · Balance</span>
        </div>
      </div>

      <button class="start-btn" data-action="start">[ENTER] PLAY</button>

      <div class="title-hints">
        <span><kbd>/</kbd> Command Mode (<kbd>${hintCmd}</kbd>)</span>
        <span><kbd>Space</kbd> Ignored between words</span>
        <span><kbd>Esc</kbd> Unlock Target</span>
        <span><kbd>Tab</kbd>+<kbd>Enter</kbd> Instant Restart</span>
        <span>Typo = <strong style="color:#f43f5e">×0.5 Mult + Surge</strong></span>
      </div>
    </div>
  `;

  container.querySelector('[data-action="pack"]')?.addEventListener('click', () => engine.cycleWordPack());
  container.querySelector('[data-action="adaptive"]')?.addEventListener('click', () => engine.toggleAdaptive());
  container.querySelector('[data-action="daily"]')?.addEventListener('click', () => engine.toggleDaily());
  container.querySelector('[data-action="sound"]')?.addEventListener('click', () => engine.cycleSoundPreset());
  container.querySelector('[data-action="skills"]')?.addEventListener('click', () => extra.onOpenSkillTree?.());
  container.querySelector('[data-action="career"]')?.addEventListener('click', () => extra.onOpenCareer?.());
  container.querySelector('[data-action="settings"]')?.addEventListener('click', () => extra.onOpenSettings?.());
  container.querySelector('[data-action="feedback"]')?.addEventListener('click', () => extra.onOpenFeedback?.());
  container.querySelector('[data-action="start"]')?.addEventListener('click', () => engine.startNewRun());
}
