# Review — fm1-web

- Branch `main`, HEAD `f62a2f4`, clean tree before and after.
- Diff since first commit `6bb1038`: 80 files, +17465 / -1.
- Spec: `.scratch/fm1-web/plan.md` (D1–D17 in `tree.md`), facts from `research.md`.

## Gate

`timeout 240 npm run check` → exit 0.

```
> tsc --noEmit
> eslint .
> vitest run
 Test Files  19 passed (19)
      Tests  216 passed (216)
   Duration  2.96s
GATE_EXIT=0
```

Plan §1 says "18 Vitest files after S18"; the tree has 19 (`voice.test.ts` / S19b added). Informational, not a defect.

Extra: `timeout 240 npm run build` → exit 0, `dist/assets/worklet-IBy7o-rT.js` 26.91 kB emitted (the `?worker&url` import resolves in a production build). `dist/` removed afterwards. `git config core.hooksPath` = `.githooks` (guardrail installed, not just merged).

## Browser specs

Port 5173 was free before and after (`ss -ltnp | grep 5173` → nothing).

`timeout 420 npx playwright test e2e/engine.spec.ts e2e/device.spec.ts e2e/midi.spec.ts --project=chromium --workers=1` → exit 0.

```
12 passed (7.0s)
S11 render: peak=1.0000 rms=0.7066 peakBin=38 peakHz=445.31 tailNonZero=0 tailMaxAbs=0.00e+0
PW_EXIT=0
```

(5 device, 1 engine, 6 midi.)

## Spec conformance checked by hand

- 32×6 algorithm table matches `/tmp/ref-sloop/firmware/src/fm6_core.c:295-303` row for row: script compared all 32 rows, 0 mismatches. Carriers(0)=[3,5], carriers(31)=6, exactly one feedback op per row.
- Parameter ranges in `src/engine/patch.ts:36-92` match research Q1/Q3: EG/level 0..99, krs/velSens 0..7, coarse 0..31, fine 0..99, detune −7..7, feedback 0..7, transpose −24..24, LFO 0..99, waveform 0..5, cutoff 0..107, Q 0..10, effect params 0..100.
- Panel: 14 buttons, 7 encoders, 27 keys F3–G5 (`src/ui/Controls.tsx:88-108`, `src/ui/Keys.tsx:19-24`), asserted in `e2e/device.spec.ts:77-120`; labels match research Q4 spelling and order.
- MIDI: `parseMidi` drops sys/ex and system (`src/midi/midi.ts:127`), CC120/123 ignored (`:134`), CC7→reverb mix / CC11→delay mix on Effect Chn (`src/midi/apply.test.ts:62`), PC0→slot0, sustain CC64, bend 1–24 st; `enableMidi` calls `requestMIDIAccess()` with zero args (`src/midi/midi.ts:317`, test `midi.test.ts:327-330`).
- 12 voices: `MAX_VOICES = 12` (`src/engine/allocator.ts:8`), 13th steals.
- Clean-room: no M-VAVE/Dexed code or data; 128 preset names are original English vocabulary (checked the full list), `scripts/check-presets.mjs` passes: `presets ok: 128 presets, 4 banks x 32 slots, 8 families x 16 slots, names unique 128/128, parameter sets unique 128/128, validatePatch errors 0`.
- Effects implemented in the fixed order filter→reverb→delay→distortion→chorus→phaser (`src/engine/effects.ts:342-360`), but not asserted (finding M5).

## Findings

### CRITICAL
None.

### MAJOR

**1. [Correctness] `setPatch` deletes every sounding voice; turning any knob mid-note cuts the note.**
`src/engine/dsp.ts:226-230` handles `setPatch` by calling `replaceAllocator()` (`:249-253`), which does `this.allocator = new Allocator(...)`. `src/App.tsx:53` sends `setPatch` on every edit-buffer change (`prev.edit !== next.edit`), i.e. every encoder step, every preset select. Probe run against `src/engine/dsp.ts`: `voices before setPatch: 1` / `voices after setPatch: 0`. No test exercises `setPatch`. Fix: give `Allocator` a `setPatch(patch)` that swaps the patch reference (and rebuilds each live voice's operator/EG config in place, preserving phase/EG state) instead of a new empty allocator.

**2. [Spec D6/D7/S16] Saved user presets can never be loaded or seen: SAVE and EDIT are write-only.**
`src/ui/Controls.tsx:674-676` maps both `EDIT` and `SAVE` to `saveUserPreset`; `src/state/store.ts:659-670` writes `userPresets`, but `loadUserPreset` (`store.ts:672-684`) is dispatched nowhere in `src/` (grep), `App.tsx:46` only compares `userPresets` to trigger persistence, and `src/ui/pages/PresetsPage.tsx:24,49` renders only the factory `BANKS`. Pressing SAVE therefore changes nothing the user can observe or later select, and EDIT silently overwrites the slot in the hidden user bank. The store-level round-trip test (`store.test.ts:62`) passes; the feature is unreachable from the UI. Fix: when a slot has a user preset, have `selectPreset` load it (or dispatch `loadUserPreset`), mark/display saved slots on PRESETS, and give EDIT a distinct meaning.

**3. [Spec D3/S16/S17] The 16-step sequencer is a 2-step sequencer from the panel; REC and PLAY indicators are fake.**
`src/ui/Controls.tsx:422-465` (SEQ knobs) only ever dispatch `setSeqStep` with `index: 0` (KNOB2 note, KNOB3 velocity) or `index: 1` (KNOB4 note); steps 3–16 have no UI path, and `toggleStep` / `setCursor` (`src/engine/seq.ts:176,210`) have no caller in `src/`. `App.tsx:241-243` toggles `recording` which is passed only for button highlight; `Sequencer.record()` (`seq.ts:225`) is never called. `src/ui/pages/SeqPage.tsx:51-53` hardcodes `cursor = 0`, `playing = false`, `recording = false`, so PLAY ON / REC ON never render. Fix: keep transport and cursor in the store, wire REC to record mode (notes ≥ sequencer input), and give KNOB2–KNOB4 a cursor step selector so all 16 cells are editable.

**4. [Correctness / flaky] `renderOffline` relies on a fixed 25 ms sleep for worklet message delivery.**
`src/audio/engine.ts:67-79`: suspend at frame 0, `startRendering()`, `await new Promise((r) => setTimeout(r, 25))`, then `resume()`. Correctness of the engine browser spec depends on the audio worklet thread draining its port queue inside 25 ms of real time; under CI load the render can still come back silent (the comment at `:68-73` admits the race). This is the only reason `e2e/engine.spec.ts` is non-deterministic. Fix: handshake instead of a sleep. Post a message the processor answers over its port (e.g. an `ack` from `port.onmessage` after the initial `patch`), `await` that ack, then resume; or keep the suspend and resume from the ack handler.

### MINOR

**5. [Test / Spec D10] Effect order is not asserted; mutation M5 escaped.**
`src/engine/effects.test.ts` never tests the chain order. `steppers.push(makeDistortionStepper(...))` → `unshift` (`src/engine/effects.ts:355`, moving distortion from 4th to 1st) passed `effects.test.ts` + `dsp.test.ts` unchanged (M5, exit 1 = escaped). The block-equality test (`effects.test.ts:194-235`) builds both sides with the same order, so it cannot see a reorder. Fix: an order-sensitive case, e.g. LP filter at 1 kHz + distortion gain 100, measure 10 kHz harmonic energy after the chain against a reversed-order reference and assert it is lower.

**6. [Test / S19b] Mod wheel scaling is untested; mutation M10 escaped.**
`src/engine/dsp.ts:219-225` sets `modWheelScale = value / 127` and `allocator.setModWheelScale` (`allocator.ts:132-142`) and `Voice.setModWheelScale` (`voice.ts:153-157`) apply it; replacing `value / 127` with `1` (`dsp.ts:222`) passed `dsp.test.ts`, `voice.test.ts`, `allocator.test.ts` (M10, escaped). Only `protocol.test.ts` mentions `modWheel` (sorting). Fix: an FFb/dsp test: PMD 99 patch, render with `modWheel` value 0 vs 127 and assert the spectral spread grows (or that value 0 leaves a single unmodulated peak).

**7. [Correctness] Sustain CC64 threshold disagrees between UI and engine.**
`src/App.tsx:181` treats `value >= 64` as pedal down and clears its sustained set below 64; `src/engine/allocator.ts:160-162` sets `sustainDown = true` for any `value > 0`. A CC64 of 1..63 leaves the engine holding the pedal while the UI reports the notes released. Fix: send `on ? 127 : 0` from `handleSustain`, or use `>= 64` in `allocator.sustain`.

**8. [Test quality / proxy] The voice-count readout and the e2e assertion test React state, not the engine.**
`src/App.tsx:255-264` computes `voiceCount = min(|held ∪ sustained|, 12)` because the engine exposes no voice query. `e2e/device.spec.ts:122-156` asserts `[data-status="voices"]` and `[data-field="voices"]` move 0→1→0, which only proves two React sets changed. Re-striking the same note twice allocates 2 engine voices and the readout shows 1; with ARP on it shows held keys, not sounding notes; a steal is invisible. The comment says the UI "keeps the UI honest"; it does not. Fix: have the processor post its `kernel.getVoices().length` back on a message (or periodically) and have the spec assert the engine's own number.

**9. [Spec D5] Two patch fields are stored and displayed but ignored by the DSP.**
`keyScaling` (`src/engine/types.ts:24`, shown `EnvPage.tsx:65`, validated `patch.ts:185`) is never read by `src/engine/voice.ts` (grep). `lfo.sync` (`types.ts:60`) is documented in `lfo.ts:11-13` as "its owner decides" and no owner does (grep). Editing KLS or sync changes nothing sonically. Fix: implement keyboard level scaling and shared-LFO sync, or remove both from the editable surface and state the omission.

**10. [Correctness] No limiter; the destination hard-clips at modest polyphony.**
`src/engine/dsp.ts:196-206` applies only `this.master` (clamped 0..1, `:114-117`) and writes the mono mix to both channels. `src/state/store.ts:91-92` says "presets can peak around 2.5 before the master trim" and defaults to 0.4; `dsp.test.ts:189` allows peak ≤ 1.5 at master 1 for a 12-voice test render. A 12-voice chord on a six-carrier preset sums to tens of units before the 0.4 trim, so the browser clips it hard. Fix: a soft limiter/tanh stage after master (or a per-voice gain normalisation by carrier count) and a peak-budget test.

**11. [Spec research Q3] Sequencer bank 2 is a duplicate of bank 1.**
`SeqPatch` holds one 16-step array plus `bank` (`src/engine/types.ts:172-175`); `src/engine/dsp.ts:257-264` calls `seq.setBank(bank)` then writes the same 16 steps into whichever bank is active. The `Sequencer` class keeps two banks (`seq.ts:105-125`, tested in `seq.test.ts:105`), but the store cannot hold two different patterns, so switching bank in SEQ changes nothing. Fix: `steps` per bank (`steps: [16, 16]`) in `SeqPatch` and `clampSeq`.

**12. [Accessibility] On-screen keys ignore keyboard activation; encoders expose no value; wheel scrolls the page; one non-text contrast pair is low.**
`src/ui/Keys.tsx:205-241` attaches only `onPointerDown/Up/Cancel/Leave` to the key `<button>`s: Enter or Space on a focused key fires `click` and nothing else, so a keyboard-only or screen-reader user cannot play the on-screen keys (the Z–M/Q–P laptop map still works). `src/ui/Controls.tsx:584-598`: each encoder is a `<button aria-label>` with no `role="slider"` and no `aria-valuenow/min/max`, so value changes are never announced. `Controls.tsx:578-582`: `handleWheel` does not `preventDefault()`, so turning a knob also scrolls the page. Colours measured: all text pairs pass comfortably (10.87:1 to 15.91:1; LCD bg `#0d1a12` with `#e8f5e9`/`#a8d5b5`/`#ffe28a`; body `#101418` with `#e8ece9`/`#a8d5b5`/`#ffb4a8`; active button `#0d1a12` on `#7dffb0`), except the black key `#1c2420` against the page background `#101418` at 1.16:1 (`device.css:242`) — below the 3:1 non-text guideline for identifying a control, though the black key against the white key is 13.31:1. Fix: add `onClick`/`onKeyDown` to keys, `role="slider"` + `aria-valuenow` to encoders, `preventDefault()` on wheel, and give black keys a visible border/shadow.

**13. [Test quality / flaky] Wall-clock timing assertion inside the gate.**
`src/engine/voice.test.ts:241-244` asserts `Date.now()` elapsed `< 1000` for an 8192-sample render. This runs in `npm run check`; a loaded CI box can fail it with no code change, and the purity scan (`dsp.test.ts:426-433`) only bans `Date.now` in engine modules, not tests. Fix: drop the wall-clock assert or replace it with an operation-count/benchmark check outside the gate.

**14. [Spec range] Filter Q 0..0.5 is silently 0.5 in the DSP.**
`src/engine/effects.ts:122`: `Math.max(0.5, clampValue(fx.q, 0, 10))`, while the research Q3 CC range is 0..10 and the store/UI accept 0 (`EFFECT_Q_MIN = 0`, `store.ts:104`). Fix: map the 0..10 range onto a usable Q (e.g. 0.5..10 log) and document it, or state the floor in the range constant.

**15. [Dead API] `Lcd`'s `onPage` prop is never read.**
`src/ui/Lcd.tsx:19` declares `onPage?: (p: PageId) => void`; `Lcd` destructures only `{page, state, voiceCount, lastNote}` (`:58`), and `Device.tsx:44` never passes it. Remove it.

### QUESTION

**16. With default settings, CC1 on channel 2 is consumed as filter type, never as the mod wheel.**
`src/midi/midi.ts:137` checks `effectMatch && d1 <= 23` before the CC1/2/4 branch. Defaults are `effectChannel = 2` and `midiChannel = 'all'` (`store.ts:87-88`), so a mod wheel on channel 2 maps to `effectCc` → filter type (`apply.ts:66-73`) instead of `engine.modWheel`. The comment says this is deliberate from the CC table, and research Q3 itself gives Effect Chn CC 0–23 and MIDI Chn CC1/2/4/64 without resolving the overlap. Confirm this precedence is what the owner wants, or route CC0–23 on the Effect Chn only for controllers the MIDI Chn does not own (1, 2, 4, 64).

## Mutation checks

All via `timeout 180 node ~/github/pi-qrspi/scripts/mutation-check.mjs --file <path> --find <exact> --replace <text> --check '<cmd>'`. 12 run, 10 caught, 2 escaped. Tree was clean after every run (`git status --porcelain` empty).

| # | Behaviour | File | Mutation | Exit | Verdict |
|---|---|---|---|---|---|
| M1 | Patch clamp (algorithm range) | `src/engine/patch.ts` | `clampInt(p.algorithm, 0, 31)` → `…, 0, 32)` | 0 | caught |
| M2 | Algorithm table row bit | `src/engine/algorithms.ts` | row 0 col 3 `0x14` → `0x01` | 0 | caught |
| M3 | EG release-to-zero snap | `src/engine/eg.ts` | `current = target === 0 ? 0 : target` → `1e-9` | 0 | caught |
| M4 | Allocator steal-oldest | `src/engine/allocator.ts` | `seq: this.seq++` → `seq: -(this.seq++)` (makes min-seq pick the newest) | 0 | caught |
| M5 | Effects fixed order | `src/engine/effects.ts` | `steppers.push(makeDistortionStepper…)` → `unshift(…)` | 1 | **ESCAPED** (finding 5) |
| M6 | Effects state kept across `process()` calls | `src/engine/effects.ts` | `const steppers = this.steppers;` → `…; this.steppers = [];` (state dropped after first call) | 0 | caught |
| M7 | Protocol event frame deadline | `src/engine/protocol.ts` | `item.frame < blockStart ? blockStart : item.frame` → `blockStart` | 0 | caught |
| M8 | Preset name uniqueness | `src/engine/presets/families-a.ts` | `'COPPER SUB'` → `'SUB GLASS'` | 0 | caught |
| M9 | MIDI never requests sysex | `src/midi/midi.ts` | `request.call(navigatorLike)` → `request.call(navigatorLike, { sysex: true })` | 0 | caught |
| M10 | Mod wheel scaling | `src/engine/dsp.ts` | `this.modWheelScale = value / 127` → `= 1` | 1 | **ESCAPED** (finding 6) |
| M11 | Pitch bend range multiplier | `src/midi/midi.ts` | `* settings.pitchBendRange` → `* 12` | 0 | caught |
| M12 | Kernel event frame deadline | `src/engine/dsp.ts` | `const frame = finiteFrame(ev.frame)` → `const frame = 0` | 0 | caught |

## What no test reaches

- Timbre quality: whether the 128 presets sound good or like anything musical (tests only assert non-silence, peak > 0.01, DFT peak positions).
- Audible output: this host has no audio device; the realtime `AudioContext` path (`createEngine().start()`) is never exercised in a browser spec (only `OfflineAudioContext`), so the AudioWorklet loading through `audioWorklet.addModule(workletUrl)` in real time, and gesture-driven `AudioContext.resume()`, are unproven.
- Real Web MIDI hardware, permission prompts, `statechange` hot-plug, Bluetooth/DIN ports: only a fake `requestMIDIAccess` and a stubbed `permissions.query`.
- Real Safari/Firefox Web MIDI behaviour: the unsupported panel is proven with `requestMIDIAccess` deleted in Chromium, not on Safari.
- Visual polish: LCD 240×240 layout overflow on long names/pages (the LCD has `overflow: hidden`), key/encoder look, responsive behaviour at phone width.
- Browser clipping/limiter behaviour at the AudioDestinationNode, and master-level audibility.
- `scripts/deploy.sh` was not run (per instruction); the Netlify/GitHub side of S20 is only as documented in `docs/deploy.md`.
- Persistence across reloads in the browser: only fake-`Storage` unit tests; `e2e` specs never assert that a reload restores the edit buffer or settings.
- The `EDIT`/`SAVE` user-preset flow, the REC/PLAY transport and steps 3–16 of the sequencer (unreachable; findings 2 and 3).
- No screenshot goldens exist (correct per D11); a human must look at the deployed UI.

## Resolution of findings (fix commits after the review at f62a2f4)

- **Finding 1** fixed in `1a0bdaa`: `Allocator.setPatch` / `Voice.setPatch` update live voices in place (phase and EG progress kept); `Kernel` no longer rebuilds the allocator. Tests: note survives `setPatch`; algorithm change reroutes without dropping the voice.
- **Finding 2** fixed in `1a0bdaa`: `selectPreset` loads a saved user preset when one sits in that slot; PRESETS marks user slots (`data-user="true"`, `*`, saved name); EDIT jumps to ENV; SAVE keeps saving into the selected slot and shows "Saved in slot N."
- **Finding 3** fixed in `33cb97b`: store `transport` (playing, recording, cursor, bank) with play/stop/toggleRecord/setCursor/recordNote; SEQ page renders real cursor/playing/recording; KNOB1 bank, KNOB2 cursor across all 16 steps, KNOB3 note with rest, KNOB4 velocity; record writes panel and MIDI notes at the cursor.
- **Finding 4** fixed in `1a0bdaa`: worklet answers a `sync` request with `ack`; `renderOffline` awaits the ack instead of a 25 ms sleep. Engine spec passed 3 consecutive runs.
- **Finding 5** fixed in `33cb97b`: order-sensitive test (filter then distortion vs the reversed two-pass reference); mutation of the chain order now fails.
- **Finding 6** fixed in `33cb97b`: dsp test comparing modWheel 0 vs 127 spectral spread; `value/127 -> 1` mutation now fails.
- **Finding 7** fixed in `bbac219`: allocator sustain threshold is raw value >= 64 (matches the app and MIDI); threshold test added.
- **Finding 8** fixed in `cdda05c`: worklet posts the engine's real voice count; `createEngine().onVoices`; App shows engine count while running. e2e proves engine count 2 where the held set is 1. Headless realtime worklet ran on this host (576 blocks in 1.5 s).
- **Finding 9** fixed in `cdda05c`: keyboard level scaling implemented (keyScaling 0..99, C3 reference); LFO sync shares one phase per Kernel clock, tests for both.
- **Finding 10** fixed in `bbac219`: soft limiter after master (linear below 0.8, tanh knee to <= 1.0); 12-voice six-carrier chord test peaks <= 1.0.
- **Finding 11** fixed in `cdda05c`: `SeqPatch` holds both banks; store, Sequencer, DSP and pages updated; bank tests added.
- **Finding 12** fixed in `cdda05c`: keys respond to Enter/Space, encoders are `role="slider"` with aria values, wheel prevents page scroll, black key border raised to 3.90:1. e2e asserts keyboard activation and slider values.
- **Finding 13** fixed in `bbac219`: wall-clock assertion removed from `voice.test.ts`.
- **Finding 14** fixed in `bbac219`: filter Q mapped linearly 0..10 onto 0.5..10 with a documented mapping and test.
- **Finding 15** fixed in `bbac219`: dead `onPage` prop removed from `Lcd`.
- **Question 16** remains open for the owner: with defaults (MIDI Chn `all`, Effect Chn 2), CC1 on channel 2 maps to filter type on the Effect Chn before it reaches the mod wheel. The code follows the research CC table. Owner decision: keep the CC table precedence, or let MIDI Chn own CC1/2/4/64 on every channel.

## Final gate and specs (after all fixes, commit cdda05c)

- `timeout 240 npm run check` -> exit 0, 20 Vitest files, 243 tests passed.
- `timeout 180 npm run build` -> exit 0.
- `timeout 420 npx playwright test e2e/engine.spec.ts e2e/device.spec.ts e2e/midi.spec.ts --project=chromium --workers=1` -> 15 passed.

## Cost

Copied child transcripts: `.scratch/fm1-web/cost/` (32 files). Table from `node ~/github/pi-qrspi/scripts/harness-cost.mjs --repo /home/maverock24/gitrepos/fm1-web --slug fm1-web` (stage labels are a `heuristic`):

| Stage | children | turns | total tokens | cacheRead share | cost |
| --- | --- | --- | --- | --- | --- |
| research | 3 | 111 | 2435261 | 95.0% | $0.086 |
| plan | 1 | 19 | 799380 | 90.0% | $0.074 |
| implement | 20 | 456 | 21366027 | 94.5% | $1.086 |
| fix | 7 | 229 | 19473298 | 96.7% | $0.517 |
| review | 1 | 44 | 5047781 | 96.5% | $0.128 |
