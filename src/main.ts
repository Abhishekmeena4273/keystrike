import './style.css';
import { GameEngine } from './core/engine';
import { TypedEventBus } from './core/events';
import { handleKeyInput } from './input/keyHandler';
import { SynthAudio } from './audio/synthAudio';
import { CanvasRenderer } from './render/canvasRenderer';
import { loadPersistence, getPersonalBest, recordRun, savePersistence } from './storage/persistence';
import { renderTitleOverlay } from './ui/titleOverlay';
import { renderHudOverlay } from './ui/hudOverlay';
import { renderShopOverlay } from './ui/shopOverlay';
import { renderSummaryOverlay } from './ui/summaryOverlay';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const titleLayer = document.getElementById('title-layer')!;
const hudLayer = document.getElementById('hud-layer')!;
const shopLayer = document.getElementById('shop-layer')!;
const summaryLayer = document.getElementById('summary-layer')!;
const modalLayer = document.getElementById('modal-layer')!;
const toastLayer = document.getElementById('toast-layer')!;

const persistence = loadPersistence();
const bus = new TypedEventBus();
const audio = new SynthAudio(bus, persistence.settings.soundPreset);
const renderer = new CanvasRenderer(canvas, bus);

const engine = new GameEngine(
  bus,
  {
    wordPack: persistence.settings.wordPack,
    adaptiveEnabled: persistence.settings.adaptiveEnabled,
    soundPreset: persistence.settings.soundPreset,
  },
  {
    onSettingsChanged: (s) => {
      persistence.settings.wordPack = s.wordPack;
      persistence.settings.adaptiveEnabled = s.adaptiveEnabled;
      persistence.settings.soundPreset = s.soundPreset;
      audio.setPreset(s.soundPreset);
      savePersistence(persistence);
    },
    onRunFinished: (settings, stats, netWpm, accuracy) =>
      recordRun(persistence, settings, stats, netWpm, accuracy),
  }
);

let uiDirty = true;
let hudTickAccum = 0;

bus.on('ui:dirty', () => {
  uiDirty = true;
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
  shopLayer.classList.toggle('hidden', phase !== 'between_wave');
  summaryLayer.classList.toggle('hidden', phase !== 'summary');
  modalLayer.classList.toggle('hidden', phase !== 'paused' && phase !== 'sector_victory');

  if (phase === 'title') {
    const pb = getPersonalBest(persistence, snap.settings);
    renderTitleOverlay(titleLayer, snap, pb, engine);
  } else if (phase === 'playing' || phase === 'paused') {
    renderHudOverlay(hudLayer, snap);
  } else if (phase === 'between_wave') {
    renderShopOverlay(shopLayer, snap, engine);
  } else if (phase === 'summary') {
    renderSummaryOverlay(summaryLayer, snap, engine);
  }

  if (phase === 'paused') {
    modalLayer.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box">
          <h2>PAUSED</h2>
          <p>Press <kbd>Esc</kbd> or <kbd>Enter</kbd> to resume.<br/><kbd>S</kbd> Sound · <kbd>Tab</kbd>+<kbd>Enter</kbd> Restart · <kbd>Q</kbd> Title</p>
        </div>
      </div>
    `;
  } else if (phase === 'sector_victory') {
    modalLayer.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box">
          <h2 style="color:#3fb950">SECTOR 3 CLEARED!</h2>
          <p>You crushed THE DEADLINE with <strong>${snap.score.toLocaleString()}</strong> points and <strong>${snap.netWpm} WPM</strong>.<br/>Push into <strong>Endless Mode</strong> with your broken build, or bank your stats now!</p>
          <div style="display:flex;gap:10px;justify-content:center;margin-top:6px">
            <button class="action-btn" data-action="finish">[S] FINISH RUN</button>
            <button class="action-btn primary" data-action="endless">[ENTER] ENDLESS</button>
          </div>
        </div>
      </div>
    `;
    modalLayer.querySelector('[data-action="finish"]')?.addEventListener('click', () => engine.finishRunToSummary(true));
    modalLayer.querySelector('[data-action="endless"]')?.addEventListener('click', () => engine.continueEndless());
  }
}

let lastTime = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  engine.step(dt);
  renderer.update(dt);

  const snap = engine.getSnapshot();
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
