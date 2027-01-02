import './style.css';
import { GameEngine } from './core/engine';
import { TypedEventBus } from './core/events';
import type { CommandId } from './core/types';
import { handleKeyInput } from './input/keyHandler';
import { SynthAudio } from './audio/synthAudio';
import { CanvasRenderer } from './render/canvasRenderer';
import {
  getEquippedLoadout,
  getPersonalBest,
  getWeakKeys,
  loadPersistence,
  recordRun,
  savePersistence,
  toggleEquipCommand,
  unlockCommandNode,
  upgradeCommandNode,
} from './storage/persistence';
import { renderTitleOverlay } from './ui/titleOverlay';
import { renderHudOverlay } from './ui/hudOverlay';
import { renderSummaryOverlay } from './ui/summaryOverlay';
import { renderCareerOverlay } from './ui/careerOverlay';
import { renderSettingsOverlay } from './ui/settingsOverlay';
import { renderFeedbackOverlay } from './ui/feedbackOverlay';
import { renderSkillTreeOverlay, stopSkillPreview } from './ui/skillTreeOverlay';
import { applyTheme } from './render/themes';
import type { SwitchProfileId } from './audio/switchProfiles';
import { ACHIEVEMENTS, ACHIEVEMENT_MAP } from './content/achievements';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const titleLayer = document.getElementById('title-layer')!;
const hudLayer = document.getElementById('hud-layer')!;
const summaryLayer = document.getElementById('summary-layer')!;
const modalLayer = document.getElementById('modal-layer')!;
const toastLayer = document.getElementById('toast-layer')!;

const persistence = loadPersistence();
applyTheme(persistence.settings.themeId ?? 'midnight');
const bus = new TypedEventBus();
const audio = new SynthAudio(bus, persistence.settings.soundPreset);
audio.setSwitchProfile((persistence.settings.switchProfile as SwitchProfileId) ?? 'thock');
audio.setMusicEnabled(persistence.settings.musicEnabled ?? false);
const renderer = new CanvasRenderer(canvas, bus);
renderer.setAccessibility({
  fontScale: persistence.settings.fontScale ?? 1,
  shakeMode: persistence.settings.shakeMode ?? 'full',
  themeId: persistence.settings.themeId ?? 'midnight',
});

const engine = new GameEngine(
  bus,
  {
    wordPack: persistence.settings.wordPack,
    adaptiveEnabled: persistence.settings.adaptiveEnabled,
    soundPreset: persistence.settings.soundPreset,
    strictCase: persistence.settings.strictCase,
  },
  {
    getLoadout: () => getEquippedLoadout(persistence),
    onSettingsChanged: (s) => {
      persistence.settings.wordPack = s.wordPack;
      persistence.settings.adaptiveEnabled = s.adaptiveEnabled;
      persistence.settings.soundPreset = s.soundPreset;
      persistence.settings.strictCase = s.strictCase;
      audio.setPreset(s.soundPreset);
      savePersistence(persistence);
    },
    onRunFinished: (settings, stats, netWpm, accuracy) => {
      const res = recordRun(persistence, settings, stats, netWpm, accuracy);
      engine.setWeakKeyTargets(getWeakKeys(persistence));
      for (const id of res.newAchievements) {
        const def = ACHIEVEMENT_MAP[id];
        if (def) {
          bus.emit('toast', { text: `★ ACHIEVEMENT: ${def.name}`, color: def.color });
        }
      }
      return res;
    },
  }
);
engine.setWeakKeyTargets(getWeakKeys(persistence));
engine.setCustomWords(persistence.customWords);

let uiDirty = true;
let hudTickAccum = 0;
let careerOpen = false;
let settingsOpen = false;
let feedbackOpen = false;
let skillTreeOpen = false;
let selectedSkillId: CommandId = 'pulse';
let lastFormula: string | null = null;
let lastFormulaTimer = 0;

bus.on('ui:dirty', () => {
  uiDirty = true;
});

bus.on('enemy:kill', ({ enemy, breakdown }) => {
  if (enemy.kind === 'risk' || enemy.kind === 'boss' || enemy.kind === 'brute') {
    lastFormula = `LAST KO: ${breakdown.basePoints} × ${breakdown.streakMult.toFixed(2)}${
      breakdown.commandMult > 1 ? ` × ${breakdown.commandMult.toFixed(2)}` : ''
    }${breakdown.levelMult > 1 ? ` × ${breakdown.levelMult.toFixed(2)}` : ''}${
      breakdown.wordTypeBonus > 1 ? ` × ${breakdown.wordTypeBonus.toFixed(1)}` : ''
    } = +${breakdown.total.toLocaleString()}`;
    lastFormulaTimer = 2.6;
  }
});

bus.on('toast', ({ text, color }) => {
  const el = document.createElement('div');
  el.className = 'toast';
  el.style.color = color ?? '#e6edf3';
  el.textContent = text;
  toastLayer.appendChild(el);
  window.setTimeout(() => el.remove(), 1400);
});

window.addEventListener('keydown', (e) => {
  audio.unlock();
  const k = e.key.toLowerCase();

  if (skillTreeOpen) {
    if (k === 't' || e.key === 'Escape') {
      e.preventDefault();
      skillTreeOpen = false;
      stopSkillPreview();
      uiDirty = true;
    }
    return;
  }
  if ((engine.phase === 'title' || engine.phase === 'summary') && k === 't') {
    e.preventDefault();
    skillTreeOpen = true;
    uiDirty = true;
    return;
  }

  if (careerOpen) {
    if ((e.target as HTMLElement | null)?.tagName === 'TEXTAREA') {
      if (e.key === 'Escape') {
        careerOpen = false;
        uiDirty = true;
      }
      return;
    }
    if (k === 'c' || e.key === 'Escape') {
      e.preventDefault();
      careerOpen = false;
      uiDirty = true;
    }
    return;
  }
  if (engine.phase === 'title' && k === 'c') {
    e.preventDefault();
    careerOpen = true;
    uiDirty = true;
    return;
  }

  if (settingsOpen) {
    if (k === 'o' || e.key === 'Escape') {
      e.preventDefault();
      settingsOpen = false;
      uiDirty = true;
    }
    return;
  }
  if ((engine.phase === 'title' || engine.phase === 'paused') && k === 'o') {
    e.preventDefault();
    settingsOpen = true;
    uiDirty = true;
    return;
  }

  if (feedbackOpen) {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT') {
      if (e.key === 'Escape') {
        feedbackOpen = false;
        uiDirty = true;
      }
      return;
    }
    if (k === 'f' || e.key === 'Escape') {
      e.preventDefault();
      feedbackOpen = false;
      uiDirty = true;
    }
    return;
  }
  if ((engine.phase === 'title' || engine.phase === 'summary' || engine.phase === 'paused') && k === 'f') {
    e.preventDefault();
    feedbackOpen = true;
    uiDirty = true;
    return;
  }

  handleKeyInput(engine, e);
});

window.addEventListener('resize', () => {
  renderer.resize();
});

function syncOverlays(): void {
  const snap = engine.getSnapshot();
  const phase = snap.phase;

  titleLayer.classList.toggle('hidden', phase !== 'title');
  hudLayer.classList.toggle('hidden', phase !== 'playing' && phase !== 'paused');
  summaryLayer.classList.toggle('hidden', phase !== 'summary');
  modalLayer.classList.toggle(
    'hidden',
    !skillTreeOpen && !settingsOpen && !careerOpen && !feedbackOpen && phase !== 'paused'
  );

  if (phase === 'title') {
    const pb = getPersonalBest(persistence, snap.settings);
    renderTitleOverlay(titleLayer, snap, pb, engine, {
      onOpenSkillTree: () => {
        skillTreeOpen = true;
        uiDirty = true;
      },
      onOpenCareer: () => {
        careerOpen = true;
        uiDirty = true;
      },
      onOpenSettings: () => {
        settingsOpen = true;
        uiDirty = true;
      },
      onOpenFeedback: () => {
        feedbackOpen = true;
        uiDirty = true;
      },
      achievementCount: persistence.unlockedAchievements.length,
      achievementTotal: ACHIEVEMENTS.length,
      skillPoints: persistence.skillPoints,
      totalXp: persistence.xp,
      equippedCommands: persistence.equippedCommands,
    });
  } else if (phase === 'playing' || phase === 'paused') {
    const pb = getPersonalBest(persistence, snap.settings);
    renderHudOverlay(hudLayer, snap, {
      pb,
      lastFormula: lastFormulaTimer > 0 ? lastFormula : null,
      showFormulaStrip: true,
    });
  } else if (phase === 'summary') {
    renderSummaryOverlay(
      summaryLayer,
      snap,
      engine,
      () => {
        skillTreeOpen = true;
        uiDirty = true;
      },
      () => {
        feedbackOpen = true;
        uiDirty = true;
      }
    );
  }

  if (!skillTreeOpen) {
    stopSkillPreview();
  }

  if (skillTreeOpen) {
    renderSkillTreeOverlay(
      modalLayer,
      persistence,
      selectedSkillId,
      (id) => {
        selectedSkillId = id;
        uiDirty = true;
      },
      {
        onClose: () => {
          skillTreeOpen = false;
          uiDirty = true;
        },
        onUnlock: (id) => {
          if (unlockCommandNode(persistence, id)) {
            bus.emit('toast', { text: `UNLOCKED /${id.toUpperCase()}!`, color: '#3fb950' });
            uiDirty = true;
          }
        },
        onUpgrade: (id) => {
          if (upgradeCommandNode(persistence, id)) {
            bus.emit('toast', { text: `UPGRADED /${id.toUpperCase()}!`, color: '#f59e0b' });
            uiDirty = true;
          }
        },
        onToggleEquip: (id) => {
          if (toggleEquipCommand(persistence, id)) {
            uiDirty = true;
          }
        },
      }
    );
  } else if (settingsOpen) {
    renderSettingsOverlay(modalLayer, persistence, {
      onClose: () => {
        settingsOpen = false;
        uiDirty = true;
      },
      onChangeTheme: (id) => {
        persistence.settings.themeId = id;
        applyTheme(id);
        renderer.setAccessibility({ themeId: id });
        savePersistence(persistence);
        uiDirty = true;
      },
      onChangeSwitch: (id) => {
        persistence.settings.switchProfile = id;
        audio.setSwitchProfile(id as SwitchProfileId);
        savePersistence(persistence);
        uiDirty = true;
      },
      onToggleMusic: () => {
        persistence.settings.musicEnabled = !persistence.settings.musicEnabled;
        audio.setMusicEnabled(persistence.settings.musicEnabled);
        savePersistence(persistence);
        uiDirty = true;
      },
      onCycleFontScale: () => {
        const cur = persistence.settings.fontScale ?? 1;
        const next = cur < 1.1 ? 1.12 : cur < 1.2 ? 1.25 : 1.0;
        persistence.settings.fontScale = next;
        renderer.setAccessibility({ fontScale: next });
        savePersistence(persistence);
        uiDirty = true;
      },
      onCycleShake: () => {
        const cur = persistence.settings.shakeMode ?? 'full';
        const next: 'full' | 'low' | 'off' = cur === 'full' ? 'low' : cur === 'low' ? 'off' : 'full';
        persistence.settings.shakeMode = next;
        renderer.setAccessibility({ shakeMode: next });
        savePersistence(persistence);
        uiDirty = true;
      },
      onToggleStrictCase: () => {
        const next = !persistence.settings.strictCase;
        persistence.settings.strictCase = next;
        engine.settings.strictCase = next;
        savePersistence(persistence);
        uiDirty = true;
      },
    });
  } else if (careerOpen) {
    renderCareerOverlay(modalLayer, persistence, {
      onClose: () => {
        careerOpen = false;
        uiDirty = true;
      },
      onStartWeakDrill: () => {
        careerOpen = false;
        engine.setWeakKeyTargets(getWeakKeys(persistence));
        engine.setWordPack('weak_keys');
        engine.startNewRun();
      },
      onReplaySeed: (seed) => {
        careerOpen = false;
        engine.startNewRun(seed);
      },
      onSaveCustomWords: (words) => {
        persistence.customWords = words;
        savePersistence(persistence);
        engine.setCustomWords(words);
        bus.emit('toast', { text: `SAVED ${words.length} CUSTOM WORDS`, color: '#3fb950' });
        uiDirty = true;
      },
    });
  } else if (feedbackOpen) {
    renderFeedbackOverlay(
      modalLayer,
      {
        snap,
        themeId: persistence.settings.themeId ?? 'midnight',
        switchProfile: persistence.settings.switchProfile ?? 'thock',
      },
      () => {
        feedbackOpen = false;
        uiDirty = true;
      }
    );
  } else if (phase === 'paused') {
    modalLayer.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box">
          <h2>PAUSED</h2>
          <p>Press <kbd>Esc</kbd> or <kbd>Enter</kbd> to resume.</p>
          <div class="modal-btn-grid">
            <button class="action-btn primary" data-action="resume">[ENTER] RESUME</button>
            <button class="action-btn" data-action="settings">[O] SETTINGS</button>
            <button class="action-btn" data-action="sound">[S] SOUND</button>
            <button class="action-btn gold" data-action="restart">[TAB+ENTER] RESTART</button>
            <button class="action-btn" data-action="title" style="grid-column: span 2">[Q] TITLE</button>
          </div>
        </div>
      </div>
    `;
    modalLayer.querySelector('[data-action="resume"]')?.addEventListener('click', () => engine.togglePause());
    modalLayer.querySelector('[data-action="settings"]')?.addEventListener('click', () => {
      settingsOpen = true;
      uiDirty = true;
    });
    modalLayer.querySelector('[data-action="sound"]')?.addEventListener('click', () => engine.cycleSoundPreset());
    modalLayer.querySelector('[data-action="restart"]')?.addEventListener('click', () => engine.restartRun());
    modalLayer.querySelector('[data-action="title"]')?.addEventListener('click', () => engine.returnToTitle());
  }
}

let lastTime = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  engine.step(dt);
  renderer.update(dt);
  if (lastFormulaTimer > 0) {
    lastFormulaTimer = Math.max(0, lastFormulaTimer - dt);
    if (lastFormulaTimer === 0) uiDirty = true;
  }

  const snap = engine.getSnapshot();
  audio.tickMusic(
    dt,
    snap.phase === 'playing',
    snap.streakMult,
    snap.enemies.some((e) => e.kind === 'boss')
  );
  renderer.render(snap);

  hudTickAccum += dt;
  if (uiDirty || (snap.phase === 'playing' && hudTickAccum >= 0.08)) {
    uiDirty = false;
    hudTickAccum = 0;
    syncOverlays();
  }

  requestAnimationFrame(frame);
}

syncOverlays();
requestAnimationFrame(frame);
