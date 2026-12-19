import { describe, expect, it } from 'vitest';
import { carriersOf } from './algorithms.ts';
import { clampPatch, defaultPatch, validatePatch } from './patch.ts';
import type { OpMode, OperatorPatch, Patch } from './types.ts';

function patched(mutate: (p: Patch) => void): Patch {
  const p = defaultPatch();
  mutate(p);
  return p;
}

interface ClampCase {
  field: string;
  get: (p: Patch) => number;
  set: (p: Patch, value: number) => void;
  below: number;
  belowClamped: number;
  above: number;
  aboveClamped: number;
}

function range099(
  field: string,
  get: (p: Patch) => number,
  set: (p: Patch, value: number) => void,
): ClampCase {
  return {
    field,
    get,
    set,
    below: -1,
    belowClamped: 0,
    above: 100,
    aboveClamped: 99,
  };
}

function opCase(
  index: number,
  name: string,
  get: (op: OperatorPatch) => number,
  set: (op: OperatorPatch, value: number) => void,
  below: number,
  belowClamped: number,
  above: number,
  aboveClamped: number,
): ClampCase {
  return {
    field: `operators[${index}].${name}`,
    get: (p) => get(p.operators[index]),
    set: (p, value) => set(p.operators[index], value),
    below,
    belowClamped,
    above,
    aboveClamped,
  };
}

const globals: ClampCase[] = [
  {
    field: 'algorithm',
    get: (p) => p.algorithm,
    set: (p, v) => {
      p.algorithm = v;
    },
    below: -1,
    belowClamped: 0,
    above: 32,
    aboveClamped: 31,
  },
  {
    field: 'feedback',
    get: (p) => p.feedback,
    set: (p, v) => {
      p.feedback = v;
    },
    below: -1,
    belowClamped: 0,
    above: 8,
    aboveClamped: 7,
  },
  {
    field: 'transpose',
    get: (p) => p.transpose,
    set: (p, v) => {
      p.transpose = v;
    },
    below: -25,
    belowClamped: -24,
    above: 25,
    aboveClamped: 24,
  },
  {
    field: 'opEnableMask',
    get: (p) => p.opEnableMask,
    set: (p, v) => {
      p.opEnableMask = v;
    },
    below: -1,
    belowClamped: 0,
    above: 64,
    aboveClamped: 63,
  },
];

const pitchEnvCases: ClampCase[] = [
  range099(
    'pitchEnv.r1',
    (p) => p.pitchEnv.r1,
    (p, v) => {
      p.pitchEnv.r1 = v;
    },
  ),
  range099(
    'pitchEnv.r2',
    (p) => p.pitchEnv.r2,
    (p, v) => {
      p.pitchEnv.r2 = v;
    },
  ),
  range099(
    'pitchEnv.r3',
    (p) => p.pitchEnv.r3,
    (p, v) => {
      p.pitchEnv.r3 = v;
    },
  ),
  range099(
    'pitchEnv.r4',
    (p) => p.pitchEnv.r4,
    (p, v) => {
      p.pitchEnv.r4 = v;
    },
  ),
  range099(
    'pitchEnv.l1',
    (p) => p.pitchEnv.l1,
    (p, v) => {
      p.pitchEnv.l1 = v;
    },
  ),
  range099(
    'pitchEnv.l2',
    (p) => p.pitchEnv.l2,
    (p, v) => {
      p.pitchEnv.l2 = v;
    },
  ),
  range099(
    'pitchEnv.l3',
    (p) => p.pitchEnv.l3,
    (p, v) => {
      p.pitchEnv.l3 = v;
    },
  ),
  range099(
    'pitchEnv.l4',
    (p) => p.pitchEnv.l4,
    (p, v) => {
      p.pitchEnv.l4 = v;
    },
  ),
];

const lfoCases: ClampCase[] = [
  range099(
    'lfo.speed',
    (p) => p.lfo.speed,
    (p, v) => {
      p.lfo.speed = v;
    },
  ),
  range099(
    'lfo.delay',
    (p) => p.lfo.delay,
    (p, v) => {
      p.lfo.delay = v;
    },
  ),
  range099(
    'lfo.pmd',
    (p) => p.lfo.pmd,
    (p, v) => {
      p.lfo.pmd = v;
    },
  ),
  range099(
    'lfo.amd',
    (p) => p.lfo.amd,
    (p, v) => {
      p.lfo.amd = v;
    },
  ),
  {
    field: 'lfo.waveform',
    get: (p) => p.lfo.waveform,
    set: (p, v) => {
      p.lfo.waveform = v;
    },
    below: -1,
    belowClamped: 0,
    above: 6,
    aboveClamped: 5,
  },
];

const operatorCases: ClampCase[] = [];
for (let i = 0; i < 6; i++) {
  operatorCases.push(
    opCase(
      i,
      'r1',
      (op) => op.r1,
      (op, v) => {
        op.r1 = v;
      },
      -1,
      0,
      100,
      99,
    ),
    opCase(
      i,
      'r2',
      (op) => op.r2,
      (op, v) => {
        op.r2 = v;
      },
      -1,
      0,
      100,
      99,
    ),
    opCase(
      i,
      'r3',
      (op) => op.r3,
      (op, v) => {
        op.r3 = v;
      },
      -1,
      0,
      100,
      99,
    ),
    opCase(
      i,
      'r4',
      (op) => op.r4,
      (op, v) => {
        op.r4 = v;
      },
      -1,
      0,
      100,
      99,
    ),
    opCase(
      i,
      'l1',
      (op) => op.l1,
      (op, v) => {
        op.l1 = v;
      },
      -1,
      0,
      100,
      99,
    ),
    opCase(
      i,
      'l2',
      (op) => op.l2,
      (op, v) => {
        op.l2 = v;
      },
      -1,
      0,
      100,
      99,
    ),
    opCase(
      i,
      'l3',
      (op) => op.l3,
      (op, v) => {
        op.l3 = v;
      },
      -1,
      0,
      100,
      99,
    ),
    opCase(
      i,
      'l4',
      (op) => op.l4,
      (op, v) => {
        op.l4 = v;
      },
      -1,
      0,
      100,
      99,
    ),
    opCase(
      i,
      'krs',
      (op) => op.krs,
      (op, v) => {
        op.krs = v;
      },
      -1,
      0,
      8,
      7,
    ),
    opCase(
      i,
      'velSens',
      (op) => op.velSens,
      (op, v) => {
        op.velSens = v;
      },
      -1,
      0,
      8,
      7,
    ),
    opCase(
      i,
      'keyScaling',
      (op) => op.keyScaling,
      (op, v) => {
        op.keyScaling = v;
      },
      -1,
      0,
      100,
      99,
    ),
    opCase(
      i,
      'coarse',
      (op) => op.coarse,
      (op, v) => {
        op.coarse = v;
      },
      -1,
      0,
      32,
      31,
    ),
    opCase(
      i,
      'fine',
      (op) => op.fine,
      (op, v) => {
        op.fine = v;
      },
      -1,
      0,
      100,
      99,
    ),
    opCase(
      i,
      'detune',
      (op) => op.detune,
      (op, v) => {
        op.detune = v;
      },
      -8,
      -7,
      8,
      7,
    ),
    opCase(
      i,
      'outputLevel',
      (op) => op.outputLevel,
      (op, v) => {
        op.outputLevel = v;
      },
      -1,
      0,
      100,
      99,
    ),
  );
}

const clampCases: ClampCase[] = [
  ...globals,
  ...pitchEnvCases,
  ...lfoCases,
  ...operatorCases,
];

describe('clampPatch', () => {
  it('covers every numeric field of Patch', () => {
    // 4 globals + 8 pitchEnv + 5 lfo + 6 operators * 15 numeric fields.
    expect(clampCases).toHaveLength(107);
  });

  it('clamps below the minimum on every range', () => {
    for (const c of clampCases) {
      const out = clampPatch(
        patched((p) => {
          c.set(p, c.below);
        }),
      );
      expect(c.get(out), `${c.field} clamped from ${c.below}`).toBe(
        c.belowClamped,
      );
    }
  });

  it('clamps above the maximum on every range', () => {
    for (const c of clampCases) {
      const out = clampPatch(
        patched((p) => {
          c.set(p, c.above);
        }),
      );
      expect(c.get(out), `${c.field} clamped from ${c.above}`).toBe(
        c.aboveClamped,
      );
    }
  });

  it('accepts the clamped boundary literals under validatePatch', () => {
    for (const c of clampCases) {
      expect(
        validatePatch(
          patched((p) => {
            c.set(p, c.belowClamped);
          }),
        ),
        `${c.field} at ${c.belowClamped}`,
      ).toEqual([]);
      expect(
        validatePatch(
          patched((p) => {
            c.set(p, c.aboveClamped);
          }),
        ),
        `${c.field} at ${c.aboveClamped}`,
      ).toEqual([]);
    }
  });

  it('truncates the name to 10 characters and keeps a 10-char name', () => {
    const long = clampPatch(
      patched((p) => {
        p.name = 'ABCDEFGHIJK';
      }),
    );
    expect(long.name).toBe('ABCDEFGHIJ');
    const exact = clampPatch(
      patched((p) => {
        p.name = 'TENCHARS10';
      }),
    );
    expect(exact.name).toBe('TENCHARS10');
  });

  it('maps an unknown operator mode to ratio and keeps fixed', () => {
    const bogus = clampPatch(
      patched((p) => {
        (p.operators[0] as { mode: string }).mode = 'bogus';
      }),
    );
    expect(bogus.operators[0].mode).toBe('ratio');
    const fixed = clampPatch(
      patched((p) => {
        p.operators[0].mode = 'fixed';
      }),
    );
    expect(fixed.operators[0].mode).toBe('fixed');
  });

  it('returns a valid patch when every field is out of range', () => {
    const low = clampPatch(
      patched((p) => {
        for (const c of clampCases) c.set(p, c.below);
        p.name = 'ABCDEFGHIJKLMNOP';
      }),
    );
    const high = clampPatch(
      patched((p) => {
        for (const c of clampCases) c.set(p, c.above);
        p.name = 'ABCDEFGHIJKLMNOP';
      }),
    );
    expect(validatePatch(low)).toEqual([]);
    expect(validatePatch(high)).toEqual([]);
    expect(low.name).toBe('ABCDEFGHIJ');
    expect(high.name).toBe('ABCDEFGHIJ');
  });
});

describe('validatePatch', () => {
  it('accepts defaultPatch()', () => {
    expect(validatePatch(defaultPatch())).toEqual([]);
  });

  it('rejects a name longer than 10 characters', () => {
    const errors = validatePatch(
      patched((p) => {
        p.name = 'ABCDEFGHIJK';
      }),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('name');
  });

  it('catches an out-of-range field', () => {
    const errors = validatePatch(
      patched((p) => {
        p.feedback = 8;
      }),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('feedback');
  });

  it('returns one message per out-of-range field', () => {
    const p = patched((patch) => {
      patch.algorithm = 32;
      patch.transpose = -25;
      patch.pitchEnv.l4 = -1;
      patch.lfo.waveform = 6;
      patch.operators[0].r1 = 100;
      patch.operators[0].detune = -8;
      patch.operators[2].mode = 'bogus' as OpMode;
    });
    const errors = validatePatch(p);
    expect(errors).toHaveLength(7);
    const fields = [
      'algorithm',
      'transpose',
      'pitchEnv.l4',
      'lfo.waveform',
      'operators[0].r1',
      'operators[0].detune',
      'operators[2].mode',
    ];
    for (const field of fields) {
      expect(
        errors.some((e) => e.includes(field)),
        `no message for ${field}`,
      ).toBe(true);
    }
  });

  it('rejects a non-integer value even inside its range', () => {
    const errors = validatePatch(
      patched((p) => {
        p.feedback = 3.5;
      }),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('feedback');
  });
});

describe('defaultPatch', () => {
  it('is a valid voice with six operators', () => {
    const p = defaultPatch();
    expect(p.operators).toHaveLength(6);
    expect(validatePatch(p)).toEqual([]);
  });

  it('configures exactly one audible carrier', () => {
    const p = defaultPatch();
    expect(p.algorithm).toBe(0);
    const carriers = carriersOf(p.algorithm);
    const audible = p.operators
      .map((op, index) => ({ index, op }))
      .filter(
        ({ index, op }) => carriers.includes(index) && op.outputLevel > 0,
      );
    expect(audible).toHaveLength(1);
    const carrier = audible[0].index;
    expect(p.opEnableMask & (1 << carrier)).toBeGreaterThan(0);
  });
});
