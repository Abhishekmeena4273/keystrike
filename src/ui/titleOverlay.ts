import type { GameSnapshot, PersonalBest, SoundPreset } from '../core/types';
import type { GameEngine } from '../core/engine';
import { WORD_PACKS } from '../content/wordPicker';

export function soundLabel(preset: SoundPreset): string {
  if (preset === 'thock_synth') return 'THOCK + SYNTH';
  if (preset === 'thock_only') return 'THOCK ONLY';
  return 'MUTE';
}

export function renderTitleOverlay(
  container: HTMLElement,
  snap: GameSnapshot,
  pb: PersonalBest | null,
  engine: GameEngine
): void {
  const pack = WORD_PACKS[snap.settings.wordPack];
  container.innerHTML = `
    <div class="title-screen">
      <div class="title-brand">
        <h1>KEY<span>STRIKE</span></h1>
        <div class="title-sub">PURE-KEYBOARD ROGUELITE · ZERO MOUSE REQUIRED</div>
      </div>

      ${
        pb
          ? `<div class="title-pb">PB: ${pb.score.toLocaleString()} PTS · ${pb.wpm} WPM · ${pb.accuracy}% ACC · WAVE ${pb.wave}</div>`
          : ''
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
      </div>

      <button class="start-btn" data-action="start">[ENTER] PLAY</button>

      <div class="title-hints">
        <span><kbd>/</kbd> or <kbd>Space</kbd> Command Mode (<kbd>/nova</kbd>)</span>
        <span><kbd>Esc</kbd> Unlock Target</span>
        <span><kbd>Tab</kbd>+<kbd>Enter</kbd> Instant Restart</span>
        <span>Typo = <strong style="color:#f43f5e">×0.5 Mult + Surge</strong> (keeps word!)</span>
      </div>
    </div>
  `;

  container.querySelector('[data-action="pack"]')?.addEventListener('click', () => engine.cycleWordPack());
  container.querySelector('[data-action="adaptive"]')?.addEventListener('click', () => engine.toggleAdaptive());
  container.querySelector('[data-action="daily"]')?.addEventListener('click', () => engine.toggleDaily());
  container.querySelector('[data-action="sound"]')?.addEventListener('click', () => engine.cycleSoundPreset());
  container.querySelector('[data-action="start"]')?.addEventListener('click', () => engine.startNewRun());
}
