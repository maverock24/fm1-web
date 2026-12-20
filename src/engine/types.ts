// Engine data model for fm1-web: the DX7-style VCED voice parameters, the
// events that drive the engine, and the effect/arp/sequencer patch stubs.
// Pure types only: no Web Audio, no DOM, no Math.random (see AGENTS.md).

/** Oscillator mode of an operator: frequency ratio or fixed frequency. */
export type OpMode = 'ratio' | 'fixed';

export interface OperatorPatch {
  /** EG rates R1..R4, 0..99. */
  r1: number;
  r2: number;
  r3: number;
  r4: number;
  /** EG levels L1..L4, 0..99. */
  l1: number;
  l2: number;
  l3: number;
  l4: number;
  /** Keyboard rate scaling, 0..7. */
  krs: number;
  /** Velocity sensitivity, 0..7. */
  velSens: number;
  /** Keyboard level scaling, 0..99. */
  keyScaling: number;
  mode: OpMode;
  /** Coarse ratio multiplier (ratio mode), 0..31. */
  coarse: number;
  /** Fine ratio or frequency, 0..99. */
  fine: number;
  /** Detune, -7..7. */
  detune: number;
  /** Output level, 0..99. */
  outputLevel: number;
}

/** Pitch envelope: four rates and four levels, each 0..99 (level 50 is neutral). */
export interface PitchEnv {
  r1: number;
  r2: number;
  r3: number;
  r4: number;
  l1: number;
  l2: number;
  l3: number;
  l4: number;
}

export interface LfoPatch {
  /** Speed, 0..99. */
  speed: number;
  /** Delay, 0..99. */
  delay: number;
  /** Pitch modulation depth, 0..99. */
  pmd: number;
  /** Amplitude modulation depth, 0..99. */
  amd: number;
  /** Waveform index, 0..5. */
  waveform: number;
  /** LFO key sync. */
  sync: boolean;
  /** LFO key sync on note on. */
  keySync: boolean;
}

export interface Patch {
  /** Voice name, at most 10 characters. */
  name: string;
  /** Algorithm index, 0..31 (row of ALGORITHM_TABLE). */
  algorithm: number;
  /** Feedback amount, 0..7. */
  feedback: number;
  /** Transpose in semitones, -24..24. */
  transpose: number;
  /** Operator enable bitmask, 0..63. */
  opEnableMask: number;
  pitchEnv: PitchEnv;
  lfo: LfoPatch;
  /**
   * The six operators in ALGORITHM_TABLE column order: index 0 is operator 6
   * and index 5 is operator 1, the same order as a table row.
   */
  operators: [
    OperatorPatch,
    OperatorPatch,
    OperatorPatch,
    OperatorPatch,
    OperatorPatch,
    OperatorPatch,
  ];
}

export type EffectKind =
  'filter' | 'reverb' | 'delay' | 'distortion' | 'chorus' | 'phaser';

export type FilterType = 'lp' | 'bp' | 'hp';
export type ReverbType = 'room' | 'hall' | 'plate';

/** Effects stubs: shapes fixed here, ranges refined by the effects slice. */
export interface FilterEffect {
  on: boolean;
  type: FilterType;
  cutoff: number;
  q: number;
}

export interface ReverbEffect {
  on: boolean;
  type: ReverbType;
  decay: number;
  mix: number;
}

export interface DelayEffect {
  on: boolean;
  decay: number;
  rate: number;
  mix: number;
}

export interface DistortionEffect {
  on: boolean;
  gain: number;
  tone: number;
  level: number;
}

export interface ChorusEffect {
  on: boolean;
  freq: number;
  depth: number;
  mix: number;
}

export interface PhaserEffect {
  on: boolean;
  freq: number;
  depth: number;
  mix: number;
}

/** The six effects in the fixed post-mix order. */
export interface EffectsPatch {
  filter: FilterEffect;
  reverb: ReverbEffect;
  delay: DelayEffect;
  distortion: DistortionEffect;
  chorus: ChorusEffect;
  phaser: PhaserEffect;
}

export type ArpMode =
  'up' | 'down' | 'upDown' | 'downUp' | 'random' | 'played' | 'off';

/** Arpeggiator patch stub. */
export interface ArpPatch {
  mode: ArpMode;
  octave: number;
  gate: number;
  tempo: number;
  swing: boolean;
}

export interface SeqStep {
  /** MIDI note, or null for a rest. */
  note: number | null;
  velocity: number;
}

/** Sequencer pattern: two banks of 16 steps plus the active bank index. */
export interface SeqPatch {
  /** Active bank, 0 or 1. */
  bank: number;
  /** Two banks of sixteen steps each; banks[0] is bank 1, banks[1] is bank 2. */
  banks: [SeqStep[], SeqStep[]];
}

/** One pad of a kit as it crosses the engine boundary (S10, D8/D9). */
export type KitPadWire =
  | { index: number; label: string; kind: 'empty' }
  | { index: number; label: string; kind: 'fm'; patch: Patch }
  | {
      index: number;
      label: string;
      kind: 'sample';
      sampleId: string;
      gain: number;
    };

/** Kit state for the kernel: `on` off leaves every note on the edit patch. */
export interface KitPatch {
  on: boolean;
  id: string | null;
  pads: readonly KitPadWire[];
}

/**
 * Events that drive the engine, each stamped with a sample frame.
 * `sustain.value` is 0 when the pedal is released and non-zero (the CC64
 * value, 1..127) while it is held. `pitchBend.semitones` is the channel bend
 * in semitones (0 = no bend, positive = sharp). `modWheel.value` is the CC1
 * value, 0..127.
 */
export type EngineEvent =
  | { type: 'noteOn'; frame: number; note: number; velocity: number }
  | { type: 'noteOff'; frame: number; note: number }
  | { type: 'sustain'; frame: number; value: number }
  | { type: 'pitchBend'; frame: number; semitones: number }
  | { type: 'modWheel'; frame: number; value: number }
  | { type: 'setPatch'; frame: number; patch: Patch }
  | { type: 'setEffects'; frame: number; effects: EffectsPatch }
  | { type: 'arp'; frame: number; arp: ArpPatch }
  | { type: 'seq'; frame: number; seq: SeqPatch }
  | { type: 'transport'; frame: number; running: boolean }
  | { type: 'setKit'; frame: number; kit: KitPatch | null }
  | {
      type: 'sampleLoad';
      frame: number;
      id: string;
      pcm: Float32Array;
      sampleRate: number;
    }
  | {
      type: 'samplePlay';
      frame: number;
      id: string;
      velocity: number;
      gain?: number;
    };
