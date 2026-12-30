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
 * Pure, DOM-free keyboard router so unit tests can feed synthetic key events
 * directly into the exact same input logic the browser uses.
 */
export function handleKeyInput(engine: GameEngine, e: KeyInputEvent): void {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.repeat) return;
  if (IGNORED_KEYS.has(e.key)) return;

  const key = e.key;
  const phase = engine.phase;

  // Prevent browser defaults for navigation/typing keys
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
    // Any other key cancels restart arm cleanly and continues normally
    engine.cancelRestartArm();
  }

  // Phase-specific routing
  if (phase === 'title') {
    if (key === 'Enter' || key === ' ') {
      engine.startNewRun();
    } else if (key.toLowerCase() === 'p') {
      engine.cycleWordPack();
    } else if (key.toLowerCase() === 'a') {
      engine.toggleAdaptive();
    } else if (key.toLowerCase() === 'd') {
      engine.toggleDaily();
    } else if (key.toLowerCase() === 's') {
      engine.cycleSoundPreset();
    } else if (key.toLowerCase() === 'l') {
      engine.cycleCore();
    } else if (key.toLowerCase() === 'h') {
      engine.cycleAscension();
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

  if (phase === 'between_wave') {
    if (key === '1' || key === '2' || key === '3') {
      engine.pickDraftCard(Number(key) - 1);
    } else if (key === '4' || key === '5' || key === '6' || key === '7') {
      engine.buyShopOffer(Number(key) - 4);
    } else if (key.toLowerCase() === 'q') {
      engine.buyShopOffer(0);
    } else if (key.toLowerCase() === 'w') {
      engine.buyShopOffer(1);
    } else if (key.toLowerCase() === 'e') {
      engine.buyShopOffer(2);
    } else if (key.toLowerCase() === 'r') {
      engine.rerollCurrentShop();
    } else if (key === 'Enter') {
      engine.startNextWave();
    } else if (key.toLowerCase() === 's') {
      engine.cycleSoundPreset();
    }
    return;
  }

  if (phase === 'sector_victory') {
    if (key === 'Enter') {
      engine.continueEndless();
    } else if (key.toLowerCase() === 's') {
      engine.finishRunToSummary(true);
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
    } else if (key === 'Enter' || key === ' ') {
      engine.submitCommand(false);
    } else if (key.length === 1 && /[a-z]/i.test(key)) {
      engine.appendCommandChar(key.toLowerCase());
    }
    return;
  }

  // Dedicated prefix key: '/' from anywhere, OR Space while unlocked!
  if (key === '/') {
    engine.enterCommandMode();
    return;
  }

  if (key === ' ') {
    const locked = engine.getLockedEnemy();
    if (locked && locked.word[locked.typedIndex] === ' ') {
      // Typing a space inside a boss/arcade phrase!
      engine.processCombatChar(' ');
      return;
    }
    if (!locked) {
      engine.enterCommandMode();
      return;
    }
    // Space mid-word when next char is not space: ignore gently instead of false typo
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
    // Graceful target unlock without punishing progress
    if (engine.lockedEnemyId !== null) {
      engine.unlockTarget();
    }
    return;
  }

  if (key.length === 1) {
    engine.processCombatChar(key);
  }
}
