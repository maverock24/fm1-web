# Design tree — fm1-web-v2

## End state

The deployed FM-1 web synth at https://fm1-web.netlify.app works well on a tablet (larger touch
targets, landscape and portrait layouts, safe areas, no zoom or scroll fights), carries a much
larger preset bank of clean-room FM patches, adds several whole drum kits in different styles
(sampled from CC0/MIT sources and/or synthesised) that can be played from the keys and the
sequencer, and records a short one-shot sample from the microphone and plays it back as a drum/
sample voice.

## Out of scope

- Multi-pitch sampling, velocity layers recorded by the user, audio file import beyond one mic take.
- Loops, stereo samples (engine is mono), time stretching, per-pad effects sends.
- Replacing the clean-room FM preset data with third-party DX7 banks (research Q1: no licensed data).
- SysEx, MIDI clock sync, accounts, server-side storage, analytics.
- Native app store builds; iOS Home Screen install manifest may be added if cheap.

## Decisions settled already (constraints inherited from parent effort)

- Repo `~/gitrepos/fm1-web`, branch `main`, deploy on Netlify via `npm run deploy`; gate
  `npm run check` = typecheck && lint && test:ci; Playwright specs on Chromium; no audio device
  (tests assert numbers).
- Clean-room rule stays: no M-VAVE/Dexed/Yamaha patch data; no code copied from fm1-emu/sloop/Felucca.
  External sample data only under CC0 (record provenance in `SAMPLES.md`), CC-BY 4.0 or MIT with a
  `THIRD-PARTY-NOTICES.md` entry. No Freesound, no Dirt-Samples 808/909, no "personal use" packs.
- Pure `src/engine/*` TS, erasable syntax, explicit `.ts` extensions, no Math.random, no DOM.
- English-only UI, 240x240 LCD pages, 27 keys F3–G5, 14 buttons, 7 encoders (device identity kept).

## Open decisions (frontier, Design round 1)

### D1. Preset bank size: 256 slots — settled (owner, Design round 1)

- **Status**: settled · **Blocked by**: none
- **Decision**: 8 banks x 32 slots = 256, 16 families x 16 patches (8 new clean-room families of
  16 added to the existing 8).

### D2. Drum kit sources: sampled CC0/MIT kits + FM-synth kits — settled (owner, Design round 1)

- **Status**: settled · **Blocked by**: none
- **Decision**: include sampled kits from CC0/MIT sources (FreePats Synth Percussion CC0 1.8 MB,
  @teropa/drumkit MIT 180 KB MP3, FreePats World Percussion CC0 8.3 MB) and FM-synthesised drum
  kits; `SAMPLES.md` + `THIRD-PARTY-NOTICES.md` record every source and licence. Recorded owner
  waiver: the `acoustic` kit pads 0-12 are CC-BY 3.0 attributed samples (DWSD's Deep House Drum kit
  via freesound.org, full attribution in `THIRD-PARTY-NOTICES.md`); no other Freesound sources.

### D3. Drum play model: kit mode with pad layer + KIT page — settled (owner, Design round 1)

- **Status**: settled · **Blocked by**: none
- **Decision**: KIT mode maps 16 drum pads onto the keys/keyboard (pad layout shown while a kit is
  active), a KIT LCD page picks the kit and pad, sequencer steps trigger kit notes, and keys return
  to FM when kit mode is off.

### D4. Microphone sampling: one-shot into a kit slot — settled (owner, Design round 1)

- **Status**: settled · **Blocked by**: none
- **Decision**: record up to ~2 s, auto-trim, normalise, store in IndexedDB, assign to a
  drum/sample slot, playable from the pad layer and the sequencer, persists across reloads.

### D5. Tablet layout: responsive, three breakpoints — settled (owner, Design round 1)

- **Status**: settled · **Blocked by**: none
- **Decision**: phone < 700 px, tablet 700-1100 px, landscape >= 1000 px two columns (LCD left,
  controls + keys right); targets >= 44 px, dvh and safe-area insets, scrollable LCD pages, larger
  keys on tablet.

## Internal decisions (settled by orchestrator)

### D6. Preset bank mechanics
- **Status**: settled · **Blocked by**: D1
- `SLOTS_PER_BANK = 32` stays; `PRESET_SLOT_COUNT = PRESETS.length` auto-grows; validator and tests
  read the layout from data instead of hard-coded literals (new family list, expected per family,
  bank count). `PresetsPage` imports `PRESET_SLOT_COUNT` and gets a bank jump control + scrollable
  list; PRESETS encoder gets a bank-sized coarse step (e.g. 16 slots) or a bank selector on the
  page. Existing user presets stay valid (slot clamp on load).

### D7. Sample assets and storage
- **Status**: settled · **Blocked by**: D2, D4
- Bundled sample kits live as compact files under `public/samples/<kit>/` (WAV or MP3 as sourced),
  decoded once with `decodeAudioData` to mono Float32Array at context sample rate, uploaded to the
  worklet with transferable ArrayBuffers. Recorded takes stay in IndexedDB (one blob per take),
  in-memory only if IndexedDB is missing, with a notice. `SAMPLES.md` and
  `THIRD-PARTY-NOTICES.md` record provenance and licences.

### D8. Worklet sample voice
- **Status**: settled · **Blocked by**: D3, D7
- A pure sample player module in `src/engine/sample.ts` (bounded pool, e.g. 8 one-shots, fixed
  pitch/one-shot playback with trim and gain) summed into the mono mix before `EffectsChain`, so
  drums pass through the same FX and limiter. New protocol message types `kit`, `sampleLoad`,
  `samplePlay` added to the allow-list and `EngineEvent`. Tests in Vitest on the pure kernel and
  in the engine Playwright spec via `renderOffline` numbers.

### D9. Synthesised FM drum kits
- **Status**: settled · **Blocked by**: D2
- If chosen: per-note patch table (`DRUM_PATCHES`) mapped inside the allocator or kernel when a kit
  of type 'fm' is active; 16 pads (notes 53–68 or a remapped pad range); kits differ by algorithm,
  fixed/ratio operator modes, pitch envelope, EG rates, feedback and noise from feedback algorithms.

### D10. Microphone capture path
- **Status**: settled · **Blocked by**: D4
- Capability check (`navigator.mediaDevices?.getUserMedia`), explicit "Record" button gesture,
  `getUserMedia({ audio: true })`, capture through an AudioWorklet/ScriptProcessor capture path or
  MediaRecorder+decodeAudioData, stop after max ~2 s, trim leading/trailing silence (threshold),
  normalise peak to 0.9, assign to the selected drum/sample slot, persist to IndexedDB, show an
  honest unsupported/denied message otherwise. Tests stub `getUserMedia`; no audio device needed.

### D11. Tablet CSS and layout
- **Status**: settled · **Blocked by**: D5
- Add media queries (phone < 700 px, tablet 700–1100 px, landscape >= 1000 px with two columns),
  lift touch targets to >= 44 px (button min-height, encoder hit area, dial visual kept),
  `touch-action: manipulation` on buttons, `100dvh` + `env(safe-area-inset-*)`, `viewport-fit=cover`,
  scrollable LCD content pages, larger keys on tablet, no hover-only affordances. New Playwright
  spec with `hasTouch`/`isMobile` tablet viewports asserting target sizes and no horizontal overflow.

### D12. Verification
- **Status**: settled · **Blocked by**: none
- Every changed behaviour has a Vitest or Playwright check; presets validator updated; new specs:
  tablet layout, drum kit playback (pure kernel numbers + offline render), mic capture with stubbed
  getUserMedia, sample storage round-trip. Gate, all specs, build, deploy.
