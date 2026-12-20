// State store for fm1-web: the edit buffer, the selected preset slot and
// operator, the current LCD page, the user preset bank and the global
// settings. Pure TypeScript: no React, no DOM, no Math.random, no
// localStorage (storage lives in persistence.ts).

import type {
  ArpMode,
  ArpPatch,
  ChorusEffect,
  DelayEffect,
  DistortionEffect,
  EffectsPatch,
  FilterEffect,
  FilterType,
  KitPadWire,
  KitPatch,
  LfoPatch,
  OperatorPatch,
  Patch,
  PhaserEffect,
  PitchEnv,
  ReverbEffect,
  ReverbType,
  SeqPatch,
  SeqStep,
} from '../engine/types.ts';
import { ARP_MODES } from '../engine/arp.ts';
import { SEQ_BANKS, SEQ_STEPS } from '../engine/seq.ts';
import { DRUM_KITS, KIT_PAD_COUNT } from '../engine/drums.ts';
import { clampPatch, defaultPatch } from '../engine/patch.ts';
import { PRESETS } from '../engine/presets/index.ts';
import type { SampleMeta } from './samples.ts';

/** The ten LCD pages. */
export type PageId =
  | 'HOME'
  | 'ALGORITHM'
  | 'ENV'
  | 'LFO'
  | 'FX'
  | 'GLO'
  | 'ARP'
  | 'KIT'
  | 'SEQ'
  | 'PRESETS';

/** Page ids in navigation order. */
export const PAGES: readonly PageId[] = [
  'HOME',
  'ALGORITHM',
  'ENV',
  'LFO',
  'FX',
  'GLO',
  'ARP',
  'KIT',
  'SEQ',
  'PRESETS',
];

/** MIDI channels 1..16 as a literal union. */
export type ChannelNumber =
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16;

/** Global MIDI receive channel: 'all' or one channel 1..16. */
export type MidiChannel = 'all' | ChannelNumber;

/** Six operators, in ALGORITHM_TABLE column order. */
export const OPERATOR_COUNT = 6;
/** Number of clean-room preset slots (8 banks of 32, 256 total). */
export const PRESET_SLOT_COUNT = PRESETS.length;

/** Pad range 0..15 (MIDI notes 53..68) and mic-override gain range. */
export const KIT_PAD_MIN = 0;
export const KIT_PAD_MAX = KIT_PAD_COUNT - 1;
export const PAD_GAIN_MIN = 0;
export const PAD_GAIN_MAX = 1;
export const DEFAULT_PAD_GAIN = 1;
/** Default active kit: the first DRUM_KITS entry. */
export const DEFAULT_KIT_ID = DRUM_KITS[0].id;

export const CHANNEL_MIN = 1;
export const CHANNEL_MAX = 16;
export const DEFAULT_MIDI_CHANNEL: MidiChannel = 'all';
export const DEFAULT_EFFECT_CHANNEL = 2;
export const PITCH_BEND_RANGE_MIN = 1;
export const PITCH_BEND_RANGE_MAX = 24;
export const DEFAULT_PITCH_BEND_RANGE = 12;
export const MASTER_LEVEL_MIN = 0.1;
export const MASTER_LEVEL_MAX = 1;
/** 0.4 leaves headroom: presets can peak around 2.5 before the master trim. */
export const DEFAULT_MASTER_LEVEL = 0.4;

export const ARP_OCTAVE_MIN = 1;
export const ARP_OCTAVE_MAX = 4;
export const ARP_GATE_MIN = 0;
export const ARP_GATE_MAX = 100;
export const ARP_TEMPO_MIN = 20;
export const ARP_TEMPO_MAX = 600;
export const SEQ_BANK_MIN = 0;
export const SEQ_BANK_MAX = SEQ_BANKS - 1;
export const SEQ_NOTE_MIN = 0;
export const SEQ_NOTE_MAX = 127;
export const SEQ_VELOCITY_MIN = 1;
export const SEQ_VELOCITY_MAX = 127;
export const SEQ_REST_VELOCITY = 100;

export const EFFECT_CUTOFF_MIN = 0;
export const EFFECT_CUTOFF_MAX = 107;
export const EFFECT_Q_MIN = 0;
export const EFFECT_Q_MAX = 10;
export const EFFECT_PARAM_MIN = 0;
export const EFFECT_PARAM_MAX = 100;

/** The six effects in the fixed post-mix order. */
export const EFFECT_NAMES = [
  'filter',
  'reverb',
  'delay',
  'distortion',
  'chorus',
  'phaser',
] as const;

/** One effect slot name from EffectsPatch. */
export type EffectName = (typeof EFFECT_NAMES)[number];

const FILTER_TYPES: readonly FilterType[] = ['lp', 'bp', 'hp'];
const REVERB_TYPES: readonly ReverbType[] = ['room', 'hall', 'plate'];

/** Global settings: MIDI routing, bend range, master trim, arp and sequencer. */
export interface Settings {
  midiChannel: MidiChannel;
  effectChannel: number;
  pitchBendRange: number;
  masterLevel: number;
  arp: ArpPatch;
  seq: SeqPatch;
}

/** One saved user preset: the slot it overwrites and a copy of the patch. */
export interface UserPreset {
  slot: number;
  name: string;
  patch: Patch;
}

/** Metadata for a stored mic recording; PCM lives in the sample store. */
export type RecordingMeta = SampleMeta;

/** One mic recording assigned over a kit pad. */
export interface PadOverride {
  kitId: string;
  padIndex: number;
  recordingId: string;
  gain: number;
}

/** Drum kit mode: active kit, selected pad and mic overrides. */
export interface KitState {
  on: boolean;
  activeKitId: string;
  padIndex: number;
  overrides: readonly PadOverride[];
}

/** Sequencer transport and edit cursor. */
export interface TransportState {
  playing: boolean;
  recording: boolean;
  cursor: number;
  bank: 0 | 1;
}

export interface StoreState {
  edit: Patch;
  selectedSlot: number;
  /** Selected operator, 0..5 in ALGORITHM_TABLE column order. */
  selectedOperator: number;
  page: PageId;
  dirty: boolean;
  userPresets: UserPreset[];
  settings: Settings;
  effects: EffectsPatch;
  transport: TransportState;
  kit: KitState;
  recordings: readonly RecordingMeta[];
}

/** Partial patch merged over the edit buffer, or an updater function. */
export type EditPatchInput = Partial<Patch> | ((patch: Patch) => Patch);

/** Per-effect partial update, narrowed by the effect slot name. */
export type SetEffectAction = {
  [K in EffectName]: {
    type: 'setEffect';
    name: K;
    value: Partial<EffectsPatch[K]>;
  };
}[EffectName];

export type StoreAction =
  | { type: 'selectPreset'; slot: number }
  | { type: 'setPage'; page: PageId }
  | { type: 'editPatch'; value: EditPatchInput }
  | { type: 'selectOperator'; index: number }
  | { type: 'nextOperator' }
  | { type: 'prevOperator' }
  | { type: 'setAlgorithm'; value: number }
  | { type: 'setFeedback'; value: number }
  | { type: 'saveUserPreset'; slot?: number }
  | { type: 'loadUserPreset'; slot: number }
  | { type: 'setSettings'; value: Partial<Settings> }
  | { type: 'setArp'; value: Partial<ArpPatch> }
  | { type: 'setEffects'; value: Partial<EffectsPatch> }
  | SetEffectAction
  | {
      type: 'setSeqStep';
      index: number;
      note: number | null;
      velocity: number;
    }
  | { type: 'setSeqBank'; bank: number }
  | { type: 'play' }
  | { type: 'stop' }
  | { type: 'togglePlay' }
  | { type: 'toggleRecord' }
  | { type: 'nextStep' }
  | { type: 'prevStep' }
  | { type: 'setCursor'; index: number }
  | { type: 'recordNote'; note: number; velocity: number }
  | { type: 'setSelectedSlot'; slot: number }
  | { type: 'setKitOn'; on: boolean }
  | { type: 'selectKit'; kitId: string }
  | { type: 'selectPad'; padIndex: number }
  | { type: 'addRecording'; recording: RecordingMeta }
  | {
      type: 'assignRecording';
      recordingId: string;
      kitId?: string;
      padIndex?: number;
      gain?: number;
    }
  | { type: 'removeRecording'; id: string };

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function clampIntSetting(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Like clampIntSetting but keeps fractions (filter Q and cutoff are real). */
function clampFloatSetting(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Deep copy of a patch, so saved presets never alias the edit buffer. */
export function clonePatch(patch: Patch): Patch {
  const pitchEnv: PitchEnv = { ...patch.pitchEnv };
  const lfo: LfoPatch = { ...patch.lfo };
  const ops = patch.operators.map((op) => ({ ...op }));
  return {
    name: patch.name,
    algorithm: patch.algorithm,
    feedback: patch.feedback,
    transpose: patch.transpose,
    opEnableMask: patch.opEnableMask,
    pitchEnv,
    lfo,
    operators: [
      ops[0] as OperatorPatch,
      ops[1] as OperatorPatch,
      ops[2] as OperatorPatch,
      ops[3] as OperatorPatch,
      ops[4] as OperatorPatch,
      ops[5] as OperatorPatch,
    ],
  };
}

export function defaultArp(): ArpPatch {
  return { mode: 'off', octave: 1, gate: 50, tempo: 120, swing: false };
}

function emptySeqBank(): SeqStep[] {
  const steps: SeqStep[] = [];
  for (let i = 0; i < SEQ_STEPS; i += 1) {
    steps.push({ note: null, velocity: SEQ_REST_VELOCITY });
  }
  return steps;
}

export function defaultSeq(): SeqPatch {
  return { bank: 0, banks: [emptySeqBank(), emptySeqBank()] };
}

export function defaultTransport(): TransportState {
  return { playing: false, recording: false, cursor: 0, bank: 0 };
}

/** Silent effects chain: all six effects off, identical to the worklet start. */
export function defaultEffects(): EffectsPatch {
  return {
    filter: { on: false, type: 'lp', cutoff: 0, q: 1 },
    reverb: { on: false, type: 'room', decay: 0, mix: 0 },
    delay: { on: false, decay: 0, rate: 0, mix: 0 },
    distortion: { on: false, gain: 0, tone: 0, level: 100 },
    chorus: { on: false, freq: 0, depth: 0, mix: 0 },
    phaser: { on: false, freq: 0, depth: 0, mix: 0 },
  };
}

export function defaultSettings(): Settings {
  return {
    midiChannel: DEFAULT_MIDI_CHANNEL,
    effectChannel: DEFAULT_EFFECT_CHANNEL,
    pitchBendRange: DEFAULT_PITCH_BEND_RANGE,
    masterLevel: DEFAULT_MASTER_LEVEL,
    arp: defaultArp(),
    seq: defaultSeq(),
  };
}

function clampMidiChannel(value: unknown): MidiChannel {
  if (value === 'all') return 'all';
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(
      CHANNEL_MAX,
      Math.max(CHANNEL_MIN, Math.round(value)),
    ) as ChannelNumber;
  }
  return DEFAULT_MIDI_CHANNEL;
}

function clampEffectChannel(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(CHANNEL_MAX, Math.max(CHANNEL_MIN, Math.round(value)));
  }
  return DEFAULT_EFFECT_CHANNEL;
}

function clampPitchBendRange(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(
      PITCH_BEND_RANGE_MAX,
      Math.max(PITCH_BEND_RANGE_MIN, Math.round(value)),
    );
  }
  return DEFAULT_PITCH_BEND_RANGE;
}

function clampMasterLevel(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(MASTER_LEVEL_MAX, Math.max(MASTER_LEVEL_MIN, value));
  }
  return DEFAULT_MASTER_LEVEL;
}

/** Clamp an arpeggiator patch to its ranges; missing or bad fields default. */
export function clampArp(raw: unknown): ArpPatch {
  const defaults = defaultArp();
  if (!isRecord(raw)) return defaults;
  const mode =
    typeof raw.mode === 'string' &&
    (ARP_MODES as readonly string[]).includes(raw.mode)
      ? (raw.mode as ArpMode)
      : defaults.mode;
  return {
    mode,
    octave: clampIntSetting(
      raw.octave,
      ARP_OCTAVE_MIN,
      ARP_OCTAVE_MAX,
      defaults.octave,
    ),
    gate: clampIntSetting(raw.gate, ARP_GATE_MIN, ARP_GATE_MAX, defaults.gate),
    tempo: clampIntSetting(
      raw.tempo,
      ARP_TEMPO_MIN,
      ARP_TEMPO_MAX,
      defaults.tempo,
    ),
    swing: typeof raw.swing === 'boolean' ? raw.swing : defaults.swing,
  };
}

/** Clamp one 16-step bank; missing or malformed steps become rests. */
function clampSeqBank(
  rawBank: unknown,
  fallback: readonly SeqStep[],
): SeqStep[] {
  const rawSteps = Array.isArray(rawBank) ? rawBank : [];
  const steps: SeqStep[] = [];
  for (let i = 0; i < SEQ_STEPS; i += 1) {
    const fallbackStep = fallback[i];
    const rawStep: unknown = rawSteps[i];
    if (isRecord(rawStep)) {
      const note =
        typeof rawStep.note === 'number' && Number.isFinite(rawStep.note)
          ? clampInt(rawStep.note, SEQ_NOTE_MIN, SEQ_NOTE_MAX)
          : null;
      const velocity = clampIntSetting(
        rawStep.velocity,
        SEQ_VELOCITY_MIN,
        SEQ_VELOCITY_MAX,
        fallbackStep.velocity,
      );
      steps.push({ note, velocity });
    } else {
      steps.push({ note: null, velocity: fallbackStep.velocity });
    }
  }
  return steps;
}

/**
 * Clamp a sequencer patch to its ranges; always returns two banks of 16 steps.
 * Older stored payloads held a single `steps` array plus `bank`; that pattern
 * is migrated into the bank named by `bank` so the other bank stays rests.
 */
export function clampSeq(raw: unknown): SeqPatch {
  const defaults = defaultSeq();
  if (!isRecord(raw)) return defaults;
  const bank = clampIntSetting(
    raw.bank,
    SEQ_BANK_MIN,
    SEQ_BANK_MAX,
    defaults.bank,
  );
  const rawBanks = Array.isArray(raw.banks) ? raw.banks : null;
  const banks: [SeqStep[], SeqStep[]] = [
    clampSeqBank(rawBanks?.[0], defaults.banks[0]),
    clampSeqBank(rawBanks?.[1], defaults.banks[1]),
  ];
  if (rawBanks === null && Array.isArray(raw.steps)) {
    const target = bank === 0 ? 0 : 1;
    banks[target] = clampSeqBank(raw.steps, defaults.banks[target]);
  }
  return { bank, banks };
}

function clampFilterEffect(raw: unknown, fallback: FilterEffect): FilterEffect {
  if (!isRecord(raw)) return { ...fallback };
  const type =
    typeof raw.type === 'string' &&
    (FILTER_TYPES as readonly string[]).includes(raw.type)
      ? (raw.type as FilterType)
      : fallback.type;
  return {
    on: typeof raw.on === 'boolean' ? raw.on : fallback.on,
    type,
    cutoff: clampFloatSetting(
      raw.cutoff,
      EFFECT_CUTOFF_MIN,
      EFFECT_CUTOFF_MAX,
      fallback.cutoff,
    ),
    q: clampFloatSetting(raw.q, EFFECT_Q_MIN, EFFECT_Q_MAX, fallback.q),
  };
}

function clampReverbEffect(raw: unknown, fallback: ReverbEffect): ReverbEffect {
  if (!isRecord(raw)) return { ...fallback };
  const type =
    typeof raw.type === 'string' &&
    (REVERB_TYPES as readonly string[]).includes(raw.type)
      ? (raw.type as ReverbType)
      : fallback.type;
  return {
    on: typeof raw.on === 'boolean' ? raw.on : fallback.on,
    type,
    decay: clampFloatSetting(
      raw.decay,
      EFFECT_PARAM_MIN,
      EFFECT_PARAM_MAX,
      fallback.decay,
    ),
    mix: clampFloatSetting(
      raw.mix,
      EFFECT_PARAM_MIN,
      EFFECT_PARAM_MAX,
      fallback.mix,
    ),
  };
}

function clampDelayEffect(raw: unknown, fallback: DelayEffect): DelayEffect {
  if (!isRecord(raw)) return { ...fallback };
  return {
    on: typeof raw.on === 'boolean' ? raw.on : fallback.on,
    decay: clampFloatSetting(
      raw.decay,
      EFFECT_PARAM_MIN,
      EFFECT_PARAM_MAX,
      fallback.decay,
    ),
    rate: clampFloatSetting(
      raw.rate,
      EFFECT_PARAM_MIN,
      EFFECT_PARAM_MAX,
      fallback.rate,
    ),
    mix: clampFloatSetting(
      raw.mix,
      EFFECT_PARAM_MIN,
      EFFECT_PARAM_MAX,
      fallback.mix,
    ),
  };
}

function clampDistortionEffect(
  raw: unknown,
  fallback: DistortionEffect,
): DistortionEffect {
  if (!isRecord(raw)) return { ...fallback };
  return {
    on: typeof raw.on === 'boolean' ? raw.on : fallback.on,
    gain: clampFloatSetting(
      raw.gain,
      EFFECT_PARAM_MIN,
      EFFECT_PARAM_MAX,
      fallback.gain,
    ),
    tone: clampFloatSetting(
      raw.tone,
      EFFECT_PARAM_MIN,
      EFFECT_PARAM_MAX,
      fallback.tone,
    ),
    level: clampFloatSetting(
      raw.level,
      EFFECT_PARAM_MIN,
      EFFECT_PARAM_MAX,
      fallback.level,
    ),
  };
}

function clampChorusEffect(raw: unknown, fallback: ChorusEffect): ChorusEffect {
  if (!isRecord(raw)) return { ...fallback };
  return {
    on: typeof raw.on === 'boolean' ? raw.on : fallback.on,
    freq: clampFloatSetting(
      raw.freq,
      EFFECT_PARAM_MIN,
      EFFECT_PARAM_MAX,
      fallback.freq,
    ),
    depth: clampFloatSetting(
      raw.depth,
      EFFECT_PARAM_MIN,
      EFFECT_PARAM_MAX,
      fallback.depth,
    ),
    mix: clampFloatSetting(
      raw.mix,
      EFFECT_PARAM_MIN,
      EFFECT_PARAM_MAX,
      fallback.mix,
    ),
  };
}

function clampPhaserEffect(raw: unknown, fallback: PhaserEffect): PhaserEffect {
  if (!isRecord(raw)) return { ...fallback };
  return {
    on: typeof raw.on === 'boolean' ? raw.on : fallback.on,
    freq: clampFloatSetting(
      raw.freq,
      EFFECT_PARAM_MIN,
      EFFECT_PARAM_MAX,
      fallback.freq,
    ),
    depth: clampFloatSetting(
      raw.depth,
      EFFECT_PARAM_MIN,
      EFFECT_PARAM_MAX,
      fallback.depth,
    ),
    mix: clampFloatSetting(
      raw.mix,
      EFFECT_PARAM_MIN,
      EFFECT_PARAM_MAX,
      fallback.mix,
    ),
  };
}

/**
 * Merge a partial effects value over `base` and clamp every field. Missing or
 * bad fields keep the `base` value; `on` and type unions only accept valid
 * literals.
 */
export function mergeEffects(base: EffectsPatch, raw: unknown): EffectsPatch {
  const incoming = isRecord(raw) ? raw : {};
  return {
    filter: clampFilterEffect(incoming.filter, base.filter),
    reverb: clampReverbEffect(incoming.reverb, base.reverb),
    delay: clampDelayEffect(incoming.delay, base.delay),
    distortion: clampDistortionEffect(incoming.distortion, base.distortion),
    chorus: clampChorusEffect(incoming.chorus, base.chorus),
    phaser: clampPhaserEffect(incoming.phaser, base.phaser),
  };
}

/** Clamp a stored effects patch; bad or missing fields fall back to defaults. */
export function clampEffects(raw: unknown): EffectsPatch {
  return mergeEffects(defaultEffects(), raw);
}

/** Clamp every settings field to its range; bad fields fall back to defaults. */
export function clampSettings(raw: unknown): Settings {
  const defaults = defaultSettings();
  if (!isRecord(raw)) return defaults;
  return {
    midiChannel: clampMidiChannel(raw.midiChannel),
    effectChannel: clampEffectChannel(raw.effectChannel),
    pitchBendRange: clampPitchBendRange(raw.pitchBendRange),
    masterLevel: clampMasterLevel(raw.masterLevel),
    arp: clampArp(raw.arp),
    seq: clampSeq(raw.seq),
  };
}

/** Clamp a preset slot to 0..PRESET_SLOT_COUNT-1; non-finite becomes 0. */
export function clampPresetSlot(slot: number): number {
  if (!Number.isFinite(slot)) return 0;
  return clampInt(slot, 0, PRESET_SLOT_COUNT - 1);
}

/** True when a kit id matches one of the engine's DRUM_KITS. */
export function isKnownKitId(id: unknown): id is string {
  return typeof id === 'string' && DRUM_KITS.some((kit) => kit.id === id);
}

/** Default kit state: off, first DRUM_KITS id, pad 0, no overrides. */
export function defaultKit(): KitState {
  return { on: false, activeKitId: DEFAULT_KIT_ID, padIndex: 0, overrides: [] };
}

/** Clamp a pad index to 0..15; non-finite values become `fallback`. */
export function clampPadIndex(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return clampInt(value, KIT_PAD_MIN, KIT_PAD_MAX);
}

function clampPadGain(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_PAD_GAIN;
  }
  return Math.min(PAD_GAIN_MAX, Math.max(PAD_GAIN_MIN, value));
}

/**
 * Validate recording metadata and strip unknown fields (including any pcm
 * array); returns null when the record is unusable.
 */
export function clampRecordingMeta(raw: unknown): RecordingMeta | null {
  if (!isRecord(raw)) return null;
  const { id, name, sampleRate, durationMs, frames } = raw;
  if (typeof id !== 'string' || id.length === 0) return null;
  if (typeof name !== 'string') return null;
  if (
    typeof sampleRate !== 'number' ||
    !Number.isFinite(sampleRate) ||
    sampleRate <= 0
  ) {
    return null;
  }
  if (typeof frames !== 'number' || !Number.isFinite(frames) || frames < 0) {
    return null;
  }
  const duration =
    typeof durationMs === 'number' &&
    Number.isFinite(durationMs) &&
    durationMs >= 0
      ? durationMs
      : (frames / sampleRate) * 1000;
  return {
    id,
    name,
    sampleRate,
    durationMs: duration,
    frames: Math.round(frames),
  };
}

/** Copy a preset into a plain Patch (drops the preset category field). */
function presetPatch(preset: Patch): Patch {
  return clonePatch(preset);
}

export function createInitialState(): StoreState {
  return {
    edit: defaultPatch(),
    selectedSlot: 0,
    selectedOperator: 0,
    page: 'HOME',
    dirty: false,
    userPresets: [],
    settings: defaultSettings(),
    effects: defaultEffects(),
    transport: defaultTransport(),
    kit: defaultKit(),
    recordings: [],
  };
}

/** Pure reducer: returns a new state object, never mutates the input. */
export function reduce(state: StoreState, action: StoreAction): StoreState {
  switch (action.type) {
    case 'selectPreset': {
      if (
        !Number.isInteger(action.slot) ||
        action.slot < 0 ||
        action.slot >= PRESETS.length
      ) {
        return state;
      }
      const saved = state.userPresets.find((p) => p.slot === action.slot);
      if (saved !== undefined) {
        return {
          ...state,
          edit: clonePatch(saved.patch),
          selectedSlot: action.slot,
          dirty: false,
        };
      }
      const preset = PRESETS[action.slot];
      return {
        ...state,
        edit: presetPatch(preset),
        selectedSlot: action.slot,
        dirty: false,
      };
    }

    case 'setPage': {
      if (!PAGES.includes(action.page)) return state;
      return { ...state, page: action.page };
    }

    case 'editPatch': {
      const merged =
        typeof action.value === 'function'
          ? action.value(clonePatch(state.edit))
          : { ...state.edit, ...action.value };
      return { ...state, edit: clampPatch(merged), dirty: true };
    }

    case 'selectOperator': {
      return {
        ...state,
        selectedOperator: clampInt(action.index, 0, OPERATOR_COUNT - 1),
      };
    }

    case 'nextOperator': {
      return {
        ...state,
        selectedOperator: (state.selectedOperator + 1) % OPERATOR_COUNT,
      };
    }

    case 'prevOperator': {
      return {
        ...state,
        selectedOperator:
          (state.selectedOperator + OPERATOR_COUNT - 1) % OPERATOR_COUNT,
      };
    }

    case 'setAlgorithm': {
      return reduce(state, {
        type: 'editPatch',
        value: { algorithm: clampInt(action.value, 0, 31) },
      });
    }

    case 'setFeedback': {
      return reduce(state, {
        type: 'editPatch',
        value: { feedback: clampInt(action.value, 0, 7) },
      });
    }

    case 'saveUserPreset': {
      const slot = clampPresetSlot(
        action.slot === undefined ? state.selectedSlot : action.slot,
      );
      const patch = clonePatch(state.edit);
      const entry: UserPreset = { slot, name: patch.name, patch };
      const userPresets = [
        ...state.userPresets.filter((saved) => saved.slot !== slot),
        entry,
      ];
      return { ...state, userPresets, selectedSlot: slot, dirty: false };
    }

    case 'loadUserPreset': {
      const saved = state.userPresets.find((p) => p.slot === action.slot);
      if (saved === undefined) return state;
      return {
        ...state,
        edit: clonePatch(saved.patch),
        selectedSlot: saved.slot,
        dirty: false,
      };
    }

    case 'setSettings': {
      const settings = clampSettings({ ...state.settings, ...action.value });
      const bank: 0 | 1 = settings.seq.bank === 0 ? 0 : 1;
      return {
        ...state,
        settings,
        transport: { ...state.transport, bank },
      };
    }

    case 'setArp': {
      return {
        ...state,
        settings: {
          ...state.settings,
          arp: clampArp({ ...state.settings.arp, ...action.value }),
        },
      };
    }

    case 'setSeqStep': {
      if (!Number.isInteger(action.index) || action.index < 0 || action.index >= SEQ_STEPS) {
        return state;
      }
      const note =
        action.note === null || !Number.isFinite(action.note)
          ? null
          : clampInt(action.note, SEQ_NOTE_MIN, SEQ_NOTE_MAX);
      const velocity = clampInt(
        action.velocity,
        SEQ_VELOCITY_MIN,
        SEQ_VELOCITY_MAX,
      );
      const activeBank = state.settings.seq.bank === 0 ? 0 : 1;
      const nextBanks: [SeqStep[], SeqStep[]] = [
        state.settings.seq.banks[0],
        state.settings.seq.banks[1],
      ];
      nextBanks[activeBank] = nextBanks[activeBank].map((step, i) =>
        i === action.index ? { note, velocity } : step,
      );
      return {
        ...state,
        settings: {
          ...state.settings,
          seq: { ...state.settings.seq, banks: nextBanks },
        },
      };
    }

    case 'setSeqBank': {
      const bank: 0 | 1 =
        clampInt(action.bank, SEQ_BANK_MIN, SEQ_BANK_MAX) === 0 ? 0 : 1;
      return {
        ...state,
        transport: { ...state.transport, bank },
        settings: {
          ...state.settings,
          seq: {
            ...state.settings.seq,
            bank,
          },
        },
      };
    }

    case 'play': {
      if (state.transport.playing) return state;
      return { ...state, transport: { ...state.transport, playing: true } };
    }

    case 'stop': {
      if (!state.transport.playing) return state;
      return { ...state, transport: { ...state.transport, playing: false } };
    }

    case 'togglePlay': {
      return {
        ...state,
        transport: {
          ...state.transport,
          playing: !state.transport.playing,
        },
      };
    }

    case 'toggleRecord': {
      return {
        ...state,
        transport: {
          ...state.transport,
          recording: !state.transport.recording,
        },
      };
    }

    case 'nextStep': {
      return {
        ...state,
        transport: {
          ...state.transport,
          cursor: (state.transport.cursor + 1) % SEQ_STEPS,
        },
      };
    }

    case 'prevStep': {
      return {
        ...state,
        transport: {
          ...state.transport,
          cursor: (state.transport.cursor + SEQ_STEPS - 1) % SEQ_STEPS,
        },
      };
    }

    case 'setCursor': {
      const cursor = clampInt(action.index, 0, SEQ_STEPS - 1);
      if (cursor === state.transport.cursor) return state;
      return { ...state, transport: { ...state.transport, cursor } };
    }

    case 'recordNote': {
      const index = state.transport.cursor;
      const written = reduce(state, {
        type: 'setSeqStep',
        index,
        note: action.note,
        velocity: action.velocity,
      });
      return {
        ...written,
        transport: {
          ...written.transport,
          cursor: (index + 1) % SEQ_STEPS,
        },
      };
    }

    case 'setEffects': {
      return { ...state, effects: mergeEffects(state.effects, action.value) };
    }

    case 'setEffect': {
      if (!EFFECT_NAMES.includes(action.name)) return state;
      return {
        ...state,
        effects: mergeEffects(state.effects, {
          [action.name]: action.value,
        }),
      };
    }

    case 'setSelectedSlot': {
      return { ...state, selectedSlot: clampPresetSlot(action.slot) };
    }

    case 'setKitOn': {
      if (state.kit.on === action.on) return state;
      return { ...state, kit: { ...state.kit, on: action.on } };
    }

    case 'selectKit': {
      if (!isKnownKitId(action.kitId)) return state;
      if (state.kit.activeKitId === action.kitId) return state;
      return { ...state, kit: { ...state.kit, activeKitId: action.kitId } };
    }

    case 'selectPad': {
      const padIndex = clampPadIndex(action.padIndex);
      if (padIndex === state.kit.padIndex) return state;
      return { ...state, kit: { ...state.kit, padIndex } };
    }

    case 'addRecording': {
      const meta = clampRecordingMeta(action.recording);
      if (meta === null) return state;
      const exists = state.recordings.some((rec) => rec.id === meta.id);
      const recordings = exists
        ? state.recordings.map((rec) => (rec.id === meta.id ? meta : rec))
        : [...state.recordings, meta];
      return { ...state, recordings };
    }

    case 'assignRecording': {
      const kitId = action.kitId ?? state.kit.activeKitId;
      if (!isKnownKitId(kitId)) return state;
      if (!state.recordings.some((rec) => rec.id === action.recordingId)) {
        return state;
      }
      const padIndex = clampPadIndex(action.padIndex ?? state.kit.padIndex);
      const override: PadOverride = {
        kitId,
        padIndex,
        recordingId: action.recordingId,
        gain: clampPadGain(action.gain),
      };
      const overrides = state.kit.overrides.filter(
        (existing) =>
          !(existing.kitId === kitId && existing.padIndex === padIndex),
      );
      overrides.push(override);
      return { ...state, kit: { ...state.kit, overrides } };
    }

    case 'removeRecording': {
      if (!state.recordings.some((rec) => rec.id === action.id)) return state;
      return {
        ...state,
        recordings: state.recordings.filter((rec) => rec.id !== action.id),
        kit: {
          ...state.kit,
          overrides: state.kit.overrides.filter(
            (override) => override.recordingId !== action.id,
          ),
        },
      };
    }

    default:
      return state;
  }
}

function kitForId(id: string) {
  return DRUM_KITS.find((kit) => kit.id === id) ?? DRUM_KITS[0];
}

/**
 * Build the kernel KitPatch for the current state, or null when kit mode is
 * off. Pads come from DRUM_KITS; a pad with a valid mic override becomes a
 * sample pad with id `rec-<recordingId>`. `hasSample` lets the caller keep
 * the underlying kit pad when the override's PCM is not loaded yet, so the
 * pad still plays the kit's own sound instead of going silent.
 */
export function kitPatchForState(
  state: StoreState,
  hasSample?: (sampleId: string) => boolean,
): KitPatch | null {
  if (!state.kit.on) return null;
  const kit = kitForId(state.kit.activeKitId);
  const recordingIds = new Set(state.recordings.map((rec) => rec.id));
  const pads: KitPadWire[] = kit.pads.map((pad) => {
    const override = state.kit.overrides.find(
      (candidate) =>
        candidate.kitId === kit.id && candidate.padIndex === pad.index,
    );
    if (override !== undefined && recordingIds.has(override.recordingId)) {
      const sampleId = `rec-${override.recordingId}`;
      if (hasSample === undefined || hasSample(sampleId)) {
        return {
          index: pad.index,
          label: pad.label,
          kind: 'sample',
          sampleId,
          gain: override.gain,
        };
      }
      // PCM for the override is not loaded: fall through to the underlying
      // kit pad so the pad still plays instead of being silent.
    }
    if (pad.kind === 'fm') {
      return { index: pad.index, label: pad.label, kind: 'fm', patch: pad.patch };
    }
    if (pad.kind === 'sample') {
      return {
        index: pad.index,
        label: pad.label,
        kind: 'sample',
        sampleId: pad.sampleId,
        gain: pad.gain,
      };
    }
    return { index: pad.index, label: pad.label, kind: 'empty' };
  });
  return { on: true, id: kit.id, pads };
}

export type Listener = (state: StoreState) => void;

export interface Store {
  getState(): StoreState;
  dispatch(action: StoreAction): void;
  subscribe(listener: Listener): () => void;
}

/** Create a store over `reduce`; subscribers fire on every state change. */
export function createStore(initial: StoreState = createInitialState()): Store {
  let state = initial;
  const listeners = new Set<Listener>();
  return {
    getState(): StoreState {
      return state;
    },
    dispatch(action: StoreAction): void {
      const next = reduce(state, action);
      if (next === state) return;
      state = next;
      for (const listener of [...listeners]) listener(state);
    },
    subscribe(listener: Listener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
