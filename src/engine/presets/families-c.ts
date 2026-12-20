// Clean-room preset families C: organs, strings, winds and reeds, 16
// variations each. Every patch here is original sound design written for
// fm1-web; no data is copied from the factory bank, Dexed or any M-VAVE
// material.
//
// Builders and the Eg8 tuple shape come from families-a.ts (same folder,
// shared so all family files use one representation). Column order is
// ALGORITHM_TABLE order: index 0 is operator 6, index 5 is operator 1.

import type { Preset } from './index.ts';
import { makePatch, op } from './families-a.ts';
import type { Eg8 } from './families-a.ts';

// Organ envelopes: full sustain, a percussive drawbar click and a soft swell.
const ORG_HOLD: Eg8 = [99, 99, 99, 99, 99, 96, 94, 0];
const ORG_BAR: Eg8 = [99, 96, 99, 99, 99, 92, 90, 0];
const ORG_SWELL: Eg8 = [90, 94, 99, 99, 86, 94, 92, 0];
const ORG_PERC: Eg8 = [99, 78, 66, 86, 99, 62, 28, 0];
const ORG_MIX: Eg8 = [99, 94, 96, 96, 98, 90, 86, 0];
const ORG_MOD: Eg8 = [92, 88, 86, 90, 94, 84, 72, 0];

// String envelopes: bowed, slow, sordino and marcato shapes.
const STR_BOW: Eg8 = [76, 86, 90, 82, 92, 96, 94, 0];
const STR_SLOW: Eg8 = [62, 82, 88, 80, 88, 96, 92, 0];
const STR_SORD: Eg8 = [70, 84, 88, 80, 86, 92, 90, 0];
const STR_MARC: Eg8 = [90, 84, 86, 82, 96, 90, 82, 0];
const STR_MOD: Eg8 = [78, 84, 88, 80, 88, 92, 86, 0];
const STR_GLASS: Eg8 = [72, 86, 90, 82, 90, 94, 92, 0];

// Wind envelopes: breathy, soft, airy, hard and chiffed attacks.
const WIND_BREATH: Eg8 = [86, 88, 90, 84, 90, 94, 92, 0];
const WIND_SOFT: Eg8 = [78, 84, 88, 82, 86, 92, 90, 0];
const WIND_AIR: Eg8 = [90, 90, 92, 86, 94, 94, 92, 0];
const WIND_HARD: Eg8 = [94, 86, 84, 82, 96, 88, 74, 0];
const WIND_MOD: Eg8 = [88, 84, 86, 80, 92, 84, 70, 0];
const WIND_CHIFF: Eg8 = [99, 82, 74, 82, 96, 80, 58, 0];

// Reed envelopes: bite, held tone, bark and soft reed.
const REED_BITE: Eg8 = [99, 84, 78, 82, 99, 84, 72, 0];
const REED_HOLD: Eg8 = [92, 88, 86, 84, 94, 90, 86, 0];
const REED_BARK: Eg8 = [98, 78, 70, 80, 98, 78, 58, 0];
const REED_SOFT: Eg8 = [88, 86, 84, 82, 90, 88, 84, 0];
const REED_MOD: Eg8 = [96, 82, 78, 80, 96, 80, 64, 0];

// ---------------------------------------------------------------------------
// Organs: parallel harmonic carriers, light feedback, steady sustain and the
// occasional percussive drawbar click.
// ---------------------------------------------------------------------------

export const ORGANS: readonly Preset[] = [
  makePatch('CHAPEL', 'organs', 4, 1, [
    op(1, 0, 82, ORG_MOD, { detune: 1 }),
    op(1, 0, 92, ORG_HOLD, { velSens: 2 }),
    op(2, 0, 70, ORG_MOD, {}),
    op(2, 0, 86, ORG_BAR, { detune: -1 }),
    undefined,
    op(4, 0, 84, ORG_HOLD, { detune: 1 }),
  ]),
  makePatch('DRAWBAR', 'organs', 5, 2, [
    op(1, 0, 78, ORG_MOD, {}),
    op(1, 50, 90, ORG_HOLD, { detune: 2 }),
    op(2, 0, 68, ORG_MOD, {}),
    op(2, 0, 84, ORG_BAR, { detune: -2 }),
    op(4, 0, 66, ORG_MIX, {}),
    op(4, 0, 82, ORG_HOLD, { detune: 1 }),
  ]),
  makePatch('PIPE ROW', 'organs', 18, 0, [
    op(1, 0, 76, ORG_MOD, {}),
    op(1, 0, 90, ORG_HOLD, { velSens: 2 }),
    op(2, 0, 84, ORG_BAR, {}),
    op(1, 0, 66, ORG_MOD, { detune: 1 }),
    op(3, 0, 62, ORG_MIX, {}),
    op(4, 0, 82, ORG_HOLD, { detune: -1 }),
  ]),
  makePatch('TONE WHEEL', 'organs', 19, 1, [
    op(1, 0, 74, ORG_MOD, { detune: 1 }),
    op(2, 0, 68, ORG_MIX, {}),
    op(1, 0, 90, ORG_HOLD, { velSens: 2 }),
    op(1, 0, 76, ORG_PERC, {}),
    op(2, 0, 84, ORG_BAR, {}),
    op(3, 0, 82, ORG_HOLD, { detune: -1 }),
  ]),
  makePatch('STOP KNOB', 'organs', 20, 0, [
    op(1, 0, 74, ORG_MOD, {}),
    op(1, 0, 88, ORG_HOLD, { velSens: 2 }),
    op(2, 0, 82, ORG_BAR, { detune: 1 }),
    op(1, 0, 80, ORG_MOD, {}),
    op(2, 0, 72, ORG_MIX, { detune: -1 }),
    op(4, 0, 84, ORG_HOLD, { detune: 1 }),
  ]),
  makePatch(
    'PEDAL SET',
    'organs',
    21,
    0,
    [
      op(1, 0, 80, ORG_MOD, { velSens: 2 }),
      op(1, 0, 90, ORG_HOLD, { velSens: 3 }),
      op(2, 0, 82, ORG_BAR, {}),
      op(3, 0, 78, ORG_HOLD, { detune: -1 }),
      op(1, 0, 70, ORG_MOD, {}),
      op(4, 0, 84, ORG_MIX, { detune: 1 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'CHOIR PIPE',
    'organs',
    22,
    0,
    [
      op(1, 0, 78, ORG_MOD, { detune: 1 }),
      op(1, 0, 90, ORG_SWELL, { velSens: 2 }),
      op(2, 0, 84, ORG_HOLD, {}),
      op(1, 0, 68, ORG_MOD, {}),
      op(3, 0, 76, ORG_BAR, { detune: -1 }),
      op(4, 0, 82, ORG_MIX, { detune: 1 }),
    ],
    { transpose: 12 },
  ),
  makePatch('PRINCIPAL', 'organs', 23, 0, [
    op(1, 0, 76, ORG_MOD, {}),
    op(1, 0, 92, ORG_HOLD, { velSens: 2 }),
    op(2, 0, 86, ORG_BAR, { detune: 1 }),
    op(3, 0, 80, ORG_HOLD, {}),
    op(4, 0, 78, ORG_MIX, { detune: -1 }),
    op(6, 0, 84, ORG_HOLD, { detune: 1 }),
  ]),
  makePatch('MIXTURE', 'organs', 24, 0, [
    op(1, 0, 78, ORG_MOD, {}),
    op(1, 0, 88, ORG_HOLD, { velSens: 2 }),
    op(2, 0, 84, ORG_BAR, {}),
    op(4, 0, 76, ORG_MIX, { detune: -1 }),
    op(6, 0, 72, ORG_HOLD, { detune: 1 }),
    op(8, 0, 82, ORG_HOLD, {}),
  ]),
  makePatch(
    'BOURDON',
    'organs',
    25,
    0,
    [
      op(1, 0, 76, ORG_MOD, {}),
      op(2, 0, 68, ORG_MOD, { detune: 1 }),
      op(1, 0, 90, ORG_HOLD, { velSens: 2 }),
      op(1, 0, 66, ORG_MIX, {}),
      op(2, 0, 84, ORG_BAR, { detune: -1 }),
      op(3, 0, 82, ORG_HOLD, {}),
    ],
    { transpose: -12 },
  ),
  makePatch('CATHEDRAL', 'organs', 26, 0, [
    op(1, 0, 76, ORG_MOD, {}),
    op(2, 0, 70, ORG_MOD, {}),
    op(1, 0, 90, ORG_HOLD, { velSens: 2 }),
    op(1, 0, 78, ORG_MOD, {}),
    op(3, 0, 84, ORG_BAR, { detune: 1 }),
    op(4, 0, 82, ORG_SWELL, { detune: -1 }),
  ]),
  makePatch('HARMONIUM', 'organs', 28, 0, [
    op(1, 0, 76, ORG_MOD, {}),
    op(1, 0, 88, ORG_HOLD, { velSens: 2 }),
    op(2, 0, 70, ORG_MOD, {}),
    op(2, 0, 84, ORG_BAR, { detune: 1 }),
    op(3, 0, 80, ORG_MIX, { detune: -1 }),
    op(4, 0, 82, ORG_HOLD, {}),
  ]),
  makePatch('COUPLER', 'organs', 29, 1, [
    op(2, 0, 82, ORG_HOLD, { velSens: 2 }),
    op(1, 0, 74, ORG_MOD, {}),
    op(3, 0, 66, ORG_MOD, {}),
    op(1, 0, 88, ORG_BAR, { detune: 1 }),
    op(2, 0, 80, ORG_MIX, { detune: -1 }),
    op(4, 0, 82, ORG_HOLD, {}),
  ]),
  makePatch(
    'FLUTE STOP',
    'organs',
    30,
    0,
    [
      op(1, 0, 76, ORG_MOD, {}),
      op(1, 0, 90, ORG_HOLD, { velSens: 2 }),
      op(2, 0, 84, ORG_BAR, { detune: 1 }),
      op(3, 0, 80, ORG_SWELL, {}),
      op(4, 0, 76, ORG_MIX, { detune: -1 }),
      op(5, 0, 82, ORG_HOLD, {}),
    ],
    { transpose: 12 },
  ),
  makePatch('POSITIVE', 'organs', 31, 0, [
    op(1, 0, 80, ORG_MOD, {}),
    op(1, 0, 88, ORG_HOLD, { velSens: 2 }),
    op(2, 0, 84, ORG_BAR, { detune: 1 }),
    op(3, 0, 78, ORG_MIX, { detune: -1 }),
    op(4, 0, 72, ORG_SWELL, {}),
    op(5, 0, 82, ORG_HOLD, {}),
  ]),
  makePatch(
    'TREMOLO',
    'organs',
    13,
    2,
    [
      op(1, 0, 78, ORG_MOD, {}),
      op(2, 0, 70, ORG_MIX, {}),
      op(1, 0, 64, ORG_MOD, {}),
      op(1, 0, 92, ORG_HOLD, { velSens: 2 }),
      op(3, 0, 66, ORG_MOD, {}),
      op(2, 0, 86, ORG_BAR, { detune: 1 }),
    ],
    { lfo: { speed: 70, delay: 0, pmd: 8, amd: 30, waveform: 3 } },
  ),
];

// ---------------------------------------------------------------------------
// Strings: slow bowed attacks, detuned parallel carriers and gentle vibrato.
// ---------------------------------------------------------------------------

export const STRINGS: readonly Preset[] = [
  makePatch('BOW LINE', 'strings', 4, 2, [
    op(1, 0, 74, STR_MOD, { detune: 2 }),
    op(1, 0, 88, STR_BOW, { velSens: 3 }),
    op(2, 0, 66, STR_MOD, {}),
    op(2, 0, 82, STR_SLOW, { detune: -2 }),
    undefined,
    op(3, 0, 80, STR_BOW, {}),
  ]),
  makePatch(
    'CELLO BED',
    'strings',
    5,
    2,
    [
      op(1, 0, 72, STR_MOD, {}),
      op(1, 0, 86, STR_SLOW, { detune: -3 }),
      op(2, 0, 64, STR_MOD, {}),
      op(2, 0, 80, STR_BOW, { detune: 2 }),
      undefined,
      op(3, 0, 78, STR_SORD, {}),
    ],
    { transpose: -12 },
  ),
  makePatch('VIOLA HALL', 'strings', 13, 3, [
    op(1, 0, 76, STR_MOD, { detune: 1 }),
    op(2, 0, 68, STR_MOD, {}),
    op(3, 0, 62, STR_MOD, {}),
    op(1, 0, 88, STR_BOW, { velSens: 3 }),
    op(2, 0, 64, STR_MOD, {}),
    op(3, 0, 82, STR_SLOW, { detune: -2 }),
  ]),
  makePatch(
    'VIOLIN ROW',
    'strings',
    18,
    0,
    [
      op(1, 0, 78, STR_MOD, {}),
      op(1, 0, 90, STR_BOW, { velSens: 3 }),
      op(2, 0, 84, STR_SLOW, { detune: 2 }),
      op(1, 0, 58, STR_MOD, {}),
      op(3, 0, 60, STR_MOD, {}),
      op(3, 0, 82, STR_MARC, { detune: -2 }),
    ],
    { transpose: 12 },
  ),
  makePatch('STRING WEB', 'strings', 20, 0, [
    op(1, 0, 74, STR_MOD, {}),
    op(1, 0, 86, STR_SLOW, { velSens: 3 }),
    op(2, 0, 80, STR_BOW, { detune: 2 }),
    op(1, 0, 62, STR_MOD, {}),
    op(3, 0, 74, STR_SORD, { detune: -2 }),
    op(4, 0, 78, STR_BOW, { detune: 3 }),
  ]),
  makePatch('ARCO', 'strings', 21, 0, [
    op(1, 0, 76, STR_MOD, {}),
    op(1, 0, 92, STR_MARC, { velSens: 4 }),
    op(2, 0, 82, STR_BOW, { detune: 1 }),
    op(3, 0, 78, STR_SLOW, { detune: -1 }),
    op(2, 0, 64, STR_MOD, {}),
    op(4, 0, 76, STR_SORD, {}),
  ]),
  makePatch('MUTED BOW', 'strings', 22, 0, [
    op(1, 0, 72, STR_MOD, {}),
    op(1, 0, 84, STR_SORD, { velSens: 3 }),
    op(2, 0, 78, STR_MARC, { detune: 2 }),
    op(1, 0, 60, STR_MOD, {}),
    op(3, 0, 72, STR_BOW, { detune: -2 }),
    op(4, 0, 76, STR_SLOW, {}),
  ]),
  makePatch('BRIDGE', 'strings', 23, 0, [
    op(1, 0, 78, STR_MOD, {}),
    op(1, 0, 88, STR_SLOW, { velSens: 3 }),
    op(2, 0, 82, STR_BOW, { detune: 1 }),
    op(3, 0, 74, STR_MARC, { detune: -1 }),
    op(4, 0, 70, STR_SORD, {}),
    op(5, 0, 76, STR_BOW, { detune: 2 }),
  ]),
  makePatch('QUARTET', 'strings', 24, 0, [
    op(1, 0, 74, STR_MOD, {}),
    op(1, 0, 86, STR_BOW, { velSens: 3 }),
    op(2, 0, 82, STR_SLOW, {}),
    op(3, 0, 74, STR_SORD, { detune: -2 }),
    op(4, 0, 70, STR_MARC, { detune: 2 }),
    op(5, 0, 76, STR_BOW, { detune: 1 }),
  ]),
  makePatch('SORDINO', 'strings', 25, 0, [
    op(1, 0, 74, STR_MOD, {}),
    op(2, 0, 64, STR_MOD, {}),
    op(1, 0, 86, STR_SORD, { velSens: 3 }),
    op(1, 0, 60, STR_MOD, {}),
    op(2, 0, 78, STR_MARC, { detune: 2 }),
    op(3, 0, 76, STR_BOW, { detune: -2 }),
  ]),
  makePatch(
    'TREM LINE',
    'strings',
    28,
    0,
    [
      op(1, 0, 74, STR_MOD, {}),
      op(1, 0, 88, STR_BOW, { velSens: 3 }),
      op(2, 0, 62, STR_MOD, {}),
      op(2, 0, 82, STR_SLOW, { detune: 2 }),
      op(3, 0, 76, STR_SORD, { detune: -2 }),
      op(4, 0, 74, STR_BOW, { detune: 1 }),
    ],
    { lfo: { speed: 72, delay: 12, pmd: 10, amd: 28, waveform: 3 } },
  ),
  makePatch(
    'GLASS BOW',
    'strings',
    29,
    1,
    [
      op(2, 0, 82, STR_GLASS, {}),
      op(1, 0, 72, STR_MOD, {}),
      op(3, 0, 60, STR_MOD, {}),
      op(1, 0, 86, STR_BOW, { velSens: 3 }),
      op(4, 0, 74, STR_SLOW, { detune: 2 }),
      op(6, 0, 72, STR_SORD, {}),
    ],
    { transpose: 12 },
  ),
  makePatch(
    'DEEP BOW',
    'strings',
    30,
    0,
    [
      op(1, 0, 76, STR_MOD, {}),
      op(1, 0, 90, STR_SLOW, { velSens: 3 }),
      op(2, 0, 84, STR_BOW, { detune: -2 }),
      op(3, 0, 74, STR_SORD, {}),
      op(4, 0, 70, STR_MARC, { detune: 2 }),
      op(5, 0, 78, STR_SLOW, {}),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'CELLO SEA',
    'strings',
    31,
    0,
    [
      op(1, 0, 80, STR_MOD, {}),
      op(1, 0, 88, STR_BOW, { velSens: 3 }),
      op(2, 0, 84, STR_SLOW, { detune: 1 }),
      op(3, 0, 78, STR_SORD, { detune: -1 }),
      op(4, 0, 72, STR_MARC, {}),
      op(5, 0, 82, STR_BOW, {}),
    ],
    { transpose: -12 },
  ),
  makePatch('WARM HALL', 'strings', 0, 1, [
    op(1, 0, 78, STR_MOD, {}),
    op(2, 0, 66, STR_MOD, {}),
    op(3, 0, 64, STR_MOD, {}),
    op(1, 0, 90, STR_BOW, { velSens: 3 }),
    op(2, 0, 60, STR_MOD, {}),
    op(2, 0, 82, STR_SLOW, { detune: 1 }),
  ]),
  makePatch('CON SORD', 'strings', 2, 2, [
    op(1, 0, 76, STR_MOD, {}),
    op(2, 0, 64, STR_MOD, {}),
    op(1, 0, 90, STR_SORD, { velSens: 3 }),
    op(1, 0, 72, STR_MOD, {}),
    op(3, 0, 62, STR_MOD, {}),
    op(3, 0, 82, STR_MARC, { detune: -1 }),
  ]),
];

// ---------------------------------------------------------------------------
// Winds: flute and pipe voices, breathy attacks, few carriers with airy
// modulation and a soft chiff.
// ---------------------------------------------------------------------------

export const WINDS: readonly Preset[] = [
  makePatch('WHISTLE', 'winds', 15, 0, [
    op(1, 0, 74, WIND_MOD, {}),
    op(2, 0, 68, WIND_MOD, {}),
    op(1, 0, 62, WIND_AIR, {}),
    op(3, 0, 60, WIND_MOD, {}),
    op(2, 0, 58, WIND_MOD, {}),
    op(1, 0, 94, WIND_BREATH, { velSens: 3 }),
  ]),
  makePatch(
    'PICCOLO',
    'winds',
    16,
    2,
    [
      op(1, 0, 72, WIND_MOD, {}),
      op(2, 0, 68, WIND_MOD, {}),
      op(1, 0, 60, WIND_AIR, {}),
      op(3, 0, 62, WIND_MOD, {}),
      op(1, 0, 78, WIND_MOD, { detune: 1 }),
      op(1, 0, 92, WIND_AIR, { velSens: 3 }),
    ],
    { transpose: 12 },
  ),
  makePatch('OCARINA', 'winds', 17, 1, [
    op(1, 0, 76, WIND_MOD, {}),
    op(2, 0, 70, WIND_MOD, {}),
    op(3, 0, 64, WIND_MOD, {}),
    op(1, 0, 80, WIND_MOD, {}),
    op(1, 50, 70, WIND_MOD, {}),
    op(1, 0, 94, WIND_SOFT, { velSens: 4 }),
  ]),
  makePatch('PAN PIPE', 'winds', 0, 2, [
    op(1, 0, 76, WIND_MOD, {}),
    op(2, 0, 68, WIND_MOD, {}),
    op(3, 0, 64, WIND_MOD, {}),
    op(1, 0, 88, WIND_SOFT, { velSens: 3 }),
    op(2, 0, 60, WIND_MOD, {}),
    op(2, 0, 82, WIND_BREATH, { detune: 1 }),
  ]),
  makePatch('SOFT BLOW', 'winds', 1, 3, [
    op(1, 0, 70, WIND_MOD, {}),
    op(2, 0, 66, WIND_MOD, {}),
    op(3, 0, 62, WIND_MOD, {}),
    op(1, 0, 86, WIND_SOFT, { velSens: 4 }),
    op(1, 0, 78, WIND_MOD, {}),
    op(2, 0, 84, WIND_BREATH, { detune: -1 }),
  ]),
  makePatch('BREATH', 'winds', 2, 1, [
    op(1, 0, 72, WIND_MOD, {}),
    op(2, 0, 66, WIND_MOD, {}),
    op(1, 0, 90, WIND_AIR, { velSens: 4 }),
    op(1, 0, 64, WIND_MOD, {}),
    op(3, 0, 62, WIND_MOD, {}),
    op(2, 0, 84, WIND_BREATH, { detune: 1 }),
  ]),
  makePatch('RECORDER', 'winds', 3, 2, [
    op(1, 0, 74, WIND_MOD, {}),
    op(2, 0, 68, WIND_MOD, {}),
    op(1, 0, 92, WIND_SOFT, { velSens: 3 }),
    op(1, 0, 62, WIND_MOD, {}),
    op(3, 0, 64, WIND_MOD, {}),
    op(3, 0, 84, WIND_AIR, { detune: 1 }),
  ]),
  makePatch('AIR REED', 'winds', 6, 0, [
    op(1, 0, 74, WIND_MOD, {}),
    op(2, 0, 66, WIND_MOD, {}),
    op(1, 0, 64, WIND_MOD, {}),
    op(1, 0, 90, WIND_CHIFF, { velSens: 4 }),
    op(2, 0, 62, WIND_MOD, {}),
    op(2, 0, 82, WIND_BREATH, {}),
  ]),
  makePatch(
    'BASS FLUTE',
    'winds',
    8,
    1,
    [
      op(1, 0, 72, WIND_MOD, {}),
      op(2, 0, 66, WIND_MOD, {}),
      op(3, 0, 62, WIND_MOD, {}),
      op(1, 0, 90, WIND_SOFT, { velSens: 3 }),
      op(1, 0, 76, WIND_MOD, {}),
      op(1, 50, 84, WIND_BREATH, {}),
    ],
    { transpose: -12 },
  ),
  makePatch('FLUTE HEAD', 'winds', 10, 0, [
    op(1, 0, 74, WIND_MOD, {}),
    op(3, 0, 64, WIND_MOD, {}),
    op(1, 0, 92, WIND_AIR, { velSens: 3 }),
    op(1, 0, 60, WIND_MOD, {}),
    op(2, 0, 62, WIND_MOD, {}),
    op(2, 0, 84, WIND_SOFT, { detune: 1 }),
  ]),
  makePatch(
    'WHISPER',
    'winds',
    12,
    0,
    [
      op(1, 0, 72, WIND_MOD, {}),
      op(2, 0, 66, WIND_MOD, {}),
      op(3, 0, 62, WIND_MOD, {}),
      op(1, 0, 88, WIND_BREATH, { velSens: 4 }),
      op(1, 0, 64, WIND_MOD, {}),
      op(2, 0, 82, WIND_AIR, {}),
    ],
    { lfo: { speed: 30, delay: 10, pmd: 12, amd: 16, waveform: 0 } },
  ),
  makePatch('BIRCH PIPE', 'winds', 13, 1, [
    op(1, 0, 74, WIND_MOD, {}),
    op(2, 0, 66, WIND_MOD, {}),
    op(1, 0, 64, WIND_MOD, {}),
    op(2, 0, 92, WIND_HARD, { velSens: 4 }),
    op(3, 0, 62, WIND_MOD, {}),
    op(3, 0, 82, WIND_SOFT, { detune: -1 }),
  ]),
  makePatch('CLARION', 'winds', 14, 2, [
    op(1, 0, 72, WIND_MOD, {}),
    op(2, 0, 66, WIND_MOD, {}),
    op(3, 0, 62, WIND_MOD, {}),
    op(1, 0, 90, WIND_HARD, { velSens: 4 }),
    op(1, 0, 80, WIND_MOD, {}),
    op(2, 0, 84, WIND_BREATH, { detune: 1 }),
  ]),
  makePatch('CHIFF', 'winds', 18, 0, [
    op(1, 0, 74, WIND_MOD, {}),
    op(1, 0, 92, WIND_CHIFF, { velSens: 4 }),
    op(2, 0, 82, WIND_AIR, {}),
    op(1, 0, 60, WIND_MOD, {}),
    op(3, 0, 60, WIND_MOD, {}),
    op(4, 0, 78, WIND_SOFT, { detune: 1 }),
  ]),
  makePatch('SIGH', 'winds', 25, 0, [
    op(1, 0, 72, WIND_MOD, {}),
    op(2, 0, 64, WIND_MOD, {}),
    op(1, 0, 88, WIND_SOFT, { velSens: 3 }),
    op(1, 0, 60, WIND_MOD, {}),
    op(2, 0, 78, WIND_AIR, { detune: 1 }),
    op(3, 0, 74, WIND_BREATH, {}),
  ]),
  makePatch('LONG TONE', 'winds', 26, 1, [
    op(1, 0, 74, WIND_MOD, {}),
    op(2, 0, 64, WIND_MOD, {}),
    op(1, 0, 90, WIND_AIR, { velSens: 3 }),
    op(1, 0, 78, WIND_MOD, {}),
    op(3, 0, 78, WIND_SOFT, { detune: 1 }),
    op(4, 0, 74, WIND_BREATH, {}),
  ]),
];

// ---------------------------------------------------------------------------
// Reeds: odd-harmonic buzz, medium to high feedback, biting attacks.
// ---------------------------------------------------------------------------

export const REEDS: readonly Preset[] = [
  makePatch('OBOE', 'reeds', 0, 4, [
    op(1, 0, 80, REED_MOD, {}),
    op(3, 0, 74, REED_MOD, {}),
    op(5, 0, 68, REED_MOD, {}),
    op(1, 0, 92, REED_BITE, { velSens: 4 }),
    op(9, 0, 64, REED_MOD, {}),
    op(2, 0, 84, REED_HOLD, { detune: 1 }),
  ]),
  makePatch(
    'BASSOON',
    'reeds',
    1,
    4,
    [
      op(1, 0, 78, REED_MOD, {}),
      op(2, 0, 72, REED_MOD, {}),
      op(3, 0, 66, REED_MOD, {}),
      op(1, 0, 90, REED_BARK, { velSens: 4 }),
      op(1, 0, 84, REED_MOD, {}),
      op(2, 0, 82, REED_HOLD, { detune: -1 }),
    ],
    { transpose: -12 },
  ),
  makePatch('CLARINET', 'reeds', 2, 3, [
    op(1, 0, 78, REED_MOD, {}),
    op(3, 0, 70, REED_MOD, {}),
    op(1, 0, 92, REED_BITE, { velSens: 4 }),
    op(5, 0, 64, REED_MOD, {}),
    op(2, 0, 60, REED_MOD, {}),
    op(3, 0, 84, REED_HOLD, { detune: 1 }),
  ]),
  makePatch('ALTO SAX', 'reeds', 3, 5, [
    op(1, 0, 80, REED_MOD, {}),
    op(2, 0, 74, REED_MOD, {}),
    op(1, 0, 92, REED_BARK, { velSens: 4 }),
    op(3, 0, 66, REED_MOD, {}),
    op(5, 0, 68, REED_MOD, {}),
    op(2, 0, 86, REED_BITE, { detune: -1 }),
  ]),
  makePatch(
    'TENOR SAX',
    'reeds',
    4,
    4,
    [
      op(1, 0, 80, REED_MOD, {}),
      op(1, 0, 90, REED_BITE, { velSens: 4 }),
      op(3, 0, 72, REED_MOD, {}),
      op(2, 0, 82, REED_HOLD, { detune: 1 }),
      op(5, 0, 66, REED_MOD, {}),
      op(3, 0, 78, REED_MOD, {}),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'HARMONICA',
    'reeds',
    5,
    3,
    [
      op(1, 0, 78, REED_MOD, {}),
      op(1, 0, 88, REED_SOFT, { velSens: 4 }),
      op(2, 0, 70, REED_MOD, {}),
      op(2, 0, 82, REED_BITE, { detune: 1 }),
      op(3, 0, 64, REED_MOD, {}),
      op(4, 0, 80, REED_HOLD, {}),
    ],
    { transpose: 12 },
  ),
  makePatch('FREE REED', 'reeds', 6, 2, [
    op(1, 0, 78, REED_MOD, {}),
    op(2, 0, 72, REED_MOD, {}),
    op(3, 0, 68, REED_MOD, {}),
    op(1, 0, 90, REED_SOFT, { velSens: 4 }),
    op(2, 0, 70, REED_MOD, {}),
    op(2, 0, 84, REED_HOLD, { detune: 1 }),
  ]),
  makePatch(
    'BASS REED',
    'reeds',
    7,
    3,
    [
      op(1, 0, 78, REED_MOD, {}),
      op(2, 0, 72, REED_MOD, {}),
      op(1, 0, 76, REED_MOD, {}),
      op(1, 0, 90, REED_BARK, { velSens: 4 }),
      op(3, 0, 66, REED_MOD, {}),
      op(2, 0, 84, REED_BITE, { detune: 1 }),
    ],
    { transpose: -12 },
  ),
  makePatch('BARK REED', 'reeds', 8, 4, [
    op(1, 0, 82, REED_MOD, {}),
    op(3, 0, 74, REED_MOD, {}),
    op(5, 0, 68, REED_MOD, {}),
    op(1, 0, 92, REED_BARK, { velSens: 4 }),
    op(1, 0, 82, REED_MOD, {}),
    op(2, 0, 86, REED_HOLD, { detune: -1 }),
  ]),
  makePatch('SQUEEZE', 'reeds', 9, 3, [
    op(1, 0, 76, REED_MOD, {}),
    op(2, 0, 68, REED_MOD, {}),
    op(1, 0, 90, REED_SOFT, { velSens: 4 }),
    op(1, 0, 82, REED_MOD, {}),
    op(3, 0, 70, REED_MOD, {}),
    op(2, 0, 84, REED_BITE, { detune: 1 }),
  ]),
  makePatch('ACCORDION', 'reeds', 11, 3, [
    op(1, 0, 76, REED_MOD, {}),
    op(2, 0, 70, REED_MOD, {}),
    op(3, 0, 66, REED_MOD, {}),
    op(1, 0, 90, REED_BITE, { velSens: 3 }),
    op(2, 0, 80, REED_MOD, {}),
    op(4, 0, 84, REED_HOLD, { detune: -1 }),
  ]),
  makePatch(
    'BANDONEON',
    'reeds',
    12,
    4,
    [
      op(1, 0, 80, REED_MOD, {}),
      op(3, 0, 72, REED_MOD, {}),
      op(5, 0, 66, REED_MOD, {}),
      op(1, 0, 92, REED_BARK, { velSens: 4 }),
      op(1, 0, 82, REED_MOD, {}),
      op(2, 0, 86, REED_BITE, { detune: 1 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'MELODICA',
    'reeds',
    13,
    2,
    [
      op(1, 0, 76, REED_MOD, {}),
      op(2, 0, 68, REED_MOD, {}),
      op(3, 0, 64, REED_MOD, {}),
      op(1, 0, 90, REED_HOLD, { velSens: 4 }),
      op(2, 0, 66, REED_MOD, {}),
      op(2, 0, 84, REED_SOFT, { detune: 1 }),
    ],
    { transpose: 12 },
  ),
  makePatch(
    'BASS CLAR',
    'reeds',
    14,
    4,
    [
      op(1, 0, 80, REED_MOD, {}),
      op(3, 0, 72, REED_MOD, {}),
      op(5, 0, 68, REED_MOD, {}),
      op(1, 0, 92, REED_BARK, { velSens: 4 }),
      op(2, 0, 84, REED_MOD, {}),
      op(2, 0, 84, REED_HOLD, { detune: -1 }),
    ],
    { transpose: -12 },
  ),
  makePatch('TWIN REED', 'reeds', 19, 4, [
    op(1, 0, 78, REED_MOD, {}),
    op(3, 0, 72, REED_MOD, {}),
    op(1, 0, 92, REED_BITE, { velSens: 4 }),
    op(1, 0, 84, REED_MOD, {}),
    op(2, 0, 82, REED_HOLD, { detune: 1 }),
    op(3, 0, 80, REED_MOD, {}),
  ]),
  makePatch('REED CHOIR', 'reeds', 25, 2, [
    op(1, 0, 78, REED_MOD, {}),
    op(2, 0, 70, REED_MOD, {}),
    op(1, 0, 90, REED_SOFT, { velSens: 3 }),
    op(1, 0, 80, REED_MOD, {}),
    op(3, 0, 82, REED_HOLD, { detune: 1 }),
    op(4, 0, 80, REED_BITE, {}),
  ]),
];
