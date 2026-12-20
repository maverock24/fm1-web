import { describe, expect, it } from 'vitest';
import {
  EffectsChain,
  delayTimeSamples,
  filterCutoffHz,
  filterQ,
  renderEffects,
} from './effects.ts';
import type { EffectsPatch } from './types.ts';

const SR = 48000;

function allOff(): EffectsPatch {
  return {
    filter: { on: false, type: 'lp', cutoff: 0, q: 0 },
    reverb: { on: false, type: 'room', decay: 0, mix: 0 },
    delay: { on: false, decay: 0, rate: 0, mix: 0 },
    distortion: { on: false, gain: 0, tone: 0, level: 0 },
    chorus: { on: false, freq: 0, depth: 0, mix: 0 },
    phaser: { on: false, freq: 0, depth: 0, mix: 0 },
  };
}

function sine(freq: number, frames: number, amp = 1): Float32Array {
  const out = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    out[i] = amp * Math.sin((2 * Math.PI * freq * i) / SR);
  }
  return out;
}

function rms(x: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += x[i] * x[i];
  return Math.sqrt(sum / x.length);
}

/** Amplitude of one frequency bin, measured with the Goertzel algorithm. */
function goertzelAmplitude(x: Float32Array, freq: number): number {
  const n = x.length;
  const w = (2 * Math.PI * freq) / SR;
  const coeff = 2 * Math.cos(w);
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < n; i++) {
    const s = x[i] + coeff * s1 - s2;
    s2 = s1;
    s1 = s;
  }
  const power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
  return (2 * Math.sqrt(Math.max(0, power))) / n;
}

describe('renderEffects', () => {
  it('maps filter Q 0..10 linearly onto 0.5..10', () => {
    expect(filterQ(0)).toBeCloseTo(0.5, 9);
    expect(filterQ(2)).toBeCloseTo(2.4, 9);
    expect(filterQ(4)).toBeCloseTo(4.3, 9);
    expect(filterQ(10)).toBeCloseTo(10, 9);
    expect(filterQ(-5)).toBeCloseTo(0.5, 9);
    expect(filterQ(99)).toBeCloseTo(10, 9);
  });

  it('passes every sample through unchanged when all six effects are off', () => {
    const input = new Float32Array(4096);
    for (let i = 0; i < input.length; i++) {
      input[i] =
        0.6 * Math.sin((2 * Math.PI * 220 * i) / SR) +
        0.25 * Math.cos((2 * Math.PI * 1234 * i) / SR);
    }
    input[0] = 1;
    input[1] = -1;
    input[2] = 0;
    const before = input.slice();
    const out = renderEffects(input, allOff(), SR);
    expect(out.length).toBe(input.length);
    for (let i = 0; i < out.length; i++) {
      expect(out[i]).toBe(before[i]);
    }
    for (let i = 0; i < input.length; i++) {
      expect(input[i]).toBe(before[i]);
    }
  });

  it('lowpass at 1 kHz attenuates a 10 kHz tone >20 dB more than a 200 Hz tone', () => {
    const cutoff = (107 * Math.log(10)) / Math.log(200);
    expect(filterCutoffHz(cutoff)).toBeCloseTo(1000, 9);
    const fx = allOff();
    fx.filter = { on: true, type: 'lp', cutoff, q: 0.707 }; // Q -> 1.172

    const measure = (freq: number): { inAmp: number; outAmp: number } => {
      const input = sine(freq, 18000);
      const out = renderEffects(input, fx, SR);
      return {
        inAmp: goertzelAmplitude(input.subarray(6000), freq),
        outAmp: goertzelAmplitude(out.subarray(6000), freq),
      };
    };
    const low = measure(200);
    const high = measure(10000);
    const attenLow = 20 * Math.log10(low.outAmp / low.inAmp);
    const attenHigh = 20 * Math.log10(high.outAmp / high.inAmp);
    expect(attenHigh).toBeLessThan(-20);
    expect(attenLow - attenHigh).toBeGreaterThan(20);
  });

  it('places the delay echo at the sample index implied by rate', () => {
    expect(delayTimeSamples(0, SR)).toBe(960);
    expect(delayTimeSamples(100, SR)).toBe(48000);
    const delay = delayTimeSamples(50, SR);
    expect(delay).toBe(6788);
    const fx = allOff();
    fx.delay = { on: true, decay: 0, rate: 50, mix: 100 };
    const input = new Float32Array(delay + 200);
    input[0] = 1;
    const out = renderEffects(input, fx, SR);
    let peak = 0;
    for (let i = 0; i < out.length; i++) {
      if (Math.abs(out[i]) > Math.abs(out[peak])) peak = i;
    }
    expect(peak).toBe(delay);
    expect(out[delay]).toBeCloseTo(1, 6);
    for (let i = 0; i < out.length; i++) {
      if (i !== delay) expect(Math.abs(out[i])).toBeLessThan(1e-6);
    }
  });

  it('raises RMS monotonically across distortion gain 0, 50, 100', () => {
    const input = sine(200, 24000, 0.5);
    const levels: number[] = [];
    for (const gain of [0, 50, 100]) {
      const fx = allOff();
      fx.distortion = { on: true, gain, tone: 100, level: 100 };
      const out = renderEffects(input, fx, SR);
      levels.push(rms(out.subarray(12000)));
    }
    expect(levels[0]).toBeGreaterThan(0);
    expect(levels[0]).toBeLessThan(levels[1]);
    expect(levels[1]).toBeLessThan(levels[2]);
  });

  it('runs distortion after the filter (chain order filter -> distortion)', () => {
    // A 200 Hz sine through the LP filter at cutoff 40 (~725 Hz) leaves the
    // fundamental intact. Distortion after the filter therefore keeps its high
    // harmonics; distortion first and the same LP filter after removes them.
    const input = sine(200, 24000, 0.5);
    const filter = { on: true, type: 'lp' as const, cutoff: 40, q: 0.707 };
    const distortion = { on: true, gain: 100, tone: 100, level: 100 };

    const forwardFx = allOff();
    forwardFx.filter = filter;
    forwardFx.distortion = distortion;
    const forward = renderEffects(input, forwardFx, SR);

    const distortionOnly = allOff();
    distortionOnly.distortion = distortion;
    const filterOnly = allOff();
    filterOnly.filter = filter;
    const reversed = renderEffects(
      renderEffects(input, distortionOnly, SR),
      filterOnly,
      SR,
    );

    const highEnergy = (x: Float32Array): number => {
      // 5th, 7th, 9th and 11th harmonics of the 200 Hz input.
      let energy = 0;
      for (const harmonic of [1000, 1400, 1800, 2200]) {
        const amp = goertzelAmplitude(x.subarray(6000), harmonic);
        energy += amp * amp;
      }
      return energy;
    };
    const forwardHigh = highEnergy(forward);
    const reversedHigh = highEnergy(reversed);
    expect(forwardHigh).toBeGreaterThan(0.01);
    expect(forwardHigh).toBeGreaterThan(reversedHigh * 1.5);
  });

  it('keeps a non-zero reverb tail after the input stops', () => {
    const input = new Float32Array(24000);
    for (let i = 0; i < 200; i++) {
      input[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / SR);
    }
    const render = (decay: number): Float32Array => {
      const fx = allOff();
      fx.reverb = { on: true, type: 'hall', decay, mix: 50 };
      return renderEffects(input, fx, SR);
    };
    const lateMax = (out: Float32Array): number => {
      let m = 0;
      for (let i = 10000; i < 12000; i++) m = Math.max(m, Math.abs(out[i]));
      return m;
    };

    const out = render(60);
    let tailMax = 0;
    for (let i = 200; i < out.length; i++) {
      tailMax = Math.max(tailMax, Math.abs(out[i]));
    }
    expect(tailMax).toBeGreaterThan(1e-4);
    expect(lateMax(out)).toBeGreaterThan(1e-6);
    for (let i = 0; i < out.length; i++) {
      expect(Number.isFinite(out[i])).toBe(true);
    }
    // A longer decay must leave a clearly larger late tail than a short one.
    expect(lateMax(render(80))).toBeGreaterThan(lateMax(render(10)) * 10);
  });

  it('renders chorus identically across two runs', () => {
    const fx = allOff();
    fx.chorus = { on: true, freq: 40, depth: 60, mix: 50 };
    const input = sine(440, 4096, 0.5);
    const a = renderEffects(input, fx, SR);
    const b = renderEffects(input, fx, SR);
    let differs = false;
    for (let i = 0; i < a.length; i++) {
      expect(a[i]).toBe(b[i]);
      if (a[i] !== input[i]) differs = true;
    }
    expect(differs).toBe(true);
  });

  it('renders phaser identically across two runs', () => {
    const fx = allOff();
    fx.phaser = { on: true, freq: 30, depth: 80, mix: 50 };
    const input = sine(440, 4096, 0.5);
    const a = renderEffects(input, fx, SR);
    const b = renderEffects(input, fx, SR);
    let differs = false;
    for (let i = 0; i < a.length; i++) {
      expect(a[i]).toBe(b[i]);
      if (a[i] !== input[i]) differs = true;
    }
    expect(differs).toBe(true);
  });

  it('EffectsChain in 128-frame blocks equals one-shot renderEffects', () => {
    const fx = allOff();
    fx.filter = { on: true, type: 'lp', cutoff: 70, q: 1.5 };
    // Reverb, delay and chorus all carry state, so a stateless per-block
    // render would diverge from the one-shot render.
    fx.reverb = { on: true, type: 'hall', decay: 60, mix: 40 };
    fx.delay = { on: true, decay: 50, rate: 40, mix: 40 };
    fx.chorus = { on: true, freq: 35, depth: 50, mix: 40 };
    const total = 8192;
    const input = new Float32Array(total);
    for (let i = 0; i < 2048; i++) {
      input[i] = 0.6 * Math.sin((2 * Math.PI * 330 * i) / SR);
    }
    input[0] = 0.9;

    const oneShot = renderEffects(input, fx, SR);
    const chain = new EffectsChain(fx, SR);
    const blocked = new Float32Array(total);
    for (let off = 0; off < total; off += 128) {
      const chunk = chain.process(input.subarray(off, off + 128), 128);
      blocked.set(chunk, off);
    }

    let maxDiff = 0;
    for (let i = 0; i < total; i++) {
      const diff = Math.abs(blocked[i] - oneShot[i]);
      if (diff > maxDiff) maxDiff = diff;
    }
    // The block loop feeds the same per-sample steppers in the same order as
    // the one-shot call, so equality should hold up to float ordering noise.
    expect(maxDiff).toBeLessThanOrEqual(1e-6);
    // A stateless per-block render would leave the 2048-sample tails zero.
    let tailMax = 0;
    for (let i = 4096; i < total; i++) {
      tailMax = Math.max(tailMax, Math.abs(blocked[i]));
    }
    expect(tailMax).toBeGreaterThan(1e-4);
  });

  it('keeps an impulse through the full chain finite', () => {
    const fx = allOff();
    fx.filter = { on: true, type: 'bp', cutoff: 60, q: 4 };
    fx.reverb = { on: true, type: 'plate', decay: 70, mix: 50 };
    fx.delay = { on: true, decay: 60, rate: 30, mix: 50 };
    fx.distortion = { on: true, gain: 70, tone: 70, level: 80 };
    fx.chorus = { on: true, freq: 50, depth: 70, mix: 50 };
    fx.phaser = { on: true, freq: 40, depth: 60, mix: 50 };
    const input = new Float32Array(8192);
    input[0] = 1;
    const out = renderEffects(input, fx, SR);
    expect(out.length).toBe(input.length);
    let energy = 0;
    for (let i = 0; i < out.length; i++) {
      expect(Number.isFinite(out[i])).toBe(true);
      energy += Math.abs(out[i]);
    }
    expect(energy).toBeGreaterThan(0);
  });

  it('sanitizes non-finite input samples and parameters', () => {
    const input = new Float32Array(512);
    input[0] = Number.NaN;
    input[1] = Number.POSITIVE_INFINITY;
    input[2] = Number.NEGATIVE_INFINITY;
    input[3] = 0.25;
    const off = renderEffects(input, allOff(), SR);
    expect(off[0]).toBe(0);
    expect(off[1]).toBe(0);
    expect(off[2]).toBe(0);
    expect(off[3]).toBe(0.25);

    const allOn = allOff();
    allOn.filter = {
      on: true,
      type: 'lp',
      cutoff: Number.NaN,
      q: Number.POSITIVE_INFINITY,
    };
    allOn.reverb = {
      on: true,
      type: 'room',
      decay: Number.NaN,
      mix: Number.NaN,
    };
    allOn.delay = {
      on: true,
      decay: Number.NaN,
      rate: Number.NaN,
      mix: Number.NaN,
    };
    allOn.distortion = {
      on: true,
      gain: Number.NaN,
      tone: Number.NaN,
      level: Number.NaN,
    };
    allOn.chorus = {
      on: true,
      freq: Number.NaN,
      depth: Number.NaN,
      mix: Number.NaN,
    };
    allOn.phaser = {
      on: true,
      freq: Number.NaN,
      depth: Number.NaN,
      mix: Number.NaN,
    };
    const out = renderEffects(input, allOn, SR);
    for (let i = 0; i < out.length; i++) {
      expect(Number.isFinite(out[i])).toBe(true);
    }
  });
});
