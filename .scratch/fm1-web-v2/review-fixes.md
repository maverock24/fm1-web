# Review: audio unlock (8374f4d) and touch select (6db63a8)

Branch `main`, HEAD `6db63a8`, base `6abdaf0`. Diffstat: 12 files, +1071/-84.
Worktree clean; no product code edited by this review.

## Gate

- `timeout 240 npm run check` -> typecheck clean, eslint clean, vitest 28 files / 376 tests passed (4.84s).
- `timeout 180 npm run build` -> tsc clean, vite build OK, `dist/` built in 352ms.
- `timeout 480 npx playwright test e2e/engine.spec.ts e2e/device.spec.ts e2e/midi.spec.ts e2e/kit.spec.ts e2e/tablet.spec.ts e2e/mic.spec.ts e2e/audio-unlock.spec.ts e2e/touch-select.spec.ts --project=chromium --workers=1` -> 30 passed (24.0s).

## Specs

Audio:
- Context is created synchronously in `start()` before any await (`src/audio/engine.ts:217-243`), so `engine.resume()` from the activation handler (`src/App.tsx:321-343`) sees `ctx` even while `start()` is pending.
- `resume()` is called in the window capture handlers for `pointerdown`, `touchstart`, `pointerup`, `touchend`, `click`, `keydown`, and from `start()` itself; resume rejection is caught; `start()` does not await resume, so a suspended start still builds the node and flushes queued messages.
- Status derives from real `contextState` once startup finished (`src/App.tsx:553-563`); `statechange` updates it (`src/audio/engine.ts:226-232`). `visibilitychange` resumes when visible and running (`src/App.tsx:345-353`).
- `renderOffline` untouched.
- Queue cap 512 (`src/audio/engine.ts:22,196`): shift-oldest can drop a queued `noteOn` but keeping `noteOff` is harmless; dropping the oldest 512 messages means an unreleased noteOn cannot be left hanging by a later drop.
- No double-send found: while `engineReadyRef` is false, `handleNoteOn` returns before `playNote` (`src/App.tsx:370-374`); a released pending note sends one noteOn/noteOff pair and is removed from `heldRef`, so the post-start replay loop does not resend it; a held note is not sent until replay.

Touch:
- Preset row buttons pass the exact 0-based `presetSlot` to `selectPreset` (`src/ui/pages/PresetsPage.tsx:109`, `src/App.tsx:683`). Bank prev/next call `wrapBank`, which wraps 0..7 and preserves the in-bank slot (`src/ui/pages/PresetsPage.tsx:19-25`); tests cover boundaries.
- Kit rows dispatch `selectKit` with `candidate.id`, pads dispatch `selectPad` with `pad.index`, toggle dispatches `setKitOn` inverted (`src/App.tsx:689-696`); all match reducer semantics (`src/state/store.ts:747,999-1018`).
- No nested interactive elements: each `<li class="fm1-field">` contains one `<button type="button">` with the former data attributes moved onto the button (`src/ui/pages/PresetsPage.tsx:101-124`, `src/ui/pages/KitPage.tsx:96-154`). Existing selectors (`.fm1-lcd [data-slot-index]`, `.fm1-kit [data-pad]`) still match and e2e passed.
- 44 px minimums: bank nav, preset row, kit toggle, kit row, kit pad all `min-width`/`min-height` 44 px (`src/ui/device.css:268-393`). The pad grid keeps inline `overflowY: auto` and lives inside `.fm1-page`/`.fm1-lcd-scroll`; `tablet.spec.ts` confirms the 240x240 LCD and scroll bounds.
- Drag step: touch/pen 3 px, mouse/empty 6 px (`src/ui/Controls.tsx:718-725`); mouse drag and keyboard paths unchanged; `tablet.spec.ts` and `touch-select.spec.ts` passed.
- e2e selectors are count-asserted (`toHaveCount`) before use, so missing elements fail rather than skip.

Test quality:
- Expected constants (`32` rows, `16` pads, `6` kits, bank math, slot `35`) are spec values, not read back from the component.
- No arbitrary sleeps except intentional 600 ms holds; waits use `expect`/`poll` with timeouts.

## Findings

### Medium: queued early notes flush before patch/kit setup
- `src/audio/engine.ts:256-263` flushes the queue at node creation, before `start()` resolves; `src/App.tsx:288-303` sends `setPatch`/`setEffects`/`setArp`/`setSeq`/`setMaster`/`transport` and runs `syncKit()` only in `.then()`.
- A short first tap released while `start()` is pending posts `noteOn`/`noteOff` (or `samplePlay`) into the queue. Those reach the worklet port before `setPatch` and, for sampled pads, before `sampleLoad`, so the first tap plays `defaultPatch()` (`src/engine/worklet.ts:130-135`) or is silent for a sample kit. `e2e/audio-unlock.spec.ts:245-256` only checks that noteOn/noteOff arrived, not ordering or sample load.
- Fix: send the initial patch/kit inside `start()` before flushing, or flush from `ensureEngine` after `syncKit()`, or hold only setup-independent messages.

### Medium: unlock probe does not model a pending resume
- `ProbeAudioContext.resume()` (`e2e/audio-unlock.spec.ts:118-127`) returns `Promise.resolve()` immediately outside activation. Real Chrome can keep `resume()` pending until activation. Mutation m2 ("make start await resume") escaped: both unlock tests passed.
- Fix: when `resume()` is called outside activation, return a promise retained until the next activation event (or until an in-activation `resume()` is called), then resolve it.

### Low: visibilitychange resume has no test
- `src/App.tsx:345-353` is never exercised; `audio-unlock.spec.ts` simulates backgrounding by calling `probe.suspend()` then tapping, not by dispatching `visibilitychange`. Mutation m8 (remove the handler) escaped.

### Low: failed start leaks context and keeps stale queue
- `src/audio/engine.ts:266-270` resets refs and state but does not close `ctx` or remove its `statechange` listener, and `queued` is not cleared. A retry flushes stale messages from the failed attempt, and a late `statechange` can overwrite `'none'`.
- Fix: close the context (guarded), detach/ignore its listener, clear `queued` on failure.

## Mutation checks

| # | Mutation | File | Check | Exit | Verdict |
|---|----------|------|-------|------|---------|
| m1 | remove unlock `engine.resume()` call | src/App.tsx | playwright audio-unlock | 0 | caught |
| m2 | `start()` awaits `audioContext.resume()` | src/audio/engine.ts | playwright audio-unlock | 1 | ESCAPED |
| m3 | status ignores `contextState` | src/App.tsx | playwright audio-unlock | 0 | caught |
| m4 | drop queued-message flush loop | src/audio/engine.ts | playwright audio-unlock | 0 | caught |
| m5 | touch drag step 3 -> 6 | src/ui/Controls.tsx | vitest Controls.test.tsx | 0 | caught |
| m6 | break `wrapBank` wrap formula | src/ui/pages/PresetsPage.tsx | vitest pages.render.test.tsx | 0 | caught |
| m7 | remove `onSelectSlot` dispatch wiring | src/App.tsx | playwright touch-select | 0 | caught |
| m8 | remove visibilitychange resume handler | src/App.tsx | playwright audio-unlock | 1 | ESCAPED |

Escapes: 2 of 8 (m2, m8). Files restored by mutation-check; `git status` clean, no `.bak` files.

## What no test reaches

- Real Android Chrome audio activation policy: the probe is a JS model; actual `AudioContext` creation on non-activation `pointerdown` and Chrome's pending/rejected `resume()` promise cannot be reproduced in headless Chromium.
- Audible output: no test listens to the audio graph; the worklet port capture proves messages, not sound, and does not assert ordering against `setPatch`/`sampleLoad`.
- Real device touch: CDP `Input.dispatchTouchEvent` exercises pointer/touch event flow but not Android touch slop, hysteresis, palm rejection, or Chrome's actual gesture recognizer.
- `visibilitychange` resume (m8) and mid-start failure recovery/retry are untested.
