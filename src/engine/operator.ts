// One FM operator: phase accumulator, ratio or fixed frequency, coarse / fine /
// detune, output level and two-sample feedback. Pure TypeScript: no Web Audio,
// no DOM, no Math.random.
//
// Frequency:
// - ratio mode: baseHz * ratio * detuneFactor, where
//     ratio = (coarse === 0 ? 0.5 : coarse) + fine / 100
//   (coarse 0 acts as 0.5, as on the DX7), baseHz from a MIDI note
//   (440 * 2^((note - 69) / 12)) or set directly in Hz.
// - fixed mode: 10^((coarse % 4) + fine / 100) Hz (1 Hz .. 9772 Hz).
// - detune -7..7: 1.5 cents per step, applied in both modes:
//     detuneFactor = 2^(detune * 1.5 / 1200).
//
// Output level 0..99 -> amplitude:
//   amp = level === 0 ? 0 : 10^(((level - 99) / 99) * 2)   (40 dB range, 1.0 at 99)
//
// Output sample (phase in cycles, modulation in radians):
//   fb = feedback === 0 ? 0 : (2^(feedback - 1) / 32) * ((last1 + last2) / 2)
//   out = amp * sin(2*pi*phase + fb + modulation)
// where last1 and last2 are the two previous outputs of this operator.

import type { OperatorPatch } from './types.ts';

/** Cents of pitch shift per detune step (-7..7). */
export const DETUNE_CENTS_PER_STEP = 1.5;

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Equal-tempered frequency for a MIDI note number (A4 = note 69 = 440 Hz). */
export function midiNoteToHz(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

/** Absolute fixed-mode frequency in Hz: 10^((coarse % 4) + fine / 100). */
export function fixedFrequencyHz(coarse: number, fine: number): number {
  const c = clampInt(coarse, 0, 31) % 4;
  const f = clampInt(fine, 0, 99);
  return Math.pow(10, c + f / 100);
}

/** Amplitude for output level 0..99; level 0 is exact silence. */
export function outputAmplitude(level: number): number {
  const l = clampInt(level, 0, 99);
  if (l <= 0) return 0;
  return Math.pow(10, ((l - 99) / 99) * 2);
}

/** Feedback scale for feedback 0..7: 0 at 0, else 2^(fb-1)/32. */
export function feedbackGain(feedback: number): number {
  const fb = clampInt(feedback, 0, 7);
  return fb === 0 ? 0 : Math.pow(2, fb - 1) / 32;
}

export class Operator {
  private config: OperatorPatch;
  private sampleRate: number;
  private baseHz = 440;
  private freqHz = 440;
  private increment = 0;
  private amp = 0;
  private fbGain = 0;
  private phase = 0;
  private last1 = 0;
  private last2 = 0;

  constructor(config: OperatorPatch, sampleRate: number, feedback = 0) {
    this.config = { ...config };
    this.sampleRate = sampleRate;
    this.setFeedback(feedback);
    this.recalculate();
  }

  /** Current oscillator frequency in Hz after mode, ratio and detune. */
  get frequencyHz(): number {
    return this.freqHz;
  }

  /** Current output amplitude, 0..1. */
  get amplitude(): number {
    return this.amp;
  }

  setConfig(config: OperatorPatch): void {
    this.config = { ...config };
    this.recalculate();
  }

  setFeedback(feedback: number): void {
    this.fbGain = feedbackGain(feedback);
  }

  /** Set the base frequency from a MIDI note (used by ratio mode). */
  setNote(note: number): void {
    this.baseHz = midiNoteToHz(note);
    this.recalculate();
  }

  /** Set the base frequency directly in Hz (used by ratio mode). */
  setBaseHz(hz: number): void {
    this.baseHz = hz;
    this.recalculate();
  }

  /** Reset phase and feedback history (call on note-on). */
  reset(): void {
    this.phase = 0;
    this.last1 = 0;
    this.last2 = 0;
  }

  /**
   * Emit one sample. `modulation` is an external phase-modulation offset in
   * radians.
   */
  nextSample(modulation = 0): number {
    const fb = this.fbGain === 0 ? 0 : this.fbGain * ((this.last1 + this.last2) / 2);
    const raw = this.amp * Math.sin(2 * Math.PI * this.phase + fb + modulation);
    this.phase += this.increment;
    if (this.phase >= 1) {
      this.phase -= Math.floor(this.phase);
    }
    this.last2 = this.last1;
    this.last1 = raw;
    return raw === 0 ? 0 : raw;
  }

  private recalculate(): void {
    const c = this.config;
    const detune = Math.pow(
      2,
      (clampInt(c.detune, -7, 7) * DETUNE_CENTS_PER_STEP) / 1200,
    );
    if (c.mode === 'fixed') {
      this.freqHz = fixedFrequencyHz(c.coarse, c.fine) * detune;
    } else {
      const coarse = clampInt(c.coarse, 0, 31);
      const ratio = (coarse === 0 ? 0.5 : coarse) + clampInt(c.fine, 0, 99) / 100;
      this.freqHz = this.baseHz * ratio * detune;
    }
    this.increment = this.freqHz / this.sampleRate;
    this.amp = outputAmplitude(c.outputLevel);
  }
}
