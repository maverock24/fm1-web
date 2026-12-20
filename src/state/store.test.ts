import { describe, expect, it } from 'vitest';
import type { MidiChannel } from './store.ts';
import { PRESETS } from '../engine/presets/index.ts';
import {
  createInitialState,
  createStore,
  defaultArp,
  defaultSettings,
  reduce,
} from './store.ts';

describe('store: presets and dirty flag', () => {
  it('selecting a preset loads it into edit and clears dirty', () => {
    const store = createStore();
    store.dispatch({ type: 'editPatch', value: { feedback: 5 } });
    expect(store.getState().dirty).toBe(true);

    store.dispatch({ type: 'selectPreset', slot: 5 });

    const state = store.getState();
    const preset = PRESETS[5];
    expect(state.edit.name).toBe(preset.name);
    expect(state.edit.algorithm).toBe(preset.algorithm);
    preset.operators.forEach((op, index) => {
      expect(state.edit.operators[index]).toEqual({ ...op });
    });
    expect('category' in state.edit).toBe(false);
    expect(state.selectedSlot).toBe(5);
    expect(state.dirty).toBe(false);
  });

  it('editing the patch sets dirty, and the edit buffer is not a preset alias', () => {
    const store = createStore();
    store.dispatch({ type: 'selectPreset', slot: 0 });
    const loaded = store.getState().edit;
    expect(loaded).not.toBe(PRESETS[0]);

    store.dispatch({ type: 'editPatch', value: { name: 'EDITED' } });
    const state = store.getState();
    expect(state.dirty).toBe(true);
    expect(state.edit.name).toBe('EDITED');
    expect(PRESETS[0].name).not.toBe('EDITED');
  });

  it('editPatch accepts a partial and an updater and clamps the result', () => {
    const store = createStore();
    store.dispatch({ type: 'editPatch', value: { transpose: 99 } });
    expect(store.getState().edit.transpose).toBe(24);

    store.dispatch({
      type: 'editPatch',
      value: (patch) => ({ ...patch, transpose: -99 }),
    });
    expect(store.getState().edit.transpose).toBe(-24);
  });
});

describe('store: user presets', () => {
  it('saving a user preset stores a copy, marks clean and round-trips', () => {
    const store = createStore();
    store.dispatch({ type: 'editPatch', value: { name: 'MY VOICE', feedback: 3 } });
    expect(store.getState().dirty).toBe(true);

    store.dispatch({ type: 'saveUserPreset', slot: 7 });

    let state = store.getState();
    expect(state.dirty).toBe(false);
    expect(state.userPresets).toHaveLength(1);
    expect(state.userPresets[0].slot).toBe(7);
    expect(state.userPresets[0].name).toBe('MY VOICE');
    expect(state.userPresets[0].patch).not.toBe(state.edit);
    expect(state.userPresets[0].patch.name).toBe('MY VOICE');
    expect(state.userPresets[0].patch.feedback).toBe(3);

    // Change the edit buffer, then load the saved preset back.
    store.dispatch({ type: 'editPatch', value: { name: 'OTHER', feedback: 6 } });
    expect(store.getState().dirty).toBe(true);
    store.dispatch({ type: 'loadUserPreset', slot: 7 });

    state = store.getState();
    expect(state.dirty).toBe(false);
    expect(state.selectedSlot).toBe(7);
    expect(state.edit.name).toBe('MY VOICE');
    expect(state.edit.feedback).toBe(3);
    expect(state.edit).not.toBe(state.userPresets[0].patch);
  });

  it('saving without a slot writes the selected slot and replaces an earlier save', () => {
    const store = createStore();
    store.dispatch({ type: 'selectPreset', slot: 3 });
    store.dispatch({ type: 'editPatch', value: { name: 'FIRST' } });
    store.dispatch({ type: 'saveUserPreset' });
    store.dispatch({ type: 'editPatch', value: { name: 'SECOND' } });
    store.dispatch({ type: 'saveUserPreset' });

    const state = store.getState();
    expect(state.userPresets).toHaveLength(1);
    expect(state.userPresets[0].slot).toBe(3);
    expect(state.userPresets[0].patch.name).toBe('SECOND');
  });

  it('loading a slot with no user preset leaves the state unchanged', () => {
    const store = createStore();
    const before = store.getState();
    store.dispatch({ type: 'loadUserPreset', slot: 42 });
    expect(store.getState()).toBe(before);
  });
});

describe('store: operator selection, algorithm and feedback', () => {
  it('operator cycle wraps 0..5 in both directions', () => {
    const store = createStore();
    expect(store.getState().selectedOperator).toBe(0);

    store.dispatch({ type: 'prevOperator' });
    expect(store.getState().selectedOperator).toBe(5);

    store.dispatch({ type: 'nextOperator' });
    expect(store.getState().selectedOperator).toBe(0);

    store.dispatch({ type: 'selectOperator', index: 5 });
    expect(store.getState().selectedOperator).toBe(5);

    store.dispatch({ type: 'nextOperator' });
    expect(store.getState().selectedOperator).toBe(0);

    store.dispatch({ type: 'prevOperator' });
    store.dispatch({ type: 'prevOperator' });
    expect(store.getState().selectedOperator).toBe(4);

    store.dispatch({ type: 'selectOperator', index: 99 });
    expect(store.getState().selectedOperator).toBe(5);
    store.dispatch({ type: 'selectOperator', index: -3 });
    expect(store.getState().selectedOperator).toBe(0);
  });

  it('setAlgorithm stays in 0..31 and marks dirty', () => {
    const store = createStore();
    store.dispatch({ type: 'setAlgorithm', value: 99 });
    expect(store.getState().edit.algorithm).toBe(31);
    expect(store.getState().dirty).toBe(true);

    store.dispatch({ type: 'setAlgorithm', value: -5 });
    expect(store.getState().edit.algorithm).toBe(0);

    store.dispatch({ type: 'setAlgorithm', value: 17 });
    expect(store.getState().edit.algorithm).toBe(17);
  });

  it('setFeedback stays in 0..7 and marks dirty', () => {
    const store = createStore();
    store.dispatch({ type: 'setFeedback', value: 9 });
    expect(store.getState().edit.feedback).toBe(7);
    expect(store.getState().dirty).toBe(true);

    store.dispatch({ type: 'setFeedback', value: -1 });
    expect(store.getState().edit.feedback).toBe(0);

    store.dispatch({ type: 'setFeedback', value: 4 });
    expect(store.getState().edit.feedback).toBe(4);
  });
});

describe('store: settings clamp', () => {
  it('clamps midiChannel, effectChannel, pitchBendRange and masterLevel', () => {
    const store = createStore();
    expect(store.getState().settings).toEqual({
      midiChannel: 'all',
      effectChannel: 1,
      pitchBendRange: 2,
      masterLevel: 0.4,
      arp: { mode: 'off', octave: 1, gate: 50, tempo: 120, swing: false },
      seq: defaultSettings().seq,
    });

    store.dispatch({
      type: 'setSettings',
      value: {
        midiChannel: 99 as unknown as MidiChannel,
        effectChannel: 99,
        pitchBendRange: 99,
        masterLevel: 5,
      },
    });
    let settings = store.getState().settings;
    expect(settings.midiChannel).toBe(16);
    expect(settings.effectChannel).toBe(16);
    expect(settings.pitchBendRange).toBe(24);
    expect(settings.masterLevel).toBe(1);

    store.dispatch({
      type: 'setSettings',
      value: {
        midiChannel: 0 as unknown as MidiChannel,
        effectChannel: 0,
        pitchBendRange: 0,
        masterLevel: 0.01,
      },
    });
    settings = store.getState().settings;
    expect(settings.midiChannel).toBe(1);
    expect(settings.effectChannel).toBe(1);
    expect(settings.pitchBendRange).toBe(1);
    expect(settings.masterLevel).toBe(0.1);

    store.dispatch({ type: 'setSettings', value: { midiChannel: 'all' } });
    expect(store.getState().settings.midiChannel).toBe('all');

    store.dispatch({ type: 'setSettings', value: { masterLevel: 0.75 } });
    expect(store.getState().settings.masterLevel).toBe(0.75);
  });

  it('setArp and setSeqStep/setSeqBank clamp and keep 16 steps', () => {
    const store = createStore();
    store.dispatch({ type: 'setArp', value: { tempo: 9999, octave: 9 } });
    expect(store.getState().settings.arp.tempo).toBe(600);
    expect(store.getState().settings.arp.octave).toBe(4);
    expect(store.getState().settings.arp.gate).toBe(50);
    expect(defaultArp().mode).toBe('off');

    store.dispatch({
      type: 'setSeqStep',
      index: 3,
      note: 200,
      velocity: 500,
    });
    let seq = store.getState().settings.seq;
    expect(seq.steps).toHaveLength(16);
    expect(seq.steps[3]).toEqual({ note: 127, velocity: 127 });
    expect(seq.steps[0]).toEqual({ note: null, velocity: 100 });

    store.dispatch({ type: 'setSeqStep', index: 3, note: null, velocity: 0 });
    seq = store.getState().settings.seq;
    expect(seq.steps[3]).toEqual({ note: null, velocity: 1 });

    store.dispatch({ type: 'setSeqBank', bank: 9 });
    expect(store.getState().settings.seq.bank).toBe(1);
    store.dispatch({ type: 'setSeqBank', bank: -1 });
    expect(store.getState().settings.seq.bank).toBe(0);
  });
});

describe('store: purity, subscribe and initial state', () => {
  it('reduce is pure and leaves the input state untouched', () => {
    const state = createInitialState();
    const snapshot = JSON.stringify(state);
    const next = reduce(state, { type: 'setFeedback', value: 6 });

    expect(next).not.toBe(state);
    expect(next.edit.feedback).toBe(6);
    expect(JSON.stringify(state)).toBe(snapshot);
    expect(state.edit.feedback).toBe(0);
  });

  it('subscribes to changes and unsubscribes', () => {
    const store = createStore();
    const seen: number[] = [];
    const unsubscribe = store.subscribe((state) => seen.push(state.selectedSlot));

    store.dispatch({ type: 'setSelectedSlot', slot: 4 });
    store.dispatch({ type: 'setSelectedSlot', slot: 9 });
    unsubscribe();
    store.dispatch({ type: 'setSelectedSlot', slot: 12 });

    expect(seen).toEqual([4, 9]);
    expect(store.getState().selectedSlot).toBe(12);
  });

  it('setPage changes the page and ignores unknown pages', () => {
    const store = createStore();
    store.dispatch({ type: 'setPage', page: 'ALGORITHM' });
    expect(store.getState().page).toBe('ALGORITHM');

    store.dispatch({ type: 'setPage', page: 'BOGUS' as never });
    expect(store.getState().page).toBe('ALGORITHM');
  });

  it('createInitialState starts clean on HOME with the init voice', () => {
    const state = createInitialState();
    expect(state.page).toBe('HOME');
    expect(state.dirty).toBe(false);
    expect(state.selectedSlot).toBe(0);
    expect(state.selectedOperator).toBe(0);
    expect(state.userPresets).toEqual([]);
    expect(state.edit.name).toBe('INIT VOICE');
  });
});
