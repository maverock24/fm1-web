// Structural and audible checks for the clean-room preset bank: 128 presets
// in 4 banks of 32, valid patches, unique names, no duplicate parameter sets,
// 16 slots per family, and 0.5 s of every preset rendered through Kernel at
// 44100 Hz with peak > 0.01. Numbers only: no audibility claims.

import { describe, expect, it } from 'vitest';
import { Kernel } from './dsp.ts';
import { validatePatch } from './patch.ts';
import {
  BANKS,
  PRESETS,
  SLOTS_PER_BANK,
  getCategory,
  getPreset,
} from './presets/index.ts';
import type { PresetCategory } from './presets/index.ts';
import type { ArpPatch, EffectsPatch, SeqPatch } from './types.ts';

const SAMPLE_RATE = 44100;
const RENDER_FRAMES = SAMPLE_RATE / 2;
const FAMILIES: readonly PresetCategory[] = [
  'basses',
  'leads',
  'keys',
  'pads',
  'plucks',
  'brass',
  'bells',
  'fx',
];
const BANK_LAYOUT: readonly (readonly PresetCategory[])[] = [
  ['basses', 'leads'],
  ['keys', 'pads'],
  ['plucks', 'brass'],
  ['bells', 'fx'],
];

function silentEffects(): EffectsPatch {
  return {
    filter: { on: false, type: 'lp', cutoff: 0, q: 1 },
    reverb: { on: false, type: 'room', decay: 0, mix: 0 },
    delay: { on: false, decay: 0, rate: 0, mix: 0 },
    distortion: { on: false, gain: 0, tone: 0, level: 100 },
    chorus: { on: false, freq: 0, depth: 0, mix: 0 },
    phaser: { on: false, freq: 0, depth: 0, mix: 0 },
  };
}

function offArp(): ArpPatch {
  return { mode: 'off', octave: 1, gate: 50, tempo: 120, swing: false };
}

function restBank(): { note: null; velocity: number }[] {
  return Array.from({ length: 16 }, () => ({ note: null, velocity: 100 }));
}

function restSeq(): SeqPatch {
  return { bank: 0, banks: [restBank(), restBank()] };
}

/** Serialized parameter set: everything except the preset name and category. */
function paramsKey(patch: (typeof PRESETS)[number]): string {
  return JSON.stringify({
    algorithm: patch.algorithm,
    feedback: patch.feedback,
    transpose: patch.transpose,
    opEnableMask: patch.opEnableMask,
    pitchEnv: patch.pitchEnv,
    lfo: patch.lfo,
    operators: patch.operators,
  });
}

describe('clean-room preset bank structure', () => {
  it('holds 128 presets in 4 banks of 32 slots', () => {
    expect(SLOTS_PER_BANK).toBe(32);
    expect(BANKS).toHaveLength(4);
    for (const bank of BANKS) {
      expect(bank).toHaveLength(SLOTS_PER_BANK);
    }
    expect(PRESETS).toHaveLength(128);
    expect(BANKS.flat()).toEqual([...PRESETS]);
  });

  it('orders banks by family: basses+leads, keys+pads, plucks+brass, bells+fx', () => {
    BANKS.forEach((bank, bankIndex) => {
      const expected = BANK_LAYOUT[bankIndex];
      expect(bank).toHaveLength(32);
      for (let i = 0; i < bank.length; i++) {
        const want = i < 16 ? expected[0] : expected[1];
        expect(bank[i].category, `bank ${bankIndex + 1} slot ${i}`).toBe(want);
      }
    });
  });

  it('has 16 slots in every one of the 8 families', () => {
    const counts = new Map<string, number>();
    for (const preset of PRESETS) {
      counts.set(preset.category, (counts.get(preset.category) ?? 0) + 1);
    }
    expect(counts.size).toBe(FAMILIES.length);
    for (const family of FAMILIES) {
      expect(counts.get(family), `family ${family}`).toBe(16);
    }
  });

  it('passes validatePatch with zero errors for every preset', () => {
    for (const preset of PRESETS) {
      expect(validatePatch(preset), preset.name).toEqual([]);
    }
  });

  it('uses unique names of at most 10 characters', () => {
    const names = new Set<string>();
    for (const preset of PRESETS) {
      expect(preset.name.length, `${preset.name} length`).toBeGreaterThan(0);
      expect(preset.name.length, `${preset.name} length`).toBeLessThanOrEqual(
        10,
      );
      expect(names.has(preset.name), `duplicate name ${preset.name}`).toBe(
        false,
      );
      names.add(preset.name);
    }
    expect(names.size).toBe(PRESETS.length);
  });

  it('has no duplicate serialized parameter sets', () => {
    const seen = new Map<string, string>();
    for (const preset of PRESETS) {
      const key = paramsKey(preset);
      const previous = seen.get(key);
      expect(
        previous,
        `${preset.name} has the same parameters as ${previous}`,
      ).toBeUndefined();
      seen.set(key, preset.name);
    }
    expect(seen.size).toBe(PRESETS.length);
  });

  it('resolves slots and categories through getPreset and getCategory', () => {
    PRESETS.forEach((preset, slot) => {
      expect(getPreset(slot)).toBe(preset);
      expect(getCategory(preset)).toBe(preset.category);
      // A structured clone still resolves by name.
      expect(getCategory({ ...preset })).toBe(preset.category);
    });
    expect(() => getPreset(-1)).toThrow(RangeError);
    expect(() => getPreset(128)).toThrow(RangeError);
    expect(() => getPreset(0.5)).toThrow(RangeError);
    const outsider = { ...getPreset(0), name: 'OUTSIDER' };
    expect(getCategory(outsider)).toBeNull();
  });
});

describe('clean-room preset bank rendering', () => {
  it('renders 0.5 s of every preset with peak > 0.01 at note 60 velocity 100', () => {
    const left = new Float32Array(RENDER_FRAMES);
    const right = new Float32Array(RENDER_FRAMES);
    const results: { name: string; peak: number; finite: boolean }[] = [];
    for (const preset of PRESETS) {
      left.fill(0);
      right.fill(0);
      const kernel = new Kernel(
        SAMPLE_RATE,
        preset,
        silentEffects(),
        offArp(),
        restSeq(),
      );
      kernel.handleEvent({
        type: 'noteOn',
        frame: 0,
        note: 60,
        velocity: 100,
      });
      kernel.renderInto(left, right, RENDER_FRAMES, 0);
      let peak = 0;
      let finite = true;
      for (let i = 0; i < RENDER_FRAMES; i++) {
        const sample = left[i];
        if (!Number.isFinite(sample)) {
          finite = false;
          break;
        }
        const magnitude = sample < 0 ? -sample : sample;
        if (magnitude > peak) peak = magnitude;
      }
      results.push({ name: preset.name, peak, finite });
    }
    const loudest = results.reduce((a, b) => (b.peak > a.peak ? b : a));
    const quietest = results.reduce((a, b) => (b.peak < a.peak ? b : a));
    expect(results).toHaveLength(128);
    expect(
      results.filter((r) => !r.finite).map((r) => r.name),
      'non-finite samples',
    ).toEqual([]);
    expect(
      results.filter((r) => r.peak <= 0.01).map((r) => r.name),
      'presets with peak <= 0.01',
    ).toEqual([]);
    // Keep the measured peaks visible in failing runs without noise.
    expect(loudest.peak).toBeGreaterThan(quietest.peak);
  }, 30000);
});
