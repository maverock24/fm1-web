import { describe, expect, it } from 'vitest';
import type { FilterType, ReverbType } from '../engine/types.ts';
import type { EffectsPatch } from '../engine/types.ts';
import type { MidiChannel } from './store.ts';
import { PRESETS } from '../engine/presets/index.ts';
import { DRUM_KITS } from '../engine/drums.ts';
import {
  createInitialState,
  createStore,
  defaultArp,
  defaultEffects,
  defaultSettings,
  kitPatchForState,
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

  it('selecting a slot with a saved user preset loads the user patch', () => {
    const store = createStore();
    store.dispatch({ type: 'selectPreset', slot: 5 });
    store.dispatch({
      type: 'editPatch',
      value: { name: 'USER 5', feedback: 4 },
    });
    store.dispatch({ type: 'saveUserPreset', slot: 5 });
    store.dispatch({
      type: 'editPatch',
      value: { name: 'OTHER', feedback: 1 },
    });
    expect(store.getState().dirty).toBe(true);

    store.dispatch({ type: 'selectPreset', slot: 5 });
    let state = store.getState();
    expect(state.edit.name).toBe('USER 5');
    expect(state.edit.feedback).toBe(4);
    expect(state.selectedSlot).toBe(5);
    expect(state.dirty).toBe(false);

    // A slot without a user preset still loads the factory patch.
    store.dispatch({ type: 'selectPreset', slot: 6 });
    state = store.getState();
    expect(state.edit.name).toBe(PRESETS[6].name);
    expect(state.edit.algorithm).toBe(PRESETS[6].algorithm);
    expect(state.selectedSlot).toBe(6);
  });

  it('a saved slot falls back to the factory patch when no user preset exists', () => {
    const store = createStore();
    store.dispatch({ type: 'selectPreset', slot: 5 });
    store.dispatch({ type: 'editPatch', value: { name: 'USER 5' } });
    store.dispatch({ type: 'saveUserPreset', slot: 5 });
    const cleared = reduce(
      { ...store.getState(), userPresets: [] },
      { type: 'selectPreset', slot: 5 },
    );
    expect(cleared.edit.name).toBe(PRESETS[5].name);
    expect(cleared.edit.algorithm).toBe(PRESETS[5].algorithm);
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
      effectChannel: 2,
      pitchBendRange: 12,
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
    expect(seq.banks[0]).toHaveLength(16);
    expect(seq.banks[1]).toHaveLength(16);
    expect(seq.banks[0][3]).toEqual({ note: 127, velocity: 127 });
    expect(seq.banks[0][0]).toEqual({ note: null, velocity: 100 });

    store.dispatch({ type: 'setSeqStep', index: 3, note: null, velocity: 0 });
    seq = store.getState().settings.seq;
    expect(seq.banks[0][3]).toEqual({ note: null, velocity: 1 });

    store.dispatch({ type: 'setSeqBank', bank: 9 });
    expect(store.getState().settings.seq.bank).toBe(1);
    store.dispatch({ type: 'setSeqBank', bank: -1 });
    expect(store.getState().settings.seq.bank).toBe(0);
  });
});

describe('store: sequencer transport', () => {
  it('flips playing and recording with play, stop, togglePlay and toggleRecord', () => {
    const store = createStore();
    expect(store.getState().transport).toEqual({
      playing: false,
      recording: false,
      cursor: 0,
      bank: 0,
    });

    store.dispatch({ type: 'togglePlay' });
    expect(store.getState().transport.playing).toBe(true);
    store.dispatch({ type: 'togglePlay' });
    expect(store.getState().transport.playing).toBe(false);

    store.dispatch({ type: 'play' });
    expect(store.getState().transport.playing).toBe(true);
    store.dispatch({ type: 'stop' });
    expect(store.getState().transport.playing).toBe(false);

    store.dispatch({ type: 'toggleRecord' });
    expect(store.getState().transport.recording).toBe(true);
    store.dispatch({ type: 'toggleRecord' });
    expect(store.getState().transport.recording).toBe(false);
  });

  it('cursor clamps on setCursor and wraps 15 to 0 and 0 to 15', () => {
    const store = createStore();
    store.dispatch({ type: 'setCursor', index: 99 });
    expect(store.getState().transport.cursor).toBe(15);
    store.dispatch({ type: 'nextStep' });
    expect(store.getState().transport.cursor).toBe(0);
    store.dispatch({ type: 'prevStep' });
    expect(store.getState().transport.cursor).toBe(15);
    store.dispatch({ type: 'prevStep' });
    expect(store.getState().transport.cursor).toBe(14);
    store.dispatch({ type: 'setCursor', index: -3 });
    expect(store.getState().transport.cursor).toBe(0);
  });

  it('recordNote writes the cursor step, clamps and advances modulo 16', () => {
    const store = createStore();
    store.dispatch({ type: 'setCursor', index: 3 });
    store.dispatch({ type: 'recordNote', note: 64, velocity: 90 });
    let state = store.getState();
    expect(state.settings.seq.banks[0][3]).toEqual({ note: 64, velocity: 90 });
    expect(state.transport.cursor).toBe(4);

    store.dispatch({ type: 'setCursor', index: 15 });
    store.dispatch({ type: 'recordNote', note: 300, velocity: 999 });
    state = store.getState();
    expect(state.settings.seq.banks[0][15]).toEqual({
      note: 127,
      velocity: 127,
    });
    expect(state.transport.cursor).toBe(0);

    store.dispatch({ type: 'recordNote', note: -5, velocity: 0 });
    state = store.getState();
    expect(state.settings.seq.banks[0][0]).toEqual({ note: 0, velocity: 1 });
    expect(state.transport.cursor).toBe(1);
  });

  it('edits bank 2 step 0 without touching bank 1 and switching shows the other pattern', () => {
    const store = createStore();
    store.dispatch({ type: 'setSeqStep', index: 0, note: 60, velocity: 100 });
    store.dispatch({ type: 'setSeqBank', bank: 1 });
    store.dispatch({ type: 'setSeqStep', index: 0, note: 67, velocity: 110 });

    let seq = store.getState().settings.seq;
    expect(seq.banks[1][0]).toEqual({ note: 67, velocity: 110 });
    expect(seq.banks[0][0]).toEqual({ note: 60, velocity: 100 });

    store.dispatch({ type: 'setSeqBank', bank: 0 });
    seq = store.getState().settings.seq;
    expect(seq.bank).toBe(0);
    expect(seq.banks[0][0]).toEqual({ note: 60, velocity: 100 });
    expect(seq.banks[1][0]).toEqual({ note: 67, velocity: 110 });
  });

  it('setSeqBank switches the sequencer and transport banks, clamped to 0..1', () => {
    const store = createStore();
    expect(store.getState().transport.bank).toBe(0);
    store.dispatch({ type: 'setSeqBank', bank: 1 });
    expect(store.getState().transport.bank).toBe(1);
    expect(store.getState().settings.seq.bank).toBe(1);
    store.dispatch({ type: 'setSeqBank', bank: 5 });
    expect(store.getState().transport.bank).toBe(1);
    store.dispatch({ type: 'setSeqBank', bank: -1 });
    expect(store.getState().transport.bank).toBe(0);
    expect(store.getState().settings.seq.bank).toBe(0);
  });
});

describe('store: effects', () => {
  it('createInitialState starts with all six effects off at literal defaults', () => {
    const state = createInitialState();
    expect(state.effects).toEqual({
      filter: { on: false, type: 'lp', cutoff: 0, q: 1 },
      reverb: { on: false, type: 'room', decay: 0, mix: 0 },
      delay: { on: false, decay: 0, rate: 0, mix: 0 },
      distortion: { on: false, gain: 0, tone: 0, level: 100 },
      chorus: { on: false, freq: 0, depth: 0, mix: 0 },
      phaser: { on: false, freq: 0, depth: 0, mix: 0 },
    });
    expect(state.effects).toEqual(defaultEffects());
    expect(state.effects).not.toBe(defaultEffects());
  });

  it('setEffects clamps every effect field to its range', () => {
    const store = createStore();
    store.dispatch({
      type: 'setEffects',
      value: {
        filter: { on: true, type: 'hp', cutoff: 500, q: 42 },
        reverb: { on: true, type: 'hall', decay: 500, mix: -3 },
        delay: { on: true, decay: -1, rate: 101, mix: 50 },
        distortion: { on: true, gain: 999, tone: -5, level: 100 },
        chorus: { on: true, freq: 101, depth: -1, mix: 1000 },
        phaser: { on: true, freq: 100, depth: 101, mix: -5 },
      },
    });
    const fx = store.getState().effects;
    expect(fx.filter).toEqual({ on: true, type: 'hp', cutoff: 107, q: 10 });
    expect(fx.reverb).toEqual({ on: true, type: 'hall', decay: 100, mix: 0 });
    expect(fx.delay).toEqual({ on: true, decay: 0, rate: 100, mix: 50 });
    expect(fx.distortion).toEqual({
      on: true,
      gain: 100,
      tone: 0,
      level: 100,
    });
    expect(fx.chorus).toEqual({ on: true, freq: 100, depth: 0, mix: 100 });
    expect(fx.phaser).toEqual({ on: true, freq: 100, depth: 100, mix: 0 });
  });

  it('setEffects keeps untouched fields and rejects invalid type unions', () => {
    const store = createStore();
    store.dispatch({
      type: 'setEffects',
      value: { filter: { on: true, type: 'hp', cutoff: 63, q: 4 } },
    });
    store.dispatch({
      type: 'setEffects',
      value: { filter: { cutoff: 101 } } as unknown as Partial<EffectsPatch>,
    });
    let fx = store.getState().effects;
    // A partial nested filter keeps on/type/q from the previous state.
    expect(fx.filter).toEqual({ on: true, type: 'hp', cutoff: 101, q: 4 });
    expect(fx.reverb).toEqual({
      on: false,
      type: 'room',
      decay: 0,
      mix: 0,
    });

    store.dispatch({
      type: 'setEffects',
      value: {
        filter: { type: 'bogus' as unknown as FilterType },
        reverb: { type: 'bogus' as unknown as ReverbType },
      } as unknown as Partial<EffectsPatch>,
    });
    fx = store.getState().effects;
    expect(fx.filter.type).toBe('hp');
    expect(fx.reverb.type).toBe('room');
  });

  it('setEffect merges a per-effect partial and clamps it', () => {
    const store = createStore();
    store.dispatch({
      type: 'setEffect',
      name: 'delay',
      value: { rate: 250, decay: 999 },
    });
    expect(store.getState().effects.delay).toEqual({
      on: false,
      decay: 100,
      rate: 100,
      mix: 0,
    });

    store.dispatch({
      type: 'setEffect',
      name: 'filter',
      value: { on: true, cutoff: -5, q: 99 },
    });
    expect(store.getState().effects.filter).toEqual({
      on: true,
      type: 'lp',
      cutoff: 0,
      q: 10,
    });

    store.dispatch({
      type: 'setEffect',
      name: 'filter',
      value: { cutoff: Number.NaN },
    });
    expect(store.getState().effects.filter.cutoff).toBe(0);

    store.dispatch({
      type: 'setEffect',
      name: 'chorus',
      value: { freq: 37, depth: 12, mix: 99 },
    });
    expect(store.getState().effects.chorus).toEqual({
      on: false,
      freq: 37,
      depth: 12,
      mix: 99,
    });
  });

  it('setEffect ignores an unknown effect name and reduce stays pure', () => {
    const store = createStore();
    const before = store.getState();
    store.dispatch({ type: 'setEffect', name: 'bogus', value: {} } as never);
    expect(store.getState()).toBe(before);

    const state = createInitialState();
    const snapshot = JSON.stringify(state);
    const next = reduce(state, {
      type: 'setEffect',
      name: 'phaser',
      value: { mix: 55 },
    });
    expect(next).not.toBe(state);
    expect(next.effects.phaser.mix).toBe(55);
    expect(next.effects).not.toBe(state.effects);
    expect(JSON.stringify(state)).toBe(snapshot);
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

describe('store: kit and recording state', () => {
  const REC = {
    id: 'r1',
    name: 'TAKE 1',
    sampleRate: 44100,
    durationMs: 250,
    frames: 11025,
  };

  it('createInitialState starts kit mode off on the first DRUM_KITS kit', () => {
    const state = createInitialState();
    expect(state.kit).toEqual({
      on: false,
      activeKitId: DRUM_KITS[0].id,
      padIndex: 0,
      overrides: [],
    });
    expect(state.recordings).toEqual([]);
  });

  it('setKitOn toggles and a no-op dispatch returns the same state', () => {
    const store = createStore();
    store.dispatch({ type: 'setKitOn', on: true });
    expect(store.getState().kit.on).toBe(true);
    const onState = store.getState();
    store.dispatch({ type: 'setKitOn', on: true });
    expect(store.getState()).toBe(onState);
    store.dispatch({ type: 'setKitOn', on: false });
    expect(store.getState().kit.on).toBe(false);
  });

  it('selectKit accepts every DRUM_KITS id including FM kits and ignores unknown ids', () => {
    const store = createStore();
    const fmKits = DRUM_KITS.filter((kit) => kit.kind === 'fm');
    expect(fmKits.length).toBeGreaterThan(0);
    for (const kit of DRUM_KITS) {
      store.dispatch({ type: 'selectKit', kitId: kit.id });
      expect(store.getState().kit.activeKitId).toBe(kit.id);
    }
    const before = store.getState();
    store.dispatch({ type: 'selectKit', kitId: 'not-a-kit' });
    expect(store.getState()).toBe(before);
  });

  it('selectPad clamps to 0..15', () => {
    const store = createStore();
    store.dispatch({ type: 'selectPad', padIndex: 99 });
    expect(store.getState().kit.padIndex).toBe(15);
    store.dispatch({ type: 'selectPad', padIndex: -4 });
    expect(store.getState().kit.padIndex).toBe(0);
    store.dispatch({ type: 'selectPad', padIndex: 3.6 });
    expect(store.getState().kit.padIndex).toBe(4);
    store.dispatch({ type: 'selectPad', padIndex: Number.NaN });
    expect(store.getState().kit.padIndex).toBe(0);
  });

  it('addRecording adds, replaces by id and rejects invalid metadata', () => {
    const store = createStore();
    store.dispatch({ type: 'addRecording', recording: REC });
    expect(store.getState().recordings).toEqual([REC]);
    const renamed = { ...REC, name: 'TAKE 2' };
    store.dispatch({ type: 'addRecording', recording: renamed });
    expect(store.getState().recordings).toEqual([renamed]);
    const before = store.getState();
    store.dispatch({
      type: 'addRecording',
      recording: { ...REC, id: '' },
    });
    store.dispatch({
      type: 'addRecording',
      recording: { ...REC, id: 'bad-sr', sampleRate: 0 },
    });
    expect(store.getState()).toBe(before);
  });

  it('assignRecording targets the active pad, clamps gain and replaces the pad override', () => {
    const store = createStore();
    store.dispatch({ type: 'addRecording', recording: REC });
    store.dispatch({ type: 'selectKit', kitId: 'beat' });
    store.dispatch({ type: 'selectPad', padIndex: 5 });
    store.dispatch({ type: 'assignRecording', recordingId: 'r1', gain: 5 });
    expect(store.getState().kit.overrides).toEqual([
      { kitId: 'beat', padIndex: 5, recordingId: 'r1', gain: 1 },
    ]);

    store.dispatch({
      type: 'assignRecording',
      recordingId: 'r1',
      kitId: 'fm-lofi',
      padIndex: 20,
      gain: -1,
    });
    expect(store.getState().kit.overrides).toEqual([
      { kitId: 'beat', padIndex: 5, recordingId: 'r1', gain: 1 },
      { kitId: 'fm-lofi', padIndex: 15, recordingId: 'r1', gain: 0 },
    ]);

    store.dispatch({
      type: 'assignRecording',
      recordingId: 'r1',
      kitId: 'beat',
      padIndex: 5,
      gain: 0.4,
    });
    expect(store.getState().kit.overrides).toEqual([
      { kitId: 'fm-lofi', padIndex: 15, recordingId: 'r1', gain: 0 },
      { kitId: 'beat', padIndex: 5, recordingId: 'r1', gain: 0.4 },
    ]);

    const before = store.getState();
    store.dispatch({ type: 'assignRecording', recordingId: 'missing' });
    store.dispatch({
      type: 'assignRecording',
      recordingId: 'r1',
      kitId: 'not-a-kit',
    });
    expect(store.getState()).toBe(before);
  });

  it('removeRecording drops its metadata and every override that uses it', () => {
    const store = createStore();
    store.dispatch({ type: 'addRecording', recording: REC });
    store.dispatch({
      type: 'addRecording',
      recording: { ...REC, id: 'r2', name: 'TAKE 2' },
    });
    store.dispatch({
      type: 'assignRecording',
      recordingId: 'r1',
      kitId: 'beat',
      padIndex: 1,
    });
    store.dispatch({
      type: 'assignRecording',
      recordingId: 'r2',
      kitId: 'beat',
      padIndex: 2,
    });
    store.dispatch({ type: 'removeRecording', id: 'r1' });
    expect(store.getState().recordings.map((rec) => rec.id)).toEqual(['r2']);
    expect(store.getState().kit.overrides).toEqual([
      { kitId: 'beat', padIndex: 2, recordingId: 'r2', gain: 1 },
    ]);
    const before = store.getState();
    store.dispatch({ type: 'removeRecording', id: 'nope' });
    expect(store.getState()).toBe(before);
  });

  it('kitPatchForState is null while off and mirrors DRUM_KITS while on', () => {
    const store = createStore();
    expect(kitPatchForState(store.getState())).toBeNull();

    store.dispatch({ type: 'setKitOn', on: true });
    store.dispatch({ type: 'selectKit', kitId: 'fm-electro' });
    const patch = kitPatchForState(store.getState());
    const kit = DRUM_KITS.find((candidate) => candidate.id === 'fm-electro');
    expect(patch).not.toBeNull();
    expect(patch?.on).toBe(true);
    expect(patch?.id).toBe('fm-electro');
    expect(patch?.pads).toHaveLength(16);
    expect(patch?.pads.map((pad) => pad.index)).toEqual(
      Array.from({ length: 16 }, (_, index) => index),
    );
    expect(patch?.pads).toEqual(kit?.pads);
  });

  it('kitPatchForState overlays rec overrides and falls back to the kit pad without PCM', () => {
    const store = createStore();
    store.dispatch({ type: 'setKitOn', on: true });
    store.dispatch({ type: 'selectKit', kitId: 'beat' });
    store.dispatch({ type: 'addRecording', recording: REC });
    store.dispatch({
      type: 'assignRecording',
      recordingId: 'r1',
      kitId: 'beat',
      padIndex: 5,
      gain: 0.4,
    });

    const patch = kitPatchForState(store.getState());
    const pad = patch?.pads[5];
    expect(pad).toEqual({
      index: 5,
      label: DRUM_KITS.find((kit) => kit.id === 'beat')?.pads[5].label,
      kind: 'sample',
      sampleId: 'rec-r1',
      gain: 0.4,
    });

    const beatKit = DRUM_KITS.find((kit) => kit.id === 'beat');
    const missing = kitPatchForState(store.getState(), () => false);
    expect(missing?.pads[5]).toEqual(beatKit?.pads[5]);
    expect(missing?.pads[5].kind).toBe('sample');

    // An FM kit pad with missing override PCM also falls back to its FM patch.
    store.dispatch({ type: 'selectKit', kitId: 'fm-electro' });
    store.dispatch({
      type: 'assignRecording',
      recordingId: 'r1',
      kitId: 'fm-electro',
      padIndex: 2,
      gain: 0.5,
    });
    const fmKit = DRUM_KITS.find((kit) => kit.id === 'fm-electro');
    const fmMissing = kitPatchForState(store.getState(), () => false);
    expect(fmMissing?.pads[2]).toEqual(fmKit?.pads[2]);
    expect(fmMissing?.pads[2].kind).toBe('fm');

    store.dispatch({ type: 'removeRecording', id: 'r1' });
    store.dispatch({ type: 'selectKit', kitId: 'beat' });
    const restored = kitPatchForState(store.getState());
    expect(restored?.pads[5]).toEqual(
      DRUM_KITS.find((kit) => kit.id === 'beat')?.pads[5],
    );
  });
});
