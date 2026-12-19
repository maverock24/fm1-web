import { describe, expect, it } from 'vitest';
import { Eg, egRateSeconds, renderEg } from './eg.ts';

const SR = 48000;

function attackSamples(rate: number): number {
  const eg = new Eg([rate, rate, rate, rate], [99, 99, 99, 0], SR);
  eg.noteOn();
  for (let i = 1; i <= 200000; i++) {
    if (eg.nextSample() === 1) return i;
  }
  throw new Error('EG never reached L1');
}

describe('Eg', () => {
  it('maps rates to full-scale seconds, faster as the rate rises', () => {
    expect(egRateSeconds(99)).toBeCloseTo(0.001, 12);
    expect(egRateSeconds(0)).toBeCloseTo(8.001, 12);
    expect(egRateSeconds(70)).toBeLessThan(egRateSeconds(30));
  });

  it('reaches L1 at the expected sample index and holds there', () => {
    const eg = new Eg([99, 99, 99, 99], [99, 99, 99, 0], SR);
    eg.noteOn();
    let attack = 0;
    for (let i = 1; i <= 1000; i++) {
      const v = eg.nextSample();
      if (v === 1) {
        attack = i;
        break;
      }
    }
    // 48 samples of ramp at rate 99 (1 ms full scale at 48 kHz), within 8.
    expect(attack).toBeGreaterThanOrEqual(40);
    expect(attack).toBeLessThanOrEqual(56);

    // L2 = L3 = L1, so the EG holds at exactly 99/99 for as long as it runs.
    const held = renderEg(eg, 500);
    for (let i = 0; i < held.length; i++) {
      expect(held[i]).toBe(1);
    }
    expect(eg.finished).toBe(false);
  });

  it('releases to exact zero after noteOff and finishes', () => {
    const eg = new Eg([99, 99, 99, 99], [99, 99, 99, 0], SR);
    eg.noteOn();
    renderEg(eg, 200);
    expect(eg.value).toBe(1);

    eg.noteOff();
    let release = 0;
    while (!eg.finished && release < 100000) {
      eg.nextSample();
      release += 1;
    }
    expect(release).toBeGreaterThanOrEqual(40);
    expect(release).toBeLessThanOrEqual(56);
    expect(eg.finished).toBe(true);
    expect(Object.is(eg.value, 0)).toBe(true);
    expect(eg.nextSample()).toBe(0);
    for (let i = 0; i < 100; i++) {
      expect(eg.nextSample()).toBe(0);
    }
  });

  it('starts a note at zero and ramps up monotonically', () => {
    const eg = new Eg([99, 99, 99, 99], [99, 40, 20, 0], SR);
    eg.noteOn();
    expect(eg.value).toBe(0);
    const attack = renderEg(eg, 48);
    for (let i = 1; i < attack.length; i++) {
      expect(attack[i]).toBeGreaterThanOrEqual(attack[i - 1]);
    }
    expect(attack[attack.length - 1]).toBeGreaterThan(0);
  });

  it('is faster at a higher rate (sample counts)', () => {
    const fast = attackSamples(99);
    const slow = attackSamples(50);
    expect(fast).toBeLessThan(slow);
    expect(slow).toBeGreaterThan(1000);
  });

  it('holds at a lower sustain level when L3 is reached', () => {
    const eg = new Eg([99, 99, 99, 99], [99, 50, 25, 0], SR);
    eg.noteOn();
    renderEg(eg, 500);
    const sustain = 25 / 99;
    expect(eg.value).toBeCloseTo(sustain, 10);
    // Still holding at L3, not finished.
    expect(eg.finished).toBe(false);
    const more = renderEg(eg, 200);
    for (let i = 0; i < more.length; i++) {
      // renderEg stores Float32 samples, so compare at float32 precision.
      expect(more[i]).toBeCloseTo(sustain, 6);
    }
  });

  it('shares the same code for a pitch envelope with releaseTarget 50', () => {
    const eg = new Eg([99, 99, 99, 99], [50, 50, 50, 50], SR, {
      releaseTarget: 50,
    });
    eg.noteOn();
    renderEg(eg, 200);
    expect(eg.value).toBeCloseTo(50 / 99, 10);
    eg.noteOff();
    renderEg(eg, 200);
    expect(eg.finished).toBe(true);
    expect(eg.value).toBeCloseTo(50 / 99, 10);
  });
});
