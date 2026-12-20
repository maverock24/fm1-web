# Review — fm1-web-v2

Branch `main`, HEAD `1c604b7` (`chore(deploy): S25 v2 production deploy and live check`), diff since
`7efb91a`: 104 files changed, +10335 / -180, 25 commits (`d7c1bdc`..`1c604b7`). Working tree clean
except the untracked `.scratch/fm1-web-v2/`. No product file edited by this review.

## Gate

| Command | Result |
| --- | --- |
| `timeout 240 npm run check` | exit 0; typecheck ok, lint ok, `Test Files 28 passed (28)`, `Tests 364 passed (364)`, 4.90 s |
| `timeout 180 npm run build` | exit 0; 54 modules, `worklet-B5NHPFrR.js 54.41 kB`, `index-BBbVzy63.js 354.71 kB`, 289 ms |
| `timeout 60 node scripts/check-samples.mjs` | exit 0; `samples ok: 3 kits, 48 files, 1983430 bytes` (1.98 MB < 4 MiB) |
| `timeout 120 node scripts/check-presets.mjs` | exit 0; `presets ok: 256 presets, 8 banks x 32 slots, 16 families x 16 slots, names unique 256/256 (<=10 chars), parameter sets unique 256/256, validatePatch errors 0` |
| Live site (python urllib) | `/` 200, `cache-control: public,max-age=0,must-revalidate`; `/samples/beat/p00.wav` 200, `audio/x-wav`, `max-age=604800`, 20028 bytes |

Netlify header rules in `netlify.toml` match what the live site serves; SPA rewrite and security
headers present. D1 (256/8), D2 (6 kits), D3 (kit pad layer + KIT page), D4 (mic take into slot),
D6, D8, D9, D10, D12 are met. D5/D11 and D7 each have one breach below.

## Browser specs

`timeout 420 npx playwright test e2e/engine.spec.ts e2e/device.spec.ts e2e/midi.spec.ts e2e/kit.spec.ts e2e/tablet.spec.ts e2e/mic.spec.ts --project=chromium --workers=1 --reporter=line`
(port 5173 free before and after): `25 passed (17.1s)`, exit 0. Metrics printed by tablet.spec:
768x1024 buttons 46x44, dials 44x44, whiteKeyW 46, keyRowH 140, scrollWidth 768/768;
1024x768 buttons 46x44, whiteKeyW 46, lcdRight 256 / controlsLeft 272; 1366x1024 whiteKeyW 50.75.

## Findings

### MAJOR — MicPanel buttons are real touch targets at 103x21 px, below the 44 px rule (D5, D11)
- `src/ui/MicPanel.tsx:130-147,170-178` renders `<button>` elements with `fm1-mic-*` classes, but
  `src/ui/device.css` has no `.fm1-mic` rule at all (`grep -rn "fm1-mic" src/` hits only MicPanel.tsx).
- Measured in Chromium at 768x1024 and 375x667: Record button `[103,21]`, computed `minHeight 0px`.
  `docs/deploy.md:91-94` records the same 103x21 and ships it unfixed.
- These are the only controls for D4 (Record, Stop, Assign), so the 44 px rule is violated where it
  matters most. Fix: add `.fm1-mic` layout plus `.fm1-mic button { min-width/min-height: 44px;
  touch-action: manipulation; }` and focus-visible rules in `device.css`; add the three mic buttons to
  `e2e/tablet.spec.ts` `TOUCH_MIN` measurement.

### MAJOR — Sample playback ignores `sampleRate`; shipped 44.1 kHz kits play 8.8% fast at 48 kHz (D7)
- D7: "decoded once with `decodeAudioData` to mono Float32Array at context sample rate".
- `src/App.tsx:45,215` decodes the sampled kits at a hard-coded `SAMPLE_RATE = 44100`
  (`src/audio/sampleBank.ts:66` builds `new OfflineAudioContext(1, 1, sampleRate)`), while
  `src/engine/sample.ts:8` states "`sampleRate` is kept as metadata and does not resample playback"
  and `render()` reads PCM 1:1 at the worklet's `sampleRate`.
- The worklet runs at the real `AudioContext` rate (commonly 48000 on iOS/macOS/Android). Every
  shipped WAV is 44100 Hz (`check-samples.mjs` enforces it), so on a 48 kHz context all 48 pads
  play `48000/44100 = 1.088x` fast/sharp. Tests only ever load PCM whose rate equals the kernel
  rate (`src/engine/dsp.test.ts:800,821,847`, `e2e/kit.spec.ts:88,322`), so this is invisible.
- Fix: upload/decode at the engine's `AudioContext.sampleRate`, or resample in `SamplePlayer` when
  `pcm.sampleRate !== kernel.sampleRate`; add a test loading 44100 PCM into a 48000 kernel.

### MAJOR — `acoustic` pads 0-12 are Freesound-derived CC-BY 3.0, against the settled licence rule
- `tree.md:26-27`: "External sample data only under CC0, CC-BY 4.0 or MIT ... No Freesound".
- `SAMPLES.md:19,123` and `THIRD-PARTY-NOTICES.md:20-35` state honestly that the 13
  `@teropa/drumkit@1.1.0` MP3s come from freesound.org (DWSD's Deep House Drum kit, CC-BY 3.0).
  Attribution is complete and CC-BY 3.0 permits redistribution with notice, so this is not an
  unlicensed source; it contradicts the repo's own "No Freesound"/CC-BY 4.0 constraint, and D2's
  "MIT" label only covers the package code. Fix: record an owner waiver in tree.md/SAMPLES.md or
  replace pads 0-12 with CC0/CC-BY 4.0 material (CC-BY 3.0 notice stays required until replaced).

### MINOR — Override pad with missing PCM is silent, not "fall back to FM"
- `src/state/store.ts:1075-1079` turns an override whose PCM is not uploaded into `kind:'empty'`,
  commenting "those pads fall back to FM". `src/engine/dsp.ts:252-268` treats an `empty` pad as
  terminal (`pad.kind` is neither fm nor sample, so nothing plays) and does not call the `drums.ts`
  fallback (`dsp.ts:238-243` is only reached when the wire pad is `undefined`).
- Reachable when IndexedDB is unavailable across reload (memory store empty) or `pcmStore.save`
  failed but metadata persisted; KIT page still shows MIC, pressing the pad is silent with no
  message. Fix: return the underlying kit pad when `hasSample` is false, or say so in the UI.

### MINOR — `e2e/kit.spec.ts` deviates from plan S12 and leaves the transfer untested
- Plan S12 item 4 (fetch `/samples/beat/p00.wav`, `decodeAudioData`, upload, RMS within 10% of
  `decodedRms * velocity/127 * master`) is absent: `grep -n "fetch\|decodeAudio\|rms" e2e/kit.spec.ts`
  is empty; part (b) uses synthetic PCM. So the browser decode path for the shipped WAVs is only
  reached by `e2e/mic.spec.ts` (IndexedDB take, not a kit WAV) and never for a kit.
- `detachedAfter` is computed (`e2e/kit.spec.ts:228,261`) and logged (`:329`) but never asserted;
  mutation M13 (drop the transfer list in `renderOffline`) escaped. `addModuleResolved = true`
  (`:155`) is a literal proxy, not a measurement.

### MINOR — `App.tsx` kit re-sync on override change is untested
- `src/App.tsx:87` (`prev.kit.overrides !== next.kit.overrides`) is the only path that pushes a new
  override to the worklet while kit mode is already on. `e2e/mic.spec.ts` assigns before enabling
  the kit, so mutation M14 escaped. Real regression risk: assigning a take on an active kit would
  leave the old sound on the pad. Fix: extend the granted spec to enable the kit, assign, then press
  the pad and expect `samplePlay`.

### MINOR — Phone white keys are 22x96 px; CSS comment and tablet spec scope
- Measured at 375x667: `.fm1-key` 22x96. `src/ui/device.css:68` claims "Touch targets are at least
  44x44 on every viewport"; `@media (max-width: 699px)` does not enlarge keys. `e2e/tablet.spec.ts:17`
  asserts `WHITE_KEY_MIN_WIDTH = 40` (tablet keys measure 46-50.75, so 44 would pass) and never
  tests a phone viewport, `.fm1-pad` size, or the MicPanel buttons.

### QUESTION — Small stale artefacts and coverage gaps
- `src/state/store.ts:85` still says "(4 banks of 32)"; `e2e/device.spec.ts:222` title says "nine
  LCD pages" while `PAGES` has ten (it passes, KIT is not in its page-button list).
- Sample pads do not contribute to the `voices` readout (`Kernel.getVoices` only reports Allocator
  FM voices), so a sounding drum pad reads 0; no test states whether that is intended.
- Plan S13/S23 named `PcmStore`/`openPcmStore`/`MediaRecorder` stubs; shipped names are
  `SampleStore`/`createSampleStore` and the capture path is ScriptProcessorNode (allowed by D10),
  with `e2e/mic.spec.ts` stubbing `AudioContext`/`createScriptProcessor`. Not a defect, but the
  plan text was not updated. `loadState` warnings are returned and never logged by `App`.
- Contrast values in `device.css` were not re-measured in this review; owed.

## Mutation checks table

All via `timeout 120 node ~/github/pi-qrspi/scripts/mutation-check.mjs ... --timeout 90/110`.
0 = caught, 1 = escaped, 2 = setup error.

| # | File | Mutation | Check | Exit | Verdict |
| --- | --- | --- | --- | --- | --- |
| M1 | src/engine/sample.ts | `startFrame: start` -> `startFrame: 0` | `npx vitest run src/engine/sample.test.ts` | 0 | caught |
| M2 | src/audio/mic.ts | `DEFAULT_PEAK = 0.9` -> `0.5` | `npx vitest run src/audio/mic.test.ts` | 0 | caught |
| M3 | src/audio/mic.ts | `DEFAULT_THRESHOLD_DB = -40` -> `0` | `npx vitest run src/audio/mic.test.ts` | 0 | caught |
| M4 | src/engine/dsp.ts | drop `pad.patch` arg in `noteOnRouted` | `npx vitest run src/engine/dsp.test.ts` | 0 | caught |
| M5 | src/engine/allocator.ts | `if (slot.ownPatch) continue;` -> `&& false` | `npx vitest run src/engine/allocator.test.ts` | 0 | caught |
| M6 | src/engine/presets/index.ts | `PER_FAMILY = SLOTS_PER_BANK / 2 - 1` | `node scripts/check-presets.mjs` | 0 | caught |
| M7 | src/audio/mic.ts | `case 'NotAllowedError':` -> `case 'NotAllowedErrorX':` | `npx vitest run src/audio/mic.test.ts` | 0 | caught |
| M8 | src/state/store.ts | `clampPadIndex` max 15 -> 999 | `npx vitest run src/state/store.test.ts` | 0 | caught |
| M9 | src/ui/device.css | base `.fm1-button` min-height 44 -> 20 | `npx playwright test e2e/tablet.spec.ts` | 1 | **escaped** (masked at >=700px by the duplicate rule at `:503`) |
| M9b | src/ui/device.css | media-query `.fm1-button` min-height 44 -> 20 | `npx playwright test e2e/tablet.spec.ts` | 0 | caught (3 failed) |
| M10 | src/audio/sampleBank.ts | disable cache hit `&& false` | `npx vitest run src/audio/sampleBank.test.ts` | 0 | caught |
| M11 | src/state/persistence.ts | remove `!recordingIds.has(raw.recordingId)` drop | `npx vitest run src/state/persistence.test.ts` | 0 | caught |
| M12 | src/state/samples.ts | force memory store in `createSampleStore` | `npx vitest run src/state/samples.test.ts` | 0 | caught |
| M13 | src/audio/engine.ts | `renderOffline` transfer list -> `[]` | `npx playwright test e2e/kit.spec.ts` | 1 | **escaped** (`detachedAfter` unasserted) |
| M14 | src/App.tsx | drop `prev.kit.overrides !== next.kit.overrides` | `npx playwright test e2e/mic.spec.ts` | 1 | **escaped** (override change while kit on untested) |

Escapes: 3 of 15 (M9 is a masked/equivalent mutation at tablet viewports; M13, M14 are real test
gaps). No setup errors. Every mutated file was restored and `git status --short` shows only the
untracked `.scratch/fm1-web-v2/`.

## What no test reaches

- Audible timbre quality of the 256 presets, the 3 FM kits and the 48 sampled WAVs; the 44100 vs
  48000 mismatch (M2 finding) because tests always match PCM rate to kernel rate.
- Browser `decodeAudioData` of an actual shipped kit WAV and its RMS through the FX chain (S12
  item 4 missing).
- App-level `syncKit` re-sync on override change while kit on (M14); memory-store fallback after
  reload and silent override pad; `pcmStore.save` failure path.
- Phone viewport (<700 px): white keys 22 px wide, no spec; `.fm1-pad` and MicPanel button sizes,
  focus rings and contrast on tablet are not measured.
- Real microphone permission prompt, real track teardown on iOS/Android/Safari AudioWorklet,
  safe-area insets and orientation changes on hardware, real IndexedDB quota errors.

## Resolution of findings (fix commits after the review at 1c604b7)

- **M1 MicPanel touch targets** fixed in `940b44e`: `.fm1-mic` layout and `.fm1-mic button` min 44x44 with `touch-action: manipulation` and focus-visible outlines; `e2e/tablet.spec.ts` measures the mic buttons (observed 117x44).
- **M2 sampleRate ignored** fixed in `940b44e`: `SamplePlayer(targetSampleRate)` resamples linearly when source rate differs from the render rate; exact 1:1 at equal rates; 44100-in-48000 tests in `sample.test.ts` and `dsp.test.ts` (48000 frames, 440 Hz within 2 bins). Kernel passes its sample rate.
- **M3 acoustic licence rule conflict** recorded as honor in `ac95bc5`: `SAMPLES.md` row says MIT code + CC-BY 3.0 samples (DWSD Deep House Drum kit via freesound.org) + CC0 claps; `THIRD-PARTY-NOTICES.md` holds title, author, source, CC-BY 3.0 URL and changes; owner waiver noted in `tree.md` D2. Samples are attributed and redistributable.
- **Minor override pad silent** fixed in `ac95bc5`: `kitPatchForState` falls back to the underlying kit pad when PCM is missing; KIT page shows fallback source and `NO PCM`; store, routing and dsp tests prove playback.
- **Minor e2e/kit.spec.ts missing WAV decode and transfer assert** fixed in `940b44e`: fetches `/samples/beat/p00.wav`, decodes in browser, renders through `renderOffline`, asserts RMS within 10% of decoded RMS x gain x velocity/127 x master, and asserts the sender buffer detaches (mutation dropping the transfer list fails).
- **Minor App kit re-sync on override untested** fixed in `ac95bc5`: `e2e/mic.spec.ts` enables kit, uploads, assigns while active, presses pad, expects `samplePlay`; mutation dropping the override comparison fails.
- **Minor phone layout and test scope** fixed in `ac95bc5`: scrollable `.fm1-key-scroll` strip with 44 px white keys on phone (row 704 px, strip 359/704 scroll), tablet white-key minimum raised to 44 px, 16 kit pads measured >= 44 px, new 375x667 phone spec; CSS comment now truthful.
- **Question items** fixed in `0116c59`: AGENTS.md licence wording, store comment 8 banks, device spec title ten pages, KIT added to SELECT loop, sample pads now counted in the active voice readout (`Kernel.getActiveVoiceCount`, worklet voices), `loadState` warnings logged once with console.warn.

## Final gate and specs (after all fixes, commit 0116c59)

- `timeout 240 npm run check` -> exit 0, 28 files, 372 tests.
- `timeout 180 npm run build` -> exit 0, 54 modules.
- `timeout 480 npx playwright test e2e/*.spec.ts --project=chromium --workers=1` -> 26 passed.
- `node scripts/check-samples.mjs` -> samples ok: 3 kits, 48 files, 1983430 bytes.
- `node scripts/check-presets.mjs` -> presets ok: 256 presets, 8 banks x 32, 16 families x 16.

## Cost (both efforts in this session, heuristic labels)

| Stage | children | turns | total tokens | cacheRead share | cost |
| --- | --- | --- | --- | --- | --- |
| research | 6 | 242 | 5689952 | 95.4% | $0.188 |
| plan | 2 | 42 | 2150407 | 91.1% | $0.162 |
| implement | 43 | 1015 | 46312462 | 94.7% | $2.068 |
| fix | 10 | 312 | 25404667 | 96.4% | $0.703 |
| review | 2 | 75 | 8652826 | 95.9% | $0.236 |
| other | 1 | 18 | 452409 | 93.6% | $0.018 |
