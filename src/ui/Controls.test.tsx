import { describe, expect, it } from 'vitest';
import { presetKnobTarget } from './Controls.tsx';
import { BANKS, SLOTS_PER_BANK } from '../engine/presets/index.ts';

describe('presetKnobTarget', () => {
  it('browses 8 banks of 32 slots', () => {
    expect(BANKS.length).toBe(8);
    expect(SLOTS_PER_BANK).toBe(32);
  });

  it('wraps PRESETS KNOB1 (bank) 7 -> 0 keeping the slot inside the bank', () => {
    const slot = 7 * 32 + 5; // bank 8, slot 6
    expect(presetKnobTarget(slot, 0, 1)).toBe(5); // bank 1, slot 6
    expect(presetKnobTarget(5, 0, -1)).toBe(slot);
    expect(presetKnobTarget(slot, 0, 2)).toBe(1 * 32 + 5);
  });

  it('wraps PRESETS KNOB2 (slot in bank) 31 -> 0 keeping the bank', () => {
    const slot = 1 * 32 + 31; // bank 2, slot 32
    expect(presetKnobTarget(slot, 1, 1)).toBe(1 * 32); // bank 2, slot 1
    expect(presetKnobTarget(1 * 32, 1, -1)).toBe(slot);
  });

  it('leaves the slot unchanged for feedback and transpose knobs', () => {
    expect(presetKnobTarget(77, 2, 1)).toBe(77);
    expect(presetKnobTarget(77, 3, -1)).toBe(77);
  });
});
