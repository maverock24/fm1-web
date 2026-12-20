// Drum kit tables for fm1-web: three FM-synthesised kits built from the
// existing Patch shape plus three sampled kits whose pads point at the WAV
// files under /samples/<kit>/. Pure data and lookups: no Web Audio, no DOM,
// no audio bytes and no Math.random.
//
// Pad index 0..15 maps to MIDI notes 53..68 (F3..G#4, D9). FM drum patches
// are original sound design: kicks and toms combine a ratio oscillator that
// sweeps through the pitch envelope with fixed-frequency operators for body
// and click, hats/cymbals use fast envelopes on high fixed frequencies, and
// snares/claps use the feedback operator of their algorithm as a noise
// source.

import type { OperatorPatch, Patch, PitchEnv } from './types.ts';
import {
  makePatch,
  op,
  type Eg8,
  type PatchOptions,
} from './presets/families-a.ts';

/** Number of pads in every drum kit. */
export const KIT_PAD_COUNT = 16;
/** MIDI note of pad 0; pads cover 53..68. */
export const KIT_PAD_BASE_NOTE = 53;

export type KitKind = 'fm' | 'sample';

export type KitPad =
  | { index: number; label: string; kind: 'empty' }
  | { index: number; label: string; kind: 'fm'; patch: Patch }
  | {
      index: number;
      label: string;
      kind: 'sample';
      sampleId: string;
      gain: number;
    };

export interface DrumKit {
  id: string;
  label: string;
  kind: KitKind;
  pads: readonly KitPad[];
}

interface DrumPatchOptions {
  transpose?: number;
  pitchEnv?: Partial<PitchEnv>;
}

/** Build a Patch through the shared preset helpers, dropping `category`. */
function drumPatch(
  name: string,
  algorithm: number,
  feedback: number,
  operators: readonly (OperatorPatch | undefined)[],
  options: DrumPatchOptions = {},
): Patch {
  const preset = makePatch(
    name,
    'perc',
    algorithm,
    feedback,
    operators,
    options as PatchOptions,
  );
  return {
    name: preset.name,
    algorithm: preset.algorithm,
    feedback: preset.feedback,
    transpose: preset.transpose,
    opEnableMask: preset.opEnableMask,
    pitchEnv: preset.pitchEnv,
    lfo: preset.lfo,
    operators: preset.operators,
  };
}

/** Fixed-frequency operator: 10^((coarse % 4) + fine / 100) Hz. */
function fixOp(
  coarse: number,
  fine: number,
  outputLevel: number,
  eg: Eg8,
  extra: Partial<OperatorPatch> = {},
): OperatorPatch {
  return op(coarse, fine, outputLevel, eg, { mode: 'fixed', ...extra });
}

function fmPad(index: number, label: string, patch: Patch): KitPad {
  return { index, label, kind: 'fm', patch };
}

// Shared drum envelopes: [r1, r2, r3, r4, l1, l2, l3, l4]. Stage 2 holds at
// l3 until note-off, so l3 = 0 makes every pad a decaying one-shot.
const EG_KICK: Eg8 = [99, 78, 68, 80, 99, 55, 0, 0];
const EG_KICK_LONG: Eg8 = [99, 74, 62, 80, 99, 50, 0, 0];
const EG_BODY: Eg8 = [99, 80, 70, 82, 99, 70, 0, 0];
const EG_CLICK: Eg8 = [99, 88, 80, 85, 99, 30, 0, 0];
const EG_SNARE_NOISE: Eg8 = [99, 78, 62, 78, 99, 55, 0, 0];
const EG_SNARE_BODY: Eg8 = [99, 85, 70, 82, 99, 45, 0, 0];
const EG_SNARE_TIGHT: Eg8 = [99, 84, 72, 80, 99, 40, 0, 0];
const EG_HAT_TIGHT: Eg8 = [99, 86, 75, 82, 99, 25, 0, 0];
const EG_HAT_TIGHT2: Eg8 = [99, 88, 78, 84, 99, 20, 0, 0];
const EG_HAT_MID: Eg8 = [99, 82, 68, 80, 99, 35, 0, 0];
const EG_HAT_OPEN: Eg8 = [99, 65, 55, 70, 99, 80, 0, 0];
const EG_TOM: Eg8 = [99, 76, 64, 80, 99, 60, 0, 0];
const EG_TOM_BODY: Eg8 = [99, 82, 72, 82, 99, 65, 0, 0];
const EG_CLAP_LONG: Eg8 = [99, 80, 66, 80, 99, 55, 0, 0];
const EG_CLAP_MID: Eg8 = [99, 82, 70, 80, 99, 50, 0, 0];
const EG_CLAP_SHORT: Eg8 = [99, 86, 76, 82, 99, 35, 0, 0];
const EG_PERC: Eg8 = [99, 84, 72, 82, 99, 45, 0, 0];
const EG_PERC_SHORT: Eg8 = [99, 88, 78, 84, 99, 30, 0, 0];
const EG_CRASH: Eg8 = [99, 60, 45, 70, 99, 90, 0, 0];
const EG_RIDE: Eg8 = [99, 68, 55, 75, 99, 85, 0, 0];
const EG_SHORT: Eg8 = [99, 85, 72, 80, 99, 30, 0, 0];

// Pitch envelope: 50 is neutral, 99 is +12 semitones (and 0 is -12), so a
// fast R1/R2 drop from l1 to l2 = 50 gives the classic falling drum pitch.
function pitchDrop(r2: number, l1 = 99): Partial<PitchEnv> {
  return { r1: 99, r2, r3: 99, r4: 99, l1, l2: 50, l3: 50, l4: 50 };
}

// ---------------------------------------------------------------------------
// FM Electro: punchy 80s-electro kit. Long falling kicks with fixed sub
// body, bright feedback-noise snares, tight metallic hats and claps.
// ---------------------------------------------------------------------------
const FM_ELECTRO_PADS: readonly KitPad[] = [
  fmPad(
    0,
    'Kick 1',
    drumPatch(
      'EL KICK',
      31,
      4,
      [
        op(1, 0, 99, EG_KICK, { velSens: 2 }),
        fixOp(1, 74, 74, EG_BODY),
        op(2, 0, 50, EG_CLICK, { detune: 3 }),
      ],
      { transpose: -24, pitchEnv: pitchDrop(82) },
    ),
  ),
  fmPad(
    1,
    'Kick 2',
    drumPatch(
      'EL KICK2',
      31,
      3,
      [
        op(0, 0, 99, EG_KICK_LONG, { velSens: 2 }),
        fixOp(1, 78, 70, EG_BODY),
        op(1, 50, 42, EG_CLICK, { detune: -2 }),
      ],
      { transpose: -12, pitchEnv: pitchDrop(76, 95) },
    ),
  ),
  fmPad(
    2,
    'Snare 1',
    drumPatch('EL SNR1', 31, 7, [
      fixOp(3, 70, 92, EG_SNARE_NOISE, { velSens: 3 }),
      op(1, 0, 70, EG_SNARE_BODY),
      fixOp(3, 86, 55, EG_SNARE_TIGHT),
    ]),
  ),
  fmPad(
    3,
    'Snare 2',
    drumPatch('EL SNR2', 31, 6, [
      fixOp(3, 74, 90, EG_SNARE_NOISE, { velSens: 3 }),
      op(2, 0, 58, EG_SNARE_BODY),
      fixOp(3, 62, 52, EG_SNARE_TIGHT),
    ]),
  ),
  fmPad(
    4,
    'Closed hat 1',
    drumPatch('EL CH1', 31, 7, [
      fixOp(3, 82, 88, EG_HAT_TIGHT),
      fixOp(3, 55, 64, EG_HAT_TIGHT),
    ]),
  ),
  fmPad(
    5,
    'Closed hat 2',
    drumPatch('EL CH2', 31, 7, [
      fixOp(3, 88, 86, EG_HAT_TIGHT2),
      fixOp(3, 62, 60, EG_HAT_TIGHT),
    ]),
  ),
  fmPad(
    6,
    'Open hat',
    drumPatch('EL OH', 31, 7, [
      fixOp(3, 80, 90, EG_HAT_OPEN),
      fixOp(3, 58, 66, EG_HAT_OPEN),
      fixOp(3, 91, 48, EG_HAT_MID),
    ]),
  ),
  fmPad(
    7,
    'Low tom',
    drumPatch(
      'EL TLO',
      31,
      2,
      [op(1, 0, 98, EG_TOM, { velSens: 2 }), fixOp(1, 85, 66, EG_TOM_BODY)],
      { transpose: -19, pitchEnv: pitchDrop(80, 90) },
    ),
  ),
  fmPad(
    8,
    'Mid tom',
    drumPatch(
      'EL TMD',
      31,
      2,
      [op(1, 0, 98, EG_TOM, { velSens: 2 }), fixOp(1, 88, 62, EG_TOM_BODY)],
      { transpose: -14, pitchEnv: pitchDrop(80, 90) },
    ),
  ),
  fmPad(
    9,
    'High tom',
    drumPatch(
      'EL THI',
      31,
      2,
      [op(1, 0, 98, EG_TOM, { velSens: 2 }), fixOp(1, 95, 60, EG_TOM_BODY)],
      { transpose: -9, pitchEnv: pitchDrop(80, 90) },
    ),
  ),
  fmPad(
    10,
    'Clap',
    drumPatch('EL CLAP', 31, 7, [
      fixOp(3, 64, 86, EG_CLAP_LONG),
      fixOp(3, 72, 78, EG_CLAP_MID),
      fixOp(3, 78, 70, EG_CLAP_SHORT),
      op(1, 0, 40, EG_CLAP_SHORT),
    ]),
  ),
  fmPad(
    11,
    'Cowbell',
    drumPatch('EL COWB', 4, 3, [
      op(5, 0, 70, EG_PERC, { velSens: 2 }),
      op(2, 0, 86, EG_PERC),
      fixOp(2, 70, 74, EG_PERC),
      fixOp(3, 0, 82, EG_PERC),
    ]),
  ),
  fmPad(
    12,
    'Crash',
    drumPatch('EL CRASH', 31, 7, [
      fixOp(3, 68, 84, EG_CRASH),
      fixOp(3, 76, 78, EG_CRASH),
      fixOp(3, 84, 72, EG_CRASH),
      fixOp(3, 90, 64, EG_CRASH),
    ]),
  ),
  fmPad(
    13,
    'Ride',
    drumPatch('EL RIDE', 31, 7, [
      fixOp(3, 72, 80, EG_RIDE),
      fixOp(3, 80, 72, EG_RIDE),
      fixOp(3, 58, 66, EG_RIDE),
      op(4, 0, 45, EG_RIDE),
    ]),
  ),
  fmPad(
    14,
    'Shaker',
    drumPatch('EL SHKR', 31, 7, [
      fixOp(3, 84, 84, EG_SHORT),
      fixOp(3, 74, 66, EG_SHORT),
    ]),
  ),
  fmPad(
    15,
    'Clave',
    drumPatch('EL PERC', 4, 2, [
      op(1, 0, 60, EG_PERC_SHORT),
      op(3, 0, 90, EG_PERC_SHORT),
      fixOp(2, 90, 70, EG_PERC_SHORT),
      fixOp(3, 10, 86, EG_PERC_SHORT),
    ]),
  ),
];

// ---------------------------------------------------------------------------
// FM Acoustic: rounder, softer kit. Firmer kicks with a knock, 2-op FM snares
// and toms, harder-topped hats built from a 4-op feedback chain.
// ---------------------------------------------------------------------------
const FM_ACOUSTIC_PADS: readonly KitPad[] = [
  fmPad(
    0,
    'Kick 1',
    drumPatch(
      'AC KICK',
      31,
      2,
      [
        op(1, 0, 98, EG_KICK, { velSens: 2 }),
        fixOp(1, 76, 78, EG_BODY),
        fixOp(2, 26, 40, EG_CLICK),
      ],
      { transpose: -24, pitchEnv: pitchDrop(80, 92) },
    ),
  ),
  fmPad(
    1,
    'Kick 2',
    drumPatch(
      'AC KICK2',
      31,
      1,
      [op(1, 0, 96, EG_KICK_LONG, { velSens: 2 }), fixOp(1, 72, 72, EG_BODY)],
      { transpose: -24, pitchEnv: pitchDrop(74, 85) },
    ),
  ),
  fmPad(
    2,
    'Snare 1',
    drumPatch('AC SNR1', 4, 7, [
      fixOp(3, 70, 80, EG_SNARE_NOISE, { velSens: 3 }),
      fixOp(3, 62, 84, EG_SNARE_NOISE),
      undefined,
      undefined,
      undefined,
      op(1, 0, 85, EG_SNARE_BODY),
    ]),
  ),
  fmPad(
    3,
    'Snare 2',
    drumPatch('AC SNR2', 4, 6, [
      fixOp(3, 66, 78, EG_SNARE_NOISE, { velSens: 3 }),
      fixOp(3, 58, 80, EG_SNARE_NOISE),
      undefined,
      undefined,
      undefined,
      op(2, 0, 70, EG_SNARE_TIGHT),
    ]),
  ),
  fmPad(
    4,
    'Closed hat 1',
    drumPatch('AC CH1', 0, 6, [
      fixOp(3, 64, 70, EG_HAT_TIGHT),
      fixOp(3, 55, 60, EG_HAT_TIGHT),
      fixOp(3, 70, 58, EG_HAT_TIGHT),
      fixOp(3, 82, 86, EG_HAT_TIGHT),
    ]),
  ),
  fmPad(
    5,
    'Closed hat 2',
    drumPatch('AC CH2', 0, 5, [
      fixOp(3, 68, 68, EG_HAT_TIGHT2),
      fixOp(3, 58, 62, EG_HAT_TIGHT2),
      fixOp(3, 74, 55, EG_HAT_TIGHT2),
      fixOp(3, 86, 84, EG_HAT_TIGHT2),
    ]),
  ),
  fmPad(
    6,
    'Open hat',
    drumPatch('AC OH', 0, 6, [
      fixOp(3, 62, 68, EG_HAT_OPEN),
      fixOp(3, 52, 60, EG_HAT_OPEN),
      fixOp(3, 72, 55, EG_HAT_MID),
      fixOp(3, 80, 88, EG_HAT_OPEN),
    ]),
  ),
  fmPad(
    7,
    'Low tom',
    drumPatch(
      'AC TLO',
      31,
      1,
      [
        op(1, 0, 96, EG_TOM, { velSens: 2 }),
        fixOp(1, 84, 66, EG_TOM_BODY),
        fixOp(2, 36, 34, EG_CLICK),
      ],
      { transpose: -19, pitchEnv: pitchDrop(76, 82) },
    ),
  ),
  fmPad(
    8,
    'Mid tom',
    drumPatch(
      'AC TMD',
      31,
      1,
      [
        op(1, 0, 96, EG_TOM, { velSens: 2 }),
        fixOp(1, 90, 64, EG_TOM_BODY),
        fixOp(2, 42, 32, EG_CLICK),
      ],
      { transpose: -14, pitchEnv: pitchDrop(76, 82) },
    ),
  ),
  fmPad(
    9,
    'High tom',
    drumPatch(
      'AC THI',
      31,
      1,
      [
        op(1, 0, 96, EG_TOM, { velSens: 2 }),
        fixOp(1, 96, 62, EG_TOM_BODY),
        fixOp(2, 48, 30, EG_CLICK),
      ],
      { transpose: -9, pitchEnv: pitchDrop(76, 82) },
    ),
  ),
  fmPad(
    10,
    'Clap',
    drumPatch('AC CLAP', 31, 7, [
      fixOp(3, 60, 78, EG_CLAP_LONG),
      fixOp(3, 68, 74, EG_CLAP_MID),
      fixOp(3, 74, 66, EG_CLAP_SHORT),
      fixOp(2, 70, 50, EG_CLAP_SHORT),
    ]),
  ),
  fmPad(
    11,
    'Rim',
    drumPatch('AC RIM', 4, 3, [
      op(3, 0, 66, EG_PERC_SHORT),
      op(7, 0, 88, EG_PERC_SHORT),
      undefined,
      undefined,
      op(1, 0, 60, EG_PERC_SHORT),
      fixOp(2, 30, 84, EG_PERC_SHORT),
    ]),
  ),
  fmPad(
    12,
    'Crash',
    drumPatch('AC CRASH', 31, 7, [
      fixOp(3, 58, 78, EG_CRASH),
      fixOp(3, 68, 74, EG_CRASH),
      fixOp(3, 78, 68, EG_CRASH),
      fixOp(3, 86, 62, EG_CRASH),
      fixOp(3, 92, 56, EG_CRASH),
    ]),
  ),
  fmPad(
    13,
    'Ride',
    drumPatch('AC RIDE', 31, 7, [
      fixOp(3, 66, 76, EG_RIDE),
      fixOp(3, 74, 70, EG_RIDE),
      fixOp(3, 84, 62, EG_RIDE),
      op(6, 0, 44, EG_RIDE),
    ]),
  ),
  fmPad(
    14,
    'Shaker',
    drumPatch('AC SHKR', 0, 6, [
      fixOp(3, 72, 64, EG_SHORT),
      fixOp(3, 64, 60, EG_SHORT),
      fixOp(3, 80, 54, EG_SHORT),
      fixOp(3, 88, 82, EG_SHORT),
    ]),
  ),
  fmPad(
    15,
    'Tambourine',
    drumPatch('AC TAMB', 31, 7, [
      fixOp(3, 76, 78, EG_SHORT),
      fixOp(3, 84, 70, EG_SHORT),
      fixOp(3, 68, 58, EG_HAT_MID),
      op(8, 0, 40, EG_SHORT),
    ]),
  ),
];

// ---------------------------------------------------------------------------
// FM Lofi: dusty, detuned, shorter kit. Low fixed-frequency clicks, grittier
// feedback chains and darker cymbals.
// ---------------------------------------------------------------------------
const FM_LOFI_PADS: readonly KitPad[] = [
  fmPad(
    0,
    'Kick 1',
    drumPatch(
      'LO KICK',
      0,
      4,
      [
        op(1, 0, 80, EG_KICK, { detune: -3 }),
        op(1, 0, 65, EG_KICK),
        op(1, 0, 55, EG_KICK),
        op(0, 50, 96, EG_KICK, { velSens: 2 }),
        undefined,
        fixOp(1, 74, 86, EG_BODY),
      ],
      { transpose: -12, pitchEnv: pitchDrop(72, 99) },
    ),
  ),
  fmPad(
    1,
    'Kick 2',
    drumPatch(
      'LO KICK2',
      31,
      4,
      [
        op(1, 0, 99, EG_KICK_LONG, { velSens: 2, detune: -5 }),
        fixOp(1, 70, 72, EG_BODY),
        op(2, 0, 36, EG_CLICK, { detune: 5 }),
      ],
      { transpose: -19, pitchEnv: pitchDrop(70, 99) },
    ),
  ),
  fmPad(
    2,
    'Snare 1',
    drumPatch('LO SNR', 0, 7, [
      fixOp(2, 90, 78, EG_SNARE_NOISE, { detune: -4 }),
      fixOp(3, 50, 72, EG_SNARE_NOISE),
      fixOp(3, 60, 66, EG_SNARE_NOISE),
      fixOp(2, 60, 88, EG_SNARE_BODY),
      undefined,
      op(1, 0, 80, EG_SNARE_BODY),
    ]),
  ),
  fmPad(
    3,
    'Snare 2',
    drumPatch('LO SNR2', 4, 7, [
      fixOp(2, 84, 78, EG_SNARE_TIGHT, { velSens: 3 }),
      fixOp(2, 68, 86, EG_SNARE_NOISE),
      undefined,
      undefined,
      undefined,
      op(2, 0, 74, EG_SNARE_TIGHT),
    ]),
  ),
  fmPad(
    4,
    'Closed hat 1',
    drumPatch('LO CH1', 4, 7, [
      fixOp(2, 90, 78, EG_HAT_TIGHT),
      fixOp(3, 58, 84, EG_HAT_TIGHT),
      undefined,
      fixOp(3, 70, 70, EG_HAT_TIGHT),
    ]),
  ),
  fmPad(
    5,
    'Closed hat 2',
    drumPatch('LO CH2', 4, 6, [
      fixOp(2, 86, 74, EG_HAT_TIGHT2),
      fixOp(3, 64, 82, EG_HAT_TIGHT2),
      undefined,
      fixOp(3, 74, 68, EG_HAT_TIGHT2),
    ]),
  ),
  fmPad(
    6,
    'Open hat',
    drumPatch('LO OH', 0, 7, [
      fixOp(2, 88, 72, EG_HAT_OPEN),
      fixOp(3, 54, 66, EG_HAT_OPEN),
      fixOp(3, 66, 62, EG_HAT_MID),
      fixOp(3, 74, 86, EG_HAT_OPEN),
    ]),
  ),
  fmPad(
    7,
    'Low tom',
    drumPatch(
      'LO TLO',
      31,
      3,
      [
        op(1, 0, 96, EG_TOM, { velSens: 2, detune: -4 }),
        fixOp(1, 78, 68, EG_TOM_BODY),
        fixOp(2, 26, 36, EG_CLICK, { detune: 3 }),
      ],
      { transpose: -19, pitchEnv: pitchDrop(72, 88) },
    ),
  ),
  fmPad(
    8,
    'Mid tom',
    drumPatch(
      'LO TMD',
      31,
      3,
      [
        op(1, 0, 96, EG_TOM, { velSens: 2, detune: 3 }),
        fixOp(1, 84, 66, EG_TOM_BODY),
        fixOp(2, 32, 34, EG_CLICK),
      ],
      { transpose: -14, pitchEnv: pitchDrop(72, 88) },
    ),
  ),
  fmPad(
    9,
    'High tom',
    drumPatch(
      'LO THI',
      31,
      3,
      [
        op(1, 0, 96, EG_TOM, { velSens: 2, detune: -3 }),
        fixOp(1, 90, 62, EG_TOM_BODY),
        fixOp(2, 38, 32, EG_CLICK),
      ],
      { transpose: -9, pitchEnv: pitchDrop(72, 88) },
    ),
  ),
  fmPad(
    10,
    'Clap',
    drumPatch('LO CLAP', 0, 7, [
      fixOp(2, 84, 72, EG_CLAP_LONG),
      fixOp(3, 48, 66, EG_CLAP_LONG),
      fixOp(3, 58, 60, EG_CLAP_MID),
      fixOp(2, 90, 84, EG_CLAP_SHORT),
      undefined,
      fixOp(3, 68, 64, EG_CLAP_SHORT),
    ]),
  ),
  fmPad(
    11,
    'Rim',
    drumPatch('LO PERC', 31, 4, [
      fixOp(2, 60, 70, EG_PERC_SHORT),
      fixOp(2, 74, 82, EG_PERC_SHORT),
      fixOp(3, 0, 76, EG_PERC_SHORT),
      op(5, 0, 38, EG_PERC_SHORT),
    ]),
  ),
  fmPad(
    12,
    'Crash',
    drumPatch('LO CRASH', 0, 7, [
      fixOp(2, 86, 70, EG_CRASH),
      fixOp(3, 46, 64, EG_CRASH),
      fixOp(3, 56, 60, EG_CRASH),
      fixOp(3, 62, 86, EG_CRASH),
      undefined,
      fixOp(3, 52, 70, EG_CRASH),
    ]),
  ),
  fmPad(
    13,
    'Ride',
    drumPatch('LO RIDE', 4, 6, [
      fixOp(2, 82, 70, EG_RIDE),
      fixOp(3, 54, 82, EG_RIDE),
      fixOp(3, 64, 60, EG_RIDE),
      fixOp(3, 72, 72, EG_RIDE),
      fixOp(3, 44, 50, EG_RIDE),
      fixOp(3, 58, 68, EG_RIDE),
    ]),
  ),
  fmPad(
    14,
    'Shaker',
    drumPatch('LO SHKR', 31, 7, [
      fixOp(2, 88, 68, EG_SHORT),
      fixOp(3, 60, 78, EG_SHORT),
      fixOp(3, 68, 62, EG_SHORT),
    ]),
  ),
  fmPad(
    15,
    'Wood',
    drumPatch('LO WOOD', 4, 3, [
      op(2, 0, 62, EG_PERC_SHORT, { detune: 4 }),
      fixOp(2, 40, 86, EG_PERC_SHORT),
      undefined,
      undefined,
      op(3, 0, 55, EG_PERC_SHORT, { detune: -3 }),
      fixOp(2, 70, 78, EG_PERC_SHORT),
    ]),
  ),
];

// ---------------------------------------------------------------------------
// Sampled kits: every pad points at /samples/<kit>/pNN.wav and carries the
// label from the SAMPLES.md pad table. All 16 pads are non-empty.
// ---------------------------------------------------------------------------
const SAMPLE_KIT_LABELS: Readonly<Record<string, readonly string[]>> = {
  beat: [
    'Kick 1',
    'Kick 2',
    'Snare 1',
    'Snare 2',
    'Closed hat 1',
    'Closed hat 2',
    'Open hat',
    'Low tom',
    'Mid tom',
    'High tom',
    'Clap',
    'Claves',
    'Cymbal 1',
    'Cymbal 2',
    'Shaker',
    'Shaker long',
  ],
  acoustic: [
    'Kick',
    'Snare 1',
    'Snare 2',
    'Snare 3',
    'Closed hat 1',
    'Closed hat 2',
    'Open hat 1',
    'Open hat 2',
    'Low tom',
    'Mid tom',
    'High tom',
    'Crash',
    'Ride',
    'Clap 1',
    'Clap 2',
    'Clap 3',
  ],
  world: [
    'Clap',
    'Cajon flamenco 1',
    'Cajon flamenco 3',
    'Bongo high',
    'Bongo low 1',
    'Bongo low 2',
    'Conga high',
    'Conga low',
    'Darbuka doom',
    'Darbuka tak',
    'Darbuka pa',
    'Claves',
    'Castanets',
    'Maracas',
    'Tambourine',
    'Egg shaker',
  ],
};

function sampleKit(id: string, label: string): DrumKit {
  const labels = SAMPLE_KIT_LABELS[id];
  const pads: KitPad[] = [];
  for (let index = 0; index < KIT_PAD_COUNT; index++) {
    const pad = String(index).padStart(2, '0');
    pads.push({
      index,
      label: labels[index],
      kind: 'sample',
      sampleId: `/samples/${id}/p${pad}.wav`,
      gain: 1,
    });
  }
  return { id, label, kind: 'sample', pads };
}

export const DRUM_KITS: readonly DrumKit[] = [
  {
    id: 'fm-electro',
    label: 'FM Electro',
    kind: 'fm',
    pads: FM_ELECTRO_PADS,
  },
  {
    id: 'fm-acoustic',
    label: 'FM Acoustic',
    kind: 'fm',
    pads: FM_ACOUSTIC_PADS,
  },
  { id: 'fm-lofi', label: 'FM Lofi', kind: 'fm', pads: FM_LOFI_PADS },
  sampleKit('beat', 'Beat'),
  sampleKit('acoustic', 'Acoustic'),
  sampleKit('world', 'World'),
];

/** Look up a kit by id; throws on unknown ids. */
export function getKit(id: string): DrumKit {
  const kit = DRUM_KITS.find((candidate) => candidate.id === id);
  if (kit === undefined) {
    throw new Error(`unknown drum kit: ${id}`);
  }
  return kit;
}

/** Alias for `getKit`, kept for callers that spell out the drum prefix. */
export function getDrumKit(id: string): DrumKit {
  return getKit(id);
}

/** Pad for a kit id and 0-based index (0..15); throws on bad index or kit. */
export function getKitPad(kitId: string, index: number): KitPad {
  if (!Number.isInteger(index) || index < 0 || index >= KIT_PAD_COUNT) {
    throw new RangeError(
      `pad index must be an integer 0..${KIT_PAD_COUNT - 1}, got ${index}`,
    );
  }
  return getKit(kitId).pads[index];
}

/**
 * Pad for a MIDI note in 53..68 (pad 0..15), or null outside that range.
 * Throws for an unknown kit id.
 */
export function kitPadForNote(kitId: string, note: number): KitPad | null {
  const kit = getKit(kitId);
  if (
    !Number.isInteger(note) ||
    note < KIT_PAD_BASE_NOTE ||
    note >= KIT_PAD_BASE_NOTE + KIT_PAD_COUNT
  ) {
    return null;
  }
  return kit.pads[note - KIT_PAD_BASE_NOTE];
}
