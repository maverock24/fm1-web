// Clean-room preset families B: plucks, brass, bells and FX/percussion, 16
// variations each. Every patch here is original sound design written for
// fm1-web; no data is copied from the factory bank, Dexed or any M-VAVE
// material.
//
// Builders and the Eg8 tuple shape come from families-a.ts (same folder,
// shared so both family files use one representation). Column order is
// ALGORITHM_TABLE order: index 0 is operator 6, index 5 is operator 1.

import type { Preset } from './index.ts';
import { makePatch, op } from './families-a.ts';
import type { Eg8 } from './families-a.ts';

// Pluck envelopes.
const PLUCK_HARD: Eg8 = [99, 82, 72, 80, 99, 30, 8, 0];
const PLUCK_MID: Eg8 = [99, 76, 68, 78, 99, 44, 16, 0];
const PLUCK_SOFT: Eg8 = [99, 70, 64, 76, 99, 52, 22, 0];
const PLUCK_RING: Eg8 = [99, 86, 78, 84, 99, 60, 34, 0];

// Brass envelopes: slower attack with a modulator that swells to full level.
const BRASS_OPEN: Eg8 = [88, 66, 82, 78, 84, 99, 92, 0];
const BRASS_SWELL: Eg8 = [80, 60, 78, 74, 78, 99, 94, 0];
const BRASS_BOLD: Eg8 = [92, 72, 86, 80, 88, 99, 96, 0];
const MOD_BRASS: Eg8 = [78, 64, 80, 76, 80, 98, 90, 0];

// Bell envelopes: fast strike, long ringing decay, no full sustain.
const BELL_HARD: Eg8 = [99, 68, 58, 62, 99, 68, 34, 0];
const BELL_SOFT: Eg8 = [99, 62, 54, 58, 99, 60, 28, 0];
const BELL_RING: Eg8 = [99, 74, 66, 68, 99, 76, 46, 0];
const MOD_BELL: Eg8 = [99, 74, 64, 68, 99, 70, 44, 0];

// FX envelopes: stabs, sustained drones and slow sweeps.
const FX_STAB: Eg8 = [99, 84, 74, 80, 99, 74, 46, 0];
const FX_SUSTAIN: Eg8 = [90, 84, 82, 78, 90, 92, 84, 0];
const FX_SWEEP: Eg8 = [72, 82, 84, 72, 84, 96, 90, 0];
const FX_SNAP: Eg8 = [99, 76, 66, 74, 99, 64, 40, 0];

// ---------------------------------------------------------------------------
// Plucks: 16 short percussive patches. Fast attack, decay to a low held
// level, bright high-ratio modulators that die faster than the carrier.
// ---------------------------------------------------------------------------

export const PLUCKS: readonly Preset[] = [
  makePatch('THORN PICK', 'plucks', 0, 3, [
    op(1, 0, 78, PLUCK_HARD, { velSens: 4 }),
    op(3, 0, 70, PLUCK_MID, { detune: 2, velSens: 5 }),
    undefined,
    op(1, 0, 96, PLUCK_HARD, { velSens: 4, krs: 3 }),
    op(2, 0, 64, PLUCK_MID, {}),
    op(1, 0, 88, PLUCK_MID, { detune: -1, velSens: 4 }),
  ]),
  makePatch(
    'GLINT',
    'plucks',
    1,
    4,
    [
      op(2, 0, 70, PLUCK_HARD, { detune: 1, velSens: 4 }),
      undefined,
      undefined,
      op(1, 0, 92, PLUCK_MID, { velSens: 4, krs: 2 }),
      op(1, 0, 80, PLUCK_HARD, { detune: -1, velSens: 5 }),
      op(1, 0, 95, PLUCK_HARD, { velSens: 3 }),
    ],
    { transpose: 12 },
  ),
  makePatch('BARE WIRE', 'plucks', 2, 3, [
    op(1, 0, 76, PLUCK_HARD, { velSens: 4 }),
    undefined,
    op(1, 0, 94, PLUCK_HARD, { velSens: 3, krs: 2 }),
    op(4, 0, 68, PLUCK_MID, { detune: 2, velSens: 5 }),
    undefined,
    op(1, 0, 88, PLUCK_SOFT, { detune: -1, velSens: 4 }),
  ]),
  makePatch('PLUCK BED', 'plucks', 4, 2, [
    op(1, 0, 74, PLUCK_MID, { velSens: 4 }),
    op(1, 0, 94, PLUCK_HARD, { velSens: 3 }),
    op(3, 0, 68, PLUCK_MID, { detune: 1, velSens: 5 }),
    op(1, 0, 86, PLUCK_MID, { velSens: 4 }),
    op(0, 50, 64, PLUCK_RING, {}),
    op(1, 0, 90, PLUCK_SOFT, { detune: -1, velSens: 3 }),
  ]),
  makePatch('KOTO DUST', 'plucks', 5, 3, [
    op(1, 0, 78, PLUCK_HARD, { detune: -1, velSens: 5 }),
    op(1, 0, 95, PLUCK_HARD, { velSens: 4, krs: 3 }),
    op(5, 0, 66, PLUCK_MID, { detune: 2, velSens: 5 }),
    op(1, 0, 86, PLUCK_MID, { velSens: 4 }),
    undefined,
    undefined,
  ]),
  makePatch(
    'PIQUANT',
    'plucks',
    6,
    2,
    [
      op(1, 0, 72, PLUCK_HARD, {}),
      undefined,
      op(2, 0, 66, PLUCK_MID, { detune: 1 }),
      op(1, 0, 93, PLUCK_HARD, { velSens: 4 }),
      op(3, 0, 68, PLUCK_MID, { velSens: 5 }),
      op(1, 0, 88, PLUCK_SOFT, { velSens: 4 }),
    ],
    { transpose: 12 },
  ),
  makePatch('SEED POD', 'plucks', 8, 4, [
    op(2, 0, 74, PLUCK_MID, { velSens: 4 }),
    undefined,
    op(0, 50, 64, PLUCK_MID, {}),
    op(1, 0, 94, PLUCK_HARD, { velSens: 3 }),
    op(1, 0, 80, PLUCK_HARD, { detune: -1, velSens: 4 }),
    op(1, 0, 90, PLUCK_MID, { velSens: 4 }),
  ]),
  makePatch('TICK WIRE', 'plucks', 10, 3, [
    op(1, 0, 76, PLUCK_HARD, { velSens: 5 }),
    op(3, 0, 68, PLUCK_MID, { detune: 2 }),
    op(1, 0, 93, PLUCK_SOFT, { velSens: 4 }),
    op(2, 0, 66, PLUCK_MID, {}),
    undefined,
    op(1, 0, 89, PLUCK_MID, { detune: -1, velSens: 4 }),
  ]),
  makePatch('BRIAR', 'plucks', 12, 3, [
    op(1, 0, 78, PLUCK_HARD, { velSens: 4 }),
    undefined,
    op(4, 0, 66, PLUCK_MID, { detune: 1 }),
    op(1, 0, 94, PLUCK_HARD, { velSens: 3, krs: 2 }),
    op(2, 0, 68, PLUCK_MID, {}),
    op(1, 0, 88, PLUCK_SOFT, { velSens: 4 }),
  ]),
  makePatch(
    'PING GRASS',
    'plucks',
    13,
    3,
    [
      op(1, 0, 74, PLUCK_MID, { detune: -1 }),
      op(2, 0, 68, PLUCK_MID, {}),
      op(1, 0, 62, PLUCK_MID, {}),
      op(1, 0, 93, PLUCK_HARD, { velSens: 4 }),
      undefined,
      op(1, 0, 88, PLUCK_SOFT, { detune: 1, velSens: 4 }),
    ],
    { transpose: 12 },
  ),
  makePatch('SNAP REED', 'plucks', 18, 2, [
    op(1, 0, 78, PLUCK_HARD, { velSens: 5 }),
    op(1, 0, 94, PLUCK_HARD, { velSens: 3, krs: 2 }),
    op(2, 0, 84, PLUCK_MID, { velSens: 4 }),
    op(3, 0, 66, PLUCK_MID, {}),
    undefined,
    op(1, 0, 88, PLUCK_SOFT, { velSens: 4 }),
  ]),
  makePatch('COLD DROP', 'plucks', 19, 3, [
    op(2, 0, 72, PLUCK_MID, { velSens: 4 }),
    undefined,
    op(1, 0, 92, PLUCK_HARD, { velSens: 4 }),
    op(1, 0, 76, PLUCK_HARD, { detune: 1, velSens: 5 }),
    op(1, 0, 89, PLUCK_SOFT, { velSens: 3 }),
    op(0, 50, 82, PLUCK_MID, { detune: -1, velSens: 4 }),
  ]),
  makePatch('WIRE BUD', 'plucks', 21, 3, [
    op(1, 0, 78, PLUCK_HARD, { velSens: 4, detune: -1 }),
    op(1, 0, 93, PLUCK_HARD, { velSens: 3, krs: 2 }),
    op(2, 0, 82, PLUCK_MID, { velSens: 4 }),
    op(0, 50, 74, PLUCK_SOFT, { velSens: 3 }),
    op(3, 0, 66, PLUCK_MID, {}),
    op(1, 0, 87, PLUCK_MID, { velSens: 4 }),
  ]),
  makePatch(
    'STACCATO',
    'plucks',
    22,
    2,
    [
      op(1, 0, 72, PLUCK_MID, {}),
      op(1, 0, 92, PLUCK_HARD, { velSens: 4 }),
      op(3, 0, 80, PLUCK_MID, { detune: 1, velSens: 5 }),
      undefined,
      op(1, 0, 88, PLUCK_SOFT, { velSens: 4 }),
      op(0, 50, 78, PLUCK_SOFT, { detune: -1, velSens: 4 }),
    ],
    { transpose: 12 },
  ),
  makePatch('SILICA', 'plucks', 27, 3, [
    op(1, 0, 88, PLUCK_HARD, {}),
    op(1, 0, 76, PLUCK_MID, { detune: 1 }),
    undefined,
    op(1, 0, 93, PLUCK_HARD, { velSens: 4 }),
    op(2, 0, 68, PLUCK_MID, {}),
    op(1, 0, 86, PLUCK_SOFT, { velSens: 4 }),
  ]),
  makePatch('WICKET', 'plucks', 28, 0, [
    op(2, 0, 74, PLUCK_MID, {}),
    op(1, 0, 93, PLUCK_HARD, { velSens: 4 }),
    op(4, 0, 66, PLUCK_MID, { detune: 2 }),
    op(1, 0, 86, PLUCK_SOFT, { velSens: 4 }),
    op(1, 0, 88, PLUCK_MID, { velSens: 3 }),
    op(3, 0, 72, PLUCK_SOFT, { detune: -1, velSens: 4 }),
  ]),
];

// ---------------------------------------------------------------------------
// Brass: 16 sustained horn patches. The modulator envelope swells after the
// carrier starts so the tone opens up; feedback adds the lip buzz.
// ---------------------------------------------------------------------------

export const BRASS: readonly Preset[] = [
  makePatch(
    'ALLOY HORN',
    'brass',
    0,
    5,
    [
      op(1, 0, 80, BRASS_SWELL, { detune: -1, velSens: 4 }),
      op(2, 0, 70, MOD_BRASS, { detune: 1, velSens: 4 }),
      undefined,
      op(1, 0, 97, BRASS_OPEN, { velSens: 3, krs: 2 }),
      op(1, 0, 72, MOD_BRASS, { velSens: 3 }),
      op(1, 0, 90, BRASS_OPEN, { detune: 1, velSens: 3 }),
    ],
    { transpose: -12 },
  ),
  makePatch(
    'COPPERLIP',
    'brass',
    1,
    4,
    [
      undefined,
      op(1, 0, 68, MOD_BRASS, {}),
      undefined,
      op(1, 0, 95, BRASS_OPEN, { velSens: 3 }),
      op(1, 0, 84, BRASS_SWELL, { detune: -1, velSens: 4 }),
      op(1, 0, 97, BRASS_BOLD, { velSens: 3, krs: 2 }),
    ],
    { transpose: -12 },
  ),
  makePatch('WARM TUSK', 'brass', 2, 4, [
    op(1, 0, 80, BRASS_SWELL, { detune: 1, velSens: 4 }),
    undefined,
    op(1, 0, 96, BRASS_OPEN, { velSens: 3 }),
    op(2, 0, 72, MOD_BRASS, { detune: -1 }),
    undefined,
    op(1, 0, 90, BRASS_BOLD, { detune: 1, velSens: 3 }),
  ]),
  makePatch('BOLD REED', 'brass', 3, 5, [
    op(1, 0, 82, BRASS_SWELL, { velSens: 4 }),
    op(2, 0, 68, MOD_BRASS, { detune: 1 }),
    op(1, 0, 96, BRASS_BOLD, { velSens: 3, krs: 2 }),
    op(1, 0, 72, MOD_BRASS, {}),
    op(3, 0, 66, MOD_BRASS, { detune: -1 }),
    op(1, 0, 92, BRASS_OPEN, { velSens: 3 }),
  ]),
  makePatch(
    'FANFARE',
    'brass',
    6,
    4,
    [
      op(1, 0, 78, BRASS_SWELL, { velSens: 4 }),
      undefined,
      op(2, 0, 70, MOD_BRASS, { detune: 1 }),
      op(1, 0, 97, BRASS_BOLD, { velSens: 3, krs: 2 }),
      op(1, 0, 74, MOD_BRASS, {}),
      op(1, 0, 92, BRASS_OPEN, { detune: -1, velSens: 3 }),
    ],
    { transpose: 12 },
  ),
  makePatch(
    'SLIDE HORN',
    'brass',
    7,
    5,
    [
      op(1, 0, 76, BRASS_SWELL, {}),
      op(1, 0, 68, MOD_BRASS, { detune: 1 }),
      op(1, 0, 84, BRASS_SWELL, { velSens: 4 }),
      op(1, 0, 97, BRASS_OPEN, { velSens: 3, krs: 2 }),
      op(2, 0, 70, MOD_BRASS, {}),
      op(1, 0, 90, BRASS_BOLD, { detune: 1, velSens: 3 }),
    ],
    { transpose: -12 },
  ),
  makePatch('SUN BRASS', 'brass', 9, 4, [
    op(1, 0, 74, BRASS_SWELL, { detune: -1 }),
    op(2, 0, 68, MOD_BRASS, {}),
    op(1, 0, 92, BRASS_OPEN, { velSens: 3 }),
    op(1, 0, 84, BRASS_SWELL, { velSens: 4 }),
    op(3, 0, 70, MOD_BRASS, { detune: 1 }),
    op(1, 0, 97, BRASS_BOLD, { velSens: 3, krs: 2 }),
  ]),
  makePatch('HONEY HORN', 'brass', 11, 4, [
    op(1, 0, 76, BRASS_SWELL, {}),
    op(2, 0, 70, MOD_BRASS, { detune: 1 }),
    op(0, 50, 64, MOD_BRASS, {}),
    op(1, 0, 96, BRASS_OPEN, { velSens: 3 }),
    op(1, 0, 82, BRASS_SWELL, { detune: -1, velSens: 4 }),
    op(1, 0, 94, BRASS_BOLD, { detune: 1, velSens: 3 }),
  ]),
  makePatch(
    'TIN TUSK',
    'brass',
    14,
    4,
    [
      op(1, 0, 74, BRASS_SWELL, {}),
      op(3, 0, 68, MOD_BRASS, { detune: 1 }),
      op(1, 0, 60, MOD_BRASS, {}),
      op(1, 0, 95, BRASS_OPEN, { velSens: 3, krs: 2 }),
      op(1, 0, 84, BRASS_SWELL, { velSens: 4 }),
      op(1, 0, 93, BRASS_BOLD, { detune: -1, velSens: 3 }),
    ],
    { transpose: 12 },
  ),
  makePatch('BRAZEN', 'brass', 15, 5, [
    op(1, 0, 86, BRASS_SWELL, { velSens: 4 }),
    op(2, 0, 68, MOD_BRASS, { detune: 1 }),
    undefined,
    undefined,
    op(1, 0, 72, MOD_BRASS, { detune: -1 }),
    op(1, 0, 98, BRASS_BOLD, { velSens: 3, krs: 2 }),
  ]),
  makePatch('MARCH BELL', 'brass', 16, 4, [
    op(1, 0, 76, BRASS_SWELL, {}),
    op(3, 0, 68, MOD_BRASS, { detune: 1 }),
    undefined,
    op(0, 50, 64, MOD_BRASS, {}),
    op(1, 0, 84, BRASS_SWELL, { velSens: 4 }),
    op(1, 0, 97, BRASS_BOLD, { velSens: 3, krs: 2 }),
  ]),
  makePatch(
    'ROUND HORN',
    'brass',
    17,
    5,
    [
      op(1, 0, 78, BRASS_SWELL, {}),
      op(2, 0, 70, MOD_BRASS, { detune: 1 }),
      undefined,
      op(1, 0, 86, BRASS_SWELL, { velSens: 4 }),
      op(1, 0, 72, MOD_BRASS, { detune: -1 }),
      op(1, 0, 97, BRASS_OPEN, { velSens: 3 }),
    ],
    { transpose: -12 },
  ),
  makePatch('TUBE LIP', 'brass', 20, 4, [
    op(1, 0, 74, BRASS_SWELL, {}),
    op(1, 0, 92, BRASS_OPEN, { velSens: 3 }),
    op(2, 0, 82, BRASS_BOLD, { detune: 1 }),
    op(1, 0, 82, BRASS_SWELL, { velSens: 4 }),
    op(1, 0, 94, BRASS_BOLD, { velSens: 3 }),
    op(0, 50, 86, BRASS_OPEN, { detune: -1 }),
  ]),
  makePatch('GOLD TUSK', 'brass', 21, 5, [
    op(1, 0, 82, BRASS_SWELL, { velSens: 4, detune: -1 }),
    op(1, 0, 94, BRASS_BOLD, { velSens: 3 }),
    op(2, 0, 82, BRASS_OPEN, { detune: 1 }),
    op(0, 50, 74, BRASS_SWELL, {}),
    op(3, 0, 68, MOD_BRASS, {}),
    op(1, 0, 90, BRASS_OPEN, { velSens: 3 }),
  ]),
  makePatch('CORNET', 'brass', 25, 4, [
    op(1, 0, 84, BRASS_SWELL, { velSens: 4 }),
    op(2, 0, 68, MOD_BRASS, { detune: 1 }),
    op(1, 0, 95, BRASS_BOLD, { velSens: 3 }),
    op(1, 0, 70, MOD_BRASS, {}),
    op(1, 0, 92, BRASS_OPEN, { velSens: 3 }),
    op(0, 50, 84, BRASS_SWELL, { detune: -1 }),
  ]),
  makePatch(
    'LOUD LIP',
    'brass',
    29,
    3,
    [
      op(1, 0, 90, BRASS_BOLD, { velSens: 3 }),
      op(1, 0, 80, BRASS_SWELL, { detune: 1, velSens: 4 }),
      op(2, 0, 70, MOD_BRASS, {}),
      op(1, 0, 95, BRASS_OPEN, { velSens: 3 }),
      op(0, 50, 86, BRASS_SWELL, { detune: -1 }),
      op(3, 0, 80, BRASS_BOLD, { velSens: 3 }),
    ],
    { transpose: 12 },
  ),
];

// ---------------------------------------------------------------------------
// Bells: 16 struck metal and glass patches. Inharmonic coarse/fine ratios
// with ringing decays; a few add a short pitch-envelope strike and light LFO
// shimmer.
// ---------------------------------------------------------------------------

export const BELLS: readonly Preset[] = [
  makePatch(
    'TAPE BELL',
    'bells',
    5,
    2,
    [
      op(3, 0, 78, BELL_HARD, { velSens: 4 }),
      op(1, 0, 94, BELL_HARD, { velSens: 4, krs: 2 }),
      op(7, 50, 68, MOD_BELL, { velSens: 5 }),
      op(1, 0, 84, BELL_RING, { velSens: 3 }),
      op(4, 0, 64, MOD_BELL, { detune: 2 }),
      op(0, 50, 88, BELL_SOFT, { detune: -1, velSens: 4 }),
    ],
    { lfo: { speed: 30, delay: 8, pmd: 4, amd: 10, waveform: 4 } },
  ),
  makePatch(
    'ICE CHIME',
    'bells',
    6,
    2,
    [
      op(5, 0, 76, BELL_HARD, { velSens: 5 }),
      undefined,
      op(11, 0, 66, MOD_BELL, { detune: 2 }),
      op(1, 0, 95, BELL_HARD, { velSens: 4, krs: 3 }),
      op(7, 0, 70, MOD_BELL, {}),
      op(0, 50, 90, BELL_SOFT, { velSens: 4 }),
    ],
    {
      transpose: 12,
      pitchEnv: {
        r1: 99,
        r2: 60,
        r3: 70,
        r4: 90,
        l1: 62,
        l2: 50,
        l3: 50,
        l4: 50,
      },
    },
  ),
  makePatch(
    'ALUM BELL',
    'bells',
    7,
    3,
    [
      op(4, 0, 74, BELL_HARD, {}),
      op(1, 0, 66, MOD_BELL, { detune: 1 }),
      op(11, 50, 80, BELL_RING, { velSens: 4 }),
      op(1, 0, 95, BELL_HARD, { velSens: 4 }),
      op(9, 0, 68, MOD_BELL, { detune: -1 }),
      op(0, 50, 88, BELL_SOFT, { velSens: 3 }),
    ],
    { lfo: { speed: 26, delay: 0, pmd: 3, amd: 8, waveform: 4 } },
  ),
  makePatch(
    'STAR ANVIL',
    'bells',
    9,
    3,
    [
      op(7, 0, 78, BELL_HARD, { velSens: 5 }),
      op(3, 50, 68, MOD_BELL, { detune: 1 }),
      op(1, 0, 94, BELL_HARD, { velSens: 4 }),
      op(1, 0, 84, BELL_RING, { velSens: 4 }),
      op(14, 0, 70, MOD_BELL, {}),
      op(1, 0, 92, BELL_SOFT, { velSens: 3 }),
    ],
    {
      pitchEnv: {
        r1: 99,
        r2: 66,
        r3: 72,
        r4: 90,
        l1: 58,
        l2: 50,
        l3: 50,
        l4: 50,
      },
    },
  ),
  makePatch(
    'GLASS GONG',
    'bells',
    11,
    3,
    [
      op(9, 0, 76, BELL_HARD, {}),
      op(3, 0, 68, MOD_BELL, { detune: 1 }),
      op(7, 50, 64, MOD_BELL, {}),
      op(1, 0, 95, BELL_HARD, { velSens: 4 }),
      op(1, 0, 80, BELL_RING, { velSens: 4 }),
      op(0, 50, 89, BELL_SOFT, { detune: -1, velSens: 3 }),
    ],
    { transpose: -12 },
  ),
  makePatch('TEMPLE TIN', 'bells', 13, 2, [
    op(3, 0, 76, BELL_RING, {}),
    op(5, 0, 68, MOD_BELL, { detune: 2 }),
    op(2, 0, 62, MOD_BELL, {}),
    op(1, 0, 94, BELL_HARD, { velSens: 4 }),
    op(7, 0, 66, MOD_BELL, { detune: -1 }),
    op(0, 50, 90, BELL_SOFT, { velSens: 3 }),
  ]),
  makePatch(
    'SLEIGH TIN',
    'bells',
    15,
    3,
    [
      op(1, 0, 84, BELL_HARD, { velSens: 4 }),
      op(5, 0, 68, MOD_BELL, { detune: 1 }),
      undefined,
      undefined,
      op(3, 0, 70, MOD_BELL, {}),
      op(1, 0, 97, BELL_HARD, { velSens: 3, krs: 2 }),
    ],
    {
      transpose: 12,
      lfo: { speed: 34, delay: 0, pmd: 4, amd: 12, waveform: 0 },
    },
  ),
  makePatch(
    'FROST TOLL',
    'bells',
    17,
    3,
    [
      op(7, 0, 80, BELL_HARD, { velSens: 5 }),
      op(3, 50, 70, MOD_BELL, { detune: 1 }),
      op(11, 0, 66, MOD_BELL, {}),
      op(1, 0, 84, BELL_RING, { velSens: 4 }),
      op(5, 0, 72, MOD_BELL, { detune: -1 }),
      op(1, 0, 96, BELL_HARD, { velSens: 3 }),
    ],
    { lfo: { speed: 28, delay: 12, pmd: 5, amd: 8, waveform: 4 } },
  ),
  makePatch(
    'MOON BELL',
    'bells',
    20,
    2,
    [
      op(1, 0, 72, BELL_RING, {}),
      op(1, 0, 92, BELL_HARD, { velSens: 4 }),
      op(3, 0, 84, BELL_RING, { detune: 1 }),
      op(7, 0, 78, BELL_HARD, { velSens: 4 }),
      op(1, 0, 90, BELL_SOFT, { detune: -1 }),
      op(0, 50, 86, BELL_RING, { velSens: 3 }),
    ],
    {
      pitchEnv: {
        r1: 99,
        r2: 64,
        r3: 70,
        r4: 90,
        l1: 56,
        l2: 50,
        l3: 50,
        l4: 50,
      },
    },
  ),
  makePatch(
    'CLEAR TOLL',
    'bells',
    22,
    0,
    [
      op(1, 0, 68, BELL_RING, {}),
      op(1, 0, 93, BELL_HARD, { velSens: 4 }),
      op(5, 0, 82, BELL_SOFT, { detune: 1 }),
      op(3, 0, 64, MOD_BELL, {}),
      op(1, 0, 90, BELL_SOFT, { velSens: 3 }),
      op(0, 50, 84, BELL_RING, { detune: -1, velSens: 4 }),
    ],
    { transpose: 12 },
  ),
  makePatch('BIMBLE', 'bells', 25, 2, [
    op(1, 0, 74, BELL_HARD, {}),
    op(4, 0, 66, MOD_BELL, { detune: 1 }),
    op(1, 0, 94, BELL_HARD, { velSens: 4 }),
    op(7, 0, 68, MOD_BELL, {}),
    op(1, 0, 90, BELL_RING, { velSens: 3 }),
    op(0, 50, 84, BELL_SOFT, { detune: -1 }),
  ]),
  makePatch('TIN BELL', 'bells', 27, 2, [
    op(1, 0, 86, BELL_HARD, {}),
    op(3, 0, 76, BELL_RING, { detune: 1 }),
    undefined,
    op(1, 0, 94, BELL_HARD, { velSens: 4 }),
    op(5, 0, 68, MOD_BELL, {}),
    op(1, 0, 90, BELL_SOFT, { velSens: 3 }),
  ]),
  makePatch(
    'SPIRE BELL',
    'bells',
    30,
    2,
    [
      op(7, 0, 78, BELL_HARD, { velSens: 4 }),
      op(1, 0, 95, BELL_HARD, { velSens: 4 }),
      op(3, 0, 84, BELL_RING, { detune: 1 }),
      op(1, 50, 80, BELL_SOFT, {}),
      op(5, 0, 74, BELL_SOFT, { detune: -1 }),
      op(0, 50, 82, BELL_RING, { velSens: 3 }),
    ],
    { lfo: { speed: 24, delay: 0, pmd: 4, amd: 10, waveform: 4 } },
  ),
  makePatch(
    'DEW CHIME',
    'bells',
    31,
    1,
    [
      op(1, 0, 88, BELL_RING, { velSens: 3 }),
      op(0, 50, 84, BELL_SOFT, { detune: 1 }),
      op(3, 0, 78, BELL_SOFT, { detune: -1 }),
      op(5, 0, 70, BELL_SOFT, {}),
      op(7, 0, 64, BELL_SOFT, { detune: 2 }),
      op(11, 0, 58, BELL_SOFT, { detune: -2 }),
    ],
    {
      transpose: 12,
      lfo: { speed: 32, delay: 6, pmd: 3, amd: 8, waveform: 4 },
    },
  ),
  makePatch('TINKLE', 'bells', 23, 2, [
    op(1, 0, 72, BELL_RING, {}),
    op(1, 0, 93, BELL_HARD, { velSens: 4 }),
    op(3, 0, 84, BELL_SOFT, { detune: 1 }),
    op(7, 0, 76, BELL_SOFT, { detune: -1 }),
    op(5, 0, 78, BELL_RING, {}),
    op(0, 50, 86, BELL_SOFT, { velSens: 3 }),
  ]),
  makePatch(
    'DUSK BELL',
    'bells',
    16,
    2,
    [
      op(1, 0, 74, BELL_HARD, {}),
      op(3, 0, 68, MOD_BELL, { detune: 1 }),
      undefined,
      op(1, 50, 64, MOD_BELL, {}),
      op(7, 0, 80, BELL_RING, { velSens: 4 }),
      op(1, 0, 96, BELL_HARD, { velSens: 4, krs: 2 }),
    ],
    { lfo: { speed: 26, delay: 14, pmd: 4, amd: 8, waveform: 4 } },
  ),
];

// ---------------------------------------------------------------------------
// FX/percussion: 16 cold-room sound effects and percussion hits: fixed-mode
// operators, heavy feedback, fast sample-and-hold LFO, pitch-envelope sweeps
// and additive drones.
// ---------------------------------------------------------------------------

export const FX: readonly Preset[] = [
  makePatch(
    'DOOR HINGE',
    'fx',
    8,
    6,
    [
      op(1, 0, 78, FX_STAB, {}),
      op(1, 50, 68, FX_SNAP, { detune: 2 }),
      op(0, 50, 72, FX_SUSTAIN, {}),
      op(1, 0, 94, FX_STAB, { velSens: 3 }),
      op(3, 0, 86, FX_SUSTAIN, { velSens: 4 }),
      op(1, 0, 92, FX_STAB, { detune: -2, velSens: 3 }),
    ],
    {
      lfo: { speed: 72, delay: 0, pmd: 14, amd: 20, waveform: 5 },
      pitchEnv: {
        r1: 99,
        r2: 54,
        r3: 60,
        r4: 70,
        l1: 74,
        l2: 28,
        l3: 42,
        l4: 50,
      },
    },
  ),
  makePatch(
    'RADIO SEA',
    'fx',
    12,
    7,
    [
      op(5, 0, 88, FX_SWEEP, { velSens: 3 }),
      op(1, 0, 72, FX_SWEEP, { detune: 2 }),
      op(3, 0, 74, FX_SUSTAIN, { detune: -2 }),
      op(1, 0, 94, FX_SUSTAIN, { velSens: 3 }),
      op(0, 50, 66, FX_SWEEP, {}),
      op(1, 0, 88, FX_SWEEP, { detune: 1 }),
    ],
    { lfo: { speed: 58, delay: 4, pmd: 22, amd: 30, waveform: 5 } },
  ),
  makePatch(
    'MOTOR HUMM',
    'fx',
    14,
    6,
    [
      op(1, 0, 82, FX_SUSTAIN, {}),
      op(2, 0, 74, FX_SUSTAIN, { detune: 2 }),
      op(0, 50, 76, FX_SUSTAIN, {}),
      op(1, 0, 95, FX_SUSTAIN, { velSens: 2 }),
      op(7, 0, 88, FX_SUSTAIN, { velSens: 3 }),
      op(1, 0, 94, FX_SUSTAIN, { velSens: 2 }),
    ],
    {
      transpose: -12,
      lfo: { speed: 66, delay: 0, pmd: 8, amd: 42, waveform: 3 },
    },
  ),
  makePatch(
    'TAPE WRECK',
    'fx',
    15,
    7,
    [
      op(1, 0, 88, FX_SWEEP, {}),
      op(5, 0, 82, FX_SWEEP, { detune: 3 }),
      op(2, 0, 74, FX_SUSTAIN, {}),
      op(7, 0, 78, FX_SWEEP, {}),
      op(0, 50, 72, FX_SWEEP, {}),
      op(1, 0, 96, FX_SWEEP, { velSens: 2 }),
    ],
    {
      lfo: { speed: 84, delay: 10, pmd: 36, amd: 24, waveform: 5 },
      pitchEnv: {
        r1: 96,
        r2: 70,
        r3: 64,
        r4: 80,
        l1: 22,
        l2: 76,
        l3: 58,
        l4: 50,
      },
    },
  ),
  makePatch(
    'GULLET',
    'fx',
    16,
    7,
    [
      op(3, 0, 86, FX_SUSTAIN, {}),
      op(1, 0, 76, FX_SUSTAIN, { detune: 2 }),
      op(5, 0, 78, FX_SWEEP, {}),
      op(2, 0, 70, FX_SUSTAIN, {}),
      op(1, 0, 90, FX_SUSTAIN, { velSens: 3 }),
      op(1, 0, 96, FX_SUSTAIN, { velSens: 2 }),
    ],
    { lfo: { speed: 90, delay: 0, pmd: 18, amd: 36, waveform: 3 } },
  ),
  makePatch(
    'VOID SIREN',
    'fx',
    17,
    6,
    [
      op(1, 0, 84, FX_SWEEP, {}),
      op(2, 0, 76, FX_SWEEP, { detune: 2 }),
      op(0, 50, 72, FX_SUSTAIN, {}),
      op(4, 0, 90, FX_SWEEP, { velSens: 3 }),
      op(1, 0, 78, FX_SWEEP, {}),
      op(1, 0, 98, FX_SWEEP, { velSens: 2 }),
    ],
    {
      lfo: { speed: 50, delay: 20, pmd: 24, amd: 10, waveform: 0 },
      pitchEnv: {
        r1: 72,
        r2: 64,
        r3: 60,
        r4: 76,
        l1: 20,
        l2: 80,
        l3: 64,
        l4: 50,
      },
    },
  ),
  makePatch(
    'COLD SPARK',
    'fx',
    21,
    5,
    [
      op(3, 60, 84, FX_STAB, { velSens: 4, mode: 'fixed' }),
      op(1, 0, 95, FX_STAB, { velSens: 3 }),
      op(3, 0, 80, FX_STAB, { detune: 1 }),
      op(7, 0, 74, FX_STAB, {}),
      op(1, 0, 70, FX_STAB, {}),
      op(0, 50, 86, FX_STAB, { velSens: 3 }),
    ],
    {
      transpose: 12,
      lfo: { speed: 78, delay: 0, pmd: 10, amd: 28, waveform: 5 },
    },
  ),
  makePatch(
    'PIPE KNOCK',
    'fx',
    22,
    4,
    [
      op(2, 0, 80, FX_STAB, {}),
      op(1, 0, 93, FX_STAB, { velSens: 4 }),
      op(5, 50, 82, FX_STAB, { detune: 2 }),
      op(1, 0, 70, FX_STAB, {}),
      op(1, 0, 90, FX_SUSTAIN, { velSens: 3 }),
      op(0, 50, 84, FX_STAB, { velSens: 3 }),
    ],
    { lfo: { speed: 64, delay: 6, pmd: 12, amd: 20, waveform: 5 } },
  ),
  makePatch(
    'WIND PIPE',
    'fx',
    24,
    6,
    [
      op(1, 0, 86, FX_SUSTAIN, {}),
      op(1, 0, 94, FX_SUSTAIN, { velSens: 2 }),
      op(0, 50, 88, FX_SWEEP, { detune: 2 }),
      op(3, 0, 80, FX_SUSTAIN, { detune: -2 }),
      op(2, 80, 74, FX_SWEEP, { mode: 'fixed' }),
      op(1, 0, 92, FX_SUSTAIN, { velSens: 2 }),
    ],
    { lfo: { speed: 60, delay: 0, pmd: 20, amd: 34, waveform: 5 } },
  ),
  makePatch(
    'SONAR',
    'fx',
    26,
    5,
    [
      op(1, 0, 80, FX_STAB, {}),
      op(3, 0, 74, FX_STAB, { detune: 1 }),
      op(1, 0, 92, FX_STAB, { velSens: 3 }),
      op(4, 0, 82, FX_SWEEP, { velSens: 3 }),
      op(1, 0, 94, FX_SWEEP, { velSens: 2 }),
      op(0, 50, 82, FX_STAB, {}),
    ],
    {
      pitchEnv: {
        r1: 84,
        r2: 60,
        r3: 58,
        r4: 74,
        l1: 86,
        l2: 34,
        l3: 50,
        l4: 50,
      },
    },
  ),
  makePatch(
    'GLITCH',
    'fx',
    27,
    5,
    [
      op(7, 0, 90, FX_STAB, { velSens: 4 }),
      op(1, 0, 80, FX_STAB, { detune: 2 }),
      op(3, 20, 74, FX_STAB, { mode: 'fixed' }),
      op(1, 0, 95, FX_STAB, { velSens: 3 }),
      op(2, 0, 72, FX_STAB, {}),
      op(0, 50, 88, FX_STAB, { velSens: 3 }),
    ],
    { lfo: { speed: 96, delay: 0, pmd: 30, amd: 40, waveform: 5 } },
  ),
  makePatch(
    'STEAM VENT',
    'fx',
    28,
    4,
    [
      op(3, 0, 86, FX_SWEEP, {}),
      op(1, 0, 94, FX_SWEEP, { velSens: 3 }),
      op(7, 0, 78, FX_SWEEP, { detune: 2 }),
      op(1, 0, 88, FX_SUSTAIN, { velSens: 3 }),
      op(0, 50, 84, FX_SUSTAIN, {}),
      op(1, 0, 90, FX_SWEEP, { detune: -1 }),
    ],
    { lfo: { speed: 82, delay: 0, pmd: 16, amd: 30, waveform: 5 } },
  ),
  makePatch(
    'LASER FOG',
    'fx',
    29,
    5,
    [
      op(1, 0, 90, FX_STAB, { velSens: 3 }),
      op(3, 0, 84, FX_STAB, { velSens: 4 }),
      op(1, 0, 76, FX_STAB, { detune: 1 }),
      op(1, 0, 94, FX_STAB, { velSens: 3 }),
      op(0, 50, 84, FX_STAB, {}),
      op(5, 0, 80, FX_STAB, { detune: -1 }),
    ],
    {
      transpose: 12,
      pitchEnv: {
        r1: 96,
        r2: 56,
        r3: 64,
        r4: 80,
        l1: 92,
        l2: 30,
        l3: 50,
        l4: 50,
      },
    },
  ),
  makePatch(
    'ICE NEEDLE',
    'fx',
    30,
    5,
    [
      op(1, 0, 84, FX_STAB, {}),
      op(1, 0, 95, FX_STAB, { velSens: 4 }),
      op(5, 0, 86, FX_STAB, { detune: 2 }),
      op(0, 50, 80, FX_STAB, {}),
      op(3, 0, 78, FX_STAB, { detune: -1 }),
      op(7, 0, 74, FX_STAB, {}),
    ],
    {
      transpose: 12,
      lfo: { speed: 88, delay: 0, pmd: 22, amd: 18, waveform: 5 },
    },
  ),
  makePatch(
    'ROTOR',
    'fx',
    31,
    4,
    [
      op(1, 0, 90, FX_SUSTAIN, { velSens: 2 }),
      op(2, 0, 86, FX_SUSTAIN, { detune: 2 }),
      op(3, 0, 80, FX_SUSTAIN, { detune: -2 }),
      op(5, 0, 76, FX_SUSTAIN, {}),
      op(7, 0, 70, FX_SUSTAIN, { detune: 1 }),
      op(1, 50, 84, FX_SUSTAIN, {}),
    ],
    { lfo: { speed: 94, delay: 0, pmd: 26, amd: 44, waveform: 3 } },
  ),
  makePatch(
    'SWAMP BUZZ',
    'fx',
    19,
    7,
    [
      op(1, 0, 82, FX_SUSTAIN, {}),
      op(4, 0, 78, FX_SUSTAIN, { detune: 2 }),
      op(1, 0, 94, FX_SUSTAIN, { velSens: 3 }),
      op(1, 0, 90, FX_SUSTAIN, { velSens: 4 }),
      op(2, 0, 86, FX_SUSTAIN, { detune: -1 }),
      op(0, 50, 80, FX_SUSTAIN, {}),
    ],
    {
      transpose: -12,
      lfo: { speed: 70, delay: 0, pmd: 12, amd: 46, waveform: 5 },
    },
  ),
];
