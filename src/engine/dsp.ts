// Pure DSP kernel for fm1-web: a deterministic function of the patch, the
// effects chain, the arpeggiator and sequencer configuration, the queued
// engine events and the caller-supplied sample rate. No Web Audio, no DOM, no
// timers and no Math.random: every clock runs on the sample frame counter.

import { Allocator } from './allocator.ts';
import type { VoiceSnapshot } from './allocator.ts';
import { Arpeggiator } from './arp.ts';
import type { ArpConfig, ArpEvent } from './arp.ts';
import {
  KIT_PAD_BASE_NOTE,
  KIT_PAD_COUNT,
  kitPadForNote,
} from './drums.ts';
import { EffectsChain } from './effects.ts';
import { SamplePlayer } from './sample.ts';
import { SEQ_BANKS, SEQ_STEPS, Sequencer } from './seq.ts';
import type { SeqEvent } from './seq.ts';
import type {
  ArpPatch,
  EffectsPatch,
  EngineEvent,
  KitPadWire,
  KitPatch,
  Patch,
  SeqPatch,
} from './types.ts';

interface QueuedEvent {
  frame: number;
  event: EngineEvent;
}

function toArpConfig(patch: ArpPatch): ArpConfig {
  return {
    mode: patch.mode,
    octave: patch.octave,
    gate: patch.gate,
    tempo: patch.tempo,
    swing: patch.swing,
  };
}

function seqConfigOf(patch: SeqPatch): {
  bank: number;
  banks: SeqPatch['banks'];
} {
  return { bank: patch.bank, banks: patch.banks };
}

function sanitizeSampleRate(sampleRate: number): number {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) return 44100;
  return sampleRate;
}

function finiteFrame(value: number): number {
  return Number.isFinite(value) ? Math.floor(value) : 0;
}

/**
 * Soft limiter knee: samples with |x| <= 0.8 pass through unchanged, and
 * samples above the knee are compressed by tanh toward the 1.0 ceiling so the
 * output stays inside [-1, 1] without hard clipping.
 */
const LIMITER_KNEE = 0.8;

function limitSample(sample: number): number {
  const magnitude = Math.abs(sample);
  if (magnitude <= LIMITER_KNEE) return sample;
  const room = 1 - LIMITER_KNEE;
  const compressed =
    LIMITER_KNEE + room * Math.tanh((magnitude - LIMITER_KNEE) / room);
  return sample < 0 ? -compressed : compressed;
}

export class Kernel {
  private readonly sampleRate: number;
  private patch: Patch;
  private chain: EffectsChain;
  private allocator: Allocator;
  private readonly arp: Arpeggiator;
  private readonly seq: Sequencer;
  /** Kit mode: null or `on: false` keeps every note on the edit patch. */
  private kit: KitPatch | null = null;
  private readonly samples: SamplePlayer;
  private queue: QueuedEvent[] = [];
  private master = 1;
  private pitchBendSemitones = 0;
  /**
   * LFO PMD scale from the mod wheel (CC1). 1 leaves the patch's own PMD at
   * full strength (also the state before any modWheel event); a modWheel
   * event maps CC1 value 0..127 linearly to value/127, so 0 is no LFO pitch
   * modulation and 127 is the patch's full PMD.
   */
  private modWheelScale = 1;

  constructor(
    sampleRate: number,
    patch: Patch,
    effects: EffectsPatch,
    arp: ArpPatch,
    seq: SeqPatch,
  ) {
    this.sampleRate = sanitizeSampleRate(sampleRate);
    this.patch = patch;
    this.chain = new EffectsChain(effects, this.sampleRate);
    this.allocator = new Allocator(this.patch, this.sampleRate);
    this.arp = new Arpeggiator(toArpConfig(arp), this.sampleRate, 0);
    this.seq = new Sequencer(seqConfigOf(seq), this.sampleRate, 0);
    this.samples = new SamplePlayer(this.sampleRate);
  }

  /** Queue an event; events with equal frames keep their arrival order. */
  handleEvent(ev: EngineEvent): void {
    const frame = finiteFrame(ev.frame);
    let i = this.queue.length;
    while (i > 0 && this.queue[i - 1].frame > frame) i -= 1;
    this.queue.splice(i, 0, { frame, event: ev });
  }

  /** Master output level, 1 by default; clamped to 0..1. */
  setMasterLevel(level: number): void {
    if (!Number.isFinite(level)) return;
    this.master = Math.min(1, Math.max(0, level));
  }

  get masterLevel(): number {
    return this.master;
  }

  /** Snapshots of the active voices, ordered by slot. */
  getVoices(): VoiceSnapshot[] {
    return this.allocator.getVoices();
  }

  /**
   * Total sounding voices reported to the UI: active FM voices plus active
   * one-shot sample voices.
   */
  getActiveVoiceCount(): number {
    return this.allocator.getVoices().length + this.samples.activeCount;
  }

  /**
   * Render `frames` samples starting at absolute frame `currentFrame`.
   * Queued events are applied at their exact frame; events already in the
   * past are applied at `currentFrame`. Arp and seq clocks advance on the
   * same frame counter. The mono mix runs through the persistent effects
   * chain (so effect tails carry across calls), the master level, a soft
   * limiter that is linear below 0.8 and never exceeds 1.0, and the same
   * samples go to both output channels.
   */
  renderInto(
    left: Float32Array,
    right: Float32Array,
    frames: number,
    currentFrame: number,
  ): void {
    const count = Math.max(0, Math.floor(frames));
    if (count === 0) return;
    const start = finiteFrame(currentFrame);
    const end = start + count;
    const mono = new Float32Array(count);
    let pos = 0;
    let frame = start;

    while (pos < count) {
      this.applyDue(frame);

      let next = end;
      if (this.queue.length > 0) {
        const f = Math.max(frame + 1, this.queue[0].frame);
        if (f < next) next = f;
      }
      const arpNext = this.arp.nextEvent();
      if (arpNext !== undefined) {
        const f = Math.max(frame + 1, finiteFrame(arpNext.frame));
        if (f < next) next = f;
      }
      const seqNext = this.seq.nextEvent();
      if (seqNext !== undefined) {
        const f = Math.max(frame + 1, finiteFrame(seqNext.frame));
        if (f < next) next = f;
      }
      if (next <= frame) next = frame + 1;
      if (next > end) next = end;

      let len = next - frame;
      if (len > count - pos) len = count - pos;
      if (len < 1) len = 1;
      const segment = this.allocator.render(len, frame);
      const drums = this.samples.render(len, frame);
      for (let i = 0; i < len; i++) {
        // Sampled drums join the mono mix before the effects chain so they
        // pass FX and the limiter like every FM voice.
        mono[pos + i] = segment[i] + drums[i];
      }
      pos += len;
      frame += len;
    }

    const processed = this.chain.process(mono, count);
    for (let i = 0; i < count; i++) {
      let sample = processed[i];
      if (!Number.isFinite(sample)) sample = 0;
      if (this.master !== 1) sample *= this.master;
      sample = limitSample(sample);
      if (sample === 0) sample = 0;
      left[i] = sample;
      right[i] = sample;
    }
  }

  /** Apply every queued event and clock event due at `frame`. */
  private applyDue(frame: number): void {
    while (this.queue.length > 0 && this.queue[0].frame <= frame) {
      const queued = this.queue.shift();
      if (queued !== undefined) this.applyEvent(queued.event, frame);
    }

    const arpEvents = this.arp.advanceUntil(frame);
    for (const ev of arpEvents) this.applyArpEvent(ev, frame);

    const seqEvents = this.seq.advanceUntil(frame);
    for (const ev of seqEvents) this.applySeqEvent(ev, frame);
  }

  /**
   * Kit pad for `note` while kit mode is on: pads cover notes 53..68. The
   * kit patch's own pads win; a kit patch without pads falls back to the
   * built-in tables in drums.ts. Notes outside the range return null so the
   * edit patch applies.
   */
  private padForNote(note: number): KitPadWire | null {
    const kit = this.kit;
    if (kit === null || !kit.on) return null;
    if (
      !Number.isInteger(note) ||
      note < KIT_PAD_BASE_NOTE ||
      note >= KIT_PAD_BASE_NOTE + KIT_PAD_COUNT
    ) {
      return null;
    }
    const pad = kit.pads[note - KIT_PAD_BASE_NOTE];
    if (pad !== undefined) return pad;
    if (kit.id === null) return null;
    try {
      return kitPadForNote(kit.id, note);
    } catch {
      return null;
    }
  }

  /**
   * Single note-on entry point for MIDI, arp and sequencer events: in kit
   * mode a pad note plays its own patch (or triggers its sample and starts no
   * FM voice), every other note uses the global edit patch.
   */
  private noteOnRouted(note: number, velocity: number, frame: number): void {
    const pad = this.padForNote(note);
    if (pad === null) {
      this.allocator.noteOn(note, velocity, frame);
      return;
    }
    if (pad.kind === 'fm') {
      this.allocator.noteOn(note, velocity, frame, pad.patch);
      return;
    }
    if (pad.kind === 'sample') {
      this.samples.trigger(
        pad.sampleId,
        { gain: pad.gain, velocity },
        frame,
      );
    }
  }

  private applyArpEvent(ev: ArpEvent, frame: number): void {
    const at = ev.frame <= frame ? frame : finiteFrame(ev.frame);
    if (ev.on) this.noteOnRouted(ev.note, ev.velocity, at);
    else this.allocator.noteOff(ev.note, at);
  }

  private applySeqEvent(ev: SeqEvent, frame: number): void {
    const at = ev.frame <= frame ? frame : finiteFrame(ev.frame);
    if (ev.on) this.noteOnRouted(ev.note, ev.velocity, at);
    else this.allocator.noteOff(ev.note, at);
  }

  private applyEvent(ev: EngineEvent, frame: number): void {
    switch (ev.type) {
      case 'noteOn':
        if (this.arp.mode !== 6) this.arp.noteOn(ev.note, frame, ev.velocity);
        else this.noteOnRouted(ev.note, ev.velocity, frame);
        break;
      case 'noteOff':
        if (this.arp.mode !== 6) this.arp.noteOff(ev.note, frame);
        else this.allocator.noteOff(ev.note, frame);
        break;
      case 'sustain':
        this.allocator.sustain(ev.value, frame);
        break;
      case 'pitchBend':
        this.pitchBendSemitones = Number.isFinite(ev.semitones)
          ? ev.semitones
          : 0;
        this.allocator.setPitchBend(this.pitchBendSemitones);
        break;
      case 'modWheel': {
        const value = Number.isFinite(ev.value)
          ? Math.min(127, Math.max(0, ev.value))
          : 127;
        this.modWheelScale = value / 127;
        this.allocator.setModWheelScale(this.modWheelScale);
        break;
      }
      case 'setPatch':
        this.patch = ev.patch;
        // Update live voices in place so a knob turn never cuts a sounding note.
        this.allocator.setPatch(ev.patch);
        break;
      case 'setEffects':
        // Rebuild the chain so the new patch starts with clean effect state.
        this.chain = new EffectsChain(ev.effects, this.sampleRate);
        break;
      case 'arp':
        this.arp.setConfig(toArpConfig(ev.arp));
        break;
      case 'seq':
        this.applySeqPatch(ev.seq);
        break;
      case 'transport':
        if (ev.running) this.seq.start(frame);
        else this.seq.stop(frame);
        break;
      case 'setKit':
        this.kit = ev.kit;
        break;
      case 'sampleLoad':
        this.samples.load(ev.id, ev.pcm, ev.sampleRate);
        break;
      case 'samplePlay':
        this.samples.trigger(
          ev.id,
          { gain: ev.gain ?? 1, velocity: ev.velocity },
          frame,
        );
        break;
    }
  }

  private applySeqPatch(patch: SeqPatch): void {
    for (let b = 0; b < SEQ_BANKS; b++) {
      this.seq.setBank(b);
      const steps = patch.banks[b];
      for (let i = 0; i < SEQ_STEPS; i++) {
        const step = steps?.[i];
        if (step) this.seq.setStep(i, step.note, step.velocity);
        else this.seq.setStep(i, null);
      }
    }
    this.seq.setBank(patch.bank);
  }
}
