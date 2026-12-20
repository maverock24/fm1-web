import { describe, expect, it } from 'vitest';
import { Allocator } from './allocator.ts';
import { defaultPatch } from './patch.ts';
import type { Patch } from './types.ts';

const SR = 48000;

function makeAllocator(): Allocator {
  return new Allocator(defaultPatch(), SR);
}

function bytesOf(samples: Float32Array): Uint8Array {
  return new Uint8Array(
    samples.buffer,
    samples.byteOffset,
    samples.byteLength,
  );
}

function peakOf(samples: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  return peak;
}

/** Six carriers in algorithm 31: distinct from the one-carrier default patch. */
function sixCarrierPatch(): Patch {
  const p = defaultPatch();
  p.algorithm = 31;
  p.feedback = 0;
  p.transpose = 0;
  p.opEnableMask = 63;
  const ops = p.operators.map((op, k) => ({
    ...op,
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
    mode: 'ratio' as const,
    coarse: k + 1,
    fine: 0,
    detune: 0,
    outputLevel: 99,
  }));
  p.operators = [ops[0], ops[1], ops[2], ops[3], ops[4], ops[5]];
  return p;
}

describe('Allocator voice allocation', () => {
  it('steals voice 1 (the oldest) on the 13th note', () => {
    const alloc = makeAllocator();
    for (let i = 0; i < 13; i++) {
      alloc.noteOn(60 + i, 100, i);
    }
    const voices = alloc.getVoices();
    expect(voices).toHaveLength(12);
    expect(voices.map((v) => v.note).sort((a, b) => a - b)).toEqual([
      61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72,
    ]);
    const slot0 = voices.find((v) => v.slot === 0);
    expect(slot0?.note).toBe(72);
    expect(voices.some((v) => v.note === 60)).toBe(false);
  });

  it('gives the same note twice two active voices and releases the oldest', () => {
    const alloc = makeAllocator();
    alloc.noteOn(60, 100, 0);
    alloc.noteOn(60, 100, 1);
    let voices = alloc.getVoices();
    expect(voices).toHaveLength(2);
    expect(voices.every((v) => v.note === 60)).toBe(true);
    expect(voices.map((v) => v.slot)).toEqual([0, 1]);

    alloc.noteOff(60, 2);
    voices = alloc.getVoices();
    expect(voices).toHaveLength(2);
    expect(voices.find((v) => v.slot === 0)?.releasing).toBe(true);
    expect(voices.find((v) => v.slot === 1)?.held).toBe(true);
  });

  it('sustain holds 12 voices after note-off and releases all on pedal-up', () => {
    const alloc = makeAllocator();
    alloc.sustain(127, 0);
    for (let i = 0; i < 12; i++) {
      alloc.noteOn(48 + i, 100, i);
    }
    expect(alloc.getVoices()).toHaveLength(12);
    alloc.render(256);

    for (let i = 0; i < 12; i++) {
      alloc.noteOff(48 + i, 300 + i);
    }
    let voices = alloc.getVoices();
    expect(voices).toHaveLength(12);
    expect(voices.every((v) => v.sustained)).toBe(true);

    alloc.render(480);
    expect(alloc.getVoices()).toHaveLength(12);

    alloc.sustain(0, 1000);
    voices = alloc.getVoices();
    expect(voices).toHaveLength(12);
    expect(voices.every((v) => v.releasing)).toBe(true);

    alloc.render(480);
    expect(alloc.getVoices()).toHaveLength(0);
  });

  it('holds released voices at sustain 64 and releases at sustain 10', () => {
    const down = makeAllocator();
    down.sustain(64, 0);
    down.noteOn(60, 100, 0);
    down.noteOff(60, 10);
    expect(down.getVoices()[0].sustained).toBe(true);

    down.sustain(10, 20);
    expect(down.getVoices()[0].releasing).toBe(true);

    const below = makeAllocator();
    below.sustain(10, 0);
    below.noteOn(60, 100, 0);
    below.noteOff(60, 10);
    expect(below.getVoices()[0].releasing).toBe(true);
  });

  it('reports voice count as active voices', () => {
    const alloc = makeAllocator();
    expect(alloc.getVoices()).toHaveLength(0);

    alloc.noteOn(60, 100, 0);
    alloc.noteOn(64, 100, 0);
    expect(alloc.getVoices()).toHaveLength(2);

    alloc.render(256);
    alloc.noteOff(60, 256);
    expect(alloc.getVoices()).toHaveLength(2);

    alloc.render(480);
    const voices = alloc.getVoices();
    expect(voices).toHaveLength(1);
    expect(voices[0].note).toBe(64);
  });

  it('noteOff then noteOn reuses cleanly', () => {
    const alloc = makeAllocator();
    alloc.noteOn(60, 100, 0);
    const first = alloc.render(256);
    expect(first.some((s) => s !== 0)).toBe(true);

    alloc.noteOff(60, 256);
    alloc.render(480);
    expect(alloc.getVoices()).toHaveLength(0);

    alloc.noteOn(64, 90, 800);
    const voices = alloc.getVoices();
    expect(voices).toHaveLength(1);
    expect(voices[0].note).toBe(64);
    expect(voices[0].held).toBe(true);

    const out = alloc.render(256);
    let peak = 0;
    for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
    expect(peak).toBeGreaterThan(0.1);
  });

  it('keeps an ownPatch voice on its own patch across setPatch', () => {
    const own = sixCarrierPatch();
    const global = defaultPatch();

    const kept = makeAllocator();
    kept.noteOn(53, 100, 0, own);
    kept.setPatch(global);
    const keptOut = kept.render(1024);

    const untouched = makeAllocator();
    untouched.noteOn(53, 100, 0, own);
    const untouchedOut = untouched.render(1024);

    expect(bytesOf(keptOut)).toEqual(bytesOf(untouchedOut));
    expect(peakOf(keptOut)).toBeGreaterThan(0.01);

    // Voices without ownPatch still follow setPatch in place.
    const plain = makeAllocator();
    plain.noteOn(53, 100, 0);
    const plainOut = plain.render(1024);

    const rewritten = makeAllocator();
    rewritten.noteOn(53, 100, 0);
    rewritten.setPatch(own);
    const rewrittenOut = rewritten.render(1024);

    expect(bytesOf(rewrittenOut)).not.toEqual(bytesOf(plainOut));
    expect(peakOf(rewrittenOut)).toBeGreaterThan(0.01);

    // A voice allocated after setPatch uses the new global patch.
    const later = makeAllocator();
    later.setPatch(own);
    later.noteOn(60, 100, 0);
    const laterOut = later.render(512);

    const laterRef = new Allocator(own, SR);
    laterRef.noteOn(60, 100, 0);
    expect(bytesOf(laterOut)).toEqual(bytesOf(laterRef.render(512)));
  });

  it('steals ownPatch drum voices like any other voice', () => {
    const alloc = makeAllocator();
    const own = sixCarrierPatch();
    for (let i = 0; i < 13; i++) {
      alloc.noteOn(53 + i, 100, i, i % 2 === 0 ? own : undefined);
    }
    const voices = alloc.getVoices();
    expect(voices).toHaveLength(12);
    expect(voices.map((v) => v.note).sort((a, b) => a - b)).toEqual([
      54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65,
    ]);
    expect(voices.some((v) => v.note === 53)).toBe(false);
  });
});
