# fm1-web agent guide

FM-1 web synth: a DX7-style 6-operator FM engine in one AudioWorklet, React 19 UI,
Vite 8, TypeScript 6, Vitest 5, Playwright 1.66.

## Gate

`npm run check` is the single gate: `typecheck && lint && test:ci`, stopping at the
first failure. Measured on this machine 2026-12-20: the full gate took ~15 s
and test:ci ran 28 files / 364 tests in 4.9 s at S23. Timings grow with the
suite.

Enable the repo hooks once per clone: `git config core.hooksPath .githooks`. The
pre-commit hook refuses untracked `src/**/*.{ts,tsx}`, `e2e/**/*.ts` and
`scripts/**/*.mjs`, and runs `npm run check` when a commit stages source. Bypass
with `SKIP_GATE=1` or `git commit --no-verify` only when you mean it.

## Common commands

```bash
timeout 240 npm run check                 # typecheck + lint + vitest run
timeout 120 node scripts/check-presets.mjs
timeout 60  node scripts/check-samples.mjs
timeout 240 npm run build                 # tsc --noEmit + vite build
timeout 300 node scripts/build-samples.mjs --kit beat   # or acoustic, world
timeout 420 npx playwright test e2e/kit.spec.ts --project=chromium --workers=1
```

The six Playwright specs under `e2e/` are `engine` (worklet renders offline),
`device` (27 keys, 14 buttons, 7 encoders, LCD pages), `midi` (fake MIDI input),
`kit` (FM pad and sample kit render offline), `mic` (fake getUserMedia capture,
IndexedDB reload) and `tablet` (touch targets, viewports, no overflow). Run one
spec at a time with `--project=chromium --workers=1`.

## Clean-room rule

No M-VAVE firmware, ROM dumps or factory preset data. No code copied from
`fm1-emu`, `sloop-fm1` or `Felucca`. The 32-algorithm table is the published
msfa/Dexed table, transcribed as data and cited.

## Module rules

- Pure engine modules are `src/engine/*`: no Web Audio, no DOM, no wall clock,
  no `Math.random`. Enforced by the static scan in `dsp.test.ts`, whose
  `PURE_MODULES` list includes `sample.ts` and `drums.ts` (plus the earlier
  engine modules). The same test requires explicit `.ts`/`.tsx` on relative
  imports.
- Browser-side audio modules live in `src/audio/`: `engine.ts` (worklet client),
  `sampleBank.ts` (fetch, decode and upload the 16 WAVs of a sampled kit) and
  `mic.ts` (microphone capture: 2 s take, silence trim, 0.9 peak normalise).
- `src/state/samples.ts` is the PCM take store: IndexedDB first, in-memory
  fallback when IndexedDB is unavailable. `src/state/persistence.ts` persists
  kit state and recording metadata (never the PCM).
- The repo sets `erasableSyntaxOnly` and `verbatimModuleSyntax`: no enums, namespaces
  or parameter properties.
- Relative imports carry an explicit `.ts`/`.tsx` extension so Node 24 can import
  engine modules directly, including from `scripts/*.mjs`.

## Sampled kits and recorded takes

- Generated assets: every file under `public/samples/` is produced only by
  `node scripts/build-samples.mjs` and validated by `node scripts/check-samples.mjs`
  (16 WAVs per kit, mono 44.1 kHz 16-bit PCM, duration 0.03-1.2 s, peak >= 0.1,
  total <= 4 MiB).
- Provenance: every file under `public/samples/` is listed in `SAMPLES.md` (URL,
  licence) and any MIT content in `THIRD-PARTY-NOTICES.md`. Shipped sample data
  is CC0 (FreePats kits), MIT package code, plus 13 CC-BY 3.0
  Freesound-derived `@teropa/drumkit` samples in the `acoustic` kit with
  attribution recorded in `THIRD-PARTY-NOTICES.md`. Other Freesound sources,
  Dirt-Samples 808/909 and "personal use" packs remain excluded. CC0 sources
  need no attribution but are recorded so the claim stays auditable.
- Three sampled kits ship: `beat`, `acoustic`, `world`. The kit surface has six
  drum kits total (three FM kits plus the three sampled kits), a KIT LCD page
  with bank select and a 4x4 pad grid, and recorded takes assigned to pads with
  a MIC marker.

## Audio tests: numbers, never audibility

This host has no audio output (see `docs/environment.md`). Tests assert peak, RMS,
exact sample positions and FFT bins, never "I hear it". Playwright drives
`OfflineAudioContext` in Chromium.

## Microphone

Mic capture is progressive enhancement: browsers without `getUserMedia` show an
honest unsupported message and no dead Record button; a denied permission shows
the error message. No spec claims Safari behaviour. Captured takes live in
IndexedDB (memory fallback otherwise) and survive reload.

## Browser tests

`playwright.config.ts` uses `reuseExistingServer: false` on port 5173: stop your own
dev server first, and check the port with `ss -ltnp | grep 5173`.

Tablet layout is CSS only, scoped from `min-width: 700px` (44 px touch targets,
larger keys) and `min-width: 1000px` in landscape (LCD left, controls right);
the LCD stays 240x240.

## Docs

- `docs/environment.md`: the facts of this machine (no audio device, blocked
  downloads, sample tooling probe, Node, `gh`, Netlify CLI, cached Chromium, how
  to read the deployed site).
- `docs/deploy.md`: Netlify deploy, headers and re-deploy checks.
- `.scratch/fm1-web/` and `.scratch/fm1-web-v2/`: effort plans and research, not
  shipped code.
