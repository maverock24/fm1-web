import { describe, expect, it } from 'vitest';
import {
  Operator,
  feedbackGain,
  fixedFrequencyHz,
  midiNoteToHz,
  outputAmplitude,
} from './operator.ts';
import { defaultPatch } from './patch.ts';
import type { OperatorPatch } from './types.ts';

const SR = 48000;

function opPatch(over: Partial<OperatorPatch> = {}): OperatorPatch {
  return { ...defaultPatch().operators[5], ...over };
}

/** Goertzel magnitude at an arbitrary frequency, normalised so a unit sine reads 1. */
function toneMagnitude(
  samples: Float32Array,
  hz: number,
  sampleRate: number,
): number {
  const n = samples.length;
  const w = (2 * Math.PI * hz) / sampleRate;
  const cos = Math.cos(w);
  const coeff = 2 * cos;
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < n; i++) {
    const s0 = samples[i] + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  const real = s1 - s2 * cos;
  const imag = s2 * Math.sin(w);
  return (2 * Math.sqrt(real * real + imag * imag)) / n;
}

/** Frequency with the largest Goertzel magnitude over integer Hz bins. */
function peakHz(
  samples: Float32Array,
  sampleRate: number,
  lo: number,
  hi: number,
): number {
  let best = lo;
  let bestMag = -1;
  for (let hz = lo; hz <= hi; hz++) {
    const m = toneMagnitude(samples, hz, sampleRate);
    if (m > bestMag) {
      bestMag = m;
      best = hz;
    }
  }
  return best;
}

function render(op: Operator, frames: number): Float32Array {
  const out = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    out[i] = op.nextSample();
  }
  return out;
}

describe('Operator frequency and amplitude helpers', () => {
  it('maps MIDI notes to Hz with A4 = 440', () => {
    expect(midiNoteToHz(69)).toBeCloseTo(440, 9);
    expect(midiNoteToHz(81)).toBeCloseTo(880, 9);
  });

  it('gives absolute fixed-mode frequencies from coarse % 4 and fine', () => {
    expect(fixedFrequencyHz(0, 0)).toBeCloseTo(1, 9);
    expect(fixedFrequencyHz(2, 0)).toBeCloseTo(100, 9);
    expect(fixedFrequencyHz(6, 0)).toBeCloseTo(100, 9);
    expect(fixedFrequencyHz(1, 50)).toBeCloseTo(Math.pow(10, 1.5), 9);
  });

  it('gives silence at level 0 and 1.0 at level 99, monotonic between', () => {
    expect(outputAmplitude(0)).toBe(0);
    expect(outputAmplitude(99)).toBeCloseTo(1, 12);
    expect(outputAmplitude(50)).toBeGreaterThan(outputAmplitude(25));
    expect(outputAmplitude(50)).toBeLessThan(outputAmplitude(99));
  });

  it('scales feedback 0..7 as documented', () => {
    expect(feedbackGain(0)).toBe(0);
    expect(feedbackGain(1)).toBeCloseTo(1 / 32, 12);
    expect(feedbackGain(7)).toBeCloseTo(2, 12);
  });
});

describe('Operator', () => {
  it('ratio 1.0 on A4 at 48 kHz peaks within 2 bins of 440 Hz', () => {
    const op = new Operator(
      opPatch({ mode: 'ratio', coarse: 1, fine: 0, detune: 0, outputLevel: 99 }),
      SR,
      0,
    );
    op.setNote(69);
    expect(op.frequencyHz).toBeCloseTo(440, 9);
    const out = render(op, 48000);
    const peak = peakHz(out, SR, 200, 900);
    expect(Math.abs(peak - 440)).toBeLessThanOrEqual(2);
    expect(toneMagnitude(out, 440, SR)).toBeCloseTo(1, 1);
  });

  it('fixed mode produces the documented absolute Hz', () => {
    const op = new Operator(
      opPatch({ mode: 'fixed', coarse: 2, fine: 0, detune: 0, outputLevel: 99 }),
      SR,
      0,
    );
    op.setNote(69);
    expect(op.frequencyHz).toBeCloseTo(100, 9);
    const out = render(op, 48000);
    const peak = peakHz(out, SR, 40, 400);
    expect(Math.abs(peak - 100)).toBeLessThanOrEqual(2);
  });

  it('ratio mode respects coarse (0 acts as 0.5), fine and detune', () => {
    const op = new Operator(
      opPatch({ mode: 'ratio', coarse: 0, fine: 0, detune: 0 }),
      SR,
      0,
    );
    op.setNote(69);
    expect(op.frequencyHz).toBeCloseTo(220, 9);
    op.setConfig(opPatch({ mode: 'ratio', coarse: 2, fine: 50, detune: 0 }));
    expect(op.frequencyHz).toBeCloseTo(1100, 9);
    op.setConfig(opPatch({ mode: 'ratio', coarse: 1, fine: 0, detune: 7 }));
    expect(op.frequencyHz).toBeGreaterThan(440);
    expect(op.frequencyHz).toBeCloseTo(440 * Math.pow(2, 10.5 / 1200), 9);
    op.setBaseHz(100);
    op.setConfig(opPatch({ mode: 'ratio', coarse: 1, fine: 0, detune: 0 }));
    expect(op.frequencyHz).toBeCloseTo(100, 9);
  });

  it('feedback 0 gives a pure sine with no energy above the fundamental', () => {
    const op = new Operator(
      opPatch({ mode: 'ratio', coarse: 1, fine: 0, detune: 0, outputLevel: 99 }),
      SR,
      0,
    );
    op.setNote(69);
    const out = render(op, 48000);
    const fundamental = toneMagnitude(out, 440, SR);
    expect(fundamental).toBeGreaterThan(0.9);
    for (let h = 2; h <= 10; h++) {
      const harmonic = toneMagnitude(out, 440 * h, SR);
      expect(harmonic).toBeLessThan(fundamental * 0.001);
    }
    for (const hz of [300, 550, 700, 1100, 2000]) {
      expect(toneMagnitude(out, hz, SR)).toBeLessThan(fundamental * 0.001);
    }
  });

  it('feedback 7 adds harmonic energy above the fundamental', () => {
    const make = (feedback: number): Operator => {
      const op = new Operator(
        opPatch({ mode: 'ratio', coarse: 1, fine: 0, detune: 0, outputLevel: 99 }),
        SR,
        feedback,
      );
      op.setNote(69);
      return op;
    };
    const pure = render(make(0), 48000);
    const dirty = render(make(7), 48000);
    const harmonicEnergy = (samples: Float32Array): number => {
      let sum = 0;
      for (let h = 2; h <= 10; h++) {
        sum += toneMagnitude(samples, 440 * h, SR);
      }
      return sum;
    };
    const pureHarmonics = harmonicEnergy(pure);
    const dirtyHarmonics = harmonicEnergy(dirty);
    expect(dirtyHarmonics).toBeGreaterThan(0.05);
    expect(dirtyHarmonics).toBeGreaterThan(pureHarmonics * 100);
  });

  it('output level 0 gives exact silence', () => {
    const op = new Operator(
      opPatch({ mode: 'ratio', coarse: 1, fine: 0, detune: 0, outputLevel: 0 }),
      SR,
      0,
    );
    op.setNote(69);
    expect(op.frequencyHz).toBeCloseTo(440, 9);
    const out = render(op, 1000);
    for (let i = 0; i < out.length; i++) {
      expect(out[i]).toBe(0);
    }
  });

  it('applies external phase modulation and resets phase and feedback history', () => {
    const op = new Operator(
      opPatch({ mode: 'ratio', coarse: 1, fine: 0, detune: 0, outputLevel: 99 }),
      SR,
      0,
    );
    op.setNote(69);
    expect(op.nextSample()).toBe(0);
    // A quarter-turn offset of pi/2 on a zero-phase sine yields full amplitude.
    const modded = new Operator(
      opPatch({ mode: 'ratio', coarse: 1, fine: 0, detune: 0, outputLevel: 99 }),
      SR,
      0,
    );
    modded.setNote(69);
    expect(modded.nextSample(Math.PI / 2)).toBeCloseTo(1, 9);
    op.nextSample();
    op.reset();
    expect(op.nextSample()).toBe(0);
  });
});
