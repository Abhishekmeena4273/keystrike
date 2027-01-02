import type { GameEngine } from '../core/engine';

const IGNORED_KEYS = new Set([
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'Dead',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Insert',
  'Delete',
]);

export interface KeyInputEvent {
  key: string;
  repeat?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  preventDefault?: () => void;
}

/**
 * Pure, DOM-free keyboard router.
 * NOTE: Space NEVER enters command mode and is silently ignored between words
 * so standard typing muscle memory is preserved without penalty.
 */
export function handleKeyInput(engine: GameEngine, e: KeyInputEvent): void {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.repeat) return;
  if (IGNORED_KEYS.has(e.key)) return;

  const key = e.key;
  const phase = engine.phase;

  if (
    key === 'Tab' ||
    key === ' ' ||
    key === '/' ||
    key === 'Escape' ||
    key === 'Backspace' ||
    key === 'Enter'
  ) {
    e.preventDefault?.();
  }

  // Global Monkeytype-style Tab -> Enter instant restart chord
  if (key === 'Tab') {
    if (phase !== 'title') {
      engine.armRestart();
    }
    return;
  }

  if (engine.restartArmed) {
    if (key === 'Enter') {
      engine.restartRun();
      return;
    }
    engine.cancelRestartArm();
  }

  if (phase === 'title') {
    if (key === 'Enter') {
      engine.startNewRun();
    } else if (key.toLowerCase() === 'p') {
      engine.cycleWordPack();
    } else if (key.toLowerCase() === 'a') {
      engine.toggleAdaptive();
    } else if (key.toLowerCase() === 'd') {
      engine.toggleDaily();
    } else if (key.toLowerCase() === 's') {
      engine.cycleSoundPreset();
    }
    return;
  }

  if (phase === 'paused') {
    if (key === 'Escape' || key === 'Enter') {
      engine.togglePause();
    } else if (key.toLowerCase() === 's') {
      engine.cycleSoundPreset();
    } else if (key.toLowerCase() === 'q') {
      engine.returnToTitle();
    }
    return;
  }

  if (phase === 'summary') {
    if (key === 'Enter') {
      engine.restartRun();
    } else if (key === 'Escape') {
      engine.returnToTitle();
    } else if (key.toLowerCase() === 's') {
      engine.cycleSoundPreset();
    }
    return;
  }

  // ===== PLAYING COMBAT INPUT =====
  if (engine.commandMode) {
    if (key === 'Escape') {
      engine.exitCommandMode();
    } else if (key === 'Backspace') {
      engine.backspaceCommand();
    } else if (key === 'Enter') {
      engine.submitCommand(false);
    } else if (key.length === 1 && /[a-z]/i.test(key)) {
      engine.appendCommandChar(key.toLowerCase());
    }
    return;
  }

  // Dedicated prefix key: '/' ONLY
  if (key === '/') {
    engine.enterCommandMode();
    return;
  }

  // Space only types inside multi-word phrases; otherwise silently ignored
  if (key === ' ') {
    const locked = engine.getLockedEnemy();
    if (locked && locked.word[locked.typedIndex] === ' ') {
      engine.processCombatChar(' ');
    }
    return;
  }

  if (key === 'Escape') {
    if (engine.lockedEnemyId !== null) {
      engine.unlockTarget();
    } else {
      engine.togglePause();
    }
    return;
  }

  if (key === 'Backspace') {
    if (engine.lockedEnemyId !== null) {
      engine.unlockTarget();
    }
    return;
  }

  if (key.length === 1) {
    engine.processCombatChar(key);
  }
}
