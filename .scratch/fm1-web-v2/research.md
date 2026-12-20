# Research — fm1-web-v2 (merged)

Sources: `research/1.md` (free resources and licences), `research/2.md` (drums model, microphone,
sample playback: code facts and partial web facts), `research/3.md` (tablet layout facts, preset
bank growth facts). Full citations stay in those files.

## Q1 — Free resources, licences, downloadability

- **CC0, verified and cloneable**: `sfzinstruments/virtuosity_drums` (CC0 LICENSE, 2.6 GB WAV/FLAC,
  full acoustic kit, 7 mic layers, cloned OK); `sfzinstruments/karoryfer.*` drums (CC0, 754 MB for
  frankensnare, snare only); `sfzinstruments/body_percussion` (CC0, claps); FreePats World and Rare
  Percussion (CC0, 8.3 MiB WAV: cajon, bongos, clap, claves, congas, darbuka, tambourine, shaker);
  FreePats Electric/Synth Percussion (CC0, 1.8 MiB WAV, 808/909-flavoured vintage kit); VCSL (CC0,
  5 GB, clone runs out of /tmp space).
- **CC-BY 4.0 (notice file required)**: WilkinsonAudio.NakedDrums, DrumGizmo.MuldjordKit, FreePats
  acoustic drum kit (223 MiB WAV).
- **MIT**: npm `@teropa/drumkit` v1.1.0, 13 MP3 one-shots, 180 KB total (kick, snare x3, hats x4,
  toms x3, crash, ride); tarball has no LICENSE text so quote the repo copyright in a notices file.
  Fetched with `npm pack` OK.
- **Excluded**: Freesound (login required; per-sound licences vary incl. NC); TidalCycles
  Dirt-Samples 808/909 (no licence file at all, cloned OK but not redistributable); magazine
  "free for personal use" packs (no grant = all rights reserved); archive.org (JS-only search,
  `unresolved`); MusicRadar (404, `unresolved`).
- **Machine facts**: `git clone https` works; npm registry works; curl/wget blocked; `/tmp` is a
  6.8 GB tmpfs and a 4.8 GB VCSL checkout filled it; Python urllib reaches freepats HTTP 200 but
  `.7z` unpack was not tested.
- **DX7/FM patch banks**: no reviewed bank carries a CC0/MIT/CC-BY grant on the patch data
  (`mmontag/dx7-synth-js` is MIT code but `ROM1A.SYX` is Yamaha factory data; Dexed is GPL-3.0 and
  ships no banks). **Clean-room authoring of presets stays required.**
- Size budget: 4 kits x 16 one-shots x 0.2 s mono 16-bit 48 kHz = ~1.17 MiB raw WAV; @teropa MP3 set
  is 180 KB; FreePats synth perc is 1.8 MiB WAV.

## Q2 — Where drums plug into the engine (code facts)

- One global `Patch` and one `Allocator` (12 voices) per `Kernel`; `setPatch` updates live voices in
  place, so a per-note drum map cannot be sent as a patch (`src/engine/dsp.ts`, `allocator.ts`).
  A drum map belongs inside the allocator/kernel (pick a patch per note), or as PCM one-shots.
- Notes reach `Allocator.noteOn` through `applySeqEvent` and live `noteOn` (the latter through the
  arp unless `arp.mode === 6`), so a drum zone must be resolved at or below `Allocator.noteOn`
  (`src/engine/dsp.ts:211-226`).
- On-screen keys are fixed F3–G5 = MIDI 53–79 (`src/ui/Keys.tsx:1,19-21`); notes 36–51 are not on
  the on-screen keyboard (laptop keyboard reaches them via octave shift, `Keys.tsx:96-98`).
  A drum zone inside 53..79 or a remappable key layout is required.
- FM percussion primitives already exist: fixed-frequency operator mode (1 Hz–9.7 kHz, key
  independent, `src/engine/operator.ts:10,37-38`), pitch envelope 4R/4L, 32 algorithms + feedback
  op, `opEnableMask`, fast EG rates. Synthesised kits need no new DSP.
- A PCM player would be a sibling of `Allocator` inside `Kernel` summing into `mono` before
  `chain.process` (effects apply to samples too), `src/engine/dsp.ts:143-179`.
- `MESSAGE_TYPES` is a closed allow-list; new message types (kit, sample upload) must be added to
  `src/engine/protocol.ts` and the `EngineEvent` union in `types.ts`.
- LCD pages: `PAGES` order in `src/state/store.ts:31-53`; KNOB1..4 per-page mapping table in
  `src/ui/Controls.tsx:103-119`.
- Persistence: localStorage JSON under `fm1web.v1.*`, quota errors swallowed (`persistence.ts:195-209`).
  No IndexedDB in the app.

## Q3 — Microphone sampling (facts and gaps)

- No capture code exists. Engine context is created lazily in `start()` from a user gesture
  (`src/audio/engine.ts:140-147`, `src/App.tsx:107-134`).
- MDN: `getUserMedia()` prompts for permission, produces a `MediaStream`; secure context required;
  errors `NotAllowedError`, `NotFoundError`, `NotReadableError`, `SecurityError`.
- `AudioWorkletNode.port` is a `MessagePort`; `postMessage` supports a transfer list, so a
  `Float32Array` buffer can be uploaded to the worklet without copying (MDN).
- `unresolved`: iPadOS Safari `getUserMedia` inside an installed Home Screen web app; exact
  permission-policy wording; MediaRecorder output formats across engines; IndexedDB vs
  localStorage quota numbers; autoplay-gesture rules for Safari 26/27. Design must treat microphone
  as progressive enhancement with an honest unsupported message.
- Worklet race: `renderOffline` uses a `sync`/`ack` handshake before `resume()`; any sample upload
  in an offline render must be posted before the sync (`src/audio/engine.ts:93-113`).

## Q4 — Tablet layout facts

- `src/ui/device.css` (393 lines) has **zero media queries**. `.fm1-device` capped at 760 px
  (`:73-82`); `.fm1-lcd` fixed 240x240 with `overflow: hidden` (`:84-105`); key row capped at
  720x96 (`:217-228`), white keys ~45 px wide; buttons ~26–28 px tall (`:282-291`); encoder dials
  32x32 px (`:307-317`); labels 9–11 px.
- `index.html:5` viewport meta lacks `viewport-fit=cover`; `.fm1-app` uses `min-height: 100vh`
  (`device.css:338`), not `dvh`; no `env(safe-area-inset-*)` anywhere; no manifest.
- `touch-action: none` on keys and dials; buttons are click-only `<button>` (no pointerdown pressed
  state, no `touch-action: manipulation`); no `:hover` rules; wheel handler calls `preventDefault()`.
- Landscape 1024x768 / 1366x1024: ~560–620 px of stacked content before browser chrome, exceeds the
  visible height of an iPad in landscape.
- Playwright registers only Desktop Chrome; no viewport, touch or mobile specs; e2e uses `page.mouse`.
- `unresolved`: web primary sources for iPadOS Safari 26/27 audio unlock, AudioWorklet, Home Screen
  app rules, safe-area behaviour, and exact iPad/Android CSS-pixel sizes (child ran out of turns).

## Q5 — Growing the preset bank

- Bank: `SLOTS_PER_BANK = 32`, 4 banks (2 families x 16 each), `PRESETS = BANKS.flat()`,
  `PRESET_SLOT_COUNT = PRESETS.length` (auto-grows), `getPreset` throws outside range
  (`src/engine/presets/index.ts:22-59`, `store.ts:80`).
- User presets live in the same 0..N-1 slot space and overwrite factory slots; stored slots are
  clamped to the current max on load (`persistence.ts:122`), so growing the bank keeps old saves.
- PRESETS page recomputes bounds as `BANKS.length * SLOTS_PER_BANK` (`PresetsPage.tsx:14-22`) and
  renders 32 rows in a clipping 240x240 box (needs scrolling or paging when banks grow).
- PRESETS encoder drags 6 px per slot; 512 slots = 3072 px drag, unusable without a bank jump.
- Measured: presets.test.ts render check 2412 ms for 128 presets (18.8 ms each) → ~4.8 s at 256,
  ~9.6 s at 512 against a 30 s timeout.
- Validator and tests hard-code structure: `BANK_LAYOUT` 4 rows, `EXPECTED_PER_FAMILY = 16`,
  `half = slot % 32 < 16`, `PresetCategory` union of 8 names, `toHaveLength(4)` / `128`,
  `getPreset(128)` throw (`scripts/check-presets.mjs:21-26,46-48,104,123-130`,
  `presets.test.ts:21-36,76-81,150`).
- `getCategory` is a linear `PRESETS.find` by identity then name (`index.ts:54-59`).

## Q6 — Sample playback in the worklet

- `Kernel.renderInto` mixes mono, runs `EffectsChain.process(mono, count)` once per block, then
  master + soft limiter (knee 0.8, tanh ceiling 1.0) and copies to both channels
  (`src/engine/dsp.ts:57-66,143-188`).
- One-shot PCM player: own bounded slot pool (FM `Allocator`'s `VoiceSnapshot` is FM-shaped),
  sum into `mono` before `chain.process`; buffer retention policy needed in the worklet.
- Offline test surface: `Kernel` direct renders in Vitest (`dsp.test.ts` helpers) and
  `renderOffline` in Playwright with peak/RMS/Goertzel bin assertions; sample upload messages must
  go out before the `sync` message.
- `unresolved`: spec text confirming transferable ArrayBuffer support in all engines' worklet ports.

## Machine facts

Node v24.23.0, npm 11.21.3, gh 2.46.0 (maverock24), Netlify token in `~/.config/netlify/config.json`,
no global netlify binary (npx --yes netlify-cli), Playwright chromium cached, no audio device,
curl/wget blocked, `/tmp` 6.8 GB tmpfs (clones must go elsewhere), ~23 GB free on `/`.
