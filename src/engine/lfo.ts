// Deterministic low-frequency oscillator: speed/delay/PMD/AMD 0..99, six
// waveforms (0 triangle, 1 saw down, 2 saw up, 3 square, 4 sine, 5
// sample-and-hold). Pure TypeScript: no Web Audio, no DOM, no Math.random.
//
// Speed maps geometrically to frequency:
//   hz(speed) = 0.1 * 500^(speed / 99)     (0.1 Hz at 0, 50 Hz at 99)
// Delay is counted in samples: delay(s) = (delay / 99) * 5 * sampleRate, rounded.
// While the delay has not expired nextSample() returns 0 and the phase does
// not advance.
//
// `keySync` resets phase, step index and delay on noteOn(); when `sync` is true
// and the caller passes an absolute sample frame to nextSample(frame), the
// waveform phase is shared across voices: phase = frac(frame * increment) and
// step = floor(frame * increment), driven by the Kernel's sample clock rather
// than by the voice's own note-on. The per-voice delay still counts down from
// noteOn() in both modes, and keySync only affects per-voice (sync false) LFOs.
// Sample-and-hold draws each step's value from a deterministic integer hash of
// the step index, never Math.random.

import type { LfoPatch } from './types.ts';

export const LFO_MIN_HZ = 0.1;
export const LFO_MAX_HZ = 50;
export const LFO_MAX_DELAY_SECONDS = 5;

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** LFO frequency in Hz for speed 0..99. */
export function lfoFrequency(speed: number): number {
  const s = clampInt(speed, 0, 99) / 99;
  return LFO_MIN_HZ * Math.pow(LFO_MAX_HZ / LFO_MIN_HZ, s);
}

/** Delay before the LFO sounds, in samples, for delay 0..99. */
export function lfoDelaySamples(delay: number, sampleRate: number): number {
  const d = clampInt(delay, 0, 99) / 99;
  return Math.round(d * LFO_MAX_DELAY_SECONDS * sampleRate);
}

/** Deterministic step value in [-1, 1] for sample-and-hold. */
function hashStep(step: number): number {
  let x = (step + 0x9e3779b9) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
  x = x ^ (x >>> 15);
  return ((x >>> 0) / 4294967295) * 2 - 1;
}

export class Lfo {
  private config: LfoPatch;
  private sampleRate: number;
  private phase = 0;
  private step = 0;
  private hold = hashStep(0);
  private delayRemaining = 0;
  private increment = 0;
  private _value = 0;

  constructor(config: LfoPatch, sampleRate: number) {
    this.config = { ...config };
    this.sampleRate = sampleRate;
    this.applyConfig();
    this.delayRemaining = lfoDelaySamples(this.config.delay, sampleRate);
  }

  /** Replace the patch parameters without resetting phase or delay. */
  setConfig(config: LfoPatch): void {
    this.config = { ...config };
    this.applyConfig();
  }

  /** Start a note: restart the delay, and reset phase on key sync. */
  noteOn(): void {
    this.delayRemaining = lfoDelaySamples(this.config.delay, this.sampleRate);
    if (this.config.keySync) {
      this.phase = 0;
      this.step = 0;
      this.hold = hashStep(0);
    }
    this._value = 0;
  }

  /** Last emitted waveform value, -1..1 (0 during the delay). */
  get value(): number {
    return this._value;
  }

  /** Pitch modulation amount: value scaled by PMD/99, -1..1. */
  get pitchModulation(): number {
    return this._value * (clampInt(this.config.pmd, 0, 99) / 99);
  }

  /** Amplitude modulation amount: value scaled by AMD/99, -1..1. */
  get ampModulation(): number {
    return this._value * (clampInt(this.config.amd, 0, 99) / 99);
  }

  /**
   * Emit one sample. When `sync` is set and `frame` is supplied (the engine's
   * absolute sample frame), the phase and step come from that shared clock so
   * every voice stays in phase; otherwise the LFO advances its own counter.
   */
  nextSample(frame?: number): number {
    if (this.delayRemaining > 0) {
      this.delayRemaining -= 1;
      this._value = 0;
      return 0;
    }
    if (
      this.config.sync &&
      typeof frame === 'number' &&
      Number.isFinite(frame)
    ) {
      const total = frame * this.increment;
      const step = Math.floor(total);
      const phase = total - step;
      const hold = hashStep(step);
      this.phase = phase;
      this.step = step;
      this.hold = hold;
      const value = this.waveformAt(phase, hold);
      this._value = value;
      return value;
    }
    const value = this.waveformAt(this.phase, this.hold);
    this.phase += this.increment;
    if (this.phase >= 1) {
      this.phase -= Math.floor(this.phase);
      this.step += 1;
      this.hold = hashStep(this.step);
    }
    this._value = value;
    return value;
  }

  private applyConfig(): void {
    this.increment = lfoFrequency(this.config.speed) / this.sampleRate;
  }

  private waveformAt(p: number, hold: number): number {
    const waveform = clampInt(this.config.waveform, 0, 5);
    switch (waveform) {
      case 0:
        // Triangle: -1 at phase 0, +1 at phase 0.5.
        return 1 - 4 * Math.abs(p - 0.5);
      case 1:
        // Saw down: +1 at phase 0 falling to -1.
        return 1 - 2 * p;
      case 2:
        // Saw up: -1 at phase 0 rising to +1.
        return 2 * p - 1;
      case 3:
        // Square: +1 for the first half, -1 for the second.
        return p < 0.5 ? 1 : -1;
      case 4:
        // Sine.
        return Math.sin(2 * Math.PI * p);
      default:
        // Sample and hold: deterministic hash of the step index.
        return hold;
    }
  }
}
