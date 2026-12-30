import type { ExtendedPersistenceData } from '../storage/persistence';
import { THEMES } from '../render/themes';
import { SWITCH_PROFILES } from '../audio/switchProfiles';

export function renderSettingsOverlay(
  container: HTMLElement,
  data: ExtendedPersistenceData,
  callbacks: {
    onClose: () => void;
    onChangeTheme: (id: string) => void;
    onChangeSwitch: (id: string) => void;
    onToggleMusic: () => void;
    onCycleFontScale: () => void;
    onCycleShake: () => void;
    onToggleStrictCase: () => void;
  }
): void {
  const curTheme = THEMES.find((t) => t.id === data.settings.themeId)?.name ?? 'MIDNIGHT';
  const curSwitch = SWITCH_PROFILES.find((s) => s.id === data.settings.switchProfile)?.name ?? 'PBT THOCK';
  const fontScale = data.settings.fontScale ?? 1;
  const shakeMode = (data.settings.shakeMode ?? 'full').toUpperCase();

  container.innerHTML = `
    <div class="modal-backdrop">
      <div class="inspector-box" style="max-width:620px">
        <div class="inspector-head">
          <div>
            <h2>SETTINGS & ACCESSIBILITY</h2>
            <div class="sub">Saved automatically · Works mid-run when paused</div>
          </div>
          <button class="action-btn" data-action="close">[O / ESC] CLOSE</button>
        </div>

        <div class="settings-list">
          <button class="setting-row" data-action="theme">
            <span>VISUAL THEME</span>
            <strong>${curTheme}</strong>
          </button>
          <button class="setting-row" data-action="switch">
            <span>SWITCH SOUND PROFILE</span>
            <strong>${curSwitch}</strong>
          </button>
          <button class="setting-row" data-action="music">
            <span>ADAPTIVE SYNTH PULSE</span>
            <strong style="color:${data.settings.musicEnabled ? 'var(--green)' : 'var(--muted)'}">${
              data.settings.musicEnabled ? 'ON' : 'OFF'
            }</strong>
          </button>
          <button class="setting-row" data-action="font">
            <span>WORD PLAQUE FONT SCALE</span>
            <strong>${fontScale.toFixed(2)}×</strong>
          </button>
          <button class="setting-row" data-action="shake">
            <span>SCREEN SHAKE</span>
            <strong>${shakeMode}</strong>
          </button>
          <button class="setting-row" data-action="strict">
            <span>CODE PACK STRICT CASE</span>
            <strong style="color:${data.settings.strictCase ? 'var(--gold)' : 'var(--muted)'}">${
              data.settings.strictCase ? 'ON' : 'OFF'
            }</strong>
          </button>
        </div>
      </div>
    </div>
  `;

  container.querySelector('[data-action="close"]')?.addEventListener('click', callbacks.onClose);
  container.querySelector('[data-action="theme"]')?.addEventListener('click', () => {
    const idx = THEMES.findIndex((t) => t.id === (data.settings.themeId ?? 'midnight'));
    callbacks.onChangeTheme(THEMES[(idx + 1) % THEMES.length].id);
  });
  container.querySelector('[data-action="switch"]')?.addEventListener('click', () => {
    const idx = SWITCH_PROFILES.findIndex((s) => s.id === (data.settings.switchProfile ?? 'thock'));
    callbacks.onChangeSwitch(SWITCH_PROFILES[(idx + 1) % SWITCH_PROFILES.length].id);
  });
  container.querySelector('[data-action="music"]')?.addEventListener('click', callbacks.onToggleMusic);
  container.querySelector('[data-action="font"]')?.addEventListener('click', callbacks.onCycleFontScale);
  container.querySelector('[data-action="shake"]')?.addEventListener('click', callbacks.onCycleShake);
  container.querySelector('[data-action="strict"]')?.addEventListener('click', callbacks.onToggleStrictCase);
}
