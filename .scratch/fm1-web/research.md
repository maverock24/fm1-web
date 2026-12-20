# Research — fm1-web (merged)

Sources: `research/1.md` (Q1–Q4, hardware facts, cloned repos read from disk) and `research/2.md`
(Q5–Q6, web platform and deploy facts, read-only). Detail and full citations stay in those two files.

## Q1 — FM-1 voice architecture and the 32 algorithms (answered)

- The stock engine is a port of **msfa / Dexed** (a Yamaha DX7 engine): `ref-re/docs/io/04-synth-engine.md:1,4`.
- The voice is the standard **DX7 VCED, 155 bytes**: six 21-byte operator blocks plus a global tail;
  packed to 128-byte VMEM per slot (`04-synth-engine.md:345-370`). Packs into the familiar DX7
  fields: R1–R4, L1–L4, keyboard rate scaling, oscillator mode (ratio or fixed), coarse + fine,
  detune, output level, velocity sensitivity, keyboard level scaling; global: pitch envelope (4
  rates, 4 levels), algorithm + feedback byte (`ALG | (FB&1)<<3` in the VMEM layout; full 0–7 FB in
  the VCED), LFO speed/delay/PMD/AMD/waveform/sync, transpose, 10-char name, operator enable mask.
- Per-voice shape: four-rate / four-level EG per operator, a separate pitch envelope, one LFO with
  delay, key-rate/key-level scaling, operator on/off bitmask (`04-synth-engine.md:100-118`).
- The **32 algorithm routings are the published msfa/Dexed `FmCore::algorithms` table**, loaded into
  RAM at boot; algorithms 3 and 5 are patched at runtime as a hardware quirk
  (`04-synth-engine.md:95-99,111,424`). Public, standard table. No M-VAVE-drawn algorithm chart
  exists.
- `unresolved`: exact FM-1 menu-level value ranges. They are the DX7 ones by construction, not
  confirmed by a vendor FM-1 document.

## Q2 — Patch storage and preset licence (answered)

- Patch = 155-byte VCED, stored packed as 128-byte VMEM at `slot*128` in flash; 4 banks of 32 = 128
  slots; a 59-byte per-slot FX/global block sits beside it (`04-synth-engine.md:349-375`).
- The published dump `KingParamount/fm1-factory-presets` banks are CC0 as a *capture*, but the voice
  data comes from Yamaha ROM / VRC / Dexed_cart 1.0, selected and renamed by M-VAVE
  (`ref-presets/LICENCE.md:1-10`). **Not clean-room-safe.** A clean-room build must ship its own
  128-slot bank (4 banks × 32).
- Standard DX7 SysEx is accepted by the device (single voice, 32-voice bank, 155/163-byte VCED)
  (`FM-1 MIDI Guide`; `ref-workbench/FINDINGS.md:12-15`). Out of scope for a web app without SysEx.

## Q3 — Effects, arpeggiator, sequencer, polyphony, MIDI channels (answered)

Six effects, post-mix, reorderable, parameters on Effect Chn CC 0–23 (`FM-1 MIDI Guide`):
filter (on, LP/BP/HP, cutoff 0–107, Q 0–10), reverb (on, Room/Hall/Plate, decay, mix), delay (on,
decay, rate, mix), distortion (on, gain, tone, level), chorus (on, freq, depth, mix), phaser (on,
freq, depth, mix).

Arpeggiator (`05-midi.md:324-390`): 7 pattern modes (up, down, up-down, down-up, random, played
order, off/no rebuild), held-note window 27 semitones, octave range, step length scaled by gate %,
tempo table, swing toggle, 24-ppq MIDI clock sync.

16-step sequencer (`05-midi.md:368-386`): 16 slots per bank, two banks stock, per-pattern record with
up to 10 note slots (signed, `<0` = rest), velocity, count, flags; live note recording.

Polyphony **12 voices** (`04-synth-engine.md:414`), round-robin + steal-oldest + sustain
(`:122,05-midi.md:203+`). Sample rate 44118 Hz (`:426`).

"3 MIDI channels" from the vendor is a mistranslation: the unit has **three MIDI ports** (USB, BLE,
TRS DIN) and **two channel settings**: Midi Chn (notes, pitch bend, PC, CC1/2/4/64; factory All) and
Effect Chn (CC 0–23; factory 2) (`FM-1 MIDI Guide`; `FINDINGS.md:39-40`). PC 0 = preset 1; pitch bend
range 1–24 semitones (factory 12); CC120/123 ignored; sustain CC64 works.

## Q4 — Front-panel model (answered)

`ref-emu/README.md:206-208` lists the FM-1's own control names:

- 14 buttons: `OCT- OCT+ FX SEL ENV LFO EDIT GLO HOME SAVE ARP SEQ PLAY REC`
- 7 encoders: `SELECT ALGORITHM KNOB1 KNOB2 KNOB3 KNOB4 PRESETS`
- 27 keys: **F3 to G5**, C4 = key 21
- LCD **240×240** colour TFT; pitch/mod wheels via ADC on stock (`04-subsystems.md:84`)
- Menu page names: `1/6 OP1 Envelope`, `3/6 OP1 Tuning`, `Sequencer`, `Arpeggio`, `GLOBE`
  (`04-subsystems.md:76-78`)
- `unresolved`: exact stock meaning of KNOB1–KNOB4 per page.

## Q5 — Web audio engine constraints (answered)

- **AudioWorklet** with a hand-written phase-modulation kernel is the fit: sample-by-sample
  6-operator FM, feedback loops and per-algorithm routing do not map onto a native-node graph
  (MDN AudioWorklet). One `AudioWorkletNode` holds the voice pool; patch and note events go over
  the port with a frame deadline for sample-accurate timing.
- **OfflineAudioContext** renders to an `AudioBuffer`, not to an audio device — the test surface on
  this audio-less host (MDN). Tests assert numbers: non-silent peak/RMS, carrier count via FFT peak,
  envelope attack/release sample positions, release-to-silence.
- Keep the DSP a **pure function** of (patch, events, sampleRate) so Vitest in Node tests the math
  with an event list; Playwright proves only the wiring inside Chromium.
- **Web MIDI is not Baseline**: Chrome 43+, Firefox 108+, **Safari unsupported** (caniuse,
  Nov 2026, 80.93%). Secure context, user permission prompt (`permissions.query({name:'midi'})`
  first, then a click). Never request `sysex: true` (separate grant, rejects with `NotAllowedError`;
  Chrome's prompt warns about reprogramming devices). Stub `navigator.requestMIDIAccess` in the
  Playwright init script. `unresolved`: no-gesture behaviour — design on the click path anyway.

## Q6 — Deploy scaffold and versions (answered)

- Measured versions on Node v24.23.0 / npm 11.21.3: Vite **8.4.4**, @vitejs/plugin-react **6.3.1**,
  React **19.3.1**, ESLint **10.17.0** (flat config), typescript-eslint **8.76.0**, Prettier
  **3.10.3**, Vitest **5.1.2**, Playwright **1.66.1**, Netlify CLI **27.31.0**, create-vite **9.4.1**.
- **Pin `typescript ~6.0.3`**: npm latest is 7.1.2, typescript-eslint peer is `>=4.8.4 <6.1.0`.
- Gate vocabulary same as Quizzy: `typecheck`, `lint`, `test:ci`, `check` = typecheck && lint &&
  test:ci, `format`, `e2e`. Playwright config: `reuseExistingServer: false`, `failOnFlakyTests` on
  CI, `globalTimeout: 20min`, `workers: 1` on CI, single chromium project, webServer `npm run dev`
  on port 5173.
- CI: three jobs (`gate`, `browser-specs`, `i18n` if any), `runs-on: ubuntu-24.04` pinned, Node 22/24,
  `npm ci`, report upload on failure. Pre-commit hook refuses untracked new source files and runs
  `npm run check` (`.githooks/pre-commit`).
- netlify.toml for a Vite SPA: `command = "npm run build"`, `publish = "dist"`, `NODE_VERSION = "24"`,
  SPA 200 rewrite `/*` → `/index.html`, immutable cache for `/assets/*`, no-cache `index.html`,
  `X-Frame-Options: DENY` + `X-Content-Type-Options: nosniff` + `Referrer-Policy` from
  `Quizzy/netlify.toml:25-29`. (`unresolved`: exact Netlify docs syntax not fetched — confirm on
  first deploy.)
- Local tooling: `gh` 2.46.0 authenticated as `maverock24` with `repo` + `workflow` scope; Netlify
  token stored in `~/.config/netlify/config.json`; no global `netlify` binary → `npx --yes
  netlify-cli` (`status`, `sites:create`, `deploy --prod --dir=dist`). Playwright chromium already in
  `~/.cache/ms-playwright` (1208, 1260). No audio output on this host.
- `unresolved`: `sites:create` flag spelling in 27.31.0; which Playwright release owns chromium-1260.

## Safe facts vs proprietary data

Reusable: the DX7 voice model and its ranges (public Yamaha spec); the 32-algorithm routing table
from msfa/Dexed `fm_core.cc`; the effect, arp, sequencer and MIDI facts from the vendor MIDI guide
and reverse-engineering docs; panel layout facts (240×240 LCD, 27 keys, 14 buttons, 7 encoders,
their labels); 12 voices; 44118 Hz.

Not reusable: M-VAVE firmware or code, disassembly addresses as a spec, the factory preset bank
(third-party voice data), the 59-byte per-slot flash block layout.

## Machine facts

Node v24.23.0, npm 11.21.3, gh 2.46.0 (maverock24), netlify-cli via npx with stored token, 26 GB
free disk, Playwright chromium 1208 + 1260 cached, no audio device, curl/wget blocked, npm registry
reachable.
