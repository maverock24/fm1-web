import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sixteenthStepFrames } from './arp.ts';
import { getKit, kitPadForNote } from './drums.ts';
import { delayTimeSamples } from './effects.ts';
import { Kernel } from './dsp.ts';
import { defaultPatch } from './patch.ts';
import { renderVoice } from './voice.ts';
import { createStore, kitPatchForState } from '../state/store.ts';
import type {
  ArpPatch,
  EffectsPatch,
  KitPatch,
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

function activeEffects(): EffectsPatch {
  const fx = silentEffects();
  fx.filter = { on: true, type: 'lp', cutoff: 80, q: 2 };
  fx.reverb = { on: true, type: 'room', decay: 40, mix: 20 };
  fx.delay = { on: true, decay: 30, rate: 50, mix: 20 };
  fx.distortion = { on: true, gain: 30, tone: 60, level: 80 };
  fx.chorus = { on: true, freq: 30, depth: 30, mix: 20 };
  fx.phaser = { on: true, freq: 30, depth: 30, mix: 20 };
  return fx;
}

function offArp(): ArpPatch {
  return { mode: 'off', octave: 1, gate: 50, tempo: 120, swing: false };
}

function restBank(): SeqStep[] {
  return Array.from({ length: 16 }, () => ({
    note: null,
    velocity: 100,
  }));
}

function restSeq(): SeqPatch {
  return { bank: 0, banks: [restBank(), restBank()] };
}

function makeKernel(
  sampleRate: number,
  effects: EffectsPatch = silentEffects(),
  arp: ArpPatch = offArp(),
  seq: SeqPatch = restSeq(),
): Kernel {
  return new Kernel(sampleRate, defaultPatch(), effects, arp, seq);
}

function kitPatchOf(kitId: string): KitPatch {
  const kit = getKit(kitId);
  return { on: true, id: kit.id, pads: kit.pads };
}

function fmPadPatchOf(kitId: string, note: number): Patch {
  const pad = kitPadForNote(kitId, note);
  if (pad === null || pad.kind !== 'fm') {
    throw new Error(`no FM pad for ${kitId} note ${note}`);
  }
  return pad.patch;
}

function samplePadOf(
  kitId: string,
  note: number,
): { sampleId: string; gain: number } {
  const pad = kitPadForNote(kitId, note);
  if (pad === null || pad.kind !== 'sample') {
    throw new Error(`no sample pad for ${kitId} note ${note}`);
  }
  return { sampleId: pad.sampleId, gain: pad.gain };
}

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

function renderRange(
  kernel: Kernel,
  currentFrame: number,
  frames: number,
): { left: Float32Array; right: Float32Array } {
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  kernel.renderInto(left, right, frames, currentFrame);
  return { left, right };
}

function allZero(samples: Float32Array): boolean {
  for (let i = 0; i < samples.length; i++) {
    if (!Object.is(samples[i], 0)) return false;
  }
  return true;
}

function bytesOf(samples: Float32Array): Uint8Array {
  return new Uint8Array(
    samples.buffer,
    samples.byteOffset,
    samples.byteLength,
  );
}

/** Amplitude at one integer DFT bin (same Goertzel math as the peak scan). */
function binAmplitude(samples: Float32Array, bin: number): number {
  const n = samples.length;
  const w = (2 * Math.PI * bin) / n;
  const cos = Math.cos(w);
  const sin = Math.sin(w);
  const coeff = 2 * cos;
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < n; i++) {
    const s0 = samples[i] + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  const real = s1 - s2 * cos;
  const imag = s2 * sin;
  return (2 * Math.sqrt(real * real + imag * imag)) / n;
}

/** Frequency in Hz of the strongest DFT bin between minHz and maxHz. */
function peakHzInRange(
  samples: Float32Array,
  sampleRate: number,
  minHz: number,
  maxHz: number,
): number {
  const n = samples.length;
  const half = Math.floor(n / 2);
  const first = Math.max(1, Math.floor((minHz * n) / sampleRate));
  const last = Math.min(half - 1, Math.ceil((maxHz * n) / sampleRate));
  let bestBin = first;
  let bestMagnitude = -1;
  for (let bin = first; bin <= last; bin++) {
    const w = (2 * Math.PI * bin) / n;
    const cos = Math.cos(w);
    const sin = Math.sin(w);
    const coeff = 2 * cos;
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < n; i++) {
      const s0 = samples[i] + coeff * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    const real = s1 - s2 * cos;
    const imag = s2 * sin;
    const magnitude = real * real + imag * imag;
    if (magnitude > bestMagnitude) {
      bestMagnitude = magnitude;
      bestBin = bin;
    }
  }
  return (bestBin * sampleRate) / n;
}

describe.each([44100, 48000])('Kernel at %i Hz', (sampleRate) => {
  it('starts a noteOn at its exact frame (1000) with silence before it', () => {
    const kernel = makeKernel(sampleRate);
    kernel.handleEvent({ type: 'noteOn', frame: 1000, note: 69, velocity: 127 });
    const frames = 4096;
    const { left, right } = renderRange(kernel, 0, frames);

    expect(allZero(left.subarray(0, 1000))).toBe(true);
    let firstNonZero = -1;
    for (let i = 1000; i < frames; i++) {
      if (left[i] !== 0) {
        firstNonZero = i;
        break;
      }
    }
    expect(firstNonZero).toBeGreaterThanOrEqual(1000);
    expect(firstNonZero).toBeLessThanOrEqual(1001);
    expect(bytesOf(left)).toEqual(bytesOf(right));
  });

  it('applies an already-past event at currentFrame instead of dropping it', () => {
    const kernel = makeKernel(sampleRate);
    kernel.handleEvent({ type: 'noteOn', frame: 10, note: 69, velocity: 127 });
    const { left } = renderRange(kernel, 2000, 2048);
    expect(allZero(left.subarray(0, 1))).toBe(true);
    let firstNonZero = -1;
    for (let i = 0; i < left.length; i++) {
      if (left[i] !== 0) {
        firstNonZero = i;
        break;
      }
    }
    expect(firstNonZero).toBeGreaterThanOrEqual(0);
    expect(firstNonZero).toBeLessThanOrEqual(1);
    expect(kernel.getVoices()).toHaveLength(1);
  });

  it('ends in exact zeros after noteOff plus a fast release', () => {
    const kernel = makeKernel(sampleRate);
    kernel.handleEvent({ type: 'noteOn', frame: 0, note: 69, velocity: 127 });
    kernel.handleEvent({ type: 'noteOff', frame: 1024, note: 69 });
    const { left } = renderRange(kernel, 0, 2048);

    let lastNonZero = -1;
    for (let i = 0; i < left.length; i++) {
      if (left[i] !== 0) lastNonZero = i;
    }
    expect(lastNonZero).toBeGreaterThanOrEqual(1024);
    expect(lastNonZero).toBeLessThan(1024 + 200);
    for (let i = lastNonZero + 1; i < left.length; i++) {
      expect(Object.is(left[i], 0), `sample ${i} must be exact +0`).toBe(true);
    }
  });

  it('produces only finite samples with peak <= 1.0 and RMS > 0.01', () => {
    const kernel = makeKernel(sampleRate);
    kernel.handleEvent({ type: 'noteOn', frame: 0, note: 57, velocity: 127 });
    const frames = 24000;
    const { left, right } = renderRange(kernel, 0, frames);
    let peak = 0;
    let sumSquares = 0;
    for (let i = 0; i < frames; i++) {
      expect(Number.isFinite(left[i]), `sample ${i} finite`).toBe(true);
      const magnitude = Math.abs(left[i]);
      if (magnitude > peak) peak = magnitude;
      sumSquares += left[i] * left[i];
      expect(Object.is(left[i], right[i])).toBe(true);
    }
    expect(peak).toBeLessThanOrEqual(1);
    expect(peak).toBeGreaterThan(0);
    const rms = Math.sqrt(sumSquares / frames);
    expect(rms).toBeGreaterThan(0.01);
  });

  it('limits a 12-voice six-carrier chord at master 1 to peak <= 1.0 without silencing it', () => {
    const kernel = new Kernel(
      sampleRate,
      sixCarrierPatch(),
      silentEffects(),
      offArp(),
      restSeq(),
    );
    kernel.setMasterLevel(1);
    for (let v = 0; v < 12; v++) {
      kernel.handleEvent({
        type: 'noteOn',
        frame: 0,
        note: 48 + v * 2,
        velocity: 127,
      });
    }
    const frames = 4096;
    const { left, right } = renderRange(kernel, 0, frames);
    let peak = 0;
    for (let i = 0; i < frames; i++) {
      expect(Number.isFinite(left[i])).toBe(true);
      const magnitude = Math.abs(left[i]);
      if (magnitude > peak) peak = magnitude;
    }
    expect(kernel.getVoices()).toHaveLength(12);
    expect(peak).toBeLessThanOrEqual(1);
    expect(peak).toBeGreaterThan(0.5);
    expect(bytesOf(left)).toEqual(bytesOf(right));
  });

  it('moves a single-carrier A4 peak with +12/-12 semitone pitch bend', () => {
    const frames = 8192;
    const binWidth = sampleRate / frames;
    const peakWithBend = (semitones: number | null): number => {
      const kernel = makeKernel(sampleRate);
      kernel.handleEvent({ type: 'noteOn', frame: 0, note: 69, velocity: 127 });
      if (semitones !== null) {
        kernel.handleEvent({ type: 'pitchBend', frame: 0, semitones });
      }
      const { left } = renderRange(kernel, 0, frames);
      return peakHzInRange(left, sampleRate, 100, 1200);
    };

    const base = peakWithBend(null);
    expect(Math.abs(base - 440)).toBeLessThanOrEqual(2 * binWidth);

    const up = peakWithBend(12);
    expect(Math.abs(up - 880)).toBeLessThanOrEqual(2 * binWidth);

    const down = peakWithBend(-12);
    expect(Math.abs(down - 220)).toBeLessThanOrEqual(2 * binWidth);
  });

  it('scales LFO PMD by the mod wheel (CC1 0 vs 127)', () => {
    const patch = defaultPatch();
    patch.lfo = {
      ...patch.lfo,
      speed: 50,
      delay: 0,
      pmd: 99,
      amd: 0,
      waveform: 0,
    };
    // 1 s at 48 kHz or 44.1 kHz gives 1 Hz DFT bins; A4 is 440 Hz.
    const frames = sampleRate;
    const render = (value: number): Float32Array => {
      const kernel = new Kernel(
        sampleRate,
        patch,
        silentEffects(),
        offArp(),
        restSeq(),
      );
      kernel.handleEvent({ type: 'noteOn', frame: 0, note: 69, velocity: 127 });
      kernel.handleEvent({ type: 'modWheel', frame: 0, value });
      return renderRange(kernel, 0, frames).left;
    };
    const zero = render(0);
    const full = render(127);

    const carrierHz = peakHzInRange(zero, sampleRate, 300, 600);
    expect(Math.abs(carrierHz - 440)).toBeLessThanOrEqual(1);
    const carrierBin = Math.round((carrierHz * frames) / sampleRate);

    const stats = (
      samples: Float32Array,
    ): { spreadBins: number; outsideEnergy: number } => {
      const halfBand = 64;
      const amps: number[] = [];
      let peakAmp = 0;
      for (let bin = carrierBin - halfBand; bin <= carrierBin + halfBand; bin++) {
        const amp = binAmplitude(samples, bin);
        amps.push(amp);
        if (amp > peakAmp) peakAmp = amp;
      }
      let spreadBins = 0;
      let outsideEnergy = 0;
      for (let i = 0; i < amps.length; i++) {
        const bin = carrierBin - halfBand + i;
        const amp = amps[i];
        if (amp > peakAmp * 0.02) spreadBins += 1;
        if (Math.abs(bin - carrierBin) > 2) outsideEnergy += amp * amp;
      }
      return { spreadBins, outsideEnergy };
    };

    const zeroStats = stats(zero);
    const fullStats = stats(full);
    expect(fullStats.spreadBins).toBeGreaterThan(zeroStats.spreadBins);
    expect(fullStats.spreadBins).toBeGreaterThan(10);
    expect(zeroStats.spreadBins).toBeLessThanOrEqual(2);
    expect(zeroStats.outsideEnergy).toBeLessThan(fullStats.outsideEnergy);
    expect(zeroStats.outsideEnergy).toBeLessThan(1e-3);
    expect(fullStats.outsideEnergy).toBeGreaterThan(0.1);
    expect(fullStats.outsideEnergy).toBeGreaterThan(
      zeroStats.outsideEnergy * 100,
    );
  });

  it('gives byte-identical Float32Arrays for the same inputs twice', () => {
    const run = (): Float32Array => {
      const kernel = makeKernel(sampleRate, activeEffects());
      kernel.handleEvent({ type: 'noteOn', frame: 0, note: 69, velocity: 110 });
      kernel.handleEvent({ type: 'noteOff', frame: 2048, note: 69 });
      return renderRange(kernel, 0, 4096).left;
    };
    const first = run();
    const second = run();
    expect(bytesOf(first)).toEqual(bytesOf(second));
  });

  it('places arpeggiator notes on exact step frames (up mode, three held notes)', () => {
    const arp: ArpPatch = {
      mode: 'up',
      octave: 1,
      gate: 50,
      tempo: 120,
      swing: false,
    };
    const kernel = makeKernel(sampleRate, silentEffects(), arp);
    const heldNotes = [60, 64, 67];
    for (const note of heldNotes) {
      kernel.handleEvent({ type: 'noteOn', frame: 500, note, velocity: 127 });
    }
    const step = sixteenthStepFrames(120, sampleRate);
    const before = renderRange(kernel, 0, 500).left;
    expect(allZero(before)).toBe(true);
    expect(kernel.getVoices()).toHaveLength(0);

    const expectedFrames = [500, 500 + step, 500 + 2 * step];
    let nextFrame = 500;
    for (let k = 0; k < heldNotes.length; k++) {
      const target = expectedFrames[k];
      if (target > nextFrame) {
        renderRange(kernel, nextFrame, target - nextFrame);
        expect(kernel.getVoices()).toHaveLength(0);
        nextFrame = target;
      }
      renderRange(kernel, target, 1);
      const voices = kernel.getVoices();
      expect(voices).toHaveLength(1);
      expect(voices[0].note).toBe(heldNotes[k]);
      expect(voices[0].startFrame).toBe(target);
      nextFrame = target + 1;
    }
  });

  it('emits sequencer steps on the expected step frames', () => {
    const steps: SeqStep[] = Array.from({ length: 16 }, () => ({
      note: null,
      velocity: 100,
    }));
    steps[0] = { note: 60, velocity: 100 };
    steps[1] = { note: 62, velocity: 90 };
    steps[2] = { note: null, velocity: 100 };
    steps[3] = { note: 64, velocity: 100 };
    const seq: SeqPatch = { bank: 0, banks: [steps, restBank()] };
    const kernel = makeKernel(
      sampleRate,
      silentEffects(),
      offArp(),
      seq,
    );
    const start = 100;
    kernel.handleEvent({ type: 'transport', frame: start, running: true });
    const step = sixteenthStepFrames(120, sampleRate);
    const before = renderRange(kernel, 0, start).left;
    expect(allZero(before)).toBe(true);

    const expected: { note: number | null; frame: number }[] = [
      { note: 60, frame: start },
      { note: 62, frame: start + step },
      { note: null, frame: start + 2 * step },
      { note: 64, frame: start + 3 * step },
    ];
    let nextFrame = start;
    for (const item of expected) {
      if (item.frame > nextFrame) {
        renderRange(kernel, nextFrame, item.frame - nextFrame);
        nextFrame = item.frame;
      }
      renderRange(kernel, item.frame, 1);
      nextFrame = item.frame + 1;
      const voices = kernel.getVoices();
      if (item.note === null) {
        expect(voices).toHaveLength(0);
      } else {
        expect(voices).toHaveLength(1);
        expect(voices[0].note).toBe(item.note);
        expect(voices[0].startFrame).toBe(item.frame);
      }
    }
  });

  it('plays different step frames from bank 1 and bank 2', () => {
    const bankA = restBank();
    bankA[0] = { note: 60, velocity: 100 };
    bankA[1] = { note: 64, velocity: 100 };
    const bankB = restBank();
    bankB[0] = { note: 67, velocity: 100 };
    bankB[1] = { note: 71, velocity: 110 };
    const seq: SeqPatch = { bank: 0, banks: [bankA, bankB] };
    const kernel = makeKernel(sampleRate, silentEffects(), offArp(), seq);
    const start = 100;
    kernel.handleEvent({ type: 'transport', frame: start, running: true });
    const step = sixteenthStepFrames(120, sampleRate);
    // Bank 1 (active at the transport start) fires C4 at the start frame.
    renderRange(kernel, 0, start);
    renderRange(kernel, start, 1);
    expect(kernel.getVoices()).toHaveLength(1);
    expect(kernel.getVoices()[0].note).toBe(60);
    expect(kernel.getVoices()[0].startFrame).toBe(start);
    // Switch to bank 2 before step 1; the next step frame is the bank 2
    // pattern (B4 = 71) rather than bank 1's E4 = 64.
    kernel.handleEvent({
      type: 'seq',
      frame: start + 1,
      seq: { ...seq, bank: 1 },
    });
    renderRange(kernel, start + 1, step - 1);
    renderRange(kernel, start + step, 1);
    const voices = kernel.getVoices();
    const bankBVoice = voices.find((v) => v.note === 71);
    expect(bankBVoice?.startFrame).toBe(start + step);
    expect(bankBVoice?.velocity).toBe(110);
    expect(voices.some((v) => v.note === 64)).toBe(false);
  });

  it('keeps effect tails across 128-frame blocks and matches a single render', () => {
    const fx = silentEffects();
    fx.reverb = { on: true, type: 'room', decay: 10, mix: 20 };
    fx.delay = { on: true, decay: 40, rate: 20, mix: 80 };
    fx.chorus = { on: true, freq: 30, depth: 40, mix: 30 };
    const total = 128 * 64;
    const block = 128;

    // One single render of `total` frames.
    const single = makeKernel(sampleRate, fx);
    single.handleEvent({ type: 'noteOn', frame: 0, note: 69, velocity: 127 });
    single.handleEvent({ type: 'noteOff', frame: 512, note: 69 });
    const wholeLeft = new Float32Array(total);
    const wholeRight = new Float32Array(total);
    single.renderInto(wholeLeft, wholeRight, total, 0);

    // The same events rendered in 128-frame blocks.
    const blocked = makeKernel(sampleRate, fx);
    blocked.handleEvent({ type: 'noteOn', frame: 0, note: 69, velocity: 127 });
    blocked.handleEvent({ type: 'noteOff', frame: 512, note: 69 });
    const blocksLeft = new Float32Array(total);
    const blocksRight = new Float32Array(total);
    for (let off = 0; off < total; off += block) {
      const len = Math.min(block, total - off);
      blocked.renderInto(
        blocksLeft.subarray(off, off + len),
        blocksRight.subarray(off, off + len),
        len,
        off,
      );
    }

    let maxDiff = 0;
    for (let i = 0; i < total; i++) {
      const diff = Math.abs(blocksLeft[i] - wholeLeft[i]);
      if (diff > maxDiff) maxDiff = diff;
    }
    // Block-wise and single renders run the same per-sample chain in the same
    // order; the tolerance only covers float ordering noise.
    expect(maxDiff).toBeLessThanOrEqual(1e-6);
    expect(bytesOf(blocksRight)).toEqual(bytesOf(blocksLeft));

    // The note is over well before 1000 frames, yet the block-wise render
    // still has an echo tail after it.
    expect(blocked.getVoices()).toHaveLength(0);
    const noteEnd = 512 + 300;
    const delay = delayTimeSamples(20, sampleRate);
    const peakIn = (from: number, to: number): number => {
      let m = 0;
      for (let i = from; i < to && i < total; i++) {
        m = Math.max(m, Math.abs(blocksLeft[i]));
      }
      return m;
    };
    // The echo of the note starts one delay time after the note started.
    const echoPeak = peakIn(delay - 50, delay + 500);
    expect(echoPeak).toBeGreaterThan(1e-3);
    // The gap between the dry note and its echo is much quieter than the echo.
    expect(echoPeak).toBeGreaterThan(
      peakIn(noteEnd + 200, delay - 200) * 4,
    );
  });

  it('holds a released note while sustain is down and releases on pedal-up', () => {
    const kernel = makeKernel(sampleRate);
    kernel.handleEvent({ type: 'sustain', frame: 0, value: 127 });
    kernel.handleEvent({ type: 'noteOn', frame: 0, note: 69, velocity: 127 });
    kernel.handleEvent({ type: 'noteOff', frame: 1000, note: 69 });
    kernel.handleEvent({ type: 'sustain', frame: 4000, value: 0 });

    const heldFirst = renderRange(kernel, 0, 3000).left;
    let heldPeak = 0;
    for (let i = 1500; i < heldFirst.length; i++) {
      heldPeak = Math.max(heldPeak, Math.abs(heldFirst[i]));
    }
    expect(heldPeak).toBeGreaterThan(0.01);
    let voices = kernel.getVoices();
    expect(voices).toHaveLength(1);
    expect(voices[0].state).toBe('sustained');

    const heldSecond = renderRange(kernel, 3000, 1000).left;
    let laterPeak = 0;
    for (let i = 0; i < heldSecond.length; i++) {
      laterPeak = Math.max(laterPeak, Math.abs(heldSecond[i]));
    }
    expect(laterPeak).toBeGreaterThan(0.01);
    expect(kernel.getVoices()[0].state).toBe('sustained');

    renderRange(kernel, 4000, 1);
    voices = kernel.getVoices();
    expect(voices).toHaveLength(1);
    expect(voices[0].state).toBe('releasing');

    const tail = renderRange(kernel, 4001, 2048).left;
    let lastNonZero = -1;
    for (let i = 0; i < tail.length; i++) {
      if (tail[i] !== 0) lastNonZero = i;
    }
    expect(lastNonZero).toBeGreaterThanOrEqual(0);
    expect(lastNonZero).toBeLessThan(200);
    for (let i = lastNonZero + 1; i < tail.length; i++) {
      expect(Object.is(tail[i], 0), `tail sample ${i} exact +0`).toBe(true);
    }
    expect(kernel.getVoices()).toHaveLength(0);
  });

  it('keeps a sounding note alive across a setPatch event and stays non-silent', () => {
    const kernel = makeKernel(sampleRate);
    kernel.handleEvent({ type: 'noteOn', frame: 0, note: 69, velocity: 127 });
    renderRange(kernel, 0, 1024);
    expect(kernel.getVoices()).toHaveLength(1);

    const next = defaultPatch();
    next.feedback = 5;
    kernel.handleEvent({ type: 'setPatch', frame: 1024, patch: next });
    const after = renderRange(kernel, 1024, 2048).left;

    expect(kernel.getVoices()).toHaveLength(1);
    let peak = 0;
    for (let i = 0; i < after.length; i++) {
      peak = Math.max(peak, Math.abs(after[i]));
    }
    expect(peak).toBeGreaterThan(0.01);
  });

  it('changing the algorithm through setPatch changes routing without dropping the voice', () => {
    const source = defaultPatch();
    // Give OP6 (column 0) output so its role (modulator vs carrier) is audible.
    source.operators[0] = { ...source.operators[0], outputLevel: 99 };
    // Algorithm 0 routes column 0 to bus 1 (modulator); algorithm 31 makes
    // every column a carrier, including column 0.
    const target: Patch = { ...source, algorithm: 31 };

    const run = (
      patchAfter: Patch,
    ): { voices: number; left: Float32Array } => {
      const kernel = new Kernel(
        sampleRate,
        source,
        silentEffects(),
        offArp(),
        restSeq(),
      );
      kernel.handleEvent({ type: 'noteOn', frame: 0, note: 69, velocity: 127 });
      renderRange(kernel, 0, 1024);
      kernel.handleEvent({ type: 'setPatch', frame: 1024, patch: patchAfter });
      const left = renderRange(kernel, 1024, 2048).left;
      return { voices: kernel.getVoices().length, left };
    };

    const changed = run(target);
    const unchanged = run(source);

    expect(changed.voices).toBe(1);
    expect(unchanged.voices).toBe(1);
    let changedPeak = 0;
    let unchangedPeak = 0;
    for (let i = 0; i < changed.left.length; i++) {
      changedPeak = Math.max(changedPeak, Math.abs(changed.left[i]));
      unchangedPeak = Math.max(unchangedPeak, Math.abs(unchanged.left[i]));
    }
    expect(changedPeak).toBeGreaterThan(0.01);
    expect(unchangedPeak).toBeGreaterThan(0.01);
    expect(bytesOf(changed.left)).not.toEqual(bytesOf(unchanged.left));
  });

  it('plays a kit pad note with the pad patch instead of the edit patch', () => {
    const frames = 2048;
    const pad = fmPadPatchOf('fm-electro', 53);

    const kitKernel = makeKernel(sampleRate);
    kitKernel.handleEvent({
      type: 'setKit',
      frame: 0,
      kit: kitPatchOf('fm-electro'),
    });
    kitKernel.handleEvent({ type: 'noteOn', frame: 0, note: 53, velocity: 100 });
    const kitOut = renderRange(kitKernel, 0, frames).left;

    const padKernel = new Kernel(
      sampleRate,
      pad,
      silentEffects(),
      offArp(),
      restSeq(),
    );
    padKernel.handleEvent({ type: 'noteOn', frame: 0, note: 53, velocity: 100 });
    const padOut = renderRange(padKernel, 0, frames).left;

    const editKernel = makeKernel(sampleRate);
    editKernel.handleEvent({ type: 'noteOn', frame: 0, note: 53, velocity: 100 });
    const editOut = renderRange(editKernel, 0, frames).left;

    expect(kitKernel.getVoices().map((v) => v.note)).toEqual([53]);
    expect(bytesOf(kitOut)).toEqual(bytesOf(padOut));
    expect(bytesOf(kitOut)).not.toEqual(bytesOf(editOut));

    // Pad 4 (closed hat) stays below the limiter knee, so the kernel output
    // matches a direct renderVoice of the pad patch byte for byte.
    const hat = fmPadPatchOf('fm-electro', 57);
    const hatKernel = makeKernel(sampleRate);
    hatKernel.handleEvent({
      type: 'setKit',
      frame: 0,
      kit: kitPatchOf('fm-electro'),
    });
    hatKernel.handleEvent({ type: 'noteOn', frame: 0, note: 57, velocity: 100 });
    const hatOut = renderRange(hatKernel, 0, frames).left;
    expect(bytesOf(hatOut)).toEqual(
      bytesOf(renderVoice(hat, 57, 100, sampleRate, frames)),
    );
  });

  it('leaves notes outside 53..68 on the edit patch while a kit is active', () => {
    const frames = 2048;
    const kitKernel = makeKernel(sampleRate);
    kitKernel.handleEvent({
      type: 'setKit',
      frame: 0,
      kit: kitPatchOf('fm-electro'),
    });
    kitKernel.handleEvent({ type: 'noteOn', frame: 0, note: 70, velocity: 100 });
    const kitOut = renderRange(kitKernel, 0, frames).left;

    const plain = makeKernel(sampleRate);
    plain.handleEvent({ type: 'noteOn', frame: 0, note: 70, velocity: 100 });
    const plainOut = renderRange(plain, 0, frames).left;

    expect(kitKernel.getVoices()).toHaveLength(1);
    expect(bytesOf(kitOut)).toEqual(bytesOf(plainOut));
  });

  it('restores the edit patch for pad notes after setKit(null)', () => {
    const frames = 2048;
    const kernel = makeKernel(sampleRate);
    kernel.handleEvent({
      type: 'setKit',
      frame: 0,
      kit: kitPatchOf('fm-electro'),
    });
    kernel.handleEvent({ type: 'setKit', frame: 512, kit: null });
    kernel.handleEvent({ type: 'noteOn', frame: 512, note: 53, velocity: 100 });
    const out = renderRange(kernel, 0, frames).left;

    const plain = makeKernel(sampleRate);
    plain.handleEvent({ type: 'noteOn', frame: 512, note: 53, velocity: 100 });
    const plainOut = renderRange(plain, 0, frames).left;

    expect(allZero(out.subarray(0, 512))).toBe(true);
    expect(bytesOf(out)).toEqual(bytesOf(plainOut));
  });

  it('releases only the matching kit pad voice on noteOff', () => {
    const kernel = makeKernel(sampleRate);
    kernel.handleEvent({
      type: 'setKit',
      frame: 0,
      kit: kitPatchOf('fm-electro'),
    });
    kernel.handleEvent({ type: 'noteOn', frame: 0, note: 53, velocity: 100 });
    kernel.handleEvent({ type: 'noteOn', frame: 0, note: 54, velocity: 100 });
    renderRange(kernel, 0, 256);
    expect(kernel.getVoices().every((v) => v.held)).toBe(true);

    kernel.handleEvent({ type: 'noteOff', frame: 256, note: 53 });
    renderRange(kernel, 256, 64);
    const voices = kernel.getVoices();
    expect(voices.find((v) => v.note === 53)?.releasing).toBe(true);
    expect(voices.find((v) => v.note === 54)?.held).toBe(true);

    renderRange(kernel, 320, 8192);
    expect(kernel.getVoices().map((v) => v.note)).toEqual([54]);
  });

  it('triggers a sample pad without starting an FM voice', () => {
    const pad = samplePadOf('beat', 53);
    const pcm = new Float32Array(64).fill(0.25);
    const kernel = makeKernel(sampleRate);
    kernel.handleEvent({
      type: 'sampleLoad',
      frame: 0,
      id: pad.sampleId,
      pcm,
      sampleRate,
    });
    kernel.handleEvent({ type: 'setKit', frame: 0, kit: kitPatchOf('beat') });
    kernel.handleEvent({ type: 'noteOn', frame: 1000, note: 53, velocity: 127 });
    const { left } = renderRange(kernel, 0, 1200);

    expect(kernel.getVoices()).toHaveLength(0);
    expect(allZero(left.subarray(0, 1000))).toBe(true);
    expect(left[1000]).toBe(0.25);
    expect(left[1063]).toBe(0.25);
    expect(allZero(left.subarray(1064))).toBe(true);
  });

  it('plays the underlying kit pad when an override PCM is missing', () => {
    const store = createStore();
    store.dispatch({ type: 'setKitOn', on: true });
    store.dispatch({ type: 'selectKit', kitId: 'beat' });
    store.dispatch({
      type: 'addRecording',
      recording: {
        id: 'r1',
        name: 'TAKE 1',
        sampleRate,
        durationMs: 100,
        frames: 64,
      },
    });
    store.dispatch({
      type: 'assignRecording',
      recordingId: 'r1',
      kitId: 'beat',
      padIndex: 0,
      gain: 0.5,
    });
    const patch = kitPatchForState(store.getState(), () => false);
    if (patch === null) throw new Error('kit patch missing while kit is on');
    const pad = samplePadOf('beat', 53);
    const pcm = new Float32Array(64).fill(0.25);
    const kernel = makeKernel(sampleRate);
    kernel.handleEvent({
      type: 'sampleLoad',
      frame: 0,
      id: pad.sampleId,
      pcm,
      sampleRate,
    });
    kernel.handleEvent({ type: 'setKit', frame: 0, kit: patch });
    kernel.handleEvent({ type: 'noteOn', frame: 1000, note: 53, velocity: 127 });
    const { left } = renderRange(kernel, 0, 1200);

    expect(kernel.getVoices()).toHaveLength(0);
    expect(allZero(left.subarray(0, 1000))).toBe(true);
    expect(left[1000]).toBe(0.25);
    expect(left[1063]).toBe(0.25);
  });

  it('plays a loaded sample at its exact frame and stops at its end', () => {
    const pcm = new Float32Array(64).fill(0.25);
    const kernel = makeKernel(sampleRate);
    kernel.handleEvent({
      type: 'sampleLoad',
      frame: 0,
      id: 'probe',
      pcm,
      sampleRate,
    });
    kernel.handleEvent({
      type: 'samplePlay',
      frame: 1000,
      id: 'probe',
      velocity: 127,
    });
    const { left, right } = renderRange(kernel, 0, 1400);

    expect(allZero(left.subarray(0, 1000))).toBe(true);
    for (let i = 1000; i < 1064; i++) expect(left[i]).toBe(0.25);
    expect(allZero(left.subarray(1064))).toBe(true);
    expect(bytesOf(left)).toEqual(bytesOf(right));
  });

  it('counts a sounding sample voice until it finishes', () => {
    const pcm = new Float32Array(64).fill(0.25);
    const kernel = makeKernel(sampleRate);
    kernel.handleEvent({
      type: 'sampleLoad',
      frame: 0,
      id: 'probe',
      pcm,
      sampleRate,
    });
    expect(kernel.getActiveVoiceCount()).toBe(0);
    kernel.handleEvent({
      type: 'samplePlay',
      frame: 1000,
      id: 'probe',
      velocity: 127,
    });
    renderRange(kernel, 0, 1020);
    expect(kernel.getVoices()).toHaveLength(0);
    expect(kernel.getActiveVoiceCount()).toBe(1);

    renderRange(kernel, 1020, 100);
    expect(kernel.getVoices()).toHaveLength(0);
    expect(kernel.getActiveVoiceCount()).toBe(0);
  });

  it('sends samples through the effects chain without exceeding 1.0', () => {
    const pcm = new Float32Array(64).fill(0.25);
    const fx = silentEffects();
    fx.delay = { on: true, decay: 20, rate: 0, mix: 100 };
    const kernel = makeKernel(sampleRate, fx);
    kernel.handleEvent({
      type: 'sampleLoad',
      frame: 0,
      id: 'probe',
      pcm,
      sampleRate,
    });
    kernel.handleEvent({
      type: 'samplePlay',
      frame: 0,
      id: 'probe',
      velocity: 127,
    });
    const { left } = renderRange(kernel, 0, 4096);

    const delayFrames = delayTimeSamples(0, sampleRate);
    expect(allZero(left.subarray(0, delayFrames))).toBe(true);
    let peakAfter = 0;
    let energyAfter = 0;
    for (let i = delayFrames; i < left.length; i++) {
      expect(Number.isFinite(left[i])).toBe(true);
      peakAfter = Math.max(peakAfter, Math.abs(left[i]));
      energyAfter += left[i] * left[i];
    }
    expect(energyAfter).toBeGreaterThan(0);
    expect(peakAfter).toBeGreaterThan(0.05);
    expect(peakAfter).toBeLessThanOrEqual(1);
  });

  it('routes kit notes deterministically', () => {
    const run = (): Float32Array => {
      const kernel = makeKernel(sampleRate);
      kernel.handleEvent({
        type: 'setKit',
        frame: 0,
        kit: kitPatchOf('fm-electro'),
      });
      kernel.handleEvent({ type: 'noteOn', frame: 0, note: 53, velocity: 100 });
      kernel.handleEvent({ type: 'noteOn', frame: 64, note: 55, velocity: 90 });
      kernel.handleEvent({ type: 'noteOff', frame: 512, note: 53 });
      kernel.handleEvent({ type: 'setKit', frame: 768, kit: null });
      kernel.handleEvent({ type: 'noteOn', frame: 768, note: 60, velocity: 100 });
      return renderRange(kernel, 0, 2048).left;
    };
    const first = run();
    const second = run();
    expect(bytesOf(first)).toEqual(bytesOf(second));
    let peak = 0;
    for (const x of first) peak = Math.max(peak, Math.abs(x));
    expect(peak).toBeGreaterThan(0.05);
  });
});

describe('Sample rate conversion', () => {
  it('resamples a 44100 Hz tone to 48000 output frames at the same pitch', () => {
    const pcm = new Float32Array(44100);
    for (let i = 0; i < pcm.length; i++) {
      pcm[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / 44100);
    }
    const kernel = makeKernel(48000);
    kernel.handleEvent({
      type: 'sampleLoad',
      frame: 0,
      id: 'tone',
      pcm,
      sampleRate: 44100,
    });
    kernel.handleEvent({
      type: 'samplePlay',
      frame: 0,
      id: 'tone',
      velocity: 127,
      gain: 1,
    });
    const { left } = renderRange(kernel, 0, 48000);
    expect(left).toHaveLength(48000);
    expect(Math.abs(left[47999])).toBeGreaterThan(0.01);
    const tail = renderRange(kernel, 48000, 16).left;
    expect(allZero(tail)).toBe(true);

    const peak = peakHzInRange(left, 48000, 300, 600);
    expect(Math.abs(peak - 440)).toBeLessThanOrEqual(2);
  });
});

const PURE_MODULES = [
  'types',
  'algorithms',
  'patch',
  'eg',
  'lfo',
  'operator',
  'voice',
  'allocator',
  'sample',
  'drums',
  'effects',
  'arp',
  'seq',
  'dsp',
  'protocol',
];

const FORBIDDEN = [
  /\bwindow\b/,
  /\bdocument\b/,
  /\bAudioContext\b/,
  /\bAudioWorkletNode\b/,
  /\bMath\s*\.\s*random\b/,
  /\bDate\s*\.\s*now\b/,
  /\bperformance\s*\.\s*now\b/,
];

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('Pure engine module static scan', () => {
  it('finds no DOM, Web Audio, wall-clock or Math.random references', () => {
    const violations: string[] = [];
    for (const name of PURE_MODULES) {
      const url = new URL(`./${name}.ts`, import.meta.url);
      if (!existsSync(url)) continue;
      const code = stripComments(readFileSync(url, 'utf8'));
      for (const pattern of FORBIDDEN) {
        const match = pattern.exec(code);
        if (match) violations.push(`${name}.ts: ${match[0]}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('uses explicit .ts or .tsx extensions on every relative import', () => {
    const badImports: string[] = [];
    const importPattern =
      /(?:from\s+|import\s*\(\s*|import\s+)['"](\.[^'"]*)['"]/g;
    for (const name of PURE_MODULES) {
      const url = new URL(`./${name}.ts`, import.meta.url);
      if (!existsSync(url)) continue;
      const code = stripComments(readFileSync(url, 'utf8'));
      let match: RegExpExecArray | null;
      while ((match = importPattern.exec(code)) !== null) {
        const target = match[1];
        if (!target.endsWith('.ts') && !target.endsWith('.tsx')) {
          badImports.push(`${name}.ts -> ${target}`);
        }
      }
    }
    expect(badImports).toEqual([]);
  });
});
