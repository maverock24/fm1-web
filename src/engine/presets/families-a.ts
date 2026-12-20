// Clean-room preset families A: basses, leads, keys and pads, 16 variations
// each. Every patch here is original sound design written for fm1-web; no
// data is copied from the factory bank, Dexed or any M-VAVE material.
//
// The patch builders (`op`, `makePatch`) and the envelope shorthand live here
// and are imported by families-b.ts so the two family files share one shape.
//
// Column order is ALGORITHM_TABLE order: index 0 is operator 6, index 5 is
// operator 1. `opEnableMask` is derived from the operators a patch supplies:
// an omitted column is masked off and carries a silent zero-level operator.

import type { LfoPatch, OperatorPatch, PitchEnv } from '../types.ts';
import type { Preset, PresetCategory } from './index.ts';

/** Operator EG as [r1, r2, r3, r4, l1, l2, l3, l4]. */
export type Eg8 = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface PatchOptions {
  transpose?: number;
  pitchEnv?: Partial<PitchEnv>;
  lfo?: Partial<LfoPatch>;
}

/** Build one operator: ratio oscillator, EG tuple, optional overrides. */
export function op(
  coarse: number,
  fine: number,
  outputLevel: number,
  eg: Eg8,
  extra: Partial<OperatorPatch> = {},
): OperatorPatch {
  return {
    r1: eg[0],
    r2: eg[1],
    r3: eg[2],
    r4: eg[3],
    l1: eg[4],
    l2: eg[5],
    l3: eg[6],
    l4: eg[7],
    krs: 0,
    velSens: 0,
    keyScaling: 0,
    mode: 'ratio',
    coarse,
    fine,
    detune: 0,
    outputLevel,
    ...extra,
  };
}

/** Silent operator used for columns a patch leaves unused. */
function offOp(): OperatorPatch {
  return op(1, 0, 0, [99, 99, 99, 99, 0, 0, 0, 0]);
}

const NEUTRAL_PITCH: PitchEnv = {
  r1: 99,
  r2: 99,
  r3: 99,
  r4: 99,
  l1: 50,
  l2: 50,
  l3: 50,
  l4: 50,
};

const NO_LFO: LfoPatch = {
  speed: 35,
  delay: 0,
  pmd: 0,
  amd: 0,
  waveform: 0,
  sync: true,
  keySync: true,
};

/**
 * Assemble one preset. Operators are listed in ALGORITHM_TABLE column order
 * with `undefined` for unused columns; the enable mask marks every supplied
 * column. Global fields default to neutral and can be overridden.
 */
export function makePatch(
  name: string,
  category: PresetCategory,
  algorithm: number,
  feedback: number,
  operators: readonly (OperatorPatch | undefined)[],
  options: PatchOptions = {},
): Preset {
  if (operators.length > 6) {
    throw new RangeError(
      `${name}: at most 6 operators, got ${operators.length}`,
    );
  }
  const ops: OperatorPatch[] = [];
  let mask = 0;
  for (let k = 0; k < 6; k++) {
    const o = operators[k];
    if (o === undefined) {
      ops.push(offOp());
    } else {
      ops.push(o);
      mask |= 1 << k;
    }
  }
  return {
    name,
    category,
    algorithm,
    feedback,
    transpose: options.transpose ?? 0,
    opEnableMask: mask,
    pitchEnv: { ...NEUTRAL_PITCH, ...options.pitchEnv },
    lfo: { ...NO_LFO, ...options.lfo },
    operators: [ops[0], ops[1], ops[2], ops[3], ops[4], ops[5]],
  };
}

// Bass envelopes.
const BASS_SOLID: Eg8 = [99, 96, 90, 84, 99, 96, 92, 0];
const BASS_PUNCH: Eg8 = [99, 88, 78, 84, 99, 80, 58, 0];
const BASS_GRIT: Eg8 = [99, 84, 76, 80, 99, 84, 66, 0];
const BASS_SUB: Eg8 = [99, 90, 82, 78, 99, 88, 74, 0];
const MOD_SNAP: Eg8 = [99, 76, 66, 74, 99, 64, 40, 0];
const MOD_SOFT: Eg8 = [99, 84, 76, 80, 99, 78, 56, 0];

// Lead envelopes.
const LEAD_SING: Eg8 = [99, 94, 90, 86, 99, 96, 92, 0];
const LEAD_VIB: Eg8 = [96, 88, 82, 84, 92, 92, 86, 0];

// Key envelopes.
const KEY_TINE: Eg8 = [99, 74, 64, 72, 99, 56, 28, 0];
const KEY_BELL: Eg8 = [99, 68, 58, 68, 99, 62, 36, 0];
const KEY_HOLD: Eg8 = [99, 92, 86, 84, 99, 90, 82, 0];
const KEY_PLUCK: Eg8 = [99, 80, 68, 76, 99, 46, 18, 0];

// Pad envelopes.
const PAD_OPEN: Eg8 = [62, 90, 90, 70, 92, 99, 95, 0];
const PAD_DRIFT: Eg8 = [56, 86, 88, 62, 90, 99, 96, 0];
const PAD_SOFT: Eg8 = [68, 92, 92, 74, 94, 99, 96, 0];
const PAD_MOD: Eg8 = [64, 88, 88, 68, 88, 98, 92, 0];

// ---------------------------------------------------------------------------
// Basses: 16 low-register patches, mostly transposed down an octave, with
// short-to-medium envelopes, feedback growl and stacked 2-op or 4-op chains.
// ---------------------------------------------------------------------------

export const BASSES: readonly Preset[] = [
  makePatch(
    'SUB GLASS',
    'basses',
    0,
    4,
    [
      op(1, 0, 78, BASS_GRIT, { detune: -3, velSens: 2 }),
      op(2, 0, 64, MOD_SNAP, { detune: 2, velSens: 3 }),
      undefined,
      op(1, 0, 97, BASS_SOLID, { velSens: 2, krs: 2 }),
      op(0, 50, 72, MOD_SOFT, { detune: 1, velSens: 2 }),
      op(1, 0, 90, BASS_SUB, { detune: 1, velSens: 2 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'COPPER SUB',
    'basses',
    1,
    5,
    [
      op(1, 0, 70, BASS_GRIT, { detune: -2, velSens: 2 }),
      undefined,
      undefined,
      op(2, 0, 84, BASS_SUB, { detune: -1, velSens: 2 }),
      op(1, 0, 80, BASS_GRIT, { detune: 1, velSens: 3 }),
      op(1, 0, 96, BASS_SOLID, { velSens: 2, krs: 2 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'MOSS BASS',
    'basses',
    2,
    3,
    [
      op(1, 0, 76, BASS_SUB, { velSens: 2 }),
      undefined,
      op(1, 0, 96, BASS_SOLID, { velSens: 2, krs: 3 }),
      op(2, 0, 70, MOD_SOFT, { detune: 2 }),
      undefined,
      op(1, 0, 88, BASS_PUNCH, { detune: -1, velSens: 3 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'DEEP TAR',
    'basses',
    4,
    4,
    [
      op(1, 0, 82, BASS_GRIT, { detune: -2, velSens: 2 }),
      op(1, 0, 96, BASS_SOLID, { detune: 1, velSens: 2 }),
      op(3, 0, 74, MOD_SNAP, { detune: 1, velSens: 3 }),
      op(1, 0, 84, BASS_PUNCH, { detune: -1, velSens: 2 }),
      op(0, 50, 68, MOD_SOFT, { velSens: 2 }),
      op(1, 0, 90, BASS_SUB, { detune: 2, velSens: 2 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'ROOT GROWL',
    'basses',
    5,
    6,
    [
      op(1, 0, 86, BASS_GRIT, { detune: -1, velSens: 3, krs: 1 }),
      op(1, 0, 96, BASS_SOLID, { detune: 1, velSens: 2 }),
      op(2, 0, 66, MOD_SNAP, {}),
      op(1, 0, 78, BASS_PUNCH, { detune: -2, velSens: 2 }),
      undefined,
      undefined,
    ],
    { transpose: -12 },
  ),
  makePatch(
    'IRON WOOL',
    'basses',
    6,
    2,
    [
      op(1, 0, 74, BASS_GRIT, { detune: 1, velSens: 2 }),
      undefined,
      op(0, 50, 70, MOD_SOFT, { detune: -2, velSens: 2 }),
      op(1, 0, 96, BASS_SOLID, { velSens: 2, krs: 2 }),
      op(2, 0, 68, MOD_SNAP, { detune: 2 }),
      op(1, 0, 88, BASS_SUB, { detune: -1, velSens: 2 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'FURNACE',
    'basses',
    7,
    4,
    [
      op(1, 0, 72, BASS_GRIT, {}),
      op(1, 0, 60, MOD_SNAP, {}),
      op(1, 0, 84, BASS_GRIT, { detune: 2, velSens: 3 }),
      op(1, 0, 97, BASS_PUNCH, { velSens: 2, krs: 3 }),
      op(0, 50, 66, MOD_SOFT, { detune: -2 }),
      op(1, 0, 86, BASS_SUB, { detune: 1, velSens: 2 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'PITCH PINE',
    'basses',
    8,
    5,
    [
      op(2, 0, 78, BASS_GRIT, { detune: -1 }),
      undefined,
      op(1, 0, 66, MOD_SNAP, { detune: 2, velSens: 3 }),
      op(1, 0, 94, BASS_SOLID, { velSens: 2 }),
      op(1, 0, 84, BASS_GRIT, { detune: 1, velSens: 2 }),
      op(1, 0, 92, BASS_PUNCH, { detune: -1, velSens: 2 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'MUD HONEY',
    'basses',
    9,
    4,
    [
      op(1, 0, 74, BASS_SUB, { detune: -2 }),
      op(0, 50, 68, MOD_SOFT, { detune: 2 }),
      op(1, 0, 86, BASS_PUNCH, { velSens: 2 }),
      op(1, 0, 82, BASS_GRIT, { detune: 1, velSens: 3 }),
      op(2, 0, 62, MOD_SNAP, {}),
      op(1, 0, 96, BASS_SOLID, { detune: -1, velSens: 2, krs: 2 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'RUMBLE',
    'basses',
    10,
    5,
    [
      op(1, 0, 86, BASS_GRIT, { detune: -2, velSens: 3 }),
      op(0, 50, 72, MOD_SOFT, {}),
      op(1, 0, 97, BASS_SOLID, { detune: 1, velSens: 2 }),
      op(2, 0, 68, MOD_SNAP, { detune: 2 }),
      op(1, 0, 56, MOD_SOFT, {}),
      op(1, 0, 88, BASS_SUB, { detune: -1, velSens: 2 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'CELLAR',
    'basses',
    11,
    5,
    [
      op(1, 0, 78, BASS_GRIT, {}),
      op(2, 0, 64, MOD_SNAP, { detune: 2 }),
      undefined,
      op(1, 0, 95, BASS_PUNCH, { velSens: 2, krs: 2 }),
      op(1, 0, 80, BASS_SUB, { detune: 1, velSens: 3 }),
      op(1, 0, 90, BASS_SOLID, { detune: -2, velSens: 2 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'ANCHOR',
    'basses',
    12,
    4,
    [
      op(1, 0, 84, BASS_GRIT, { detune: -1, velSens: 3 }),
      undefined,
      op(1, 0, 70, MOD_SOFT, { detune: 2 }),
      op(1, 0, 96, BASS_SOLID, { velSens: 2, krs: 3 }),
      op(3, 0, 66, MOD_SNAP, {}),
      op(1, 0, 88, BASS_PUNCH, { detune: 1, velSens: 2 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'WET CLAY',
    'basses',
    13,
    4,
    [
      op(1, 0, 80, BASS_GRIT, { detune: -2, velSens: 2 }),
      op(0, 50, 70, MOD_SOFT, { detune: 1 }),
      op(2, 0, 58, MOD_SNAP, {}),
      op(1, 0, 95, BASS_PUNCH, { velSens: 2 }),
      undefined,
      op(1, 0, 90, BASS_SOLID, { detune: 2, velSens: 2 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'BRINE',
    'basses',
    14,
    6,
    [
      op(1, 0, 76, BASS_GRIT, {}),
      op(2, 0, 66, MOD_SNAP, { detune: 2, velSens: 3 }),
      undefined,
      op(1, 0, 94, BASS_SOLID, { velSens: 2 }),
      op(1, 0, 88, BASS_GRIT, { detune: -1, velSens: 3 }),
      op(1, 0, 92, BASS_PUNCH, { detune: 1, velSens: 2 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'SLAG',
    'basses',
    18,
    3,
    [
      op(1, 0, 82, BASS_GRIT, { detune: -2, velSens: 2 }),
      op(1, 0, 94, BASS_SOLID, { velSens: 2, krs: 2 }),
      op(2, 0, 80, BASS_PUNCH, { detune: 1, velSens: 2 }),
      op(0, 50, 70, MOD_SOFT, { detune: 2 }),
      undefined,
      op(1, 0, 88, BASS_SUB, { detune: -1, velSens: 2 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'GRAVEL SUB',
    'basses',
    19,
    4,
    [
      op(2, 0, 76, BASS_GRIT, { detune: -1 }),
      undefined,
      op(1, 0, 95, BASS_PUNCH, { velSens: 2 }),
      op(1, 0, 86, BASS_GRIT, { detune: 1, velSens: 3 }),
      op(1, 0, 90, BASS_SOLID, { detune: -2, velSens: 2 }),
      op(0, 50, 84, BASS_SUB, { velSens: 2 }),
    ],
    { transpose: -12 },
  ),
];

// ---------------------------------------------------------------------------
// Leads: 16 singing patches, bright stacks with sustained carriers, some with
// delayed vibrato or shimmer from the LFO. Algorithms 1, 3, 5, 7, 9, 11, 13,
// 14, 15, 16, 17, 20, 21, 23 and 25.
// ---------------------------------------------------------------------------

export const LEADS: readonly Preset[] = [
  makePatch(
    'WIRE SONG',
    'leads',
    3,
    5,
    [
      op(1, 0, 80, LEAD_SING, { detune: -1, velSens: 3 }),
      op(2, 0, 68, MOD_SOFT, { detune: 2 }),
      op(1, 0, 95, LEAD_SING, { velSens: 3, krs: 2 }),
      undefined,
      op(1, 0, 64, MOD_SOFT, { detune: -2 }),
      op(1, 0, 88, LEAD_VIB, { detune: 1, velSens: 3 }),
    ],
    { lfo: { speed: 48, delay: 20, pmd: 12, waveform: 0 } },
  ),
  makePatch(
    'TIN FLUTE',
    'leads',
    1,
    3,
    [
      op(2, 0, 64, MOD_SOFT, { detune: 2, keyScaling: 20 }),
      undefined,
      undefined,
      op(1, 0, 90, LEAD_VIB, { velSens: 3, krs: 2 }),
      op(1, 0, 78, LEAD_SING, { detune: -1, velSens: 3 }),
      op(1, 0, 95, LEAD_SING, { detune: 1, velSens: 2 }),
    ],
    {
      transpose: 12,
      lfo: { speed: 40, delay: 28, pmd: 18, amd: 6, waveform: 4 },
    },
  ),
  makePatch(
    'NEEDLE',
    'leads',
    5,
    6,
    [
      op(1, 0, 84, LEAD_SING, { detune: -2, velSens: 4 }),
      op(1, 0, 96, LEAD_SING, { velSens: 3, krs: 3 }),
      op(3, 0, 70, MOD_SOFT, { detune: 1 }),
      op(1, 0, 82, LEAD_VIB, { detune: 1, velSens: 3 }),
      op(2, 0, 66, MOD_SNAP, { detune: 2 }),
      op(1, 0, 86, LEAD_SING, { detune: -1, velSens: 3 }),
    ],
    { lfo: { speed: 52, delay: 16, pmd: 14, waveform: 0 } },
  ),
  makePatch(
    'GLASS REED',
    'leads',
    7,
    4,
    [
      op(1, 0, 70, LEAD_SING, {}),
      op(2, 0, 62, MOD_SOFT, { detune: 2 }),
      op(1, 0, 82, LEAD_VIB, { detune: -1, velSens: 3 }),
      op(1, 0, 95, LEAD_SING, { velSens: 3, krs: 2 }),
      op(3, 0, 68, MOD_SOFT, { detune: 1 }),
      op(1, 0, 88, LEAD_VIB, { detune: 1, velSens: 2 }),
    ],
    { lfo: { speed: 44, delay: 30, pmd: 10, waveform: 4 } },
  ),
  makePatch(
    'MASK LIGHT',
    'leads',
    9,
    3,
    [
      op(1, 0, 74, LEAD_SING, {}),
      op(0, 50, 66, MOD_SOFT, { detune: 2 }),
      op(1, 0, 90, LEAD_VIB, { velSens: 3 }),
      op(1, 0, 80, LEAD_SING, { detune: -1, velSens: 3 }),
      op(2, 0, 64, MOD_SNAP, {}),
      op(1, 0, 94, LEAD_SING, { detune: 1, velSens: 2, krs: 2 }),
    ],
    { transpose: 12, lfo: { speed: 50, delay: 18, pmd: 12, waveform: 0 } },
  ),
  makePatch(
    'SOLAR WHIP',
    'leads',
    11,
    5,
    [
      op(2, 0, 78, LEAD_SING, { detune: -1 }),
      op(1, 0, 66, MOD_SNAP, {}),
      op(3, 0, 58, MOD_SOFT, { detune: 2 }),
      op(1, 0, 95, LEAD_SING, { velSens: 4, krs: 3 }),
      op(1, 0, 88, LEAD_VIB, { detune: 2, velSens: 3 }),
      op(1, 0, 90, LEAD_SING, { detune: -2, velSens: 3 }),
    ],
    { lfo: { speed: 58, delay: 12, pmd: 10, waveform: 3 } },
  ),
  makePatch(
    'FENNEL',
    'leads',
    13,
    3,
    [
      op(1, 0, 74, LEAD_VIB, { detune: -1, velSens: 2 }),
      op(2, 0, 70, MOD_SOFT, { detune: 1 }),
      op(1, 0, 60, MOD_SOFT, {}),
      op(1, 0, 92, LEAD_SING, { velSens: 3, krs: 2 }),
      undefined,
      op(1, 0, 88, LEAD_VIB, { detune: 1, velSens: 2 }),
    ],
    { lfo: { speed: 42, delay: 26, pmd: 16, amd: 8, waveform: 4 } },
  ),
  makePatch(
    'LARK CALL',
    'leads',
    14,
    4,
    [
      op(1, 0, 70, LEAD_SING, {}),
      op(3, 0, 64, MOD_SOFT, { detune: 2 }),
      op(1, 0, 58, MOD_SOFT, {}),
      op(1, 0, 90, LEAD_VIB, { velSens: 3 }),
      op(1, 0, 86, LEAD_SING, { detune: -1, velSens: 4 }),
      op(1, 0, 94, LEAD_SING, { detune: 1, velSens: 2, krs: 2 }),
    ],
    { transpose: 12, lfo: { speed: 56, delay: 14, pmd: 14, waveform: 0 } },
  ),
  makePatch(
    'FLINT',
    'leads',
    15,
    4,
    [
      op(1, 0, 80, LEAD_SING, { velSens: 3 }),
      op(2, 0, 64, MOD_SNAP, { detune: 2 }),
      undefined,
      undefined,
      op(1, 0, 70, MOD_SOFT, { detune: -1 }),
      op(1, 0, 97, LEAD_SING, { velSens: 2, krs: 2 }),
    ],
    { lfo: { speed: 46, delay: 24, pmd: 8, waveform: 0 } },
  ),
  makePatch(
    'HOLLOW',
    'leads',
    16,
    5,
    [
      op(1, 0, 72, LEAD_SING, {}),
      op(0, 50, 66, MOD_SOFT, { detune: 2 }),
      undefined,
      op(2, 0, 58, MOD_SNAP, {}),
      op(1, 0, 84, LEAD_VIB, { detune: -1, velSens: 3 }),
      op(1, 0, 96, LEAD_SING, { velSens: 2, krs: 2 }),
    ],
    { lfo: { speed: 38, delay: 32, pmd: 18, waveform: 4 } },
  ),
  makePatch(
    'SPARROW',
    'leads',
    17,
    4,
    [
      op(2, 0, 74, LEAD_SING, {}),
      op(1, 0, 62, MOD_SOFT, { detune: 2 }),
      op(3, 0, 56, MOD_SNAP, {}),
      op(1, 0, 82, LEAD_VIB, { detune: -2, velSens: 3 }),
      op(1, 0, 68, MOD_SOFT, { detune: 1 }),
      op(1, 0, 95, LEAD_SING, { velSens: 3, krs: 2 }),
    ],
    { transpose: 12, lfo: { speed: 54, delay: 10, pmd: 12, waveform: 0 } },
  ),
  makePatch(
    'CINDER',
    'leads',
    20,
    4,
    [
      op(1, 0, 72, LEAD_SING, {}),
      op(1, 0, 88, LEAD_SING, { velSens: 3 }),
      op(2, 50, 66, MOD_SOFT, { detune: 1 }),
      op(1, 0, 84, LEAD_VIB, { detune: -1, velSens: 3 }),
      op(1, 0, 92, LEAD_SING, { velSens: 2, krs: 2 }),
      op(0, 50, 80, LEAD_VIB, { detune: 2, velSens: 3 }),
    ],
    { lfo: { speed: 60, delay: 16, pmd: 8, waveform: 3 } },
  ),
  makePatch(
    'WHIP BIRD',
    'leads',
    21,
    5,
    [
      op(1, 0, 82, LEAD_SING, { velSens: 4, detune: -1 }),
      op(1, 0, 90, LEAD_VIB, { velSens: 3 }),
      op(2, 0, 74, LEAD_SING, { detune: 1, velSens: 3 }),
      op(3, 0, 66, MOD_SOFT, { velSens: 2 }),
      op(1, 0, 68, MOD_SOFT, { detune: 2 }),
      op(1, 0, 84, LEAD_VIB, { velSens: 2 }),
    ],
    { lfo: { speed: 62, delay: 12, pmd: 14, waveform: 0 } },
  ),
  makePatch(
    'SILVERWIRE',
    'leads',
    23,
    4,
    [
      op(1, 0, 76, LEAD_SING, { velSens: 3 }),
      op(1, 0, 92, LEAD_SING, { velSens: 2, krs: 2 }),
      op(2, 0, 78, LEAD_VIB, { detune: 1, velSens: 3 }),
      op(0, 50, 68, LEAD_VIB, { detune: -1 }),
      op(1, 0, 80, LEAD_SING, { detune: 2, velSens: 2 }),
      op(3, 0, 64, LEAD_VIB, { detune: -2, velSens: 3 }),
    ],
    {
      transpose: 12,
      lfo: { speed: 44, delay: 20, pmd: 16, amd: 4, waveform: 4 },
    },
  ),
  makePatch(
    'VESPER',
    'leads',
    25,
    4,
    [
      op(1, 0, 78, LEAD_SING, { velSens: 3 }),
      op(2, 0, 64, MOD_SOFT, { detune: 2 }),
      op(1, 0, 90, LEAD_VIB, { velSens: 3 }),
      op(1, 0, 70, MOD_SOFT, { detune: -1 }),
      op(1, 0, 88, LEAD_SING, { velSens: 2, krs: 2 }),
      op(0, 50, 82, LEAD_VIB, { detune: 1, velSens: 3 }),
    ],
    { lfo: { speed: 50, delay: 22, pmd: 12, waveform: 0 } },
  ),
  makePatch(
    'HIGH LARK',
    'leads',
    16,
    6,
    [
      op(2, 0, 76, LEAD_SING, { detune: -1 }),
      op(1, 0, 64, MOD_SOFT, {}),
      op(3, 0, 58, MOD_SNAP, { detune: 2 }),
      op(0, 50, 70, MOD_SOFT, {}),
      op(1, 0, 88, LEAD_VIB, { velSens: 4 }),
      op(1, 0, 96, LEAD_SING, { velSens: 3, krs: 3 }),
    ],
    { transpose: 12, lfo: { speed: 58, delay: 8, pmd: 16, waveform: 4 } },
  ),
];

// ---------------------------------------------------------------------------
// Keys: 16 struck and plucked keyboard patches (tine, mallet, organ, clavi),
// velocity sensitive, with keyboard rate scaling and short-to-held envelopes.
// ---------------------------------------------------------------------------

export const KEYS: readonly Preset[] = [
  makePatch(
    'TINE WAGON',
    'keys',
    4,
    2,
    [
      op(1, 0, 74, KEY_TINE, { velSens: 4 }),
      op(1, 0, 95, KEY_TINE, { velSens: 3, krs: 3 }),
      op(7, 0, 70, KEY_BELL, { velSens: 5 }),
      op(1, 0, 82, KEY_BELL, { velSens: 3 }),
      op(0, 50, 64, KEY_HOLD, { velSens: 2 }),
      op(1, 0, 88, KEY_TINE, { detune: 1, velSens: 3 }),
    ],
    { lfo: { speed: 34, delay: 10, pmd: 4, amd: 10, waveform: 4 } },
  ),
  makePatch(
    'MALLET BED',
    'keys',
    2,
    2,
    [
      op(4, 0, 76, KEY_BELL, { velSens: 5 }),
      undefined,
      op(1, 0, 94, KEY_TINE, { velSens: 4, krs: 2 }),
      op(1, 0, 68, KEY_HOLD, { velSens: 3 }),
      undefined,
      op(1, 0, 88, KEY_BELL, { velSens: 4 }),
    ],
    { lfo: { speed: 30, delay: 14, pmd: 3, amd: 8, waveform: 4 } },
  ),
  makePatch(
    'PAPER KEYS',
    'keys',
    6,
    3,
    [
      op(1, 0, 70, KEY_TINE, { velSens: 4 }),
      undefined,
      op(3, 0, 66, KEY_BELL, { detune: 2, velSens: 4 }),
      op(1, 0, 93, KEY_TINE, { velSens: 3 }),
      op(2, 0, 62, KEY_PLUCK, { velSens: 4 }),
      op(1, 0, 86, KEY_PLUCK, { detune: -1, velSens: 3 }),
    ],
    { lfo: { speed: 36, delay: 0, pmd: 2, amd: 12, waveform: 4 } },
  ),
  makePatch(
    'CHALK DRAW',
    'keys',
    8,
    2,
    [
      op(1, 0, 68, KEY_HOLD, { velSens: 2 }),
      op(1, 0, 76, KEY_HOLD, {}),
      op(2, 0, 62, KEY_HOLD, { detune: 1 }),
      op(1, 0, 92, KEY_HOLD, { velSens: 2, krs: 2 }),
      op(1, 0, 72, KEY_HOLD, { detune: -1 }),
      op(1, 0, 90, KEY_HOLD, { velSens: 2 }),
    ],
    { lfo: { speed: 38, delay: 0, pmd: 0, amd: 14, waveform: 0 } },
  ),
  makePatch(
    'SALT HARPS',
    'keys',
    10,
    3,
    [
      op(1, 0, 74, KEY_PLUCK, { velSens: 5 }),
      op(0, 50, 66, KEY_PLUCK, { detune: 2 }),
      op(1, 0, 93, KEY_TINE, { velSens: 4, krs: 3 }),
      op(3, 0, 70, KEY_BELL, { velSens: 5 }),
      op(1, 0, 60, KEY_TINE, {}),
      op(1, 0, 90, KEY_TINE, { velSens: 4 }),
    ],
    { lfo: { speed: 42, delay: 6, pmd: 4, amd: 6, waveform: 4 } },
  ),
  makePatch(
    'WOOD BLOCK',
    'keys',
    12,
    2,
    [
      op(2, 0, 74, KEY_PLUCK, { velSens: 5 }),
      undefined,
      op(0, 50, 64, KEY_PLUCK, {}),
      op(1, 0, 94, KEY_PLUCK, { velSens: 4 }),
      op(1, 0, 66, KEY_TINE, {}),
      op(1, 0, 88, KEY_TINE, { detune: 1, velSens: 4 }),
    ],
    { lfo: { speed: 28, delay: 0, pmd: 0, amd: 6, waveform: 0 } },
  ),
  makePatch(
    'CLAVE HUT',
    'keys',
    18,
    2,
    [
      op(3, 0, 78, KEY_BELL, { velSens: 5 }),
      op(1, 0, 92, KEY_TINE, { velSens: 4 }),
      op(2, 0, 80, KEY_PLUCK, { velSens: 4 }),
      op(1, 0, 66, KEY_PLUCK, {}),
      undefined,
      op(1, 0, 88, KEY_TINE, { detune: -1, velSens: 4 }),
    ],
    { lfo: { speed: 32, delay: 0, pmd: 2, amd: 8, waveform: 4 } },
  ),
  makePatch(
    'REED ORGAN',
    'keys',
    19,
    2,
    [
      op(1, 0, 70, KEY_HOLD, { velSens: 2 }),
      undefined,
      op(1, 0, 90, KEY_HOLD, { velSens: 2, krs: 2 }),
      op(2, 0, 74, KEY_HOLD, { detune: 1 }),
      op(1, 0, 86, KEY_HOLD, { velSens: 2 }),
      op(0, 50, 80, KEY_HOLD, { detune: -1 }),
    ],
    { lfo: { speed: 40, delay: 4, pmd: 2, amd: 10, waveform: 0 } },
  ),
  makePatch(
    'PLUSH KEYS',
    'keys',
    21,
    3,
    [
      op(1, 0, 78, KEY_TINE, { velSens: 4, detune: -1 }),
      op(1, 0, 92, KEY_TINE, { velSens: 3, krs: 2 }),
      op(2, 0, 76, KEY_BELL, { velSens: 4 }),
      op(0, 50, 70, KEY_HOLD, { velSens: 3 }),
      op(1, 0, 66, KEY_PLUCK, {}),
      op(1, 0, 86, KEY_TINE, { velSens: 3 }),
    ],
    { lfo: { speed: 34, delay: 12, pmd: 3, amd: 8, waveform: 4 } },
  ),
  makePatch(
    'BAMBOO KEY',
    'keys',
    22,
    2,
    [
      op(1, 0, 72, KEY_TINE, { velSens: 4 }),
      op(1, 0, 91, KEY_TINE, { velSens: 3, krs: 2 }),
      op(3, 0, 72, KEY_BELL, { velSens: 5 }),
      op(1, 0, 66, KEY_HOLD, {}),
      op(1, 0, 88, KEY_TINE, { detune: 1, velSens: 4 }),
      op(0, 50, 78, KEY_PLUCK, { velSens: 4 }),
    ],
    { lfo: { speed: 30, delay: 8, pmd: 2, amd: 10, waveform: 4 } },
  ),
  makePatch(
    'VELVET EP',
    'keys',
    24,
    3,
    [
      op(1, 0, 76, KEY_TINE, { velSens: 5 }),
      op(1, 0, 93, KEY_TINE, { velSens: 4, krs: 2 }),
      op(2, 0, 78, KEY_BELL, { velSens: 4 }),
      op(0, 50, 74, KEY_HOLD, { velSens: 3 }),
      op(1, 0, 86, KEY_TINE, { detune: 1, velSens: 3 }),
      op(4, 0, 70, KEY_BELL, { velSens: 5 }),
    ],
    { lfo: { speed: 36, delay: 16, pmd: 3, amd: 10, waveform: 4 } },
  ),
  makePatch(
    'FEN ORGAN',
    'keys',
    27,
    2,
    [
      op(1, 0, 84, KEY_HOLD, {}),
      op(1, 0, 72, KEY_HOLD, { detune: 1 }),
      undefined,
      op(1, 0, 88, KEY_HOLD, { detune: -1 }),
      op(2, 0, 70, KEY_HOLD, {}),
      op(1, 0, 86, KEY_HOLD, {}),
    ],
    { lfo: { speed: 44, delay: 0, pmd: 0, amd: 12, waveform: 0 } },
  ),
  makePatch(
    'CLACKER',
    'keys',
    28,
    0,
    [
      op(2, 0, 78, KEY_PLUCK, { velSens: 5 }),
      op(1, 0, 93, KEY_PLUCK, { velSens: 4, krs: 3 }),
      op(4, 0, 70, KEY_BELL, { velSens: 5 }),
      op(1, 0, 84, KEY_TINE, { velSens: 4 }),
      op(1, 0, 88, KEY_PLUCK, { detune: 1, velSens: 4 }),
      op(0, 50, 76, KEY_TINE, { velSens: 4 }),
    ],
    { lfo: { speed: 32, delay: 0, pmd: 2, amd: 6, waveform: 0 } },
  ),
  makePatch(
    'SLATE KEYS',
    'keys',
    30,
    3,
    [
      op(1, 0, 70, KEY_HOLD, { velSens: 3 }),
      op(1, 0, 93, KEY_TINE, { velSens: 3, krs: 2 }),
      op(1, 0, 82, KEY_HOLD, { detune: 1, velSens: 2 }),
      op(2, 0, 78, KEY_BELL, { velSens: 4 }),
      op(0, 50, 80, KEY_HOLD, { detune: -1, velSens: 3 }),
      op(3, 0, 72, KEY_TINE, { velSens: 4 }),
    ],
    { lfo: { speed: 38, delay: 10, pmd: 4, amd: 8, waveform: 4 } },
  ),
  makePatch(
    'LAMPLIT',
    'keys',
    31,
    2,
    [
      op(1, 0, 84, KEY_HOLD, { detune: -1, velSens: 2 }),
      op(1, 0, 86, KEY_HOLD, { detune: 1, velSens: 2 }),
      op(2, 0, 76, KEY_HOLD, { velSens: 2 }),
      op(0, 50, 72, KEY_HOLD, { velSens: 2 }),
      op(3, 0, 70, KEY_HOLD, { detune: 1, velSens: 2 }),
      op(4, 0, 66, KEY_HOLD, { detune: -1, velSens: 2 }),
    ],
    { lfo: { speed: 40, delay: 8, pmd: 2, amd: 10, waveform: 0 } },
  ),
  makePatch(
    'ORGAN LOFT',
    'keys',
    23,
    2,
    [
      op(1, 0, 70, KEY_HOLD, { detune: 1 }),
      op(1, 0, 88, KEY_HOLD, { velSens: 2 }),
      op(2, 0, 82, KEY_HOLD, {}),
      op(0, 50, 72, KEY_HOLD, { detune: -1 }),
      op(3, 0, 76, KEY_HOLD, { detune: 1 }),
      op(4, 0, 70, KEY_HOLD, {}),
    ],
    { lfo: { speed: 46, delay: 0, pmd: 0, amd: 14, waveform: 0 } },
  ),
];

// ---------------------------------------------------------------------------
// Pads: 16 slow, wide patches: soft attacks, long sustains, detuned carrier
// pairs and chorus-like LFO amplitude drift. Multi-carrier algorithms 4, 5,
// 10, 18, 19, 20, 21, 22, 23, 24, 25, 26, 28, 29, 30 and 31.
// ---------------------------------------------------------------------------

export const PADS: readonly Preset[] = [
  makePatch(
    'MOSS PAD',
    'pads',
    31,
    3,
    [
      op(1, 0, 82, PAD_OPEN, { detune: -3, velSens: 1 }),
      op(1, 0, 84, PAD_DRIFT, { detune: 3, velSens: 1 }),
      op(2, 0, 76, PAD_SOFT, { detune: -2, velSens: 2 }),
      op(3, 0, 70, PAD_DRIFT, { detune: 2, velSens: 2 }),
      op(4, 0, 64, PAD_SOFT, { detune: -1, velSens: 2 }),
      op(0, 50, 74, PAD_SOFT, { velSens: 1 }),
    ],
    { lfo: { speed: 22, delay: 30, pmd: 8, amd: 16, waveform: 4 } },
  ),
  makePatch(
    'CLOUD BED',
    'pads',
    30,
    2,
    [
      op(1, 0, 72, PAD_MOD, { detune: -2 }),
      op(1, 0, 90, PAD_OPEN, { velSens: 1 }),
      op(1, 0, 84, PAD_SOFT, { detune: 2 }),
      op(2, 0, 76, PAD_DRIFT, { detune: -1 }),
      op(0, 50, 80, PAD_SOFT, { velSens: 1 }),
      op(3, 0, 68, PAD_MOD, { detune: 1 }),
    ],
    { lfo: { speed: 26, delay: 24, pmd: 6, amd: 18, waveform: 0 } },
  ),
  makePatch(
    'AMBER TIDE',
    'pads',
    29,
    2,
    [
      op(1, 0, 82, PAD_OPEN, { detune: -2, velSens: 1 }),
      op(1, 0, 72, PAD_MOD, { velSens: 2 }),
      op(2, 0, 66, PAD_MOD, { detune: 2 }),
      op(1, 0, 88, PAD_DRIFT, { velSens: 1, detune: 1 }),
      op(0, 50, 78, PAD_SOFT, { velSens: 1 }),
      op(3, 0, 70, PAD_SOFT, { detune: -1 }),
    ],
    {
      transpose: -12,
      lfo: { speed: 20, delay: 34, pmd: 6, amd: 14, waveform: 4 },
    },
  ),
  makePatch(
    'SLOW GLASS',
    'pads',
    28,
    0,
    [
      op(1, 0, 68, PAD_MOD, { velSens: 2 }),
      op(1, 0, 91, PAD_OPEN, { velSens: 1, krs: 1 }),
      op(2, 0, 70, PAD_MOD, { detune: 2 }),
      op(1, 0, 86, PAD_DRIFT, { velSens: 1 }),
      op(0, 50, 76, PAD_SOFT, { detune: -2 }),
      op(4, 0, 72, PAD_SOFT, { detune: 2 }),
    ],
    { lfo: { speed: 24, delay: 20, pmd: 10, amd: 12, waveform: 4 } },
  ),
  makePatch(
    'NORTHLAMP',
    'pads',
    24,
    2,
    [
      op(1, 0, 70, PAD_MOD, { detune: -1 }),
      op(1, 0, 90, PAD_OPEN, { velSens: 1 }),
      op(1, 50, 80, PAD_SOFT, { detune: 1 }),
      op(2, 0, 76, PAD_DRIFT, { detune: -2 }),
      op(0, 50, 78, PAD_SOFT, { velSens: 1 }),
      op(3, 0, 70, PAD_MOD, { detune: 2 }),
    ],
    { lfo: { speed: 28, delay: 26, pmd: 8, amd: 16, waveform: 0 } },
  ),
  makePatch(
    'TIDAL',
    'pads',
    25,
    2,
    [
      op(1, 0, 74, PAD_MOD, { velSens: 2 }),
      op(0, 50, 68, PAD_MOD, { detune: 2 }),
      op(1, 0, 90, PAD_OPEN, { velSens: 1 }),
      op(2, 0, 72, PAD_SOFT, { detune: -1 }),
      op(1, 0, 86, PAD_DRIFT, { velSens: 1 }),
      op(1, 50, 78, PAD_SOFT, { detune: 1 }),
    ],
    {
      transpose: -12,
      lfo: { speed: 18, delay: 30, pmd: 6, amd: 20, waveform: 4 },
    },
  ),
  makePatch(
    'HUSH FIELD',
    'pads',
    22,
    2,
    [
      op(1, 0, 72, PAD_MOD, { detune: 1 }),
      op(1, 0, 90, PAD_OPEN, { velSens: 1 }),
      op(2, 0, 80, PAD_SOFT, { detune: -1 }),
      op(1, 0, 68, PAD_MOD, {}),
      op(1, 0, 86, PAD_DRIFT, { detune: 2, velSens: 1 }),
      op(0, 50, 80, PAD_SOFT, { velSens: 1 }),
    ],
    { lfo: { speed: 25, delay: 22, pmd: 7, amd: 15, waveform: 0 } },
  ),
  makePatch(
    'SEA VEIL',
    'pads',
    21,
    2,
    [
      op(1, 0, 76, PAD_MOD, { detune: -2 }),
      op(1, 0, 90, PAD_OPEN, { velSens: 1 }),
      op(2, 0, 82, PAD_DRIFT, { detune: 1 }),
      op(0, 50, 74, PAD_SOFT, { velSens: 2 }),
      op(3, 0, 68, PAD_MOD, {}),
      op(1, 0, 86, PAD_SOFT, { velSens: 1 }),
    ],
    { lfo: { speed: 21, delay: 36, pmd: 9, amd: 13, waveform: 4 } },
  ),
  makePatch(
    'LONG DUSK',
    'pads',
    20,
    2,
    [
      op(1, 0, 70, PAD_MOD, { detune: 1 }),
      op(1, 0, 88, PAD_OPEN, { velSens: 1 }),
      op(2, 0, 80, PAD_SOFT, { detune: -1 }),
      op(1, 0, 74, PAD_MOD, { velSens: 2 }),
      op(1, 0, 86, PAD_DRIFT, { detune: 2, velSens: 1 }),
      op(0, 50, 82, PAD_SOFT, { velSens: 1 }),
    ],
    {
      transpose: -12,
      lfo: { speed: 19, delay: 28, pmd: 8, amd: 16, waveform: 0 },
    },
  ),
  makePatch(
    'PALE CHOIR',
    'pads',
    18,
    0,
    [
      op(1, 0, 72, PAD_MOD, { detune: -1 }),
      op(1, 0, 90, PAD_OPEN, { velSens: 1 }),
      op(2, 0, 82, PAD_SOFT, { detune: 1 }),
      op(1, 0, 64, PAD_MOD, { velSens: 2 }),
      op(1, 0, 58, PAD_MOD, {}),
      op(1, 0, 88, PAD_DRIFT, { velSens: 1 }),
    ],
    { lfo: { speed: 23, delay: 18, pmd: 7, amd: 14, waveform: 4 } },
  ),
  makePatch(
    'SNOW SHELF',
    'pads',
    23,
    2,
    [
      op(1, 0, 70, PAD_MOD, { detune: 1 }),
      op(1, 0, 90, PAD_OPEN, { velSens: 1 }),
      op(2, 0, 82, PAD_SOFT, { detune: -1 }),
      op(0, 50, 76, PAD_DRIFT, { velSens: 1 }),
      op(3, 0, 72, PAD_SOFT, { detune: 2 }),
      op(4, 0, 66, PAD_MOD, { detune: -2 }),
    ],
    { lfo: { speed: 27, delay: 32, pmd: 6, amd: 18, waveform: 0 } },
  ),
  makePatch(
    'RIVER BED',
    'pads',
    26,
    2,
    [
      op(2, 0, 68, PAD_MOD, { detune: -1 }),
      op(0, 50, 66, PAD_MOD, { detune: 1 }),
      op(1, 0, 90, PAD_OPEN, { velSens: 1 }),
      op(1, 0, 74, PAD_MOD, { velSens: 2 }),
      op(1, 0, 88, PAD_DRIFT, { velSens: 1 }),
      op(1, 0, 80, PAD_SOFT, { detune: 2, velSens: 1 }),
    ],
    {
      transpose: -12,
      lfo: { speed: 20, delay: 24, pmd: 8, amd: 15, waveform: 4 },
    },
  ),
  makePatch(
    'SOFT SPIRE',
    'pads',
    5,
    2,
    [
      op(1, 0, 72, PAD_MOD, { detune: -1 }),
      op(1, 0, 90, PAD_OPEN, { velSens: 1 }),
      op(2, 0, 70, PAD_MOD, { detune: 2 }),
      op(1, 0, 86, PAD_DRIFT, { velSens: 1 }),
      op(0, 50, 68, PAD_MOD, {}),
      op(1, 0, 88, PAD_SOFT, { detune: 1, velSens: 1 }),
    ],
    { lfo: { speed: 22, delay: 26, pmd: 7, amd: 16, waveform: 0 } },
  ),
  makePatch(
    'FOG BANK',
    'pads',
    4,
    2,
    [
      op(1, 0, 74, PAD_MOD, { detune: -2 }),
      op(1, 0, 90, PAD_OPEN, { velSens: 1 }),
      op(2, 0, 68, PAD_MOD, { detune: 2 }),
      op(1, 0, 86, PAD_SOFT, { velSens: 1 }),
      op(0, 50, 66, PAD_MOD, {}),
      op(1, 0, 88, PAD_DRIFT, { detune: 1, velSens: 1 }),
    ],
    { lfo: { speed: 18, delay: 34, pmd: 9, amd: 14, waveform: 4 } },
  ),
  makePatch(
    'TERRACE',
    'pads',
    19,
    2,
    [
      op(1, 0, 70, PAD_MOD, {}),
      op(0, 50, 64, PAD_MOD, { detune: 1 }),
      op(1, 0, 90, PAD_OPEN, { velSens: 1 }),
      op(1, 0, 72, PAD_MOD, { velSens: 2 }),
      op(1, 0, 86, PAD_DRIFT, { velSens: 1 }),
      op(0, 50, 82, PAD_SOFT, { detune: 1, velSens: 1 }),
    ],
    { lfo: { speed: 24, delay: 20, pmd: 6, amd: 16, waveform: 0 } },
  ),
  makePatch(
    'QUIET MOSS',
    'pads',
    10,
    2,
    [
      op(1, 0, 70, PAD_MOD, { detune: -1 }),
      op(2, 0, 66, PAD_MOD, { detune: 1 }),
      op(1, 0, 90, PAD_OPEN, { velSens: 1 }),
      op(1, 0, 72, PAD_MOD, {}),
      op(0, 50, 64, PAD_MOD, { detune: 2 }),
      op(1, 0, 88, PAD_DRIFT, { velSens: 1 }),
    ],
    { lfo: { speed: 21, delay: 28, pmd: 8, amd: 15, waveform: 4 } },
  ),
];
