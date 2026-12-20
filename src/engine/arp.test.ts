import { describe, expect, it } from 'vitest';
import {
  ARP_HELD_WINDOW,
  ARP_MODES,
  Arpeggiator,
  arpModeIndex,
  buildArpPattern,
  sixteenthStepFrames,
} from './arp.ts';
import type { ArpConfig, ArpEvent } from './arp.ts';

const SR = 48000;

function config(over: Partial<ArpConfig> = {}): ArpConfig {
  return { mode: 0, octave: 1, gate: 50, tempo: 120, swing: false, ...over };
}

function press(
  arp: Arpeggiator,
  notes: number[],
  sample = 0,
  velocity = 100,
): void {
  for (const note of notes) arp.noteOn(note, sample, velocity);
}

function ons(events: ArpEvent[]): number[] {
  return events.filter((e) => e.on).map((e) => e.note);
}

describe('Arpeggiator', () => {
  it('plays held notes in ascending order in up mode (0)', () => {
    const arp = new Arpeggiator(config({ mode: 0 }), SR, 0);
    press(arp, [67, 60, 64]); // press order differs from pitch order
    const events = arp.advanceUntil(18000 - 1);
    expect(events).toEqual([
      { frame: 0, note: 60, velocity: 100, on: true },
      { frame: 3000, note: 60, velocity: 100, on: false },
      { frame: 6000, note: 64, velocity: 100, on: true },
      { frame: 9000, note: 64, velocity: 100, on: false },
      { frame: 12000, note: 67, velocity: 100, on: true },
      { frame: 15000, note: 67, velocity: 100, on: false },
    ]);
  });

  it('plays descending order in down mode (1)', () => {
    const arp = new Arpeggiator(config({ mode: 1 }), SR, 0);
    press(arp, [60, 64, 67]);
    const events = arp.advanceUntil(18000 - 1);
    expect(ons(events)).toEqual([67, 64, 60]);
    expect(events.filter((e) => e.on).map((e) => e.frame)).toEqual([
      0, 6000, 12000,
    ]);
  });

  it('turns around without repeating the end points in up-down (2) and down-up (3)', () => {
    const upDown = new Arpeggiator(config({ mode: 2 }), SR, 0);
    press(upDown, [60, 64, 67]);
    expect(ons(upDown.advanceUntil(24000 - 1))).toEqual([60, 64, 67, 64]);

    const downUp = new Arpeggiator(config({ mode: 3 }), SR, 0);
    press(downUp, [60, 64, 67]);
    expect(ons(downUp.advanceUntil(24000 - 1))).toEqual([67, 64, 60, 64]);
  });

  it('expands the octave range upward from the sorted held notes', () => {
    const arp = new Arpeggiator(config({ mode: 0, octave: 2 }), SR, 0);
    press(arp, [67, 60, 64]);
    const events = arp.advanceUntil(6000 * 6 - 1);
    expect(ons(events)).toEqual([60, 64, 67, 72, 76, 79]);
    expect(ons(events).filter((n) => n >= 72)).toEqual([72, 76, 79]);
    expect(buildArpPattern(0, 2, [67, 60, 64])).toEqual([
      60, 64, 67, 72, 76, 79,
    ]);
  });

  it('returns notes in press order in played mode (5)', () => {
    const arp = new Arpeggiator(config({ mode: 5 }), SR, 0);
    press(arp, [67, 60, 64]);
    const events = arp.advanceUntil(18000 - 1);
    expect(ons(events)).toEqual([67, 60, 64]);
  });

  it('maps mode names to indices 0..6 and accepts names in config', () => {
    expect(ARP_MODES).toEqual([
      'up',
      'down',
      'upDown',
      'downUp',
      'random',
      'played',
      'off',
    ]);
    expect(arpModeIndex('up')).toBe(0);
    expect(arpModeIndex('down')).toBe(1);
    expect(arpModeIndex('upDown')).toBe(2);
    expect(arpModeIndex('downUp')).toBe(3);
    expect(arpModeIndex('random')).toBe(4);
    expect(arpModeIndex('played')).toBe(5);
    expect(arpModeIndex('off')).toBe(6);
    const arp = new Arpeggiator(config({ mode: 'down' }), SR, 0);
    press(arp, [60, 64, 67]);
    expect(ons(arp.advanceUntil(18000 - 1))).toEqual([67, 64, 60]);
  });

  it('picks random notes deterministically and covers the held notes', () => {
    const run = (): ArpEvent[] => {
      const arp = new Arpeggiator(config({ mode: 4 }), SR, 0);
      press(arp, [60, 64, 67]);
      return arp.advanceUntil(6000 * 9 - 1);
    };
    const first = run();
    const second = run();
    expect(first).toEqual(second);
    const notes = ons(first);
    expect(notes).toHaveLength(9);
    for (const note of notes) expect([60, 64, 67]).toContain(note);
    // One pass of the deterministic deck plays every held note exactly once.
    for (let pass = 0; pass < 3; pass++) {
      const slice = notes.slice(pass * 3, pass * 3 + 3);
      expect([...slice].sort((a, b) => a - b)).toEqual([60, 64, 67]);
    }
    expect(notes).not.toEqual([60, 64, 67, 60, 64, 67, 60, 64, 67]);
  });

  it('emits nothing in mode 6 (off), by number or by name', () => {
    const numeric = new Arpeggiator(config({ mode: 6 }), SR, 0);
    press(numeric, [60, 64, 67]);
    expect(numeric.advanceUntil(60000)).toEqual([]);
    expect(numeric.nextEvent()).toBeUndefined();
    expect(numeric.mode).toBe(6);

    const named = new Arpeggiator(config({ mode: 'off' }), SR, 0);
    press(named, [60, 64, 67]);
    expect(named.advanceUntil(60000)).toEqual([]);
  });

  it('scales note length by gate %: gate 50 halves the note length', () => {
    const half = new Arpeggiator(config({ gate: 50 }), SR, 0);
    press(half, [60, 64, 67]);
    const halfEvents = half.advanceUntil(18000 - 1);
    const halfOn = halfEvents.filter((e) => e.on).map((e) => e.frame);
    const halfOff = halfEvents.filter((e) => !e.on).map((e) => e.frame);
    expect(halfOn).toEqual([0, 6000, 12000]);
    expect(halfOff).toEqual([3000, 9000, 15000]);
    expect(halfOff[0] - halfOn[0]).toBe(3000);

    const full = new Arpeggiator(config({ gate: 100 }), SR, 0);
    press(full, [60, 64, 67]);
    const fullEvents = full.advanceUntil(6000);
    const fullOn = fullEvents.find((e) => e.on && e.note === 60);
    const fullOff = fullEvents.find((e) => !e.on && e.note === 60);
    expect(fullOn).toEqual({ frame: 0, note: 60, velocity: 100, on: true });
    expect(fullOff).toEqual({
      frame: 6000,
      note: 60,
      velocity: 100,
      on: false,
    });
    expect((fullOff?.frame ?? 0) - (fullOn?.frame ?? 0)).toBe(6000);
  });

  it('shifts the second step by the swing delay (sample exact)', () => {
    const straight = new Arpeggiator(config({ swing: false }), SR, 0);
    press(straight, [60, 64, 67]);
    const straightEvents = straight.advanceUntil(24000 - 1);
    expect(straightEvents.filter((e) => e.on).map((e) => e.frame)).toEqual([
      0, 6000, 12000, 18000,
    ]);

    const swung = new Arpeggiator(config({ swing: true }), SR, 0);
    press(swung, [60, 64, 67]);
    const swungEvents = swung.advanceUntil(24000 - 1);
    // Odd steps are delayed by step / 3 = 2000 frames at 120 BPM, 48000 Hz.
    expect(swungEvents.filter((e) => e.on).map((e) => e.frame)).toEqual([
      0, 8000, 12000, 20000,
    ]);
    expect(swungEvents.filter((e) => !e.on).map((e) => e.frame)).toEqual([
      3000, 11000, 15000, 23000,
    ]);
  });

  it('ignores a note 28 semitones above the lowest held note', () => {
    expect(ARP_HELD_WINDOW).toBe(27);
    const arp = new Arpeggiator(config({ mode: 0 }), SR, 0);
    arp.noteOn(60, 0);
    arp.noteOn(60 + ARP_HELD_WINDOW + 1, 0); // 88: outside the window
    expect(arp.heldNotes).toEqual([60]);
    arp.noteOn(60 + ARP_HELD_WINDOW, 0); // 87: highest note accepted
    expect(arp.heldNotes).toEqual([60, 87]);
    const events = arp.advanceUntil(6000 * 2 - 1);
    expect(ons(events)).toEqual([60, 87]);
  });

  it('derives step frames from tempo at 48000 Hz with a 30 ms floor', () => {
    expect(sixteenthStepFrames(120, 48000)).toBe(6000);
    expect(sixteenthStepFrames(60, 48000)).toBe(12000);
    expect(sixteenthStepFrames(240, 48000)).toBe(3000);
    expect(sixteenthStepFrames(600, 48000)).toBe(1440);
    expect(sixteenthStepFrames(120, 44100)).toBe(5513);
    const arp = new Arpeggiator(config({ tempo: 60 }), SR, 0);
    press(arp, [60, 64, 67]);
    const events = arp.advanceUntil(24000 - 1);
    expect(events.filter((e) => e.on).map((e) => e.frame)).toEqual([0, 12000]);
  });

  it('stops scheduling after the last held note is released', () => {
    const arp = new Arpeggiator(config({ gate: 50 }), SR, 0);
    arp.noteOn(60, 0);
    arp.noteOn(64, 0);
    const first = arp.advanceUntil(3000);
    expect(first.map((e) => [e.frame, e.on])).toEqual([
      [0, true],
      [3000, false],
    ]);
    arp.noteOff(60, 3200);
    arp.noteOff(64, 3200);
    expect(arp.heldNotes).toEqual([]);
    expect(arp.advanceUntil(60000)).toEqual([]);
  });

  it('rebuilds the pattern when a held note is released', () => {
    const arp = new Arpeggiator(config({ mode: 0 }), SR, 0);
    press(arp, [60, 64, 67]);
    arp.advanceUntil(6000 - 1);
    arp.noteOff(67, 6000);
    const later = arp.advanceUntil(6000 * 3 - 1);
    expect(ons(later)).toEqual([64, 60]);
  });

  it('peeks the next event without consuming it', () => {
    const arp = new Arpeggiator(config({ mode: 0 }), SR, 0);
    press(arp, [60, 64, 67]);
    expect(arp.nextEvent()).toEqual({
      frame: 0,
      note: 60,
      velocity: 100,
      on: true,
    });
    const events = arp.advanceUntil(3000);
    expect(events).toHaveLength(2);
    expect(arp.nextEvent()).toEqual({
      frame: 6000,
      note: 64,
      velocity: 100,
      on: true,
    });
    const next = arp.advanceUntil(6000);
    expect(next).toEqual([{ frame: 6000, note: 64, velocity: 100, on: true }]);
    expect(arp.nextEvent()).toEqual({
      frame: 9000,
      note: 64,
      velocity: 100,
      on: false,
    });
  });
});
