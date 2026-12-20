import { describe, expect, it } from 'vitest';
import { MAX_SAMPLE_VOICES, SamplePlayer } from './sample.ts';

const SR = 44100;

function ramp(length: number): Float32Array {
  const pcm = new Float32Array(length);
  for (let i = 0; i < length; i++) pcm[i] = (i + 1) / 100;
  return pcm;
}

function constant(length: number, value: number): Float32Array {
  const pcm = new Float32Array(length);
  pcm.fill(value);
  return pcm;
}

function allFinite(samples: Float32Array): boolean {
  for (let i = 0; i < samples.length; i++) {
    if (!Number.isFinite(samples[i])) return false;
  }
  return true;
}

function allZeroFrom(samples: Float32Array, from: number): boolean {
  for (let i = from; i < samples.length; i++) {
    if (!Object.is(samples[i], 0)) return false;
  }
  return true;
}

function tone(length: number, sampleRate: number, hz: number): Float32Array {
  const pcm = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    pcm[i] = 0.5 * Math.sin((2 * Math.PI * hz * i) / sampleRate);
  }
  return pcm;
}

function peakHzInRange(
  samples: Float32Array,
  sampleRate: number,
  minHz: number,
  maxHz: number,
): number {
  const n = samples.length;
  const half = Math.floor(n / 2);
  const first = Math.max(1, Math.floor((minHz * n) / sampleRate));
  const last = Math.min(half - 1, Math.ceil((maxHz * n) / sampleRate));
  let bestBin = first;
  let bestMagnitude = -1;
  for (let bin = first; bin <= last; bin++) {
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
    const magnitude = real * real + imag * imag;
    if (magnitude > bestMagnitude) {
      bestMagnitude = magnitude;
      bestBin = bin;
    }
  }
  return (bestBin * sampleRate) / n;
}

describe('SamplePlayer one-shot playback', () => {
  it('declares a pool of eight voices', () => {
    expect(MAX_SAMPLE_VOICES).toBe(8);
  });

  it('places the first non-zero sample at the trigger frame with exact zeros before', () => {
    const player = new SamplePlayer();
    const pcm = ramp(100);
    player.load('ramp', pcm, SR);
    expect(player.trigger('ramp', { gain: 1, velocity: 127 }, 1000)).toBe(true);
    expect(player.activeCount).toBe(1);

    const out = player.render(1200, 0);
    expect(out).toHaveLength(1200);
    for (let i = 0; i < 1000; i++) expect(Object.is(out[i], 0)).toBe(true);
    expect(out[1000]).toBe(pcm[0]);
    expect(out[1050]).toBe(pcm[50]);
    expect(out[1099]).toBe(pcm[99]);
    expect(allZeroFrom(out, 1100)).toBe(true);
    expect(player.activeCount).toBe(0);
  });

  it('renders from an explicit start frame with exact sample offsets', () => {
    const player = new SamplePlayer();
    const pcm = constant(32, 0.5);
    player.load('c', pcm, SR);
    player.trigger('c', { gain: 1, velocity: 127 }, 500);
    const out = player.render(48, 500);
    expect(out[0]).toBe(0.5);
    expect(out[31]).toBe(0.5);
    expect(allZeroFrom(out, 32)).toBe(true);
  });

  it('sums two simultaneous triggers and lets each voice die at its own length', () => {
    const player = new SamplePlayer();
    player.load('a', constant(40, 0.25), SR);
    player.load('b', constant(60, 0.5), SR);
    player.trigger('a', { gain: 1, velocity: 127 }, 10);
    player.trigger('b', { gain: 0.5, velocity: 127 }, 10);
    expect(player.activeCount).toBe(2);

    const out = player.render(80, 0);
    expect(out[9]).toBe(0);
    // a: 0.25 * 1, b: 0.5 * 0.5 = 0.25 -> 0.5 while both sound.
    for (let i = 10; i < 50; i++) expect(out[i]).toBeCloseTo(0.5, 6);
    // Only a remains for frames 50..69.
    for (let i = 50; i < 70; i++) expect(out[i]).toBeCloseTo(0.25, 6);
    expect(allZeroFrom(out, 70)).toBe(true);
  });

  it('renders exact zeros for gain 0 or velocity 0', () => {
    const player = new SamplePlayer();
    player.load('tone', constant(64, 0.75), SR);
    player.trigger('tone', { gain: 0, velocity: 127 }, 0);
    player.trigger('tone', { gain: 1, velocity: 0 }, 0);
    const out = player.render(64, 0);
    expect(out.every((s) => Object.is(s, 0))).toBe(true);
  });

  it('clamps gain to 0..1 and velocity to 0..127', () => {
    const player = new SamplePlayer();
    player.load('tone', constant(8, 0.5), SR);
    // Gain 5 clamps to 1.
    player.trigger('tone', { gain: 5, velocity: 127 }, 0);
    const loud = player.render(8, 0);
    for (let i = 0; i < 8; i++) expect(loud[i]).toBe(0.5);
    // Gain -2 clamps to 0.
    player.trigger('tone', { gain: -2, velocity: 127 }, 8);
    const muted = player.render(8, 8);
    for (let i = 0; i < 8; i++) expect(Object.is(muted[i], 0)).toBe(true);
    // Velocity 254 clamps to 127/127 = 1.
    player.trigger('tone', { gain: 1, velocity: 254 }, 16);
    const full = player.render(8, 16);
    for (let i = 0; i < 8; i++) expect(full[i]).toBe(0.5);
  });

  it('steals the oldest voice when a ninth trigger arrives', () => {
    const player = new SamplePlayer();
    for (let k = 1; k <= 9; k++) {
      player.load(`s${k}`, constant(1000, k / 16), SR);
    }
    for (let k = 1; k <= 8; k++) {
      expect(
        player.trigger(`s${k}`, { gain: 1, velocity: 127 }, (k - 1) * 10),
      ).toBe(true);
    }
    expect(player.activeCount).toBe(8);
    const before = player.render(100, 0);
    // s1..s8 all sound before frame 100: sum(1..8)/16 = 2.25.
    expect(before[99]).toBeCloseTo(36 / 16, 5);

    expect(player.trigger('s9', { gain: 1, velocity: 127 }, 100)).toBe(true);
    expect(player.activeCount).toBe(8);
    const after = player.render(50, 100);
    // s1 (the oldest) is cut at frame 100; s2..s9 sound: sum(2..9)/16 = 2.75.
    expect(after[0]).toBeCloseTo(44 / 16, 5);
    expect(after[49]).toBeCloseTo(44 / 16, 5);
  });

  it('skips trimStart frames and stops at trimEnd', () => {
    const player = new SamplePlayer();
    const pcm = ramp(100);
    player.load('ramp', pcm, SR);
    player.trigger(
      'ramp',
      { gain: 1, velocity: 127, trimStart: 10, trimEnd: 20 },
      5,
    );
    const out = player.render(30, 0);
    for (let i = 0; i < 5; i++) expect(Object.is(out[i], 0)).toBe(true);
    expect(out[5]).toBe(pcm[10]);
    expect(out[14]).toBe(pcm[19]);
    expect(allZeroFrom(out, 15)).toBe(true);
    expect(player.activeCount).toBe(0);
  });

  it('ignores unknown ids and rejects an empty trimmed range', () => {
    const player = new SamplePlayer();
    expect(player.trigger('missing', { gain: 1, velocity: 127 }, 0)).toBe(
      false,
    );
    expect(player.activeCount).toBe(0);
    expect(player.render(32, 0).every((s) => Object.is(s, 0))).toBe(true);

    player.load('x', constant(16, 0.5), SR);
    expect(player.trigger('x', { trimStart: 4, trimEnd: 4, gain: 1, velocity: 127 }, 0)).toBe(false);
    expect(player.activeCount).toBe(0);
  });

  it('unload removes a sample from ids and lookups', () => {
    const player = new SamplePlayer();
    player.load('x', constant(16, 0.5), SR);
    expect(player.ids()).toEqual(['x']);
    player.unload('x');
    expect(player.ids()).toEqual([]);
    expect(player.trigger('x', { gain: 1, velocity: 127 }, 0)).toBe(false);
  });

  it('reload replaces the PCM for an id', () => {
    const player = new SamplePlayer();
    player.load('kick', constant(16, 0.25), SR);
    player.load('kick', constant(16, 0.5), SR);
    expect(player.ids()).toEqual(['kick']);
    player.trigger('kick', { gain: 1, velocity: 127 }, 0);
    const out = player.render(16, 0);
    for (let i = 0; i < 16; i++) expect(out[i]).toBe(0.5);
  });

  it('stopAll cuts every active voice', () => {
    const player = new SamplePlayer();
    player.load('tone', constant(64, 0.5), SR);
    player.trigger('tone', { gain: 1, velocity: 127 }, 0);
    player.trigger('tone', { gain: 1, velocity: 127 }, 0);
    expect(player.activeCount).toBe(2);
    player.stopAll();
    expect(player.activeCount).toBe(0);
    expect(player.render(16, 0).every((s) => Object.is(s, 0))).toBe(true);
  });

  it('resamples 44100 Hz PCM into a 48000 Hz render without changing pitch or duration', () => {
    const player = new SamplePlayer(48000);
    const pcm = tone(44100, 44100, 440);
    player.load('tone', pcm, 44100);
    expect(player.trigger('tone', { gain: 1, velocity: 127 }, 0)).toBe(true);

    const out = player.render(48000, 0);
    expect(out).toHaveLength(48000);
    expect(player.activeCount).toBe(0);
    expect(Math.abs(out[47999])).toBeGreaterThan(0.01);
    const tail = player.render(16, 48000);
    expect(tail.every((s) => Object.is(s, 0))).toBe(true);

    const peak = peakHzInRange(out, 48000, 300, 600);
    expect(Math.abs(peak - 440)).toBeLessThanOrEqual(2);
  });

  it('plays exact 1:1 samples without interpolation when source and render rates match', () => {
    const player = new SamplePlayer(48000);
    const pcm = ramp(100);
    player.load('ramp', pcm, 48000);
    player.trigger('ramp', { gain: 1, velocity: 127 }, 10);
    const out = player.render(120, 0);
    expect(out[10]).toBe(pcm[0]);
    expect(out[11]).toBe(pcm[1]);
    expect(out[109]).toBe(pcm[99]);
    expect(Object.is(out[110], 0)).toBe(true);
  });

  it('never outputs NaN with non-finite inputs or PCM', () => {
    const player = new SamplePlayer();
    const pcm = new Float32Array([0.25, NaN, 0.5, Infinity, 0.75]);
    player.load('dirty', pcm, NaN);
    expect(player.trigger('dirty', { gain: NaN, velocity: NaN }, 0)).toBe(true);
    const silent = player.render(5, 0);
    expect(silent.every((s) => Object.is(s, 0))).toBe(true);

    expect(player.trigger('dirty', { gain: 1, velocity: 127 }, 0)).toBe(true);
    const out = player.render(5, 0);
    expect(allFinite(out)).toBe(true);
    expect(out[0]).toBe(0.25);
    expect(out[1]).toBe(0);
    expect(out[2]).toBe(0.5);
    expect(out[3]).toBe(0);
    expect(out[4]).toBe(0.75);
  });
});
