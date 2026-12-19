# fm1-web agent guide

FM-1 web synth: a DX7-style 6-operator FM engine in one AudioWorklet, React 19 UI,
Vite 8, TypeScript 6, Vitest 5, Playwright 1.66.

## Gate

`npm run check` is the single gate: `typecheck && lint && test:ci`, stopping at the
first failure. Measured on this machine 2026-12-20: typecheck 2.5 s, lint 1.3 s,
test:ci 0.8 s (1 file, 3 tests) at S2. Timings grow with the suite.

Enable the repo hooks once per clone: `git config core.hooksPath .githooks`. The
pre-commit hook refuses untracked `src/**/*.{ts,tsx}`, `e2e/**/*.ts` and
`scripts/**/*.mjs`, and runs `npm run check` when a commit stages source. Bypass
with `SKIP_GATE=1` or `git commit --no-verify` only when you mean it.

## Clean-room rule

No M-VAVE firmware, ROM dumps or factory preset data. No code copied from
`fm1-emu`, `sloop-fm1` or `Felucca`. The 32-algorithm table is the published
msfa/Dexed table, transcribed as data and cited.

## Module rules

- `src/engine/*` is pure TypeScript: no Web Audio, no DOM, no `Math.random`. Enforced
  by a static scan in `dsp.test.ts`.
- The repo sets `erasableSyntaxOnly` and `verbatimModuleSyntax`: no enums, namespaces
  or parameter properties.
- Relative imports carry an explicit `.ts`/`.tsx` extension so Node 24 can import
  engine modules directly, including from `scripts/*.mjs`.

## Audio tests: numbers, never audibility

This host has no audio output (see `docs/environment.md`). Tests assert peak, RMS,
exact sample positions and FFT bins, never "I hear it". Playwright drives
`OfflineAudioContext` in Chromium.

## Browser tests

`playwright.config.ts` uses `reuseExistingServer: false` on port 5173: stop your own
dev server first, and check the port with `ss -ltnp | grep 5173`.

## Docs

- `docs/environment.md`: the facts of this machine (no audio device, blocked
  downloads, Node, `gh`, Netlify CLI, cached Chromium, how to read the deployed site).
- `.scratch/fm1-web/`: effort plan and research, not shipped code.
