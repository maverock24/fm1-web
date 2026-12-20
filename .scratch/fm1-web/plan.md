# fm1-web — Plan

- **Slug**: fm1-web
- **Branch**: `main` (unborn HEAD, no commits yet; D4 pushes straight to main)
- **Stage**: Plan. Implement follows, one commit per slice, trailer `QRSPI: fm1-web`
- **Spec**: `.scratch/fm1-web/tree.md`, decisions D1–D17, all settled and binding
- **Critical**: no
- **Written for**: an implementer with no context. Every path exists today or is created by the slice that names it

## 0. Readings before the first commit

1. The brief's "Slice 1 guardrail" lists 16 files, over the 5-file cap. It is split into S1 (toolchain), S2 (app entry + Playwright config + ignores), S3 (hook, CI, Netlify, docs). S3 completes the guardrail before any engine slice.
2. Playwright pin measured read-only: `~/.cache/ms-playwright/chromium-1260` is Chrome for Testing 161.0.8219.4; `~/gitrepos/games/node_modules/playwright-core` version 1.66.1 declares chromium revision 1260. Pin `@playwright/test` exactly `1.66.1`.
3. D10 "effects in the fixed order" = filter, reverb, delay, distortion, chorus, phaser (research Q3 CC-table order). Reordering FX on the device FX page is out of v1.
4. D14 CC reading (research Q3): Effect Chn (default 2) carries CC 0–23 per the table, so CC7 = reverb mix and CC11 = delay mix, never volume; MIDI Chn (default All) carries notes, pitch bend, PC (PC 0 = preset 1), CC1/2/4/64; CC120/123 ignored. `requestMIDIAccess()` is always called with no arguments.
5. D6 script vs suite: `scripts/check-presets.mjs` checks structure, legality and uniqueness in plain Node 24; `presets.test.ts` repeats those plus the non-silence render through `Kernel`.
6. Node v24.23.0 strips TS types natively (probed). Pure `src/engine` modules use erasable syntax only (`erasableSyntaxOnly`) and relative imports with explicit `.ts`/`.tsx`, so `scripts/*.mjs` and `src/engine/*.ts` import each other in Node.
7. Research Q5.2 left "AudioWorklet in headless Chromium" unresolved. S11 is the probe; do not substitute ScriptProcessor.

## 1. Gate, commands, standing constraints

Gate: `timeout 240 npm run check` = `typecheck && lint && test:ci`; 18 Vitest files after S18. Every bash command carries an explicit `timeout`. One commit per slice, `feat(fm1-web): S<n> <title>`, body, trailer `QRSPI: fm1-web`.

1. Clean-room (D1): no M-VAVE firmware, ROM or factory preset data; no code from fm1-emu, sloop-fm1, Felucca. The 32×6 algorithm table is the published msfa/Dexed table; local reference transcription `/tmp/ref-sloop/firmware/src/fm6_core.c:294-317` (facts only) and `/tmp/ref-re/docs/io/`.
2. Pure DSP (D10, D11): `src/engine/{types,algorithms,patch,eg,lfo,operator,voice,allocator,effects,arp,seq,dsp,protocol}.ts` import no Web Audio, DOM or `Math.random`. Enforced by a static scan in `dsp.test.ts` (S9).
3. Numbers, never audibility (D11): tests assert peak, RMS, spectral bin, exact sample positions. `OfflineAudioContext` is the render surface on this audio-less host.
4. Every slice leaves `npm run check` green; typecheck covers `src`, `e2e`, both configs.
5. No dependency added or changed after S1; the lockfile `npm install` writes is committed once in S1.
6. D8 English only: labels and docs in English; no i18n job. 7. Every bash command has `timeout`; no slice touches more than five paths.

## 2. The slices at a glance

| Slice | What it is | Needs |
| --- | --- | --- |
| S1 | Toolchain, pins, gate scripts | none |
| S2 | App entry, Playwright config, `.gitignore` | S1 |
| S3 | Pre-commit hook, CI, Netlify config, repo docs | S1, S2 |
| S4 | Patch model and 32-algorithm table | S1 |
| S5 | 4R/4L EG, pitch envelope, LFO, operator kernel | S4 |
| S6 | 6-op voice and 12-voice allocator | S5 |
| S7 | 6 effects in fixed order | S6 |
| S8 | Arpeggiator and 16-step sequencer clock | S4 |
| S9 | Pure DSP kernel (`Kernel`) | S6–S8 |
| S10 | Worklet protocol, processor, main-thread engine | S9 |
| S11 | Browser proof: worklet + OfflineAudioContext render | S2, S10 |
| S12 | 128 clean-room presets in 4 banks of 32 | S9 |
| S13 | State store and localStorage persistence | S4 |
| S14 | LCD frame, HOME and ALGORITHM pages | S4, S13 |
| S15 | LCD ENV, LFO, GLO, FX pages | S14 |
| S16 | LCD ARP, SEQ, PRESETS pages | S15 |
| S17 | Device surface, keys, laptop keyboard, App wiring, device spec | S11, S16 |
| S18 | Web MIDI module and action mapping | S4, S13, S7 |
| S19 | MIDI panel, App wiring and MIDI spec | S17, S18 |
| S20 | Deploy: GitHub repo and Netlify production | S3, S19 |

Order is binding. Engine slices S4–S13 touch disjoint files once S4 lands and may be paired in worktrees, but S5→S6→S7→S9 and S14→S19 must stay ordered.

## 3. Slices

### S1 — Toolchain and gate (D2, D12, D15, D16)
**Files.** `package.json`, `tsconfig.json`, `eslint.config.js`, `vite.config.ts`, `src/toolchain.test.ts`.
**Change.** Exact pins: vite 8.4.4, @vitejs/plugin-react 6.3.1, react/react-dom 19.3.1, typescript `~6.0.3`, eslint 10.17.0, typescript-eslint 8.76.0, eslint-plugin-react-hooks 7.1.1, eslint-config-prettier 10.2.0, prettier 3.10.3, vitest 5.1.2, @playwright/test 1.66.1, @types/node, @types/react, @types/react-dom. Scripts: `dev` vite, `build` "tsc --noEmit && vite build", `preview`, `typecheck` "tsc --noEmit", `lint` "eslint .", `test` vitest, `test:ci` "vitest run", `e2e` "playwright test", `format` "prettier --write .", `check` "npm run typecheck && npm run lint && npm run test:ci". `npm install` writes package-lock.json, committed. tsconfig: strict, noEmit, ES2022, moduleResolution bundler, jsx react-jsx, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `allowImportingTsExtensions`, include `src`, `e2e`, `vite.config.ts`, `playwright.config.ts`. eslint flat: tseslint recommended (no type-checked rules), react-hooks flat recommended, prettier last, ignores dist, node_modules, playwright-report, test-results, .netlify, .scratch. `vite.config.ts`: `defineConfig` from `vitest/config`, react plugin, `test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}'] }`. `toolchain.test.ts` reads package.json and asserts the `check` spelling and the pins.
**Check.** `timeout 300 npm install && timeout 240 npm run check`
**Human.** package.json shows `"typescript": "~6.0.3"` and `check` chaining typecheck, lint, test:ci.

### S2 — App entry, Playwright config, ignores (D2, D12, D15, D16)
**Files.** `index.html`, `src/main.tsx`, `src/App.tsx`, `playwright.config.ts`, `.gitignore`.
**Change.** Minimal React root (`<div id="app">`, module script `/src/main.tsx`); App renders a placeholder. Playwright: testDir `e2e`, fullyParallel true, forbidOnly CI, retries CI 2, `failOnFlakyTests: !!process.env.CI`, `globalTimeout: 20 * 60 * 1000`, workers CI 1, reporter html, baseURL and webServer url `http://localhost:5173`, trace on-first-retry, single `chromium` project, webServer command `npm run dev`, `reuseExistingServer: false`, timeout 120000. `.gitignore`: node_modules, dist, .netlify, test-results, playwright-report, `.scratch/*/cost/`, `.scratch/ACTIVE`.
**Check.** `timeout 240 npm run check && timeout 180 npm run build`
**Human.** `playwright.config.ts` reads `reuseExistingServer: false`, `globalTimeout` 20 min, `failOnFlakyTests` on CI; `.gitignore` matches D16.

### S3 — Guardrail: hook, CI, Netlify, repo docs (D8, D13, D15, D16, D17)
**Files.** `.githooks/pre-commit`, `.github/workflows/checks.yml`, `netlify.toml`, `AGENTS.md`, `docs/environment.md`.
**Change.** Hook refuses untracked `src/**/*.{ts,tsx}`, `e2e/**/*.ts`, `scripts/**/*.mjs`, then runs `npm run check` when the commit stages source (bypass `SKIP_GATE=1` or `--no-verify`). Workflow: two jobs on `ubuntu-24.04`, Node 22: `gate` (`npm ci`, `npm run check`) and `browser-specs` (`npm ci`, `npx playwright install --with-deps chromium`, a `for f in e2e/*.spec.ts` loop invoking `npx playwright test "$f" --project=chromium --workers=1`, report uploaded on failure). `netlify.toml`: build `npm run build`, publish `dist`, `NODE_VERSION = "24"`, SPA 200 rewrite `/*` → `/index.html`, `/assets/*` immutable, `/index.html` must-revalidate, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`. `AGENTS.md`: gate, clean-room rule, TS extension/erasable rule, numbers-not-audibility rule. `docs/environment.md`: research machine facts (Node v24.23.0, gh 2.46.0 as maverock24, Netlify token in `~/.config/netlify/config.json`, no global netlify, curl/wget blocked, chromium 1208 + 1260 cached, no audio device, `git config core.hooksPath .githooks`).
**Check.** `timeout 60 bash -n .githooks/pre-commit && timeout 240 npm run check`
**Human.** `core.hooksPath` set to `.githooks`; an untracked `src/x.ts` is refused by the hook; `netlify.toml` has the SPA rewrite and `NODE_VERSION = "24"`.

### S4 — Patch model and 32-algorithm table (D1, D5)
**Files.** `src/engine/types.ts`, `src/engine/algorithms.ts`, `src/engine/patch.ts`, `src/engine/algorithms.test.ts`, `src/engine/patch.test.ts`.
**Change.** `Patch` mirrors the DX7 VCED: name 10 chars, algorithm 0–31, feedback 0–7, transpose −24..24, opEnableMask, pitchEnv 4R/4L, LFO speed/delay/PMD/AMD 0–99, waveform 0–5, sync, keySync; per operator 6: eg r1–r4 + l1–l4 0–99, krs 0–7, velSens 0–7, keyScaling, mode ratio|fixed, coarse 0–31, fine 0–99, detune −7..7, outputLevel 0–99. `EngineEvent` union (noteOn, noteOff, sustain, setPatch, setEffects, arp, seq, transport; each with `frame`). `ALGORITHM_TABLE`: 32 rows × 6 flags bytes transcribed verbatim from msfa/Dexed (OB1 0x01, OB2 0x02, OADD 0x04, IB1 0x10, IB2 0x20, FBIN 0x40, FBOUT 0x80, operators sixth first); `carriersOf(a)` = ops with `(flags & 0x03) === 0`; `feedbackOp(a)` = the op with FBIN/FBOUT. `patch.ts`: `defaultPatch()`, `clampPatch()`, `validatePatch()` returning field errors. Tests: 32×6, every algorithm ≥1 carrier and exactly one feedback op, carriers(0) = 2, carriers(31) = 6, spot routings for algorithms 2, 5, 8, 17, 32; clamps on every range; >10-char name rejected.
**Check.** `timeout 240 npm run check`
**Human.** `algorithms.ts` rows match `/tmp/ref-re/docs/io/04-synth-engine.md:95-99` and `fm6_core.c:294-317`; no code copied from those repos.

### S5 — Envelope, LFO and operator kernel (D5, D10)
**Files.** `src/engine/eg.ts`, `src/engine/lfo.ts`, `src/engine/operator.ts`, `src/engine/eg.test.ts`, `src/engine/lfo.test.ts`.
**Change.** 4-rate/4-level EG releasing to exact zero, plus the 4R/4L pitch envelope; LFO with speed/delay/PMD/AMD, six waveforms, sync/key-sync and sample-counter delay; operator with phase accumulator, ratio/fixed frequency, coarse/fine/detune, feedback over the last two outputs shifted by feedback 0–7, no `Math.random`. Tests: EG reaches L1 at the expected sample index, holds, releases to exact 0; higher rate is faster; LFO delay holds zero then oscillates at the expected frequency; waveforms match closed form; operator ratio 1.0 on A4 at 48000 Hz gives FFT peak within 2 bins of 440 Hz; fixed mode gives absolute Hz; feedback 0 is pure sine, feedback 7 adds harmonic energy. Tiny Goertzel/DFT helper inside the test files; no new dependency.
**Check.** `timeout 240 npm run check`
**Human.** pitch envelope shares the EG code; no `Math.random` or DOM reference in the three modules.

### S6 — Six-operator voice and 12-voice allocator (D1, D5, D10)
**Files.** `src/engine/voice.ts`, `src/engine/allocator.ts`, `src/engine/voice.test.ts`, `src/engine/allocator.test.ts`.
**Change.** `renderVoice(patch, noteOn, sampleRate, frames)` runs the six operators through the algorithm's two modulator buses (msfa bus/add semantics), feedback op last, carriers summed, operator enable mask, velocity sens, KRS. Allocator: 12 voices, round-robin, re-strike of a sounding note takes a fresh voice, steal-oldest when full, sustain holds released voices until pedal up. Tests: algorithm 32 with six carriers at distinct ratios gives six FFT peaks; algorithm 0 gives two carriers; note-off decays to exact silence; 13 notes → voice 1 stolen; same note twice → 2 active voices; sustain keeps 12 held after note-off and releases all on pedal-up.
**Check.** `timeout 240 npm run check`
**Human.** `voice.ts` uses `carriersOf`/`feedbackOp` and hard-codes no routing table.

### S7 — Six effects in fixed order (D3, D10)
**Files.** `src/engine/effects.ts`, `src/engine/effects.test.ts`.
**Change.** Post-mix chain in fixed order filter (LP/BP/HP biquad, cutoff 0–107 → 100 Hz–20 kHz log, Q 0–10), reverb (Room/Hall/Plate, decay, mix; Schroeder/FDN), delay (decay, rate, mix), distortion (gain, tone, level), chorus (freq, depth, mix), phaser (freq, depth, mix); each with on/off; deterministic, no `Math.random`. Tests: all off → identical samples; LP at 1 kHz attenuates 10 kHz >20 dB more than 200 Hz; delay rate places the echo at the expected sample; distortion gain raises RMS monotonically; reverb tail non-zero after input stops; chorus and phaser change samples identically across two runs.
**Check.** `timeout 240 npm run check`
**Human.** parameter names and ranges line up one-to-one with the CC table in `research.md` Q3.

### S8 — Arpeggiator and 16-step sequencer clock (D3, D10)
**Files.** `src/engine/arp.ts`, `src/engine/seq.ts`, `src/engine/arp.test.ts`, `src/engine/seq.test.ts`.
**Change.** `arp.ts`: 7 modes (up, down, up-down, down-up, random with seeded PRNG, played order, off), held-note window 27 semitones, octave range, gate % scaling step length, tempo table, swing toggle, minimum step 30 ms, sample-counter clock emitting frame-stamped notes. `seq.ts`: 2 banks × 16 steps, each step 0–10 signed note slots (`<0` = rest) plus velocity, live-record append, sample-accurate playback from the same clock. Tests: up order; octave shift ±12; gate 50% halves note length; swing delays odd steps by the exact samples; same seed → same random order; rest slots emit nothing; step length in frames at 48000 Hz matches the tempo table.
**Check.** `timeout 240 npm run check`
**Human.** both modules take `(config, startFrame)` and return frame-stamped events; no wall-clock time.

### S9 — Pure DSP kernel (D10, D11)
**Files.** `src/engine/dsp.ts`, `src/engine/dsp.test.ts`.
**Change.** `Kernel` class, pure function of patch, effects, arp, seq, events and `sampleRate`: `handleEvent(ev)` queues with an absolute frame; `renderInto(left, right, frames, currentFrame)` applies events at their exact frame and steps allocator, voices, effects, master level; caller supplies sample rate (tests at 44100 and 48000). Tests: note at frame 1000 starts at sample 1000; note-off plus release ends in exact zeros; no NaN, peak and RMS within bounds; same input twice → identical Float32Array; arp and seq events land on exact frames; static scan of every pure `src/engine` module (constraint 2 list) finds no `window`, `document`, `AudioContext`, `AudioWorkletNode`, `Math.random`.
**Check.** `timeout 240 npm run check`
**Human.** `dsp.ts` is the only stateful entry; the worklet adds no DSP of its own.

### S10 — Worklet protocol, processor and main-thread engine (D10, D11, D16)
**Files.** `src/engine/protocol.ts`, `src/engine/worklet.ts`, `src/audio/engine.ts`, `src/engine/protocol.test.ts`, `src/vite-env.d.ts`.
**Change.** `protocol.ts`: postMessage union (patch, fx, arp, seq, noteOn, noteOff, sustain, transport, each with a frame deadline) and a queue that sorts by frame and clamps past-deadline events to next block start. `worklet.ts`: thin `AudioWorkletProcessor` (`registerProcessor('fm1-processor')`, stereo, 128-frame blocks) driving `Kernel`. `audio/engine.ts`: lazy `AudioContext` on a user gesture, `import workletUrl from '../engine/worklet.ts?worker&url'` + `ctx.audioWorklet.addModule(workletUrl)`, one `AudioWorkletNode` (0 in, 2 out) to destination, send methods, and `renderOffline(patch, events, seconds, sampleRate)` on `OfflineAudioContext`. `vite-env.d.ts` references `vite/client`. Tests: queue ordering, past-deadline clamp, unknown message ignored.
**Check.** `timeout 240 npm run check`
**Human.** `worklet.ts` has no synth math; `engine.ts` never passes `sysex` and builds no realtime context before a gesture.

### S11 — Browser proof: worklet and OfflineAudioContext render (D11)
**Files.** `e2e/engine.spec.ts`.
**Change.** Spec runs `page.evaluate` importing `/src/audio/engine.ts` (Vite dev serves source modules), calls `renderOffline` at 48000 Hz for 0.5 s with a default patch reduced to one carrier at ratio 1.0 and a noteOn on A4; asserts peak > 0.05, RMS > 0.01, FFT peak within 2 bins of 440 Hz; a second render with noteOff at 0.1 s ends in exact zeros after release; asserts `audioWorklet` present and `addModule` resolved. Numbers only.
**Check.** `timeout 420 npx playwright test e2e/engine.spec.ts --project=chromium --workers=1`
**Human.** spec makes no audibility claim; failure here means research Q5.2 is false and implementation stops for re-plan.

### S12 — 128 clean-room presets in 4 banks of 32 (D1, D6)
**Files.** `src/engine/presets/families-a.ts`, `src/engine/presets/families-b.ts`, `src/engine/presets/index.ts`, `src/engine/presets.test.ts`, `scripts/check-presets.mjs`.
**Change.** 8 hand-designed families (basses, leads, keys, pads, plucks, brass, bells, FX/perc) × 16 tuned variations = 128 patches, 4 banks × 32 slots (`bank = floor(slot / 32) + 1`), unique ≤10-char names, categories per family, nothing copied from the factory dump. `index.ts` exports `PRESETS`, `BANKS`, `SLOTS_PER_BANK`, `getPreset(slot)`. `check-presets.mjs` imports the TS data under Node 24 and asserts 128 entries, `validatePatch` legality, unique names, unique serialized parameter sets. `presets.test.ts` repeats those and renders 0.5 s per preset through `Kernel` asserting peak > 0.01, and asserts all 8 categories have 16 slots.
**Check.** `timeout 120 node scripts/check-presets.mjs && timeout 240 npm run check`
**Human.** names read as original vocabulary; no `FM-1_factory_bank*.syx` or Dexed ROM data anywhere.

### S13 — State store and localStorage persistence (D15, D16)
**Files.** `src/state/store.ts`, `src/state/persistence.ts`, `src/state/store.test.ts`, `src/state/persistence.test.ts`.
**Change.** Pure store `{edit, selectedSlot, page, dirty, userPresets, settings: {midiChannel 'all'|1..16, effectChannel, pitchBendRange 1..24, masterLevel, arp, seq}}` with `reduce(state, action)` and subscribe; no router. `persistence.ts`: versioned keys `fm1web.v1.edit`, `fm1web.v1.userPresets`, `fm1web.v1.settings`, injectable `Storage`, validation via `validatePatch`, fallback to defaults on corrupt JSON. Tests: selecting a preset loads it and clears dirty; saving a user preset round-trips; corrupt JSON falls back; unknown version ignored; channel and bend clamp.
**Check.** `timeout 240 npm run check`
**Human.** only edit buffer, user presets and settings are persisted; nothing server-side.

### S14 — LCD frame with HOME and ALGORITHM pages (D7, D8)
**Files.** `src/ui/device.css`, `src/ui/Lcd.tsx`, `src/ui/pages/HomePage.tsx`, `src/ui/pages/AlgorithmPage.tsx`, `src/ui/pages/pages.render.test.tsx`.
**Change.** 240×240 LCD frame, page router with ids HOME, ALGORITHM, ENV, LFO, FX, GLO, ARP, SEQ, PRESETS (placeholders until later slices), English labels; HOME shows preset name, algorithm number, voice count; ALGORITHM draws the routing from `ALGORITHM_TABLE`; responsive device surface in `device.css`. `pages.render.test.tsx` uses `renderToStaticMarkup` in Node (no jsdom) and asserts HOME and ALGORITHM values.
**Check.** `timeout 240 npm run check`
**Human.** LCD box is 240×240 in CSS; labels English, no vendor firmware strings.

### S15 — LCD ENV, LFO, GLO and FX pages (D7, D8)
**Files.** `src/ui/pages/EnvPage.tsx`, `src/ui/pages/LfoPage.tsx`, `src/ui/pages/GloPage.tsx`, `src/ui/pages/FxPage.tsx`, `src/ui/pages/pages.render.test.tsx` (edit).
**Change.** ENV shows the selected operator's 4R/4L values and KRS; LFO shows speed/delay/PMD/AMD/waveform/sync; GLO shows transpose, MIDI Chn, FX Chn, bend range, master level; FX shows the six effects in fixed order with parameters. Render test asserts each page shows its fields at stored values.
**Check.** `timeout 240 npm run check`
**Human.** every field name matches `types.ts` and the research parameter table.

### S16 — LCD ARP, SEQ and PRESETS pages (D7, D8)
**Files.** `src/ui/pages/ArpPage.tsx`, `src/ui/pages/SeqPage.tsx`, `src/ui/pages/PresetsPage.tsx`, `src/ui/pages/pages.render.test.tsx` (edit).
**Change.** ARP shows mode, octave, gate %, tempo, swing; SEQ shows 2×16 steps, cursor, rests and play/rec indicator; PRESETS shows bank and slot, the 128 names, the clean-room patch selected and the SAVE action. Render test asserts the 7 arp modes, 16 step cells and a known preset name.
**Check.** `timeout 240 npm run check`
**Human.** PRESETS lists only the clean-room bank; 16 cells per bank.

### S17 — Device surface, keys, laptop keyboard, App wiring, device spec (D3, D7, D11, D16)
**Files.** `src/ui/Device.tsx`, `src/ui/Controls.tsx`, `src/ui/Keys.tsx`, `src/App.tsx` (edit), `e2e/device.spec.ts`.
**Change.** `Device.tsx` composes Lcd, the 14 buttons (OCT- OCT+ FX SEL ENV LFO EDIT GLO HOME SAVE ARP SEQ PLAY REC), the 7 encoders (SELECT ALGORITHM KNOB1–KNOB4 PRESETS; pointer drag steps a value) and Keys; `App.tsx` mounts the device, boots `AudioEngine` on first gesture, connects store and engine, shows voice count. `Keys.tsx`: 27 keys F3–G5 (C4 = index 21), mouse/pointer/touch with velocity from vertical position, laptop keyboard mapping (Z–M and Q–P rows, octave via OCT−/OCT+). Spec: all 14 button, 7 encoder and 27 key labels present; clicking a key raises voice count to 1 and release returns to 0; a laptop key does the same; HOME plus page buttons reach all nine LCD pages; encoder drag changes the algorithm number.
**Check.** `timeout 420 npx playwright test e2e/device.spec.ts --project=chromium --workers=1`
**Human.** button and encoder labels match `research.md` Q4 spelling; keys start at F3 and end at G5.

### S18 — Web MIDI module and action mapping (D14)
**Files.** `src/midi/midi.ts`, `src/midi/apply.ts`, `src/midi/midi.test.ts`, `src/midi/apply.test.ts`.
**Change.** `midi.ts`: `midiSupport()` true only when `requestMIDIAccess` exists; `enableMidi()` queries `navigator.permissions.query({ name: 'midi' })` when available then calls `requestMIDIAccess()` with no arguments on click, subscribes inputs' `midimessage` and `statechange`; pure `parseMidi(data, settings)` handles note on/off (velocity 0 = off), pitch bend (14-bit, centre 8192, range 1–24 semitones), program change (PC 0 = preset 1), CC on MIDI Chn (1 mod, 2 breath, 4 foot, 64 sustain; 120/123 ignored) and CC 0–23 on Effect Chn. `apply.ts` maps actions to store/engine with per-parameter clamping (CC7 reverb mix, CC11 delay mix). Tests: parser byte cases, channel filtering, sysex and CC120/123 dropped, `enableMidi` calls `requestMIDIAccess` with zero arguments against a fake navigator, bend converts to semitones, PC 0 selects slot 0, CC 0–23 map to effect fields.
**Check.** `timeout 240 npm run check`
**Human.** `midi.ts` never passes `sysex`; no note data goes to a MIDI output.

### S19 — MIDI panel, App wiring and MIDI spec (D14, D11)
**Files.** `src/midi/MidiPanel.tsx`, `src/App.tsx` (edit), `e2e/midi.spec.ts`.
**Change.** Panel shows "Enable MIDI input", then connected inputs, or the honest "MIDI is not supported in this browser" panel when `requestMIDIAccess` is absent; App wires parsed MIDI actions into store and engine. Spec: init script stubs `navigator.requestMIDIAccess` with a fake `MIDIAccess` holding one input and `permissions.query` resolving `prompt`; clicking Enable switches the panel; note-on 0x90 60 100 shows voice count 1 and C4 on HOME; CC7 on channel 2 changes reverb mix on FX; CC64 sustains; PC 0 selects slot 0 on PRESETS; pitch bend alters the note readout; a second context with `requestMIDIAccess` deleted shows the unsupported panel.
**Check.** `timeout 420 npx playwright test e2e/midi.spec.ts --project=chromium --workers=1`
**Human.** unsupported panel claims no capability Safari lacks; the spec stubs in an init script and never deletes browser APIs.

### S20 — Deploy: GitHub repo and Netlify production (D4, D9, D13, D16)
**Files.** `scripts/deploy.sh`, `docs/deploy.md`, `package.json` (edit adding `"deploy": "bash scripts/deploy.sh"`).
**Change.** Script `set -euo pipefail`: `npm run check`, `npm run build`, `gh repo create maverock24/fm1-web --public --source=. --push` only when `git remote get-url origin` fails, `npx --yes netlify-cli status`, `npx --yes netlify-cli sites:create` (read `--help` first and use the flag spelling 27.31.0 reports, `--name fm1-web` when accepted), `npx --yes netlify-cli deploy --prod --dir=dist`. `docs/deploy.md` records the exact commands, the first-deploy confirmation of `netlify.toml` syntax, and re-deploy steps.
**Check.** `timeout 600 bash scripts/deploy.sh`
**Human.** open the printed production URL on this machine; page loads, a deep path returns 200, `X-Frame-Options: DENY` and the `/assets/*` immutable policy are present.

## 9. Mutation table

| # | Guard | The one-line revert | The test that must go red |
| --- | --- | --- | --- |
| 1 | Patch ranges | delete the clamp in `clampPatch` | `patch.test.ts` |
| 2 | Algorithm table | flip one out-bus bit in a row | `algorithms.test.ts` |
| 3 | EG release to zero | skip the final level-zero step | `eg.test.ts` |
| 4 | Steal-oldest | steal the newest voice instead | `allocator.test.ts` |
| 5 | Effect order | swap filter and delay in the chain | `effects.test.ts` |
| 6 | Event deadline | apply events at block start | `dsp.test.ts` |
| 7 | Purity scan | reference `window` in `dsp.ts` | `dsp.test.ts` |
| 8 | Preset uniqueness | duplicate one name | `presets.test.ts`, `check-presets.mjs` |
| 9 | MIDI no-sysex | pass `{ sysex: true }` | `midi.test.ts` |

## 10. Risk register

| # | Risk | Mitigation |
| --- | --- | --- |
| 1 | AudioWorklet unverified in headless Chromium | S11 probe first; stop and re-plan on failure |
| 2 | `/tmp/ref-*` clones gone at implement time | S4 copies the table facts immediately; if gone, re-fetch via browser route |
| 3 | TS 6.0.3 with typescript-eslint 8.76 typed rules untested | S1 uses non-type-checked recommended config; the gate proves the peer range |
| 4 | `sites:create` flags in netlify-cli 27.31.0 | S20 script reads `--help` before creating |
| 5 | Port 5173 busy on this host | `reuseExistingServer: false` fails loudly; stop the other process |

## 11. Definition of done

```
timeout 300 npm ci
timeout 240 npm run check
timeout 240 npm run build
timeout 420 npx playwright test e2e/engine.spec.ts --project=chromium --workers=1
timeout 420 npx playwright test e2e/device.spec.ts --project=chromium --workers=1
timeout 420 npx playwright test e2e/midi.spec.ts --project=chromium --workers=1
timeout 600 bash scripts/deploy.sh
```

Expected: 18 Vitest files green, three chromium specs green, production URL printed. No automated test
reaches audible timbre quality, LCD visual polish, real MIDI hardware or real Safari Web MIDI
behaviour; those need a human on a device with speakers and a MIDI keyboard.
