import { describe, expect, it } from 'vitest';
import { defaultPatch } from './patch.ts';
import type { Patch } from './types.ts';
import { Voice, renderVoice } from './voice.ts';

const SR = 48000;
const FRAMES = 4096;

/** Goertzel magnitude at an integer DFT bin, normalised so a unit sine reads 1. */
function goertzelBin(samples: Float32Array, bin: number): number {
  const n = samples.length;
  const w = (2 * Math.PI * bin) / n;
  const cos = Math.cos(w);
  const sin = Math.sin(w);
  const coeff = 2 * cos;
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < n; i++) {
    const s0 = samples[i] + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  const real = s1 - s2 * cos;
  const imag = s2 * sin;
  return (2 * Math.sqrt(real * real + imag * imag)) / n;
}

/** Local DFT peaks above a magnitude threshold, as integer bin positions. */
function peakBins(samples: Float32Array, threshold: number): number[] {
  const half = samples.length / 2;
  const mags = new Float64Array(half);
  for (let bin = 1; bin < half; bin++) {
    mags[bin] = goertzelBin(samples, bin);
  }
  const peaks: number[] = [];
  for (let bin = 1; bin < half - 1; bin++) {
    if (
      mags[bin] > threshold &&
      mags[bin] >= mags[bin - 1] &&
      mags[bin] > mags[bin + 1]
    ) {
      peaks.push(bin);
    }
  }
  return peaks;
}

function binOf(hz: number): number {
  return Math.round((hz * FRAMES) / SR);
}

function fastOperatorPatch(base: Patch['operators'][number], ratio: number) {
  return {
    ...base,
    r1: 99,
    r2: 99,
    r3: 99,
    r4: 99,
    l1: 99,
    l2: 99,
    l3: 99,
    l4: 0,
    krs: 0,
    velSens: 0,
    keyScaling: 0,
    mode: 'ratio' as const,
    coarse: ratio,
    fine: 0,
    detune: 0,
    outputLevel: 99,
  };
}

function sixCarrierPatch(ratios: number[]): Patch {
  const p = defaultPatch();
  p.algorithm = 31;
  p.feedback = 0;
  p.transpose = 0;
  p.opEnableMask = 63;
  const ops = p.operators.map((op, k) =>
    fastOperatorPatch(op, ratios[k] ?? 1),
  );
  p.operators = [ops[0], ops[1], ops[2], ops[3], ops[4], ops[5]];
  return p;
}

describe('Voice routing and carrier peaks', () => {
  it('algorithm 31 (six carriers) gives six distinct DFT peaks', () => {
    const ratios = [1, 2, 3, 4, 5, 6];
    const patch = sixCarrierPatch(ratios);
    const out = renderVoice(patch, 69, 127, SR, FRAMES);
    const expected = ratios.map((r) => binOf(440 * r));
    const peaks = peakBins(out, 0.2);
    expect(peaks).toEqual(expected);
    expect(new Set(peaks).size).toBe(6);
  });

  it('algorithm 0 (two carriers) gives two peaks and no third', () => {
    const p = defaultPatch();
    p.algorithm = 0;
    p.feedback = 0;
    p.transpose = 0;
    p.opEnableMask = (1 << 3) | (1 << 5);
    p.operators[3] = fastOperatorPatch(p.operators[3], 1);
    p.operators[5] = fastOperatorPatch(p.operators[5], 2);
    const out = renderVoice(p, 69, 127, SR, FRAMES);
    const peaks = peakBins(out, 0.2);
    expect(peaks).toEqual([binOf(440), binOf(880)]);
    expect(peaks).toHaveLength(2);
  });
});

describe('Voice note-off release', () => {
  it('decays to exact +0 after release', () => {
    const voice = new Voice(defaultPatch(), 69, 100, SR);
    const held = voice.render(256);
    let peak = 0;
    for (let i = 0; i < held.length; i++) {
      peak = Math.max(peak, Math.abs(held[i]));
    }
    expect(peak).toBeGreaterThan(0.5);
    expect(voice.active).toBe(true);

    voice.noteOff();
    const tail = voice.render(2048);
    let lastNonZero = -1;
    for (let i = 0; i < tail.length; i++) {
      if (tail[i] !== 0) lastNonZero = i;
    }
    expect(lastNonZero).toBeGreaterThanOrEqual(0);
    expect(lastNonZero).toBeLessThan(200);
    for (let i = lastNonZero + 1; i < tail.length; i++) {
      expect(
        Object.is(tail[i], 0),
        `tail[${i}] must be exact +0, got ${tail[i]}`,
      ).toBe(true);
    }
    expect(voice.active).toBe(false);
  });
});

describe('Voice performance', () => {
  it('renders an envelope-optional fast patch in under a second', () => {
    const patch = sixCarrierPatch([1, 2, 3, 4, 5, 6]);
    const started = Date.now();
    const out = renderVoice(patch, 69, 127, SR, 8192);
    const elapsed = Date.now() - started;
    expect(out.length).toBe(8192);
    expect(out.some((s) => s !== 0)).toBe(true);
    expect(elapsed).toBeLessThan(1000);
  });
});
