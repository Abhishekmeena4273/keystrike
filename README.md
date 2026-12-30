# KEYSTRIKE

Pure-keyboard typing roguelite built with **TypeScript**, **HTML5 Canvas**, **Web Audio API**, and **Vite** — zero runtime dependencies, zero mouse required.

## Quick Start

```powershell
npm.cmd install
npm.cmd run dev      # Start dev server (http://localhost:5173)
npm.cmd test         # Run Vitest unit, integrity & soak test suite
npm.cmd run build    # Strict TypeScript check + Vite production build
```

## Features

- **5 Starter Cores** (`Striker`, `Overclocker`, `Architect`, `High Roller`, `Purist`)
- **38 Perks + 8 Set/Duo Synergies** with transparent Balatro-style scoring math
- **10 Instant Prefix Commands** (`/nova`, `/ice`, `/zap`, `/echo`, `/over`, `/heal`, `/pulse`, `/time`, `/mark`, `/dash` — all unique starting letters!)
- **7 Orbiting Auto-Weapons** (`Sentry`, `Blade Ring`, `Chain Coil`, `Plasma Mortar`, `Rail Beam`, `Interceptor Drone`, `Perimeter Mines`)
- **9 Enemy Archetypes** (`Grunt`, `Sprinter`, `Brute`, `Risk/Gold`, `Decoy`, `Splitter`, `Bomber`, `Juggernaut`, `Siphon`), **5 Sector Bosses** (`Mimic`, `Scrambler`, `Deadline`, `Hydra`, `Overlord`), & **5 Wave Mutators**
- **8 Word Packs**: English 1K/5K, Arcade/Meme, Sci-Fi/Cyber, Code/Dev (optional Strict Case), Gaming/Meta, Quotes/Flow, dynamic **Weak-Key Drill**, and editable **Custom Pack**
- **Career Dashboard**: Lifetime QWERTY Error Heatmap, 18 Achievements, Run History with Seed Replay, Daily Streaks, & Heat/Ascension levels (0–5)
- **Audio 2.0**: 5 procedural mechanical switch profiles (`PBT Thock`, `Clicky Blue`, `Tactile Brown`, `Typewriter`, `Silky Linear`) + toggleable adaptive synth pulse
- **5 Themes & Accessibility**: Midnight, Terminal CRT, Amber CRT, Solarized, High-Contrast Colorblind, font scaling, and screen-shake control

## Controls

- **Type enemy words** to lock on and fire (zero target stealing). Wrong key = Hardcore Typo (`×0.5` mult + surge, keeps typed progress).
- **`/`** or **`Space`** (unlocked): Command Mode (auto-fires on exact unique match).
- **`Esc`** / **`Backspace`**: Unlock target (or Pause when unlocked).
- **`Tab` → `Enter`**: Instant run restart.
- **Title**: `P` Pack · `A` Adaptive · `D` Daily · `L` Core · `H` Heat · `C` Career · `O` Settings · `S` Sound · `Enter` Play.
- **Pause / Shop**: `B` / `I` Build Inspector · `O` Settings · `1`–`3` Draft · `4`–`7` / `Q`/`W`/`E` Buy · `R` Reroll · `Enter` Next Wave.
