import { describe, expect, it } from 'vitest';
import {
  dragStepPx,
  KNOB_MAPPING,
  knobAction,
  presetKnobTarget,
} from './Controls.tsx';
import { BANKS, SLOTS_PER_BANK } from '../engine/presets/index.ts';
import { DRUM_KITS } from '../engine/drums.ts';
import type { StoreState } from '../state/store.ts';
import { createInitialState, PAGES, reduce } from '../state/store.ts';

describe('dragStepPx', () => {
  it('uses 3 px per step for touch and pen, 6 px for mouse', () => {
    expect(dragStepPx('touch')).toBe(3);
    expect(dragStepPx('pen')).toBe(3);
    expect(dragStepPx('mouse')).toBe(6);
    expect(dragStepPx('')).toBe(6);
  });
});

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

/** Apply a KIT page knob step through the real pure action and reducer. */
function stepKit(state: StoreState, knob: number, delta: number): StoreState {
  const action = knobAction('KIT', knob, delta, state);
  return action === null ? state : reduce(state, action);
}

describe('KIT knob mapping', () => {
  it('documents a KNOB_MAPPING entry for KIT that agrees with the comment table', () => {
    expect(KNOB_MAPPING.KIT).toEqual(['kit', 'kit on/off', 'pad', 'source']);
    // Every navigable page has a KNOB mapping, so SELECT's cycle includes KIT.
    expect(Object.keys(KNOB_MAPPING).sort()).toEqual([...PAGES].sort());
    expect(PAGES).toContain('KIT');
  });

  it('KNOB1 cycles DRUM_KITS and wraps at both ends', () => {
    const start = createInitialState();
    expect(start.kit.activeKitId).toBe(DRUM_KITS[0].id);
    expect(stepKit(start, 0, 1).kit.activeKitId).toBe(DRUM_KITS[1].id);
    expect(stepKit(start, 0, -1).kit.activeKitId).toBe(
      DRUM_KITS[DRUM_KITS.length - 1].id,
    );
    const last = reduce(start, {
      type: 'selectKit',
      kitId: DRUM_KITS[DRUM_KITS.length - 1].id,
    });
    expect(stepKit(last, 0, 1).kit.activeKitId).toBe(DRUM_KITS[0].id);
    // A full lap returns to the same kit.
    expect(stepKit(start, 0, DRUM_KITS.length).kit.activeKitId).toBe(
      DRUM_KITS[0].id,
    );
  });

  it('KNOB2 toggles kit on/off on any step, up or down', () => {
    const start = createInitialState();
    expect(start.kit.on).toBe(false);
    const on = stepKit(start, 1, 1);
    expect(on.kit.on).toBe(true);
    expect(stepKit(on, 1, 1).kit.on).toBe(false);
    expect(stepKit(start, 1, -1).kit.on).toBe(true);
    expect(stepKit(on, 1, -3).kit.on).toBe(false);
  });

  it('KNOB3 selects the pad, wrapping 0..15', () => {
    const start = createInitialState();
    expect(start.kit.padIndex).toBe(0);
    expect(stepKit(start, 2, 1).kit.padIndex).toBe(1);
    expect(stepKit(start, 2, -1).kit.padIndex).toBe(15);
    const pad15 = reduce(start, { type: 'selectPad', padIndex: 15 });
    expect(stepKit(pad15, 2, 1).kit.padIndex).toBe(0);
    expect(stepKit(pad15, 2, -1).kit.padIndex).toBe(14);
  });

  it('KNOB4 is a no-op on the KIT page', () => {
    const start = createInitialState();
    expect(knobAction('KIT', 3, 1, start)).toBeNull();
    expect(knobAction('KIT', 3, -1, start)).toBeNull();
  });
});
