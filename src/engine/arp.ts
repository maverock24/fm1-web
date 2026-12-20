// Sample-counter arpeggiator: seven pattern modes, an octave range, a 27
// semitone held-note window, tempo-derived sixteenth-note steps scaled by the
// gate percentage, and a swing toggle that delays every second step.
// Pure TypeScript: no Web Audio, no DOM, no timers, no Math.random.
//
// Clock: every step sits on the grid `gridBase + index * step`, anchored at
// the frame where the first key of a run was pressed. With swing on, every odd
// step (the second, fourth, ... of the run) is delayed by one third of a step,
// a 2:1 shuffle. A step's note-off lands `step * gate / 100` frames after its
// note-on, clamped to the next step's note-on so notes never overlap.
//
// Events are produced by `advanceUntil(frame)`, which advances the clock and
// returns every event with `frame <= clock` in frame order, or by `nextEvent()`,
// which peeks the earliest upcoming event without consuming it.

import type { ArpMode } from './types.ts';

/** Device pattern indices: 0 up, 1 down, 2 up-down, 3 down-up, 4 random, 5 played, 6 off. */
export type ArpModeIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Pattern names in device order; the array index is the numeric mode. */
export const ARP_MODES: readonly ArpMode[] = [
  'up',
  'down',
  'upDown',
  'downUp',
  'random',
  'played',
  'off',
];

/** Held-note window: notes above the lowest held note + 27 semitones are ignored. */
export const ARP_HELD_WINDOW = 27;

/** Shortest step the clock allows, in seconds. */
export const ARP_MIN_STEP_SECONDS = 0.03;

/** Swing delays every second step by one third of a step (2:1 shuffle). */
export const ARP_SWING_FRACTION = 1 / 3;

export const ARP_DEFAULT_VELOCITY = 100;

const MIN_TEMPO = 20;
const MAX_TEMPO = 600;
const DEFAULT_TEMPO = 120;
const MIN_OCTAVE = 1;
const MAX_OCTAVE = 4;

export interface ArpConfig {
  /** Pattern mode name or numeric index 0..6. */
  mode: ArpMode | ArpModeIndex;
  /** Octave range, 1..4. */
  octave: number;
  /** Gate percentage, 0..100: note length is step * gate / 100. */
  gate: number;
  /** Tempo in BPM (one step is a sixteenth note). */
  tempo: number;
  /** When true, every second step is delayed. */
  swing: boolean;
}

export interface ArpEvent {
  frame: number;
  note: number;
  velocity: number;
  /** true for note on, false for note off. */
  on: boolean;
}

interface PatternNote {
  note: number;
  velocity: number;
}

function clampNumber(
  value: number,
  min: number,
  max: number,
  fallback: number,
): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function clampInt(
  value: number,
  min: number,
  max: number,
  fallback: number,
): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Numeric mode 0..6 for a mode name or index. */
export function arpModeIndex(mode: ArpMode | ArpModeIndex): ArpModeIndex {
  if (typeof mode === 'number') {
    return clampInt(mode, 0, 6, 0) as ArpModeIndex;
  }
  const index = ARP_MODES.indexOf(mode);
  return (index < 0 ? 0 : index) as ArpModeIndex;
}

/** Step length in samples: one sixteenth at `tempo` BPM, at least 30 ms. */
export function sixteenthStepFrames(tempo: number, sampleRate: number): number {
  const bpm = clampNumber(tempo, MIN_TEMPO, MAX_TEMPO, DEFAULT_TEMPO);
  const raw = Math.round((60 / bpm / 4) * sampleRate);
  const min = Math.round(ARP_MIN_STEP_SECONDS * sampleRate);
  return Math.max(1, raw, min);
}

function expandOctaves(
  held: readonly PatternNote[],
  octave: number,
): PatternNote[] {
  const oct = clampInt(octave, MIN_OCTAVE, MAX_OCTAVE, MIN_OCTAVE);
  const out: PatternNote[] = [];
  for (let o = 0; o < oct; o++) {
    for (const entry of held) {
      out.push({ note: entry.note + 12 * o, velocity: entry.velocity });
    }
  }
  return out;
}

function joinUpDown(end: readonly PatternNote[]): PatternNote[] {
  if (end.length <= 2) return [...end];
  return [...end, ...end.slice(1, -1).reverse()];
}

function buildPattern(
  modeIndex: ArpModeIndex,
  octave: number,
  held: readonly PatternNote[],
): PatternNote[] {
  if (modeIndex === 6) return [];
  const base =
    modeIndex === 5 ? held : [...held].sort((a, b) => a.note - b.note);
  const up = expandOctaves(base, octave);
  switch (modeIndex) {
    case 1:
      return [...up].reverse();
    case 2:
      return joinUpDown(up);
    case 3:
      return joinUpDown([...up].reverse());
    default:
      return up;
  }
}

/** Note order for a mode and octave range, given held notes in press order. */
export function buildArpPattern(
  mode: ArpMode | ArpModeIndex,
  octave: number,
  heldNotesInPressOrder: readonly number[],
): number[] {
  const held = heldNotesInPressOrder.map((note) => ({
    note,
    velocity: ARP_DEFAULT_VELOCITY,
  }));
  return buildPattern(arpModeIndex(mode), octave, held).map(
    (entry) => entry.note,
  );
}

function hashStep(step: number, seed: number): number {
  let x = (step + seed + 0x9e3779b9) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
  x = x ^ (x >>> 15);
  return x >>> 0;
}

const RANDOM_SEED = 0x51ed270b;

/** Deterministic permutation of 0..length-1 for a given pass (never Math.random). */
function shuffleDeck(length: number, pass: number): number[] {
  const deck = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = hashStep(pass * 0x10000 + i, RANDOM_SEED) % (i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

export class Arpeggiator {
  private sampleRate: number;
  private modeIndex: ArpModeIndex = 0;
  private octave = MIN_OCTAVE;
  private gatePercent = 50;
  private tempo = DEFAULT_TEMPO;
  private swing = false;
  private held = new Map<number, { velocity: number; order: number }>();
  private pressCounter = 0;
  private pattern: PatternNote[] = [];
  private pending: ArpEvent[] = [];
  private clock: number;
  private gridBase: number;
  private scheduledSteps = 0;

  constructor(config: ArpConfig, sampleRate: number, startFrame = 0) {
    this.sampleRate = sampleRate;
    this.clock = startFrame;
    this.gridBase = startFrame;
    this.applyConfig(config);
  }

  /** Replace the arp parameters without resetting the run. */
  setConfig(config: ArpConfig): void {
    this.applyConfig(config);
  }

  private applyConfig(config: ArpConfig): void {
    this.modeIndex = arpModeIndex(config.mode);
    this.octave = clampInt(config.octave, MIN_OCTAVE, MAX_OCTAVE, MIN_OCTAVE);
    this.gatePercent = clampNumber(config.gate, 0, 100, 50);
    this.tempo = clampNumber(config.tempo, MIN_TEMPO, MAX_TEMPO, DEFAULT_TEMPO);
    this.swing = Boolean(config.swing);
    this.rebuildPattern();
  }

  private heldEntries(): PatternNote[] {
    return [...this.held.entries()]
      .sort((a, b) => a[1].order - b[1].order)
      .map(([note, info]) => ({ note, velocity: info.velocity }));
  }

  private rebuildPattern(): void {
    this.pattern = buildPattern(
      this.modeIndex,
      this.octave,
      this.heldEntries(),
    );
  }

  /** Press a key at `sample`. Notes outside the 27 semitone window are ignored. */
  noteOn(note: number, sample: number, velocity = ARP_DEFAULT_VELOCITY): void {
    const n = Math.round(note);
    if (!Number.isFinite(n)) return;
    const vel = clampInt(velocity, 0, 127, ARP_DEFAULT_VELOCITY);
    const existing = this.held.get(n);
    if (existing) {
      existing.velocity = vel;
      this.rebuildPattern();
      return;
    }
    if (this.held.size > 0) {
      let lowest = Infinity;
      for (const heldNote of this.held.keys()) {
        if (heldNote < lowest) lowest = heldNote;
      }
      if (n > lowest + ARP_HELD_WINDOW) return;
    }
    const wasEmpty = this.held.size === 0;
    this.held.set(n, { velocity: vel, order: this.pressCounter++ });
    if (wasEmpty) {
      this.gridBase = sample;
      this.scheduledSteps = 0;
    }
    this.rebuildPattern();
  }

  /**
   * Release a key at `sample`. Releasing the last held key cancels further
   * steps and ends any sounding note at the release sample.
   */
  noteOff(note: number, sample: number): void {
    const n = Math.round(note);
    if (!this.held.delete(n)) return;
    if (this.held.size === 0) {
      for (const event of this.pending) {
        if (!event.on && event.frame > sample) event.frame = sample;
      }
      this.pending.sort((a, b) => a.frame - b.frame);
    }
    this.rebuildPattern();
  }

  /** Held notes, ascending. */
  get heldNotes(): number[] {
    return [...this.held.keys()].sort((a, b) => a - b);
  }

  get mode(): ArpModeIndex {
    return this.modeIndex;
  }

  get frame(): number {
    return this.clock;
  }

  private stepFrames(): number {
    return sixteenthStepFrames(this.tempo, this.sampleRate);
  }

  private stepFrame(index: number): number {
    const step = this.stepFrames();
    const swingDelay = this.swing ? Math.round(step * ARP_SWING_FRACTION) : 0;
    const delayed = index % 2 === 1 ? swingDelay : 0;
    return this.gridBase + index * step + delayed;
  }

  private noteForStep(index: number): PatternNote | undefined {
    const length = this.pattern.length;
    if (length === 0) return undefined;
    if (this.modeIndex === 4) {
      const pass = Math.floor(index / length);
      const pos = index % length;
      return this.pattern[shuffleDeck(length, pass)[pos]];
    }
    return this.pattern[index % length];
  }

  private isActive(): boolean {
    return (
      this.modeIndex !== 6 && this.held.size > 0 && this.pattern.length > 0
    );
  }

  private pushEvent(event: ArpEvent): void {
    let i = this.pending.length;
    while (i > 0 && this.pending[i - 1].frame > event.frame) i -= 1;
    this.pending.splice(i, 0, event);
  }

  private scheduleNextStep(): void {
    const index = this.scheduledSteps;
    const entry = this.noteForStep(index);
    this.scheduledSteps += 1;
    if (!entry) return;
    const step = this.stepFrames();
    const onFrame = this.stepFrame(index);
    const gateFrames = Math.max(1, Math.round((step * this.gatePercent) / 100));
    const offFrame = Math.min(onFrame + gateFrames, this.stepFrame(index + 1));
    this.pushEvent({
      frame: onFrame,
      note: entry.note,
      velocity: entry.velocity,
      on: true,
    });
    this.pushEvent({
      frame: offFrame,
      note: entry.note,
      velocity: entry.velocity,
      on: false,
    });
  }

  /**
   * Advance the clock to `frame` and return every queued event with
   * `event.frame <= frame` in frame order.
   */
  advanceUntil(frame: number): ArpEvent[] {
    if (Number.isFinite(frame) && frame > this.clock) this.clock = frame;
    while (
      this.isActive() &&
      this.stepFrame(this.scheduledSteps) <= this.clock
    ) {
      this.scheduleNextStep();
    }
    const out: ArpEvent[] = [];
    let i = 0;
    while (i < this.pending.length && this.pending[i].frame <= this.clock) {
      out.push(this.pending[i]);
      i += 1;
    }
    if (i > 0) this.pending.splice(0, i);
    return out;
  }

  /** Earliest upcoming event without consuming it, or undefined when idle. */
  nextEvent(): ArpEvent | undefined {
    if (this.pending.length > 0) return { ...this.pending[0] };
    if (!this.isActive()) return undefined;
    const index = this.scheduledSteps;
    const entry = this.noteForStep(index);
    if (!entry) return undefined;
    return {
      frame: this.stepFrame(index),
      note: entry.note,
      velocity: entry.velocity,
      on: true,
    };
  }
}
