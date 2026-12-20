// S11 browser proof: the worklet module loads in headless Chromium and
// renderOffline() renders a single-carrier A4 as a 440 Hz tone, and a short
// release ends in exact zeros. Numbers only; no audibility claim.

import { expect, test } from '@playwright/test';
import type { OperatorPatch, Patch } from '../src/engine/types.ts';

interface OfflineRenderShape {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
}

interface ScheduledEvent {
  type: 'noteOn' | 'noteOff';
  frame: number;
  note: number;
  velocity?: number;
}

interface RenderStats {
  workletPresent: boolean;
  addModuleResolved: boolean;
  carriers: number[];
  carrier: number;
  frames: number;
  sampleRate: number;
  peak: number;
  rms: number;
  peakBin: number;
  peakHz: number;
  binWidth: number;
  tailFrames: number;
  tailStart: number;
  tailNonZeroCount: number;
  tailMaxAbs: number;
}

test('worklet renders a single-carrier A4 and releases to exact zeros', async ({
  page,
}) => {
  await page.goto('/');

  const stats = await page.evaluate(async (): Promise<RenderStats> => {
    const engineUrl: string = '/src/audio/engine.ts';
    const patchUrl: string = '/src/engine/patch.ts';
    const algoUrl: string = '/src/engine/algorithms.ts';

    const engine = (await import(engineUrl)) as Record<string, unknown>;
    const patchMod = (await import(patchUrl)) as Record<string, unknown>;
    const algoMod = (await import(algoUrl)) as Record<string, unknown>;

    if (typeof engine.renderOffline !== 'function') {
      throw new Error('/src/audio/engine.ts has no renderOffline export');
    }
    if (typeof patchMod.defaultPatch !== 'function') {
      throw new Error('/src/engine/patch.ts has no defaultPatch export');
    }
    if (typeof algoMod.carriersOf !== 'function') {
      throw new Error('/src/engine/algorithms.ts has no carriersOf export');
    }

    const renderOffline = engine.renderOffline as (
      patch: Patch,
      events: readonly ScheduledEvent[],
      seconds: number,
      sampleRate: number,
    ) => Promise<OfflineRenderShape>;
    const defaultPatch = patchMod.defaultPatch as () => Patch;
    const carriersOf = algoMod.carriersOf as (algorithm: number) => number[];

    const probe = new OfflineAudioContext(1, 1, 48000);
    const workletPresent =
      typeof AudioWorklet !== 'undefined' &&
      typeof AudioWorkletNode === 'function' &&
      probe.audioWorklet !== undefined &&
      typeof probe.audioWorklet.addModule === 'function';

    const base = defaultPatch();
    const carriers = carriersOf(base.algorithm);
    if (carriers.length === 0) {
      throw new Error(`algorithm ${base.algorithm} reports no carriers`);
    }
    const carrier = carriers[0];
    const operators = base.operators.map((op, index): OperatorPatch => {
      if (index !== carrier) return { ...op };
      return {
        ...op,
        coarse: 1,
        fine: 0,
        detune: 0,
        outputLevel: 99,
        r1: 99,
        l1: 99,
        r2: 99,
        l2: 99,
        r3: 99,
        l3: 99,
        r4: 60,
        l4: 0,
      };
    });
    const patch: Patch = {
      ...base,
      feedback: 0,
      opEnableMask: 1 << carrier,
      operators: operators as Patch['operators'],
    };

    let addModuleResolved = false;
    const held = await renderOffline(
      patch,
      [{ type: 'noteOn', frame: 0, note: 69, velocity: 100 }],
      0.5,
      48000,
    );
    // renderOffline awaits ctx.audioWorklet.addModule before building the
    // node, so a resolved render proves addModule resolved for workletUrl.
    addModuleResolved = true;

    const left = held.left;
    const frames = left.length;
    let peak = 0;
    let sumSq = 0;
    for (let i = 0; i < frames; i++) {
      const v = left[i];
      const a = Math.abs(v);
      if (a > peak) peak = a;
      sumSq += v * v;
    }
    const rms = frames > 0 ? Math.sqrt(sumSq / frames) : 0;

    // Hann-windowed Goertzel scan over a 4096-sample window that starts after
    // the attack (0.25 s) and ends at 0.333 s.
    const start = 12000;
    const N = 4096;
    const windowed = new Float64Array(N);
    for (let n = 0; n < N; n++) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / N);
      windowed[n] = left[start + n] * w;
    }
    let peakBin = 1;
    let peakMag = -1;
    for (let k = 1; k < N / 2; k++) {
      const coeff = 2 * Math.cos((2 * Math.PI * k) / N);
      let s1 = 0;
      let s2 = 0;
      for (let n = 0; n < N; n++) {
        const s0 = windowed[n] + coeff * s1 - s2;
        s2 = s1;
        s1 = s0;
      }
      const mag = s1 * s1 + s2 * s2 - coeff * s1 * s2;
      if (mag > peakMag) {
        peakMag = mag;
        peakBin = k;
      }
    }
    const binWidth = 48000 / N;

    const releaseOperators = operators.map((op, index): OperatorPatch =>
      index === carrier ? { ...op, r4: 99, l4: 0 } : { ...op },
    );
    const releasePatch: Patch = {
      ...patch,
      operators: releaseOperators as Patch['operators'],
    };
    const released = await renderOffline(
      releasePatch,
      [
        { type: 'noteOn', frame: 0, note: 69, velocity: 100 },
        { type: 'noteOff', frame: 4800, note: 69 },
      ],
      0.5,
      48000,
    );
    const tail = released.left;
    const tailStart = tail.length - 1000;
    let tailNonZeroCount = 0;
    let tailMaxAbs = 0;
    for (let i = tailStart; i < tail.length; i++) {
      const v = tail[i];
      if (v !== 0) {
        tailNonZeroCount++;
        const a = Math.abs(v);
        if (a > tailMaxAbs) tailMaxAbs = a;
      }
    }

    return {
      workletPresent,
      addModuleResolved,
      carriers,
      carrier,
      frames,
      sampleRate: held.sampleRate,
      peak,
      rms,
      peakBin,
      peakHz: peakBin * binWidth,
      binWidth,
      tailFrames: tail.length,
      tailStart,
      tailNonZeroCount,
      tailMaxAbs,
    };
  });

  console.log(
    `S11 render: peak=${stats.peak.toFixed(4)} rms=${stats.rms.toFixed(4)} peakBin=${stats.peakBin} peakHz=${stats.peakHz.toFixed(2)} tailNonZero=${stats.tailNonZeroCount} tailMaxAbs=${stats.tailMaxAbs.toExponential(2)}`,
  );

  expect(
    stats.workletPresent,
    'AudioWorklet and audioWorklet.addModule exist',
  ).toBe(true);
  expect(
    stats.addModuleResolved,
    'renderOffline resolved, so addModule resolved',
  ).toBe(true);
  expect(stats.carriers).toContain(stats.carrier);
  expect(stats.frames).toBe(24000);
  expect(stats.sampleRate).toBe(48000);
  expect(stats.peak).toBeGreaterThan(0.05);
  expect(stats.rms).toBeGreaterThan(0.01);
  expect(
    Math.abs(stats.peakHz - 440),
    `peak at ${stats.peakHz.toFixed(2)} Hz (bin width ${stats.binWidth})`,
  ).toBeLessThanOrEqual(2 * stats.binWidth + 1e-9);

  expect(stats.tailFrames).toBe(24000);
  expect(
    stats.tailNonZeroCount,
    `last 1000 samples contain ${stats.tailNonZeroCount} non-zero values (max |x| ${stats.tailMaxAbs})`,
  ).toBe(0);
});
