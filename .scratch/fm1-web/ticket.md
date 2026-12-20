# Web version of the M-VAVE FM-1

- **Slug**: fm1-web
- **Stage**: Research
- **Critical**: no
- **Done**: none

## Owner's request

"build a web version of M-VAVE FM-1 i can deploy via netlify. In general use the same setup as Quizzy uses."

## Settled scope (owner answers, 2026-12-20)

1. **Engine**: own clean-room web FM synth. Web Audio 6-operator FM engine with 32 algorithms, a
   preset bank, arpeggiator, 16-step sequencer and 6 effects. Played with mouse, computer keyboard
   and Web MIDI. Device-style UI. No M-VAVE firmware, no ROM, no code taken from fm1-emu.
2. **Stack**: plain web stack, Vite + React + TypeScript. Deployed on Netlify with the same gate
   conventions as Quizzy (typecheck, lint, unit tests, Playwright browser specs, GitHub Actions CI).
3. **Scope**: the full instrument in v1.
4. **Delivery**: new repo at `~/gitrepos/fm1-web`, GitHub `maverock24/fm1-web`, Netlify site created
   and deployed from this machine with the existing Netlify CLI credentials. Push straight to main.

## Evidence already established (do not re-derive)

- M-VAVE FM-1 hardware from vendor listings and Synthtopia: pocket FM synthesizer, 6 operators, 32
  algorithms, 128 presets, arpeggiator, 16-step sequencer, 6 effects, 3.5 mm stereo out, built-in
  speaker, battery power, USB-MIDI, 3 MIDI channels. Front panel: 240x240 LCD, keys and encoders
  (stated in the fm1-emu README).
- `joakimeriksson/fm1-emu` emulates the FM-1 CPU, panel and audio and runs community firmwares in the
  browser via WASM. It ships no M-VAVE firmware and no factory presets. It is not the chosen route.
  It is a source of hardware facts only.
- `aroum/fm1-custom-fw` is a resource hub: custom firmwares, docs, MIDI SysEx protocol tools, flasher.
- Quizzy setup reference: `~/gitrepos/Quizzy/netlify.toml`, `package.json` gate scripts
  (typecheck / lint / test:ci / check), `.github/workflows/checks.yml`, `playwright.config.ts`.
- Machine facts (`~/gitrepos/Quizzy/docs/environment.md`): this host has no audio output. A browser
  runs Web Audio but nothing is audible. `curl`/`wget` are blocked; the browser and the agent CLI
  tools are the network route.
- Local tooling: `gh` is authenticated as `maverock24`. Netlify CLI credentials exist in
  `~/.config/netlify/config.json`; there is no global `netlify` binary, so use `npx netlify-cli`.

## Questions the code must answer before design

- **Q1 FM-1 voice architecture**: which parameters define one FM-1 voice? For each of the 6
  operators: frequency ratio or fixed mode, detune/coarse/fine, output level, envelope
  (attack/decay/sustain/release), feedback. What are the 32 algorithm routings (carrier assignment
  and feedback operator per algorithm)? Which of these are published as facts in docs
  (aroum/fm1-custom-fw docs, fm1-emu `docs/`, the Firmware Hub)?
- **Q2 Presets**: how does the stock firmware store a patch, is any factory preset data published
  under a licence we can use, and if not, what clean-room preset bank should we design (size,
  categories, how the 128 slots are filled)?
- **Q3 Global controls**: what are the 6 effects (kinds and parameters), the arpeggiator modes and
  settings, the 16-step sequencer settings, the practical polyphony, and what the 3 MIDI channels
  mean on the device?
- **Q4 Panel model**: what does the FM-1 front panel carry (LCD, number of keys, number of encoders
  and buttons, what each does), so the web UI echoes the device without copying its firmware UI?
- **Q5 Web audio engine constraints**: which Web Audio approach fits a 6-operator FM voice with
  polyphony (AudioWorklet phase-modulation DSP vs. an OscillatorNode graph)? How do we test audio in
  headless Chromium (OfflineAudioContext, Web MIDI stubbing)? What is the 2026 browser support for
  AudioWorklet and Web MIDI (Chrome, Firefox, Safari) and what permission flow does Web MIDI need?
- **Q6 Deploy scaffold**: which exact Vite + React + TS + ESLint + Vitest + Playwright conventions
  mirror Quizzy's gate (`npm run check`)? Which `netlify-cli` commands create a new site from this
  machine and deploy `dist`? What `netlify.toml` does a Vite SPA need (build command, publish dir,
  SPA redirect, headers)?

## Done criteria

`research.md` answers Q1 to Q6, each claim with a citation (URL or `file:line`), or marked
`unresolved` with a reason. The answers are enough to design on.
