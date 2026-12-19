// Patch helpers for fm1-web: a sensible init voice, clamping to the VCED
// ranges (research Q1) and field-level validation. Pure TypeScript: no Web
// Audio, no DOM, no Math.random.

import type { LfoPatch, OperatorPatch, Patch, PitchEnv } from './types.ts';

const EG_KEYS = ['r1', 'r2', 'r3', 'r4', 'l1', 'l2', 'l3', 'l4'] as const;

/** Clamp to an integer range; rounding keeps clamped values valid bytes. */
function clampInt(value: number, min: number, max: number): number {
  const n = Number.isFinite(value) ? Math.round(value) : min;
  return Math.min(max, Math.max(min, n));
}

function clampEg(eg: PitchEnv): PitchEnv {
  return {
    r1: clampInt(eg.r1, 0, 99),
    r2: clampInt(eg.r2, 0, 99),
    r3: clampInt(eg.r3, 0, 99),
    r4: clampInt(eg.r4, 0, 99),
    l1: clampInt(eg.l1, 0, 99),
    l2: clampInt(eg.l2, 0, 99),
    l3: clampInt(eg.l3, 0, 99),
    l4: clampInt(eg.l4, 0, 99),
  };
}

function clampLfo(lfo: LfoPatch): LfoPatch {
  return {
    speed: clampInt(lfo.speed, 0, 99),
    delay: clampInt(lfo.delay, 0, 99),
    pmd: clampInt(lfo.pmd, 0, 99),
    amd: clampInt(lfo.amd, 0, 99),
    waveform: clampInt(lfo.waveform, 0, 5),
    sync: Boolean(lfo.sync),
    keySync: Boolean(lfo.keySync),
  };
}

function clampOperator(op: OperatorPatch): OperatorPatch {
  return {
    r1: clampInt(op.r1, 0, 99),
    r2: clampInt(op.r2, 0, 99),
    r3: clampInt(op.r3, 0, 99),
    r4: clampInt(op.r4, 0, 99),
    l1: clampInt(op.l1, 0, 99),
    l2: clampInt(op.l2, 0, 99),
    l3: clampInt(op.l3, 0, 99),
    l4: clampInt(op.l4, 0, 99),
    krs: clampInt(op.krs, 0, 7),
    velSens: clampInt(op.velSens, 0, 7),
    keyScaling: clampInt(op.keyScaling, 0, 99),
    mode: op.mode === 'fixed' ? 'fixed' : 'ratio',
    coarse: clampInt(op.coarse, 0, 31),
    fine: clampInt(op.fine, 0, 99),
    detune: clampInt(op.detune, -7, 7),
    outputLevel: clampInt(op.outputLevel, 0, 99),
  };
}

function defaultOperator(outputLevel: number): OperatorPatch {
  return {
    // Fast rates, levels 99 down to 0: full level while held, releases to
    // exact zero at R4.
    r1: 99,
    r2: 99,
    r3: 99,
    r4: 99,
    l1: 99,
    l2: 99,
    l3: 99,
    l4: 0,
    krs: 0,
    velSens: 0,
    keyScaling: 0,
    mode: 'ratio',
    coarse: 1,
    fine: 0,
    detune: 0,
    outputLevel,
  };
}

/**
 * Init voice: algorithm 0 (carriers are columns 3 and 5, i.e. operators 3
 * and 1), all six operators enabled, only column 5 (operator 1) sounding, a
 * ratio-1 sine with a flat sustaining EG, neutral pitch envelope and no LFO
 * modulation.
 */
export function defaultPatch(): Patch {
  return {
    name: 'INIT VOICE',
    algorithm: 0,
    feedback: 0,
    transpose: 0,
    opEnableMask: 63,
    pitchEnv: {
      r1: 99,
      r2: 99,
      r3: 99,
      r4: 99,
      l1: 50,
      l2: 50,
      l3: 50,
      l4: 50,
    },
    lfo: {
      speed: 35,
      delay: 0,
      pmd: 0,
      amd: 0,
      waveform: 0,
      sync: true,
      keySync: true,
    },
    operators: [
      defaultOperator(0),
      defaultOperator(0),
      defaultOperator(0),
      defaultOperator(0),
      defaultOperator(0),
      defaultOperator(99),
    ],
  };
}

/** Clamp every numeric field to its range and the name to 10 characters. */
export function clampPatch(p: Patch): Patch {
  return {
    name: p.name.slice(0, 10),
    algorithm: clampInt(p.algorithm, 0, 31),
    feedback: clampInt(p.feedback, 0, 7),
    transpose: clampInt(p.transpose, -24, 24),
    opEnableMask: clampInt(p.opEnableMask, 0, 63),
    pitchEnv: clampEg(p.pitchEnv),
    lfo: clampLfo(p.lfo),
    operators: [
      clampOperator(p.operators[0]),
      clampOperator(p.operators[1]),
      clampOperator(p.operators[2]),
      clampOperator(p.operators[3]),
      clampOperator(p.operators[4]),
      clampOperator(p.operators[5]),
    ],
  };
}

function checkInt(
  errors: string[],
  field: string,
  value: number,
  min: number,
  max: number,
): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    errors.push(`${field} must be an integer ${min}..${max}, got ${value}`);
  }
}

function checkLfo(errors: string[], lfo: LfoPatch): void {
  checkInt(errors, 'lfo.speed', lfo.speed, 0, 99);
  checkInt(errors, 'lfo.delay', lfo.delay, 0, 99);
  checkInt(errors, 'lfo.pmd', lfo.pmd, 0, 99);
  checkInt(errors, 'lfo.amd', lfo.amd, 0, 99);
  checkInt(errors, 'lfo.waveform', lfo.waveform, 0, 5);
  if (typeof lfo.sync !== 'boolean') {
    errors.push('lfo.sync must be a boolean');
  }
  if (typeof lfo.keySync !== 'boolean') {
    errors.push('lfo.keySync must be a boolean');
  }
}

function checkOperator(
  errors: string[],
  index: number,
  op: OperatorPatch,
): void {
  const prefix = `operators[${index}]`;
  for (const key of EG_KEYS) {
    checkInt(errors, `${prefix}.${key}`, op[key], 0, 99);
  }
  checkInt(errors, `${prefix}.krs`, op.krs, 0, 7);
  checkInt(errors, `${prefix}.velSens`, op.velSens, 0, 7);
  checkInt(errors, `${prefix}.keyScaling`, op.keyScaling, 0, 99);
  if (op.mode !== 'ratio' && op.mode !== 'fixed') {
    errors.push(`${prefix}.mode must be 'ratio' or 'fixed', got ${op.mode}`);
  }
  checkInt(errors, `${prefix}.coarse`, op.coarse, 0, 31);
  checkInt(errors, `${prefix}.fine`, op.fine, 0, 99);
  checkInt(errors, `${prefix}.detune`, op.detune, -7, 7);
  checkInt(errors, `${prefix}.outputLevel`, op.outputLevel, 0, 99);
}

/**
 * Validate a patch. Returns one message per out-of-range or malformed field;
 * an empty array means the patch is valid.
 */
export function validatePatch(p: Patch): string[] {
  const errors: string[] = [];

  if (typeof p.name !== 'string') {
    errors.push('name must be a string');
  } else if (p.name.length > 10) {
    errors.push(`name must be at most 10 characters, got ${p.name.length}`);
  }
  checkInt(errors, 'algorithm', p.algorithm, 0, 31);
  checkInt(errors, 'feedback', p.feedback, 0, 7);
  checkInt(errors, 'transpose', p.transpose, -24, 24);
  checkInt(errors, 'opEnableMask', p.opEnableMask, 0, 63);

  for (const key of EG_KEYS) {
    checkInt(errors, `pitchEnv.${key}`, p.pitchEnv[key], 0, 99);
  }
  checkLfo(errors, p.lfo);

  if (!Array.isArray(p.operators)) {
    errors.push('operators must be an array of 6 entries');
  } else {
    if (p.operators.length !== 6) {
      errors.push(`operators must have 6 entries, got ${p.operators.length}`);
    }
    p.operators.forEach((op, index) => {
      if (typeof op !== 'object' || op === null) {
        errors.push(`operators[${index}] must be an object`);
        return;
      }
      checkOperator(errors, index, op);
    });
  }

  return errors;
}
