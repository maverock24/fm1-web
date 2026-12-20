import { describe, expect, it } from 'vitest';
import { SEQ_BANKS, SEQ_STEPS, Sequencer } from './seq.ts';
import type { SeqEvent } from './seq.ts';
import type { SeqStep } from './types.ts';

const SR = 48000;

function restedSteps(): SeqStep[] {
  return Array.from({ length: SEQ_STEPS }, () => ({
    note: null,
    velocity: 100,
  }));
}

function cMajorSteps(): SeqStep[] {
  return Array.from({ length: SEQ_STEPS }, (_, i) => ({
    note: 60 + i,
    velocity: 100,
  }));
}

function ons(events: SeqEvent[]): number[] {
  return events.filter((e) => e.on).map((e) => e.note);
}

describe('Sequencer', () => {
  it('advances 16 steps on the sample clock at 120 BPM (6000-frame steps)', () => {
    const steps = cMajorSteps();
    const seq = new Sequencer({ tempo: 120, bank: 0, steps }, SR, 0);
    seq.start(0);
    const events = seq.advanceUntil(6000 * 16 - 1);
    const onEvents = events.filter((e) => e.on);
    const offEvents = events.filter((e) => !e.on);
    expect(onEvents).toHaveLength(16);
    expect(onEvents.map((e) => e.frame)).toEqual(
      Array.from({ length: 16 }, (_, i) => i * 6000),
    );
    expect(onEvents.map((e) => e.note)).toEqual(steps.map((s) => s.note));
    expect(offEvents.map((e) => e.frame)).toEqual(
      Array.from({ length: 16 }, (_, i) => i * 6000 + 3000),
    );
    // Half-gate: each note-off is exactly 3000 frames after its note-on.
    for (let i = 0; i < 16; i++) {
      expect(offEvents[i].frame - onEvents[i].frame).toBe(3000);
    }
    expect(events[0]).toEqual({ frame: 0, note: 60, velocity: 100, on: true });
    expect(events[1]).toEqual({
      frame: 3000,
      note: 60,
      velocity: 100,
      on: false,
    });
    // The cursor wrapped back to step 0 after 16 steps.
    expect(seq.cursor).toBe(0);
  });

  it('emits nothing for a rest step (note null)', () => {
    const steps = restedSteps();
    steps[0] = { note: 60, velocity: 100 };
    steps[1] = { note: null, velocity: 100 };
    steps[2] = { note: 64, velocity: 100 };
    const seq = new Sequencer({ tempo: 120, steps }, SR, 0);
    seq.start(0);
    const events = seq.advanceUntil(6000 * 3 - 1);
    expect(events).toEqual([
      { frame: 0, note: 60, velocity: 100, on: true },
      { frame: 3000, note: 60, velocity: 100, on: false },
      { frame: 12000, note: 64, velocity: 100, on: true },
      { frame: 15000, note: 64, velocity: 100, on: false },
    ]);
  });

  it('records notes into the next step and advances the cursor', () => {
    const seq = new Sequencer(
      { tempo: 120, steps: restedSteps(), record: true },
      SR,
      0,
    );
    expect(seq.isRecording).toBe(true);
    expect(seq.cursor).toBe(0);
    expect(seq.record(60, 100)).toBe(true);
    expect(seq.cursor).toBe(1);
    expect(seq.record(64, 90)).toBe(true);
    expect(seq.cursor).toBe(2);
    const steps = seq.getSteps();
    expect(steps[0]).toEqual({ note: 60, velocity: 100 });
    expect(steps[1]).toEqual({ note: 64, velocity: 90 });
    expect(steps[2]).toEqual({ note: null, velocity: 100 });

    const idle = new Sequencer({ tempo: 120, steps: restedSteps() }, SR, 0);
    expect(idle.isRecording).toBe(false);
    expect(idle.record(60, 100)).toBe(false);
    expect(idle.cursor).toBe(0);
    expect(idle.getSteps()[0].note).toBeNull();

    // Recorded steps play back on the clock.
    seq.setRecordMode(false);
    seq.setCursor(0);
    seq.start(0);
    const events = seq.advanceUntil(6000 * 2 - 1);
    expect(ons(events)).toEqual([60, 64]);
    expect(events.filter((e) => e.on).map((e) => e.frame)).toEqual([0, 6000]);
  });

  it('keeps two banks and reads the active one', () => {
    expect(SEQ_BANKS).toBe(2);
    expect(SEQ_STEPS).toBe(16);
    const bankA = restedSteps();
    bankA[0] = { note: 60, velocity: 100 };
    const seq = new Sequencer({ tempo: 120, bank: 0, steps: bankA }, SR, 0);
    expect(seq.bank).toBe(0);
    expect(seq.getSteps()[0]).toEqual({ note: 60, velocity: 100 });
    expect(seq.getSteps(1)[0]).toEqual({ note: null, velocity: 100 });

    seq.setBank(1);
    expect(seq.bank).toBe(1);
    expect(seq.getSteps()[0]).toEqual({ note: null, velocity: 100 });
    expect(seq.setStep(0, 67, 80)).toBe(true);
    expect(seq.getSteps()[0]).toEqual({ note: 67, velocity: 80 });

    seq.setBank(0);
    expect(seq.getSteps()[0]).toEqual({ note: 60, velocity: 100 });

    // Playback reads the bank that is active when the step is scheduled.
    seq.setBank(1);
    seq.start(0);
    const events = seq.advanceUntil(6000 - 1);
    expect(ons(events)).toEqual([67]);
  });

  it('loads distinct banks, edits bank 2 step 0 and plays the other bank after switching', () => {
    const bankA = restedSteps();
    bankA[0] = { note: 60, velocity: 100 };
    const bankB = restedSteps();
    bankB[0] = { note: 62, velocity: 100 };
    const seq = new Sequencer(
      { tempo: 120, bank: 1, banks: [bankA, bankB] },
      SR,
      0,
    );
    expect(seq.bank).toBe(1);
    expect(seq.getSteps(0)[0]).toEqual({ note: 60, velocity: 100 });
    expect(seq.getSteps(1)[0]).toEqual({ note: 62, velocity: 100 });

    // Edit step 0 in bank 2; bank 1 keeps its own step 0 (C4).
    expect(seq.setStep(0, 67, 90)).toBe(true);
    expect(seq.getSteps(1)[0]).toEqual({ note: 67, velocity: 90 });
    expect(seq.getSteps(0)[0]).toEqual({ note: 60, velocity: 100 });

    // Play bank 2: frames follow the edited note (G4).
    seq.start(0);
    expect(ons(seq.advanceUntil(6000 - 1))).toEqual([67]);
    seq.stop(0);
    seq.setCursor(0);

    // Switch to bank 1: rendering plays C4, not the bank 2 edit.
    seq.setBank(0);
    seq.start(60000);
    const bankAEvents = seq.advanceUntil(60000 + 6000 - 1);
    expect(ons(bankAEvents)).toEqual([60]);
    expect(bankAEvents[0]).toEqual({
      frame: 60000,
      note: 60,
      velocity: 100,
      on: true,
    });
    expect(bankAEvents.some((e) => e.note === 67)).toBe(false);
  });

  it('emits no more events after stop()', () => {
    const seq = new Sequencer({ tempo: 120, steps: cMajorSteps() }, SR, 0);
    seq.start(0);
    const before = seq.advanceUntil(6000 * 2 - 1);
    expect(ons(before)).toEqual([60, 61]);
    seq.stop(12000);
    expect(seq.isRunning).toBe(false);
    expect(seq.advanceUntil(6000 * 20)).toEqual([]);
    expect(seq.advanceUntil(10 ** 7)).toEqual([]);
    expect(seq.nextEvent()).toBeUndefined();
  });

  it('releases a sounding note at the stop frame', () => {
    const seq = new Sequencer({ tempo: 120, steps: cMajorSteps() }, SR, 0);
    seq.start(0);
    const first = seq.advanceUntil(1000);
    expect(first).toEqual([{ frame: 0, note: 60, velocity: 100, on: true }]);
    expect(seq.nextEvent()).toEqual({
      frame: 3000,
      note: 60,
      velocity: 100,
      on: false,
    });
    seq.stop(2000);
    const tail = seq.advanceUntil(60000);
    expect(tail).toEqual([{ frame: 2000, note: 60, velocity: 100, on: false }]);
    expect(seq.advanceUntil(120000)).toEqual([]);
  });

  it('toggleStep flips a rest to the last note and back', () => {
    const seq = new Sequencer({ tempo: 120, steps: restedSteps() }, SR, 0);
    expect(seq.getSteps()[3].note).toBeNull();
    expect(seq.toggleStep(3)).toBe(true);
    expect(seq.getSteps()[3]).toEqual({ note: 60, velocity: 100 });
    expect(seq.toggleStep(3)).toBe(true);
    expect(seq.getSteps()[3].note).toBeNull();

    expect(seq.setStep(0, 67, 90)).toBe(true);
    expect(seq.toggleStep(1)).toBe(true);
    expect(seq.getSteps()[1]).toEqual({ note: 67, velocity: 90 });

    expect(seq.toggleStep(16)).toBe(false);
    expect(seq.toggleStep(-1)).toBe(false);
  });

  it('edits a single step with setStep and takes a start frame', () => {
    const seq = new Sequencer({ tempo: 120, steps: restedSteps() }, SR, 0);
    expect(seq.setStep(5, 72, 110)).toBe(true);
    expect(seq.getSteps()[5]).toEqual({ note: 72, velocity: 110 });
    expect(seq.setStep(16, 72, 110)).toBe(false);
    seq.start(1000);
    const events = seq.advanceUntil(1000 + 6000 * 6 - 1);
    // First sounding step is index 5, five steps after the start frame.
    expect(events).toEqual([
      { frame: 31000, note: 72, velocity: 110, on: true },
      { frame: 34000, note: 72, velocity: 110, on: false },
    ]);
  });
});
