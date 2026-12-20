// Six post-mix effects for fm1-web, applied in a fixed order:
// filter -> reverb -> delay -> distortion -> chorus -> phaser.
// Pure TypeScript: no Web Audio, no DOM, no Math.random. Mono in, mono out.
//
// Parameter ranges follow the FM-1 Effect Chn CC table (research.md Q3):
// - filter: LP/BP/HP biquad, cutoff 0..107, Q 0..10
// - reverb: room/hall/plate, decay 0..100, mix 0..100, comb + allpass network
// - delay: decay 0..100 feedback, rate 0..100, mix 0..100
// - distortion: gain 0..100 drive, tone 0..100 one-pole lowpass, level 0..100
// - chorus: freq 0..100, depth 0..100, mix 0..100, two modulated delay voices
// - phaser: freq 0..100, depth 0..100, mix 0..100, four modulated allpasses
//
// Mappings chosen here:
// - filter cutoff 0..107 -> 100 Hz..20 kHz log:
//     hz = 100 * 200^(cutoff / 107)
// - filter Q 0..10 -> 0.5..10 linear:
//     q = 0.5 + (q / 10) * 9.5
// - delay rate 0..100 -> 20 ms..1 s log:
//     frames = round(0.02 * 50^(rate / 100) * sampleRate)
// - chorus/phaser LFO freq 0..100 -> 0.05 Hz..8 Hz log:
//     hz = 0.05 * 160^(freq / 100)
// - distortion: drive = 1 + 9 * gain/100, tone cutoff = 200 * 100^(tone/100) Hz
// Every effect has an on switch; a bypassed effect passes samples through
// unchanged.

import type {
  ChorusEffect,
  DelayEffect,
  DistortionEffect,
  EffectsPatch,
  FilterEffect,
  PhaserEffect,
  ReverbEffect,
  ReverbType,
} from './types.ts';

/** Lowest filter cutoff in Hz (cutoff 0). */
export const FILTER_CUTOFF_MIN_HZ = 100;
/** Highest filter cutoff in Hz (cutoff 107). */
export const FILTER_CUTOFF_MAX_HZ = 20000;
/** Shortest delay time in seconds (rate 0). */
export const DELAY_MIN_SECONDS = 0.02;
/** Longest delay time in seconds (rate 100). */
export const DELAY_MAX_SECONDS = 1;
/** Chorus/phaser LFO rate at freq 0 in Hz. */
export const LFO_RATE_MIN_HZ = 0.05;
/** Chorus/phaser LFO rate at freq 100 in Hz. */
export const LFO_RATE_MAX_HZ = 8;

const REVERB_COMBS: Record<ReverbType, readonly number[]> = {
  room: [1116, 1188, 1277, 1356],
  hall: [1557, 1617, 1491, 1422],
  plate: [557, 613, 673, 743],
};

const REVERB_ALLPASS: Record<ReverbType, readonly number[]> = {
  room: [556, 441],
  hall: [225, 556],
  plate: [211, 223],
};

function clampValue(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function sanitizeSampleRate(sampleRate: number): number {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) return 44100;
  return sampleRate;
}

/** Filter cutoff 0..107 mapped logarithmically from 100 Hz to 20 kHz. */
export function filterCutoffHz(cutoff: number): number {
  const c = clampValue(cutoff, 0, 107);
  return (
    FILTER_CUTOFF_MIN_HZ *
    Math.pow(FILTER_CUTOFF_MAX_HZ / FILTER_CUTOFF_MIN_HZ, c / 107)
  );
}

/** Filter Q 0..10 mapped linearly onto the biquad range 0.5..10. */
export function filterQ(q: number): number {
  return 0.5 + (clampValue(q, 0, 10) / 10) * 9.5;
}

/** Delay rate 0..100 mapped logarithmically to 20 ms..1 s, in whole frames. */
export function delayTimeSamples(rate: number, sampleRate: number): number {
  const r = clampValue(rate, 0, 100);
  const sr = sanitizeSampleRate(sampleRate);
  const seconds =
    DELAY_MIN_SECONDS *
    Math.pow(DELAY_MAX_SECONDS / DELAY_MIN_SECONDS, r / 100);
  return Math.max(1, Math.round(seconds * sr));
}

function modRateHz(freq: number): number {
  const f = clampValue(freq, 0, 100);
  return LFO_RATE_MIN_HZ * Math.pow(LFO_RATE_MAX_HZ / LFO_RATE_MIN_HZ, f / 100);
}

function combDelays(type: ReverbType): readonly number[] {
  if (type === 'hall') return REVERB_COMBS.hall;
  if (type === 'plate') return REVERB_COMBS.plate;
  return REVERB_COMBS.room;
}

function allpassDelays(type: ReverbType): readonly number[] {
  if (type === 'hall') return REVERB_ALLPASS.hall;
  if (type === 'plate') return REVERB_ALLPASS.plate;
  return REVERB_ALLPASS.room;
}

function scaleDelays(base: readonly number[], sr: number): number[] {
  const lengths: number[] = [];
  for (const d of base) {
    lengths.push(Math.max(1, Math.round((d * sr) / 44100)));
  }
  return lengths;
}

interface Stepper {
  step(x: number): number;
}

/** RBJ biquad lowpass / bandpass / highpass, one sample per call. */
function makeFilterStepper(fx: FilterEffect, sr: number): Stepper {
  const cutoff = clampValue(fx.cutoff, 0, 107);
  const f0 = Math.min(filterCutoffHz(cutoff), sr * 0.45);
  const q = filterQ(fx.q);
  const w0 = (2 * Math.PI * f0) / sr;
  const cosW = Math.cos(w0);
  const sinW = Math.sin(w0);
  const alpha = sinW / (2 * q);

  let b0: number;
  let b1: number;
  let b2: number;
  if (fx.type === 'hp') {
    b0 = (1 + cosW) / 2;
    b1 = -(1 + cosW);
    b2 = b0;
  } else if (fx.type === 'bp') {
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
  } else {
    b0 = (1 - cosW) / 2;
    b1 = 1 - cosW;
    b2 = b0;
  }
  const a0 = 1 + alpha;
  const a1 = (-2 * cosW) / a0;
  const a2 = (1 - alpha) / a0;
  b0 /= a0;
  b1 /= a0;
  b2 /= a0;

  let z1 = 0;
  let z2 = 0;
  return {
    step(x: number): number {
      const y = b0 * x + z1;
      z1 = b1 * x - a1 * y + z2;
      z2 = b2 * x - a2 * y;
      if (Number.isFinite(y)) return y;
      z1 = 0;
      z2 = 0;
      return 0;
    },
  };
}

/** Schroeder reverb: four parallel feedback combs then two series allpasses. */
function makeReverbStepper(fx: ReverbEffect, sr: number): Stepper {
  const feedback = (clampValue(fx.decay, 0, 100) / 100) * 0.92;
  const mix = clampValue(fx.mix, 0, 100) / 100;
  const combLens = scaleDelays(combDelays(fx.type), sr);
  const apLens = scaleDelays(allpassDelays(fx.type), sr);
  const combBufs = combLens.map((len) => new Float64Array(len));
  const combIdx = combLens.map(() => 0);
  const apBufs = apLens.map((len) => new Float64Array(len));
  const apIdx = apLens.map(() => 0);
  const nComb = combLens.length;
  const nAp = apLens.length;
  const apG = 0.5;

  return {
    step(x: number): number {
      let sum = 0;
      for (let k = 0; k < nComb; k++) {
        const line = combBufs[k];
        const idx = combIdx[k];
        const delayed = line[idx];
        line[idx] = x + feedback * delayed;
        combIdx[k] = (idx + 1) % combLens[k];
        sum += delayed;
      }
      let y = sum / nComb;
      for (let k = 0; k < nAp; k++) {
        const line = apBufs[k];
        const idx = apIdx[k];
        const delayed = line[idx];
        const v = y + apG * delayed;
        line[idx] = v;
        apIdx[k] = (idx + 1) % apLens[k];
        y = delayed - apG * v;
      }
      return x * (1 - mix) + y * mix;
    },
  };
}

/** Feedback delay line: decay sets feedback, rate sets the delay time. */
function makeDelayStepper(fx: DelayEffect, sr: number): Stepper {
  const feedback = (clampValue(fx.decay, 0, 100) / 100) * 0.95;
  const mix = clampValue(fx.mix, 0, 100) / 100;
  const delay = delayTimeSamples(fx.rate, sr);
  const len = delay + 2;
  const line = new Float64Array(len);
  let write = 0;

  return {
    step(x: number): number {
      const read = (write - delay + len) % len;
      const delayed = line[read];
      line[write] = x + feedback * delayed;
      write = (write + 1) % len;
      return x * (1 - mix) + delayed * mix;
    },
  };
}

/** Tanh waveshaper with a one-pole tone lowpass and an output level. */
function makeDistortionStepper(fx: DistortionEffect, sr: number): Stepper {
  const gain = clampValue(fx.gain, 0, 100) / 100;
  const drive = 1 + 9 * gain;
  const tone = clampValue(fx.tone, 0, 100) / 100;
  const cutoff = Math.min(200 * Math.pow(100, tone), sr * 0.45);
  const coeff = Math.min(1, 1 - Math.exp((-2 * Math.PI * cutoff) / sr));
  const level = clampValue(fx.level, 0, 100) / 100;
  let lp = 0;

  return {
    step(x: number): number {
      const shaped = Math.tanh(drive * x);
      lp += coeff * (shaped - lp);
      return lp * level;
    },
  };
}

/** Linear-interpolated read at a fractional delay behind the write head. */
function readDelay(
  line: Float64Array,
  write: number,
  delay: number,
  len: number,
): number {
  const pos = write - delay;
  const base = Math.floor(pos);
  const frac = pos - base;
  const i0 = ((base % len) + len) % len;
  const i1 = (i0 + 1) % len;
  return line[i0] * (1 - frac) + line[i1] * frac;
}

/** Two-voice chorus: two LFO-modulated delay taps mixed with the dry signal. */
function makeChorusStepper(fx: ChorusEffect, sr: number): Stepper {
  const rateHz = modRateHz(fx.freq);
  const depthMs = (clampValue(fx.depth, 0, 100) / 100) * 8;
  const mix = clampValue(fx.mix, 0, 100) / 100;
  const base1Ms = 12;
  const base2Ms = 17;
  const framesPerMs = sr / 1000;
  const len = Math.ceil((base2Ms + depthMs) * framesPerMs) + 3;
  const line = new Float64Array(len);
  const phaseInc = (2 * Math.PI * rateHz) / sr;
  let write = 0;
  let phase = 0;

  return {
    step(x: number): number {
      line[write] = x;
      const mod1 = 0.5 + 0.5 * Math.sin(phase);
      const mod2 = 0.5 + 0.5 * Math.sin(phase + Math.PI / 2);
      const d1 = (base1Ms + depthMs * mod1) * framesPerMs;
      const d2 = (base2Ms + depthMs * mod2) * framesPerMs;
      const wet =
        0.5 *
        (readDelay(line, write, d1, len) + readDelay(line, write, d2, len));
      write = (write + 1) % len;
      phase += phaseInc;
      if (phase >= 2 * Math.PI) phase -= 2 * Math.PI;
      return x * (1 - mix) + wet * mix;
    },
  };
}

/** Four first-order allpass stages with one shared LFO-swept cutoff. */
function makePhaserStepper(fx: PhaserEffect, sr: number): Stepper {
  const rateHz = modRateHz(fx.freq);
  const depth = clampValue(fx.depth, 0, 100) / 100;
  const mix = clampValue(fx.mix, 0, 100) / 100;
  const stageIn = new Float64Array(4);
  const stageOut = new Float64Array(4);
  const phaseInc = (2 * Math.PI * rateHz) / sr;
  const fMin = 200;
  const fMax = 4000;
  const ratio = fMax / fMin;
  let phase = 0;

  return {
    step(x: number): number {
      const sweep = 0.5 + 0.5 * depth * Math.sin(phase);
      const fc = Math.min(fMin * Math.pow(ratio, sweep), sr * 0.45);
      const t = Math.tan((Math.PI * fc) / sr);
      const g = (1 - t) / (1 + t);
      let y = x;
      for (let k = 0; k < 4; k++) {
        const out = g * y + stageIn[k] - g * stageOut[k];
        stageIn[k] = y;
        stageOut[k] = out;
        y = out;
      }
      phase += phaseInc;
      if (phase >= 2 * Math.PI) phase -= 2 * Math.PI;
      return x * (1 - mix) + y * mix;
    },
  };
}

/**
 * Stateful effects chain: keeps filter, reverb, delay, distortion, chorus and
 * phaser state across `process` calls, so a signal rendered in blocks (for
 * example 128-frame worklet blocks) matches one continuous render. Effects
 * run in the fixed order filter -> reverb -> delay -> distortion -> chorus ->
 * phaser; a bypassed effect contributes no stage. `setEffects` rebuilds the
 * stages and resets their state.
 */
export class EffectsChain {
  private sampleRate: number;
  private steppers: Stepper[] = [];

  constructor(effects: EffectsPatch, sampleRate: number) {
    this.sampleRate = sanitizeSampleRate(sampleRate);
    this.setEffects(effects);
  }

  setEffects(effects: EffectsPatch): void {
    const sr = this.sampleRate;
    const steppers: Stepper[] = [];
    if (effects.filter.on) {
      steppers.push(makeFilterStepper(effects.filter, sr));
    }
    if (effects.reverb.on) {
      steppers.push(makeReverbStepper(effects.reverb, sr));
    }
    if (effects.delay.on) {
      steppers.push(makeDelayStepper(effects.delay, sr));
    }
    if (effects.distortion.on) {
      steppers.push(makeDistortionStepper(effects.distortion, sr));
    }
    if (effects.chorus.on) {
      steppers.push(makeChorusStepper(effects.chorus, sr));
    }
    if (effects.phaser.on) {
      steppers.push(makePhaserStepper(effects.phaser, sr));
    }
    this.steppers = steppers;
  }

  get sampleRateHz(): number {
    return this.sampleRate;
  }

  /**
   * Process `frames` samples of `input` and return a new buffer; the input is
   * not mutated. Each stage output is stored as Float32 (the same rounding a
   * per-effect buffer pass produces) before it is fed to the next stage.
   */
  process(input: Float32Array, frames?: number): Float32Array {
    const count = Math.max(
      0,
      Math.min(
        input.length,
        frames === undefined || !Number.isFinite(frames)
          ? input.length
          : Math.floor(frames),
      ),
    );
    const out = new Float32Array(count);
    const steppers = this.steppers;
    const n = steppers.length;
    for (let i = 0; i < count; i++) {
      const value = input[i];
      let x = Number.isFinite(value) ? value : 0;
      for (let s = 0; s < n; s++) {
        x = steppers[s].step(x);
        out[i] = x;
        x = out[i];
      }
      out[i] = x;
    }
    return out;
  }
}

/**
 * Apply the six effects in the fixed order filter -> reverb -> delay ->
 * distortion -> chorus -> phaser. Returns a new buffer; the input is not
 * mutated. Bypassed effects leave every sample unchanged, and non-finite
 * input samples or parameters are clamped so the output is always finite.
 * This is a one-shot wrapper around a fresh `EffectsChain`; callers that
 * render in blocks must keep an `EffectsChain` instead.
 */
export function renderEffects(
  input: Float32Array,
  effects: EffectsPatch,
  sampleRate: number,
): Float32Array {
  const chain = new EffectsChain(effects, sampleRate);
  return chain.process(input, input.length);
}
