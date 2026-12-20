# fm1-web v2: tablet, more presets, drum kits, microphone samples

- **Slug**: fm1-web-v2
- **Stage**: Research
- **Critical**: no
- **Done**: none
- **Parent effort**: `.scratch/fm1-web/` (shipped: 6-op FM engine, 128 presets, device UI, Web MIDI, Netlify site)

## Owner's request (verbatim)

"optimize for tablet use. Also inlcude more presets. inlcude also whole drum kits with different styles. Check for free avaiable resources. Also simple sample via microphone should be possible"

## Tier

full. Four stages plus review, artifacts under `.scratch/fm1-web-v2/`. Repo `~/gitrepos/fm1-web`, branch `main`, live at https://fm1-web.netlify.app.

## What exists today (known, do not re-derive)

- Engine: `src/engine/*` pure TS DSP (6-op FM voice, 12 voices, 32 algorithms, 6 effects,
  arp, 16-step seq, 2 banks), `src/engine/worklet.ts` AudioWorklet processor, `src/audio/engine.ts`
  main-thread engine with `renderOffline` and message protocol (`src/engine/protocol.ts`).
- Presets: `src/engine/presets/` holds 128 clean-room patches, `SLOTS_PER_BANK = 32`, 4 banks,
  `PRESETS`, `BANKS`, `getPreset`. Store holds selected slot, user presets, settings, effects,
  transport, seq. PRESETS page renders one bank of 32 names.
- UI: device replica (`src/ui/Device.tsx`, `Lcd.tsx`, `Controls.tsx`, `Keys.tsx`,
  `src/ui/device.css` 393 lines, 27 keys F3–G5, 14 buttons, 7 encoders, 240×240 LCD).
- MIDI: opt-in Web MIDI (`src/midi/`), `requestMIDIAccess()` with no arguments, never sysex.
- Deploy: `netlify.toml` (SPA rewrite, immutable assets), `npm run deploy` script, GitHub
  `maverock24/fm1-web`.
- Gate: `npm run check` = typecheck && lint && test:ci, 243 Vitest tests; 3 Playwright specs
  (engine, device, midi) 15 tests; `scripts/check-presets.mjs` validates the bank.
- Host: no audio output, curl/wget blocked, Chromium cached, Playwright works headless.

## Questions the code must answer before design

- **Q1 Free resources for drums and sounds**: which drum sample kits and synthetic drum sources
  are freely available under licences that allow redistribution (CC0, CC-BY with attribution,
  MIT), where (freesound/archive.org/GitHub/npm packs/sfz/VCSL/free sample repos), in which
  formats and sizes, and what is actually downloadable from this machine (curl blocked; browser
  via chrome-devtools MCP, npm registry, git clone)? Record licence text per source. Also:
  are there free DX7 patch banks usable for more presets (licence-safe) or must we keep authoring
  clean-room presets?
- **Q2 Drum kits in the model**: how should "whole drum kits with different styles" work in this
  app? Options to evaluate against the code: (a) synthesized drum voices built from the existing
  FM engine or a dedicated percussion kernel (kick/snare/hat/tom/clap/perc), mapped to keys or
  sequencer steps; (b) sample-based kits (one-shot PCM samples played by the worklet, exported
  from a one-shots bank); (c) both. What styles are reasonable (electro/808, acoustic-ish, lo-fi,
  industrial, latin/perc)? How do multiple kits coexist with FM voice patches? How are they
  loaded from the UI and how many kits fit?
- **Q3 Microphone sampling**: how does a browser simple sampler work on tablet and desktop:
  `getUserMedia` permission flow (https secure context, gesture), capture via `AudioWorklet`/
  `AudioContext` + `ScriptProcessor`/`MediaRecorder`, trimming, downmix, normalisation,
  assigning the recorded sample to a key or a kit slot, holding PCM in memory/localStorage limits
  (quota), and iOS/iPadOS Safari 2026 behaviour for getUserMedia + Web Audio + AudioWorklet.
  Also whether samples can be saved across reloads (IndexedDB vs base64 localStorage).
- **Q4 Tablet optimisation**: current layout facts (CSS breakpoints, touch target sizes of
  buttons/encoders/keys in `src/ui/device.css`, `Controls.tsx`, `Keys.tsx`, viewport meta in
  `index.html`), iPad/Android tablet concerns: touch-action, pointer events, hover reliance,
  double-tap zoom, safe-area, orientation (portrait vs landscape), screen sizes (768–1366 CSS px),
  performance of the worklet on mobile Safari/Chrome, wake/autoplay gesture, and how the LCD
  240×240 plus 27 keys plus 21 controls should lay out on a tablet.
- **Q5 More presets**: how the current slot/bank model limits growth (store PRESET_SLOT_COUNT,
  `selectPreset`, PRESETS page, `userPresets` slot indexing, persistence keys, `getPreset`),
  what changes to hold more banks (e.g. 8 banks × 32 = 256, or 16 × 32 = 512), bank selector UI on
  a 240×240 LCD, and the runtime cost of a larger bank (memory, validation script, tests).
- **Q6 Sample playback in the engine**: how the existing worklet/kernel would play one-shot PCM
  samples (protocol message shapes for sample upload, voice stealing with FM voices, mixing with
  FM, effects chain routing, memory in the worklet, transferring `Float32Array` via
  postMessage/transferable), and the test approach for sample playback with no audio device
  (OfflineAudioContext numbers, decode from a small generated test buffer).

## Done criteria

`research.md` answers Q1–Q6 with a citation per claim (URL or `file:line`), or marks
`unresolved` with a reason. Enough to design on.
