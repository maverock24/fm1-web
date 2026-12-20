// Six-operator FM voice for fm1-web: runs the six operators through the two
// modulator buses of the selected algorithm, sums the carriers into a mono
// output and exposes per-sample rendering plus note-off release.
// Pure TypeScript: no Web Audio, no DOM, no Math.random.

import { ALGORITHM_TABLE, carriersOf, feedbackOp } from './algorithms.ts';
import { Eg } from './eg.ts';
import { Lfo } from './lfo.ts';
import { Operator, midiNoteToHz } from './operator.ts';
import type { Patch } from './types.ts';

const MAX_OPERATORS = 6;
/** Pitch envelope span in semitones from neutral (level 50) to level 99. */
const PITCH_ENV_RANGE_SEMITONES = 12;
/** LFO pitch modulation span in semitones at PMD 99 and LFO value +1. */
const LFO_PITCH_RANGE_SEMITONES = 2;
/** LFO amplitude modulation depth at AMD 99 and LFO value +1. */
const LFO_AMP_DEPTH = 0.5;
/** Keyboard level scaling breakpoint: C3 (MIDI 48). */
export const KEY_SCALING_BREAKPOINT = 48;
/** Semitone distance from C3 at which keyScaling 99 reaches its full cut. */
export const KEY_SCALING_FULL_DISTANCE = 24;

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Velocity 0..127 scaled by an operator's sensitivity 0..7: sensitivity 0
 * ignores velocity (always 1), sensitivity 7 scales linearly from 0 to 1.
 */
export function velocityScale(velocity: number, velSens: number): number {
  const v = clampInt(velocity, 0, 127) / 127;
  const s = clampInt(velSens, 0, 7) / 7;
  return 1 - s * (1 - v);
}

/**
 * Keyboard rate scaling 0..7: notes above C4 (60) run the envelope faster,
 * notes below run it slower, by semitones away from C4.
 */
export function scaledEgRate(rate: number, krs: number, note: number): number {
  const k = clampInt(krs, 0, 7);
  const offset = k === 0 ? 0 : Math.round((k * (note - 60)) / 12);
  return clampInt(rate + offset, 0, 99);
}

/**
 * Keyboard level scaling 0..99: an amplitude multiplier applied to the
 * operator output level for the distance of `note` from C3 (MIDI 48). The
 * output level scale is 40 dB over 0..99 (see operator.ts), so keyScaling
 * lowers the effective output level by keyScaling * d / 24 level units, where
 * d = min(|note - 48|, 24): gain = 10^(-2 * cut / 99), which is 1 at C3 and
 * 10^-2 (-40 dB) for keyScaling 99 at two octaves or further from C3.
 */
export function keyScaleGain(keyScaling: number, note: number): number {
  const ks = clampInt(keyScaling, 0, 99);
  if (ks === 0) return 1;
  const distance = Math.min(
    KEY_SCALING_FULL_DISTANCE,
    Math.abs(note - KEY_SCALING_BREAKPOINT),
  );
  const levelCut = (ks * distance) / KEY_SCALING_FULL_DISTANCE;
  return Math.pow(10, (-2 * levelCut) / 99);
}

export class Voice {
  readonly note: number;
  readonly velocity: number;
  private readonly sampleRate: number;
  private row: readonly number[];
  private carriers: ReadonlySet<number>;
  private operators: Operator[];
  private egs: Eg[];
  private enabled: boolean[];
  private ampScale: number[];
  private keyScale: number[];
  private ratioOps: boolean[];
  private baseHz: number;
  private pitchEnv: Eg | null;
  private lfo: Lfo | null;
  private pitchFactor = 1;
  private pitchBendSemitones = 0;
  private modWheelScale = 1;
  private released = false;
  private done = false;
  /** Sample frame used when nextSample() is called without an explicit frame. */
  private localFrame = 0;

  constructor(
    patch: Patch,
    note: number,
    velocity: number,
    sampleRate: number,
  ) {
    this.note = note;
    this.velocity = velocity;
    this.sampleRate = sampleRate;
    this.row = ALGORITHM_TABLE[0];
    this.carriers = new Set<number>();
    this.baseHz = midiNoteToHz(note);
    this.operators = [];
    this.egs = [];
    this.enabled = [];
    this.ampScale = [];
    this.keyScale = [];
    this.ratioOps = [];
    this.pitchEnv = null;
    this.lfo = null;
    this.applyPatch(patch, true);
  }

  /**
   * Apply a new patch to this sounding voice in place: routing, operator
   * config, feedback, transpose, enable mask, EG rates/levels and LFO settings
   * update while oscillator phase and envelope progress are preserved.
   */
  setPatch(patch: Patch): void {
    this.applyPatch(patch, false);
  }

  private applyPatch(patch: Patch, initial: boolean): void {
    const algo = clampInt(patch.algorithm, 0, 31);
    this.row = ALGORITHM_TABLE[algo];
    this.carriers = new Set(carriersOf(algo));
    const fbOp = feedbackOp(algo);
    const transposed = this.note + clampInt(patch.transpose, -24, 24);
    this.baseHz = midiNoteToHz(transposed);

    for (let k = 0; k < MAX_OPERATORS; k++) {
      const opPatch = patch.operators[k];
      const feedback = k === fbOp ? patch.feedback : 0;
      const rates: [number, number, number, number] = [
        scaledEgRate(opPatch.r1, opPatch.krs, this.note),
        scaledEgRate(opPatch.r2, opPatch.krs, this.note),
        scaledEgRate(opPatch.r3, opPatch.krs, this.note),
        scaledEgRate(opPatch.r4, opPatch.krs, this.note),
      ];
      const levels: [number, number, number, number] = [
        opPatch.l1,
        opPatch.l2,
        opPatch.l3,
        opPatch.l4,
      ];
      const enabled = ((patch.opEnableMask >> k) & 1) === 1;
      const ampScale = velocityScale(this.velocity, opPatch.velSens);
      const keyScale = keyScaleGain(opPatch.keyScaling, this.note);

      if (initial) {
        const op = new Operator(opPatch, this.sampleRate, feedback);
        op.setNote(transposed);
        this.operators.push(op);
        this.ratioOps.push(opPatch.mode !== 'fixed');
        const eg = new Eg(rates, levels, this.sampleRate);
        eg.noteOn();
        this.egs.push(eg);
        this.enabled.push(enabled);
        this.ampScale.push(ampScale);
        this.keyScale.push(keyScale);
      } else {
        const op = this.operators[k];
        op.setConfig(opPatch);
        op.setFeedback(feedback);
        op.setNote(transposed);
        this.ratioOps[k] = opPatch.mode !== 'fixed';
        this.egs[k].setConfig(rates, levels);
        this.enabled[k] = enabled;
        this.ampScale[k] = ampScale;
        this.keyScale[k] = keyScale;
      }
    }
    // Operator baseHz was reset to the unmodulated note above; let the next
    // sample re-apply the current bend/LFO pitch factor.
    if (!initial) this.pitchFactor = 1;

    const pe = patch.pitchEnv;
    const neutralPitchEnv =
      pe.l1 === 50 && pe.l2 === 50 && pe.l3 === 50 && pe.l4 === 50;
    if (neutralPitchEnv) {
      this.pitchEnv = null;
    } else if (this.pitchEnv === null) {
      const pitchEnv = new Eg(
        [pe.r1, pe.r2, pe.r3, pe.r4],
        [pe.l1, pe.l2, pe.l3, pe.l4],
        this.sampleRate,
        { releaseTarget: 50 },
      );
      pitchEnv.noteOn();
      if (this.released) pitchEnv.noteOff();
      this.pitchEnv = pitchEnv;
    } else {
      this.pitchEnv.setConfig(
        [pe.r1, pe.r2, pe.r3, pe.r4],
        [pe.l1, pe.l2, pe.l3, pe.l4],
      );
    }

    const lfoPatch = patch.lfo;
    if (lfoPatch.pmd > 0 || lfoPatch.amd > 0) {
      if (this.lfo === null) {
        const lfo = new Lfo(lfoPatch, this.sampleRate);
        lfo.noteOn();
        this.lfo = lfo;
      } else {
        this.lfo.setConfig(lfoPatch);
      }
    } else {
      this.lfo = null;
    }
  }

  /**
   * Channel pitch bend in semitones, applied on top of the pitch envelope
   * and LFO pitch modulation. Non-finite values are ignored (treated as 0).
   */
  setPitchBend(semitones: number): void {
    this.pitchBendSemitones = Number.isFinite(semitones) ? semitones : 0;
  }

  /**
   * Scale for the LFO pitch modulation depth (PMD), 0..1. The kernel maps
   * mod wheel (CC1) value 0..127 linearly to value/127: 0 means no LFO pitch
   * modulation, 127 means the patch's full PMD. The default 1 leaves the
   * patch's own PMD untouched until a mod wheel value arrives.
   */
  setModWheelScale(scale: number): void {
    this.modWheelScale = Number.isFinite(scale)
      ? Math.min(1, Math.max(0, scale))
      : 1;
  }

  /** Trigger the release stage of every operator envelope. */
  noteOff(): void {
    if (this.released) return;
    this.released = true;
    for (let k = 0; k < MAX_OPERATORS; k++) {
      this.egs[k].noteOff();
    }
    this.pitchEnv?.noteOff();
  }

  /** True while any operator envelope is still running or releasing. */
  get active(): boolean {
    if (this.done) return false;
    for (let k = 0; k < MAX_OPERATORS; k++) {
      if (!this.egs[k].finished) return true;
    }
    this.done = true;
    return false;
  }

  /**
   * Emit one mono sample. Operators run in table order (operator 6 first)
   * through bus 1 and bus 2 with msfa add/overwrite semantics; carriers add
   * into the output.
   */
  nextSample(frame?: number): number {
    const atFrame =
      typeof frame === 'number' && Number.isFinite(frame)
        ? Math.floor(frame)
        : this.localFrame;
    if (typeof frame !== 'number' || !Number.isFinite(frame)) {
      this.localFrame += 1;
    }
    if (!this.active) return 0;

    let pitchSemitones = this.pitchBendSemitones;
    if (this.pitchEnv !== null && !this.pitchEnv.finished) {
      const level = this.pitchEnv.nextSample() * 99;
      pitchSemitones += ((level - 50) / 50) * PITCH_ENV_RANGE_SEMITONES;
    }
    let ampMod = 0;
    if (this.lfo !== null) {
      this.lfo.nextSample(atFrame);
      pitchSemitones +=
        this.lfo.pitchModulation *
        LFO_PITCH_RANGE_SEMITONES *
        this.modWheelScale;
      ampMod = this.lfo.ampModulation;
    }
    const factor = pitchSemitones === 0 ? 1 : Math.pow(2, pitchSemitones / 12);
    if (factor !== this.pitchFactor) {
      this.pitchFactor = factor;
      const hz = this.baseHz * factor;
      for (let k = 0; k < MAX_OPERATORS; k++) {
        if (this.ratioOps[k]) this.operators[k].setBaseHz(hz);
      }
    }
    const ampFactor = 1 - LFO_AMP_DEPTH * ampMod;

    let bus1 = 0;
    let bus2 = 0;
    let has0 = false;
    let has1 = false;
    let has2 = false;
    let output = 0;

    for (let k = 0; k < MAX_OPERATORS; k++) {
      const flags = this.row[k];
      const inbus = (flags >> 4) & 3;
      const outbus = flags & 3;
      const writesOutput = this.carriers.has(k) && outbus === 0;

      let has: boolean;
      if (writesOutput) has = has0;
      else if (outbus === 1) has = has1;
      else if (outbus === 2) has = has2;
      else has = false;

      let add = (flags & 0x04) !== 0;
      if (!has) add = false;

      let mod = 0;
      if (inbus === 1 && has1) mod = bus1;
      else if (inbus === 2 && has2) mod = bus2;

      const egLevel = this.egs[k].nextSample();
      const level = this.enabled[k] ? egLevel : 0;
      let sample = 0;
      if (level > 0) {
        const raw = this.operators[k].nextSample(mod);
        sample =
          raw * level * this.ampScale[k] * this.keyScale[k] * ampFactor;
        if (sample === 0) sample = 0;
      }

      if (level > 0) {
        if (writesOutput) {
          if (add) output += sample;
          else output = sample;
          has0 = true;
        } else if (outbus === 1) {
          if (add) bus1 += sample;
          else bus1 = sample;
          has1 = true;
        } else if (outbus === 2) {
          if (add) bus2 += sample;
          else bus2 = sample;
          has2 = true;
        }
      } else if (!add) {
        if (writesOutput) has0 = false;
        else if (outbus === 1) has1 = false;
        else if (outbus === 2) has2 = false;
      }
    }

    return output === 0 ? 0 : output;
  }

  /**
   * Render `frames` samples of this voice into a mono Float32Array. When
   * `startFrame` is given, the samples are produced at those absolute engine
   * frames (so sync LFOs share one phase); otherwise the voice's own frame
   * counter advances from 0.
   */
  render(frames: number, startFrame?: number): Float32Array {
    const out = new Float32Array(frames);
    if (typeof startFrame === 'number' && Number.isFinite(startFrame)) {
      const start = Math.floor(startFrame);
      for (let i = 0; i < frames; i++) {
        out[i] = this.nextSample(start + i);
      }
    } else {
      for (let i = 0; i < frames; i++) {
        out[i] = this.nextSample();
      }
    }
    return out;
  }
}

/** Render one held note for `frames` samples (no note-off). */
export function renderVoice(
  patch: Patch,
  note: number,
  velocity: number,
  sampleRate: number,
  frames: number,
): Float32Array {
  return new Voice(patch, note, velocity, sampleRate).render(frames);
}
