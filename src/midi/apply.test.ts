import { describe, expect, it } from 'vitest';
import type { StoreAction } from '../state/store.ts';
import { applyMidiAction } from './apply.ts';

function collector() {
  const actions: StoreAction[] = [];
  return {
    actions,
    dispatch: (action: StoreAction) => {
      actions.push(action);
    },
  };
}

describe('applyMidiAction: engine forwards', () => {
  it('forwards notes, pitch bend, sustain and mod CC without dispatching', () => {
    const { actions, dispatch } = collector();
    expect(
      applyMidiAction({ type: 'noteOn', note: 60, velocity: 100 }, dispatch),
    ).toEqual({ type: 'noteOn', note: 60, velocity: 100 });
    expect(applyMidiAction({ type: 'noteOff', note: 60 }, dispatch)).toEqual({
      type: 'noteOff',
      note: 60,
    });
    expect(
      applyMidiAction({ type: 'pitchBend', semitones: -12 }, dispatch),
    ).toEqual({ type: 'pitchBend', semitones: -12 });
    expect(applyMidiAction({ type: 'sustain', value: 127 }, dispatch)).toEqual({
      type: 'sustain',
      value: 127,
    });
    expect(
      applyMidiAction(
        { type: 'cc', controller: 1, value: 64, channel: 1 },
        dispatch,
      ),
    ).toEqual({ type: 'cc', controller: 1, value: 64, channel: 1 });
    expect(actions).toEqual([]);
  });
});

describe('applyMidiAction: program change', () => {
  it('dispatches selectPreset with the PC slot', () => {
    const { actions, dispatch } = collector();
    expect(
      applyMidiAction({ type: 'programChange', slot: 0 }, dispatch),
    ).toBeNull();
    expect(actions.at(-1)).toEqual({ type: 'selectPreset', slot: 0 });
    expect(
      applyMidiAction({ type: 'programChange', slot: 127 }, dispatch),
    ).toBeNull();
    expect(actions.at(-1)).toEqual({ type: 'selectPreset', slot: 127 });
    // Out-of-range slots clamp into the preset bank.
    expect(
      applyMidiAction({ type: 'programChange', slot: 300 }, dispatch),
    ).toBeNull();
    expect(actions.at(-1)).toEqual({ type: 'selectPreset', slot: 255 });
  });
});

describe('applyMidiAction: effect CC mapping', () => {
  it('maps CC7 to reverb mix and CC11 to delay mix', () => {
    const { actions, dispatch } = collector();
    expect(
      applyMidiAction({ type: 'effectCc', controller: 7, value: 64 }, dispatch),
    ).toBeNull();
    expect(actions.at(-1)).toEqual({
      type: 'setEffect',
      name: 'reverb',
      value: { mix: 64 },
    });
    expect(
      applyMidiAction(
        { type: 'effectCc', controller: 11, value: 30 },
        dispatch,
      ),
    ).toBeNull();
    expect(actions.at(-1)).toEqual({
      type: 'setEffect',
      name: 'delay',
      value: { mix: 30 },
    });
  });

  it('clamps out-of-range CC values to each parameter maximum', () => {
    const { actions, dispatch } = collector();
    // Filter cutoff max 107.
    applyMidiAction({ type: 'effectCc', controller: 2, value: 200 }, dispatch);
    expect(actions.at(-1)).toEqual({
      type: 'setEffect',
      name: 'filter',
      value: { cutoff: 107 },
    });
    applyMidiAction({ type: 'effectCc', controller: 2, value: 127 }, dispatch);
    expect(actions.at(-1)).toEqual({
      type: 'setEffect',
      name: 'filter',
      value: { cutoff: 107 },
    });
    // Filter Q max 10.
    applyMidiAction({ type: 'effectCc', controller: 3, value: 127 }, dispatch);
    expect(actions.at(-1)).toEqual({
      type: 'setEffect',
      name: 'filter',
      value: { q: 10 },
    });
    // Distortion gain max 100.
    applyMidiAction({ type: 'effectCc', controller: 13, value: 127 }, dispatch);
    expect(actions.at(-1)).toEqual({
      type: 'setEffect',
      name: 'distortion',
      value: { gain: 100 },
    });
    // Negative values clamp to zero.
    applyMidiAction({ type: 'effectCc', controller: 7, value: -5 }, dispatch);
    expect(actions.at(-1)).toEqual({
      type: 'setEffect',
      name: 'reverb',
      value: { mix: 0 },
    });
  });

  it('maps switches and three-way types', () => {
    const { actions, dispatch } = collector();
    applyMidiAction({ type: 'effectCc', controller: 0, value: 127 }, dispatch);
    expect(actions.at(-1)).toEqual({
      type: 'setEffect',
      name: 'filter',
      value: { on: true },
    });
    applyMidiAction({ type: 'effectCc', controller: 0, value: 0 }, dispatch);
    expect(actions.at(-1)).toEqual({
      type: 'setEffect',
      name: 'filter',
      value: { on: false },
    });
    applyMidiAction({ type: 'effectCc', controller: 1, value: 0 }, dispatch);
    expect(actions.at(-1)).toEqual({
      type: 'setEffect',
      name: 'filter',
      value: { type: 'lp' },
    });
    applyMidiAction({ type: 'effectCc', controller: 1, value: 64 }, dispatch);
    expect(actions.at(-1)).toEqual({
      type: 'setEffect',
      name: 'filter',
      value: { type: 'bp' },
    });
    applyMidiAction({ type: 'effectCc', controller: 1, value: 127 }, dispatch);
    expect(actions.at(-1)).toEqual({
      type: 'setEffect',
      name: 'filter',
      value: { type: 'hp' },
    });
    applyMidiAction({ type: 'effectCc', controller: 5, value: 0 }, dispatch);
    expect(actions.at(-1)).toEqual({
      type: 'setEffect',
      name: 'reverb',
      value: { type: 'room' },
    });
    applyMidiAction({ type: 'effectCc', controller: 5, value: 60 }, dispatch);
    expect(actions.at(-1)).toEqual({
      type: 'setEffect',
      name: 'reverb',
      value: { type: 'hall' },
    });
    applyMidiAction({ type: 'effectCc', controller: 5, value: 100 }, dispatch);
    expect(actions.at(-1)).toEqual({
      type: 'setEffect',
      name: 'reverb',
      value: { type: 'plate' },
    });
  });

  it('dispatches nothing for unknown effect CCs and ignore', () => {
    const { actions, dispatch } = collector();
    expect(
      applyMidiAction({ type: 'effectCc', controller: 24, value: 50 }, dispatch),
    ).toBeNull();
    expect(
      applyMidiAction({ type: 'effectCc', controller: 99, value: 50 }, dispatch),
    ).toBeNull();
    expect(applyMidiAction({ type: 'ignore' }, dispatch)).toBeNull();
    expect(actions).toEqual([]);
  });
});
