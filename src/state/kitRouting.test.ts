import { describe, expect, it } from 'vitest';
import { DRUM_KITS } from '../engine/drums.ts';
import {
  kitPadForStateNote,
  padIndexForNote,
  recordingSampleId,
} from './kitRouting.ts';
import { createStore, kitPatchForState } from './store.ts';

const RECORDING = {
  id: 'r1',
  name: 'TAKE 1',
  sampleRate: 44100,
  durationMs: 100,
  frames: 4410,
} as const;

describe('kitRouting', () => {
  it('maps notes 53..68 to pads 0..15 and rejects everything else', () => {
    expect(padIndexForNote(53)).toBe(0);
    expect(padIndexForNote(68)).toBe(15);
    expect(padIndexForNote(52)).toBeNull();
    expect(padIndexForNote(69)).toBeNull();
    expect(padIndexForNote(60.5)).toBeNull();
  });

  it('uses rec-<id> for recorded samples, matching kitPatchForState overrides', () => {
    expect(recordingSampleId('r1')).toBe('rec-r1');
    const store = createStore();
    store.dispatch({ type: 'setKitOn', on: true });
    store.dispatch({ type: 'selectKit', kitId: 'beat' });
    store.dispatch({ type: 'addRecording', recording: RECORDING });
    store.dispatch({
      type: 'assignRecording',
      recordingId: 'r1',
      kitId: 'beat',
      padIndex: 5,
    });
    const patch = kitPatchForState(store.getState());
    expect(patch?.pads[5]).toMatchObject({
      kind: 'sample',
      sampleId: recordingSampleId('r1'),
    });
  });

  it('resolves the active kit pad for a note only while kit mode is on', () => {
    const store = createStore();
    expect(kitPadForStateNote(store.getState(), 53)).toBeNull();

    store.dispatch({ type: 'setKitOn', on: true });
    store.dispatch({ type: 'selectKit', kitId: 'fm-electro' });
    const fmPad = kitPadForStateNote(store.getState(), 53);
    expect(fmPad?.kind).toBe('fm');
    expect(padIndexForNote(53)).toBe(fmPad?.index);

    store.dispatch({ type: 'selectKit', kitId: 'beat' });
    const beatPad = kitPadForStateNote(store.getState(), 53);
    const beat = DRUM_KITS.find((kit) => kit.id === 'beat');
    expect(beatPad).toEqual(beat?.pads[0]);
    expect(beatPad?.kind).toBe('sample');

    store.dispatch({ type: 'addRecording', recording: RECORDING });
    store.dispatch({
      type: 'assignRecording',
      recordingId: 'r1',
      kitId: 'beat',
      padIndex: 0,
    });
    const overridden = kitPadForStateNote(store.getState(), 53);
    expect(overridden).toEqual({
      index: 0,
      label: beat?.pads[0].label,
      kind: 'sample',
      sampleId: 'rec-r1',
      gain: 1,
    });
    const missing = kitPadForStateNote(store.getState(), 53, () => false);
    expect(missing).toEqual(beat?.pads[0]);
    expect(missing?.kind).toBe('sample');
    expect(kitPadForStateNote(store.getState(), 52)).toBeNull();
  });
});
