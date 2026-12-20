// Sample-counter 16-step sequencer: two banks of sixteen steps, a step cursor,
// a tempo-derived sixteenth-note clock, a fixed gate, rest steps (note null)
// that emit nothing, live record mode that writes the next step and advances,
// and per-step editing. Pure TypeScript: no Web Audio, no DOM, no timers, no
// Math.random.
//
// Playback: `start(frame)` anchors the grid at `frame`; step k lands on
// `gridBase + k * stepFrames`, and its note-off lands `stepFrames * gate / 100`
// frames later (clamped to the step). `advanceUntil(frame)` returns every event
// with `event.frame <= clock` in frame order; `nextEvent()` peeks the earliest
// upcoming event. `stop(frame)` stops scheduling and ends any sounding note at
// the stop frame; no step events follow a stop.

import { sixteenthStepFrames } from './arp.ts';
import type { SeqStep } from './types.ts';

export const SEQ_BANKS = 2;
export const SEQ_STEPS = 16;
export const SEQ_DEFAULT_TEMPO = 120;
export const SEQ_DEFAULT_VELOCITY = 100;
export const SEQ_DEFAULT_NOTE = 60;
/** Fixed gate: each step's note lasts half its step length. */
export const SEQ_GATE_PERCENT = 50;

const MIN_TEMPO = 20;
const MAX_TEMPO = 600;

export interface SeqConfig {
  /** Bank the initial steps load into, 0 or 1. Default 0. */
  bank?: number;
  /** Up to 16 steps for the initial bank; missing entries are rests. */
  steps?: readonly SeqStep[];
  /** Two banks of up to 16 steps each; missing entries are rests. */
  banks?: readonly (readonly SeqStep[])[];
  /** Tempo in BPM (one step is a sixteenth note). Default 120. */
  tempo?: number;
  /** Gate percentage, 0..100. Default 50. */
  gate?: number;
  /** Start in live record mode. Default false. */
  record?: boolean;
}

export interface SeqEvent {
  frame: number;
  note: number;
  velocity: number;
  /** true for note on, false for note off. */
  on: boolean;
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

function restStep(): SeqStep {
  return { note: null, velocity: SEQ_DEFAULT_VELOCITY };
}

function emptyBank(): SeqStep[] {
  return Array.from({ length: SEQ_STEPS }, restStep);
}

function normalizeStep(step: SeqStep): SeqStep {
  const velocity = clampInt(step.velocity, 0, 127, SEQ_DEFAULT_VELOCITY);
  if (step.note === null || !Number.isFinite(step.note)) {
    return { note: null, velocity };
  }
  return { note: clampInt(step.note, 0, 127, SEQ_DEFAULT_NOTE), velocity };
}

export class Sequencer {
  private sampleRate: number;
  private banks: SeqStep[][];
  private bankIndex = 0;
  private tempo = SEQ_DEFAULT_TEMPO;
  private gatePercent = SEQ_GATE_PERCENT;
  private recordMode = false;
  private cursorIndex = 0;
  private lastNote = SEQ_DEFAULT_NOTE;
  private lastVelocity = SEQ_DEFAULT_VELOCITY;
  private running = false;
  private clock: number;
  private gridBase: number;
  private scheduledSteps = 0;
  private pending: SeqEvent[] = [];

  constructor(config: SeqConfig, sampleRate: number, startFrame = 0) {
    this.sampleRate = sampleRate;
    this.clock = startFrame;
    this.gridBase = startFrame;
    this.tempo = clampNumber(
      config.tempo ?? SEQ_DEFAULT_TEMPO,
      MIN_TEMPO,
      MAX_TEMPO,
      SEQ_DEFAULT_TEMPO,
    );
    this.gatePercent = clampNumber(
      config.gate ?? SEQ_GATE_PERCENT,
      0,
      100,
      SEQ_GATE_PERCENT,
    );
    this.recordMode = Boolean(config.record);
    this.bankIndex = clampInt(config.bank ?? 0, 0, SEQ_BANKS - 1, 0);
    this.banks = [emptyBank(), emptyBank()];
    if (config.banks) {
      for (let b = 0; b < SEQ_BANKS; b++) {
        this.loadBank(this.banks[b], config.banks[b]);
      }
    }
    if (config.steps) this.loadBank(this.banks[this.bankIndex], config.steps);
  }

  private loadBank(
    target: SeqStep[],
    source: readonly SeqStep[] | undefined,
  ): void {
    if (!source) return;
    const count = Math.min(source.length, SEQ_STEPS);
    for (let i = 0; i < count; i++) {
      const step = source[i];
      if (step) target[i] = normalizeStep(step);
    }
  }

  get bank(): number {
    return this.bankIndex;
  }

  /** Next step index for playback and for record writes, 0..15. */
  get cursor(): number {
    return this.cursorIndex;
  }

  get isRunning(): boolean {
    return this.running;
  }

  get isRecording(): boolean {
    return this.recordMode;
  }

  get tempoBpm(): number {
    return this.tempo;
  }

  get gate(): number {
    return this.gatePercent;
  }

  get frame(): number {
    return this.clock;
  }

  setTempo(tempo: number): void {
    this.tempo = clampNumber(tempo, MIN_TEMPO, MAX_TEMPO, SEQ_DEFAULT_TEMPO);
  }

  setGate(gate: number): void {
    this.gatePercent = clampNumber(gate, 0, 100, SEQ_GATE_PERCENT);
  }

  setRecordMode(on: boolean): void {
    this.recordMode = Boolean(on);
  }

  /** Switch the active bank, 0 or 1; the cursor is kept. */
  setBank(bank: number): void {
    this.bankIndex = clampInt(bank, 0, SEQ_BANKS - 1, 0);
  }

  /** Move the step cursor to `index`, 0..15. */
  setCursor(index: number): void {
    this.cursorIndex = clampInt(index, 0, SEQ_STEPS - 1, 0);
  }

  /** Copy of the steps in `bank` (default: the active bank). */
  getSteps(bank: number = this.bankIndex): SeqStep[] {
    const b = clampInt(bank, 0, SEQ_BANKS - 1, 0);
    return this.banks[b].map((step) => ({
      note: step.note,
      velocity: step.velocity,
    }));
  }

  /** Write one step of the active bank; a null note is a rest. */
  setStep(
    index: number,
    note: number | null,
    velocity = SEQ_DEFAULT_VELOCITY,
  ): boolean {
    if (!Number.isFinite(index)) return false;
    const i = Math.round(index);
    if (i < 0 || i >= SEQ_STEPS) return false;
    const vel = clampInt(velocity, 0, 127, SEQ_DEFAULT_VELOCITY);
    const n = note === null ? null : clampInt(note, 0, 127, SEQ_DEFAULT_NOTE);
    if (note !== null && !Number.isFinite(note)) return false;
    this.banks[this.bankIndex][i] = { note: n, velocity: vel };
    if (n !== null) {
      this.lastNote = n;
      this.lastVelocity = vel;
    }
    return true;
  }

  /** Flip a step between rest and a note (the last written note, else C4). */
  toggleStep(index: number): boolean {
    if (!Number.isFinite(index)) return false;
    const i = Math.round(index);
    if (i < 0 || i >= SEQ_STEPS) return false;
    const step = this.banks[this.bankIndex][i];
    if (step.note === null) {
      step.note = this.lastNote;
      step.velocity = this.lastVelocity;
    } else {
      step.note = null;
    }
    return true;
  }

  /** In record mode, write `note` to the cursor step and advance the cursor. */
  record(note: number, velocity = SEQ_DEFAULT_VELOCITY): boolean {
    if (!this.recordMode) return false;
    if (!this.setStep(this.cursorIndex, note, velocity)) return false;
    this.cursorIndex = (this.cursorIndex + 1) % SEQ_STEPS;
    return true;
  }

  /** Start playback from the current cursor on the frame grid anchored at `frame`. */
  start(frame: number = this.clock): void {
    if (this.running) return;
    this.running = true;
    this.gridBase = Math.max(frame, this.clock);
    this.scheduledSteps = 0;
  }

  /**
   * Stop playback. No step events are scheduled after a stop; a note that is
   * still sounding is released at the stop frame, which the next advance
   * drains.
   */
  stop(frame: number = this.clock): void {
    const stopFrame = Math.max(frame, this.clock);
    this.running = false;
    for (const event of this.pending) {
      if (!event.on && event.frame > stopFrame) event.frame = stopFrame;
    }
    this.pending.sort((a, b) => a.frame - b.frame);
  }

  private stepFrames(): number {
    return Math.max(1, sixteenthStepFrames(this.tempo, this.sampleRate));
  }

  private pushEvent(event: SeqEvent): void {
    let i = this.pending.length;
    while (i > 0 && this.pending[i - 1].frame > event.frame) i -= 1;
    this.pending.splice(i, 0, event);
  }

  /**
   * Advance the clock to `frame` and return every queued event with
   * `event.frame <= frame` in frame order.
   */
  advanceUntil(frame: number): SeqEvent[] {
    if (Number.isFinite(frame) && frame > this.clock) this.clock = frame;
    if (this.running) {
      const stepFrames = this.stepFrames();
      const gateFrames = Math.max(
        1,
        Math.min(Math.round((stepFrames * this.gatePercent) / 100), stepFrames),
      );
      while (this.gridBase + this.scheduledSteps * stepFrames <= this.clock) {
        const onFrame = this.gridBase + this.scheduledSteps * stepFrames;
        const step = this.banks[this.bankIndex][this.cursorIndex];
        if (step.note !== null) {
          this.pushEvent({
            frame: onFrame,
            note: step.note,
            velocity: step.velocity,
            on: true,
          });
          this.pushEvent({
            frame: onFrame + gateFrames,
            note: step.note,
            velocity: step.velocity,
            on: false,
          });
        }
        this.cursorIndex = (this.cursorIndex + 1) % SEQ_STEPS;
        this.scheduledSteps += 1;
      }
    }
    const out: SeqEvent[] = [];
    let i = 0;
    while (i < this.pending.length && this.pending[i].frame <= this.clock) {
      out.push(this.pending[i]);
      i += 1;
    }
    if (i > 0) this.pending.splice(0, i);
    return out;
  }

  /** Earliest upcoming event without consuming it, or undefined when idle. */
  nextEvent(): SeqEvent | undefined {
    if (this.pending.length > 0) return { ...this.pending[0] };
    if (!this.running) return undefined;
    const stepFrames = this.stepFrames();
    for (let offset = 0; offset < SEQ_STEPS; offset++) {
      const bank = this.banks[this.bankIndex];
      const step = bank[(this.cursorIndex + offset) % SEQ_STEPS];
      if (step.note !== null) {
        return {
          frame: this.gridBase + (this.scheduledSteps + offset) * stepFrames,
          note: step.note,
          velocity: step.velocity,
          on: true,
        };
      }
    }
    return undefined;
  }
}
