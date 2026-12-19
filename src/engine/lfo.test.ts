import { describe, expect, it } from 'vitest';
import { Lfo, lfoDelaySamples, lfoFrequency } from './lfo.ts';
import type { LfoPatch } from './types.ts';

const SR = 48000;

function config(over: Partial<LfoPatch> = {}): LfoPatch {
  return {
    speed: 99,
    delay: 0,
    pmd: 0,
    amd: 0,
    waveform: 4,
    sync: false,
    keySync: true,
    ...over,
  };
}

function render(lfo: Lfo, frames: number): Float32Array {
  const out = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    out[i] = lfo.nextSample();
  }
  return out;
}

describe('Lfo', () => {
  it('maps speed 0..99 geometrically from 0.1 Hz to 50 Hz', () => {
    expect(lfoFrequency(0)).toBeCloseTo(0.1, 12);
    expect(lfoFrequency(99)).toBeCloseTo(50, 12);
    expect(lfoFrequency(50)).toBeGreaterThan(lfoFrequency(49));
  });

  it('holds zero during the sample-counted delay, then oscillates', () => {
    expect(lfoDelaySamples(1, SR)).toBe(2424);
    expect(lfoDelaySamples(0, SR)).toBe(0);
    const lfo = new Lfo(config({ delay: 1, waveform: 3 }), SR);
    lfo.noteOn();
    const out = render(lfo, 3000);
    for (let i = 0; i < 2424; i++) {
      expect(out[i]).toBe(0);
    }
    // Square starts at +1 on the first sample after the delay expires.
    expect(out[2424]).toBe(1);
    expect(out[2425]).toBe(1);
  });

  it('oscillates at the frequency implied by speed', () => {
    const expected = lfoFrequency(90) * 2; // two seconds of signal
    const lfo = new Lfo(config({ speed: 90, waveform: 4 }), SR);
    lfo.noteOn();
    const out = render(lfo, 96000);
    let rising = 0;
    for (let i = 1; i < out.length; i++) {
      if (out[i - 1] < 0 && out[i] >= 0) rising += 1;
    }
    expect(Math.abs(rising - expected)).toBeLessThanOrEqual(1);
  });

  it('has a 960-sample period (50 Hz) at speed 99 and 48 kHz', () => {
    const lfo = new Lfo(config({ speed: 99, waveform: 4 }), SR);
    lfo.noteOn();
    const out = render(lfo, 9600);
    let first = -1;
    let second = -1;
    for (let i = 1; i < out.length; i++) {
      if (out[i - 1] < 0 && out[i] >= 0) {
        if (first < 0) first = i;
        else {
          second = i;
          break;
        }
      }
    }
    expect(first).toBeGreaterThan(0);
    expect(Math.abs(second - first - 960)).toBeLessThanOrEqual(1);
  });

  it('matches closed forms for the continuous waveforms', () => {
    // Speed 99 at 48 kHz: 960 samples per cycle, so index n has phase n/960.
    const probes: Record<number, [number, number, number, number]> = {
      // waveform: [expected at 0, at 0.25, at 0.5, at 0.75]
      0: [-1, 0, 1, 0], // triangle
      1: [1, 0.5, 0, -0.5], // saw down
      2: [-1, -0.5, 0, 0.5], // saw up
      4: [0, 1, 0, -1], // sine
    };
    const indices = [0, 240, 480, 720];
    for (const key of Object.keys(probes)) {
      const waveform = Number(key);
      const lfo = new Lfo(config({ waveform }), SR);
      lfo.noteOn();
      const out = render(lfo, 960);
      const expected = probes[waveform];
      for (let i = 0; i < indices.length; i++) {
        expect(out[indices[i]]).toBeCloseTo(expected[i], 6);
      }
    }
  });

  it('matches the square closed form away from the half-cycle edge', () => {
    const lfo = new Lfo(config({ waveform: 3 }), SR);
    lfo.noteOn();
    const out = render(lfo, 960);
    expect(out[0]).toBe(1);
    expect(out[240]).toBe(1);
    expect(out[479]).toBe(1);
    expect(out[481]).toBe(-1);
    expect(out[720]).toBe(-1);
  });

  it('makes sample-and-hold deterministic across two runs', () => {
    const a = new Lfo(config({ waveform: 5 }), SR);
    const b = new Lfo(config({ waveform: 5 }), SR);
    a.noteOn();
    b.noteOn();
    const outA = render(a, 5000);
    const outB = render(b, 5000);
    expect(outA).toEqual(outB);
    // Constant within a step, changes at the step boundary, in range.
    expect(outA[0]).toBe(outA[959]);
    expect(outA[960]).not.toBe(outA[0]);
    const distinct = new Set(outA);
    expect(distinct.size).toBeGreaterThan(2);
    for (let i = 0; i < outA.length; i++) {
      expect(outA[i]).toBeGreaterThanOrEqual(-1);
      expect(outA[i]).toBeLessThanOrEqual(1);
    }
  });

  it('resets phase on noteOn only when keySync is set', () => {
    const synced = new Lfo(config({ waveform: 4, keySync: true }), SR);
    synced.noteOn();
    render(synced, 300);
    expect(synced.value).toBeGreaterThan(0.5);
    synced.noteOn();
    expect(synced.nextSample()).toBe(0);

    const free = new Lfo(config({ waveform: 4, keySync: false }), SR);
    free.noteOn();
    render(free, 300);
    const expectedNext = free.nextSample();

    const free2 = new Lfo(config({ waveform: 4, keySync: false }), SR);
    free2.noteOn();
    render(free2, 300);
    expect(expectedNext).toBeGreaterThan(0.5);
    free2.noteOn();
    expect(free2.nextSample()).toBe(expectedNext);
  });

  it('scales pitch and amplitude modulation by PMD and AMD', () => {
    const lfo = new Lfo(config({ waveform: 3, pmd: 99, amd: 50 }), SR);
    lfo.noteOn();
    const v = lfo.nextSample();
    expect(v).toBe(1);
    expect(lfo.pitchModulation).toBeCloseTo(1, 12);
    expect(lfo.ampModulation).toBeCloseTo(50 / 99, 12);
  });
});
