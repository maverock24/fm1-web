# Design tree — fm1-web

## End state

A static web app at `~/gitrepos/fm1-web`, deployed to Netlify, that plays as a clean-room M-VAVE
FM-1: a 6-operator, 32-algorithm, 12-voice FM synthesizer (DX7-structured voice data), a 128-slot
clean-room preset bank, an arpeggiator, a 16-step sequencer and the six effects, driven by a
device-style panel (240×240 LCD pages, 14 buttons, 7 encoders, 27 keys F3–G5) with mouse, computer
keyboard and opt-in Web MIDI input. One `npm run check` gate, Playwright specs, GitHub Actions CI,
a Netlify site.

## Out of scope

- M-VAVE firmware, ROM data, disassembly, the factory preset bank, the 59-byte per-slot flash layout.
- SysEx, firmware flashing, talking to a physical FM-1 over USB-MIDI, Bluetooth MIDI.
- SMK-37 variant, sampling/audio input, MIDI clock sync from a DAW (internal clock only in v1).
- Accounts, server functions, multiplayer, analytics.

## Decisions

### D1. Engine: clean-room Web Audio FM synth — settled (owner, 2026-12-20)

- **Status**: settled
- **Blocked by**: none
- **Decision**: own Web Audio FM engine; no firmware, no ROM, no code from fm1-emu.

### D2. Stack: Vite + React + TypeScript — settled (owner, 2026-12-20)

- **Status**: settled
- **Blocked by**: none
- **Decision**: plain web stack, Netlify deploy, gate conventions matching Quizzy.

### D3. Scope: full instrument in v1 — settled (owner, 2026-12-20)

- **Status**: settled
- **Blocked by**: none
- **Decision**: 6 operators, 32 algorithms, preset bank, arpeggiator, 16-step sequencer, 6 effects,
  Web MIDI, device-style UI.

### D4. Delivery: new repo + deploy now — settled (owner, 2026-12-20)

- **Status**: settled
- **Blocked by**: none
- **Decision**: `~/gitrepos/fm1-web`, GitHub `maverock24/fm1-web`, Netlify site created from this
  machine, push straight to main.

### D5. Voice model: full DX7-style voice — settled (owner, Design round 1)

- **Status**: settled
- **Blocked by**: none
- **Decision**: the voice data mirrors the DX7 VCED the hardware runs: per operator 4 rates + 4
  levels, KRS, velocity sens, key scaling, ratio/fixed + coarse/fine/detune, level; pitch envelope
  4R/4L; LFO; feedback 0–7; algorithm 0–31; transpose; 10-char name.

### D6. Preset bank: 128 curated clean-room patches — settled (owner, Design round 1)

- **Status**: settled
- **Blocked by**: none
- **Decision**: 8 hand-designed patch families x 16 tuned variations = 128 patches in 4 banks of 32,
  unique names and categories, validated by a script and a Vitest invariant suite (every slot
  legal, non-silent, no duplicate parameter sets).

### D7. UI shape: device replica — settled (owner, Design round 1)

- **Status**: settled
- **Blocked by**: none
- **Decision**: one responsive device surface: 240x240 LCD with pages (HOME, ALGORITHM, ENV, LFO,
  FX, GLO, ARP, SEQ, PRESETS), 14 buttons (OCT- OCT+ FX SEL ENV LFO EDIT GLO HOME SAVE ARP SEQ PLAY
  REC), 7 encoders (SELECT ALGORITHM KNOB1-4 PRESETS), 27 keys F3-G5. Laptop keyboard notes and
  mouse/touch on the keys.

### D8. Languages: English only — settled (owner, Design round 1)

- **Status**: settled
- **Blocked by**: none
- **Decision**: English-only UI, no i18n sweep job.

### D9. GitHub repo visibility: public — settled (owner, Design round 1)

- **Status**: settled
- **Blocked by**: none
- **Decision**: public GitHub repo `maverock24/fm1-web`.

### D10. DSP architecture — settled by orchestrator (technical, not a human preference)

- **Status**: settled
- **Blocked by**: none (D5, D7 settled)
- **Decision**: one AudioWorklet processor built on a pure TypeScript DSP module
  (`src/engine/dsp.ts`: sample-by-sample 6-op phase-modulation, 32-algorithm routing table from
  msfa/Dexed, per-op EG, feedback, LFO, pitch envelope, 12-voice allocator with steal-oldest,
  sustain pedal). All six effects live in the same kernel (biquad filter, waveshaper distortion,
  delay, chorus, phaser, Schroeder/FDN reverb) so Node/Vitest and OfflineAudioContext test the same
  math. Arp and sequencer clock run on a sample counter inside the kernel with frame-deadline
  events. Sample rate comes from the AudioContext.

### D11. Test strategy — settled by orchestrator

- **Status**: settled
- **Blocked by**: none
- **Decision**: Vitest in Node on the pure DSP and on patch/algorithm/preset invariants; Playwright
  Chromium specs assert wiring (worklet module loads, OfflineAudioContext render in-page is
  non-silent with expected spectral peak, UI interaction, stubbed `requestMIDIAccess`). Never an
  audibility claim (no audio device on this host).

### D12. Stack versions — settled from research Q6

- **Status**: settled
- **Blocked by**: none
- **Decision**: Vite 8, React 19, TypeScript pinned `~6.0.3` (typescript-eslint peer `<6.1`),
  ESLint 10 flat config + typescript-eslint 8 + Prettier 3, Vitest 5, Playwright (match the cached
  chromium), Netlify CLI 27 via `npx --yes netlify-cli`. Scripts `dev`, `build`, `preview`,
  `typecheck`, `lint`, `test`, `test:ci`, `e2e`, `format`, `check` = typecheck && lint && test:ci.

### D13. Netlify deploy — settled from research Q6

- **Status**: settled
- **Blocked by**: none
- **Decision**: `netlify.toml` with `npm run build`, `publish = "dist"`, `NODE_VERSION = "24"`,
  SPA 200 rewrite, immutable `/assets/*` cache, no-cache `index.html`, security headers. Deploy
  from this machine with the stored Netlify credentials; GitHub repo via `gh repo create`.

### D14. MIDI input — settled from research Q5

- **Status**: settled
- **Blocked by**: none
- **Decision**: progressive enhancement behind an "Enable MIDI input" click: permission query,
  `requestMIDIAccess()` with no options (never `sysex`), note on/off, CC1/2/4/7/11 mapped to the
  researched effect/mix CCs, program change selects presets (PC 0 = preset 1), pitch bend. Honest
  "not supported in this browser" panel on Safari.

### D15. Persistence and docs — settled by orchestrator

- **Status**: settled
- **Blocked by**: none
- **Decision**: localStorage only for the edit buffer, user-saved presets and global settings.
  Single page, no router. Repo carries `AGENTS.md`, `docs/environment.md` (machine facts from
  research), `.githooks/pre-commit` (untracked-source guard + `npm run check`), CI at
  `.github/workflows/checks.yml` with pinned `ubuntu-24.04`.

### D16. Repo skeleton — settled by orchestrator (from research Q6)

- **Status**: settled
- **Blocked by**: none
- **Decision**: `index.html`, `src/main.tsx`, `src/App.tsx`, `src/engine/*` (pure DSP, worklet
  wrapper, patch types, preset bank), `src/ui/*` (LCD pages, buttons, encoders, keyboard),
  `src/state/*` (store, localStorage), `src/midi/*` (Web MIDI), `e2e/*`, `scripts/*`,
  `.githooks/pre-commit`, `.github/workflows/checks.yml`, `netlify.toml`, `AGENTS.md`,
  `docs/environment.md`, `.gitignore` (node_modules, dist, .netlify, test-results,
  playwright-report, `.scratch/*/cost/`, `ACTIVE`).

### D17. CI jobs — settled by orchestrator

- **Status**: settled
- **Blocked by**: D8 (settled)
- **Decision**: two jobs on `ubuntu-24.04`, Node 22: `gate` (`npm ci`, `npm run check`) and
  `browser-specs` (chromium install, each spec file invoked explicitly with `--workers=1
  --project=chromium`, report uploaded on failure). No i18n job (D8).
