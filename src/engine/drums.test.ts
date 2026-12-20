import { describe, expect, it } from 'vitest';
import { Kernel } from './dsp.ts';
import {
  DRUM_KITS,
  KIT_PAD_BASE_NOTE,
  KIT_PAD_COUNT,
  getDrumKit,
  getKit,
  getKitPad,
  kitPadForNote,
} from './drums.ts';
import { validatePatch } from './patch.ts';
import type {
  ArpPatch,
  EffectsPatch,
  Patch,
  SeqPatch,
  SeqStep,
} from './types.ts';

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

function restSeq(): SeqPatch {
  return {
    bank: 0,
    banks: [
      Array.from({ length: 16 }, (): SeqStep => ({
        note: null,
        velocity: 100,
      })),
      Array.from({ length: 16 }, (): SeqStep => ({
        note: null,
        velocity: 100,
      })),
    ],
  };
}

function renderPad(patch: Patch, note: number): Float32Array {
  const kernel = new Kernel(44100, patch, silentEffects(), offArp(), restSeq());
  kernel.handleEvent({ type: 'noteOn', frame: 0, note, velocity: 127 });
  const frames = Math.round(0.2 * 44100);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  kernel.renderInto(left, right, frames, 0);
  return left;
}

function peak(samples: Float32Array): number {
  let max = 0;
  for (let i = 0; i < samples.length; i++) {
    const magnitude = Math.abs(samples[i]);
    if (magnitude > max) max = magnitude;
  }
  return max;
}

function patchSignature(patch: Patch): string {
  const ops = patch.operators
    .map((o) =>
      [
        o.r1,
        o.r2,
        o.r3,
        o.r4,
        o.l1,
        o.l2,
        o.l3,
        o.l4,
        o.krs,
        o.velSens,
        o.keyScaling,
        o.mode,
        o.coarse,
        o.fine,
        o.detune,
        o.outputLevel,
      ].join(','),
    )
    .join('|');
  const pe = patch.pitchEnv;
  return [
    patch.algorithm,
    patch.feedback,
    patch.transpose,
    patch.opEnableMask,
    pe.r1,
    pe.r2,
    pe.l1,
    pe.l2,
    ops,
  ].join(';');
}

const FM_KITS = DRUM_KITS.filter((kit) => kit.kind === 'fm');
const SAMPLE_KITS = DRUM_KITS.filter((kit) => kit.kind === 'sample');

describe('drum kit tables', () => {
  it('has six kits with unique ids and three FM and three sampled kits', () => {
    expect(DRUM_KITS).toHaveLength(6);
    expect(new Set(DRUM_KITS.map((kit) => kit.id)).size).toBe(6);
    expect(FM_KITS.map((kit) => kit.id)).toEqual([
      'fm-electro',
      'fm-acoustic',
      'fm-lofi',
    ]);
    expect(SAMPLE_KITS.map((kit) => kit.id)).toEqual([
      'beat',
      'acoustic',
      'world',
    ]);
  });

  it('gives every kit exactly 16 pads at indices 0..15 with unique labels', () => {
    expect(KIT_PAD_COUNT).toBe(16);
    for (const kit of DRUM_KITS) {
      expect(kit.pads).toHaveLength(16);
      kit.pads.forEach((pad, position) => {
        expect(pad.index).toBe(position);
        expect(pad.label.length).toBeGreaterThan(0);
        expect(pad.kind).not.toBe('empty');
      });
      expect(new Set(kit.pads.map((pad) => pad.label)).size).toBe(16);
    }
    for (const kit of FM_KITS) {
      expect(kit.pads).toHaveLength(16);
    }
  });

  it('validates every FM pad patch and keeps patch names unique and short', () => {
    const names: string[] = [];
    for (const kit of FM_KITS) {
      for (const pad of kit.pads) {
        if (pad.kind !== 'fm') {
          throw new Error(`${kit.id} pad ${pad.index} is not FM`);
        }
        expect(validatePatch(pad.patch), `${kit.id}:${pad.label}`).toEqual([]);
        expect(pad.patch.name.length).toBeLessThanOrEqual(10);
        names.push(pad.patch.name);
      }
    }
    expect(names).toHaveLength(48);
    expect(new Set(names).size).toBe(48);
  });

  it('uses at least three distinct algorithms across the FM kits', () => {
    const algorithms = new Set<number>();
    for (const kit of FM_KITS) {
      for (const pad of kit.pads) {
        if (pad.kind === 'fm') algorithms.add(pad.patch.algorithm);
      }
    }
    expect(algorithms.size).toBeGreaterThanOrEqual(3);
  });

  it('gives the three FM kits distinct parameter sets', () => {
    const signatures = FM_KITS.map((kit) =>
      kit.pads
        .map((pad) => (pad.kind === 'fm' ? patchSignature(pad.patch) : ''))
        .join('/'),
    );
    expect(new Set(signatures).size).toBe(3);
  });

  it('points every sampled pad at /samples/<kit>/pNN.wav', () => {
    for (const kit of SAMPLE_KITS) {
      kit.pads.forEach((pad, position) => {
        if (pad.kind !== 'sample') {
          throw new Error(`${kit.id} pad ${position} is not sampled`);
        }
        const nn = String(position).padStart(2, '0');
        expect(pad.sampleId).toBe(`/samples/${kit.id}/p${nn}.wav`);
        expect(pad.sampleId).toMatch(/^\/samples\/[a-z]+\/p\d{2}\.wav$/);
        expect(pad.gain).toBeGreaterThan(0);
        expect(pad.gain).toBeLessThanOrEqual(1);
      });
    }
  });

  it('renders every FM pad as non-silent over 0.2 s at 44100 Hz', () => {
    for (const kit of FM_KITS) {
      for (const pad of kit.pads) {
        if (pad.kind !== 'fm') continue;
        const note = KIT_PAD_BASE_NOTE + pad.index;
        const samples = renderPad(pad.patch, note);
        expect(samples).toHaveLength(Math.round(0.2 * 44100));
        let finite = true;
        for (let i = 0; i < samples.length; i++) {
          if (!Number.isFinite(samples[i])) finite = false;
        }
        expect(finite, `${kit.id}:${pad.label} finite`).toBe(true);
        expect(peak(samples), `${kit.id}:${pad.label} peak`).toBeGreaterThan(
          0.01,
        );
      }
    }
  });

  it('looks up kits and pads and maps notes 53..68 to pads 0..15', () => {
    expect(getKit('fm-electro').id).toBe('fm-electro');
    expect(getDrumKit('fm-electro')).toBe(getKit('fm-electro'));
    expect(() => getKit('missing')).toThrow(/unknown drum kit/);
    expect(getKitPad('fm-electro', 0).index).toBe(0);
    expect(getKitPad('fm-electro', 15).index).toBe(15);
    expect(() => getKitPad('fm-electro', -1)).toThrow(RangeError);
    expect(() => getKitPad('fm-electro', 16)).toThrow(RangeError);
    expect(kitPadForNote('fm-electro', 53)?.index).toBe(0);
    expect(kitPadForNote('fm-electro', 68)?.index).toBe(15);
    expect(kitPadForNote('fm-electro', 52)).toBeNull();
    expect(kitPadForNote('fm-electro', 69)).toBeNull();
  });
});
