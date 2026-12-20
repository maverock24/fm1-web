// Twelve-voice note allocator for fm1-web: round-robin allocation, a fresh
// voice on a re-struck note, oldest-voice stealing when full, sustain pedal
// holding released voices until pedal up. Pure TypeScript: no DOM.

import type { Patch } from './types.ts';
import { Voice } from './voice.ts';

export const MAX_VOICES = 12;

export type VoiceState = 'held' | 'sustained' | 'releasing';

export interface VoiceSnapshot {
  /** Slot index 0..11 (voice 1..12). */
  slot: number;
  note: number;
  velocity: number;
  startFrame: number;
  state: VoiceState;
  /** True while the key is still down. */
  held: boolean;
  /** True when the key is up but the sustain pedal holds the voice. */
  sustained: boolean;
  /** True when the voice is in its note-off release tail. */
  releasing: boolean;
}

interface Slot {
  voice: Voice | null;
  note: number;
  velocity: number;
  startFrame: number;
  seq: number;
  state: VoiceState;
  /** True when the voice was built from a per-note patch (a kit pad). */
  ownPatch: boolean;
}

function emptySlot(): Slot {
  return {
    voice: null,
    note: 0,
    velocity: 0,
    startFrame: 0,
    seq: 0,
    state: 'held',
    ownPatch: false,
  };
}

export class Allocator {
  private patch: Patch;
  private readonly sampleRate: number;
  private readonly slots: Slot[];
  private cursor = 0;
  private seq = 0;
  private sustainDown = false;
  private pitchBendSemitones = 0;
  private modWheelScale = 1;
  /** Frame counter used when render() is called without an absolute start. */
  private renderFrame = 0;

  constructor(patch: Patch, sampleRate: number) {
    this.patch = patch;
    this.sampleRate = sampleRate;
    this.slots = [];
    for (let i = 0; i < MAX_VOICES; i++) this.slots.push(emptySlot());
  }

  /**
   * Replace the patch for future notes and update every live voice that does
   * not carry its own patch (kit pad voices keep their pad patch), preserving
   * phase and envelope progress.
   */
  setPatch(patch: Patch): void {
    this.patch = patch;
    for (let i = 0; i < MAX_VOICES; i++) {
      const slot = this.slots[i];
      if (slot.ownPatch) continue;
      slot.voice?.setPatch(patch);
    }
  }

  /**
   * Allocate a voice for a note-on, stealing the oldest voice when full. An
   * optional `patch` builds this voice from its own patch (a kit pad) and
   * marks it so later `setPatch` calls leave it alone.
   */
  noteOn(note: number, velocity: number, frame: number, patch?: Patch): void {
    let target = -1;
    for (let i = 0; i < MAX_VOICES; i++) {
      const idx = (this.cursor + i) % MAX_VOICES;
      const slot = this.slots[idx];
      if (slot.voice === null || !slot.voice.active) {
        target = idx;
        break;
      }
    }
    if (target === -1) {
      let oldestSeq = Infinity;
      target = 0;
      for (let i = 0; i < MAX_VOICES; i++) {
        const slot = this.slots[i];
        if (
          slot.voice !== null &&
          slot.voice.active &&
          slot.seq < oldestSeq
        ) {
          oldestSeq = slot.seq;
          target = i;
        }
      }
    }

    const voice = new Voice(
      patch ?? this.patch,
      note,
      velocity,
      this.sampleRate,
    );
    voice.setPitchBend(this.pitchBendSemitones);
    voice.setModWheelScale(this.modWheelScale);
    this.slots[target] = {
      voice,
      note,
      velocity,
      startFrame: frame,
      seq: this.seq++,
      state: 'held',
      ownPatch: patch !== undefined,
    };
    this.cursor = (target + 1) % MAX_VOICES;
  }

  /** Release the oldest held voice matching `note` (deferred while sustained). */
  noteOff(note: number, frame: number): void {
    void frame;
    let target = -1;
    let oldestSeq = Infinity;
    for (let i = 0; i < MAX_VOICES; i++) {
      const slot = this.slots[i];
      if (
        slot.voice !== null &&
        slot.voice.active &&
        slot.note === note &&
        slot.state === 'held' &&
        slot.seq < oldestSeq
      ) {
        oldestSeq = slot.seq;
        target = i;
      }
    }
    if (target === -1) return;
    const slot = this.slots[target];
    if (this.sustainDown) {
      slot.state = 'sustained';
    } else {
      slot.state = 'releasing';
      slot.voice?.noteOff();
    }
  }

  /**
   * Channel pitch bend in semitones: applies to every sounding voice now and
   * to voices allocated later.
   */
  setPitchBend(semitones: number): void {
    this.pitchBendSemitones = Number.isFinite(semitones) ? semitones : 0;
    for (let i = 0; i < MAX_VOICES; i++) {
      this.slots[i].voice?.setPitchBend(this.pitchBendSemitones);
    }
  }

  /**
   * LFO PMD scale 0..1: applies to every sounding voice now and to voices
   * allocated later (see Voice.setModWheelScale).
   */
  setModWheelScale(scale: number): void {
    this.modWheelScale = Number.isFinite(scale)
      ? Math.min(1, Math.max(0, scale))
      : 1;
    for (let i = 0; i < MAX_VOICES; i++) {
      this.slots[i].voice?.setModWheelScale(this.modWheelScale);
    }
  }

  /**
   * Sustain pedal (MIDI CC64 semantics): raw value >= 64 holds released
   * voices, values below 64 release every sustained voice.
   */
  sustain(value: number, frame: number): void {
    void frame;
    if (value >= 64) {
      this.sustainDown = true;
      return;
    }
    this.sustainDown = false;
    for (let i = 0; i < MAX_VOICES; i++) {
      const slot = this.slots[i];
      if (
        slot.voice !== null &&
        slot.voice.active &&
        slot.state === 'sustained'
      ) {
        slot.state = 'releasing';
        slot.voice.noteOff();
      }
    }
  }

  /** Snapshots of the active voices, ordered by slot; length is voice count. */
  getVoices(): VoiceSnapshot[] {
    const out: VoiceSnapshot[] = [];
    for (let i = 0; i < MAX_VOICES; i++) {
      const slot = this.slots[i];
      if (slot.voice === null) continue;
      if (!slot.voice.active) {
        this.slots[i] = emptySlot();
        continue;
      }
      out.push({
        slot: i,
        note: slot.note,
        velocity: slot.velocity,
        startFrame: slot.startFrame,
        state: slot.state,
        held: slot.state === 'held',
        sustained: slot.state === 'sustained',
        releasing: slot.state === 'releasing',
      });
    }
    return out;
  }

  /**
   * Render all active voices, summing them into one mono buffer. `startFrame`
   * is the absolute engine frame of sample 0; when omitted the allocator's own
   * counter is used. Every voice receives the same absolute frames so sync
   * LFOs share one phase.
   */
  render(frames: number, startFrame?: number): Float32Array {
    const mixed = new Float32Array(frames);
    const start =
      typeof startFrame === 'number' && Number.isFinite(startFrame)
        ? Math.floor(startFrame)
        : this.renderFrame;
    for (let i = 0; i < MAX_VOICES; i++) {
      const slot = this.slots[i];
      if (slot.voice === null) continue;
      if (!slot.voice.active) {
        this.slots[i] = emptySlot();
        continue;
      }
      const buf = slot.voice.render(frames, start);
      for (let n = 0; n < frames; n++) {
        mixed[n] += buf[n];
      }
      if (!slot.voice.active) this.slots[i] = emptySlot();
    }
    this.renderFrame = start + frames;
    return mixed;
  }
}
