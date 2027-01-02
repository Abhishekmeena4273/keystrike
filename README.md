# KEYSTRIKE

**Play live:** https://keystrike-5x9.pages.dev/

Pure-keyboard endless typing speed & precision trainer built with **TypeScript**, **HTML5 Canvas**, **Web Audio API**, and **Vite** — zero runtime dependencies, zero mouse required, zero signup.

## Quick Start

```powershell
npm.cmd install
npm.cmd run dev      # Start dev server (http://localhost:5173)
npm.cmd test         # Run Vitest unit, simulation & soak test suite
npm.cmd run build    # Strict TypeScript check + Vite production build
```

## Features

- **Endless Arcade Typing Loop** with adaptive WPM pacing, clean-streak multipliers (up to `×5.00`), transparent score breakdowns, and **Daily Seeds**
- **Command Skill Tree (`T`)**: Earn XP/Skill Points between runs to unlock, upgrade (Lv. 1–3), and equip up to **4 active `/` commands** across 3 branches (`Control`, `Strike`, `Tempo`) with live visual previews
- **10 Instant `/` Commands**: `/pulse`, `/nova`, `/ice`, `/time`, `/echo`, `/zap`, `/dash`, `/over`, `/mark`, `/heal` (all unique starting letters)
- **Enemies & Bosses**: 10 enemy archetypes (`Grunt`, `Sprinter`, `Brute`, `Risk/Gold`, `Decoy`, `Splitter`, `Bomber`, `Juggernaut`, `Siphon`, `Jammer`) & 5 multi-phase bosses (`Mimic`, `Scrambler`, `Deadline`, `Hydra`, `Overlord`)
- **8 Word Packs**: English 1K/5K, Arcade/Meme, Sci-Fi/Cyber, Code/Dev (optional Strict Case), Gaming/Meta, Quotes/Flow, dynamic **Weak-Key Drill**, and editable **Custom Pack**
- **Career Dashboard (`C`)**: Lifetime QWERTY Error Heatmap, **18 Achievements**, Run History with Seed Replay, and Daily tracking
- **Procedural Mechanical Audio**: 5 synthesized switch profiles (`PBT Thock`, `Clicky Blue`, `Tactile Brown`, `Typewriter`, `Silky Linear`) + toggleable adaptive synth pulse
- **5 Themes & Accessibility**: Midnight, Terminal CRT, Amber CRT, Solarized, High-Contrast, font scaling, and screen-shake control

## Controls

- **Type enemy words** to lock on and fire (zero target stealing). Wrong key = Hardcore Typo (`×0.5` mult + enemy surge; keeps typed progress).
- **`/`**: Enter Command Mode (auto-fires on unique exact match).
- **`Space`**: Accepted inside multi-word phrases; silently ignored between words.
- **`Esc`** / **`Backspace`**: Unlock target (press `Esc` again to pause).
- **`Tab` → `Enter`**: Instant run restart.
- **Title**: `P` Pack · `A` Adaptive · `D` Daily · `S` Sound · `T` Command Skill Tree · `C` Career · `O` Settings · `Enter` Play.
- **Game Over**: `Enter` Run It Back · `T` Skill Tree · `Esc` Title · **Copy Result** button to share your run & seed.

## Deployment

`npm run build` outputs a pure static bundle to `dist/` with zero runtime dependencies:
- **Cloudflare Pages / Vercel / Netlify**: Build command `npm run build`, output directory `dist`.
- **GitHub Pages**: Set `base: '/keystrike/'` in `vite.config.ts`.
- **itch.io**: Set `base: './'` in `vite.config.ts` and upload a zip of `dist/`.
