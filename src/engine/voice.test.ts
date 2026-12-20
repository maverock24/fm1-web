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

/** Integer bin with the largest Goertzel magnitude over the given samples. */
function dominantBin(samples: Float32Array): number {
  const half = Math.floor(samples.length / 2);
  let bestBin = 1;
  let bestMagnitude = -1;
  for (let bin = 1; bin < half; bin++) {
    const magnitude = goertzelBin(samples, bin);
    if (magnitude > bestMagnitude) {
      bestMagnitude = magnitude;
      bestBin = bin;
    }
  }
  return bestBin;
}

function rms(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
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

describe('Voice LFO and pitch envelope', () => {
  it('moves the spectral peak with LFO pitch modulation (PMD)', () => {
    const basePatch = defaultPatch();
    const basePeak = dominantBin(renderVoice(basePatch, 69, 127, SR, FRAMES));
    expect(basePeak).toBe(binOf(440));

    const modPatch = defaultPatch();
    modPatch.lfo = {
      ...modPatch.lfo,
      speed: 0,
      delay: 0,
      pmd: 99,
      amd: 0,
      waveform: 3,
      sync: true,
      keySync: true,
    };
    const modPeak = dominantBin(renderVoice(modPatch, 69, 127, SR, FRAMES));
    const expected = binOf(440 * Math.pow(2, 2 / 12));
    expect(Math.abs(modPeak - expected)).toBeLessThanOrEqual(1);
    expect(modPeak).toBeGreaterThan(basePeak + 2);
  });

  it('applies LFO amplitude modulation (AMD) to the output level', () => {
    const base = renderVoice(defaultPatch(), 69, 127, SR, FRAMES);
    const modPatch = defaultPatch();
    modPatch.lfo = {
      ...modPatch.lfo,
      speed: 0,
      delay: 0,
      pmd: 0,
      amd: 99,
      waveform: 3,
      sync: true,
      keySync: true,
    };
    const mod = renderVoice(modPatch, 69, 127, SR, FRAMES);
    const ratio = rms(mod) / rms(base);
    expect(ratio).toBeGreaterThan(0.4);
    expect(ratio).toBeLessThan(0.6);
  });

  it('bends pitch with the pitch envelope and returns to neutral on release', () => {
    const patch = defaultPatch();
    patch.operators[5].r4 = 0;
    patch.pitchEnv = {
      r1: 99,
      r2: 99,
      r3: 99,
      r4: 99,
      l1: 99,
      l2: 99,
      l3: 99,
      l4: 50,
    };
    const voice = new Voice(patch, 69, 127, SR);
    const held = voice.render(FRAMES);
    const heldWindow = held.subarray(256, 2304);
    const bentBin = dominantBin(heldWindow);
    const bentSemitones = ((99 - 50) / 50) * 12;
    const expectedBent = Math.round(
      ((440 * Math.pow(2, bentSemitones / 12)) * heldWindow.length) / SR,
    );
    expect(Math.abs(bentBin - expectedBent)).toBeLessThanOrEqual(1);

    voice.noteOff();
    const tail = voice.render(FRAMES);
    const returnedWindow = tail.subarray(2048);
    const returnedBin = dominantBin(returnedWindow);
    const expectedBase = Math.round((440 * returnedWindow.length) / SR);
    expect(Math.abs(returnedBin - expectedBase)).toBeLessThanOrEqual(1);
    expect(returnedBin).toBeLessThan(bentBin - 10);
  });
});

function levelTestPatch(keyScaling: number): Patch {
  const p = defaultPatch();
  p.feedback = 0;
  p.algorithm = 0;
  p.opEnableMask = 1 << 5;
  p.operators[5] = { ...fastOperatorPatch(p.operators[5], 1), keyScaling };
  return p;
}

function lfoSyncPatch(sync: boolean): Patch {
  const p = defaultPatch();
  p.feedback = 0;
  p.algorithm = 0;
  p.opEnableMask = 1 << 5;
  p.operators[5] = {
    ...fastOperatorPatch(p.operators[5], 1),
    // Fixed 100 Hz carrier: period 480 samples at 48 kHz, so a 480-frame
    // offset leaves the oscillator phase identical.
    mode: 'fixed',
    coarse: 2,
    fine: 0,
  };
  p.lfo = {
    speed: 99,
    delay: 0,
    pmd: 0,
    amd: 99,
    waveform: 3,
    sync,
    keySync: true,
  };
  return p;
}

describe('Voice keyboard level scaling', () => {
  it('keyscaling 99 cuts notes far from C3 by 40 dB and leaves C3 alone', () => {
    const plain = levelTestPatch(0);
    const scaled = levelTestPatch(99);

    const atC3 =
      rms(renderVoice(scaled, 48, 127, SR, FRAMES)) /
      rms(renderVoice(plain, 48, 127, SR, FRAMES));
    expect(atC3).toBeGreaterThan(0.999);
    expect(atC3).toBeLessThan(1.001);

    // Two octaves above C3 (MIDI 72): keyScaling 99 is -40 dB = 0.01 amplitude.
    const far =
      rms(renderVoice(scaled, 72, 127, SR, FRAMES)) /
      rms(renderVoice(plain, 72, 127, SR, FRAMES));
    expect(far).toBeGreaterThan(0.008);
    expect(far).toBeLessThan(0.012);
  });
});

describe('Voice LFO sync', () => {
  it('shares one LFO phase across notes started at different frames when sync is true', () => {
    const patch = lfoSyncPatch(true);
    const a = new Voice(patch, 69, 127, SR);
    const b = new Voice(patch, 69, 127, SR);
    const frames = 1500;
    const offset = 480;
    const outA = a.render(frames, 0);
    const outB = b.render(frames, offset);
    // Same absolute frame = same oscillator phase and shared LFO phase, so the
    // two voices produce identical samples over the overlap.
    for (let i = 200; i < frames - offset; i++) {
      expect(Math.abs(outA[offset + i] - outB[i])).toBeLessThan(1e-6);
    }
  });

  it('gives each voice its own LFO phase from note-on when sync is false', () => {
    const patch = lfoSyncPatch(false);
    const a = new Voice(patch, 69, 127, SR);
    const b = new Voice(patch, 69, 127, SR);
    const frames = 1500;
    const offset = 480; // half of the 960-frame 50 Hz LFO period
    const outA = a.render(frames, 0);
    const outB = b.render(frames, offset);
    // At the same absolute frames the first voice has LFO -1 (amp 1.5) while
    // the second, started 480 frames later, has LFO +1 (amp 0.5): ratio 3.
    for (let i = 200; i < 480; i++) {
      expect(Math.abs(outA[offset + i] - 3 * outB[i])).toBeLessThan(1e-6);
    }
  });
});

describe('Voice fast patch render', () => {
  it('renders an envelope-optional fast patch correctly', () => {
    const patch = sixCarrierPatch([1, 2, 3, 4, 5, 6]);
    const out = renderVoice(patch, 69, 127, SR, 8192);
    expect(out.length).toBe(8192);
    expect(out.some((s) => s !== 0)).toBe(true);
  });
});
