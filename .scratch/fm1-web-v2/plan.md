# fm1-web v2 — Plan (tablet, 256 presets, drum kits, mic samples)

- **Slug**: fm1-web-v2 · **Branch**: `main` at `7efb91a`, deployed https://fm1-web.netlify.app
- **Stage**: Plan. Implement follows, one commit per slice, trailer `QRSPI: fm1-web-v2`
- **Spec**: `.scratch/fm1-web-v2/tree.md`, D1–D12 settled and binding
- **Critical**: no · **Written for**: an implementer with no context. Every path exists today or is created by the slice that names it

## 0. Readings before the first commit

1. **7z route is dead, git route is alive** (measured this session): `which 7z 7za 7zr unzip bsdtar` finds only `unzip`; `python3 -c 'import py7zr'` fails; `ffmpeg`, `flac`, `ffprobe` are present, so the FreePats `.7z` releases are never fetched. Raw samples live in Git: `freepats/world-percussion` (tag `2020-09-05`, CC0 `LICENSE`, `samples/` + sfz) and `freepats/synthesizer-percussion` (CC0 `LICENSE`, `samples/*.flac`), both verified via the GitHub API; `@teropa/drumkit@1.1.0` via `npm pack` (MIT per package.json, 13 MP3s, no LICENSE file in the tarball). If a clone fails: `beat`+`acoustic` only, 2 sampled + 3 FM = 5 kits.
2. **Asset conversion is host-side**: `scripts/build-samples.mjs` converts with `ffmpeg` to mono 16-bit 44100 Hz WAV, so the browser only ever decodes WAV (no MP3 in the worklet test path). Generated `public/samples/<kit>/p00..p15.wav` are one asset directory per slice and exempt from the 5-file cap; they are reproducible byte-for-byte from the script.
3. **Pad range D9**: 16 pads = MIDI notes 53..68 (F3..G#4, the first 16 of the on-screen 27 keys). In kit mode notes 53..68 hit pads, any other note keeps the global FM patch; sequencer and arp events route through the same function.
4. **Device identity keeps 14 buttons / 7 encoders**: KIT mode is driven on the KIT LCD page by KNOB1..4 plus the existing SELECT encoder page cycle. Mic Record/Stop/Assign live in `MicPanel` beside the device, same pattern as `MidiPanel`.
5. **PAGES order**: `HOME, ALGORITHM, ENV, LFO, FX, GLO, ARP, KIT, SEQ, PRESETS`. KIT goes after ARP, not between SEQ/PRESETS/HOME/ALGORITHM, so `e2e/device.spec.ts:222-254` (SELECT cycle SEQ→PRESETS→HOME→ALGORITHM) stays true.
6. **Slots 0..127 stay byte-identical** (user presets are slot-indexed); the 8 new families occupy banks 5..8 = slots 128..255. Original bank rows stay first in `BANK_LAYOUT`.
7. **PRESETS encoder D6**: KNOB1 = bank 0..7 (wraps, keeps the slot offset inside the bank), KNOB2 = slot in bank 0..31 (wraps), KNOB3 feedback, KNOB4 transpose. 256 = 1536 px drag is unusable; a bank step is required.
8. **Render cost**: 18.8 ms per preset, 256 ≈ 4.8 s. `presets.test.ts` keeps `it('...', async () => {...}, 30000)`; split by bank only if it exceeds 20 s.
9. **`renderOffline`** (`src/audio/engine.ts:93-113`) posts events then sync/ack; `sampleLoad` events are posted in that loop with a transfer list. Transferring detaches the sender's buffer, so callers upload copies.
10. **`Allocator.setPatch`** (`src/engine/allocator.ts:70-76`) rewrites every live voice; kit voices need an `ownPatch` slot flag or a pad change re-pitches sounding drums.

## 1. Gate, commands, standing constraints

Gate: `timeout 240 npm run check` = typecheck && lint && test:ci. Today 18 Vitest files / 243 tests; 26 files after S21. Every bash command carries an explicit `timeout`. One commit per slice, `feat(fm1-web-v2): S<n> <title>`, body + trailer.

1. Pure engine: `src/engine/*` (including new `sample.ts`, `drums.ts`) has no Web Audio, DOM, timers or `Math.random`; enforced by the static scan list in `src/engine/dsp.test.ts` (S8, S9).
2. Erasable syntax, `verbatimModuleSyntax`, explicit `.ts`/`.tsx` relative imports; `scripts/*.mjs` import engine TS directly under Node 24.
3. Clean-room: no third-party FM patch data (research Q1); new presets and FM drum patches are authored like `families-a.ts`.
4. Sample provenance: every file under `public/samples/` is listed in `SAMPLES.md` (URL, licence) and MIT content in `THIRD-PARTY-NOTICES.md`; nothing from Freesound, Dirt-Samples 808/909 or "personal use" packs.
5. English-only UI; 240×240 LCD; 27 keys F3–G5 when kit mode is off; 14 buttons; 7 encoders.
6. Every slice leaves `npm run check` green; no npm dependency or lockfile change (host `ffmpeg`/`git`/`flac` are tools, not deps).
7. Generated assets only via `node scripts/build-samples.mjs`; total `public/samples/` ≤ 4 MiB, checked by `scripts/check-samples.mjs`.
8. ≤ 5 tracked source files per slice (reading 2 exempts generated WAV sets).

## 2. The slices at a glance

| Slice | What it is | Needs |
| --- | --- | --- |
| S1 | Read-only tooling probe + source list | none |
| S2 | Data-driven preset validator and layout | none |
| S3 | 8 new families, 256 presets in 8 banks | S2 |
| S4 | PRESETS page bank jump, scroll, encoder | S3 |
| S5 | Sample build/check scripts + `beat` kit (CC0) | S1 |
| S6 | `acoustic` kit (@teropa MIT + CC0 claps) | S5 |
| S7 | `world` kit (CC0) | S5 |
| S8 | Pure sample one-shot player | none |
| S9 | FM drum kit tables in `drums.ts` | none |
| S10 | Kernel kit routing + Allocator ownPatch | S8, S9 |
| S11 | Protocol, worklet, engine transfer upload | S10 |
| S12 | Playwright kit `renderOffline` proof | S11, S5 |
| S13 | IndexedDB PCM store + memory fallback | none |
| S14 | Kit/recording state + persistence | S9, S13 |
| S15 | Mic capture module | none |
| S16 | KIT LCD page | S9, S14 |
| S17 | KNOB mapping, pad layer on keys | S14, S16 |
| S18 | Mic record panel | S15 |
| S19 | Tablet CSS, viewport, scrollable LCD | S4 |
| S20 | Playwright tablet spec | S19 |
| S21 | Sample kit fetch/decode/upload | S11, S12 |
| S22 | App wiring: kit, samples, mic | S13–S18, S21 |
| S23 | Playwright mic spec | S22 |
| S24 | Docs and Netlify sample headers | S12, S20, S23 |
| S25 | Deploy + live check | all |

Order is binding where a slice needs another. S2–S4, S5–S7, S8–S9 and S15 can run in parallel worktrees; slices sharing a file (`dsp.test.ts` S8/S9, `store.ts` S14/S16, `Controls.tsx` S4/S17, `device.css` S4/S19, `build-samples.mjs` S5–S7) must not.

## 3. Slices

### S1 — Read-only tooling probe and source list (D2, D7)
**Files**: `SAMPLES.md` (new).
**Change**: record the probe output and the three sampled sources (`beat` = freepats/synthesizer-percussion CC0; `acoustic` = @teropa/drumkit 1.1.0 MIT + 3 claps from freepats/world-percussion CC0; `world` = freepats/world-percussion CC0) with repo/tag, licence name and licence URL (CC0 https://creativecommons.org/publicdomain/zero/1.0/, MIT). State that the `.7z` releases are not used and nothing is fetched or installed in this slice.
**Check**: `timeout 30 bash -c 'which 7z 7za 7zr unzip bsdtar ffmpeg flac python3; python3 -c "import py7zr"'` — expected: only `unzip`, `ffmpeg`, `flac`, `python3` paths; `ModuleNotFoundError: No module named 'py7zr'`.
**Human**: SAMPLES.md has one row per source and says why the `.7z` route is dropped; `git show --stat` lists only SAMPLES.md.
**Commit**: `docs(samples): S1 record tooling probe and licensed sources`
### S2 — Data-driven preset validator and layout (D1, D6, D12)
**Files**: `src/engine/presets/index.ts` (edit), `scripts/check-presets.mjs` (edit), `src/engine/presets.test.ts` (edit).
**Change**: index.ts exports `BANK_LAYOUT: readonly (readonly PresetCategory[])[]`, `PRESET_FAMILIES = BANK_LAYOUT.flat()`, `PER_FAMILY = SLOTS_PER_BANK / 2`. `check-presets.mjs` derives `EXPECTED_BANKS = BANK_LAYOUT.length`, `EXPECTED_PRESETS = EXPECTED_BANKS * SLOTS_PER_BANK`, `EXPECTED_FAMILIES = PRESET_FAMILIES.length`, per-family count `PER_FAMILY`; the bad-slot probe uses `PRESETS.length`. `presets.test.ts` derives the same from index.ts; adds test `first four banks keep the v1 family order` (deep-equals `[['basses','leads'],['keys','pads'],['plucks','brass'],['bells','fx']]`). Behaviour unchanged: still 128.
**Check**: `timeout 120 node scripts/check-presets.mjs && timeout 240 npm run check` — expected `presets ok: 128 presets, 4 banks x 32 slots, 8 families x 16 slots`.
**Human**: `grep -nE '128|EXPECTED_BANKS|EXPECTED_FAMILIES|EXPECTED_PRESETS' scripts/check-presets.mjs src/engine/presets.test.ts` shows no hard-coded counts.
**Commit**: `refactor(presets): S2 derive validator and tests from BANK_LAYOUT`
### S3 — Eight new clean-room families, 256 presets (D1, D6, D12)
**Files**: `src/engine/presets/families-c.ts` (new), `src/engine/presets/families-d.ts` (new), `src/engine/presets/index.ts` (edit).
**Change**: 8 new families × 16 patches built with the exported `op`/`makePatch` helpers of families-a.ts: families-c exports `ORGANS, STRINGS, WINDS, REEDS`; families-d exports `MALLETS, CHOIRS, PERC, SWEEPS`. `PresetCategory` union gains those 8 names; `BANK_LAYOUT` gains 4 rows (`[ORGANS,STRINGS]`, `[WINDS,REEDS]`, `[MALLETS,CHOIRS]`, `[PERC,SWEEPS]`); `BANKS` derives from `BANK_LAYOUT` and the family arrays; header comments say 256 / 8 banks; names unique ≤ 10 chars, no duplicate parameter set. `presets.test.ts` render test keeps a 30 000 ms timeout.
**Check**: `timeout 120 node scripts/check-presets.mjs && timeout 240 npm run check` — expected `presets ok: 256 presets, 8 banks x 32 slots, 16 families x 16 slots, names unique 256/256, parameter sets unique 256/256`.
**Human**: `git diff --stat` shows families-a.ts and families-b.ts untouched; new names are original vocabulary; render test wall time printed under 20 s.
**Commit**: `feat(presets): S3 add eight clean-room families, 256 presets in 8 banks`
### S4 — PRESETS page bank jump, scroll and encoder (D1, D6)
**Files**: `src/ui/pages/PresetsPage.tsx` (edit), `src/ui/Controls.tsx` (edit), `src/ui/Controls.test.tsx` (new), `src/ui/pages/pages.render.test.tsx` (edit), `src/ui/device.css` (edit).
**Change**: PresetsPage imports `PRESET_SLOT_COUNT` and `BANKS`, keeps `data-bank`, `data-bank-count` (8), `data-slot` (= slot+1) and `data-slot-index` so `e2e/midi.spec.ts` and `device.spec.ts` keep matching; list container gets class `fm1-preset-list` and scrolls inside the page (`overflow-y: auto; flex: 1 1 auto; min-height: 0` in device.css). Controls: PRESETS KNOB1 = bank (wrap `0..BANKS.length-1`, preserve `slot % SLOTS_PER_BANK`), KNOB2 = slot in bank (wrap `0..31`), KNOB3 feedback, KNOB4 transpose; export pure `presetKnobTarget(slot: number, knob: number, delta: number): number` used by `stepKnob`; `KNOB_MAPPING.PRESETS = ['bank','slot','feedback','transpose']`; comment table lines 17-34 updated. Tests: `presetKnobTarget` bank wrap 7→0 and slot wrap 31→0 keeping bank; `pages.render.test.tsx` asserts bank badge `1/8`, 32 rows in bank 1, `data-bank-count="8"`, row 33 belongs to bank 2.
**Check**: `timeout 240 npm run check`.
**Human**: Controls comment table, `KNOB_MAPPING` and `stepKnob` agree; `.fm1-preset-list` has `overflow-y: auto`.
**Commit**: `feat(ui): S4 bank jump, scroll and encoder coarse step on PRESETS`
### S5 — Sample build/check scripts and the `beat` kit (D2, D7)
**Files**: `scripts/build-samples.mjs` (new), `scripts/check-samples.mjs` (new), `SAMPLES.md` (edit), `THIRD-PARTY-NOTICES.md` (new), generated `public/samples/beat/p00..p15.wav`.
**Change**: `build-samples.mjs` exports `KITS` (kit id → 16 pads of `{ file, src, trimSec }`) and takes `--kit <id>`; sources are cloned/packed into `process.env.SAMPLE_SRC || '/tmp/fm1web-sample-src'` (`git clone --depth 1 --branch 2020-09-05 https://github.com/freepats/world-percussion`, `git clone --depth 1 https://github.com/freepats/synthesizer-percussion`, `npm pack @teropa/drumkit@1.1.0`); it asserts the CC0 licence file exists and contains "CC0"; converts each pad with `ffmpeg -y -i <src> -ac 1 -ar 44100 -sample_fmt s16 -t <≤0.8> -af "silenceremove=start_periods=1:start_threshold=-50dB,afade=t=out:st=<dur-0.01>:d=0.01"` to `public/samples/<kit>/pNN.wav`, prints per-kit and total bytes, exits 1 if total > 4 MiB. `check-samples.mjs` imports `KITS`, asserts 16 files per enabled kit, RIFF/WAVE PCM 16-bit mono 44100 header, 0.03–1.2 s, peak ≥ 0.1, total ≤ 4 MiB, each kit named in SAMPLES.md with a licence URL, and `beat`/`world` CC0 provenance plus `teropa` in THIRD-PARTY-NOTICES.md. S5 maps 16 `beat` pads from synthesizer-percussion FLACs (kick, snare, closed/open hats, 3 toms, clap, claves, 2 cymbals, 2 shakers, + remaining).
**Check**: `timeout 300 node scripts/build-samples.mjs --kit beat && timeout 60 node scripts/check-samples.mjs` — expected `samples ok: 1 kit, 16 files, … bytes`.
**Human**: SAMPLES.md pad table names every source FLAC path and the CC0 URL; THIRD-PARTY-NOTICES.md has the freepats/synthesizer-percussion entry; `ls public/samples/beat` is 16 files.
**Commit**: `feat(samples): S5 build script, validator and CC0 beat kit`
### S6 — `acoustic` kit from @teropa/drumkit (MIT) and CC0 claps (D2, D7)
**Files**: `scripts/build-samples.mjs` (edit), `SAMPLES.md` (edit), `THIRD-PARTY-NOTICES.md` (edit), generated `public/samples/acoustic/p00..p15.wav`.
**Change**: add the `acoustic` entry to `KITS`: pads 0–12 = the 13 `@teropa/drumkit@1.1.0` MP3s (exact names read from the tarball: kick, snare ×3, closed hat ×2, open hat ×2, 3 toms, crash, ride), pads 13–15 = three clap takes from freepats/world-percussion; THIRD-PARTY-NOTICES.md gains an entry quoting the upstream copyright line and `v1.1.0 MIT`; SAMPLES.md gains the 16-pad table and the reuse of world-percussion claps.
**Check**: `timeout 300 node scripts/build-samples.mjs --kit acoustic && timeout 60 node scripts/check-samples.mjs` — expected `samples ok: 2 kits, 32 files`.
**Human**: THIRD-PARTY-NOTICES.md quotes a real copyright line (not invented), names version 1.1.0 and MIT; every acoustic pad traces to a source file.
**Commit**: `feat(samples): S6 acoustic kit from @teropa/drumkit and CC0 claps`
### S7 — `world` percussion kit from FreePats (CC0) (D2, D7)
**Files**: `scripts/build-samples.mjs` (edit), `SAMPLES.md` (edit), generated `public/samples/world/p00..p15.wav`.
**Change**: add the `world` entry to `KITS`: 16 pads from freepats/world-percussion `samples/` (cajon, bongos ×2, clap, claves, castanets, congas hi/lo, darbuka, tambourine, shaker, maracas, egg shaker, …) chosen from the sfz at implement time; SAMPLES.md 16-pad table.
**Check**: `timeout 300 node scripts/build-samples.mjs --kit world && timeout 60 node scripts/check-samples.mjs` — expected `samples ok: 3 kits, 48 files, total … bytes` under 4 MiB.
**Human**: SAMPLES.md lists all 48 files; printed total is under 4 MiB and under the ~2-4 MB weight target.
**Commit**: `feat(samples): S7 world percussion kit from FreePats CC0`
### S8 — Pure sample one-shot player (D8, D12)
**Files**: `src/engine/sample.ts` (new), `src/engine/sample.test.ts` (new), `src/engine/dsp.test.ts` (edit: add `sample.ts` to the purity scan list).
**Change**: `export const MAX_SAMPLE_VOICES = 8`; `export class SamplePlayer` with `load(id: string, pcm: Float32Array, sampleRate: number): void` (replaces), `unload(id)`, `ids()`, `trigger(id: string, opts: { gain: number; velocity: number; trimStart?: number; trimEnd?: number }, frame: number): boolean` (one-shot from `trimStart`, clamps gain 0..1, velocity 0..127 → 0..1, pool full steals the oldest; unknown id returns false), `render(frames: number, startFrame?: number): Float32Array` (fixed pitch, sums `pcm[i] * gain * vel`, drops voices at `trimEnd` or buffer end), `get activeCount(): number`. Pure, deterministic, no DOM/timers/`Math.random`.
**Check**: `timeout 240 npm run check`. Tests: trigger at frame 1000 puts the first non-zero sample at index 1000 and exact zeros before; voice ends in exact zeros after length; gain 0 → all zeros; 9 triggers on one buffer keep `activeCount === 8` and the oldest is cut; `trimStart` skips N frames, `trimEnd` ends early; unknown id renders zeros; reload replaces PCM.
**Human**: no global objects in sample.ts; pool constant is 8; dsp.test.ts scan list names sample.ts.
**Commit**: `feat(engine): S8 pure bounded sample one-shot player`
### S9 — FM drum kit tables (D2, D3, D9)
**Files**: `src/engine/drums.ts` (new), `src/engine/drums.test.ts` (new), `src/engine/dsp.test.ts` (edit: scan list).
**Change**: `KIT_PAD_COUNT = 16`, `KIT_PAD_BASE_NOTE = 53`; types `KitKind = 'fm' | 'sample'`, `KitPad = { index: number; label: string; kind: 'empty' } | { index; label; kind: 'fm'; patch: Patch } | { index; label; kind: 'sample'; sampleId: string; gain: number }`, `DrumKit = { id: string; label: string; kind: KitKind; pads: readonly KitPad[] }`; `DRUM_KITS` with 6 kits: FM `fm-electro`, `fm-acoustic`, `fm-lofi` (patches via `op`/`makePatch`, fixed-frequency operators for kick/toms with pitchEnv, fast EG hats, feedback-noise snare/clap, each kit a distinct style) and sampled `beat`, `acoustic`, `world` (sampleId `/samples/<kit>/pNN.wav`, pad labels matching S5–S7 tables); `getKit(id): DrumKit` (throws on unknown, like `getPreset`), `getKitPad(kitId, index)`, `kitPadForNote(kitId, note): KitPad | null` (53..68 only).
**Check**: `timeout 240 npm run check`. Tests: 6 kits, unique ids, each `pads.length === 16`; every FM pad patch passes `validatePatch`; FM kits have ≥ 12 non-empty pads and use ≥ 3 distinct algorithms across the three kits; sample kits' `sampleId`s all match `/samples/<id>/pNN.wav` and every pad is non-empty; `kitPadForNote('fm-electro', 53)?.index === 0`, `68 → 15`, `52`/`69 → null`; purity scan includes drums.ts.
**Human**: FM kick uses fixed-frequency op + pitchEnv; the three FM kits read as different styles; no audio bytes in drums.ts.
**Commit**: `feat(engine): S9 FM and sampled drum kit tables`
### S10 — Kernel kit routing and Allocator ownPatch (D3, D8, D9)
**Files**: `src/engine/types.ts` (edit), `src/engine/allocator.ts` (edit), `src/engine/allocator.test.ts` (edit), `src/engine/dsp.ts` (edit), `src/engine/dsp.test.ts` (edit).
**Change**: types.ts: `KitPadWire` (empty | fm patch | sample sampleId+gain), `KitPatch = { on: boolean; id: string | null; pads: readonly KitPadWire[] }`; `EngineEvent` += `{ type: 'setKit'; frame; kit: KitPatch | null }`, `{ type: 'sampleLoad'; frame; id: string; pcm: Float32Array; sampleRate: number }`, `{ type: 'samplePlay'; frame; id: string; velocity: number; gain?: number }`. allocator.ts: `noteOn(note, velocity, frame, patch?: Patch)`, per-slot `ownPatch: boolean`, `setPatch` skips ownPatch voices. dsp.ts Kernel: owns `SamplePlayer` and `kit: KitPatch | null`; `handleEvent` handles `setKit`, `sampleLoad` (loads PCM), `samplePlay` (triggers); shared `noteOnRouted(note, velocity, frame)` called from `applyEvent`, `applyArpEvent`, `applySeqEvent`: kit on and pad at `note - 53` → fm pad `allocator.noteOn(note, velocity, frame, pad.patch)`, sample pad `samples.trigger(...)` and no FM voice; otherwise global patch; noteOff unchanged (sample pads are one-shot); `renderInto` adds `samples.render(len, frame)` into the mono segment before `chain.process` so drums pass FX and the limiter.
**Check**: `timeout 240 npm run check`. Tests: allocator keeps an ownPatch voice's patch after `setPatch` (peak/algorithm check); drum notes steal like any voice. dsp.test: FM kit note 53 renders with the pad patch and not the global patch; sample pad note starts no FM voice (`getVoices().length === 0`) and yields non-zero output at the triggered frame; note 70 in kit mode uses the global patch; `sampleLoad`+`samplePlay` at frame 1000 first non-zero at 1000 and zeros after buffer end; sample passes the effects chain (delay on moves energy later) and never exceeds 1.0; `setKit(null)` restores note 53 to FM.
**Human**: routing lives only at the note-entry helpers; Kernel stays DOM-free; scan in dsp.test.ts still green.
**Commit**: `feat(engine): S10 kit-mode routing in kernel with sample player`
### S11 — Protocol, worklet and transferable sample upload (D8, D12)
**Files**: `src/engine/protocol.ts` (edit), `src/engine/worklet.ts` (edit), `src/audio/engine.ts` (edit), `src/engine/protocol.test.ts` (edit).
**Change**: `WorkletMessage` += kit / sampleLoad / samplePlay (same shapes as EngineEvent with optional frame); `MESSAGE_TYPES` gains `'kit','sampleLoad','samplePlay'`; worklet `applyMessage` maps them to `kernel.handleEvent`. `Engine` gains `setKit(kit)`, `uploadSample(id, pcm, sampleRate)` and `playSample(id, velocity, gain?)`; internal `send(message, transfer?: Transferable[])`; `uploadSample` posts with `[pcm.buffer]`; `renderOffline` posts each event as `node.port.postMessage(event, event.type === 'sampleLoad' ? [event.pcm.buffer] : [])` before the sync post (comment explains transfer + ordering).
**Check**: `timeout 240 npm run check`. Tests in protocol.test: new types are accepted and ordered by frame; unknown type still dropped; a sampleLoad then samplePlay queue drains in order.
**Human**: each new type appears in both the union and the allow-list; `renderOffline` still posts sync after all events.
**Commit**: `feat(engine): S11 kit and sample protocol with transferable upload`
### S12 — Playwright kit offline proof (D8, D12)
**Files**: `e2e/kit.spec.ts` (new).
**Change**: one spec, `renderOffline` with events, numbers only: (1) synthetic 0.1 s 440 Hz `sampleLoad` → `setKit` sample pad on note 53 → `samplePlay` at frame 1000: first non-zero within ±2 frames of 1000, peak > 0.05, exact zeros after 1000 + 4410; (2) FM kit pad: noteOn 53 peak > 0.05, noteOff ends in exact zeros; (3) note 70 in kit mode matches the kit-off render; (4) shipped WAV: `fetch('/samples/beat/p00.wav')`, `decodeAudioData` at 44100, upload a copy, play with effects off, rendered RMS within 10% of `decodedRms * velocity/127 * master`; (5) `addModule` resolved; comment notes the sender buffer detaches on transfer.
**Check**: `timeout 420 npx playwright test e2e/kit.spec.ts --project=chromium --workers=1` — expected 5 passed.
**Human**: assertions are sample frames, peak, RMS and tolerance; no "sounds right".
**Commit**: `test(e2e): S12 offline kit and sample render spec`
### S13 — IndexedDB PCM store with memory fallback (D4, D7)
**Files**: `src/state/samples.ts` (new), `src/state/samples.test.ts` (new).
**Change**: `RecordingMeta = { id: string; name: string; sampleRate: number; durationMs: number; frames: number }`; `PcmStore = { persistent: boolean; put(meta, pcm): Promise<void>; get(id): Promise<Float32Array | null>; delete(id): Promise<void>; list(): Promise<RecordingMeta[]> }`; `createMemoryPcmStore()`; `createIndexedDbPcmStore(factory: IDBFactory)` (db `fm1web-samples` v1, store `takes` keyPath `id`, record `{ ...meta, pcm }`); `openPcmStore(factory?: IDBFactory): Promise<PcmStore>` returns memory when `factory` is undefined or open/transaction rejects (`persistent: false`), returning fresh Float32Array copies on get/list metadata without pcm.
**Check**: `timeout 240 npm run check`. Tests: memory round-trip put/get/list/delete, missing id → null; `openPcmStore(undefined)` → memory, `persistent: false`; rejecting factory → memory; in-test fake `IDBFactory` map → put/get/list/delete round-trip with identical Float32 values and a reopened store over the same factory sees the data; metadata returned by `list()` has no pcm field.
**Human**: no top-level `indexedDB` access; nothing stored as base64.
**Commit**: `feat(state): S13 IndexedDB PCM store with in-memory fallback`
### S14 — Kit and recording state with persistence (D3, D4)
**Files**: `src/state/store.ts` (edit), `src/state/persistence.ts` (edit), `src/state/store.test.ts` (edit), `src/state/persistence.test.ts` (edit).
**Change**: `KitState = { on: boolean; activeKitId: string; padIndex: number; overrides: readonly PadOverride[] }`, `PadOverride = { kitId: string; padIndex: number; recordingId: string; gain: number }`; `StoreState` += `kit` and `recordings: readonly RecordingMeta[]`; defaults off / first `DRUM_KITS` id / pad 0 / empty; actions `setKitOn`, `selectKit`, `selectPad`, `addRecording`, `assignRecording`, `removeRecording`. persistence.ts: new key `fm1web.v1.kit` holding `{ kit, recordings }`; validate and clamp (padIndex 0..15, kit id known else default, override kit ids and pad indexes valid, overrides referencing missing recordings dropped, recording metadata validated, any `pcm` field ignored); missing key → defaults; existing keys and the user-preset slot clamp unchanged.
**Check**: `timeout 240 npm run check`. Tests: each action; save/load round-trip of kit state; corrupt JSON and unknown kit id → defaults with a warning; bad pad index override dropped; persisted JSON contains no PCM array.
**Human**: `src/state/store.ts` has no PCM field; `persistence.ts` writes metadata only.
**Commit**: `feat(state): S14 kit mode, pad overrides and recording metadata`
### S15 — Microphone capture module (D4, D10)
**Files**: `src/audio/mic.ts` (new), `src/audio/mic.test.ts` (new).
**Change**: `MAX_TAKE_MS = 2000`; `micSupport(env?: { mediaDevices?; AudioContext?; OfflineAudioContext? }): boolean`; pure `trimAndNormalise(pcm: Float32Array, sampleRate: number, opts?: { threshold?: number; preRollMs?: number; fadeMs?: number; peak?: number }): Float32Array` — threshold 2% of peak, 5 ms pre-roll, 5 ms fade-out, normalises peak to 0.9, caps at 2000 ms, returns empty array for silence; `micErrorMessage(err: unknown): string` mapping `NotAllowedError` / `NotFoundError` / `NotReadableError` / `SecurityError` / unsupported to plain English; `recordTake(opts?: { maxMs?; sampleRate?; getUserMedia?; mediaRecorder?; decode?; stopSignal? })`: getUserMedia({audio:true}) on call only, MediaRecorder with auto stop at maxMs or external stop, blob → `arrayBuffer` → `OfflineAudioContext(1,1,sr).decodeAudioData` → mono downmix → `trimAndNormalise`, always `track.stop()` in `finally`, lazy global reads so nothing happens at import.
**Check**: `timeout 240 npm run check`. Tests (stubbed getUserMedia/MediaRecorder/decode, no audio device): trimmed peak exactly 0.9 and length within expected bounds; silence → length 0; denied `NotAllowedError` throws with the honest message; tracks stopped on success and on failure; `micSupport` false when getUserMedia missing; `micErrorMessage` for each error name.
**Human**: import has no side effects; every error path stops tracks; constants documented.
**Commit**: `feat(audio): S15 microphone capture, trim and normalise`
### S16 — KIT LCD page (D3)
**Files**: `src/ui/pages/KitPage.tsx` (new), `src/ui/Lcd.tsx` (edit), `src/state/store.ts` (edit), `src/ui/pages/pages.render.test.tsx` (edit).
**Change**: `PageId` += `'KIT'`; `PAGES` = `[..., 'ARP', 'KIT', 'SEQ', 'PRESETS']`; `Lcd` routes KIT → `KitPage`. KitPage renders: header KIT with ON/OFF badge, kit list (6 `DRUM_KITS` ids + labels + FM/SMP tag + active marker), the 16 pad rows of the active kit with labels (MIC marker where an override exists), current pad marker; data attributes `data-page="KIT"`, `data-kit`, `data-kit-on`, `data-pad`, row `data-pad-index`, `data-source`. Render test at page KIT: 6 kit labels, 16 pad rows, active kit and pad markers, OFF badge when off, MIC on an overridden pad.
**Check**: `timeout 240 npm run check`.
**Human**: KIT sits after ARP in `PAGES`; page is English only and fits 240×240 with scroll.
**Commit**: `feat(ui): S16 KIT LCD page with kit list and 16 pads`
### S17 — KNOB mapping and pad layer on the keys (D3, D5)
**Files**: `src/ui/Controls.tsx` (edit), `src/ui/Keys.tsx` (edit), `src/ui/Keys.test.tsx` (new).
**Change**: Controls: `KNOB_MAPPING.KIT = ['kit','kit on/off','pad','source']`; `stepKnob` on KIT: KNOB1 `selectKit` next/prev wrapping `DRUM_KITS`, KNOB2 `setKitOn` toggle on any delta, KNOB3 `selectPad` wrapping 0..15, KNOB4 no-op; comment table lines 17-34 updated; SELECT encoder page cycle now includes KIT. Keys: props += `kit?: { on: boolean; activeKitId: string; padIndex: number; overrides: readonly PadOverride[]; recordingNames?: Readonly<Record<string,string>> }`; when `kit.on` renders 16 pad buttons for notes 53..68 in a 4×4 grid (`fm1-pad-grid` / `fm1-pad`), labels from the active kit pads (recording name for overrides), `aria-label="Pad <n> <label>"`, `data-pad`, `data-note`, existing pointer/key handlers and vertical velocity kept; kit off renders the unchanged 27 keys. `Keys.test.tsx` static markup: kit on → 16 pads, labels from DRUM_KITS, no `C4` key; kit off → 27 keys.
**Check**: `timeout 240 npm run check`.
**Human**: KNOB comment, `KNOB_MAPPING` and `stepKnob` agree; pad notes are exactly 53..68.
**Commit**: `feat(ui): S17 KIT knob mapping and 16-pad key layer`
### S18 — Microphone panel (D4, D10)
**Files**: `src/ui/MicPanel.tsx` (new), `src/ui/MicPanel.test.tsx` (new).
**Change**: props `{ support: boolean; status: 'idle'|'recording'|'decoding'|'ready'|'error'|'unsupported'; message: string; take: { name: string; durationMs: number } | null; padIndex: number; persistent: boolean; onRecord(): void; onStop(): void; onAssign(): void }`; renders Record and Stop buttons (`data-testid="mic-record"` / `mic-stop`), status line, Assign to pad N button (`data-testid="mic-assign"`) and a notice when the PCM store is in-memory (`persistent === false`); unsupported renders "Microphone recording is not supported in this browser" and no Record button; error renders `message`. Static-markup tests for unsupported, recording (Stop enabled, Record disabled), ready (Assign shows pad number), non-persistent notice.
**Check**: `timeout 240 npm run check`.
**Human**: structure mirrors `src/midi/MidiPanel.tsx`; no DOM access; wording matches `micErrorMessage`.
**Commit**: `feat(ui): S18 microphone record panel`
### S19 — Tablet CSS, viewport and scrollable LCD (D5, D11)
**Files**: `index.html` (edit), `src/ui/device.css` (edit), `src/ui/Lcd.tsx` (edit).
**Change**: `index.html` viewport `width=device-width, initial-scale=1.0, viewport-fit=cover`. device.css: `@media (max-width: 699px)` phone; `@media (min-width: 700px)` tablet (`.fm1-device` max-width 1100px, key row height 140px, `.fm1-button` `min-height: 44px; min-width: 44px`, font 13px); `@media (min-width: 1000px) and (orientation: landscape)` two-column grid on `.fm1-device` (LCD left 240px, controls above keys right); `.fm1-encoder-dial` hit box 44×44 with the 32 px visual disc drawn inside by the background gradient (`padding: 6px; border: 0; background-clip: content-box`); `touch-action: manipulation` on `.fm1-button`; `.fm1-app { min-height: 100dvh; padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left) }`; no `:hover` rules; `.fm1-lcd-scroll { height: 100%; overflow-y: auto; touch-action: pan-y }` and Lcd wraps the page in that div.
**Check**: `timeout 240 npm run check && timeout 180 npm run build`.
**Human**: `grep -nE '@media|100dvh|safe-area|touch-action|:hover' src/ui/device.css` shows three breakpoints, dvh, all four insets, `manipulation`, zero `:hover`; dial button is 44 px with a 32 px gradient disc.
**Commit**: `feat(ui): S19 tablet breakpoints, 44px targets, dvh and safe areas`
### S20 — Playwright tablet spec (D5, D11, D12)
**Files**: `e2e/tablet.spec.ts` (new).
**Change**: contexts via `browser.newContext({ viewport, hasTouch: true, isMobile: true })` for 768×1024, 1024×768, 1366×1024. Per viewport: every `.fm1-button` bounding box width and height ≥ 44; every `.fm1-encoder-dial` ≥ 44×44; `document.documentElement.scrollWidth <= window.innerWidth` (no horizontal overflow); `.fm1-lcd` visible with a 240×240 box; scroll key row into view, white `.fm1-key` width ≥ 40 and row height ≥ 96; for 1024×768 and 1366×1024 landscape the LCD right edge ≤ controls left edge (two columns); `page.touchscreen.tap` on a white key raises the voice readout to 1 and it returns to 0.
**Check**: `timeout 420 npx playwright test e2e/tablet.spec.ts --project=chromium --workers=1` — expected all passed in three viewports.
**Human**: spec uses only bounding boxes, scrollWidth and touch taps; no screenshots or pixel diffs.
**Commit**: `test(e2e): S20 tablet viewport layout and touch target spec`
### S21 — Sample kit fetch, decode and upload (D7, D8)
**Files**: `src/audio/sampleBank.ts` (new), `src/audio/sampleBank.test.ts` (new).
**Change**: `loadSampleKit(engine: Pick<Engine,'uploadSample'>, kitId: string, opts: { sampleRate: number; fetchImpl?; decode?: (bytes: ArrayBuffer, sampleRate: number) => Promise<{ channelData: Float32Array[]; sampleRate: number }> }): Promise<{ pads: number; frames: number; bytes: number }>`: iterates the kit's non-empty sample pads, fetches `pad.sampleId` (e.g. `/samples/beat/p00.wav`), decodes (default `new OfflineAudioContext(1, 1, sampleRate).decodeAudioData`), downmixes channels to mono, uploads a **copy** (`pcm.slice()`) via `engine.uploadSample(sampleId, copy, sampleRate)` because transfer detaches the buffer; module-level promise cache keyed by kit id so parallel/duplicate calls upload once; failure rejects with `Error('sample <id> failed: <reason>')` and clears that cache entry; `isKitLoaded(kitId)`, `resetSampleBankCache()`.
**Check**: `timeout 240 npm run check`. Tests with injected fetch/decode: uploads 16 ids with mono lengths; second call uploads nothing; stereo decode is averaged to mono; fetch failure rejects naming the pad and a retry re-uploads.
**Human**: `pcm.slice()` comment explains the transfer detach; URLs come from `DRUM_KITS`, never hard-coded.
**Commit**: `feat(audio): S21 sample kit loader with transferable upload`
### S22 — App wiring: kit mode, sample kits, mic capture (D3, D4, D8, D12)
**Files**: `src/App.tsx` (edit), `src/ui/Device.tsx` (edit, adds the `kit` prop and passes it to `Keys`).
**Change**: App creates a `PcmStore` once via `openPcmStore(typeof indexedDB === 'undefined' ? undefined : indexedDB)` and keeps its `persistent` flag; after `engine.start()` it uploads stored recordings (ids `rec-<id>`), restores overrides, and builds the `KitPatch` from `DRUM_KITS` + overrides + recordings (pads whose PCM is not loaded are sent empty so they fall back to FM); an effect on `state.kit` loads the active sampled kit with `loadSampleKit` then `engine.setKit(kit)` (or `engine.setKit(null)` when off), and re-sends after any pad/override change. Mic: onRecord → `ensureEngine()`, `recordTake()`, `pcmStore.put`, `addRecording` + `assignRecording` to the current pad, upload PCM, re-send kit; errors → `micErrorMessage`; status in component state. Renders `<MicPanel>` next to the device (same pattern as `MidiPanel`) and passes `kit` + recording names to `Device` → `Keys`.
**Check**: `timeout 240 npm run check`.
**Human**: no capture call before Record click; `engine.start()` remains the only AudioContext construction; `setKit` is re-sent on every kit/override/recording change.
**Commit**: `feat(app): S22 wire kit mode, sample kits and microphone recordings`
### S23 — Playwright mic spec (D4, D10, D12)
**Files**: `e2e/mic.spec.ts` (new).
**Change**: (1) unsupported: init script deletes `navigator.mediaDevices.getUserMedia` → panel shows the honest sentence and no Record button; (2) denied: `getUserMedia` rejects `NotAllowedError` → Record click shows the permission message; (3) granted: init script stubs `navigator.mediaDevices.getUserMedia` (fake stream, track records `stopped`) and `window.MediaRecorder` (emits a fixed blob after 50 ms) and `OfflineAudioContext.prototype.decodeAudioData` (returns a 0.2 s 440 Hz buffer) → Record → Stop → Assign → KIT page shows MIC on the assigned pad; `page.evaluate` opens `openPcmStore(indexedDB)` and reads the take: peak ≈ 0.9, length > 0, `persistent: true`; reload the page → the override and KIT MIC marker persist and the take is still in IndexedDB; the fake track was stopped.
**Check**: `timeout 420 npx playwright test e2e/mic.spec.ts --project=chromium --workers=1` — expected 3 passed.
**Human**: stubs install before page scripts and never touch APIs in the other contexts; messages match `micErrorMessage`; IndexedDB round-trip is real across reload.
**Commit**: `test(e2e): S23 microphone capture and IndexedDB persistence spec`
### S24 — Docs and Netlify sample headers (D2, D7, D12)
**Files**: `AGENTS.md` (edit), `docs/environment.md` (edit), `netlify.toml` (edit).
**Change**: AGENTS.md lists the new modules (`sample.ts`, `drums.ts`, `samples.ts`, `mic.ts`, `sampleBank.ts`), the purity scan rule, the generated-asset rule (`public/samples/**` only via `scripts/build-samples.mjs`, provenance in `SAMPLES.md` / `THIRD-PARTY-NOTICES.md`) and the per-slice commands; docs/environment.md records the probe (no 7z/7za/7zr/bsdtar/py7zr; ffmpeg/flac/unzip present; FreePats Git repos clone OK; npm pack OK); netlify.toml adds `[[headers]] for = "/samples/*"` with `Cache-Control = "public, max-age=604800"`, keeping the SPA rewrite, `/assets/*` immutable rule and security headers.
**Check**: `timeout 240 npm run check && timeout 180 npm run build`.
**Human**: AGENTS.md rules match the gates; netlify.toml still has the SPA rewrite and `X-Frame-Options`.
**Commit**: `docs: S24 update agent guide, environment and Netlify headers`
### S25 — Deploy and live check (D12, repo rule D4/D9 parent)
**Files**: `docs/deploy.md` (edit: v2 production check line).
**Change**: run the full gate, all six Playwright specs, then `npm run deploy`; verify the live URL returns 200 (curl/wget are blocked on this host; `python3` urllib is the working egress measured in research/1.md).
**Check**: `timeout 600 npm run deploy && timeout 60 python3 -c "import urllib.request; r=urllib.request.urlopen('https://fm1-web.netlify.app', timeout=30); print(r.status, len(r.read()))"` — expected 200 and a non-zero length.
**Human**: open the live URL on a tablet: tablet layout, KIT page selects `beat`, pad plays, mic panel shows honest state; deploy log printed the production URL and short SHA.
**Commit**: `chore(deploy): S25 v2 production deploy and live check`

## 9. Mutation table

| # | Guard | The one-line revert | Test that must go red |
| --- | --- | --- | --- |
| 1 | Preset names unique ≤ 10 | duplicate a name in families-c | `check-presets.mjs`, `presets.test.ts` |
| 2 | Bank layout derived from data | swap two families in `BANK_LAYOUT` | `check-presets.mjs` category check |
| 3 | v1 slots preserved | move a new family into bank 1 | `presets.test.ts` first-four-banks order |
| 4 | Bank encoder step | make `presetKnobTarget` add `delta` to the slot | `Controls.test.tsx` |
| 5 | Sample pool bound | remove the steal/limit in `SamplePlayer.trigger` | `sample.test.ts` (9 triggers, 8 active) |
| 6 | Sample start frame | start the buffer at index 0 ignoring `frame` | `sample.test.ts`, `dsp.test.ts` |
| 7 | Kit pad routing | drop the kit check in `noteOnRouted` | `dsp.test.ts` FM pad uses global patch |
| 8 | Own-patch voices | remove `if (slot.ownPatch) continue` in `setPatch` | `allocator.test.ts` |
| 9 | Sample before sync | post `sampleLoad` after the sync in `renderOffline` | `e2e/kit.spec.ts` silent/zero |
| 10 | Trim and normalise | set peak target 0.5 or skip threshold | `mic.test.ts` |
| 11 | IDB adapter | return the memory store ignoring `factory` | `samples.test.ts` |
| 12 | Kit persistence | omit `kit` in `saveState` | `persistence.test.ts` |
| 13 | 44 px targets | remove the 44 px media-query rule | `e2e/tablet.spec.ts` |
| 14 | Slot clamp on load | drop the clamp in persistence load | `persistence.test.ts` |

## 10. Risk register

| # | Risk | Mitigation |
| --- | --- | --- |
| 1 | No 7z/7za/7zr/bsdtar/py7zr on this host | S1 probes and records; S5–S7 clone the FreePats Git repos (raw FLAC, CC0) and convert with host `ffmpeg`; fallback @teropa only (5 kits) |
| 2 | MP3 decode in the worklet test path | MP3s are converted to WAV by `build-samples.mjs`; browser decodes WAV only; S12 checks decode + RMS |
| 3 | IndexedDB in Playwright | S13 fake IDB in Vitest plus memory fallback; S23 real IndexedDB round-trip across reload |
| 4 | Tablet CSS regressions on desktop | breakpoints are min-width scoped; re-run `e2e/device.spec.ts` after S19; assertions are bounding boxes and scrollWidth |
| 5 | Sample asset size | `build-samples.mjs` caps 0.8 s per pad and fails above 4 MiB; `check-samples.mjs` prints totals every slice |
| 6 | Preset render test time (4.8 s at 256) | 30 s timeout kept; split by bank if over 20 s; validator run stays separate |
| 7 | `renderOffline` transfer detaches buffers | `uploadSample`/`sampleBank` pass copies; comment in engine.ts and kit.spec |
| 8 | iPadOS Safari getUserMedia / AudioWorklet unresolved | mic is progressive enhancement with honest unsupported/denied messages; no spec claims Safari behaviour |
| 9 | `device.spec.ts` SELECT cycle breaks when KIT is added | KIT placed after ARP in `PAGES` (S16); re-run device spec after S16 |
| 10 | Dev server port 5173 busy (`reuseExistingServer: false`) | stop own dev server before specs; `ss -ltnp | grep 5173` |

## 11. Definition of done

```
timeout 240 npm run check
timeout 120 node scripts/check-presets.mjs
timeout 60  node scripts/check-samples.mjs
timeout 240 npm run build
timeout 420 npx playwright test e2e/engine.spec.ts --project=chromium --workers=1
timeout 420 npx playwright test e2e/device.spec.ts --project=chromium --workers=1
timeout 420 npx playwright test e2e/midi.spec.ts   --project=chromium --workers=1
timeout 420 npx playwright test e2e/kit.spec.ts    --project=chromium --workers=1
timeout 420 npx playwright test e2e/mic.spec.ts    --project=chromium --workers=1
timeout 420 npx playwright test e2e/tablet.spec.ts --project=chromium --workers=1
timeout 600 npm run deploy
```

Expected: 26 Vitest files green (243 existing tests plus the new suites), validator prints 256 presets / 8 banks / 16 families, sample check prints 3 sampled kits / 48 WAVs under 4 MiB, six chromium specs green, production URL printed and returned 200. Not reached by any automated test: audible timbre quality of the presets and kits, real iPad/Android touch, safe-area and orientation behaviour, real `getUserMedia` permission prompts, Safari AudioWorklet, and the feel of the tablet layout.
